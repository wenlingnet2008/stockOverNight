import {stock,indexes,tradeDate} from "./fixtures/strategy-data.mjs";
import {DEFAULT_PARAMS,screenCandidates} from "../lib/engine.js";
import {previousTradingDays} from "../lib/trading-calendar.js";

export const config={...structuredClone(DEFAULT_PARAMS),params:{...DEFAULT_PARAMS.params,board:"cyb"},
  capital:100000,topN:3,maxPositionPct:35,cashBufferPct:20};
export const day=tradeDate, next="2026-12-11", range={from:day,to:day};
export const close=day+"T07:06:00.000Z", morning=next+"T02:05:00.000Z";
export function batch({setup=config,generatedAt=day+"T06:49:57.000Z",stamp="20261210144950",empty=false,undated=false}={}){
  const {minutes,kline,...base}=stock;
  const data=structuredClone(indexes),idx=data.sz399006;
  idx.pct=0.5;
  idx.quote_time=stamp;
  idx.minutes.points.push({...idx.minutes.points.at(-1),time:"1449"});
  const deepData={},closes=new Map();
  const stocks=Array.from({length:21},(_,i)=>{
    const code=String(300001+i),full="sz"+code,skip=empty||i>=11;
    if(!skip){
      deepData[full]={kline:structuredClone(kline),minutes:{date:minutes.date,points:[...minutes.points,{time:"1449",price:20,avg:19.7,cum_vol:10000}]}};
      // 第 11 名的 MA20 乖离符合严格风控，其他候选会被拦下。
      if(i===9)for(const bar of deepData[full].kline.slice(0,-4))bar.close=17.9;
      const dates=previousTradingDays(day,20);
      closes.set(full,new Map(dates.map(d=>[d,{closeCents:2000,limitCents:i===10&&d===dates[9]?2000:2400}])));
    }
    return {...base,code,full_code:full,quote_time:undated&&i===10?"":stamp,name:skip?"ST Test":"样本"+code,buy_ratio:i===10?1.25:1.6};
  });
  const provider=setup.market.provider,history={provider,closes,calendars:{}};
  const evidence={cutoff:"1449",indexes:data,deepData,closes:[...closes].map(([k,v])=>[k,[...v]])};
  if(undated)evidence.missingDates=["300011"];
  const r=screenCandidates(stocks,setup,{tradeDate,deepData,indexData:data,history,evidence});
  if(undated){
    r.top=evidence.study.pool.slice(0,10).map((s,i)=>({...s,rank:i+1}));r.accepted=evidence.study.pool.length;
  }
  r.market.quote_fetch={partial:false,failed_batches:0};
  return {...r,generatedAt,evidence,marketProvider:provider,quoteSnapshot:stocks};
}

export function mockReader(date,{gap,fail,raw=false,corporate=false}={}){
  const calls=[];
  const times=date===day?[...Array.from({length:10},(_,i)=>"145"+i),"1500"]:
    [...Array.from({length:30},(_,i)=>"09"+(30+i)),"1000"];
  return {calls,
    async minutes(code){
      calls.push("m"+code);
      return {date,points:times.map((time,i)=>({time,price:20,avg:19.99,cum_vol:100*(i+1)}))
        .filter(p=>code!==gap||p.time!=="0942")};
    },
    async quotes(codes){
      calls.push("q");
      return {stocks:raw?codes.map(code=>({code,price:20,open:19.9,volume:10000,prev_close:20,
        quote_time:date.replaceAll("-","")+(date===day?"150000":"100400")})):[]};
    },
    async bars(code){
      calls.push("b"+code);
      if(code===fail)throw Error("模拟日 K 不可用");
      return [day,next].map(date=>({date,volume:10000,open:19.9,close:20,corporateAction:date===next&&corporate}));
    }};
}
