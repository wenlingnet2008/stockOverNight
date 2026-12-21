/** KLineAPI官方协议，金额为元、成交量为手；密钥仅在宿主读取。 */
import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { BOARD_CONFIG, INDEX_NAMES, fullCode, number, normDate } from "./strategy.js";
import { mapLimit, MarketDataError } from "./market-tencent.js";
const BASE = "https://klineapi.com";
export function resolveApiKey(options = {}) {
  if (options.apiKey) return String(options.apiKey).trim();
  if (process.env.KLINEAPI_KEY?.trim()) return process.env.KLINEAPI_KEY.trim();
  const files = process.env.KLINEAPI_KEY_FILE ? [process.env.KLINEAPI_KEY_FILE] : [
    join(homedir(), ".config/klineapi/.env"), join(homedir(), ".codex/skills/klineapi/.env"), join(homedir(), ".agents/skills/klineapi/.env")];
  for (const file of files) {
    try {
      const text = readFileSync(file, "utf8");
      const match = text.match(/^\s*(?:export\s+)?KLINEAPI_KEY\s*=\s*(.*?)\s*$/m);
      const value = match?.[1]?.replace(/^(["'])(.*)\1$/, "$2").trim();
      if (value) return value;
    } catch { /* 未配置时尝试下一位置；绝不输出密钥文件。 */ }
  }
  throw new MarketDataError("未配置 KLineAPI 密钥，请设置宿主 KLINEAPI_KEY 或 KLINEAPI_KEY_FILE，或切换腾讯财经", false);
}
async function request(path, params, options) {
  const key = resolveApiKey(options), retries = options.retries ?? 2;
  if (!Number.isInteger(retries) || retries < 0 || retries > 5) throw new Error("行情重试次数必须是0–5");
  for (let attempt = 0; ; attempt++) {
    try {
      const url = new URL(path, BASE);
      url.search = new URLSearchParams({ ...params, key }).toString();
      const response = await (options.fetch ?? globalThis.fetch)(url.href, { signal: AbortSignal.timeout(options.timeoutMs ?? 15000), redirect: "error", headers: { "User-Agent": "dsh-overnight-hold/0.4" } });
      let payload;
      try { payload = await response.json(); } catch { throw new MarketDataError(`KLineAPI ${path} 返回非JSON数据（HTTP ${response.status}）`, response.status >= 500); }
      if (!response.ok || payload?.code !== 0) {
        const status = response.ok ? Number(payload?.code) : response.status;
        const reason = status === 401 ? "密钥无效" : status === 403 ? "套餐权限不足" : status === 429 ? "调用频率或额度超限" : "接口调用失败";
        // 不信任上游message：它可能包含带key的URL；对外只给端点、错误码和安全描述。
        throw new MarketDataError(`KLineAPI ${path} ${status}：${reason}`, status === 429 || status >= 500);
      }
      return payload;
    } catch (error) {
      const safe = error instanceof MarketDataError ? error : new MarketDataError(`KLineAPI ${path} 请求失败，请检查网络或代理`);
      if (!safe.retryable || attempt >= retries) { safe.attempts = attempt + 1; throw safe; }
      await new Promise((resolve) => setTimeout(resolve, (options.retryDelayMs ?? 500) * 2 ** attempt));
    }
  }
}
const validClock = (value) => /^(?:[01]\d|2[0-3])[0-5]\d[0-5]\d$/.test(value);
const validDate = (value) => {
  const date = normDate(value);
  if (!/^\d{8}$/.test(date)) return "";
  const iso = `${date.slice(0,4)}-${date.slice(4,6)}-${date.slice(6)}`;
  const parsed = new Date(iso + "T00:00:00Z");
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0,10) === iso ? date : "";
};
export function normalizeQuote(row, expectedCode) {
  const code = fullCode(expectedCode ?? row.symbol ?? row.code);
  if (row.code && String(row.code).replace(/^(sh|sz)/, "") !== code.slice(2)) throw new MarketDataError("KLineAPI 股票代码与请求不一致", false);
  if (row.symbol && row.symbol !== code) throw new MarketDataError("KLineAPI 证券市场与请求不一致", false);
  const n = (...keys) => { for (const key of keys) if (number(row[key]) !== null) return number(row[key]); return null; };
  const clock = String(row.time ?? "").replace(/\D/g, "");
  const explicit = String(row.quote_time ?? row.datetime ?? "").replace(/\D/g, "");
  const day = validDate(row.trade_date ?? row.date ?? (explicit.length === 14 ? explicit : ""));
  const inner = n("inner_volume"), outer = n("outer_volume");
  const prev = n("pre_close", "prev_close"), high = n("high"), low = n("low");
  return { code: code.slice(2), full_code: code, name: String(row.name ?? ""), price: n("price"), prev_close: prev, open: n("open"), high, low,
    pct: n("change_pct"), vol_ratio: n("volume_ratio"), turnover: n("turnover_rate", "turnover"), float_mv: n("float_market_cap", "mktcap_float"),
    volume: n("volume"), amount: n("amount"), amount_wan: n("amount") === null ? null : n("amount") / 1e4,
    amplitude: n("amplitude") ?? (prev > 0 && high !== null && low !== null ? (high-low) / prev * 100 : null),
    buy_ratio: inner > 0 && outer !== null ? outer / inner : null, limit_up: n("limit_up"), limit_down:n("limit_down"),
    quote_time: day && (validClock(clock) || (explicit.length === 14 && validClock(explicit.slice(8)))) ? day + (explicit.length === 14 ? explicit.slice(8) : clock) : "",
    quote_clock: validClock(clock) ? clock : explicit.length === 14 && validClock(explicit.slice(8)) ? explicit.slice(8) : "", marketProvider: "klineapi" };
}
export function resolveQuoteDate(stock, bars, minutes) {
  if (!stock || stock.quote_time) return;
  const day = validDate(minutes.date) || validDate(bars.at(-1)?.date);
  if (day && validClock(stock.quote_clock)) stock.quote_time = day + stock.quote_clock;
}
export function parseKline(payload) {
  if (!Array.isArray(payload.data)) throw new MarketDataError("KLineAPI 日K数据格式异常", false);
  return payload.data.map((r) => ({ date: validDate(r.datetime ?? r.date), open: number(r.open), close: number(r.close), high: number(r.high), low: number(r.low), volume: number(r.vol ?? r.volume) }))
    .filter((b) => b.date && b.close > 0 && b.volume !== null && b.volume >= 0).sort((a,b) => a.date.localeCompare(b.date));
}
export async function fetchKline(code, options = {}) {
  const count = options.count ?? 80;
  if (!Number.isInteger(count) || count < 20 || count > 320) throw new Error("日K数量必须是20–320的整数");
  const rows = parseKline(await request("/v1/kline", { code: fullCode(code).slice(2), period: "day", count }, options));
  if (!rows.length) throw new MarketDataError("KLineAPI 日K为空或无有效记录", false);
  return rows;
}
export function parseMinutes(payload) {
  const data = payload.data;
  if (!data || !Array.isArray(data.points) || !validDate(data.date)) throw new MarketDataError("KLineAPI 分时缺少有效交易日或数据点", false);
  const unique = new Map();
  for (const p of data.points) {
    const time = String(p.time ?? "").replace(":", "");
    if (/^(?:[01]\d|2[0-3])[0-5]\d$/.test(time) && number(p.price) > 0 && number(p.volume) !== null && number(p.volume) >= 0) unique.set(time, p);
  }
  let totalVolume = 0, totalAmount = 0, estimated = false;
  const points = [...unique.entries()].sort(([a],[b]) => a.localeCompare(b)).map(([time,p]) => {
    const price = number(p.price), volume = number(p.volume), amount = number(p.amount);
    totalVolume += volume;
    const validAmount = amount !== null && amount >= 0 && (volume === 0 || amount > 0);
    totalAmount += validAmount ? amount : price * volume * 100;
    if (!validAmount) estimated = true;
    return { time, price, cum_vol: totalVolume, avg: totalVolume > 0 ? totalAmount / (totalVolume * 100) : price };
  });
  return { date: validDate(data.date), points, avg_estimated: estimated, prev_close: number(data.meta?.pre_close) };
}
export async function fetchMinutes(code, options = {}) {
  const full=fullCode(code);
  const payload=await request("/v1/intraday",{code:full.slice(2)},options);
  if(payload.data?.symbol && payload.data.symbol!==full)throw new MarketDataError("KLineAPI 分时证券代码与请求不一致",false);
  return parseMinutes(payload);
}
export async function fetchStocks(codes, options = {}) {
  resolveApiKey(options); // 未配置时只报一次，避免扫描整个代码空间。
  const unique = [...new Set(codes.map(fullCode))], batchSize = Math.min(options.batchSize ?? 50, 50), workers = options.workers ?? 3;
  if (!Number.isInteger(batchSize) || batchSize < 1 || !Number.isInteger(workers) || workers < 1 || workers > 8) throw new Error("KLineAPI批次/并发参数无效");
  const batches = []; for (let i=0;i<unique.length;i+=batchSize) batches.push(unique.slice(i,i+batchSize));
  const report = { requested_codes: unique.length, total_batches: batches.length, successful_batches: 0, failed_batches: 0, retrieved_codes: 0, retry_count: 0, partial: false, failures: [], missing_codes: [] };
  const values = await mapLimit(batches, workers, async (batch, i) => {
    try {
      const payload = await request("/v1/batch", { codes: batch.map((c)=>c.slice(2)).join(",") }, options);
      if (!Array.isArray(payload.data)) throw new MarketDataError("KLineAPI 批量行情格式异常", false);
      const stocks = [], seen = new Set();
      for (const entry of payload.data) {
        const code = batch.find((c)=>c.slice(2) === String(entry.code));
        if (!code || seen.has(code)) continue;
        seen.add(code);
        if (entry.error || !entry.data) { report.missing_codes.push(code); continue; }
        const stock = normalizeQuote(entry.data, code);
        if (!(stock.price > 0) || !stock.name) throw new MarketDataError(`${code} KLineAPI行情字段无效`, false);
        stocks.push(stock);
      }
      for (const code of batch) if (!seen.has(code)) report.missing_codes.push(code);
      report.successful_batches++; return stocks;
    } catch (error) {
      report.failed_batches++; report.retry_count += (error.attempts ?? 1)-1;
      report.failures.push({ batch: i+1, codes: batch, error: error.message }); return [];
    }
  });
  const stocks = values.flat(); report.retrieved_codes = stocks.length;
  report.failures.sort((a,b)=>a.batch-b.batch); report.partial = report.failed_batches > 0 && report.successful_batches > 0;
  if (batches.length && report.failed_batches === batches.length) throw new MarketDataError(`KLineAPI 快照全部批次失败：${[...new Set(report.failures.map((f)=>f.error))].join("；")}`, false);
  // 单票取价/估值必须确认该股票的日期；全板只为初筛，日期由深度取数补充。
  if (options.resolveDates !== false) await mapLimit(stocks, workers, async (s) => {
    if (s.quote_time) return;
    try { resolveQuoteDate(s, [], await fetchMinutes(s.full_code, options)); }
    catch (error) { report.failures.push({ codes:[s.full_code], error:error.message }); report.partial = true; }
  });
  return { stocks, diagnostics: report, source: "KLineAPI" };
}
export async function fetchBoardSnapshot(board, options = {}) {
  if (!Object.hasOwn(BOARD_CONFIG,board)) throw new Error("board 必须是cyb、main、scb或all");
  const codes = options.codes ?? BOARD_CONFIG[board].prefixes.flatMap((p)=>Array.from({length:1000},(_,i)=>p+String(i).padStart(3,"0")));
  const result = await fetchStocks(codes, { ...options, resolveDates: options.codes ? options.resolveDates : false });
  const receivedAt = new Date().toISOString();
  if (!result.stocks.length) throw new MarketDataError("KLineAPI行情为空，请检查代码或套餐权限", false);
  return { board, board_name: BOARD_CONFIG[board].name, stocks: result.stocks, quote_fetch: result.diagnostics, source: "KLineAPI", receivedAt };
}
export async function fetchIndexData(options = {}) {
  const codes = options.indexCodes ?? Object.keys(INDEX_NAMES), indexes = {}, warnings = [];
  try {
    const payload = await request("/v1/index", {}, options);
    if (!Array.isArray(payload.data?.list)) throw new MarketDataError("KLineAPI 指数快照格式异常", false);
    for (const code of codes) {
      const row = payload.data.list.find((r)=>r.symbol===code);
      if (!row) continue;
      const price=number(row.price),change=number(row.change);
      indexes[code]={code,name:INDEX_NAMES[code],price,prev_close:price!==null&&change!==null?price-change:null,pct:number(row.change_pct),minutes:{date:"",points:[]},quote_time:""};
    }
  } catch (error) { warnings.push(`指数快照：${error.message}`); }
  // 以明确的指数代码取分时；000001须传sh前缀避免误取平安银行。
  await mapLimit(codes,3,async (code)=>{
    try {
      const payload = await request("/v1/intraday", { code }, options), minutes = parseMinutes(payload), meta = payload.data.meta ?? {};
      if (payload.data.symbol !== code) throw new MarketDataError(`${code} 分时接口未返回匹配的指数身份，已拒绝将个股分时当作指数`, false);
      const price = number(meta.last), prev = number(meta.pre_close);
      indexes[code] = { code, name: INDEX_NAMES[code], price, prev_close: prev, pct: price > 0 && prev > 0 ? (price/prev-1)*100 : null,
        minutes, quote_time: minutes.date + (minutes.points.at(-1)?.time ?? "0000") + "00" };
    } catch (error) { warnings.push(`${code} 指数：${error.message}`); }
  });
  return { indexes, warnings };
}
