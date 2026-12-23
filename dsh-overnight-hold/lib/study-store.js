/** 研究采集与正式推荐共享行情证据。查询走只读句柄，绝不初始化账户。 */
import {DatabaseSync} from "node:sqlite";
import {existsSync} from "node:fs";
import {join} from "node:path";
import {studyRange,shiftDay,lastBefore,inspectBatch,experiment} from "./study-selection.js";
import {nextSession} from "./audit.js";
import {isTradingDay} from "./trading-calendar.js";
import {localTime,priceLimit} from "./risk.js";
import {fullCode} from "./strategy.js";
import {decodeMinutes} from "./database.js";

const exists=(db,name)=>!!db?.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?").get(name);
function openRead(dir,fn){
  const path=join(dir,"overnight.sqlite");
  const db=existsSync(path)?new DatabaseSync(path,{readOnly:true}):null;
  try {
    db?.exec("BEGIN");
    const calendars=exists(db,"trading_calendars")?
      Object.fromEntries(db.prepare("SELECT * FROM trading_calendars").all().map(r=>[r.year,new Set(JSON.parse(r.sessions))])):{};
    return fn(db,calendars);
  } finally {db?.close();}
}
export const tradingDayAt=(dir,day)=>openRead(dir,(_,cal)=>isTradingDay(day,cal));

function selectedRuns(db,config,range){
  const byDay=new Map();
  for(const table of ["recommendation_runs","study_runs"]){
    if(!exists(db,table))continue;
    const rows=db.prepare("SELECT rowid,trade_date,json_extract(payload,'$.generatedAt') stamp,json_extract(payload,'$.liveScan') live FROM "+table+
      " WHERE trade_date BETWEEN ? AND ? AND json_extract(payload,'$.marketProvider')=? AND json_extract(payload,'$.board')=?")
      .iterate(range.from,range.to,config.market.provider,config.params.board);
    for(const row of rows){
      const list=byDay.get(row.trade_date)??[];
      list.push({table,sequence:row.rowid,tradeDate:row.trade_date,generatedAt:row.stamp,liveScan:row.live===1,studyOnly:table==="study_runs"});
      byDay.set(row.trade_date,list);
    }
  }
  return byDay;
}

const hm=n=>String(Math.floor(n/60)*100+n%60).padStart(4,"0");
const mins=t=>Number(t.slice(0,2))*60+Number(t.slice(2));
function minuteIssues(raw,start,end,avg) {
  const map=new Map((raw?.points??[]).map(p=>[p.time,p]));
  const issues=[],missing=[];
  let volume=-1;
  for(let m=mins(start);m<=mins(end);m++){
    const time=hm(m),p=map.get(time);
    if(!p || raw.provisional?.includes(time) || !(p.price>0) || !Number.isFinite(p.cum_vol) || p.cum_vol<0 || (avg && !(p.avg>0)))missing.push(time);
    else{
      if(p.cum_vol<volume)issues.push(time+" 累计量倒退");
      volume=p.cum_vol;
    }
    if(raw?.conflicts?.includes(time))issues.push(time+" 行情冲突");
  }
  if(missing.length)issues.push("缺 "+missing.slice(0,4).join("、")+(missing.length>4?" 等 "+missing.length+" 分钟":""));
  return {issues,missing};
}

function reader(db,provider,experimentKey){
  const minute=exists(db,"minute_archive")&&db.prepare("SELECT captured_at,payload FROM minute_archive WHERE provider=? AND code=? AND day=?");
  const price=exists(db,"study_prices")&&db.prepare("SELECT revision,payload FROM study_prices WHERE provider=? AND code=? AND day=? ORDER BY revision DESC LIMIT 1");
  const closing=exists(db,"closing_quotes")&&db.prepare("SELECT close_cents FROM closing_quotes WHERE provider=? AND code=? AND trade_date=?");
  const last=exists(db,"study_targets")&&db.prepare("SELECT attempted_at,detail FROM study_targets WHERE run_id=? AND experiment=? AND code=?");
  return (day,code)=>{
    if(!day)return {px:{}};
    const raw=minute && minute.get(provider,code,day),row=price && price.get(provider,code,day);
    return {capturedAt:raw?.captured_at??null,revision:row?.revision??null,minutes:raw?decodeMinutes(db,provider,code,day,raw.payload):null,px:row?JSON.parse(row.payload):{},
      close:closing && closing.get(provider,fullCode(code),day)?.close_cents,
      last:(id)=>last && last.get(id,experimentKey,code)};
  };
}

