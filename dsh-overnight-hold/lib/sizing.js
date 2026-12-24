/** 金额按分计算。计划、订单和工作台试算共享这些纯函数。 */
export function feeCents(side, gross, fees) {
  return Math.max(Math.round(gross*fees.commissionRate),Math.round(fees.minCommission*100))
    + Math.round(gross*fees.transferFeeRate) + (side==="sell" ? Math.round(gross*fees.stampDutyRate) : 0);
}
export function pressureCents(priceCents, shares, gap, fees, bps=0) {
  if (!shares) return 0;
  const gross=priceCents*shares, exit=Math.floor(gross*(100-gap)/100);
  return gross-exit+feeCents("buy",gross,fees)+feeCents("sell",exit,fees)+Math.ceil((gross+exit)*bps/10000);
}
export const riskLimit = (equityCents,pct)=>Math.floor(equityCents*pct/100);
export const totalBudget = (capital,buffer,scale)=>Math.floor(capital*(100-buffer)*scale/100);

export function tierForCount(count) {
  return count >= 2 ? "高" : count ? "偏高" : "常规";
}
export function gapForTier(tier, risk) {
  if (!risk.tieredGap) return risk.fixedGap;
  return tier === "常规" ? risk.normalGap : tier === "偏高" ? risk.elevatedGap : risk.highGap;
}

// equity、capital 为元，账本占用及所有返回额度为分。
export function budgetLimits(params, capital, account, scale, risk, planCap = Infinity) {
  const equity = Math.round((account?.equity ?? capital) * 100);
  const funds = Math.min(equity, Math.round(capital * 100));
  const single = riskLimit(equity, risk.singlePct), portfolio = riskLimit(equity, risk.portfolioPct);
  const budget = Math.min(planCap, totalBudget(funds, params.cashBufferPct, scale));
  const freeCash = (account?.cashCents ?? funds) - (account?.pendingCents ?? 0) - Math.ceil(equity * params.cashBufferPct / 100);
  return {
    single, portfolio, budget, baseBudget:totalBudget(funds,params.cashBufferPct,1),
    available:Math.max(0,Math.min(budget-(account?.occupiedCents??0),freeCash)),
    perNameCap:riskLimit(funds,params.maxPositionPct),
    remainingRisk:Math.max(0,portfolio-(account?.riskCents??0)),
  };
}

export function sizeLots(price, targetBudget, gap, fees, bps, lossLimit) {
  const cents = Math.round(price * 100);
  if (!(cents > 0) || !Number.isSafeInteger(cents) || !Number.isSafeInteger(Math.round(targetBudget * 100))) {
    return { originalShares:0, shares:0, loss:0 };
  }
  // 以整手为单位二分搜索，避免低股价或大额输入造成逐手减仓卡顿。
  function lastFit(max, fits) {
    let lo = 0, hi = max;
    while (lo < hi) {
      const mid = Math.ceil((lo + hi) / 2);
      if (fits(mid * 100)) lo = mid;
      else hi = mid - 1;
    }
    return lo * 100;
  }
  const stress = n => pressureCents(cents,n,gap,fees,bps);
  const originalShares = lastFit(Math.max(0, Math.floor(targetBudget / price / 100)),
    n => n * price + feeCents("buy",Math.round(n * price * 100),fees)/100 <= targetBudget);
  const shares = lastFit(originalShares / 100, n => stress(n) <= lossLimit);
  return { originalShares, shares, loss:stress(shares) };
}
