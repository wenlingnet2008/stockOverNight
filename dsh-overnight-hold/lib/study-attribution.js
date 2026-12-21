/** M2 固定本金、整手回放。报价和金额按分，只有展示层转元。 */
import {buildPlan} from "./engine.js";
import {exitSignal,simulateRoundTrip} from "./replay.js";
import {checkTradable,priceLimit} from "./risk.js";
import {feeCents,pressureCents} from "./sizing.js";
import {priceEvidence} from "./study-store.js";
import {isoDay} from "./trading-calendar.js";

export const cents=n=>Math.round(n*100);
const compact=t=>t.replace(":","");
const minute=t=>Number(t.slice(0,2))*60+Number(t.slice(2));
const hhmm=i=>String(Math.floor(i/60)*100+i%60).padStart(4,"0");
const validPrice=x=>Number.isSafeInteger(x)&&x>0;
export const amountFields=["tailCents","overnightCents","morningCents","grossCents","feesCents","slippageCents","netCents"];
export const totals=trades=>Object.fromEntries(amountFields.map(k=>[k,trades.reduce((n,t)=>n+t[k],0)]));

export function attribute({entryCents:E,closeCents:C,openCents:O,exitCents:X,shares:q},config){
  if(![E,C,O,X].every(validPrice))throw Error("四个价格必须是正整数分");
  const result=simulateRoundTrip(E/100,X/100,q,config);
  const tailCents=(C-E)*q,overnightCents=(O-C)*q,morningCents=(X-O)*q;
  const grossCents=tailCents+overnightCents+morningCents;
  const feesCents=cents(result.fees),slippageCents=cents(result.slippage);
  const netCents=grossCents-feesCents-slippageCents;
  if(netCents!==cents(result.net)||grossCents!==cents(result.gross))throw Error("三段盈亏对账失败");
  return {tailCents,overnightCents,morningCents,grossCents,feesCents,slippageCents,netCents,
    tailPct:(C-E)*100/E,overnightPct:(O-C)*100/C,morningPct:(X-O)*100/O,
    returnPct:netCents*100/(E*q),contributionBps:netCents*10000/cents(config.capital)};
}

// 逐分钟验证到成交点为止。后面的缺口不能取消已经确认的成交。
function path(raw,day){
  const byTime=new Map(),bad=new Set([...(raw?.conflicts??[]),...(raw?.provisional??[])]);
  if(isoDay(raw?.date)===day)for(const point of raw.points??[]){
    if(byTime.has(point.time))bad.add(point.time);
    byTime.set(point.time,point);
  }
  let volume=-1;
  return time=>{
    const p=byTime.get(time);
    if(bad.has(time))return {error:time+" 分时冲突或尚未定稿"};
    if(!p || !Number.isFinite(p.price)||!validPrice(cents(p.price)) || !Number.isFinite(p.cum_vol)||p.cum_vol<0)
      return {error:time+" 缺分时价格或累计成交量"};
    if(p.cum_vol<volume)return {error:time+" 累计成交量倒退"};
    const active=p.cum_vol>volume && p.cum_vol>0;
    volume=p.cum_vol;
    return {...p,active,price:cents(p.price)/100};
  };
}
function blocked(point,stock,side){
  if(!point.active||point.tradable===false)return "无增量成交或不可交易";
  try{checkTradable({...point,...stock},side);return "";}catch(error){return error.message;}
}

export function entryQuote(pick,raw,date,decision,config){
  const get=path(raw,date),start=minute(compact(decision)),end=minute(compact(config.plan.entryWindow.split("-")[1]));
  if(start+1>=end||start+1>900)return {status:"noFill",reason:"决策后无窗口内分钟"};
  if(!(pick.prev_close>0 || pick.limit_up>0))return {status:"gap",reason:"缺少买入限价依据"};
  const anchor=get(hhmm(start));
  if(anchor.error)return {status:"gap",reason:anchor.error};
  const reasons=new Set();
  for(let i=start+1;i<end && i<=900;i++){
    const p=get(hhmm(i));
    if(p.error)return {status:"gap",reason:p.error};
    const issue=blocked(p,{code:pick.code,name:pick.name,prev_close:pick.prev_close,limit_up:pick.limit_up},"buy");
    if(!issue)return {status:"quoted",buyTime:p.time,entryCents:cents(p.price)};
    reasons.add(issue);
  }
  return {status:"noFill",reason:[...reasons].join("，")};
}

// 在实际成交报价上重新核算双重压力上限、现金和滑点。不得追加原计划以外的手数。
function affordable(item,price,config,cash,lossCap){
  const cap=Math.min(cents(item.targetBudget),cash),bps=config.risk.slippageBps;
  const cost=q=>q*price+feeCents("buy",price*q,config.fees)+Math.ceil(price*q*bps/10000);
  const stress=q=>pressureCents(price,q,item.stressGap,config.fees,bps);
  let lo=0,hi=item.shares/100;
  while(lo<hi){
    const mid=Math.ceil((lo+hi)/2),q=mid*100;
    if(cost(q)<=cap&&stress(q)<=lossCap)lo=mid;
    else hi=mid-1;
  }
  const shares=lo*100;
  return {shares,spend:shares?cost(shares):0,stressCents:stress(shares)};
}

