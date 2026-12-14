/** 腾讯行情接入，移植 market.py；仅访问固定公共行情端点，无额外运行依赖。 */
import { BOARD_CONFIG, INDEX_NAMES, fullCode, indexFor, limitOf, number, normDate, prepareCandidates, screenCandidates, shanghaiDate, strategyParams } from "./strategy.js";
export class MarketDataError extends Error {
  constructor(message, retryable = true) { super(message); this.name = "MarketDataError"; this.retryable = retryable; }
}
const HEADERS = { "User-Agent": "Mozilla/5.0", Referer: "https://gu.qq.com/" };
export const ENDPOINTS = {
  quotes: "https://qt.gtimg.cn/q=", kline: "https://web.ifzq.gtimg.cn/appstock/app/fqkline/get",
  minutes: "https://web.ifzq.gtimg.cn/appstock/app/minute/query",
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
const REQUEST_INTERVAL_MS = 150, COOLDOWN_MS = 2000;
let startQueue = Promise.resolve(), nextStart = 0;
// 所有腾讯请求（含重试）按顺序发出，无需等待上一条响应。
function waitForRequestSlot() {
  startQueue = startQueue.then(async () => {
    // 等待期间其他请求可能收到 429，醒来后重新检查冷却时间。
    while (performance.now() < nextStart) await sleep(Math.ceil(nextStart - performance.now()));
    nextStart = performance.now() + REQUEST_INTERVAL_MS;
  });
  return startQueue;
}
async function request(url, options, format = "json") {
  try {
    await waitForRequestSlot();
    const response = await (options.fetch ?? globalThis.fetch)(url, { headers: HEADERS, signal: AbortSignal.timeout(options.timeoutMs ?? 8000) });
    if (!response.ok) {
      const { status } = response;
      if (status === 429) nextStart = performance.now() + COOLDOWN_MS;
      try { await response.body?.cancel(); } catch { /* 保留原始 HTTP 状态 */ }
      const retryable = status === 408 || status === 429 || (status >= 500 && status !== 501);
      throw new MarketDataError(`行情接口 HTTP ${status}`, retryable);
    }
    if (format === "gbk") return new TextDecoder("gbk").decode(await response.arrayBuffer());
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
    buy_ratio: inner > 0 && outer !== null ? outer / inner : inner === 0 ? 0 : null, limit_up: n(47), quote_time: f[30] };
}
export async function fetchBoardSnapshot(board, options = {}) {
  if (!Object.hasOwn(BOARD_CONFIG, board)) throw new Error("board 必须是 cyb、main、scb 或 all");
  const codes = options.codes ?? BOARD_CONFIG[board].prefixes.flatMap((p) => Array.from({ length: 1000 }, (_, i) => p + String(i).padStart(3, "0")));
  const { quotes, diagnostics } = await fetchQuotes(codes, options);
  const stocks = Object.entries(quotes).map(([code, fields]) => quoteToStock(code, fields)).filter(Boolean);
  if (!stocks.length) throw new MarketDataError(`${BOARD_CONFIG[board].name}行情数据为空，请检查网络或证券代码`);
  return { board, board_name: BOARD_CONFIG[board].name, stocks, quote_fetch: diagnostics };
}
export function parseKline(data, code) {
  const node = data?.data?.[code];
  if (!node) throw new MarketDataError(`${code} 日K响应缺少数据节点`);
  const rows = node.qfqday?.length ? node.qfqday : node.day ?? [];
  if (!Array.isArray(rows)) throw new MarketDataError(`${code} 日K格式异常`);
  return rows.filter((r) => Array.isArray(r) && r.length >= 6).map((r) => ({ date: String(r[0]), open: number(r[1]), close: number(r[2]), high: number(r[3]), low: number(r[4]), volume: number(r[5]) }))
    .filter((b) => b.close > 0 && b.volume !== null && b.volume >= 0 && normDate(b.date).length === 8).sort((a, b) => a.date.localeCompare(b.date));
}
export async function fetchKline(code, options = {}) {
  code = fullCode(code); const count = options.count ?? 80;
  if (!Number.isInteger(count) || count < 20 || count > 320) throw new Error("日K数量必须是 20–320 的整数");
  return (await retry(async () => parseKline(await request(`${ENDPOINTS.kline}?param=${code},day,,,${count},qfq`, options), code), options)).value;
}
export function parseMinutes(data, code) {
  const node = data?.data?.[code]?.data;
  if (!node || !Array.isArray(node.data)) throw new MarketDataError(`${code} 分时响应格式异常`);
  const points = [], seen = new Set();
  for (const row of node.data) {
    const parts = String(row).trim().split(/\s+/), [time] = parts, price = number(parts[1]), volume = number(parts[2]);
    if (parts.length < 3 || !/^\d{4}$/.test(time) || !(price > 0) || volume === null || volume < 0 || seen.has(time)) continue;
    seen.add(time); let avg = null;
    if (parts.length >= 4 && volume > 0 && number(parts[3]) !== null) {
      avg = number(parts[3]) / volume; if (avg > price * 20) avg /= 100;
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
  return { date: String(node.date ?? ""), points, avg_estimated: estimated };
}
export async function fetchMinutes(code, options = {}) {
  code = fullCode(code);
  return (await retry(async () => parseMinutes(await request(`${ENDPOINTS.minutes}?code=${code}`, options), code), options)).value;
}
export async function fetchIndexData(options = {}) {
  const codes = options.indexCodes ?? Object.keys(INDEX_NAMES), warnings = [], indexes = {};
  let quotes = {};
  try { const result = await fetchQuotes(codes, options); quotes = result.quotes; for (const f of result.diagnostics.failures) warnings.push(f.error); }
  catch (error) { warnings.push(`指数快照：${error.message}`); }
  await mapLimit(codes, 3, async (code) => {
    let minutes = { date: "", points: [] };
    try { minutes = await fetchMinutes(code, options); } catch (error) { warnings.push(error.message); }
    const f = quotes[code];
    indexes[code] = { code, name: INDEX_NAMES[code], price: f ? number(f[3]) : null, pct: f ? number(f[32]) : null,
      prev_close: f ? number(f[4]) : null, minutes, quote_time: f?.[30] ?? "" };
  });
  return { indexes, warnings };
}
/** 全板快照 → 前80候选深度取数 → 八步评分；行情失败与缺口均显式返回。 */
export async function screenLive(config, options = {}) {
  const p = strategyParams(config), snapshot = await fetchBoardSnapshot(p.board, options), prepared = prepareCandidates(snapshot.stocks, p);
  const neededIndexes = [...new Set(prepared.candidates.map((s) => indexFor(s.full_code)))];
  const { indexes, warnings } = neededIndexes.length ? await fetchIndexData({ ...options, indexCodes: neededIndexes }) : { indexes: {}, warnings: [] };
  const deepData = {}, deepErrors = [];
  await mapLimit(prepared.candidates, options.deepWorkers ?? 8, async (s) => {
    const results = await Promise.allSettled([fetchKline(s.full_code, options), fetchMinutes(s.full_code, options)]);
    deepData[s.full_code] = { kline: results[0].status === "fulfilled" ? results[0].value : [], minutes: results[1].status === "fulfilled" ? results[1].value : { date: "", points: [] } };
    for (const r of results) if (r.status === "rejected") deepErrors.push(`${s.code}：${r.reason.message}`);
    if (deepData[s.full_code].minutes.avg_estimated) deepErrors.push(`${s.code} 分时均价由分钟成交量加权估算`);
  });
  // 腾讯休市时返回最后交易日数据，不能把它标为今天的交易信号。
  const quoteDate = snapshot.stocks.reduce((d, s) => normDate(s.quote_time) > d ? normDate(s.quote_time) : d, "");
  const tradeDate = options.tradeDate ?? (quoteDate ? `${quoteDate.slice(0, 4)}-${quoteDate.slice(4, 6)}-${quoteDate.slice(6)}` : shanghaiDate());
  const result = screenCandidates(snapshot.stocks, config, { ...options, tradeDate, indexData: indexes, deepData });
  if (snapshot.quote_fetch.partial) warnings.push(`行情不完整：${snapshot.quote_fetch.failed_batches}/${snapshot.quote_fetch.total_batches} 个批次失败，排名仅基于成功数据`);
  if (tradeDate !== shanghaiDate()) warnings.push(`当前行情属于 ${tradeDate}，不是今天的实时信号`);
  result.warnings.push(...warnings, ...deepErrors); result.market.quote_fetch = snapshot.quote_fetch;
  result.market.indexes = Object.values(indexes).map(({ minutes: _m, ...i }) => i);
  result.market.data_warnings = [...warnings, ...deepErrors]; result.market.flat = result.total - result.market.up - result.market.down;
  return { ...result, source: "腾讯财经", quoteSnapshot: snapshot.stocks };
}
