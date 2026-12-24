// Only the reconstruction of data is specific to this study. Scores, positions,
// trade simulation and fees all come from the installed strategy.
import {readFileSync,existsSync} from 'node:fs';
import {join} from 'node:path';
import {gunzipSync} from 'node:zlib';
import assert from 'node:assert/strict';
import {root,db,days,cache,openMinutes,times} from './base.mjs';
import {normalizeCandidate,round,elapsedTradeMinutes} from '../../lib/strategy.js';
import {priceLimit} from '../../lib/risk.js';
import {previousTradingDays} from '../../lib/trading-calendar.js';
import {cents} from '../../lib/study-attribution.js';
import {splitRatio,comparableVolumes} from './events.mjs';

const indexes=JSON.parse(readFileSync(join(cache,'indexes.json')));
export const previous=d=>previousTradingDays(d,1,{})[0];
const grid5=times.filter((t,i)=>(i+1)%5===0&&t<='1449'),grid1=times.slice(0,229);
assert.equal(grid5.length,45);
assert.equal(grid1.at(-1),'1449');
export function indexAt(d,one=false){
  const result={};
  for(const code of ['sh000001','sz399001','sz399006']){
    const {name,intraday,daily}=indexes[code],series=intraday[d];
    const values=one?series?.archive1??series?.ths1:series?.qq5;
    if(!values||!(daily[previous(d)]>0))return null;
    const points=(one?grid1:grid5).map((time,i)=>({time,price:values[i]}));
    assert.ok(points.every(p=>p.price>0));
    result[code]={code,name,price:points.at(-1).price,prev_close:daily[previous(d)],minutes:{date:d,points}};
  }
  return result;
}
export function benchmark(d,next){
  return Object.fromEntries(['sh000300','sh000905','sh000852'].map(code=>{
    const {name,daily}=indexes[code];
    assert.ok(daily[d]>0&&daily[next]>0);
    return [name,daily[next]/daily[d]-1];
  }));
}
const daily=db.prepare('SELECT trade_date date,o/100.0 open,c/100.0 close,h/100.0 high,l/100.0 low,volume_raw volume,amount_wan*10000 amount,turnover,ex_json FROM bars WHERE code=? AND trade_date<=? ORDER BY trade_date DESC LIMIT 82');
const con=openMinutes();
const fetchBar=con.prepare('SELECT n,content FROM minutes WHERE code=? AND d=?');
export function usage(){
  return {attempts:con.prepare('SELECT state,count(*) n FROM attempts GROUP BY state').all(),
    cache:con.prepare('SELECT count(*) days, sum(n) bars FROM minutes').get()};
}
export function history(code,d){
  const a=daily.all(code,d).reverse();
  for(const b of a){
    b.ex=b.ex_json?JSON.parse(b.ex_json):null;
    b.corporateAction=!!b.ex;
  }
  return a;
}
// Archived THS records are only used for cross-checking or to prove an exclusion
// when KLineAPI is empty. Never silently backfill a score or trade from them.
export function archive(code,d){
  const path=join(root,'outputs/v22-ths-20261221/data',code.slice(2)+'-60-last12736.js.gz');
  if(!existsSync(path))return null;
  const js=gunzipSync(readFileSync(path)).toString();
  const all=JSON.parse(js.slice(js.indexOf('(')+1,js.lastIndexOf(')'))).data.split(';');
  const rows=all.filter(r=>r.startsWith(d.replaceAll('-',''))).map(r=>r.split(','));
  if(rows.length!==241||rows[0][0].slice(8)!=='0930'||rows.slice(1).some((r,i)=>r[0].slice(8)!==times[i]))return null;
  const [,opening,,, ,v,a]=rows.shift();
  const raw=rows.map(([,o,h,l,c,v,a])=>[+o,+h,+l,+c,+v/100,+a]);
  const b=raw[0];
  b[0]=+opening;b[1]=Math.max(b[1],+opening);b[2]=Math.min(b[2],+opening);b[4]+=v/100;b[5]+=Number(a);
  return raw;
}
export function decode(d,bar,raw){
  const issue=reason=>({reason,px:{conflict:true},minutes:null});
  if(!bar||bar.date!==d||!bar.volume)return issue('腾讯日 K 缺失或无量');
  if(!raw||raw.length!==240||raw.some(x=>!x))return issue('1 分钟 K 不足 240 根');
  let high=0,low=Infinity,cum=0,amount=0,warnings=0;
  const points=[];
  for(let i=0;i<240;i++){
    const [open,h,l,price,volume,a]=raw[i];
    if(!(open>0&&price>0&&l>0&&l<=Math.min(open,price)&&h>=Math.max(open,price)&&volume>=0&&a>=0))return issue(times[i]+' 价量异常');
    high=Math.max(high,h);low=Math.min(low,l);cum+=volume;amount+=a;
    const avg=cum>0?amount/(cum*100):price;
    if(avg<low-.05||avg>high+.05)warnings++;
    points.push({time:times[i],open,high:h,low:l,price,volume,cum_vol:cum,amount,avg});
  }
  if([points[0].open,high,low,points.at(-1).price].some((v,i)=>cents(v)!==cents([bar.open,bar.high,bar.low,bar.close][i])))return issue('分钟与日 K 开高低收冲突');
  const volDiff=Math.abs(cum/bar.volume-1),amountDiff=Math.abs(amount/bar.amount-1);
  if(!(volDiff<=.02&&amountDiff<=.02))return issue('分钟与日 K 量额差异超 2%');
  return {minutes:{date:d,points,avg_estimated:false},px:{open:cents(bar.open),close:cents(bar.close),raw:true,corporateAction:bar.corporateAction,conflict:false},warnings,volDiff,amountDiff};
}
export function load(code,d,bar){
  const r=fetchBar.get(code,d);
  return decode(d,bar,r?.n===240?JSON.parse(gunzipSync(r.content)):null);
}
function cash(bar){return Number(bar.ex?.fh_sh||0)/10}
function adjustment(bar){
  return splitRatio(bar.ex);
}
export function snapshot(code,name,d,record,bars){
  const today=bars.at(-1),prior=bars.slice(0,-1),prev=prior.at(-1);
  assert.equal(today.date,d);assert.equal(prev.date,previous(d));
  const last5=comparableVolumes(prior.slice(-5),today);
  const qty=last5.filter(b=>b.turnover>0&&b.volume>0).map(b=>b.volume*10000/b.turnover).sort((a,b)=>a-b);
  assert.ok(qty.length>=3);
  const m=qty.length>>1,shares=qty.length%2?qty[m]:(qty[m]+qty[m-1])/2;
  const avg5=last5.reduce((sum,b)=>sum+b.volume,0)/5;
  const pc=round((prev.close-cash(today))/adjustment(today));
  const points=record.minutes.points.slice(0,229),last=points.at(-1);
  assert.equal(last.time,'1449');
  let factor=adjustment(today),dividend=cash(today);
  // Prices are raw. Bring earlier closes to the signal date's units using
  // events already effective by then. No event after d enters the signal.
  const kline=prior.reverse().map(b=>{
    const r={date:b.date,close:round((b.close-dividend)/factor),volume:b.volume*factor};
    dividend=dividend*adjustment(b)+cash(b);factor*=adjustment(b);
    return r;
  }).reverse();
  return normalizeCandidate({code:code.slice(2),full_code:code,name,price:last.price,open:points[0].open,
    high:Math.max(...points.map(p=>p.high)),low:Math.min(...points.map(p=>p.low)),volume:last.cum_vol,
    amount:last.amount,pct:round(100*(last.price/pc-1)),prev_close:pc,
    turnover:round(last.cum_vol*10000/shares),float_mv:last.price*shares,
    vol_ratio:round(last.cum_vol/avg5*240/elapsedTradeMinutes(last.time)),buy_ratio:0,
    quote_time:d.replaceAll('-','')+'144900',limit_up:priceLimit(code.slice(2),pc,'buy',name),
    minutes:{date:d,points},kline});
}
export function exitRecord(rec){
  if(rec.reason)return rec;
  const opening=rec.px.open/100;
  // No 09:30 KLineAPI bar. Only anchor the observable opening gap, with no fill.
  const point={time:'0930',price:opening,volume:0,cum_vol:0,avg:opening};
  return {...rec,minutes:{...rec.minutes,points:[point,...rec.minutes.points]}};
}
