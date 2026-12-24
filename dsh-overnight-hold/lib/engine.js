/** 八步法筛选 + 隔夜动态仓位、相关性分散与费用计算，纯函数。 */
import manifest from "../package.json" with {type:"json"};
import { DEFAULT_RISK, assessRisk, incomplete, feeCents, riskConfig } from "./risk.js";
import { budgetLimits, sizeLots } from "./sizing.js";
import { BOARD_PRESETS, DEFAULT_STRATEGY_PARAMS, pearsonCorrelation, round } from "./strategy.js";
export { BOARD_PRESETS, FIELD_ALIASES, normalizeCandidate, evaluateFilters, screenCandidates, assessMarketRegime, pearsonCorrelation } from "./strategy.js";
export const DEFAULT_PARAMS = {
  risk: DEFAULT_RISK,
  market: { provider: "tencent", requestIntervalMs: 150 },
  params: DEFAULT_STRATEGY_PARAMS,
  plan: { entryWindow: "14:30-14:55", exitWindow: "09:30-10:00", forceExitTime: "10:00", takeProfitGapPct: 3, stopLossGapPct: 2, maxHoldDays: 1 },
  fees: { commissionRate: 0.00025, minCommission: 5, stampDutyRate: 0.0005, transferFeeRate: 0.00001 },
};

/** 买入费用估算：佣金（含最低值）+ 过户费。 */
export function estimateBuyFees(amount, fees) {
  return feeCents("buy",Math.round(amount*100),fees)/100;
}

/** 卖出费用估算：佣金（含最低值）+ 过户费 + 印花税。 */
export function estimateSellFees(amount, fees) {
  return feeCents("sell",Math.round(amount*100),fees)/100;
}

export function pairCorrelation(a,b) {
  if (!a?.return_dates || !b?.return_dates) return pearsonCorrelation(a?.returns_20d,b?.returns_20d);
  const ma=new Map(a.return_dates.map((d,i)=>[d,a.returns_20d[i]]));
  const pairs=b.return_dates.map((d,i)=>[ma.get(d),b.returns_20d[i]]).filter(pair=>pair.every(Number.isFinite));
  if([0,1].some(i=>new Set(pairs.map(v=>v[i])).size<2)) return null;
  return pearsonCorrelation(pairs.map(r=>r[0]),pairs.map(r=>r[1]));
}

/**
 * 按 topN、单票上限、现金缓冲、市场情绪系数与相关性去重分配资金，按 100 股整手取整。
 * 单票预算不足一手、低于最低入围分、或与已选标的强相关时跳过并写明原因。
 */
