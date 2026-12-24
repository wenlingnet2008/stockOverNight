import {replayEightPointTail} from '../../lib/study-selection.js';
import assert from 'node:assert/strict';
import {days,pool,signals} from './base.mjs';
import {additional} from './universe.mjs';
import {indexAt,benchmark,history,archive,decode,load,snapshot,exitRecord,previous} from './market.mjs';
import {cases,setup,maxima,total,reweight} from './cases.mjs';
import {evaluateFilters,screenCandidates,rankedTop,round} from '../../lib/strategy.js';
import {tencentDailyCloses} from '../../lib/market-tencent.js';
import {entryQuote,prepareEntries,settleBook,settleEntry,cents} from '../../lib/study-attribution.js';
const extra=additional(),capital=cents(setup.capital);
const scans=cases.filter(c=>c.rescreen||c.id==='base');
const accepted=(s,c)=>!evaluateFilters(s,c.config.params).length;
const closed=t=>t.status==='closed';
function check(t,config){
  assert.equal(t.netCents,t.tailCents+t.overnightCents+t.morningCents-t.feesCents-t.slippageCents);
  assert.ok(t.buyTime>'1450'&&t.buyTime<'1455'&&t.shares%100===0&&t.shares>0);
  assert.ok(t.sellTime>='0931'&&t.sellTime<='1130');
  assert.ok(t.signalTime<t.sellTime||['到时清仓','定时退出'].includes(t.reason));
  if(t.stressCents)assert.ok(t.stressCents<=cents(config.capital*config.risk.singlePct/100));
}
function diagnostics(s,ctx){
  // Uniform reference order, without a score/portfolio constraint. Expensive
  // securities need at least one lot. Returns are per yuan actually deployed.
  let q=entryQuote(s,ctx.read(ctx.row.date,s.code).minutes,ctx.row.date,ctx.decision,setup);
  if(q.status==='quoted'){
    const shares=Math.max(1,Math.floor(cents(10000)/q.entryCents/100))*100;
    q=settleEntry({...q,shares,code:s.code,name:s.name},ctx);
    if(closed(q))check(q,setup);
  }
  const parts=Object.fromEntries(Object.keys(maxima).map(k=>[k,s.steps[k].score]));
  assert.equal(s.score,round(Object.values(parts).reduce((a,b)=>a+b,0)));
  assert.equal(s.score_max,total+5);
  assert.equal(s.steps.x1.score,0);assert.equal(s.minute_summary.last_time,'1449');
  assert.equal(s.minute_summary.points,229);
  return {code:s.code,name:s.name,rank:s.rank,score:s.score,bonus:s.factor_bonus,rankScore:s.rank_score,
    gene:s.factors.limit_up_gene.pass,checkedDays:s.factors.limit_up_gene.checkedDays,
    price:s.price,pct:s.pct,vr:s.vol_ratio,turnover:s.turnover,amplitude:s.amplitude,mv:s.float_mv/1e8,
    bias20:s.bias20,position:s.close_pos,parts,entry:q.entryCents,shares:q.shares,sell:q.exitCents,
    status:q.status,reason:q.reason,ret:closed(q)?q.returnPct/100:null};
}
function bookFor(list,ctx,c){
  const picks=rankedTop(list,c.config.params.top_n);
  const context={...ctx,setup:c.config};
  const plan=prepareEntries({...context,picks});
  const b=settleBook(plan,context,c.exit);
  const trades=b.outcomes.filter(closed);
  for(const t of trades){
    check(t,c.config);
    const pick=picks.find(s=>s.code===t.code);
    assert.ok(pick.score>=c.config.params.min_score);
    Object.assign(t,{score:pick.score,bonus:pick.factor_bonus,rankScore:pick.rank_score,tailScore:pick.steps.s8.score});
  }
  assert.ok(trades.length<=c.config.topN);
  assert.ok(trades.reduce((sum,t)=>sum+t.stressCents,0)<=cents(c.config.capital*c.config.risk.portfolioPct/100));
  assert.ok(b.investedCents<=b.budgetCents);
  if(!b.complete)return {issues:b.issues};
  const keep=c.detail;
  return {count:b.count,invest:b.investedCents,net:b.amounts.netCents,fees:b.amounts.feesCents,slip:b.amounts.slippageCents,
    codes:trades.map(t=>t.code).sort().join('|'),profits:trades.map(t=>t.netCents),ret:b.amounts.netCents/capital,
    trades:keep?trades:undefined,skipped:keep?[...plan.skipped,...b.outcomes.filter(t=>!closed(t)).map(t=>({code:t.code,reason:t.reason}))]:undefined};
}

