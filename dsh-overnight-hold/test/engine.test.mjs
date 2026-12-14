import assert from "node:assert/strict";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DEFAULT_PARAMS, buildPlan, estimateBuyFees, estimateSellFees, normalizeCandidate, screenCandidates, assessMarketRegime } from "../lib/engine.js";
import { BOARD_CONFIG, DEFAULT_STRATEGY_PARAMS, barsWithToday, elapsedTradeMinutes, indexFor, strategyParams } from "../lib/strategy.js";
import { recordEntries, summarizeJournal } from "../lib/journal.js";
import { stock, candidates, indexes, tradeDate } from "./fixtures/strategy-data.mjs";
const params = { ...DEFAULT_PARAMS, topN: 3, capital: 200000, maxPositionPct: 35, cashBufferPct: 20 };
const paramsV1 = { ...params, params: { ...params.params, scoring_version: "v1" } };
assert.deepEqual(params.params, {
  board: "cyb", pct_min: 2.5, pct_max: 6, vr_min: 1.5, turnover_min: 3, turnover_max: 10,
  mv_min: 50, mv_max: 200, amp_min: 3, amp_max: 9, buy_ratio_min: 1.1, exclude_st: true,
  s5_required: false, s6_required: false, s7_required: false, s8_required: false, s7_ratio: 80, top_n: 10,
  scoring_version: "v2", min_score: 72, min_amount_wan: 5000, min_list_bars: 20,
  max_bias_ma5: 10, max_bias_ma20: 22, max_tail_pullback: 1.0, min_close_pos: 0.72,
  max_vol_expand: 8.0, max_corr: 0.75, regime_control: true,
  limit_up_days: 20, limit_up_required: false,
});
const normalized = normalizeCandidate({ 代码: "300001", 名称: "样例", 现价: "20", 涨跌幅: "4%", 量比: 2, 换手率: "6%", 流通市值: 100e8, 振幅: 5, 外内比: 1.6 });
assert.equal(normalized.full_code, "sz300001"); assert.equal(normalized.pct, 4); assert.equal(normalized.float_mv, 100e8);
const result = screenCandidates(candidates, params, { tradeDate, indexData: indexes });
assert.equal(result.total, 10); assert.equal(result.stats.stage1, 3); assert.equal(result.accepted, 3); assert.equal(result.rejected.length, 7);
assert.equal(result.top[0].score, 95); assert.equal(result.top[0].quant_score, 95); assert.equal(result.top[0].passed_count, 8);
assert.equal(result.top[0].steps.x3.pass, false); assert.equal(result.top[0].steps.x3.score, 0); assert.equal(result.top[0].steps.x3.max, 5);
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
// 整手建仓含费用；候选10名不代表买10只。v1 保持原等权不按相关性去重。
const planV1 = buildPlan({ picks: result.top, params: paramsV1, capital: 200000, tradeDate });
assert.equal(planV1.allocation.length, 3); assert.ok(planV1.deployed + planV1.deployedFees <= planV1.budget);
for (const p of planV1.allocation) { assert.equal(p.shares % 100, 0); assert.ok(p.cost <= 200000 * 0.35); }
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
// 原Python生成的独立评分基准（v1 双轨模式 100% 向后兼容）。
const reference = JSON.parse(readFileSync(new URL("./fixtures/strategy-reference.json", import.meta.url), "utf8"));
for (const item of reference) {
  const data = structuredClone(stock);
  Object.assign(data, item.stock);
  if (item.flatBars) data.kline = data.kline.map((b) => ({ ...b, close: 20, volume: 10000 }));
  if (item.noTail) data.minutes.points = data.minutes.points.filter((p) => p.time < "1430");
  if (item.lowLast) data.minutes.points.at(-1).price = 18;
  const got = screenCandidates([data], paramsV1, { tradeDate, indexData: indexes }).top[0];
  assert.ok(got, item.name);
  for (const [key, expected] of Object.entries(item.expected)) assert.deepEqual({ pass: got.steps[key].pass, score: got.steps[key].score, max: got.steps[key].max }, expected, `${item.name}: ${key}`);
}

