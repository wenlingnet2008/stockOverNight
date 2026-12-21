/** 以选股日为统计单位。收益样本只用可结算的共同日期，未结算风险另列。 */
import {totals} from "./study-attribution.js";

const sum=(rows,value)=>rows.reduce((total,r)=>total+value(r),0);
const mean=values=>values.length?sum(values,x=>x)/values.length:null;
const percent=(a,b)=>b?a*100/b:null;
const count=(rows,test)=>rows.filter(test).length;

function resultStats(days,key){
  const books=days.map(d=>d.books[key]);
  const trades=books.flatMap(b=>b.outcomes.filter(t=>t.status==="closed"));
  const amounts=days.length?totals(books.map(b=>b.amounts)):null;
  const wins=trades.filter(t=>t.netCents>0),losses=trades.filter(t=>t.netCents<0);
  const profit=sum(wins,t=>t.netCents),loss=-sum(losses,t=>t.netCents);
  const active=books.filter(b=>b.count>0);
  const capital=days[0]?.capitalCents;
  const nets=books.map(b=>b.amounts.netCents),sorted=[...nets].sort((a,b)=>a-b);
  const nTail=Math.ceil(days.length*0.05);
  let peak=capital,equity=capital,maxDrawdownPct=0,streak=0,maxLossStreak=0;
  for(const net of nets){
    equity+=net;
    peak=Math.max(peak,equity);
    maxDrawdownPct=Math.max(maxDrawdownPct,percent(peak-equity,peak));
    streak=net<0?streak+1:0;
    maxLossStreak=Math.max(maxLossStreak,streak);
  }
  const avgWinCents=mean(wins.map(t=>t.netCents)),avgLossCents=mean(losses.map(t=>t.netCents));
  return {days:days.length,trades:trades.length,amounts,
    meanDailyBps:days.length?mean(nets)*10000/capital:null,
    meanTradeCents:mean(trades.map(t=>t.netCents)),
    activeDays:active.length,flatDays:count(active,b=>b.amounts.netCents===0),
    dayWinPct:percent(count(active,b=>b.amounts.netCents>0),active.length),
    tradeWinPct:percent(wins.length,trades.length),flatTrades:trades.length-wins.length-losses.length,
    avgWinCents,avgLossCents,payoff:wins.length&&losses.length?-avgWinCents/avgLossCents:null,
    profitFactor:loss?profit/loss:null,emptyDays:days.length-active.length,emptyPct:percent(days.length-active.length,days.length),
    utilizationPct:days.length?percent(sum(books,b=>b.investedCents),capital*books.length):null,
    costOverGrossPct:amounts?.grossCents>0?percent(amounts.feesCents+amounts.slippageCents,amounts.grossCents):null,
    maxDrawdownPct:days.length?maxDrawdownPct:null,maxLossStreak:days.length?maxLossStreak:null,
    worstDayCents:sorted[0]??null,worst5Count:nTail,worst5MeanCents:mean(sorted.slice(0,nTail)),
    lossOverOnePctDays:count(nets,n=>n*100 < -capital),
    noFills:sum(books,b=>count(b.outcomes,t=>t.status==="noFill")),
    reducedTrades:count(trades,t=>t.shares<t.plannedShares),
    delayedTrades:count(trades,t=>t.delayed),estimatedAvgPct:percent(count(trades,t=>t.estimatedAvg),trades.length)};
}

function unresolved(days,key){
  const pending=t=>t.shares>0 && t.status!=="closed";
  const positions=days.flatMap(d=>d.books[key].outcomes.filter(pending).map(t=>({date:d.date,...t})));
  const marked=positions.filter(t=>t.marketValueCents!=null);
  return {days:count(days,d=>d.books[key].outcomes.some(pending)),positions:positions.length,
    delayedDays:count(days,d=>d.books[key].outcomes.some(t=>t.delayed)),
    unknownMarks:positions.length-marked.length,
    investedCents:sum(positions,t=>t.amountCents),
    markedValueCents:marked.length?sum(marked,t=>t.marketValueCents):null,
    floatingCents:marked.length?sum(marked,t=>t.floatingCents):null,
    stressLossCents:marked.length&&marked.every(t=>t.stressLossCents!=null)?sum(marked,t=>t.stressLossCents):null};
}

export function summarize(rows,keys){
  const valid=rows.filter(d=>d.complete);
  const books=Object.fromEntries(keys.map(k=>[k,resultStats(valid,k)]));
  const risk=Object.fromEntries(keys.map(k=>[k,unresolved(rows,k)]));
  const summary={observed:rows.length,days:valid.length,excluded:rows.length-valid.length,books,risk};
  if(keys.includes("b")){
    const changed=valid.filter(d=>d.changes.codes||d.changes.sharesOnly);
    const swapped=valid.filter(d=>d.changes.codes);
    summary.delta={meanBps:mean(valid.map(d=>d.delta.bps)),
      amounts:valid.length?totals(valid.map(d=>d.delta)):null,
      rankDays:count(valid,d=>d.changes.rank),planDays:count(valid,d=>d.changes.plan),
      swapDays:swapped.length,swapPct:percent(swapped.length,valid.length),
      swapMeanBps:mean(swapped.map(d=>d.delta.bps)),
      changedDays:changed.length,changedMeanBps:mean(changed.map(d=>d.delta.bps)),
      sharesOnlyDays:count(valid,d=>d.changes.sharesOnly),
      oneEmptyDays:count(valid,d=>!!d.books.a.count!==!!d.books.b.count),
      bothEmptyDays:count(valid,d=>!d.books.a.count&&!d.books.b.count),
      tieDays:count(valid,d=>d.delta.netCents===0)};
  }
  return summary;
}

