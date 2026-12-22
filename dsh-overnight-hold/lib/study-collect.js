import {coverage,saveProgress,storePrice} from "./study-store.js";
import {fetchKline,fetchMinutes,fetchStocks,marketOptions} from "./market.js";
import {mapLimit} from "./market-tencent.js";
import {cutMinutes} from "./archive.js";
import {withDatabase} from "./database.js";
import {localTime,quoteMillis} from "./risk.js";
import {fullCode} from "./strategy.js";
import {isoDay} from "./trading-calendar.js";

const cents=value=>Number.isFinite(value)&&value>0?Math.round(value*100):null;
const inflight=new Map();
function shared(key,job){
  if(!inflight.has(key))inflight.set(key,Promise.resolve().then(job).finally(()=>inflight.delete(key)));
  return inflight.get(key);
}

// 同一回填请求同时服务原推荐审计和双榜，不在数据库事务中等待行情。
export function marketReader(dir,provider,today,api={fetchKline,fetchMinutes,fetchStocks},options={}){
  const selected={...options,provider};
  const requests=new Map();
  const once=(key,job)=>{
    if(!requests.has(key))requests.set(key,shared(JSON.stringify([dir,provider,today,key]),job));
    return requests.get(key);
  };
  return {
    minutes:code=>once("minute:"+code,()=>api.fetchMinutes(code,{...selected,regularSessionOnly:true})),
    bars:code=>once("bars:"+code,()=>api.fetchKline(code,{...selected,count:320,adjustment:"raw"})),
    quotes:codes=>once("quotes:"+[...codes].sort().join(","),async()=>{
      const snapshot=await api.fetchStocks(codes,{...selected,resolveDates:false});
      return {...snapshot,receivedAt:new Date().toISOString()};
    }),
  };
}

export async function collectStudy(dir,config,options={},now=new Date().toISOString(),reader){
  const before=coverage(dir,config,options,now);
  const {today,provider}=before.meta,clock=localTime(now).slice(11,16).replace(":","");
  const market=reader??marketReader(dir,provider,today,undefined,marketOptions(config));
  const use=fn=>withDatabase(dir,fn);
  const tasks=new Map(),attempts=new Map(),warnings=[];
  for(const d of before.days)for(const t of d.targets){
    if(!t.needMinutes&&!t.needPrice)continue;
    const job=tasks.get(t.code)??{code:t.code,dates:new Set(),keys:[],errors:[],minutes:false,prices:false};
    job.dates.add(d.date);
    if(d.nextDay && d.nextDay<=today)job.dates.add(d.nextDay);
    job.keys.push(d.runId+"/"+t.code);
    job.minutes ||= t.needMinutes;
    job.prices ||= t.needPrice;
    tasks.set(t.code,job);
  }
  if(!before.summary.tracked)return {...before,requested:0,archived:0,warnings};
  use(db=>saveProgress(db,before,attempts,now));
  const jobs=[...tasks.values()];
  let archived=0;
  await mapLimit(jobs.filter(j=>j.minutes),3,async job=>{
    try{
      const m=cutMinutes(await market.minutes(job.code),today,clock);
      if(!m.points.length)throw Error("未返回今天的分时");
      use(db=>db.storeMinutes(provider,job.code,today,m,now));
      archived++;
    }catch(e){job.errors.push("分时采集失败 "+e.message);}
  });
  const prices=jobs.filter(j=>j.prices);
  const fresh=prices.filter(j=>j.dates.has(today));
  const quotes=new Map();
  if(fresh.length){
    try{
      const {stocks,receivedAt=now}=await market.quotes(fresh.map(j=>j.code));
      const until=Date.parse(receivedAt);
      for(const q of stocks){
        if(q.full_code && q.full_code!==fullCode(q.code))continue;
        const stamp=quoteMillis(q.quote_time);
        if(Number.isFinite(stamp)&&stamp<=until&&localTime(stamp).slice(0,10)===today&&q.volume>0)
          quotes.set(q.code,{...q,receivedAt});
        // 部分 KLineAPI 批量响应仅给出时分秒，必须由本次同一证券的分时日期确认。
        else if(provider==="klineapi"&&!q.quote_time&&/^\d{6}$/.test(q.quote_clock)&&q.volume>0){
          const m=await market.minutes(q.code).catch(()=>null);
          if(isoDay(m?.date)===today && quoteMillis(today.replaceAll("-","")+q.quote_clock)<=until)
            quotes.set(q.code,{...q,receivedAt,quote_time:today.replaceAll("-","")+q.quote_clock});
        }
      }
    }catch{warnings.push("同源快照取价失败，保留缺口并核对日 K");}
  }
  await mapLimit(prices,3,async job=>{
    let bars=[];
    try{bars=await market.bars(job.code);}catch(e){job.errors.push("日 K 采集失败 "+e.message);}
    use(db=>db.transaction(()=>{
      for(const date of job.dates){
        const q=date===today?quotes.get(job.code):null;
        const bar=bars.find(b=>isoDay(b.date)===date&&b.volume>0);
        const final=date<today||clock>="1505";
        if(bar){
          const raw=provider==="tencent" && bar.source!=="ths";
          storePrice(db,provider,job.code,date,{
            open:cents(bar.open),close:final?cents(bar.close):null,corporateAction:bar.corporateAction,
            final,raw,unverified:!raw,barSource:bar.source==="ths"?"ths-day":raw?"raw-day":"default-day"
          },now);
        }
        if(q){
          const closed=final && q.quote_time.slice(8,12)>="1500";
          storePrice(db,provider,job.code,date,{
            open:cents(q.open),close:closed?cents(q.price):null,prev:cents(q.prev_close),
            upper:cents(q.limit_up),lower:cents(q.limit_down),raw:!!cents(q.open),final:closed,quoteTime:q.quote_time,receivedAt:q.receivedAt
          },now);
        }
        if(!bar&&!q)job.errors.push(date+" 无有效同源日价");
      }
    }));
  });
  for(const job of jobs){
    const error=job.errors.join("，")||null;
    if(error)warnings.push(job.code+" "+error);
    for(const key of job.keys)attempts.set(key,error);
  }
  const report=coverage(dir,config,options,now);
  for(const d of report.days)for(const t of d.targets){
    const key=d.runId+"/"+t.code;
    if(attempts.has(key)){t.attemptedAt=now;t.error=attempts.get(key);}
  }
  use(db=>saveProgress(db,report,attempts,now));
  return {...report,requested:jobs.length,archived,warnings};
}