export function priceEvidence(a,b,item,provider){
  const last=a.minutes?.points.find(p=>p.time==="1500");
  const minuteClose=last && !a.minutes.conflicts?.includes("1500") && !a.minutes.provisional?.includes("1500")
    ?Math.round(last.price*100):null;
  const closes=[a.close,minuteClose,a.px.close].filter(x=>x>0);
  const prices=[];
  const close=closes[0];
  if(!close)prices.push("缺 T 收盘");
  if(close && !a.close && !minuteClose && provider==="klineapi" && !a.px.raw)prices.push("收盘价格口径待核对");
  if(new Set(closes).size>1)prices.push("收盘价冲突");
  if(!(b.px.open>0))prices.push("缺次开");
  if(b.px.corporateAction)prices.push("除权或公司行为待核对");
  if(b.px.prev && close && b.px.prev!==close)prices.push("前收与 T 收盘不一致");
  if(close && ((b.px.upper && b.px.upper!==Math.round(priceLimit(item.code,close/100,"buy",item.name)*100)) ||
    (b.px.lower && b.px.lower!==Math.round(priceLimit(item.code,close/100,"sell",item.name)*100))))
    prices.push("特殊涨跌停价待核对");
  if(b.minutes?.prev_close>0 && close && Math.round(b.minutes.prev_close*100)!==close)
    prices.push("分时前收与 T 收盘不一致");
  if(a.px.conflict||b.px.conflict)prices.push("同源价格冲突");
  if(b.px.unverified || (provider==="klineapi" && b.px.open && !b.px.raw))
    prices.push("次开价格口径待核对");
  return {close,open:b.px.open??null,prices};
}

function checkStock(row,item,read,range,local){
  const a=read(row.date,item.code), b=read(row.nextDay,item.code);
  const prior=a.last(row.runId);
  const {issues:tail,missing:tailMissing}=minuteIssues(a.minutes,range.decision.replace(":",""),"1500",false);
  const {issues:morning,missing:morningMissing}=minuteIssues(b.minutes,"0930","1000",true);
  const {close,prices}=priceEvidence(a,b,item,range.provider);
  const afterTail=local>=row.date+"T15:05:00",afterMorning=row.nextDay&&local>=row.nextDay+"T10:01:00";
  const issues=[...(afterTail?tail.map(m=>"尾盘"+m):[]),...(afterMorning?morning.map(m=>"早盘"+m):[]),
    ...prices.filter(m=>afterTail && (afterMorning||!m.includes("次开")))];
  const pastGap=(row.date<range.today && !!tailMissing.length) || !!(row.nextDay && row.nextDay<range.today && morningMissing.length);
  // 早盘到 10:00 可以先判定核心覆盖。午后再留存延迟退出所需的路径。
  const extension=row.nextDay===range.today && local>=row.nextDay+"T11:31:00" &&
    !!minuteIssues(b.minutes,"1001","1130",false).missing.length;
  const needMinutes=(row.date===range.today && afterTail && !!tailMissing.length)||
    (row.nextDay===range.today && afterMorning && (!!morningMissing.length||extension));
  const needPrice=(afterTail && !a.px.close) || (afterMorning && (!b.px.open || (b.px.unverified && row.nextDay===range.today) ||
    (!b.px.final && local>=row.nextDay+"T15:05:00")));
  const ready=Boolean(afterMorning && !issues.length);
  return {...item,tailOk:afterTail&&!tail.length&&!!close,morningOk:!!afterMorning&&!morning.length&&!!b.px.open,
    ready,issues,extension,tailMissing,morningMissing,pastGap,needMinutes:Boolean(needMinutes),needPrice:Boolean(needPrice),
    estimated:!!b.minutes?.avg_estimated,attemptedAt:prior?.attempted_at??null,
    error:!ready&&prior?.detail?JSON.parse(prior.detail).error:null};
}

export function coverage(dir,config,options={},now=new Date().toISOString()){
  return scanStudy(dir,config,options,now);
}

