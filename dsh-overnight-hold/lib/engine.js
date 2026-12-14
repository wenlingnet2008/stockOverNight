/** 八步法筛选 + 隔夜动态仓位、相关性分散与费用计算，纯函数。 */
import { BOARD_PRESETS, DEFAULT_STRATEGY_PARAMS, pearsonCorrelation, round } from "./strategy.js";
export { BOARD_PRESETS, FIELD_ALIASES, normalizeCandidate, evaluateFilters, screenCandidates, assessMarketRegime, pearsonCorrelation } from "./strategy.js";
export const DEFAULT_PARAMS = {
  market: { provider: "klineapi" },
  params: DEFAULT_STRATEGY_PARAMS,
  plan: { entryWindow: "14:30-14:55", exitWindow: "09:30-10:00", forceExitTime: "10:00", takeProfitGapPct: 3, stopLossGapPct: 2, maxHoldDays: 1 },
  fees: { commissionRate: 0.00025, minCommission: 5, stampDutyRate: 0.0005, transferFeeRate: 0.00001 },
};

/** 买入费用估算：佣金（含最低值）+ 过户费。 */
export function estimateBuyFees(amount, fees) {
  return round(Math.max(amount * fees.commissionRate, fees.minCommission) + amount * fees.transferFeeRate, 2);
}

/** 卖出费用估算：佣金（含最低值）+ 过户费 + 印花税。 */
export function estimateSellFees(amount, fees) {
  return round(
    Math.max(amount * fees.commissionRate, fees.minCommission) + amount * fees.transferFeeRate + amount * fees.stampDutyRate,
    2,
  );
}

/**
 * 按 topN、单票上限、现金缓冲、市场情绪系数与相关性去重分配资金，按 100 股整手取整。
 * 单票预算不足一手、低于最低入围分、或与已选标的强相关时跳过并写明原因。
 */
