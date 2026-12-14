/** 推荐后验验证（Signal Audit）：用真实 T+1 日K 回填历史推荐表现并做分数段/步骤/市场情绪因子归因。 */
import { STEP_NAMES, normDate, round, shanghaiDate } from "./strategy.js";
import { mapLimit } from "./market-tencent.js";

const isoDate = (raw) => {
  const d = normDate(raw);
  return d.length === 8 ? `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6)}` : String(raw ?? "");
};

/** 定位推荐交易日之后紧邻的下一交易日（自动跳过周末与节假日）。 */
export function findNextBar(bars, tradeDate) {
  const target = normDate(tradeDate);
  if (!target || !Array.isArray(bars)) return null;
  const sorted = bars
    .map((b) => ({ ...b, _d: normDate(b.date) }))
    .filter((b) => b._d.length === 8 && b._d > target && Number(b.close) > 0)
    .sort((a, b) => a._d.localeCompare(b._d));
  return sorted[0] ?? null;
}

/** 按推荐快照价格与次日 OHLC 计算开盘溢价、最大冲高、最大回撤与收盘收益。 */
export function computeOutcomeMetrics(entryPrice, nextBar) {
  const entry = Number(entryPrice);
  if (!Number.isFinite(entry) || entry <= 0 || !nextBar) return null;
  const open = Number(nextBar.open), high = Number(nextBar.high), low = Number(nextBar.low), close = Number(nextBar.close);
  const pct = (v) => Number.isFinite(v) && v > 0 ? round((v / entry - 1) * 100, 2) : null;
  return {
    nextTradeDate: isoDate(nextBar.date),
    entryPrice: round(entry, 2),
    open: Number.isFinite(open) && open > 0 ? round(open, 2) : null,
    high: Number.isFinite(high) && high > 0 ? round(high, 2) : null,
    low: Number.isFinite(low) && low > 0 ? round(low, 2) : null,
    close: Number.isFinite(close) && close > 0 ? round(close, 2) : null,
    openPct: pct(open),
    highPct: pct(high),
    lowPct: pct(low),
    closePct: pct(close),
  };
}

function aggregate(rows) {
  const validOpen = rows.filter((r) => Number.isFinite(r.openPct));
  const validHigh = rows.filter((r) => Number.isFinite(r.highPct));
  const validLow = rows.filter((r) => Number.isFinite(r.lowPct));
  const validClose = rows.filter((r) => Number.isFinite(r.closePct));
  const avg = (list, key) => list.length ? round(list.reduce((s, r) => s + r[key], 0) / list.length, 2) : null;
  const win = (list, key) => list.length ? round(list.filter((r) => r[key] > 0).length / list.length * 100, 1) : null;
  return {
    count: rows.length,
    openWinRatePct: win(validOpen, "openPct"),
    closeWinRatePct: win(validClose, "closePct"),
    avgOpenPct: avg(validOpen, "openPct"),
    avgHighPct: avg(validHigh, "highPct"),
    avgLowPct: avg(validLow, "lowPct"),
    avgClosePct: avg(validClose, "closePct"),
  };
}

