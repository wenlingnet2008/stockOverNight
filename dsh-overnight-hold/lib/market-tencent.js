import { checkIfindPreflight, loadIfind } from "./ifind.js";
import {clipEvidence} from "./archive.js";
/** 腾讯行情接入，移植 market.py；仅访问固定公共行情端点，无额外运行依赖。 */
import { BOARD_CONFIG, INDEX_NAMES, fullCode, indexFor, limitOf, number, normDate, prepareCandidates, screenCandidates, shanghaiDate, strategyParams } from "./strategy.js";
import { isoDay, previousTradingDays } from "./trading-calendar.js";
import { requiredHistoryDays } from "./factors.js";
import { evaluateToi, toiEnabled } from "./toi.js";
import { thsRequest, parseThsToi, parseThsKline, parseThsMinutes } from "./market-ths.js";
import { buildSignedRequest, TENCENT_SIGNED_ENDPOINT } from "./tencent-signed.js";
import { DEFAULT_PARAMS } from "./engine.js";
export class MarketDataError extends Error {
  constructor(message, retryable = true, status) {
    super(message);
    this.name = "MarketDataError";
    this.retryable = retryable;
    if (status !== undefined) this.status = status;
  }
}
const HEADERS = { "User-Agent": "Mozilla/5.0", Referer: "https://gu.qq.com/" };
export const ENDPOINTS = {
  quotes: "https://qt.gtimg.cn/q=",
  kline: "https://proxy.finance.qq.com/ifzqgtimg/appstock/app/newfqkline/get",
  minutes: TENCENT_SIGNED_ENDPOINT,
};
export async function mapLimit(items, workers, action) {
  let index = 0;
  const result = new Array(items.length);
  await Promise.all(Array.from({ length: Math.min(workers, items.length) }, async () => {
    while (index < items.length) { const i = index++; result[i] = await action(items[i], i); }
  }));
  return result;
}
export function parseQuoteText(text, expectedCodes) {
  if (!text.trim()) throw new MarketDataError("行情接口返回空内容");
  const expected = expectedCodes ? new Set(expectedCodes) : null;
  const records = [...text.matchAll(/(?:^|;)\s*v_([^=\s]+)="([^"]*)"\s*(?=;|$)/g)];
  const recordCodes = new Set(records.map((m) => m[1]));
  for (const m of text.matchAll(/(?:^|;)\s*v_([^=\s]+)\s*=/g)) {
    if ((!expected || expected.has(m[1])) && !recordCodes.has(m[1])) throw new MarketDataError(`${m[1]} 行情响应不完整`);
  }
  const out = {}; let recognized = false;
  for (const [, code, body] of records) {
    if (code === "pv_none_match" && body === "1") { recognized = true; continue; }
    if (expected && !expected.has(code)) continue;
    recognized = true;
    if (!body.trim()) continue;
    const fields = body.split("~");
    if (fields.length <= 49) throw new MarketDataError(`${code} 行情字段不足（${fields.length} 个）`);
    if ([3, 4, 32].some((i) => number(fields[i]) === null) || Number(fields[3]) < 0 || Number(fields[4]) < 0
      || !fields[1].trim() || fields[2] !== code.slice(-6) || !/^\d{14}$/.test(fields[30])) throw new MarketDataError(`${code} 行情关键字段无效`);
    out[code] = fields;
  }
  if (!recognized) throw new MarketDataError("行情接口返回格式异常或未包含请求的代码");
  return out;
}
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const COOLDOWN_MS = 2000;
let startQueue = Promise.resolve(), lastStart = -Infinity, cooldownUntil = 0;
// 所有行情请求（含重试）按顺序发出，无需等待上一条响应。
function waitForRequestSlot(intervalMs) {
  startQueue = startQueue.then(async () => {
    // 等待期间其他请求可能收到 429，醒来后重新检查冷却时间。
    let nextStart;
    while (performance.now() < (nextStart = Math.max(lastStart + intervalMs, cooldownUntil)))
      await sleep(Math.ceil(nextStart - performance.now()));
    lastStart = performance.now();
  });
  return startQueue;
}
async function request(target, options, format = "json") {
  const intervalMs = options.requestIntervalMs ?? DEFAULT_PARAMS.market.requestIntervalMs;
  if (!Number.isInteger(intervalMs) || intervalMs < 0 || intervalMs > 60000)
    throw new MarketDataError("腾讯行情请求间隔必须是 0–60000 的整数（毫秒）", false);
  try {
    await waitForRequestSlot(intervalMs);
    // 排队或冷却结束后再生成带时间戳的请求，重试时也重新签名。
    const { url, headers } = typeof target === "function" ? target() : { url: target, headers: HEADERS };
    const response = await (options.fetch ?? globalThis.fetch)(url, { headers, signal: AbortSignal.timeout(options.timeoutMs ?? 8000) });
    if (!response.ok) {
      const { status } = response;
      if (status === 429) cooldownUntil = performance.now() + COOLDOWN_MS;
      try { await response.body?.cancel(); } catch { /* 保留原始 HTTP 状态 */ }
      const retryable = status === 408 || status === 429 || (status >= 500 && status !== 501);
      throw new MarketDataError(`行情接口 HTTP ${status}`, retryable, status);
    }
    if (format === "jsonp") return await response.text();
    if (format === "gbk") return new TextDecoder("gbk").decode(await response.arrayBuffer());
    if (format === "kline_day" || format === "kline_dayqfq") {
      // newfqkline 返回固定变量赋值或 JSON。只去掉预期前缀，不执行响应中的脚本。
      const body = (await response.text()).trim();
      const assignment = new RegExp("^" + format + "\\s*=\\s*");
      return JSON.parse(body.replace(assignment, "").replace(/;$/, ""));
    }
    return await response.json();
  } catch (error) {
    if (error instanceof MarketDataError) throw error;
    if (error.name === "TimeoutError" || error.name === "AbortError") throw new MarketDataError("行情请求超时");
    if (error instanceof SyntaxError) throw new MarketDataError("行情接口返回非 JSON 数据");
    throw new MarketDataError("无法连接行情接口，请检查网络或代理设置");
  }
}
async function retry(action, options) {
  const retries = options.retries ?? 2;
  for (let attempt = 0; ; attempt++) {
    try { return { value: await action(), retried: attempt }; }
    catch (error) {
      if (error.retryable === false || attempt >= retries) { error.attempts = attempt + 1; throw error; }
      await sleep((options.retryDelayMs ?? 500) * 2 ** attempt);
    }
  }
}
export async function fetchQuotes(codes, options = {}) {
  const unique = [...new Set(codes.map(fullCode))], batchSize = options.batchSize ?? 150, workers = options.workers ?? 5;
  if (!Number.isInteger(batchSize) || batchSize < 1 || !Number.isInteger(workers) || workers < 1 || workers > 16
    || !Number.isInteger(options.retries ?? 2) || (options.retries ?? 2) < 0 || (options.retryDelayMs ?? 500) < 0) throw new Error("行情批次/并发/重试参数无效");
  const batches = []; for (let i = 0; i < unique.length; i += batchSize) batches.push(unique.slice(i, i + batchSize));
  const report = { requested_codes: unique.length, total_batches: batches.length, successful_batches: 0, failed_batches: 0,
    retrieved_codes: 0, retry_count: 0, partial: false, failures: [] };
  const quotes = {};
  await mapLimit(batches, workers, async (batch, i) => {
    try {
      const { value, retried } = await retry(async () => parseQuoteText(await request(ENDPOINTS.quotes + batch.join(","), options, "gbk"), batch), options);
      Object.assign(quotes, value); report.successful_batches++; report.retry_count += retried;
    } catch (error) {
      report.failed_batches++; report.retry_count += (error.attempts ?? 1) - 1;
      report.failures.push({ batch: i + 1, codes: batch, attempts: error.attempts ?? 1, error: error.message });
    }
  });
  report.failures.sort((a, b) => a.batch - b.batch); report.retrieved_codes = Object.keys(quotes).length;
  report.partial = report.failed_batches > 0 && report.successful_batches > 0;
  if (batches.length && report.failed_batches === batches.length) throw new MarketDataError(`行情快照获取失败：全部 ${batches.length} 个批次失败。${[...new Set(report.failures.map((f) => f.error))].join("；")}`);
  return { quotes, diagnostics: report };
}
export function quoteToStock(code, f) {
  const n = (i) => number(f[i]);
  const price = n(3), pct = n(32), turnover = n(38), vr = n(49), pc = n(4), high = n(33), low = n(34), inner = n(8), outer = n(7);
  if (!(price > 0) || (turnover === 0 && vr === 0)) return null;
  // 无涨跌幅限制的新股/异常涨幅排除，避免把异常值伪装成 0%。
  if (Math.abs(pct) > limitOf(code) + 0.5) return null;
  return { full_code: code, code: f[2], name: f[1], price, prev_close: pc, open: n(5), high, low, pct,
    turnover, vol_ratio: vr, volume: n(36), amount_wan: n(37), amount: n(37) === null ? null : n(37) * 1e4,
    float_mv: n(44) === null ? null : n(44) * 1e8, amplitude: pc > 0 && high !== null && low !== null ? (high - low) / pc * 100 : null,
    buy_ratio: inner > 0 && outer !== null ? outer / inner : inner === 0 ? 0 : null, limit_up: n(47), limit_down: n(48), quote_time: f[30] };
}
export async function fetchBoardSnapshot(board, options = {}) {
  if (!Object.hasOwn(BOARD_CONFIG, board)) throw new Error("board 必须是 cyb、main、scb 或 all");
  const codes = options.codes ?? BOARD_CONFIG[board].prefixes.flatMap((p) => Array.from({ length: 1000 }, (_, i) => p + String(i).padStart(3, "0")));
  const { quotes, diagnostics } = await fetchQuotes(codes, options);
  const receivedAt = new Date().toISOString();
  const stocks = Object.entries(quotes).map(([code, fields]) => quoteToStock(code, fields)).filter(Boolean);
  if (!stocks.length) throw new MarketDataError(`${BOARD_CONFIG[board].name}行情数据为空，请检查网络或证券代码`);
  return { board, board_name: BOARD_CONFIG[board].name, stocks, quote_fetch: diagnostics, receivedAt };
}
export function parseKline(data, code, raw = false) {
  if (data?.code != null && String(data.code) !== "0") throw new MarketDataError(`${code} 日K业务响应异常`, false);
  const node = data?.data?.[code];
  if (!node) throw new MarketDataError(`${code} 日K响应缺少数据节点`);
  if (raw && !node.day?.length) throw new MarketDataError(code + " 缺少不复权日K，涨停基因仅使用同源收盘记录", false);
  const rows = raw ? node.day : node.qfqday?.length ? node.qfqday : node.day ?? [];
  if (!Array.isArray(rows)) throw new MarketDataError(`${code} 日K格式异常`);
  // 新接口第七列在普通交易日也有 {}，只有非空事件对象才表示除权等公司行为。
  const bars = rows.filter(r => Array.isArray(r) && r.length >= 6).map(r => ({
    date: isoDay(r[0]), open: number(r[1]), close: number(r[2]), high: number(r[3]), low: number(r[4]), volume: number(r[5]),
    ...(raw && r[6] && typeof r[6] === "object" && Object.keys(r[6]).length ? { corporateAction: true, ex: r[6] } : {}),
  })).filter(b => b.date && b.open > 0 && b.close > 0 && b.high > 0 && b.low > 0 && b.volume !== null && b.volume >= 0);
  if (!bars.length) throw new MarketDataError(`${code} 日K无有效记录`, false);
  return bars.sort((a, b) => a.date.localeCompare(b.date));
}
export async function fetchKline(code, options = {}) {
  code = fullCode(code); const count = options.count ?? 80;
  if (!Number.isInteger(count) || count < 20 || count > 320) throw new Error("日K数量必须是 20–320 的整数");
  const raw = options.adjustment === "raw";
  const param = `${code},day,,,${count},${raw ? "" : "qfq"}`;
  const name = raw ? "kline_day" : "kline_dayqfq";
  const url = `${ENDPOINTS.kline}?_var=${name}&param=${param}`;
  const date = isoDay(options.tradeDate);
  // 当日由快照补齐。历史至少要到前一交易日，不能跨过缺失的交易日拼接。
  const previous = date && previousTradingDays(date, 1)[0];
  const check = bars => {
    if (previous && bars.at(-1).date < previous) throw new MarketDataError(`${code} 日K仅到 ${bars.at(-1).date}`);
    return bars;
  };
  return withFallback(code, options, raw ? "raw" : "qfq",
    async () => check(parseKline(await request(url, options, name), code, raw)),
    async (attempt) => {
      const target = thsRequest(code, raw ? "00" : "01", attempt ? "last320" : "last600");
      const bars = parseThsKline(await request(() => target, options, "jsonp"), target, code);
      return check(bars).slice(-count);
    });
}

