import {settingsKey,planFor} from "../../lib/execution.js";
export const now="2026-12-11T06:40:00.000Z", day="2026-12-11", stamp="20261211144000";
export function freezeClock(){
  const NativeDate=Date;
  globalThis.Date=class extends NativeDate {
    constructor(...args){super(...(args.length?args:[now]));}
    static now(){return NativeDate.parse(now);}
  };
}
export function liveRun(config,input={}){
  const stocks=input.top??[{code:"300001",name:"Sample",price:20}];
  const top=stocks.map((p,i)=>({
    ...p,score:p.score??90,high:p.price*1.01,low:p.price*0.96,close_pos:0.8,bias20:4,bars_count:100,
    quote_time:stamp,minute_summary:{date:day,last_time:"1440"},amount:2e9,returns_20d:Array.from({length:20},(_,j)=>Math.cos((i+1)*j)),
    steps:Object.fromEntries(["s5","s6","s7","s8"].map(key=>[key,{pass:true,...p.steps?.[key],...(p.steps?.[key]?.pass==null?{pass:true}:{})}])),
  }));
  return {...input,top,tradeDate:day,generatedAt:now,liveScan:true,settingsKey:settingsKey(config),marketProvider:config.market.provider,
    market:{quote_time:stamp,total:2000,quote_fetch:{partial:false},regime:{upRatio:60,indexPct:1,budgetScale:1,level:"strong"}}};
}
export function setupRun(db,config,input={}){
  const run=db.saveRecommendation(liveRun(config,input));
  db.savePlan(planFor(db,run,config,now),run.recommendationId);
  return run;
}