export function buildPlan({ picks, params, capital, tradeDate, marketRegime = null }) {
  if (!Array.isArray(picks)) throw new Error("picks 必须是数组");
  if (!Number.isFinite(capital) || capital <= 0) throw new Error("capital 必须是正数");
  if (!Number.isInteger(params.topN) || params.topN < 1 || params.topN > 10) throw new Error("持股数量必须是1–10的整数");
  const sp = params.params ?? DEFAULT_STRATEGY_PARAMS;
  const isV2 = (sp.scoring_version ?? "v2") === "v2";
  const minScore = isV2 ? Number(sp.min_score ?? 72) : 0;
  const maxCorr = isV2 ? Number(sp.max_corr ?? 0.75) : 1;
  const regimeControl = isV2 && sp.regime_control !== false;

  const baseBudget = capital * (1 - params.cashBufferPct / 100);
  const regimeScale = regimeControl && marketRegime && Number.isFinite(marketRegime.budgetScale)
    ? Math.max(0, Math.min(1, marketRegime.budgetScale)) : 1;
  const budget = round(baseBudget * regimeScale, 2);
  const perNameCap = capital * (params.maxPositionPct / 100);
  const allocation = [];
  const skipped = [];
  const warnings = [];
  const correlations = [];

  if (regimeControl && marketRegime && regimeScale === 0) {
    warnings.push(`市场情绪处于「${marketRegime.label}」（${marketRegime.reason}），按风控纪律自动建议空仓`);
    for (const pick of picks.slice(0, params.topN)) {
      skipped.push({ code: pick?.code ?? "", name: pick?.name, reason: `市场普跌避险（${marketRegime.reason}），自动空仓保护` });
    }
  } else {
    if (regimeControl && marketRegime && regimeScale < 1) {
      warnings.push(`市场情绪处于「${marketRegime.label}」（${marketRegime.reason}），可投入预算按 ${Math.round(regimeScale * 100)}% 缩减至 ${round(budget, 0)} 元`);
    }

    const selected = [];
    const seen = new Set();
    for (const pick of picks) {
      if (selected.length >= params.topN) break;
      if (!pick || !pick.code || seen.has(pick.code)) {
        skipped.push({ code: pick?.code ?? "", reason: "缺少或重复证券代码" });
        continue;
      }
      seen.add(pick.code);
      const price = Number(pick.price);
      if (!Number.isFinite(price) || price <= 0) {
        skipped.push({ code: pick.code, name: pick.name, reason: "缺少有效价格，无法计算手数" });
        continue;
      }
      const sc = pick.score ?? pick.quant_score;
      if (isV2 && minScore > 0 && Number.isFinite(sc) && sc < minScore) {
        skipped.push({ code: pick.code, name: pick.name, reason: `总分 ${sc} 低于建仓最低门槛 ${minScore} 分` });
        continue;
      }
      if (isV2 && maxCorr < 1 && Array.isArray(pick.returns_20d) && pick.returns_20d.length >= 8) {
        let blockedBy = null, blockedCorr = 0;
        for (const chosen of selected) {
          const corr = pearsonCorrelation(pick.returns_20d, chosen.returns_20d);
          if (corr !== null) {
            correlations.push({ a: chosen.code, b: pick.code, corr: round(corr, 2) });
            if (corr > maxCorr) { blockedBy = chosen; blockedCorr = corr; break; }
          }
        }
        if (blockedBy) {
          skipped.push({ code: pick.code, name: pick.name, reason: `与已入选 ${blockedBy.name ?? blockedBy.code} 20日收益相关性 ${round(blockedCorr, 2)} > ${maxCorr}，避免同题材扎堆` });
          continue;
        }
      }
      selected.push(pick);
    }

    const rawWeights = selected.map((pick) => {
      if (!isV2) return 1;
      const sc = pick.score ?? pick.quant_score;
      const floor = Math.max(0, minScore - 20);
      const scoreFactor = Number.isFinite(sc) ? Math.max(0.4, (sc - floor) / Math.max(20, 100 - floor)) : 1;
      const amp = Number(pick.amplitude);
      const volFactor = Number.isFinite(amp) && amp > 0 ? 1 / Math.sqrt(Math.max(2, amp)) : 1;
      const gapFactor = (pick.missingFactors?.length ?? 0) > 0 ? 0.85 : 1;
      return scoreFactor * volFactor * gapFactor;
    });
    const weightSum = rawWeights.reduce((a, b) => a + b, 0) || 1;
    let remainingBudget = budget;

    for (let i = 0; i < selected.length; i++) {
      const pick = selected[i];
      const price = Number(pick.price);
      const targetBudget = Math.min(budget * (rawWeights[i] / weightSum), perNameCap, remainingBudget);
      let shares = Math.floor(targetBudget / price / 100) * 100;
      // 预算包含买入费用，避免整手取整后破坏现金缓冲与情绪仓位上限。
      while (shares > 0 && shares * price + estimateBuyFees(shares * price, params.fees) > targetBudget) shares -= 100;
      if (shares <= 0) {
        skipped.push({ code: pick.code, name: pick.name, reason: `单票预算 ${round(targetBudget, 0)} 元不足一手（含费用）` });
        continue;
      }
      const cost = round(shares * price, 2);
      const fee = estimateBuyFees(cost, params.fees);
      remainingBudget = Math.max(0, remainingBudget - cost - fee);
      allocation.push({
        code: pick.code,
        name: pick.name,
        score: pick.score ?? pick.quant_score ?? null,
        price,
        shares,
        cost,
        weightPct: round((cost / capital) * 100, 2),
        targetWeightPct: round((rawWeights[i] / weightSum) * 100, 1),
        estimatedBuyFee: fee,
      });
    }
  }

  const slots = Math.min(picks.length, params.topN);
  const perNameBudget = slots > 0 ? Math.min(budget / slots, perNameCap) : 0;
  const deployed = round(allocation.reduce((sum, item) => sum + item.cost, 0), 2);
  const deployedFees = round(allocation.reduce((sum, item) => sum + item.estimatedBuyFee, 0), 2);
  if (deployed + deployedFees > budget + 1e-6) {
    warnings.push("买入金额与费用超过可用资金，下单前压缩手数或减少标的");
  }
  if (allocation.length === 0 && !(regimeControl && regimeScale === 0)) {
    warnings.push("没有任何标的满足入围分数、相关性与整手约束，本轮保持空仓");
  }

  const boardPreset = BOARD_PRESETS[sp.board] ?? BOARD_PRESETS.all;
  const rules = [
    `T 日 ${params.plan.entryWindow} 分批买入，常规资金上限 ${round(100 - params.cashBufferPct, 1)}%（预留 ${params.cashBufferPct}% 现金）${regimeScale < 1 ? `；当前按市场情绪缩放至 ${Math.round(regimeScale * 100)}%` : ""}`,
    `单票市值不超过总资金 ${params.maxPositionPct}%，${isV2 ? `最低入围 ${minScore} 分、20日相关性上限 ${maxCorr}，` : ""}不做融资与 T+0 回转`,
    `T+1 ${params.plan.exitWindow} 退出；开盘涨幅 ≥ ${params.plan.takeProfitGapPct}% 分批止盈（留仓看分时均价线/回撤 2% 移动止盈），开盘跌幅 ≤ -${params.plan.stopLossGapPct}% 直接止损`,
    `${params.plan.forceExitTime} 前无条件清仓；若 09:40 仍压在分时均价线下且创分时新低建议提前止损，隔夜最多持有 ${params.plan.maxHoldDays} 个交易日`,
    "买入后不补仓、不摊薄成本，次日不满足条件也不改规则",
  ];

  return {
    tradeDate,
    generatedAt: new Date().toISOString(),
    engine: `overnight-hold/0.6.0-${isV2 ? "v2" : "v1"}`,
    scoringVersion: isV2 ? "v2" : "v1",
    capital,
    baseBudget: round(baseBudget, 2),
    regimeScale,
    regime: marketRegime ?? null,
    budget: round(budget, 2),
    slots,
    perNameBudget: round(perNameBudget, 2),
    allocation,
    deployed,
    deployedFees,
    cashLeft: round(capital - deployed - deployedFees, 2),
    skipped,
    correlations,
    boardPreset,
    rules,
    warnings,
    exitPlan: [
      { trigger: `开盘涨幅 ≥ ${params.plan.takeProfitGapPct}%`, action: "开盘先止盈半仓或全清；强承接留仓按跌破分时均价线/高点回撤 2% 移动止盈" },
      { trigger: `开盘跌幅 ≤ -${params.plan.stopLossGapPct}%`, action: "开盘直接止损，不幻想反抽" },
      { trigger: "09:40 仍低于分时均价线且创日内新低", action: "提前风控减仓或止损，避免死等清仓扩大亏损" },
      { trigger: `${params.plan.forceExitTime} 仍未触发`, action: "市价清仓，不留在第二个晚上" },
    ],
  };
}
