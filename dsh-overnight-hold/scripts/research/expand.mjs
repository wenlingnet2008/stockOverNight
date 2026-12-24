// First reproduce the original bounds exactly. In a second pass check if
// accounting for a recent bonus issue adds names to any tested universe.
import {db,cache,signals,pool} from './base.mjs';
import {splitRatio,comparableVolumes} from './events.mjs';
import {writeFileSync} from 'node:fs';
import {join} from 'node:path';
const codes=db.prepare("SELECT code,name FROM securities WHERE board in ('沪市主板','深市主板','创业板') and last_date>=? and name not like '%ST%' and name not like '%退%' order by code").all(signals[0]);
const query=db.prepare("SELECT trade_date d,high,low,close,turnover,volume_raw volume,ex_json FROM backtest_daily WHERE code=? AND trade_date>='2025-01-01' ORDER BY trade_date");
const baseline=new Map(signals.map(d=>[d,new Set()]));
const extra=[];
const prev=Object.fromEntries(db.prepare('select trade_date,lag(trade_date) over(order by trade_date) prev from trading_days').all().map(r=>[r.trade_date,r.prev]));
const alt={标准:[],涨幅低:[2],涨幅高:[2.5,7],量比:[2.5,6,1.2],换手:[2.5,6,1.5,2],市值小:[2.5,6,1.5,3,30,150],市值大:[2.5,6,1.5,3,80,300],振幅:[2.5,6,1.5,3,50,200,2]};
function bounds(today,last,factor){
  const {high,low,volume:v}=today;
  const ref=Math.round((last.at(-1).close-Number(today.ex?.fh_sh||0)/10)/factor*100)/100;
  if(high<ref*1.0196||low>ref*1.0704)return [];
  const shares=last.filter(r=>r.turnover>0&&r.volume>0).map(r=>r.volume*10000/r.turnover).sort((x,y)=>x-y);
  if(shares.length<3)return [];
  const m=shares.length>>1,qty=shares.length%2?shares[m]:(shares[m-1]+shares[m])/2;
  const avg=last.reduce((s,r)=>s+r.volume,0)/5;
  function pass(lo=2.5,hi=6,vr=1.5,to=3,mva=50,mvb=200,amp=3){
   return high>=ref*(1+(lo-.03)/100)&&low<=ref*(1+(hi+.03)/100)&&high-low>=ref*(amp-.03)/100&&v+10>=(vr-.03)*avg*229/240&&(v+10)*10000>=qty*(to-.03)&&high*qty>=(mva-.03)*1e8&&low*qty<=(mvb+.03)*1e8;
  }
  if(pass())return ['标准'];
  return Object.keys(alt).filter(k=>pass(...alt[k]));
}
for(const {code,name} of codes){
 const bars=query.all(code);
 for(const r of bars)r.ex=r.ex_json?JSON.parse(r.ex_json):null;
 for(let i=19;i<bars.length;i++){
  const b=bars[i],d=b.d;
  if(!baseline.has(d)||bars[i-1].d!==prev[d]||!(b.volume>0))continue;
  const last=bars.slice(i-5,i),raw=bounds(b,last,1);
  if(raw.includes('标准')){baseline.get(d).add(code);continue}
  const hits=(b.ex||last.some(x=>x.ex))?bounds(b,comparableVolumes(last,b),splitRatio(b.ex)):raw;
  if(hits.length)extra.push({d,code,name,hits:hits.includes('标准')?['送转补充']:hits});
 }
}
for(const [d,set] of baseline){
 const diff=[...set].filter(c=>!pool.get(d).has(c)).concat([...pool.get(d).keys()].filter(c=>!set.has(c)));
 if(diff.length)throw Error('粗筛复核不通过 '+d+' '+diff);
}
console.log('复核通过',signals.length,'交易日');
for(const key of [...Object.keys(alt),'送转补充','合计']){
 const set=extra.filter(x=>key==='合计'||x.hits.includes(key));
 console.log(key,set.length,new Set(set.map(x=>x.code)).size)
}
writeFileSync(join(cache,'extra.json'),JSON.stringify(extra));