export function replay(d,{pilot=false}={}){
  const i=signals.indexOf(d),next=days[i+1],row={date:d,nextDay:next},p=pool.get(d);
  assert.ok(previous(next)===d&&p);
  const universe=[...[...p].map(([code,name])=>({code,name})),...extra.get(d)];
  const idx=indexAt(d),idx1=indexAt(d,true);
  assert.ok(idx);
  const corrected=extra.get(d).filter(r=>r.corrected).length;
  const daily={d,next,coarse:p.size+corrected,corrected,extra:extra.get(d).length-corrected,bench:benchmark(d,next),checks:0,excluded:0,
    okNext:0,issues:[],warnings:0,maxVolDiff:0,maxAmountDiff:0,books:{},candidates:[]};
  const rows=[],closes=new Map(),paths=new Map(),bad=[];
  function record(code,stage,reason,hits,impact){
    daily.issues.push({d,code,stage,reason,scope:hits?.join('/')||'原池',impact});
  }
  function stats(r){
    daily.maxVolDiff=Math.max(daily.maxVolDiff,r.volDiff);
    daily.maxAmountDiff=Math.max(daily.maxAmountDiff,r.amountDiff);
    if(r.warnings)daily.warnings++;
  }
  for(const {code,name,hits} of universe){
    const bars=history(code,next),b=bars.at(-1)?.date===next?bars.pop():null,a=bars.at(-1);
    const v=load(code,d,a);
    const w=load(code,next,b);
    if(!w.reason){daily.okNext++;stats(w)}
    else record(code,'次日',w.reason,hits,'仅影响需卖出此股的组合或候选');
    const relevant=c=>!hits||hits.includes(c.extra);
    if(v.reason){
      const backup=decode(d,a,archive(code,d));
      if(!backup.reason){
        const aux=snapshot(code,name,d,backup,bars);
        if(!scans.some(c=>relevant(c)&&accepted(aux,c))){
          record(code,'信号',v.reason+'，同花顺存档核实 '+evaluateFilters(aux,setup.params).join('、'),hits,'不满足任何相关入选条件');
          daily.excluded++;continue;
        }
      }
      bad.push({code,hits,stage:'signal',reason:v.reason});
      record(code,'信号',v.reason,hits,'相关方案整日缺失');continue;
    }
    daily.checks++;stats(v);
    const s=snapshot(code,name,d,v,bars);
    if(scans.some(c=>relevant(c)&&accepted(s,c))){
      rows.push({s,hits});
      closes.set(code,tencentDailyCloses(s,bars.slice(0,-1),d,{}));
      paths.set(s.code,[v,exitRecord(w)]);
    }
  }
  const ctx={row,read:(day,c)=>paths.get(c)[day===d?0:1],setup,decision:'14:50',regime:{level:'unavailable',budgetScale:1}};
  let baseline;
  for(const c of cases){
    if(c.one&&!idx1)continue;
    const gaps=bad.filter(x=>!x.hits||x.hits.includes(c.extra));
    if(gaps.length){
      daily.books[c.id]={issues:['缺信号 '+gaps.map(x=>x.code).join(' ')]};
      continue;
    }
    let list;
    if(!c.rescreen&&c.id!=='base')list=reweight(baseline,c);
    else {
      const source=rows.filter(r=>!r.hits||r.hits.includes(c.extra)).map(r=>r.s);
      const result=screenCandidates(source,c.config,{tradeDate:d,topN:80,allowEmpty:true,indexData:c.one?idx1:idx,
        history:{provider:'tencent',closes,calendars:{}}});
      list=result.top;
      if(c.id==='base'){
        baseline=list;
        daily.passed=result.stats.stage1;
        daily.candidates=list.map(s=>diagnostics(s,ctx));
        for(const r of daily.candidates)if(r.ret===null)record(r.code,'候选结算',r.reason,null,'不进入候选收益样本');
        daily.above=list.filter(s=>s.score>=72).length;
      }
      if(c.one){
        const scores=new Map(list.map(s=>[s.code,s.score]));
        daily.scoreChanges=baseline.filter(s=>s.score!==scores.get(s.code)).length;
      }
    }
    if(c.legacy)list=replayEightPointTail(list);
    daily.books[c.id]=bookFor(list,ctx,c);
    if(c.detail)daily.books[c.id].above=list.filter(s=>s.score>=c.config.params.min_score).length;
    if(daily.books[c.id].issues)record('',c.id,daily.books[c.id].issues.join('，'),null,'该组合整日未结算');
  }
  if(!pilot&&bad.length)console.log(d,'未核实信号',bad.length);
  return daily;
}
