/** 只读回放。决策数据、后续成交路径分开，缺失路径不能变成空仓收益。 */
import {buildPlan} from "./engine.js";
import {screenCandidates} from "./strategy.js";
import {evidenceFor} from "./archive.js";
import {localTime,feeCents,riskConfig,checkTradable,pressureCents,riskLimit,inWindow,snapshotIssue} from "./risk.js";
import {isTradingDay,isoDay} from "./trading-calendar.js";

const price=x=>Math.round(x*100);
const money=x=>Math.round(x)/100;
const ratio=(a,b)=>b?Math.round(a/b*10000)/100:null;
const avg=xs=>xs.length?xs.reduce((a,b)=>a+b,0)/xs.length:0;
const validTime=t=>/^([01]\d|2[0-3])[0-5]\d$/.test(t);
const points=m=>[...new Map((m?.points??[]).filter(p=>validTime(p.time)&&p.price>0&&Number.isFinite(p.price)).map(p=>[p.time,p])).values()].sort((a,b)=>a.time.localeCompare(b.time));
function minutePath(raw,code,prev,name) {
  return points(raw).map((p,i,all)=>{
    const earlier=all[i-1];
    const inactive=p.cum_vol===0 || (earlier && Number.isFinite(earlier.cum_vol) && p.cum_vol<=earlier.cum_vol);
    return {...p,code,prev_close:prev,name,tradable:!inactive && p.tradable!==false};
  });
}
const canFill=(p,side)=>{try{checkTradable(p,side); return p.tradable!==false && p.volume!==0;}catch{return false;}};
const exits=["open","0935","0940","0945","1000","rules","trail"];
export function exitSignal(path,open,prev,plan,strategy="rules") {
  const forced=plan.forceExitTime.replace(":","");
  const gap=(open/prev-1)*100;
  if(strategy==="open") return {time:"0930",reason:"开盘参考"};
  if(validTime(strategy)) return {time:strategy,reason:"定时退出"};
  if(gap<=-plan.stopLossGapPct+1e-8) return {time:"0930",reason:"开盘止损"};
  if(gap>=plan.takeProfitGapPct-1e-8 && strategy==="rules") return {time:"0930",reason:"开盘止盈"};
  let low=Infinity,high=open;
  for(const p of path){
    if(p.time>=forced)break;
    high=Math.max(high,p.price);
    if(strategy==="trail" && high>=prev*(1+plan.takeProfitGapPct/100) && (p.price<=high*0.98 || p.price<p.avg))
      return {time:p.time,reason:"移动止盈"};
    if(p.time>="0940" && p.price<p.avg && p.price<low) return {time:p.time,reason:"均价线下创新低"};
    low=Math.min(low,p.price);
  }
  return {time:forced,reason:"到时清仓"};
}
// 每侧按金额取整至分，避免低价股把 5 个基点放大到整整一个报价档。
export function simulateRoundTrip(entry,exit,shares,config){
  const buy=price(entry),sell=price(exit);
  if(!Number.isSafeInteger(shares)||shares<=0||shares%100!==0||![buy,sell].every(x=>x>0&&Number.isSafeInteger(x*shares)))
    throw Error("请输入有效买卖价与正整数手数（每手 100 股）");
  const bps=riskConfig(config.risk).slippageBps;
  const fees=feeCents("buy",buy*shares,config.fees)+feeCents("sell",sell*shares,config.fees);
  const slippage=Math.ceil((buy+sell)*shares*bps/10000);
  const gross=(sell-buy)*shares;
  const net=gross-fees-slippage;
  return {shares,buy:money(buy),sell:money(sell),amount:money(buy*shares),gross:money(gross),fees:money(fees),
    slippage:money(slippage),net:money(net),returnPct:ratio(net,buy*shares)};
}
export function replayTrade(item,tape,decision,config,strategy,lossCap=Infinity){
  const entry=minutePath(tape?.entry,item.code,tape?.entryPrev,item.name).find(p=>p.time>decision &&
    inWindow(p.time.slice(0,2)+":"+p.time.slice(2),config.plan.entryWindow) && canFill(p,"buy"));
  const path=minutePath(tape?.next,item.code,tape?.prev,item.name).filter(p=>p.time>="0930" && p.time<="1130");
  if(!entry) return {error:"缺少买入窗口内的后续成交点"};
  if(!path.length || !(tape.open>0 && tape.prev>0)) return {error:"缺少次日开盘、昨收或早盘分时"};
  const order=exitSignal(path,tape.open,tape.prev,config.plan,strategy);
  // 已知开盘后才触发的条件，最早按下一分钟模拟。定时委托允许预先安排。
  const fixed=validTime(strategy)||order.reason==="到时清仓"||strategy==="open";
  const out=path.find(p=>(fixed?p.time>=order.time:p.time>order.time) && canFill(p,"sell"));
  if(!out) return {error:"未找到可成交的退出报价"};
  if(strategy==="open" && (out.time!=="0930" || !canFill({...out,price:tape.open},"sell"))) return {error:"开盘不可成交或缺少开盘分时"};
  if(strategy==="rules"||strategy==="trail"){
    const minutes=t=>Number(t.slice(0,2))*60+Number(t.slice(2));
    const needed=minutes(order.time)-570;
    const segment=path.filter(p=>p.time>"0930" && p.time<=order.time);
    if(segment.length!==needed || segment.some(p=>!(p.avg>0)))return {error:"退出判断所需分钟或均价线不完整"};
  }
  const rawBuy=price(entry.price), rawSell=price(strategy==="open" && out.time==="0930"?tape.open:out.price);
  const slip=riskConfig(config.risk).slippageBps/10000;
  const spend=n=>rawBuy*n+feeCents("buy",rawBuy*n,config.fees)+Math.ceil(rawBuy*n*slip);
  let qty=item.shares;
  const stress=n=>pressureCents(rawBuy,n,item.stressGap,config.fees,riskConfig(config.risk).slippageBps);
  while(qty>0 && (spend(qty)>price(item.targetBudget)||stress(qty)>lossCap)) qty-=100;
  if(qty<=0) return {error:"后续报价超过可买额度"};
  return {code:item.code,name:item.name,stressLoss:money(stress(qty)),buyTime:entry.time,sellTime:out.time,
    ...simulateRoundTrip(money(rawBuy),money(rawSell),qty,config),gap:money((price(tape.open)-price(tape.prev))*qty),reason:order.reason,
    delayed:out.time>config.plan.forceExitTime.replace(":","")};
}
export function replayDays(days,config,{strategy="rules",baseline=false,decision="1450",split=""}={}){
  decision=decision.replace(":","");
  if(!exits.includes(strategy)||!/^14(3\d|4\d|5[0-4])$/.test(decision))throw Error("决策时间须为14:30至14:54，退出方式无效");
  if(split&&!isoDay(split))throw Error("样本外日期无效");
  const daily=[],trades=[],missing=[];
  let equity=price(config.capital),peak=equity,drawdown=0,streak=0,maxStreak=0,unfilled=0;
  for(const d of days){
    if(d.error){missing.push({date:d.date,reason:d.error});continue;}
    const start=equity;
    const params={...config,params:d.setup?.params??config.params};
    const plan=buildPlan({picks:d.picks,params,tradeDate:d.date,capital:money(equity),marketRegime:d.regime,baseline,strict:!baseline});
    const risk=riskConfig(config.risk),single=riskLimit(equity,risk.singlePct);
    let remaining=riskLimit(equity,risk.portfolioPct);
    const fills=plan.allocation.map(item=>{
      const fill=replayTrade(item,d.tapes[item.code],decision,config,strategy,baseline?Infinity:Math.min(single,remaining));
      if(!fill.error) remaining-=price(fill.stressLoss);
      return fill;
    });
    const errors=fills.filter(f=>f.error);
    if(errors.length){
      unfilled+=errors.length;
      missing.push({date:d.date,reason:errors.map(f=>f.error).join("、")});
      continue;
    }
    for(const f of fills){
      trades.push({...f,date:d.date,regime:d.regime?.level});
      equity+=price(f.net);
    }
    peak=Math.max(peak,equity);drawdown=Math.max(drawdown,ratio(peak-equity,peak));
    streak=equity<start?streak+1:0;maxStreak=Math.max(maxStreak,streak);
    daily.push({date:d.date,regime:d.regime?.level,net:money(equity-start),equity:money(equity),exposure:ratio(fills.reduce((a,t)=>a+price(t.amount),0),start),count:fills.length});
  }
  const sum=k=>money(trades.reduce((a,t)=>a+price(t[k]),0));
  const wins=trades.filter(t=>t.net>0).map(t=>t.net),losses=trades.filter(t=>t.net<0).map(t=>-t.net);
  const group=(key)=>{
    const groups={};
    for(const d of daily){const id=key(d);const g=groups[id]??={days:0,count:0,net:0,winDays:0,activeDays:0};
      g.days++;g.count+=d.count;g.net=money(price(g.net)+price(d.net));
      if(d.count)g.activeDays++;if(d.net>0)g.winDays++;
      g.winDayPct=ratio(g.winDays,g.activeDays);
    }
    return groups;
  };
  return {strategy,baseline,days:daily.length,tradeCount:trades.length,missing,unfilled,daily,trades,
    returnPct:daily.length?ratio(equity-price(config.capital),price(config.capital)):null,drawdown:daily.length?drawdown:null,
    net:daily.length?sum("net"):null,winPct:ratio(wins.length,trades.length),avgWin:+avg(wins).toFixed(2),avgLoss:+avg(losses).toFixed(2),
    profitFactor:losses.length?+(avg(wins)*wins.length/(avg(losses)*losses.length)).toFixed(2):null,
    payoff:losses.length?+(avg(wins)/avg(losses)).toFixed(2):null,mean:+avg(trades.map(t=>t.net)).toFixed(2),
    maxStreak,worstTrade:Math.min(0,...trades.map(t=>t.net)),worstDay:Math.min(0,...daily.map(d=>d.net)),
    emptyPct:ratio(daily.filter(d=>!d.count).length,daily.length),exposure:+avg(daily.map(d=>d.exposure)).toFixed(2),
    fees:sum("fees"),slippage:sum("slippage"),gap:sum("gap"),delayed:trades.filter(t=>t.delayed).length,
    regimes:group(d=>d.regime??"unknown"),months:group(d=>d.date.slice(0,7)),samples:group(d=>!split?"全部":d.date<split?"样本内":"样本外")};
}
export function comparableReports(days,config,options={}){
  const modes=options.strategy && options.strategy!=="all"?[options.strategy]:exits;
  const missing=new Map();
  let reports;
  // 账户净值影响未来可买股数。剔除缺口后须重新计算随后各日的仓位。
  for(;;){
    const common=days.map(d=>missing.has(d.date)?{date:d.date,error:missing.get(d.date)}:d);
    reports=modes.flatMap(strategy=>[true,false].map(baseline=>replayDays(common,config,{...options,strategy,baseline})));
    const size=missing.size;
    for(const r of reports)for(const gap of r.missing) if(!missing.has(gap.date))missing.set(gap.date,gap.reason);
    if(missing.size===size)return reports.map(r=>({...r,unfilled:r.missing.filter(g=>/成交|退出报价|可买额度/.test(g.reason)).length}));
  }
}
export function replayArchive(db,dir,config,options={}){
  for(const date of [options.from,options.to,options.split])if(date && (isoDay(date)!==date || date.length!==10))throw Error("请使用 YYYY-MM-DD 日期");
  if(options.from && options.to && options.from>options.to)throw Error("起始日期不能晚于结束日期");
  const decision=(options.decision??"14:50").replace(":",""),provider=config.market.provider;
  const calendar=db.calendars(), days=[], selected=new Map();
  for(const r of db.listRecommendations(-1)){
    if(r.marketProvider!==provider || r.board!==config.params.board || (options.from&&r.tradeDate<options.from) || (options.to&&r.tradeDate>options.to))continue;
    if(!selected.has(r.tradeDate))selected.set(r.tradeDate,null);
    if(!r.generatedAt || !r.liveScan)continue;
    const time=localTime(r.generatedAt), day=r.tradeDate;
    if(time<day+"T14:30:00"||time>day+"T"+decision.slice(0,2)+":"+decision.slice(2)+":00")continue;
    if(!selected.get(day))selected.set(day,r);
  }
  for(const [date,run] of [...selected].reverse()){
    const fail=error=>days.push({date,error});
    if(isTradingDay(date,calendar)!==true){fail("非交易日或日历缺失");continue;}
    if(!run){fail("没有决策时点前的盘中全板批次");continue;}
    let evidence;
    try{evidence=evidenceFor(dir,run);}catch{fail("批次归档缺失或损坏");continue;}
    if(!evidence || evidence.provider!==provider || evidence.day!==date || evidence.capturedAt!==run.generatedAt ||
       !run.market?.quote_fetch || run.market.quote_fetch.partial || run.market.quote_fetch.failed_batches>0 || !run.paramsSnapshot?.params ||
       run.scoringVersion!=="v2" || !Array.isArray(evidence.stocks) || evidence.cutoff>decision ||
       !Number.isFinite(run.market.regime?.upRatio) || !Number.isFinite(run.market.regime?.indexPct)){
      fail("缺少完整的 V2 同源批次证据");continue;
    }
    if(run.top.some(p=>snapshotIssue(p,date,run.generatedAt,config))){
      fail("候选快照或分时过期、缺失或不在当日窗口");continue;
    }
    let next;
    for(let i=1;i<=30;i++){
      const d=new Date(Date.parse(date)+86400000*i).toISOString().slice(0,10);
      const valid=isTradingDay(d,calendar);
      if(valid===null)break;
      if(valid){next=d;break;}
    }
    if(!next){fail("缺少下一交易日日历");continue;}
    // 重跑当时的评分输入。涨停证据只使用批次归档，不读后验库。
    const calendars=evidence.study?.calendars
      ? Object.fromEntries(Object.entries(evidence.study.calendars).map(([year,days])=>[year,new Set(days)]))
      : calendar;
    const history={provider,calendars,closes:new Map((evidence.closes??[]).map(([code,values])=>[code,new Map(values)]))};
    const setup={...config,params:{toi_enabled:false,...run.paramsSnapshot.params}};
    let screen;
    try{screen=screenCandidates(evidence.stocks,setup,{tradeDate:date,deepData:evidence.deepData,indexData:evidence.indexes,history,topN:run.paramsSnapshot.topN});}
    catch{fail("评分所需的历史输入不完整");continue;}
    const fingerprint=s=>JSON.stringify([s.market.regime,s.top.map(x=>[x.code,x.price,x.score,x.rank_score,x.toi])]);
    if(fingerprint(screen)!==fingerprint(run)){
      fail("归档评分无法复现");continue;
    }
    const tapes={};
    for(const p of screen.top){
      const c=p.code;
      const bar=db.db.prepare("SELECT open_cents FROM recommendation_outcomes WHERE run_id=? AND code=? AND next_trade_date=?").get(run.recommendationId,c,next);
      const closing=db.db.prepare("SELECT close_cents FROM closing_quotes WHERE provider=? AND trade_date=? AND code=?").get(provider,date,p.full_code);
      const entry=db.minutes(provider,c,date),after=db.minutes(provider,c,next);
      const close=closing?.close_cents/100 || entry?.points.find(p=>p.time==="1500")?.price;
      tapes[c]={entry,entryPrev:p.prev_close,next:after,open:bar?.open_cents/100,prev:close};
    }
    days.push({date,picks:screen.top,tapes,regime:screen.market.regime,setup});
  }
  const reports=comparableReports(days,config,{strategy:options.strategy,decision,split:options.split});
  return {decision,provider,board:config.params.board,days:days.length,reports,complete:reports.every(r=>r.days>0&&!r.missing.length),
    note:"评分使用当时参数，资金、风险和退出使用当前设置。表格只比较所有方案均可回放的日期。缺失成交路径会造成选择偏差。"};
}