// ===== v2 策略增强回归测试（P0 + P1） =====
assert.ok(BOARD_CONFIG.cyb.prefixes.includes("sz302"), "创业板应覆盖 sz302 前缀");
assert.equal(indexFor("sh688981"), "sh000688", "科创板应对标科创50指数 sh000688");

// 1. 连续评分：换手率 3.0% 在 v2 中不再出现 0 分悬崖
const edgeTurnV2 = screenCandidates([{ ...stock, turnover: 3.0 }], params, { tradeDate, indexData: indexes }).top[0];
assert.ok(edgeTurnV2.steps.s3.score > 0, "v2 边界换手率应平滑给分而非0分");

// 2. 长上影与尾盘回落拦截（Step 8）
const upperShadow = structuredClone(stock);
upperShadow.high = 22.0; upperShadow.low = 19.0; upperShadow.price = 20.0; // close_pos = 0.33 < 0.72
const shadowRes = screenCandidates([upperShadow], params, { tradeDate, indexData: indexes }).top[0];
assert.equal(shadowRes.steps.s8.pass, false, "长上影收盘日内位置偏低时 s8 应判不通过");
const tailDrop = structuredClone(stock);
tailDrop.minutes.points.push({ time: "1435", price: 20.6, avg: 19.9, cum_vol: 1400 }, { time: "1440", price: 20.0, avg: 19.9, cum_vol: 1500 });
const dropRes = screenCandidates([tailDrop], params, { tradeDate, indexData: indexes }).top[0];
assert.equal(dropRes.steps.s8.pass, false, "尾盘从高点回落超 1% 时 s8 应判不通过");

// 3. 乖离率防追高与收阴扣分（Step 6）
const parabolic = structuredClone(stock);
parabolic.kline = stock.kline.map((b, i) => ({ ...b, close: i < 25 ? 14 : 15.5 + (i - 25) * 0.4 }));
parabolic.price = 20; // MA5 ~ 17.4 -> bias5 > 14% > max_bias_ma5(10%)
const paraRes = screenCandidates([parabolic], params, { tradeDate, indexData: indexes }).top[0];
assert.equal(paraRes.steps.s6.pass, false, "MA5 乖离率过高时 s6 应拦截追高");
const bearishMa = structuredClone(stock);
bearishMa.kline = stock.kline.map((b, i) => ({ ...b, close: 26 - i * 0.2 }));
bearishMa.price = 19.5;
const bearMaRes = screenCandidates([bearishMa], params, { tradeDate, indexData: indexes }).top[0];
assert.equal(bearMaRes.steps.s6.score, 0, "跌破MA20空头排列时 s6 应判 0 分");
const bearishCandle = structuredClone(stock);
bearishCandle.open = 20.4; bearishCandle.price = 20.0;
const bearCandleRes = screenCandidates([bearishCandle], params, { tradeDate, indexData: indexes }).top[0];
assert.equal(bearCandleRes.steps.x2.pass, false, "高开低走收阴线时 x2 应不通过");
assert.ok(bearCandleRes.steps.x2.score < 10, "高开低走收阴线应扣减 x2 尾盘强度分");

// 4. 天量出货限制（Step 5）
const climax = structuredClone(stock);
climax.volume = 350000; // 远超 prev5 * max_vol_expand(8.0)
const climaxRes = screenCandidates([climax], params, { tradeDate, indexData: indexes }).top[0];
assert.equal(climaxRes.steps.s5.pass, false, "异常天量放量应拦截");

// 5. 成交额流动性、准涨停与次新股过滤
assert.equal(screenCandidates([{ ...stock, amount: 2000 * 1e4 }], params, { tradeDate }).accepted, 0, "成交额低于 5000 万应被剔除");
assert.equal(screenCandidates([{ ...stock, price: 23.0, limit_up: 23.04 }], { ...params, params: { ...params.params, pct_max: 25 } }, { tradeDate }).accepted, 0, "距涨停 0.5% 内准涨停应被剔除");
assert.equal(screenCandidates([{ ...stock, kline: stock.kline.slice(-10) }], params, { tradeDate }).accepted, 0, "上市不足 20 根日K次新股应被剔除");

