// Reconstruct the broad daily-bar bounds used before 14:49 minute replay.
// No account access, network, or changes to the historical snapshot.
import {DatabaseSync} from 'node:sqlite';
import {fileURLToPath} from 'node:url';
import {join} from 'node:path';
import {mkdirSync,writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {DEFAULT_STRATEGY_PARAMS,BOARD_CONFIG,elapsedTradeMinutes} from '../lib/strategy.js';
import {originalFilters} from './research/baseline.mjs';
import {isoDay} from '../lib/trading-calendar.js';

const root=fileURLToPath(new URL('../../',import.meta.url));
const end=isoDay(process.argv[2]??'2026-12-23'),from=isoDay(process.argv[3]??'2024-01-01');
const p=end==='2026-12-23'?{...DEFAULT_STRATEGY_PARAMS,...originalFilters}:DEFAULT_STRATEGY_PARAMS;
assert.ok(from&&end&&from<=end);
const db=new DatabaseSync(join(root,'.overnight-hold/history',end,'daily.sqlite'),{readOnly:true});
const calendar=db.prepare('SELECT trade_date FROM trading_days ORDER BY trade_date').all().map(r=>r.trade_date);
assert.ok(end===calendar.at(-1)&&from>calendar[19],'需要至少20个交易日的预热数据');
const prev=new Map(calendar.map((d,i)=>[d,calendar[i-1]]));
const days=calendar.filter(d=>d>=from);
const out=join(root,'outputs','coarse-'+from+'-'+end);
mkdirSync(out,{recursive:true});
const elapsed=elapsedTradeMinutes('1449');
const stocks=db.prepare('SELECT code,name,board,unit FROM securities WHERE last_date>=? ORDER BY code').all(from);
const get=db.prepare(`SELECT trade_date AS d,close,high,low,volume_raw,turnover,ex_json
 FROM backtest_daily WHERE code=? AND trade_date>=? ORDER BY trade_date`);
const warm=db.prepare('SELECT trade_date FROM backtest_daily WHERE code=? AND trade_date<? ORDER BY trade_date DESC LIMIT 1 OFFSET 18');
const boards=['沪市主板','深市主板','创业板','科创板','北交所'];
const isStrategy=c=>BOARD_CONFIG.all.prefixes.some(prefix=>c.startsWith(prefix));
const byDay=new Map(days.map(d=>[d,[]]));
const seen=new Set();
function possible(b,prior){
  // All volumes below in lots. Estimate float from the median of prior trades only.
  const shares=prior.filter(t=>t.volume>0&&t.turnover>0).map(t=>t.volume*10000/t.turnover).sort((a,b)=>a-b);
  if(shares.length<3)return false;
  const m=Math.floor(shares.length/2),float=shares.length%2?shares[m]:(shares[m-1]+shares[m])/2;
  const ref=Math.round((prior.at(-1).close-Number(b.ex_json?JSON.parse(b.ex_json).fh_sh||0:0)/10)*100)/100;
  const avg5=prior.reduce((s,t)=>s+t.volume,0)/5;
  return ref>0&&float>0&&b.volume>0&&
    b.high>=ref*(1+(p.pct_min-.03)/100)&&b.low<=ref*(1+(p.pct_max+.03)/100)&&
    b.high-b.low>=ref*(p.amp_min-.03)/100&&
    b.volume+10>=Math.max(0,p.vr_min-.03)*avg5*elapsed/240&&
    (b.volume+10)*10000>=float*Math.max(0,p.turnover_min-.03)&&
    b.high*float>=(p.mv_min-.03)*1e8&&b.low*float<=(p.mv_max+.03)*1e8;
}
for(const {code,name,board,unit} of stocks){
  const start=warm.get(code,from)?.trade_date??calendar[0];
  const bars=get.all(code,start);
  const standard=isStrategy(code),flagged=/ST|退/i.test(name);
  for(const [i,b] of bars.entries()){
    b.volume=unit===100?b.volume_raw:b.volume_raw/100;
    if(b.d<from||i+1<p.min_list_bars||i<5||prev.get(b.d)!==bars[i-1].d)continue;
    if(!possible(b,bars.slice(i-5,i)))continue;
    const key=b.d+code;
    assert.ok(!seen.has(key));
    seen.add(key);
    byDay.get(b.d).push({code,name,board,flagged,standard});
  }
}
db.close();
const groups={
  strategy:s=>s.standard&&!s.flagged,
  all:s=>!s.flagged,
  strategyNoNameFilter:s=>s.standard,
  allNoNameFilter:()=>true,
};
const summarize=(dates,test)=>{
  const codes=new Set();
  const counts=dates.map(date=>{
    const rows=byDay.get(date).filter(test);
    for(const s of rows)codes.add(s.code);
    return rows.length;
  });
  const sorted=[...counts].sort((a,b)=>a-b),n=counts.length;
  const total=counts.reduce((a,b)=>a+b,0);
  return {days:n,total,unique:codes.size,mean:+(total/n).toFixed(2),
    median:(sorted[Math.floor((n-1)/2)]+sorted[Math.floor(n/2)])/2,
    p90:sorted[Math.ceil(.9*n)-1],min:sorted[0],max:sorted.at(-1),
    minDate:dates[counts.indexOf(sorted[0])],maxDate:dates[counts.indexOf(sorted.at(-1))],
    zeroDays:counts.filter(n=>!n).length};
};
const periods=len=>[...new Set(days.map(d=>d.slice(0,len)))];
const periodSummary=key=>Object.fromEntries(Object.entries(groups).map(([name,test])=>[name,summarize(days.filter(d=>d.startsWith(key)),test)]));
const result={from:days[0],end,cutoff:'14:49',elapsed,params:p,overall:periodSummary(''),
  years:Object.fromEntries(periods(4).map(y=>[y,periodSummary(y)])),
  boards:Object.fromEntries(boards.map(b=>[b,summarize(days,s=>!s.flagged&&s.board===b)]))};
const count=(rows,test)=>rows.filter(test).length;
const csv=(file,rows)=>writeFileSync(join(out,file+'.csv'),'\ufeff'+rows.map(r=>r.map(x=>'"'+String(x).replaceAll('"','""')+'"').join(',')).join('\r\n')+'\r\n');
const frequencies=new Map(),hits=[['日期','代码','快照简称','板块','策略范围且通过简称过滤','通过简称过滤']];
const daily=[['日期','策略范围','沪深北合计',...boards,'策略范围不剔除ST及退市简称','沪深北不剔除ST及退市简称']];
for(const [d,rows] of byDay){
  const strategy=count(rows,groups.strategy),all=count(rows,groups.all);
  const numbers=boards.map(b=>count(rows,s=>!s.flagged&&s.board===b));
  assert.equal(strategy,numbers[0]+numbers[1]+numbers[2]);
  assert.equal(all,numbers.reduce((a,b)=>a+b,0));
  daily.push([d,strategy,all,...numbers,count(rows,groups.strategyNoNameFilter),rows.length]);
  for(const s of rows){
    hits.push([d,s.code,s.name,s.board,groups.strategy(s)?'是':'否',s.flagged?'否':'是']);
    if(!groups.strategy(s))continue;
    if(!frequencies.has(s.code))frequencies.set(s.code,{...s,n:0,first:d,years:{}});
    const f=frequencies.get(s.code),y=d.slice(0,4);
    f.n++;f.last=d;f.years[y]=(f.years[y]??0)+1;
  }
}
assert.equal(frequencies.size,result.overall.strategy.unique);
assert.equal([...frequencies.values()].reduce((sum,f)=>sum+f.n,0),result.overall.strategy.total);
csv('逐日数量',daily);
csv('逐日入围明细',hits);
csv('策略股票频次',[['代码','快照简称','板块','入围次数','首次','末次',...periods(4)],...[...frequencies.values()].sort((a,b)=>b.n-a.n).map(s=>[s.code,s.name,s.board,s.n,s.first,s.last,...periods(4).map(y=>s.years[y]??0)])]);
csv('分期统计',[['期间','范围','交易日','入围股次','去重代码数','日均','中位数','90分位','最少','最多','最少首日','最多首日','零入围天数'],
 ...['',...periods(4),...periods(7)].flatMap(k=>[['策略范围',groups.strategy],['沪深北',groups.all]].map(([label,test])=>[k||'全期',label,...Object.values(summarize(days.filter(d=>d.startsWith(k)),test))]))]);
writeFileSync(join(out,'summary.json'),JSON.stringify(result,null,2));
console.log(JSON.stringify(result));console.log(daily.at(-1),out);
