import assert from "node:assert/strict";
import { ENDPOINTS, MarketDataError, fetchQuotes, fetchBoardSnapshot, fetchKline, fetchMinutes, parseQuoteText, parseKline, parseMinutes, quoteToStock, screenLive } from "../lib/market.js";
import { DEFAULT_PARAMS } from "../lib/engine.js";
import { quoteRecord, marketFetch, tradeDate } from "./fixtures/strategy-data.mjs";
const code = "sz300001", text = quoteRecord(code);
const fields = parseQuoteText(text, [code])[code], stock = quoteToStock(code, fields);
assert.equal(stock.float_mv, 100e8); assert.equal(stock.amount, 20000 * 1e4); assert.equal(stock.volume, 10000); assert.equal(stock.buy_ratio, 1.6);
assert.ok(Math.abs(stock.amplitude - (20.1 - 19.3) / 19.2 * 100) < 1e-8);
assert.throws(() => parseQuoteText("", [code]), /空内容/); assert.throws(() => parseQuoteText('v_sz300001="1~bad";', [code]), /字段不足/);
assert.throws(() => parseQuoteText('v_sz300001="broken;', [code]), /不完整/);
assert.deepEqual(parseQuoteText('v_pv_none_match="1";', [code]), {});
assert.deepEqual(parseQuoteText('v_sz300001="";', [code]), {});
assert.equal(Object.keys(parseQuoteText(text + '\nv_sz300002="";', [code])).length, 1);
const none = await fetchQuotes([code], { fetch: async () => ({ ok: true, arrayBuffer: async () => new TextEncoder().encode('v_pv_none_match="1";').buffer }) });
assert.equal(none.diagnostics.successful_batches, 1); assert.equal(none.diagnostics.retrieved_codes, 0);
// GBK中文名与指数代码在请求层正确解析。
const before = new TextEncoder().encode(text.split("Sample")[0]), after = new TextEncoder().encode(text.split("Sample")[1]);
const bytes = new Uint8Array([...before, 0xb2, 0xe2, 0xca, 0xd4, ...after]);
assert.equal((await fetchQuotes([code], { fetch: async () => ({ ok: true, arrayBuffer: async () => bytes.buffer }) })).quotes[code][1], "测试");
const fetch = marketFetch();
const snapshot = await fetchBoardSnapshot("cyb", { codes: [code], fetch }); assert.equal(snapshot.stocks.length, 1);
let calls = 0;
const recovered = await fetchQuotes([code], { retryDelayMs: 0, fetch: async (url) => ++calls === 1 ? { ok: false, status: 429 } : fetch(url) });
assert.equal(calls, 2); assert.equal(recovered.diagnostics.retry_count, 1);
// 501 只跳过当前批次，后续快照、日 K 和分时继续按正常间隔发出。
const starts = [], paced = { batchSize: 1, fetch: async (url) => {
  starts.push(performance.now());
  return starts.length === 1 ? { ok: false, status: 501 } : fetch(url);
} };
const [skipped] = await Promise.all([fetchQuotes([code, "sz300002"], paced), fetchKline(code, paced), fetchMinutes(code, paced)]);
assert.equal(skipped.diagnostics.retry_count, 0);
assert.equal(skipped.diagnostics.failures[0].attempts, 1);
assert.match(skipped.diagnostics.failures[0].error, /HTTP 501/);
assert.ok(skipped.quotes.sz300002);
assert.equal(starts.length, 4);
assert.ok(starts[1] - starts[0] < 1500, "501 不应触发 2 秒暂停");
for (let i = 1; i < starts.length; i++) assert.ok(starts[i] - starts[i - 1] >= 140, "并发请求应错开发出");
const partial = await fetchQuotes([code, "sz300002"], { batchSize: 1, retries: 0, fetch: async (url) => String(url).endsWith("sz300002") ? { ok: false, status: 503 } : fetch(url) });
assert.equal(partial.diagnostics.failed_batches, 1); assert.equal(partial.diagnostics.partial, true);
await assert.rejects(() => fetchQuotes([code], { retries: 0, fetch: async () => ({ ok: false, status: 403 }) }), /全部 1 个批次失败/);
assert.deepEqual(parseKline({ data: { [code]: { qfqday: [["2026-12-01", "19", "20", "21", "18", "1000"]] } } }, code)[0], { date: "2026-12-01", open: 19, close: 20, high: 21, low: 18, volume: 1000 });
// 使用腾讯两种线上结构。备用多出空对象、换手率和金额，归一后应与原来六列一致。
const firstSix = ["2026-12-11", "36.860", "44.150", "44.150", "36.860", "46015.000"];
const extended = ["2026-12-11", "36.86", "44.15", "44.15", "36.86", "46015.00", {}, "27.27", "19483.32", ""];
const payload = (key, rows) => ({ code: 0, data: { [code]: { [key]: rows } } });
const success = data => ({ ok: true, json: async () => data, text: async () => JSON.stringify(data) });
const proxy = (key, rows, name) => ({ ok: true, text: async () => name + "=" + JSON.stringify(payload(key, rows)) + ";" });
const endpoints = [];
const direct = await fetchKline(code, { count: 320, fetch: async url => {
  endpoints.push(url); return success(payload("qfqday", [firstSix]));
} });
assert.deepEqual(endpoints, [ENDPOINTS.kline + "?param=sz300001,day,,,320,qfq"]);
const recoveredBars = await fetchKline(code, { count: 320, fetch: async url => {
  endpoints.push(url);
  return url.startsWith(ENDPOINTS.klineBackup) ? proxy("qfqday", [extended], "kline_dayqfq") : { ok: false, status: 501 };
} });
assert.deepEqual(recoveredBars, direct);
assert.deepEqual(endpoints.slice(1), [endpoints[0], ENDPOINTS.klineBackup + "?_var=kline_dayqfq&param=sz300001,day,,,320,qfq"]);
const switches = [];
const raw = await fetchKline(code, { adjustment: "raw", count: 26, retries: 0, klineFallbacks: switches, fetch: async url => {
  if (url.startsWith(ENDPOINTS.kline)) return success(payload("day", []));
  assert.equal(url, ENDPOINTS.klineBackup + "?_var=kline_day&param=sz300001,day,,,26,");
  return proxy("day", [extended, ["2026-06-30",33.3,32.29,33.3,31.86,5433,{ cqr: "2026-06-30" }]], "kline_day");
} });
assert.equal(raw[0].corporateAction, true);
assert.deepEqual(raw[1], direct[0]);
assert.equal(switches.length, 1);
assert.equal(switches[0].adjustment, "raw");
const attempts = [];
await assert.rejects(fetchKline(code, { retryDelayMs: 0, fetch: async url => {
  attempts.push(new URL(url).host);
  return { ok: false, status: 503 };
} }), /主接口失败.*503.*备用接口失败.*503/);
assert.deepEqual(attempts, ["web.ifzq.gtimg.cn", "proxy.finance.qq.com", "proxy.finance.qq.com"]);
for (const problem of [
  async () => { throw new DOMException("timeout", "TimeoutError"); },
  async () => ({ ok: true, json: async () => JSON.parse("<html>") }),
  async () => success({ code: 1, data: {} }),
  async () => success(payload("qfqday", [["invalid",0,0,0,0,0]])),
]) {
  const sequence = [];
  const bars = await fetchKline(code, { fetch: async url => {
    sequence.push(new URL(url).host);
    return url.startsWith(ENDPOINTS.kline) ? problem() : success(payload("day", [extended]));
  } });
  assert.deepEqual(sequence, ["web.ifzq.gtimg.cn", "proxy.finance.qq.com"]);
  assert.deepEqual(bars, direct);
}
await assert.rejects(fetchKline(code, { retries: 0, adjustment: "raw", fetch: async url =>
  url.startsWith(ENDPOINTS.kline) ? { ok: false, status: 501 } : proxy("qfqday", [extended], "kline_day")
}), /主接口失败.*501.*备用接口失败.*缺少不复权/);
await assert.rejects(fetchKline(code, { retries: 0, fetch: async url =>
  url.startsWith(ENDPOINTS.kline) ? { ok: false, status: 503 } : {ok:true, text:async()=> "other_variable=" + JSON.stringify(payload("qfqday", [extended]))}
}), /主接口失败.*503.*备用接口失败.*非 JSON/);
const mins = parseMinutes({ data: { [code]: { data: { date: "20261210", data: ["0930 20 100 200000", "0931 21 200 410000"] } } } }, code);
assert.equal(mins.points[0].avg, 20); assert.equal(mins.points[1].avg, 20.5); assert.equal(mins.avg_estimated, false);
const fallback = parseMinutes({ data: { [code]: { data: { date: "20261210", data: ["0930 20 100", "0931 21 200"] } } } }, code);
assert.equal(fallback.points[1].avg, 20.5); assert.equal(fallback.avg_estimated, true);
assert.throws(() => parseMinutes({}, code), /分时响应格式异常/);
const params = { ...DEFAULT_PARAMS, market: { provider: "tencent" }, topN: 3, capital: 100000, cashBufferPct: 20, maxPositionPct: 35 };
const live = await screenLive(params, { fetch, codes: [code], tradeDate, retries: 0 });
assert.equal(live.top[0].score, 100); assert.equal(live.market.indexes[0].code, "sz399006"); assert.equal(live.quoteSnapshot.length, 1);
assert.equal(live.market.kline_fallbacks.length, 0);
const backupLive = await screenLive(params, { codes: [code], tradeDate, retries: 0, fetch: async url => {
  if (url.startsWith(ENDPOINTS.kline)) return { ok: false, status: 501 };
  if (url.startsWith(ENDPOINTS.klineBackup)) {
    const value = await (await fetch(url)).json();
    return { ok: true, text: async () => new URL(url).searchParams.get("_var") + "=" + JSON.stringify(value) };
  }
  return fetch(url);
} });
assert.deepEqual(backupLive.top, live.top);
assert.equal(backupLive.market.kline_fallbacks.length, 2);
assert.ok(backupLive.warnings.some(w => w.includes("备用接口补齐 2 个请求")));
const noKline = await screenLive({ ...params, params: { ...params.params, s6_required: true } }, { codes: [code], tradeDate, retries: 0,
  fetch: async (url) => String(url).includes("fqkline") ? { ok: false, status: 503 } : fetch(url) });
assert.equal(noKline.top.length, 0); assert.ok(noKline.warnings.some((w) => w.includes("HTTP 503"))); assert.ok(noKline.rejected[0].reasons.some((r) => r.includes("⑥")));
const livePartial = await screenLive(params, { codes: [code, "sz300002"], tradeDate, retries: 0, batchSize: 1,
  fetch: async (url) => String(url).endsWith("q=sz300002") ? { ok: false, status: 503 } : fetch(url) });
assert.ok(livePartial.warnings.some((w) => w.includes("行情不完整")));
const autoDate = await screenLive(params, { fetch, codes: [code], retries: 0 }); assert.equal(autoDate.tradeDate, tradeDate);
console.log("market.test.mjs: GBK/单位、腾讯响应、重试、部分失败与自动八步筛选通过");