// 移动分块重抽样。ordinal 来自完整日历，不能把漏采前后两日拼成一段。
export function blockInterval(rows){
  const width=5,iterations=2000,seed=2202,blocks=[],covered=new Set();
  for(let i=0;i+width<=rows.length;i++){
    const block=rows.slice(i,i+width);
    if(block.some((d,j)=>d.ordinal!==block[0].ordinal+j))continue;
    blocks.push(block.map(d=>d.delta.bps));
    block.forEach(d=>covered.add(d.ordinal));
  }
  const base={width,iterations,seed,blocks:blocks.length,covered:covered.size};
  // 短片段无法进入任何完整区块时，不用剩下的日期代替整段样本。
  if(blocks.length<2 || covered.size!==rows.length)return {...base,lowBps:null,highBps:null};
  let state=seed;
  const sample=[];
  for(let trial=0;trial<iterations;trial++){
    let used=0,value=0;
    while(used<rows.length){
      state=(Math.imul(1664525,state)+1013904223)>>>0;
      const block=blocks[Math.floor(state/4294967296*blocks.length)];
      for(const n of block){
        value+=n;
        if(++used===rows.length)break;
      }
    }
    sample.push(value/rows.length);
  }
  sample.sort((a,b)=>a-b);
  return {...base,lowBps:sample[Math.floor(0.025*iterations)],highBps:sample[Math.ceil(0.975*iterations)-1]};
}

function stability(rows,all,out,coveragePct,split){
  const sample=rows.filter(d=>d.complete && split && d.date>=split);
  const interval=blockInterval(sample);
  const largest=sample.reduce((best,d)=>!best||Math.abs(d.delta.bps)>Math.abs(best.delta.bps)?d:best,null);
  const withoutLargestBps=mean(sample.filter(d=>d!==largest).map(d=>d.delta.bps));
  const stressedBps=sample.every(d=>Number.isFinite(d.stressedBps))?mean(sample.map(d=>d.stressedBps)):null;
  const reasons=[],warnings=[];
  if(!split)reasons.push("尚未指定样本外起始日");
  if(all.days<120)reasons.push("可配对日不足 120 天");
  if(sample.length<40)reasons.push("样本外可配对日不足 40 天");
  if(out.delta.swapDays<20)reasons.push("样本外实际换股不足 20 天");
  if(!(coveragePct>=90))reasons.push("成熟日配对覆盖率低于 90%");
  if(interval.lowBps===null)reasons.push("连续 5 个交易日的区块不足或无法覆盖样本外日期");
  const direction=interval.lowBps>0?1:interval.highBps<0?-1:0;
  let verdict="样本不足";
  if(!reasons.length){
    verdict="继续观察";
    if(!direction)warnings.push("95% 区间覆盖零");
    else{
      const leader=direction>0?"a":"b",other=direction>0?"b":"a";
      const x=out.books[leader],y=out.books[other];
      if(!(direction*withoutLargestBps>0))warnings.push("去掉绝对贡献最大日后方向不稳定");
      if(!(direction*stressedBps>0))warnings.push("提高滑点后方向改变或无法完整结算");
      if(x.worst5MeanCents<y.worst5MeanCents||x.lossOverOnePctDays>y.lossOverOnePctDays)
        warnings.push("领先组尾部亏损增大");
      if(x.maxDrawdownPct>y.maxDrawdownPct)warnings.push("领先组最大回撤增大");
      if(out.risk.a.positions||out.risk.b.positions)warnings.push("存在未结算持仓，需核对风险");
      if(out.risk[leader].delayedDays>out.risk[other].delayedDays)warnings.push("领先组延迟退出天数更多");
      if(!warnings.length)verdict=direction>0?"支持保留加分":"建议评估取消加分";
    }
  }
  return {verdict,reasons,warnings,interval,largestDate:largest?.date??null,withoutLargestBps,stressedBps};
}

export function groupStatistics(rows,keys,calendar,split){
  const all=summarize(rows,keys);
  const pairedPct=percent(all.days,calendar.filter(d=>d.mature).length);
  const by=key=>Object.fromEntries([...new Set(rows.map(key))].map(value=>[value,summarize(rows.filter(d=>key(d)===value),keys)]));
  const out=summarize(rows.filter(d=>split && d.date>=split),keys);
  const selected=calendar.filter(d=>d.mature&&d.runId).length;
  const group={...all,pairedPct,pairedSelectedPct:percent(all.days,selected),
    months:by(d=>d.date.slice(0,7)),regimes:by(d=>d.regime),
    onTime:summarize(rows.filter(d=>d.complete&&keys.every(k=>d.books[k].outcomes.every(t=>!t.delayed))),keys),
    samples:split?{inSample:summarize(rows.filter(d=>d.date<split),keys),outOfSample:out}:null};
  if(keys.includes("b")){
    group.knownFactors=summarize(rows.filter(d=>d.genesKnown),keys);
    group.stability=stability(rows,all,out,pairedPct,split);
  }
  return group;
}
