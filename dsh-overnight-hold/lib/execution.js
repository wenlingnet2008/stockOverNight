import { budgetLimits, gapForTier } from "./sizing.js";
import { createHash } from "node:crypto";
import { buildPlan, pairCorrelation } from "./engine.js";
import { riskConfig, pressureCents, assessRisk, checkClock, checkTradable, inWindow, localTime, incomplete, quoteMillis, snapshotIssue } from "./risk.js";

const cents=x=>Math.round(x*100);
const MAX_SCAN_PROCESSING_MS=120000;
// 报价在收到全板快照时校验；日K、分时及评分耗时单独设限。旧批次沿用原生成时间校验。
const snapshotTime=screen=>screen.market?.snapshot_received_at ?? screen.generatedAt;
export function settingsKey(config) {
  // 旧批次可能没有独立的连板检查结果，升级后重新扫描才能用于实时建仓。
  const normalized = {riskEvidenceVersion:2,...config.params,...config.plan,...config.fees,...riskConfig(config.risk),
    provider:config.market.provider,capital:config.capital,topN:config.topN,maxPositionPct:config.maxPositionPct,cashBufferPct:config.cashBufferPct};
  // 仅计入生效的跌幅设置，分档模式沿用旧批次的摘要。
  if (normalized.tieredGap) {
    delete normalized.tieredGap;
    delete normalized.fixedGap;
  } else {
    delete normalized.normalGap;
    delete normalized.elevatedGap;
    delete normalized.highGap;
  }
  // 关闭扣分时兼容尚无该开关的历史批次。
  if (!normalized.toi_enabled || normalized.scoring_version === "v1") delete normalized.toi_enabled;
  // 观察池独立于交易规则，仅调整观察范围不影响原计划的有效性。
  delete normalized.watch_enabled;
  delete normalized.watch_turnover_min;
  delete normalized.watch_pct_max;
  // 未启用时沿用旧批次的配置摘要，忽略保留在表单中的加分、必选设置。
  if (!normalized.ifind_enabled || normalized.scoring_version === "v1") {
    delete normalized.ifind_enabled;
    delete normalized.ifind_bonus;
    delete normalized.ifind_required;
  }
  return createHash("sha256").update(JSON.stringify(Object.entries(normalized).sort(([a],[b])=>a.localeCompare(b)))).digest("hex");
}
export function exposure(db, config, day, now, except="") {
  const risk=riskConfig(config.risk), a=db.account(config.capital), positions=db.positions(day);
  const pending=db.db.prepare("SELECT * FROM simulation_orders WHERE status='pending' AND side='buy' AND expires_at>=? AND id<>? AND trade_date=?").all(now,except,day);
  const exposures=[];
  let riskCents=0,pendingCents=0,occupiedCents=0,equity=a.cash_cents;
  const stock=db.db.prepare("SELECT payload FROM recommendation_stocks WHERE run_id=? AND code=?");
  const origin=db.db.prepare("SELECT o.run_id,l.price_cents FROM simulation_lots l JOIN simulation_fills f ON f.id=l.buy_fill_id JOIN simulation_orders o ON o.id=f.order_id WHERE l.code=? AND l.shares_remaining>0 LIMIT 1");
  function include(code,id,qty,price,amount){
    const pick=JSON.parse(stock.get(id??null,code)?.payload??"{}");
    const assessment = pick.code ? assessRisk(pick,risk) : null;
    const tier = assessment?.tier ?? (risk.tieredGap ? "高" : "统一");
    const gap = gapForTier(tier,risk);
    riskCents+=pressureCents(price,qty,gap,config.fees,risk.slippageBps);
    occupiedCents+=amount;
    exposures.push({code,name:pick.name,tier,noteCount:assessment?.notes.length,priceCents:price,shares:qty,returns_20d:pick.returns_20d,return_dates:pick.return_dates});
  }
  for(const p of positions){
    equity+=cents(p.marketValue);
    const buy=origin.get(p.code);
    include(p.code,buy?.run_id,p.shares,Math.max(cents(p.price),buy?.price_cents??0),cents(Math.max(p.cost,p.marketValue)));
  }
  for(const o of pending){
    const amount=o.price_cents*o.shares+o.fee_cents;
    pendingCents+=amount;
    include(o.code,o.run_id,o.shares,o.price_cents,amount);
  }
  return { equity:equity/100, cashCents:a.cash_cents, occupiedCents, pendingCents, riskCents, exposures };
}
export function screenBlock(screen,config) {
  if (!screen?.liveScan || screen.marketProvider!==config.market.provider) return "仅有同源全板实时扫描可以正式建仓";
  if(screen.settingsKey!==settingsKey(config)) return "配置已更新，请重新选股";
  const m=screen.market;
  if(!m?.quote_fetch || m.quote_fetch.partial || m.quote_fetch.failed_batches>0 || !(m.total>=20) ||
     !Number.isFinite(m.regime?.upRatio) || !Number.isFinite(m.regime?.indexPct) || !Number.isFinite(m.regime?.budgetScale)) return "全板行情或市场环境不完整";
  if(!screen.generatedAt || !Number.isFinite(Date.parse(screen.generatedAt))) return "缺少推荐生成时间";
  const generated=Date.parse(screen.generatedAt), received=Date.parse(snapshotTime(screen));
  if(!Number.isFinite(received) || received>generated) return "全板行情接收时间无效，请重新选股";
  if(generated-received>MAX_SCAN_PROCESSING_MS) return "选股处理超过120秒，请重新选股";
  const local=localTime(screen.generatedAt);
  const stamp=quoteMillis(m.quote_time), age=received-stamp;
  if(!Number.isFinite(age)||age<0||age>riskConfig(config.risk).quoteSeconds*1000 ||
     localTime(stamp).slice(0,10)!==screen.tradeDate || !inWindow(localTime(stamp).slice(11,16),config.plan.entryWindow)) return "全板行情时间无效或过期";
  if(local.slice(0,10)!==screen.tradeDate || !inWindow(local.slice(11,16),config.plan.entryWindow)) return "推荐生成时间不在买入窗口";
  return "";
}
export function planFor(db,screen,config,now=new Date().toISOString(),previewOnly=false) {
  const block=previewOnly ? "自定义计划仅供研究" : screenBlock(screen,config);
  const strict=!block && !db.research;
  const account=strict?exposure(db,config,screen.tradeDate,now):null;
  const picks=strict?screen.top.map(p=>({...p,snapshotIssue:snapshotIssue(p,screen.tradeDate,snapshotTime(screen),config)})):screen.top;
  const plan=buildPlan({picks,params:config,capital:config.capital,tradeDate:screen.tradeDate,
    account,strict,marketRegime:screen.market?.regime});
  return {...plan,generatedAt:now,recommendationId:screen.recommendationId,screenGeneratedAt:screen.generatedAt,
    settingsKey:settingsKey(config),executionBlock:block || (db.research?"独立研究计划":""),
    accountAtPlan:account && {occupied:account.occupiedCents/100,pending:account.pendingCents/100,risk:account.riskCents/100}};
}
export function liveBlock(db,run,plan,config,now) {
  if(!run || !plan) return "缺少正式建仓计划";
  const latest=db.db.prepare("SELECT id FROM recommendation_runs WHERE trade_date=? ORDER BY generated_at DESC,rowid DESC LIMIT 1").get(run.tradeDate);
  if(latest?.id!==run.recommendationId) return "推荐已被新批次替代，请重新核对计划";
  if(plan.executionBlock) return plan.executionBlock;
  const block=screenBlock(run,config);
  if(block) return block;
  if(plan.recommendationId!==run.recommendationId || plan.screenGeneratedAt!==run.generatedAt ||
    !Number.isFinite(Date.parse(plan.generatedAt)) || Date.parse(plan.generatedAt)<Date.parse(run.generatedAt) ||
    localTime(plan.generatedAt).slice(0,10)!==run.tradeDate || !inWindow(localTime(plan.generatedAt).slice(11,16),config.plan.entryWindow) ||
    plan.settingsKey!==settingsKey(config) || plan.tradeDate!==run.tradeDate || Date.parse(plan.generatedAt)>Date.parse(now)
    || Date.parse(run.generatedAt)>Date.parse(now)) return "计划已失效，请重新生成";
  if(!(plan.budget>0) || !Number.isFinite(plan.regimeScale)) return "市场空仓，禁止新增持仓";
  return "";
}
export function guard(db,row,config,now,quote) {
  const risk=riskConfig(config.risk), gross=row.price_cents*row.shares;
  if(db.research!==risk.research) throw Error("账户模式已变更，请重新打开订单");
  if(quote?.code && quote.code!==row.code) throw Error("报价代码与订单不符");
  if(!db.research){
    checkClock(row.side,row.trade_date,row.quote_time,config,now,db.calendars());
    if(quote) {
      if(quote.marketProvider && quote.marketProvider!==config.market.provider) throw Error("行情来源已切换");
      checkTradable(quote,row.side);
      const limit=row.side==="buy"?quote.limit_up:quote.limit_down;
      if(!(quote.volume>0) || !(limit>0 || quote.prev_close>0))throw Error("成交量或涨跌停参考价缺失");
    }
  }
  if(row.side==="sell") {
    const reserved=db.db.prepare("SELECT COALESCE(SUM(shares),0) n FROM simulation_orders WHERE code=? AND side='sell' AND status='pending' AND expires_at>=? AND id<>?").get(row.code,now,row.id).n;
    const pos=db.positions(row.trade_date).find(p=>p.code===row.code);
    if(!db.research && (pos?.availableShares??0)<reserved+row.shares) throw Error("可卖数量已被待确认订单预留");
    return {mode:db.research?"研究":"实时",late:localTime(now).slice(11,16)>=config.plan.forceExitTime};
  }
  if(db.research) return {mode:"研究"};
  const run=db.getRecommendation(row.run_id);
  const saved=db.db.prepare("SELECT id,payload FROM recommendation_plans WHERE run_id=? ORDER BY id DESC LIMIT 1").get(row.run_id);
  const plan=saved && JSON.parse(saved.payload);
  const block=liveBlock(db,run,plan,config,now);
  if(block) throw Error(block);
  const item=plan.allocation?.find(a=>a.code===row.code);
  if(!item) throw Error("计划外买入禁止 · "+(plan.skipped?.find(a=>a.code===row.code)?.reason??"未分配仓位"));
  if(row.shares>item.shares) throw Error("超过计划股数 "+item.shares);
  const pick=run.top.find(s=>s.code===row.code),sp=config.params;
  const issue=pick && incomplete(pick,sp);
  if(!pick || issue || pick.score<plan.minScore) throw Error(issue||"基础分不足");
  const stale=snapshotIssue(pick,row.trade_date,snapshotTime(run),config);
  if(stale)throw Error(stale);
  const account=exposure(db,config,row.trade_date,now,row.id);
  if(account.exposures.length>=config.topN) throw Error("已达持仓及待确认订单数量上限");
  for(const existing of account.exposures) {
    if(existing.code===row.code) throw Error("已持有或有待确认订单，不补仓");
    if(sp.scoring_version==="v2" && sp.max_corr<1){
      const corr=pairCorrelation(pick,existing);
      if(corr==null || corr>sp.max_corr) throw Error("与已有仓位或订单的相关性未知或超限 "+existing.code);
    }
  }
  const limits=budgetLimits(config,config.capital,account,plan.regimeScale,risk,cents(plan.budget));
  const amount=gross+row.fee_cents;
  if(account.occupiedCents+amount>limits.budget) throw Error("超过账户市场预算（含持仓、待确认订单和费用）");
  if(amount>limits.available) throw Error("现金不足或突破现金缓冲");
  if(amount>cents(item.targetBudget) || gross>limits.perNameCap) throw Error("超过单票计划金额");
  const assessment=assessRisk(pick,risk);
  if(assessment.reasons.length) throw Error(assessment.reasons.join("、"));
  const loss=pressureCents(row.price_cents,row.shares,assessment.gap,config.fees,risk.slippageBps);
  if(loss>limits.single) throw Error("超过单票压力损失上限");
  if(loss>limits.remainingRisk) throw Error("超过组合压力损失上限");
  return {mode:"实时",planId:saved.id,stressLoss:loss/100,stressGap:assessment.gap,
    remaining:(limits.available-amount)/100,remainingStress:(limits.remainingRisk-loss)/100};
}
