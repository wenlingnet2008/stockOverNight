/** 八步法筛选 + 隔夜仓位与费用计算，纯函数。 */
import { DEFAULT_STRATEGY_PARAMS, round } from "./strategy.js";
export { FIELD_ALIASES, normalizeCandidate, evaluateFilters, screenCandidates } from "./strategy.js";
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
 * 按 topN、单票上限与现金缓冲分配资金，按 100 股整手取整。
 * 单票预算不足一手时跳过并写明原因，不悄悄降低手数或加杠杆。
 */
export function buildPlan({ picks, params, capital, tradeDate }) {
  if (!Array.isArray(picks)) throw new Error("picks 必须是数组");
  if (!Number.isFinite(capital) || capital <= 0) throw new Error("capital 必须是正数");
  if (!Number.isInteger(params.topN) || params.topN < 1 || params.topN > 10) throw new Error("持股数量必须是1–10的整数");
  const budget = capital * (1 - params.cashBufferPct / 100);
  const slots = Math.min(picks.length, params.topN);
  const perNameCap = capital * (params.maxPositionPct / 100);
  const perNameBudget = slots > 0 ? Math.min(budget / slots, perNameCap) : 0;
  const allocation = [];
  const skipped = [];
  const warnings = [];

  const seen = new Set();
  for (const pick of picks.slice(0, slots)) {
    if (!pick || !pick.code || seen.has(pick.code)) {
      skipped.push({ code: pick?.code ?? "", reason: "缺少或重复证券代码" }); continue;
    }
    seen.add(pick.code);
    const price = Number(pick.price);
    if (!Number.isFinite(price) || price <= 0) {
      skipped.push({ code: pick.code, name: pick.name, reason: "缺少有效价格，无法计算手数" });
      continue;
    }
    let shares = Math.floor(perNameBudget / price / 100) * 100;
    // 预算包含买入费用，避免整手取整后破坏现金缓冲。
    while (shares > 0 && shares * price + estimateBuyFees(shares * price, params.fees) > perNameBudget) shares -= 100;
    if (shares <= 0) {
      skipped.push({ code: pick.code, name: pick.name, reason: `单票预算 ${round(perNameBudget, 0)} 元不足一手（含费用）` });
      continue;
    }
    const cost = round(shares * price, 2);
    allocation.push({
      code: pick.code,
      name: pick.name,
      score: pick.score ?? null,
      price,
      shares,
      cost,
      weightPct: round((cost / capital) * 100, 2),
      estimatedBuyFee: estimateBuyFees(cost, params.fees),
    });
  }

  const deployed = round(allocation.reduce((sum, item) => sum + item.cost, 0), 2);
  const deployedFees = round(allocation.reduce((sum, item) => sum + item.estimatedBuyFee, 0), 2);
  if (deployed + deployedFees > budget + 1e-6) {
    warnings.push("买入金额与费用超过可用资金，下单前压缩手数或减少标的");
  }
  if (allocation.length === 0) warnings.push("没有任何标的满足整手约束，本轮保持空仓");

  const rules = [
    `T 日 ${params.plan.entryWindow} 分批买入，合计不超过资金的 ${round(100 - params.cashBufferPct, 1)}%，预留 ${params.cashBufferPct}% 现金`,
    `单票市值不超过总资金 ${params.maxPositionPct}%，不做融资与 T+0 回转`,
    `T+1 ${params.plan.exitWindow} 清仓；开盘涨幅 ≥ ${params.plan.takeProfitGapPct}% 直接卖出，开盘跌幅 ≤ -${params.plan.stopLossGapPct}% 直接止损`,
    `${params.plan.forceExitTime} 前无条件卖出，隔夜持股最多 ${params.plan.maxHoldDays} 个交易日，不因浮亏改成长线`,
    "买入后不补仓、不摊薄成本，次日不满足条件也不改规则",
  ];

  return {
    tradeDate,
    generatedAt: new Date().toISOString(),
    engine: "overnight-hold/0.4.1",
    capital,
    budget: round(budget, 2),
    slots,
    perNameBudget: round(perNameBudget, 2),
    allocation,
    deployed,
    deployedFees,
    cashLeft: round(capital - deployed - deployedFees, 2),
    skipped,
    rules,
    warnings,
    exitPlan: [
      { trigger: `开盘涨幅 ≥ ${params.plan.takeProfitGapPct}%`, action: "开盘直接卖出" },
      { trigger: `开盘跌幅 ≤ -${params.plan.stopLossGapPct}%`, action: "开盘直接止损" },
      { trigger: `${params.plan.forceExitTime} 仍未触发`, action: "市价清仓，不留在第二个晚上" },
    ],
  };
}