async function withFallback(code, options, adjustment, primary, secondary) {
  try {
    return await primary();
  } catch (error) {
    if (options.tencentOnly || !(error instanceof MarketDataError)) throw error;
    const log = adjustment ? options.klineFallbacks : options.minuteFallbacks;
    const kind = adjustment ? (adjustment === "raw" ? "不复权日K" : "前复权日K") : "分时";
    let attempt = 0;
    try {
      const result = await retry(() => secondary(attempt++), {
        ...options, retries: Math.max(0, (options.retries ?? 2) - 1),
      });
      log?.push({ code, ...(adjustment ? { adjustment } : {}), from: "tencent", to: "ths", reason: error.message, retries: result.retried });
      return result.value;
    } catch (fallback) {
      throw new MarketDataError(`${code} ${kind}腾讯接口失败（${error.message}），同花顺接口失败（${fallback.message}）`, false);
    }
  }
}
// 腾讯 day 为未复权元价。保留至少五个先前成交日，避开新股上市初期。
// 同日收盘快照有直接涨停价时优先使用。不能用 qfqday 或近似涨幅替代。
export function tencentDailyCloses(stock, bars, date, calendars) {
  const rows = new Map(), limitPct = limitOf(stock.full_code);
  // 同花顺没有逐日除权事件，不能当作腾讯同源涨停证据。
  if (bars.some(b => b.source === "ths") || stock.isST || /^(N|C)/.test(stock.name)) return rows;
  const toCents = v => v > 0 && Math.abs(v * 100 - Math.round(v * 100)) < 1e-6 ? Math.round(v * 100) : null;
  const end = isoDay(date);
  const history = [...new Map(bars.filter(b => isoDay(b.date) && isoDay(b.date) < end && b.volume > 0)
    .map(b => [isoDay(b.date), { ...b, date: isoDay(b.date) }])).values()].sort((a,b) => a.date.localeCompare(b.date));
  for (let i = 5; i < history.length; i++) {
    const row = history[i], prev = history[i-1];
    if (row.corporateAction || previousTradingDays(row.date, 1, calendars)[0] !== prev.date) continue;
    const prevCents = toCents(prev.close), closeCents = toCents(row.close), highCents = toCents(row.high);
    if (!prevCents || !closeCents || !highCents) continue;
    const limitCents = Math.max(prevCents + 1, Math.floor((prevCents * (100 + limitPct) + 50) / 100));
    if (closeCents > highCents || highCents > limitCents) continue;
    rows.set(row.date, { closeCents, limitCents, prevCents, limitPct, origin: "tencent-day" });
  }
  return rows;
}