export function prepareEntries({picks,setup,row,read,decision,regime}){
  const plan=buildPlan({picks,params:setup,capital:setup.capital,tradeDate:row.date,
    marketRegime:regime,strict:true,baseline:false});
  const byCode=new Map(picks.map(p=>[p.code,p]));
  const entries=plan.allocation.map(item=>{
    const pick=byCode.get(item.code),a=read(row.date,item.code);
    return {item,pick,quote:entryQuote(pick,a.minutes,row.date,decision,setup)};
  });
  // 资金按真实的模拟入场顺序占用。同一分钟按原榜排名，卖出行情在此之后才读取。
  entries.sort((a,b)=>(a.quote.buyTime??"9999").localeCompare(b.quote.buyTime??"9999")||a.pick.rank-b.pick.rank);
  let cash=cents(plan.available),risk=cents(plan.portfolioLimit);
  const outcomes=entries.map(({item,pick,quote})=>{
    const base={code:item.code,name:item.name,rank:pick.rank,plannedShares:item.shares,shares:0,
      targetCents:cents(item.targetBudget),stressGap:item.stressGap,netCents:null};
    if(quote.status!=="quoted")return {...base,...quote};
    const size=affordable(item,quote.entryCents,setup,cash,Math.min(cents(plan.singleLimit),risk));
    if(!size.shares)return {...base,status:"noFill",reason:"成交价下预算或压力上限不足一手"};
    cash-=size.spend;
    risk-=size.stressCents;
    return {...base,...quote,shares:size.shares,stressCents:size.stressCents,amountCents:quote.entryCents*size.shares};
  });
  return {budgetCents:cents(plan.budget),skipped:plan.skipped,
    allocation:plan.allocation.map(t=>({code:t.code,shares:t.shares,targetCents:cents(t.targetBudget)})),outcomes};
}

function riskMark(t,last){
  if(!last)return {markTime:null,marketValueCents:null,floatingCents:null,stressLossCents:null};
  const mark=cents(last.price);
  const floor=priceLimit(t.code,last.price,"sell",t.name);
  return {markTime:last.time,markCents:mark,marketValueCents:mark*t.shares,
    floatingCents:(mark-t.entryCents)*t.shares,
    stressLossCents:floor>0?(mark-cents(floor))*t.shares:null};
}

export function settleEntry(entry,{row,setup,read},strategy="rules"){
  if(entry.status!=="quoted")return entry;
  const a=read(row.date,entry.code),b=read(row.nextDay,entry.code);
  const {close,open,prices}=priceEvidence(a,b,entry,setup.market.provider);
  const t={...entry,source:setup.market.provider,closeCents:close??null,openCents:open,
    tailCents:close?(close-entry.entryCents)*entry.shares:null,overnightCents:open && close?(open-close)*entry.shares:null,
    estimatedAvg:!!b.minutes?.avg_estimated,priceRevisions:[a.revision,b.revision],
    minuteCaptures:[a.capturedAt,b.capturedAt],signalTime:null,sellTime:null,delayed:false,netCents:null};
  let last=null,order;
  const fail=(reason,status="gap")=>({...t,status,reason,...riskMark(t,last)});
  if(prices.length || !validPrice(close) || !validPrice(open))
    return fail(prices.join("，")||"缺少收盘或开盘证据");
  const get=path(b.minutes,row.nextDay);
  const stock={code:t.code,name:t.name,prev_close:close/100,limit_down:(b.px.lower??0)/100};
  const fixed=strategy!=="rules",forced=compact(setup.plan.forceExitTime);
  if(fixed && !["0935","1000"].includes(strategy))throw Error("不支持的卖点");
  if(!fixed && (forced<"0931"||forced>"1130"))return fail("退出时间超出次晨回放范围");
  const target=fixed?strategy:forced;
  const prefix=[];
  // 定时卖出预先安排，只需成交前一分的量作锚。纪律退出逐分观察，触发后下一分钟才可成交。
  for(let i=fixed?minute(target)-1:570;i<=690;i++){
    const p=get(hhmm(i));
    if(p.error)return fail(p.error,t.delayed?"unresolved":"gap");
    last=p;
    if(!order){
      if(!fixed && p.time>="0940" && p.time<forced && !(p.avg>0))return fail(p.time+" 缺少均价");
      prefix.push(p);
      const signal=exitSignal(prefix,open/100,close/100,setup.plan,strategy);
      if(signal.time>p.time)continue;
      order=signal;
      t.signalTime=signal.time;
      t.signalReason=signal.reason;
      if(!fixed && signal.reason!=="到时清仓")continue;
    }
    if(blocked(p,stock,"sell")){
      if(p.time>=target)t.delayed=true;
      continue;
    }
    t.exitCents=cents(p.price);
    return {...t,...attribute(t,setup),status:"closed",reason:order.reason,sellTime:p.time,
      delayed:p.time>target};
  }
  return fail("截至 11:30 仍无可确认的卖出成交点","unresolved");
}

export function settleBook(book,context,strategy="rules"){
  const outcomes=book.outcomes.map(t=>settleEntry(t,context,strategy));
  const issues=outcomes.filter(t=>t.status==="gap"||t.status==="unresolved");
  const trades=outcomes.filter(t=>t.status==="closed");
  return {...book,outcomes,complete:!issues.length,issues:issues.map(t=>t.code+" "+t.reason),
    amounts:issues.length?null:totals(trades),count:trades.length,
    investedCents:outcomes.reduce((s,t)=>s+(t.amountCents??0),0)};
}
