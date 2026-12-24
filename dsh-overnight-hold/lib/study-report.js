/** M2 只读研究。先选批，再独立建仓，最后才比较同一选股日的结果。 */
import manifest from "../package.json" with {type:"json"};
import {DEFAULT_PARAMS} from "./engine.js";
import {scanStudy} from "./study-store.js";
import {archivedSetup,studyRange} from "./study-selection.js";
import {isoDay} from "./trading-calendar.js";
import {amountFields,cents,prepareEntries,settleBook} from "./study-attribution.js";
import {groupStatistics} from "./study-statistics.js";

const views={segments:["a"],limit_up_ab:["a","b"],exits:["rules","0935","1000"]};
const arms={a:"A · 原策略",b:"B · 去除涨停加分",rules:"原有纪律","0935":"09:35 定时","1000":"10:00 定时"};
const signature=xs=>xs.map(x=>x.code+"*"+x.shares).sort().join(",");
const byCode=book=>new Map(book.outcomes.filter(t=>t.shares>0).map(t=>[t.code,t]));

export function compareBooks(a,b,capitalCents,ranking){
  const left=byCode(a),right=byCode(b);
  const differences=[...new Set([...left.keys(),...right.keys()])].map(code=>{
    const x=left.get(code),y=right.get(code);
    return {code,aShares:x?.shares??0,bShares:y?.shares??0,aNetCents:x?.netCents??0,bNetCents:y?.netCents??0,
      netCents:(x?.netCents??0)-(y?.netCents??0)};
  });
  const codes=differences.some(t=>!t.aShares||!t.bShares);
  const changes={rank:ranking.some(t=>t.rankA!==t.rankB),plan:signature(a.allocation)!==signature(b.allocation),
    codes,sharesOnly:!codes && differences.some(t=>t.aShares!==t.bShares)};
  const delta=Object.fromEntries(amountFields.map(k=>[k,a.amounts[k]-b.amounts[k]]));
  if(delta.netCents!==delta.tailCents+delta.overnightCents+delta.morningCents-delta.feesCents-delta.slippageCents ||
     delta.netCents!==differences.reduce((s,t)=>s+t.netCents,0))throw Error("双榜组合对账失败");
  return {changes,differences,delta:{...delta,bps:delta.netCents*10000/capitalCents}};
}

function replay(context,picks,view){
  const a=prepareEntries({...context,picks:picks.a});
  if(view==="exits"){
    // 对照卖点共用相同已成交股数，额外的路径缺口只影响本次卖点实验。
    return Object.fromEntries(views.exits.map(strategy=>[strategy,settleBook(a,context,strategy)]));
  }
  const b=view==="limit_up_ab"?prepareEntries({...context,picks:picks.b}):null;
  return {a:settleBook(a,context),...(b?{b:settleBook(b,context)}:{})};
}

// 只保留复算所需的配置项。宿主选项或将来归档中的额外字段不会进入报告。
function replaySettings(setup){
  const {capital,topN,maxPositionPct,cashBufferPct}=setup;
  const result={capital,topN,maxPositionPct,cashBufferPct};
  for(const [section,defaults] of Object.entries(DEFAULT_PARAMS)){
    result[section]=Object.fromEntries(Object.keys(defaults)
      .filter(k=>typeof setup[section]?.[k]===typeof defaults[k]).map(k=>[k,setup[section][k]]));
  }
  return result;
}

function replayOne({row,run,picks,read,range},view){
  const setup=archivedSetup(run.paramsForPlan),regime=run.market.regime;
  const capitalCents=cents(setup.capital);
  if(!(capitalCents>0 && Number.isSafeInteger(capitalCents) && setup.risk && setup.fees))
    throw Error("缺少批次本金、风险或费用配置");
  const context={setup,row,read,decision:range.decision,regime};
  const books=replay(context,picks,view);
  const issues=Object.entries(books).flatMap(([key,book])=>book.issues.map(m=>arms[key]+" "+m));
  const ranking=row.targets.map(t=>{
    const pick=t.rankA?picks.a[t.rankA-1]:picks.b[t.rankB-1];
    return {code:t.code,name:t.name,rankA:t.rankA,rankB:t.rankB,score:pick.score,
      rankScoreA:t.rankA?picks.a[t.rankA-1].rank_score:null,rankScoreB:t.rankB?picks.b[t.rankB-1].rank_score:null,
      gene:t.gene,checkedDays:t.checkedDays,award:pick.factors?.limit_up_gene?.awarded??0,
      quoteTime:t.quoteTime,lastMinute:t.lastMinute,missing:t.issues};
  });
  const record={date:row.date,nextDay:row.nextDay,runId:row.runId,studyOnly:row.studyOnly,generatedAt:row.generatedAt,
    engine:run.engine,group:[run.engine,row.setupKey,row.topN].join("/"),setupKey:row.setupKey,topN:row.topN,
    capitalCents,regime:regime.level,ranking,genesKnown:ranking.every(t=>typeof t.gene==="boolean"),
    complete:!issues.length,issues,books};
  if(record.complete && books.b){
    Object.assign(record,compareBooks(books.a,books.b,capitalCents,ranking));
    // 按更高滑点重做整手、现金与压力校验，不只在旧收益上平扣成本。
    const base=setup.risk.slippageBps;
    record.stressBps=base<10?10:Math.min(500,base*2);
    const stressed={...setup,risk:{...setup.risk,slippageBps:record.stressBps}};
    const check=replay({...context,setup:stressed},picks,view);
    record.stressedBps=check.a.complete&&check.b.complete&&record.stressBps>base?
      (check.a.amounts.netCents-check.b.amounts.netCents)*10000/capitalCents:null;
  }
  return record;
}