export function parseMinutes(data, code) {
  const node = data?.data?.[code]?.data;
  if (!node || !Array.isArray(node.data)) throw new MarketDataError(`${code} 分时响应格式异常`);
  return parseMinuteRows(node.date, node.data.map(row => String(row).trim().split(/\s+/)));
}
function parseMinuteRows(date, rows) {
  const points = [], seen = new Set();
  for (const [time, priceValue, volumeValue, amountValue] of rows) {
    const price = number(priceValue), volume = number(volumeValue), amount = number(amountValue);
    if (!/^\d{4}$/.test(time) || !(price > 0) || volume === null || volume < 0 || seen.has(time)) continue;
    seen.add(time); let avg = null;
    if (volume > 0 && amount !== null) {
      avg = amount / volume; if (avg > price * 20) avg /= 100;
      if (!(avg > price * 0.5 && avg < price * 1.5)) avg = null;
    }
    points.push({ time, price, cum_vol: volume, avg });
  }
  points.sort((a, b) => a.time.localeCompare(b.time));
  let estimated = false;
  if (points.some((p) => p.avg === null)) {
    estimated = true; let totalVolume = 0, totalAmount = 0, lastVolume = 0;
    for (const p of points) {
      const delta = Math.max(p.cum_vol - lastVolume, 0); lastVolume = p.cum_vol; totalVolume += delta; totalAmount += delta * p.price;
      p.avg = totalVolume > 0 ? totalAmount / totalVolume : p.price;
    }
  }
  return { date: String(date ?? ""), points, avg_estimated: estimated };
}
function parseSignedMinutes(payload, code, regularSessionOnly) {
  if (payload?.code != null && Number(payload.code) !== 0) {
    throw new MarketDataError(`${code} 分时业务错误 code=${payload.code}`, false);
  }
  const { stockCode, fs } = payload?.data ?? {};
  if (stockCode && stockCode !== code) throw new MarketDataError(`${code} 分时证券代码不匹配`, false);
  const day = fs?.fsList?.[0];
  if ((fs?.fsType && fs.fsType !== "d1") || !isoDay(day?.date) || !Array.isArray(day?.pointList)) {
    throw new MarketDataError(`${code} 分时响应格式异常`, false);
  }
  // vol 是累计成交量，科创板按股、其他板块按手，amt 是累计元。盘后固定价格成交只用于行情展示。
  const rows = [];
  for (const point of day.pointList) {
    const time = String(point?.tm ?? "");
    if (!/^(?:[01]\d|2[0-3])[0-5]\d$/.test(time) || (regularSessionOnly && time > "1500")) continue;
    rows.push([time, point.pix, point.vol, point.amt]);
  }
  const minutes = parseMinuteRows(normDate(day.date), rows);
  if (!minutes.points.length) throw new MarketDataError(`${code} 分时无有效记录`, false);
  return minutes;
}
export async function fetchMinutes(code, options = {}) {
  code = fullCode(code);
  const signed = () => buildSignedRequest({ app: "wzq", code, "fs.type": "d1", needDataType: "fs,qt" });
  const check = minutes => {
    if (options.tradeDate && minutes.date !== normDate(options.tradeDate)) {
      throw new MarketDataError(`${code} 分时日期 ${minutes.date} 与快照不一致`, false);
    }
    return minutes;
  };
  return withFallback(code, options, null,
    async () => check(parseSignedMinutes(await request(signed, options), code, options.regularSessionOnly)),
    async () => {
      const target = thsRequest(code);
      return check(parseThsMinutes(await request(() => target, options, "jsonp"), target, code, options.regularSessionOnly));
    });
}
export async function fetchIndexData(options = {}) {
  const codes = options.indexCodes ?? Object.keys(INDEX_NAMES), warnings = [], indexes = {};
  let quotes = {};
  try { const result = await fetchQuotes(codes, options); quotes = result.quotes; for (const f of result.diagnostics.failures) warnings.push(f.error); }
  catch (error) { warnings.push(`指数快照：${error.message}`); }
  await mapLimit(codes, 3, async (code) => {
    let minutes = { date: "", points: [] };
    try { minutes = await fetchMinutes(code, { ...options, tradeDate: quotes[code]?.[30]?.slice(0, 8) ?? options.tradeDate }); } catch (error) { warnings.push(error.message); }
    const f = quotes[code];
    indexes[code] = { code, name: INDEX_NAMES[code], price: f ? number(f[3]) : null, pct: f ? number(f[32]) : null,
      prev_close: f ? number(f[4]) : null, minutes, quote_time: f?.[30] ?? "" };
  });
  return { indexes, warnings };
}
const rawCount = p => Math.max(toiEnabled(p) ? 22 : 20, requiredHistoryDays(p));

