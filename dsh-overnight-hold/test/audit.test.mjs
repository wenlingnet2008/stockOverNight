/** P2 推荐后验验证（Signal Audit）：T+1 次日日K定位、回填去重幂等、分数段/步骤/情绪归因与数据库持久化测试。 */
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { withDatabase } from "../lib/database.js";
import { findNextBar, computeOutcomeMetrics, summarizeOutcomes, evaluatePendingOutcomes } from "../lib/audit.js";

// 1. 跨周末/节假日定位紧邻的下一交易日
const bars = [
  { date: "2026-12-10", open: 19.5, high: 20.1, low: 19.3, close: 20.0, volume: 10000 },
  { date: "2026-12-11", open: 20.4, high: 21.0, low: 20.1, close: 20.8, volume: 12000 },
  { date: "2026-12-14", open: 21.2, high: 21.6, low: 20.5, close: 21.0, volume: 15000 },
];
assert.equal(findNextBar(bars, "2026-12-10")?.date, "2026-12-11");
assert.equal(findNextBar(bars, "2026-12-11")?.date, "2026-12-14", "周五推荐应跳过周末定位到周一");
assert.equal(findNextBar(bars, "2026-12-14"), null, "尚无次日日K应返回 null");

// 2. 收益指标计算
const metrics = computeOutcomeMetrics(20.0, bars[1]);
assert.equal(metrics.nextTradeDate, "2026-12-11");
assert.equal(metrics.openPct, 2);
assert.equal(metrics.highPct, 5);
assert.equal(metrics.lowPct, 0.5);
assert.equal(metrics.closePct, 4);

// 3. 数据库持久化、按 code 合并行情请求与幂等回填
const dir = mkdtempSync(join(tmpdir(), "overnight-audit-"));
withDatabase(dir, (db) => {
  db.saveRecommendation({
    tradeDate: "2026-12-10",
    market: { regime: { level: "strong", label: "强势可配", budgetScale: 1 } },
    top: [
      { code: "300001", name: "高分股", price: 20.0, score: 92, steps: { s8: { pass: true, score: 15, max: 15 } } },
      { code: "300002", name: "中分股", price: 10.0, score: 76, steps: { s8: { pass: false, score: 4, max: 15 } } },
    ],
  });
  db.saveRecommendation({
    tradeDate: "2026-12-11",
    market: { regime: { level: "weak", label: "弱势减仓", budgetScale: 0.35 } },
    top: [
      { code: "300001", name: "高分股", price: 20.8, score: 85, steps: { s8: { pass: true, score: 15, max: 15 } } },
    ],
  });
  // 当日推荐不应进入待回填列表
  db.saveRecommendation({
    tradeDate: "2026-12-14",
    top: [{ code: "300003", name: "今日股", price: 30.0, score: 90 }],
  });
});

const fetchedCodes = [];
const fetchKline = async (code) => {
  fetchedCodes.push(code);
  if (code === "300001") return bars;
  if (code === "300002") return [
    { date: "2026-12-10", open: 9.8, high: 10.2, low: 9.7, close: 10.0 },
    { date: "2026-12-11", open: 9.8, high: 10.05, low: 9.5, close: 9.7 },
  ];
  return [];
};

const first = await evaluatePendingOutcomes({
  readTargets: (day, lim) => withDatabase(dir, (db) => db.pendingOutcomeTargets(day, lim)),
  writeOutcomes: (_rows, finalize) => withDatabase(dir, (db) => finalize(db)),
  fetchKline,
  source: "测试源",
  today: "2026-12-14", now:"2026-12-14T08:00:00.000Z",
});
assert.equal(first.evaluated, 3, "应回填 3 条历史推荐（不含今日）");
assert.equal(first.pendingCount, 0);
assert.deepEqual(fetchedCodes.sort(), ["300001", "300002"], "同代码多日推荐应合并为单次日K拉取");

// 幂等验证：二次执行不再重复请求行情
const second = await evaluatePendingOutcomes({
  readTargets: (day, lim) => withDatabase(dir, (db) => db.pendingOutcomeTargets(day, lim)),
  writeOutcomes: (_rows, finalize) => withDatabase(dir, (db) => finalize(db)),
  fetchKline,
  source: "测试源",
  today: "2026-12-14", now:"2026-12-14T08:00:00.000Z",
});
assert.equal(second.evaluated, 0);
assert.equal(fetchedCodes.length, 2, "已回填记录不应重复触发行情请求");

// 4. 分数段、八步因子 Lift 与市场情绪归因统计
const summary = first.summary;
assert.equal(summary.total, 3);
assert.equal(summary.overall.openWinRatePct, 66.7);
assert.ok(summary.byScoreBand.some((b) => b.band === "90–100" && b.avgOpenPct === 2));
assert.ok(summary.byScoreBand.some((b) => b.band === "70–79" && b.avgOpenPct === -2));
const s8 = summary.byStep.find((s) => s.key === "s8");
assert.ok(s8 && s8.passCount === 2 && s8.failCount === 1);
assert.ok(s8.liftOpenPct > 3, "s8 通过组应显著优于未通过组（正 Lift）");
assert.ok(summary.byRegime.some((g) => g.level === "strong" && g.count === 2));
assert.ok(summary.byRegime.some((g) => g.level === "weak" && g.count === 1));

// 5. 空样本安全汇总
const empty = summarizeOutcomes([]);
assert.equal(empty.total, 0);
assert.equal(empty.overall.openWinRatePct, null);

console.log("audit.test.mjs: T+1 跨日定位、合并拉取、幂等回填与多维归因统计通过");