export function buildPlan({ picks, params, capital, tradeDate, marketRegime = null, account = null, baseline = false, strict = false }) {
  if (!Array.isArray(picks)) throw new Error("picks 必须是数组");
  if (!Number.isFinite(capital) || capital <= 0) throw new Error("capital 必须是正数");
  if (!Number.isInteger(params.topN) || params.topN < 1 || params.topN > 10) throw new Error("持股数量必须是1–10的整数");
  const sp = params.params ?? DEFAULT_STRATEGY_PARAMS;
  const isV2 = (sp.scoring_version ?? "v2") === "v2";
  const risk=riskConfig(params.risk);
  const baseScore = isV2 ? Number(sp.min_score ?? 72) : 0;
  const weakFilter = !baseline && risk.weakFilter && marketRegime?.level === "weak";
  const minScore = weakFilter ? Math.max(baseScore, risk.weakScore) : baseScore;
  const held=account?.exposures??[];
  const maxCorr = isV2 ? Number(sp.max_corr ?? 0.75) : 1;
  const regimeControl = isV2 && sp.regime_control !== false;

  const regimeScale = regimeControl && marketRegime && Number.isFinite(marketRegime.budgetScale)
    ? Math.max(0, Math.min(1, marketRegime.budgetScale)) : 1;
  const limits = budgetLimits(params,capital,account,regimeScale,risk);
  const {single, portfolio} = limits;
  let riskLeft = limits.remainingRisk;
  const budget=limits.budget/100, baseBudget=limits.baseBudget/100;
  const available=limits.available/100, perNameCap=limits.perNameCap/100;
  const allocation = [];
  const skipped = [];
  const warnings = [];
  const correlations = [];

  if (regimeControl && marketRegime && regimeScale === 0) {
    warnings.push(`市场情绪处于「${marketRegime.label}」（${marketRegime.reason}），按风控纪律自动建议空仓`);
    for (const pick of picks) {
      skipped.push({ code: pick?.code ?? "", name: pick?.name, reason: `市场普跌避险（${marketRegime.reason}），自动空仓保护` });
    }
  } else {
    if (regimeControl && marketRegime && regimeScale < 1) {
      warnings.push(`市场情绪处于「${marketRegime.label}」（${marketRegime.reason}），可投入预算按 ${Math.round(regimeScale * 100)}% 缩减至 ${round(budget, 0)} 元`);
    }

    const selected = [];
    const seen = new Set();
    for (const pick of picks) {
      if (pick?.watchOnly) {
        skipped.push({ code: pick.code, name: pick.name, reason: "仅供观察，未通过正式初筛" });
        continue;
      }
      if (!pick || !pick.code || seen.has(pick.code)) {
        skipped.push({ code: pick?.code ?? "", reason: "缺少或重复证券代码" });
        continue;
      }
      seen.add(pick.code);
      const issues=baseline?[]:assessRisk(pick,risk).reasons;
      if (isV2 && sp.ifind_enabled && sp.ifind_required && pick.factors?.ifind_fundamentals?.pass !== true)
        issues.push("iFinD 基本面未确认支持买入");
      if (held.some(h=>h.code===pick.code)) issues.push("已持有或待确认");
      if(strict) {
        const issue=incomplete(pick,sp);
        if(issue) issues.push(issue);
      }
      const sc = pick.score ?? pick.quant_score;
      if (minScore > 0 && (!Number.isFinite(sc) || sc < minScore)) {
        const threshold = (minScore > baseScore ? "弱市建仓" : "建仓") + "最低门槛 " + minScore + " 分";
        if (Number.isFinite(sc)) issues.push((pick.toi?.penalty ? `原分 ${pick.raw_score}，低 TOI 扣 ${pick.toi.penalty} 分，` : "") + `基础分 ${sc} 分低于${threshold}`);
        else {
          const missing = issues.indexOf("基础分缺失");
          if (missing >= 0) issues.splice(missing, 1);
          issues.push("基础分缺失，" + threshold);
        }
      }
      if (selected.length + held.length >= params.topN) issues.push("已达持股或预留名额上限");
      if (issues.length) {
        skipped.push({ code: pick.code, name: pick.name, reason: issues.join("、") });
        continue;
      }
      const price = Number(pick.price);
      if (!Number.isFinite(price) || price <= 0) {
        skipped.push({ code: pick.code, name: pick.name, reason: "缺少有效价格，无法计算手数" });
        continue;
      }
      if (isV2 && maxCorr < 1 && Array.isArray(pick.returns_20d) && pick.returns_20d.length >= 8) {
        let blockedBy = null, blockedCorr = 0;
        for (const chosen of [...held,...selected]) {
          const corr = pairCorrelation(pick,chosen);
          if(strict && corr===null){blockedBy=chosen;blockedCorr=null;break;}
          if (corr !== null) {
            correlations.push({ a: chosen.code, b: pick.code, corr: round(corr, 2) });
            if (corr > maxCorr) { blockedBy = chosen; blockedCorr = corr; break; }
          }
        }
        if (blockedBy) {
          skipped.push({ code: pick.code, name: pick.name, reason: blockedCorr===null?"相关性样本不足":`与已入选 ${blockedBy.name ?? blockedBy.code} 20日收益相关性 ${round(blockedCorr, 2)} > ${maxCorr}，避免同题材扎堆` });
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
    let remainingBudget = available;
    const maxShare=baseline || risk.redistribute ? budget : budget/params.topN;
    // 建仓过滤只能减少对原入选标的的分配，不用新权重给剩余标的加仓。
    const caps=new Map();
    if(!baseline && !risk.redistribute && (risk.weakFilter || risk.highFilter || risk.tailFilter)){
      const reference=buildPlan({picks,params,capital,tradeDate,marketRegime,account,baseline:true,strict});
      for(const item of reference.allocation) caps.set(item.code,item.targetBudget);
    }

    for (let i = 0; i < selected.length; i++) {
      const pick = selected[i];
      const price = Number(pick.price);
      const targetBudget = Math.min(budget * (rawWeights[i] / weightSum), perNameCap, remainingBudget, maxShare, caps.get(pick.code)??Infinity);
      const assessment=assessRisk(pick,risk);
      const {originalShares,shares,loss} = sizeLots(price,targetBudget,assessment.gap,params.fees,
        risk.slippageBps,baseline ? Infinity : Math.min(single,riskLeft));
      if (shares <= 0) {
        skipped.push({ code: pick.code, name: pick.name, reason: originalShares?"压力损失额度不足一手":`单票预算 ${round(targetBudget, 0)} 元不足一手（含费用）` });
        continue;
      }
      const cost = round(shares * price, 2);
      const fee = estimateBuyFees(cost, params.fees);
      remainingBudget = Math.max(0, remainingBudget - cost - fee);
      riskLeft-=loss;
      allocation.push({
        originalShares,stressLoss:loss/100,stressGap:assessment.gap,tier:assessment.tier,
        targetBudget:Math.floor(targetBudget*100)/100,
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
    warnings.push("本轮保持空仓，请查看各标的的未入计划原因");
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
    engine: `overnight-hold/${manifest.version}-${isV2 ? "v2" : "v1"}`,
    scoringVersion: isV2 ? "v2" : "v1",
    capital,
    baseBudget: round(baseBudget, 2),
    regimeScale,
    regime: marketRegime ?? null,
    budget: round(budget, 2), available, singleLimit:single/100,portfolioLimit:portfolio/100,
    stressLoss:round(allocation.reduce((sum,a)=>sum+a.stressLoss,0),2),
    remainingStress:baseline ? null : Math.max(0,riskLeft)/100,
    remainingFunds:round(Math.max(0,available-deployed-deployedFees),2),
    risk, minScore, baseline, presetApplied:Object.entries(boardPreset).every(([k,v])=>(sp[k]??params.plan[k])===v),
    effectiveParams:sp,
    slots,
    perNameBudget: round(perNameBudget, 2),
    allocation,
    deployed,
    deployedFees,
    cashLeft: round((account ? (account.cashCents-account.pendingCents)/100 : capital) - deployed - deployedFees, 2),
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
