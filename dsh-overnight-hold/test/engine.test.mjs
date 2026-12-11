import assert from "node:assert/strict";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DEFAULT_PARAMS, buildPlan, estimateBuyFees, estimateSellFees, normalizeCandidate, screenCandidates } from "../lib/engine.js";
import { DEFAULT_STRATEGY_PARAMS, barsWithToday, elapsedTradeMinutes, strategyParams } from "../lib/strategy.js";
import { recordEntries, summarizeJournal } from "../lib/journal.js";
import { stock, candidates, indexes, tradeDate } from "./fixtures/strategy-data.mjs";
const params = { ...DEFAULT_PARAMS, topN: 3, capital: 200000, maxPositionPct: 35, cashBufferPct: 20 };
assert.deepEqual(params.params, { board: "cyb", pct_min: 2.5, pct_max: 6, vr_min: 1.5, turnover_min: 3, turnover_max: 10, mv_min: 50, mv_max: 200, amp_min: 3, amp_max: 9, buy_ratio_min: 1.1, exclude_st: true, s5_required: false, s6_required: false, s7_required: false, s8_required: false, s7_ratio: 80, top_n: 10 });
const normalized = normalizeCandidate({ 代码: "300001", 名称: "样例", 现价: "20", 涨跌幅: "4%", 量比: 2, 换手率: "6%", 流通市值: 100e8, 振幅: 5, 外内比: 1.6 });
assert.equal(normalized.full_code, "sz300001"); assert.equal(normalized.pct, 4); assert.equal(normalized.float_mv, 100e8);
const result = screenCandidates(candidates, params, { tradeDate, indexData: indexes });
assert.equal(result.total, 10); assert.equal(result.stats.stage1, 3); assert.equal(result.accepted, 3); assert.equal(result.rejected.length, 7);
assert.equal(result.top[0].score, 100); assert.equal(result.top[0].quant_score, 100); assert.equal(result.top[0].passed_count, 8);
assert.equal(result.top[0].steps.s4.max, 0); assert.equal(result.top[1].code, "300002");
for (const item of result.rejected) assert.ok(item.reasons.length);
for (const p of result.top) assert.equal(p.score, Object.values(p.steps).reduce((n, step) => n + step.score, 0));
// 参数边界与缺数据不能绕过硬过滤。
for (const patch of [{ pct: 2.5 }, { pct: 6 }, { turnover: 3 }, { turnover: 10 }, { float_mv: 50e8 }, { float_mv: 200e8 }, { amplitude: 3 }, { amplitude: 9 }, { buy_ratio: 1.1 }]) assert.equal(screenCandidates([{ ...stock, ...patch }], params, { tradeDate }).accepted, 1);
assert.equal(screenCandidates([{ ...stock, vol_ratio: null }], params, { tradeDate }).accepted, 0);
assert.equal(screenCandidates([{ ...stock, full_code: "sz300750", code: "300750", price: 19.8, pct: 10 }], { ...params, params: { ...params.params, pct_max: 12 } }, { tradeDate }).accepted, 1, "创业板10%不是涨停");
const partial = { ...stock, kline: [], minutes: { date: "20261210", points: [] } };
const partialResult = screenCandidates([partial], params, { tradeDate }); assert.equal(partialResult.accepted, 1); assert.ok(partialResult.dataGaps.length >= 4);
for (const key of ["s5", "s6", "s7", "s8"]) assert.equal(screenCandidates([partial], { ...params, params: { ...params.params, [`${key}_required`]: true } }, { tradeDate }).accepted, 0);
assert.equal(screenCandidates([stock], { ...params, params: { ...params.params, s7_required: true } }, { tradeDate }).accepted, 0, "缺指数不能通过强于大盘的必选条件");
const stale = { ...stock, minutes: { ...stock.minutes, date: "20261209" } };
assert.equal(screenCandidates([stale], params, { tradeDate, indexData: indexes }).top[0].steps.s8.pass, null);
assert.equal(barsWithToday(stock, [...stock.kline, { date: "2026-12-10", close: 10, volume: 1 }], stock.minutes).at(-1).close, 20);
assert.equal(elapsedTradeMinutes("1130"), 120); assert.equal(elapsedTradeMinutes("1230"), 120); assert.equal(elapsedTradeMinutes("1430"), 210);
assert.throws(() => strategyParams({ pct_min: 6, pct_max: 3 }), /pct_min/); assert.throws(() => strategyParams({ top_n: 1.5 }), /top_n/);
assert.throws(() => screenCandidates([], params), /candidates 为空/);
// 整手建仓含费用；候选10名不代表买10只。
const plan = buildPlan({ picks: result.top, params, capital: 200000, tradeDate });
assert.equal(plan.allocation.length, 3); assert.ok(plan.deployed + plan.deployedFees <= plan.budget);
for (const p of plan.allocation) { assert.equal(p.shares % 100, 0); assert.ok(p.cost <= 200000 * 0.35); }
assert.equal(buildPlan({ picks: [], params, capital: 200000, tradeDate }).allocation.length, 0);
const exact = buildPlan({ picks: [{ code: "300001", price: 20 }], params: { ...params, topN: 1, cashBufferPct: 0, maxPositionPct: 100 }, capital: 2000, tradeDate });
assert.equal(exact.allocation.length, 0, "刚好够一手但不够佣金时不能建仓");
// 多买入批次/部分卖出时，整笔佣金按配对股数分摊，不能重复缩小计费基数。
const dir = mkdtempSync(join(tmpdir(), "overnight-engine-"));
recordEntries(dir, [{ tradeDate, code: "300001", action: "buy", price: 20, shares: 1000 }, { tradeDate, code: "300001", action: "buy", price: 21, shares: 1000 }, { tradeDate: "2026-12-11", code: "300001", action: "sell", price: 22, shares: 1500 }]);
const stats = summarizeJournal(dir, params);
const expected = 1500 * 22 - 1000 * 20 - 500 * 21 - estimateBuyFees(20000, params.fees) - estimateBuyFees(21000, params.fees) * 0.5 - estimateSellFees(33000, params.fees);
assert.ok(Math.abs(stats.totalRealizedPnl - expected) < 0.02); assert.equal(stats.openPositions[0].shares, 500);
assert.throws(() => recordEntries(dir, [{ code: "x", action: "hold", price: 1, shares: 100 }]), /buy 或 sell/);
// 原Python生成的独立评分基准，覆盖档位、深度条件与部分分数。
const reference = JSON.parse(readFileSync(new URL("./fixtures/strategy-reference.json", import.meta.url), "utf8"));
for (const item of reference) {
  const data = structuredClone(stock);
  Object.assign(data, item.stock);
  if (item.flatBars) data.kline = data.kline.map((b) => ({ ...b, close: 20, volume: 10000 }));
  if (item.noTail) data.minutes.points = data.minutes.points.filter((p) => p.time < "1430");
  if (item.lowLast) data.minutes.points.at(-1).price = 18;
  const got = screenCandidates([data], params, { tradeDate, indexData: indexes }).top[0];
  assert.ok(got, item.name);
  for (const [key, expected] of Object.entries(item.expected)) assert.deepEqual({ pass: got.steps[key].pass, score: got.steps[key].score, max: got.steps[key].max }, expected, `${item.name}: ${key}`);
}
console.log("engine.test.mjs: 八步评分、Python基准、缺口、仓位与FIFO费用通过");