export function studyReport(dir,config,options={},now=new Date().toISOString()){
  const {view,split=""}=options;
  if(!Object.hasOwn(views,view))throw Error("研究视图可选 coverage、segments、limit_up_ab 或 exits");
  if(options.strategy && options.strategy!=="rules")throw Error("主实验固定使用 rules，卖点对照请选 exits");
  const {from,to}=studyRange(options,now);
  if(split && view!=="limit_up_ab")throw Error("样本外起始日期仅适用于涨停加分对照");
  if(split && (isoDay(split)!==split || split<from || split>to))throw Error("样本外起始日期须在查询区间内");
  const keys=views[view],daily=[],setups=new Map();
  const source=scanStudy(dir,config,options,now,{solo:view!=="limit_up_ab",visit:ctx=>{
    const result=replayOne(ctx,view);
    if(!setups.has(result.group))setups.set(result.group,replaySettings(archivedSetup(ctx.run.paramsForPlan)));
    daily.push(result);
  }});
  // 缺批次、错版本、未到期一并列出，分块抽样使用完整日历序号。
  const byDate=new Map(daily.map(d=>[d.date,d]));
  const calendar=source.days.reverse().map((d,ordinal)=>{
    const result=byDate.get(d.date);
    if(result)result.ordinal=ordinal;
    const reason=result?.complete?"":result?result.issues.join("，"):d.reason;
    return {date:d.date,nextDay:d.nextDay,mature:d.mature,runId:d.runId??null,generatedAt:d.generatedAt??null,
      studyOnly:d.studyOnly??null,setupKey:d.setupKey??null,topN:d.topN??null,coverage:d.state,
      state:result?(result.complete?"complete":"incomplete"):d.state,group:result?.group??null,reason};
  });
  daily.reverse();
  const groups=[...setups].map(([id,setup])=>{
    const rows=daily.filter(d=>d.group===id),first=rows[0];
    return {id,setupKey:first.setupKey,engine:first.engine,topN:first.topN,capitalCents:first.capitalCents,
      firstDate:first.date,lastDate:rows.at(-1).date,setup,
      ...groupStatistics(rows,keys,calendar,split)};
  });
  const complete=daily.filter(d=>d.complete).length;
  const trades=daily.flatMap(d=>keys.flatMap(key=>d.books[key].outcomes.filter(t=>t.shares>0)
    .map(t=>({...t,date:d.date,nextDay:d.nextDay,arm:key,runId:d.runId,inSampleSet:d.complete}))));
  const issues=calendar.filter(d=>d.state!=="complete").map(({date,state,reason})=>({date,state,reason}));
  const summary={...source.summary,eligible:daily.length,complete,paired:view==="limit_up_ab"?complete:null,
    excluded:source.summary.mature-complete,groups:groups.length,
    status:!complete?"尚无可结算交易日":groups.length>1?"配置分组展示":groups[0].stability?.verdict??"回放已完成"};
  return {meta:{...source.meta,view,schemaVersion:1,pluginVersion:manifest.version,timeZone:"Asia/Shanghai",
    experiment:view==="limit_up_ab"?source.meta.experiment:view+"-v1",
    split:split||null,keys,arms,unit:"Cents 为分，Pct 为百分数，Bps 为基点，配置中的资金和最低佣金为元",fixedCapital:true,
    note:"按日独立回放，未投入资金收益为零。只在同一配置内比较可结算日期。分钟价格不能保证实际成交。"},
    coverage:calendar,summary,groups,daily,trades,issues};
}