// 6. 大盘情绪评估与自动预算缩放 / 空仓保护
const rStrong = assessMarketRegime({ total: 100, up: 72 }, { sz399006: { name: "创业板指", pct: 1.2 } }, "cyb");
assert.equal(rStrong.level, "strong"); assert.equal(rStrong.budgetScale, 1.0);
const rNeutral = assessMarketRegime({ total: 100, up: 48 }, { sz399006: { name: "创业板指", pct: 0.1 } }, "cyb");
assert.equal(rNeutral.level, "neutral"); assert.equal(rNeutral.budgetScale, 0.7);
const rWeak = assessMarketRegime({ total: 100, up: 30 }, { sz399006: { name: "创业板指", pct: -1.4 } }, "cyb");
assert.equal(rWeak.level, "weak"); assert.equal(rWeak.budgetScale, 0.35);
const rAvoid = assessMarketRegime({ total: 100, up: 15 }, { sz399006: { name: "创业板指", pct: -2.6 } }, "cyb");
assert.equal(rAvoid.level, "avoid"); assert.equal(rAvoid.budgetScale, 0);

const weakPlan = buildPlan({ picks: [{ code: "300001", name: "A", price: 20, score: 90, amplitude: 5 }], params, capital: 200000, tradeDate, marketRegime: rWeak });
assert.equal(weakPlan.regimeScale, 0.35); assert.equal(weakPlan.budget, 56000); assert.ok(weakPlan.deployed + weakPlan.deployedFees <= 56000);
const avoidPlan = buildPlan({ picks: [{ code: "300001", name: "A", price: 20, score: 95, amplitude: 5 }], params, capital: 200000, tradeDate, marketRegime: rAvoid });
assert.equal(avoidPlan.regimeScale, 0); assert.equal(avoidPlan.allocation.length, 0); assert.ok(avoidPlan.warnings.some((w) => w.includes("空仓")));

// 7. 最低入围分、20日收益相关性去重自动递补与分数-低波动态加权
const r1 = [0.01, -0.02, 0.03, 0.01, -0.01, 0.02, -0.03, 0.02, 0.01, -0.02, 0.03, 0.01, -0.01, 0.02];
const r2 = [0.02, 0.01, -0.02, 0.03, 0.02, -0.01, 0.01, -0.02, 0.03, 0.01, -0.01, 0.02, 0.02, -0.01];
const corrPlan = buildPlan({
  picks: [
    { code: "300001", name: "龙头A", price: 20, score: 95, amplitude: 4, returns_20d: r1 },
    { code: "300002", name: "同题材B", price: 20, score: 92, amplitude: 4, returns_20d: r1 },
    { code: "300003", name: "低分C", price: 20, score: 65, amplitude: 4, returns_20d: r2 },
    { code: "300004", name: "独立D", price: 20, score: 82, amplitude: 8, returns_20d: r2 },
  ],
  params: { ...params, topN: 2 }, capital: 200000, tradeDate,
});
assert.deepEqual(corrPlan.allocation.map((a) => a.code), ["300001", "300004"], "应跳过强相关 B 与低分 C 并自动递补 D");
assert.ok(corrPlan.skipped.some((s) => s.code === "300002" && s.reason.includes("相关性")));
assert.ok(corrPlan.skipped.some((s) => s.code === "300003" && s.reason.includes("最低门槛")));
assert.ok(corrPlan.allocation[0].targetWeightPct > corrPlan.allocation[1].targetWeightPct, "高分低波标的应获得更高目标权重");