// 仅对可能达到事件门槛的证券下载历史分时。年初若日历待补，先保存最近 21 根日线。
async function loadToiHistory(code, day, raw, options) {
  const bars = raw.filter(b => b.date < day).slice(-21);
  if (!bars.length || bars.some(b => b.source === "ths")) return { error:"缺少腾讯不复权日线或除权标记" };
  const history = {};
  for (const b of bars) {
    if (history[b.date]) return { error:"日线日期重复" };
    history[b.date] = { o:b.open, c:b.close, v:b.volume, ...(b.ex ? { ex:b.ex } : {}) };
  }
  const check = evaluateToi(history, day);
  if (check.eventCount < 4 && previousTradingDays(day, 21).length === 21) return history;
  // 22 × 241 点，给选股日及边界留出余量。只保存前一交易日及更早的汇总。
  const target = thsRequest(code, "60", "last5302");
  try {
    const text = await request(() => target, options, "jsonp");
    const volumes = parseThsToi(text, target, code, bars);
    for (const b of bars) Object.assign(history[b.date], volumes[b.date]);
  } catch (error) {
    for (const b of bars) history[b.date].reason = "历史分时获取失败：" + error.message;
  }
  return history;
}

// 定时研究提前取历史日 K。预取快照仅用于决定预取范围，不能直接参与决策。
export async function preloadStudyHistory(config,day,options={}) {
  options = { requestIntervalMs: config.market?.requestIntervalMs ?? DEFAULT_PARAMS.market.requestIntervalMs, ...options };
  const p=strategyParams(config), byCode=new Map();
  const {stocks}=await fetchBoardSnapshot(p.board,options);
  const {candidates}=prepareCandidates(stocks,p);
  const count=rawCount(p);
  await mapLimit(candidates,4,async s=>{
    if(isoDay(s.quote_time.slice(0,8))!==day || options.stopped?.())return;
    const klineFallbacks=[];
    const [adjusted,raw]=await Promise.allSettled([
      fetchKline(s.full_code,{...options,tradeDate:day,klineFallbacks}),fetchKline(s.full_code,{...options,tradeDate:day,klineFallbacks,count,adjustment:"raw"})
    ]);
    const past=r=>r.status==="fulfilled"?r.value.filter(b=>isoDay(b.date)<day):null;
    const entry = {adjusted:past(adjusted), raw:past(raw), klineFallbacks};
    if (toiEnabled(p) && entry.raw && !options.stopped?.())
      entry.toiHistory = await loadToiHistory(s.full_code, day, entry.raw, options);
    byCode.set(s.full_code,entry);
  });
  return {day,byCode};
}
/** 全板快照 → 前80候选深度取数 → 八步评分；行情失败与缺口均显式返回。 */
export async function screenLive(config, options = {}) {
  const p = strategyParams(config);
  checkIfindPreflight(p,options);
  const snapshot = await fetchBoardSnapshot(p.board, options), prepared = prepareCandidates(snapshot.stocks, p);
  const reports = loadIfind(prepared.candidates, p, options);
  const neededIndexes = [...new Set(prepared.candidates.map((s) => indexFor(s.full_code)))];
  if (!neededIndexes.length && !options.codes) neededIndexes.push(p.board==="cyb"?"sz399006":p.board==="scb"?"sh000688":"sh000001");
  const minuteOptions = { ...options, minuteFallbacks: [], regularSessionOnly: true };
  const { indexes, warnings } = neededIndexes.length ? await fetchIndexData({ ...minuteOptions, indexCodes: neededIndexes }) : { indexes: {}, warnings: [] };
  // 即使关闭加分或切到 V1，连板风控也要有 5 个交易日及计算涨停价所需的前序日 K。
  const deepData = {}, deepErrors = [], rawDays = new Map(), count = rawCount(p);
  const klineOptions = { ...options, klineFallbacks: [] };
  await mapLimit(prepared.candidates, options.deepWorkers ?? 8, async (s) => {
    const cache=options.studyHistory;
    const cached=cache && cache.day===isoDay(s.quote_time.slice(0,8))?cache.byCode.get(s.full_code):null;
    const tradeDate = s.quote_time.slice(0, 8);
    if (cached?.klineFallbacks) klineOptions.klineFallbacks.push(...cached.klineFallbacks);
    const jobs = [cached?.adjusted?.length?cached.adjusted:fetchKline(s.full_code,{...klineOptions,tradeDate}),
      fetchMinutes(s.full_code, {...minuteOptions,tradeDate})];
    jobs.push(cached?.raw?.length?cached.raw:fetchKline(s.full_code,{...klineOptions,tradeDate,count,adjustment:"raw"}));
    const results = await Promise.allSettled(jobs);
    if (results[2]?.status === "fulfilled") rawDays.set(s.full_code, results[2].value);
    deepData[s.full_code] = { kline: results[0].status === "fulfilled" ? results[0].value : [], minutes: results[1].status === "fulfilled" ? results[1].value : { date: "", points: [] } };
    if (toiEnabled(p)) {
      deepData[s.full_code].toiHistory = cached?.toiHistory ??
        await loadToiHistory(s.full_code, isoDay(tradeDate), rawDays.get(s.full_code) ?? [], options);
    }
    for (const r of results) if (r.status === "rejected") deepErrors.push(`${s.code}：${r.reason.message}`);
    if (deepData[s.full_code].minutes.avg_estimated) deepErrors.push(`${s.code} 分时均价由分钟成交量加权估算`);
  });
  // 腾讯休市时返回最后交易日数据，不能把它标为今天的交易信号。
  const quoteDate = snapshot.stocks.reduce((d, s) => normDate(s.quote_time) > d ? normDate(s.quote_time) : d, "");
  const tradeDate = options.tradeDate ?? (quoteDate ? `${quoteDate.slice(0, 4)}-${quoteDate.slice(4, 6)}-${quoteDate.slice(6)}` : shanghaiDate());
  // 新年度若尚未配置休市表，用同源上证指数的交易日期补齐窗口，每轮最多取一次。
  const sessions = {};
  if (prepared.candidates.length && previousTradingDays(tradeDate, count).length < count) {
    try {
      const indexDays = await fetchKline("sh000001", { ...klineOptions, count: Math.max(20, count + 1), adjustment: "raw" });
      if (!indexDays.some(b => isoDay(b.date) === tradeDate)) throw new Error("上证指数日 K 未覆盖选股日");
      for (const b of indexDays) {
        const d = isoDay(b.date);
        if (d) (sessions[d.slice(0, 4)] ??= new Set()).add(d);
      }
    } catch (e) { warnings.push("补充交易日历失败：" + e.message); }
  }
  const loadHistory = candidates => {
    const stored = options.loadHistory?.(candidates, tradeDate);
    const closes = new Map(), calendars = { ...sessions, ...stored?.calendars };
    for (const stock of candidates) {
      const code = stock.full_code, end = normDate(stock.quote_time) || tradeDate;
      const days = tencentDailyCloses(stock, rawDays.get(code) ?? [], end, calendars);
      for (const [day, value] of stored?.closes?.get(code) ?? []) days.set(day, value);
      closes.set(code, days);
    }
    evidence.closes=[...closes].map(([code,values])=>[code,[...values]]);
    return { provider: "tencent", closes, calendars };
  };
  for (const [code, report] of await reports) deepData[code].ifind = report;
  const evidence=clipEvidence(snapshot.stocks,deepData,indexes,tradeDate);
  const result = screenCandidates(snapshot.stocks, config, { ...options, tradeDate, indexData: indexes, deepData, loadHistory, evidence });
  if (toiEnabled(p)) result.market.toi_source = "腾讯不复权日线 + 同花顺 1 分钟（09:30 竞价代理）";
  result.market.kline_fallbacks = klineOptions.klineFallbacks;
  result.market.minute_fallbacks = minuteOptions.minuteFallbacks;
  if (minuteOptions.minuteFallbacks.length) warnings.push(`腾讯分时异常，已切换同花顺补齐 ${minuteOptions.minuteFallbacks.length} 个请求`);
  if (klineOptions.klineFallbacks.length) warnings.push(`腾讯日 K 异常，已切换同花顺补齐 ${klineOptions.klineFallbacks.length} 个请求`);
  if (result.market.kline_fallbacks.some(r => r.adjustment === "raw")) warnings.push("同花顺不复权日 K 缺少除权事件标记，涨停与连板判断仅使用已有的同源收盘记录");
  if (snapshot.quote_fetch.partial) warnings.push(`行情不完整：${snapshot.quote_fetch.failed_batches}/${snapshot.quote_fetch.total_batches} 个批次失败，排名仅基于成功数据`);
  if (tradeDate !== shanghaiDate()) warnings.push(`当前行情属于 ${tradeDate}，不是今天的实时信号`);
  result.warnings.push(...warnings, ...deepErrors); result.market.quote_fetch = snapshot.quote_fetch;
  result.market.snapshot_received_at = snapshot.receivedAt;
  result.market.indexes = Object.values(indexes).map(({ minutes: _m, ...i }) => i);
  result.market.data_warnings = [...warnings, ...deepErrors]; result.market.flat = result.total - result.market.up - result.market.down;
  return { ...result, source: result.stats.toi?.evaluated || result.market.kline_fallbacks.length || result.market.minute_fallbacks.length ? "腾讯财经 + 同花顺" : "腾讯财经", quoteSnapshot: snapshot.stocks, evidence };
}
