// Run from the project with Node 22+. Historical KLineAPI min1 only.
import {resolveApiKey} from '../lib/market-klineapi.js';
import {days,signals,pool,openMinutes,cache,times,db} from './research/base.mjs';
import {additional} from './research/universe.mjs';
import {gzipSync} from 'node:zlib';
import {statfsSync} from 'node:fs';
import {setTimeout as wait} from 'node:timers/promises';
import {parseArgs} from 'node:util';
const {values}=parseArgs({options:{limit:{type:'string',default:'9000'},plan:{type:'boolean'},extras:{type:'boolean'},interval:{type:'string',default:'705'}}});
const limit=+values.limit, interval=+values.interval;
if(!Number.isInteger(limit)||limit<=0||!(interval>=620))throw Error('检查请求上限或间隔');
const con=openMinutes(false);
const needs=new Map();
const ready=con.prepare('select n from minutes where code=? and d=?');
const listed=db.prepare('SELECT 1 FROM bars WHERE code=? AND trade_date=? AND volume_raw>0');
const extra=values.extras?additional():null;
for(const [i,d] of signals.entries())for(const c of (extra?extra.get(d).map(x=>x.code):pool.get(d).keys())){
  if(!needs.has(c))needs.set(c,new Set());
  for(const j of [i,i+1])if(ready.get(c,days[j])?.n!==240&&listed.get(c,days[j]))needs.get(c).add(j);
}
const jobs=[];
for(const [code,indices] of needs){
  let job;
  for(const i of indices){
    if(!job||i-job.i>=20){job={code,i,first:days[i]}; jobs.push(job);}
    job.last=days[i];
  }
}
jobs.sort((a,b)=>b.i-a.i||a.code.localeCompare(b.code));
console.log('stocks',needs.size,'batches',jobs.length,'days',signals.length,'dates',days[0],days.at(-1));
if(values.plan||!jobs.length){con.close();process.exit(0)}
const api=resolveApiKey(),put=con.prepare('INSERT INTO minutes VALUES(?,?,?,?) ON CONFLICT(code,d) DO UPDATE SET content=excluded.content,n=excluded.n WHERE excluded.n>minutes.n');
const recent=con.prepare('select max(ts) as ts from attempts');
const used=con.prepare('select count(*) n from attempts where ts>?');
const mark=con.prepare("INSERT INTO attempts VALUES(?,?,?,?,'pending')");
const finish=con.prepare('UPDATE attempts SET state=? where ts=?');
let left=limit,next=(recent.get().ts??0)+interval,stop='',success=0,empty=0,errors=0;
async function fetchJob({code,first,last}){
  while(!stop&&Date.now()<next)await wait(Math.max(1,next-Date.now()));
  if(stop)return;
  if(!left || used.get(Date.now()-86400000).n>=9400){stop='请求预算已到';return}
  const {bavail,bsize}=statfsSync(cache);
  if(bavail*bsize<1024**3){stop='磁盘不足';return}
  const ts=Date.now();next=ts+interval;left--;mark.run(ts,code,first,last);
  const u=new URL('https://klineapi.com/v1/kline');
  u.search=new URLSearchParams({code:code.slice(2),period:'min1',count:'5000',start:first,end:last});
  let state='network';
  try{
    const res=await fetch(u,{headers:{'X-API-Key':api},signal:AbortSignal.timeout(18000),redirect:'error'});
    const j=await res.json().catch(()=>({})),num=res.ok?Number(j.code):res.status;
    if(num!==0||!Array.isArray(j.data)){
      state='API '+num;
      if(num===429){
        const msg=String(j.message??j.msg??'');
        console.log('限额类型',/分钟|minute/i.test(msg)?'分钟':/每天|当日|每日|day|daily/i.test(msg)?'每日':'未标注','retry-after',Number(res.headers.get('retry-after')));
      }
      if([401,403,429].includes(num))stop=state;
      throw Error();
    }
    state='invalid';
    const parts=new Map();
    for(const b of j.data){
      const d=b.datetime.slice(0,10), t=b.datetime.slice(11,16).replace(':','');
      const vals=[b.open,b.high,b.low,b.close,b.vol,b.amount];
      if(d<first||d>last||!times.includes(t)||!days.includes(d)||!vals.every(Number.isFinite))throw Error();
      if(!parts.has(d))parts.set(d,new Map());
      const p=parts.get(d);
      if(p.has(t))throw Error();
      p.set(t,vals);
    }
    con.exec('BEGIN');
    for(const [d,p] of parts){
      const a=times.map(t=>p.get(t)??null);
      put.run(code,d,p.size,gzipSync(JSON.stringify(a),{level:2}));
    }
    con.exec('COMMIT');
    if(parts.size){state='ok';success++}else{state='empty';empty++}
  }catch{
    if(con.isTransaction)con.exec('ROLLBACK');
    if(++errors>=25&&errors>success/10)stop='错误过多，请检查网络和返回范围';
  }
  finish.run(state,ts);
  if(state!=='ok'||(success+empty+errors)%100===0||success<=3)console.log(new Date().toISOString(),success,empty,errors,code,first,last,state);
}
let pos=0;
async function worker(){while(!stop&&pos<jobs.length)await fetchJob(jobs[pos++])}
await Promise.all([worker(),worker(),worker()]);
console.log({success,errors,empty,stop,total:jobs.length});
con.close();
if(stop||errors)process.exitCode=1;
