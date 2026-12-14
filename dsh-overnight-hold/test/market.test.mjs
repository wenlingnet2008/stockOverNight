import assert from "node:assert/strict";
import { MarketDataError, fetchQuotes, fetchBoardSnapshot, fetchKline, fetchMinutes, parseQuoteText, parseKline, parseMinutes, quoteToStock, screenLive } from "../lib/market.js";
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
const mins = parseMinutes({ data: { [code]: { data: { date: "20261210", data: ["0930 20 100 200000", "0931 21 200 410000"] } } } }, code);
assert.equal(mins.points[0].avg, 20); assert.equal(mins.points[1].avg, 20.5); assert.equal(mins.avg_estimated, false);
const fallback = parseMinutes({ data: { [code]: { data: { date: "20261210", data: ["0930 20 100", "0931 21 200"] } } } }, code);
assert.equal(fallback.points[1].avg, 20.5); assert.equal(fallback.avg_estimated, true);
assert.throws(() => parseMinutes({}, code), /分时响应格式异常/);
const params = { ...DEFAULT_PARAMS, market: { provider: "tencent" }, topN: 3, capital: 100000, cashBufferPct: 20, maxPositionPct: 35 };
const live = await screenLive(params, { fetch, codes: [code], tradeDate, retries: 0 });
assert.equal(live.top[0].score, 100); assert.equal(live.market.indexes[0].code, "sz399006"); assert.equal(live.quoteSnapshot.length, 1);
const noKline = await screenLive({ ...params, params: { ...params.params, s6_required: true } }, { codes: [code], tradeDate, retries: 0,
  fetch: async (url) => String(url).includes("fqkline") ? { ok: false, status: 503 } : fetch(url) });
assert.equal(noKline.top.length, 0); assert.ok(noKline.warnings.some((w) => w.includes("HTTP 503"))); assert.ok(noKline.rejected[0].reasons.some((r) => r.includes("⑥")));
const livePartial = await screenLive(params, { codes: [code, "sz300002"], tradeDate, retries: 0, batchSize: 1,
  fetch: async (url) => String(url).endsWith("q=sz300002") ? { ok: false, status: 503 } : fetch(url) });
assert.ok(livePartial.warnings.some((w) => w.includes("行情不完整")));
const autoDate = await screenLive(params, { fetch, codes: [code], retries: 0 }); assert.equal(autoDate.tradeDate, tradeDate);
console.log("market.test.mjs: GBK/单位、腾讯响应、重试、部分失败与自动八步筛选通过");