/** 对历史推荐 T+1 表现做总览、分数段、单步骤与市场情绪归因汇总。 */
export function summarizeOutcomes(outcomes = []) {
  const rows = Array.isArray(outcomes) ? outcomes : [];
  const bands = [
    ["90–100", (s) => s >= 90],
    ["80–89", (s) => s >= 80 && s < 90],
    ["70–79", (s) => s >= 70 && s < 80],
    ["<70", (s) => s < 70],
  ];
  const byScoreBand = bands.map(([band, match]) => ({
    band,
    ...aggregate(rows.filter((r) => Number.isFinite(r.score) && match(r.score))),
  })).filter((b) => b.count > 0);

  const byStep = Object.entries(STEP_NAMES).map(([key, name]) => {
    const passed = rows.filter((r) => r.steps?.[key]?.pass === true);
    const failed = rows.filter((r) => r.steps?.[key]?.pass === false);
    const pAgg = aggregate(passed), fAgg = aggregate(failed);
    const liftOpenPct = pAgg.avgOpenPct !== null && fAgg.avgOpenPct !== null ? round(pAgg.avgOpenPct - fAgg.avgOpenPct, 2) : null;
    return {
      key, name,
      passCount: passed.length, passWinRatePct: pAgg.openWinRatePct, passAvgOpenPct: pAgg.avgOpenPct, passAvgClosePct: pAgg.avgClosePct,
      failCount: failed.length, failWinRatePct: fAgg.openWinRatePct, failAvgOpenPct: fAgg.avgOpenPct, failAvgClosePct: fAgg.avgClosePct,
      liftOpenPct,
    };
  }).filter((s) => s.passCount > 0 || s.failCount > 0);

  // 按快照而非当前配置归因。旧推荐和关闭因子的批次没有观测，不放入未命中组。
  const groups = new Map();
  for (const row of rows) for (const f of Object.values(row.factors ?? {})) {
    const key = JSON.stringify([f.id, f.version, f.params, f.bonus, f.required, f.provider]);
    if (!groups.has(key)) groups.set(key, { key, name: f.name, version: f.version, params: f.params,
      bonus: f.bonus, required: f.required, provider: f.provider, hit: [], miss: [], unknownCount: 0 });
    const g = groups.get(key);
    if (f.pass === true) g.hit.push(row);
    else if (f.pass === false) g.miss.push(row);
    else g.unknownCount++;
  }
  const byFactor = [...groups.values()].map(({ hit, miss, ...meta }) => {
    const a = aggregate(hit), b = aggregate(miss);
    return { ...meta, hit: a, miss: b, liftOpenPct: a.avgOpenPct !== null && b.avgOpenPct !== null
      ? round(a.avgOpenPct - b.avgOpenPct, 2) : null };
  });

  const regimeLabels = { strong: "强势可配", neutral: "震荡适度", weak: "弱势减仓", avoid: "普跌避险", unknown: "未记录情绪" };
  const byRegime = Object.entries(regimeLabels).map(([level, label]) => ({
    level, label,
    ...aggregate(rows.filter((r) => (r.regimeLevel ?? "unknown") === level)),
  })).filter((g) => g.count > 0);

  return {
    total: rows.length,
    overall: aggregate(rows),
    byScoreBand,
    byStep, byFactor,
    byRegime,
    recent: rows.slice(0, 60).map(({ steps: _s, factors: _f, ...row }) => row),
  };
}

/** 批量回填尚未评估的历史推荐 T+1 表现（按证券代码合并请求，节约行情额度；网络拉取在数据库事务外执行）。 */
export async function evaluatePendingOutcomes({ db, readTargets, writeOutcomes, fetchKline, source = "未知来源", today = shanghaiDate(), limit = 80, workers = 4 }) {
  const targets = readTargets ? readTargets(today, limit) : db.pendingOutcomeTargets(today, limit);
  const byCode = new Map();
  for (const t of targets) {
    const list = byCode.get(t.code) ?? [];
    list.push(t);
    byCode.set(t.code, list);
  }
  const rowsToSave = [];
  let skipped = 0, failed = 0;
  const warnings = [];
  await mapLimit([...byCode.entries()], workers, async ([code, list]) => {
    let bars;
    try {
      bars = await fetchKline(code, { count: 80 });
    } catch (error) {
      failed += list.length;
      warnings.push(`${code} 日K回填失败：${error.message}`);
      return;
    }
    for (const item of list) {
      const nextBar = findNextBar(bars, item.tradeDate);
      if (!nextBar) { skipped++; continue; }
      const metrics = computeOutcomeMetrics(item.entryPrice, nextBar);
      if (!metrics) { skipped++; continue; }
      rowsToSave.push({ runId: item.runId, code: item.code, tradeDate: item.tradeDate, ...metrics, source });
    }
  });
  const finalize = (database) => {
    for (const row of rowsToSave) database.saveOutcome(row);
    return {
      evaluated: rowsToSave.length, skipped, failed,
      pendingCount: database.pendingOutcomeTargets(today, 1000).length,
      warnings, summary: summarizeOutcomes(database.listOutcomes(500)),
    };
  };
  return writeOutcomes ? writeOutcomes(rowsToSave, finalize) : finalize(db);
}