// 在同一个只读快照内逐日处理，避免长区间把全部原始分时和压缩批次同时留在内存。
export function scanStudy(dir,config,options,now,{solo=false,visit}={}){
  const local=localTime(now),range={...studyRange(options,now),provider:config.market.provider,board:config.params.board};
  const experimentKey=range.decision==="14:50"?experiment:experiment+"-"+range.decision;
  return openRead(dir,(db,calendars)=>{
    const selected=selectedRuns(db,config,range),read=reader(db,range.provider,experimentKey);
    const days=[];
    for(let date=range.to;date>=range.from;date=shiftDay(date,-1)){
      const trading=isTradingDay(date,calendars);
      if(trading===false)continue;
      const nextDay=trading?nextSession(date,calendars):null;
      const row={date,nextDay,mature:!!nextDay&&local>=nextDay+"T10:01:00",targets:[],state:"missing",reason:""};
      days.push(row);
      if(trading===null){row.state="calendar";row.reason="缺少 "+date.slice(0,4)+" 年交易日历";continue;}
      if(local<date+"T"+range.decision+":00"){row.state="waiting";row.reason="等待决策截止，请提前完成全板扫描";continue;}
      const runs=selected.get(date)??[];
      const selectedRun=lastBefore(runs,date,range.decision);
      if(!selectedRun){row.reason=runs.length?"仅有窗外或非全板记录":"无盘中全板批次";continue;}
      const run=JSON.parse(db.prepare("SELECT payload FROM "+selectedRun.table+" WHERE rowid=?").get(selectedRun.sequence).payload);
      Object.assign(row,{runId:run.recommendationId,generatedAt:run.generatedAt,studyOnly:!!run.studyOnly});
      let picks;
      try{
        const inspected=inspectBatch(dir,run,range.decision,{solo,withPicks:!!visit});
        picks=inspected.picks;
        delete inspected.picks;
        Object.assign(row,inspected);
      }
      catch(error){row.state="invalid";row.reason=error.message;continue;}
      const cache=new Map();
      const load=(d,code)=>{
        const key=d+"/"+code;
        if(!cache.has(key))cache.set(key,read(d,code));
        return cache.get(key);
      };
      row.targets=row.targets.map(item=>checkStock(row,item,load,range,local));
      row.tailCount=row.targets.filter(t=>t.tailOk).length;
      row.morningCount=row.targets.filter(t=>t.morningOk).length;
      row.bOnly=row.targets.filter(t=>t.rankA===null).length;
      if(!nextDay){row.state="calendar";row.reason="缺少下一交易日日历";}
      else if(row.stale){row.state="stale";row.reason="决策时行情过期，仅观察";}
      else if(local<date+"T15:05:00"){row.state="waiting";row.reason="待当日 15:05 补采尾盘";}
      else if(row.targets.some(t=>t.issues.length)){row.state="gap";row.reason="行情不完整，请选择日期查看";}
      else if(!row.mature){row.state="waiting";row.reason="待 "+nextDay+" 10:01 补采早盘";}
      else {row.state="ready";row.reason=row.targets.length?"两榜行情齐备":"有效空榜";}
      if(visit && row.mature && !row.stale)visit({row,run,picks,read:load,range});
    }
    const targets=days.flatMap(d=>d.targets);
    const count=fn=>days.filter(fn).length;
    return {meta:{...range,experiment:experimentKey,asOf:now},days,summary:{expected:count(d=>d.state!=="calendar"||!!d.runId),
      valid:count(d=>d.poolSize!=null&&!d.stale),
      mature:count(d=>d.mature),selected:count(d=>!!d.runId),ready:count(d=>d.state==="ready"),
      missing:count(d=>["missing","gap","stale","invalid","calendar"].includes(d.state)),
      tracked:targets.length,bOnly:targets.filter(t=>!t.rankA).length,
      pending:targets.filter(t=>t.needMinutes||t.needPrice).length}};
  });
}

// 每次把同一来源的可核实字段追加到上一版。冲突保留双值，不能静默改写。
export function storePrice(db,provider,code,day,values,now){
  const old=db.db.prepare("SELECT revision,payload FROM study_prices WHERE provider=? AND code=? AND day=? ORDER BY revision DESC LIMIT 1")
    .get(provider,code,day);
  const prior=old?JSON.parse(old.payload):{},next={...prior};
  for(const [k,v] of Object.entries(values)){
    if(v==null)continue;
    if(["open","close","prev","upper","lower"].includes(k)&&prior[k]&&prior[k]!==v){
      next.conflict={...next.conflict,[k]:v};continue;
    }
    if(["final","raw","corporateAction"].includes(k)&&prior[k])continue;
    next[k]=v;
  }
  if(next.raw)delete next.unverified;
  if(next.quoteTime===prior.quoteTime && prior.receivedAt)next.receivedAt=prior.receivedAt;
  if(JSON.stringify(next)===JSON.stringify(prior))return;
  db.db.prepare("INSERT INTO study_prices VALUES(?,?,?,?,?,?)").run(provider,code,day,(old?.revision??0)+1,now,JSON.stringify(next));
}

export function saveProgress(db,report,attempts,now){
  const sql=db.db.prepare(`INSERT INTO study_targets VALUES(?,?,?,?,?,?,?,?,?,?,?)
    ON CONFLICT(run_id,experiment,code) DO UPDATE SET next_day=excluded.next_day,status=excluded.status,
    detail=excluded.detail,attempted_at=COALESCE(excluded.attempted_at,study_targets.attempted_at)`);
  db.transaction(()=>{
    for(const day of report.days)for(const t of day.targets){
      const key=day.runId+"/"+t.code;
      sql.run(day.runId,report.meta.experiment,t.code,report.meta.provider,day.date,day.nextDay,t.rankA,t.rankB,
        day.stale?"stale":t.ready?"ready":day.state,JSON.stringify({from:report.meta.decision,tailEnd:"15:00",morning:["09:30","10:00"],issues:t.issues,error:attempts.has(key)?attempts.get(key):t.error}),
        attempts.has(key)?now:null);
    }
  });
}