// 8. 涨停基因（近 20 个交易日曾经涨停）
const geneCyb = structuredClone(stock);
geneCyb.kline = stock.kline.map((b, i) => {
  if (i < 22) return { ...b, close: 14 + i * 0.1 };
  if (i === 22) return { ...b, close: 19.32 }; // 16.10 * 1.20 = 19.32 (+20% 创业板涨停)
  return { ...b, close: 19.32 + (i - 22) * 0.05 };
});
geneCyb.price = 20; geneCyb.open = 19.5; geneCyb.high = 20.1; geneCyb.low = 19.3;
const geneRes = screenCandidates([geneCyb], params, { tradeDate, indexData: indexes }).top[0];
assert.equal(geneRes.steps.x3.pass, true, "近 20 日出现 20% 涨停应命中涨停基因");
assert.equal(geneRes.steps.x3.score, 5);
assert.equal(geneRes.limit_up_count, 1);
assert.equal(geneRes.last_limit_up_date, "2026-11-23");
assert.equal(geneRes.score, 100, "满足全部八步与涨停基因应得满分 100");

// 主板 10% 涨停（含四舍五入至分边界 5.04 -> 5.54, +9.92%）与未涨停（+9.5%）区分
const mainBase = { ...structuredClone(stock), full_code: "sh600001", code: "600001", price: 6.0, open: 5.8, high: 6.02, low: 5.75, prev_close: 5.77, limit_up: 6.35 };
mainBase.kline = stock.kline.map((b, i) => ({ ...b, close: i < 20 ? 5.04 : i === 20 ? 5.54 : 5.54 + (i - 20) * 0.03 }));
const mainHit = screenCandidates([mainBase], { ...params, params: { ...params.params, board: "main" } }, { tradeDate }).top[0];
assert.equal(mainHit.steps.x3.pass, true, "主板 5.04 -> 5.54 四舍五入涨停应命中");
assert.equal(mainHit.steps.x3.score, 5);
const mainMiss = structuredClone(mainBase);
mainMiss.kline[20].close = 5.52; // +9.52% 未涨停
const mainMissRes = screenCandidates([mainMiss], { ...params, params: { ...params.params, board: "main" } }, { tradeDate }).top[0];
assert.equal(mainMissRes.steps.x3.pass, false, "主板涨幅 9.52% 不应误判为涨停");
assert.equal(mainMissRes.steps.x3.score, 0);

// 超出 20 日窗口不计分，调大 limit_up_days 后命中
const oldLimit = structuredClone(stock);
oldLimit.kline = stock.kline.map((b, i) => ({ ...b, close: i < 5 ? 12 : i === 5 ? 14.4 : 14.4 + (i - 5) * 0.2 }));
assert.equal(screenCandidates([oldLimit], params, { tradeDate, indexData: indexes }).top[0].steps.x3.pass, false, "25 个交易日前的涨停不应计入近 20 日");
assert.equal(screenCandidates([oldLimit], { ...params, params: { ...params.params, limit_up_days: 30 } }, { tradeDate, indexData: indexes }).top[0].steps.x3.pass, true, "扩大回看窗口至 30 日应命中");

// limit_up_required 必选开关与参数校验
const reqParams = { ...params, params: { ...params.params, limit_up_required: true } };
const reqFail = screenCandidates([stock], reqParams, { tradeDate, indexData: indexes });
assert.equal(reqFail.accepted, 0, "开启涨停基因必选后无涨停标的应被剔除");
assert.ok(reqFail.rejected[0].reasons.some((r) => r.includes("涨停基因")));
assert.equal(screenCandidates([geneCyb], reqParams, { tradeDate, indexData: indexes }).accepted, 1, "具备涨停基因标的应通过必选校验");
assert.equal(screenCandidates([stock], paramsV1, { tradeDate, indexData: indexes }).top[0].steps.x3, undefined, "v1 基准模式保持兼容不含 x3");
assert.throws(() => strategyParams({ limit_up_days: 0 }), /limit_up_days/);
assert.throws(() => strategyParams({ limit_up_days: 121 }), /limit_up_days/);

console.log("engine.test.mjs: v1/v2 双轨评分、Python基准、涨停基因、风控拦截、情绪仓位缩放与相关性去重通过");
