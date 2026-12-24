/** M1 双榜使用当时的合格池。任何后验行情都不能参与选批、评分或重排。 */
import {isDeepStrictEqual as equal} from "node:util";
import {compareV2, strategyParams, rankedTop, screenCandidates, normDate, round} from "./strategy.js";
import {screenBlock} from "./execution.js";
import {snapshotIssue, quoteMillis, localTime, inWindow} from "./risk.js";
import {evidenceFor} from "./archive.js";
import {isoDay,previousTradingDays} from "./trading-calendar.js";

export const experiment="limit-up-20d-5-v1";
export const shiftDay=(day,n)=>new Date(Date.parse(day)+n*86400000).toISOString().slice(0,10);

export function studyRange(options,now){
  const today=localTime(now).slice(0,10);
  const to=options.to||today,decision=options.decision??"14:50";
  if(!isoDay(to))throw Error("样本检查需要有效结束日期");
  const from=options.from||shiftDay(to,-13);
  if(![from,to].every(d=>typeof d==="string"&&d.length===10&&isoDay(d)===d)||from>to||to>today)
    throw Error("样本检查需要有效起止日期，结束日期不能晚于今天");
  if(Date.parse(to)-Date.parse(from)>365*86400000)throw Error("请按不超过 366 天的区间检查样本");
  if(!/^14:(3\d|4\d|5[0-4])$/.test(decision))throw Error("研究决策时间须在 14:30 至 14:54 之间");
  return {today,from,to,decision};
}

export function lastBefore(runs,date,decision) {
  const start=Date.parse(date+"T14:30:00+08:00"),end=Date.parse(date+"T"+decision+":00+08:00");
  return runs.filter(r=>r.liveScan===true && r.tradeDate===date &&
    Date.parse(r.generatedAt)>=start && Date.parse(r.generatedAt)<=end)
    .sort((a,b)=>Date.parse(b.generatedAt)-Date.parse(a.generatedAt)||
      Number(!!a.studyOnly)-Number(!!b.studyOnly)||b.sequence-a.sequence)[0];
}

export function dualRanks(pool,n) {
  const a=rankedTop([...pool].sort(compareV2),n);
  const b=rankedTop(pool.map(p=>{
    const awarded=p.factors.limit_up_gene.awarded;
    return {...p,rank_score:round(p.rank_score-awarded),factor_bonus:p.factor_bonus-awarded};
  }).sort(compareV2),n);
  const targets=new Map();
  for(const [rank,list] of [["rankA",a],["rankB",b]])for(const p of list){
    const gene=p.factors.limit_up_gene;
    const item=targets.get(p.code)??{code:p.code,name:p.name,rankA:null,rankB:null,
      gene:gene.pass,checkedDays:gene.checkedDays,awarded:gene.awarded,
      quoteTime:p.quote_time,lastMinute:p.minute_summary?.last_time};
    item[rank]=p.rank;
    targets.set(p.code,item);
  }
  return {a,b,targets:[...targets.values()]};
}

// 仅用于历史 V2 归档和同日对照。旧版先将第⑧步单独折算到 8 分，再计入基础分。
export function replayEightPointTail(pool) {
  return pool.map(s=>{
    const tail=s.steps.s8;
    if(s.scoring_version!=="v2" || tail.max!==15)throw Error("尾盘分值版本不匹配");
    const part=round(tail.score*8/15), delta=part-tail.score;
    const score=round(s.score+delta);
    return {...s,steps:{...s.steps,s8:{...tail,max:8,score:part}},
      ...(s.raw_score==null?{}:{raw_score:round(s.raw_score+delta)}),
      score,score_max:s.score_max-7,quant_score:score,rank_score:round(score+s.factor_bonus)};
  }).sort(compareV2);
}
const fingerprint=rows=>JSON.stringify(rows.map(s=>[s.code,s.price,s.score,s.rank_score,s.factor_bonus,
  s.factors?.limit_up_gene?.pass,s.factors?.limit_up_gene?.checkedDays,s.factors?.limit_up_gene?.awarded,
  s.quote_time,s.minute_summary?.last_time,s.risk?.gap,s.toi]));
// 旧批次未记录开关，当时一律分档。只在复核归档时补全。
export function archivedSetup(setup) {
  return setup?.risk && setup.risk.tieredGap === undefined
    ? {...setup,risk:{...setup.risk,tieredGap:true}} : setup;
}
export function inspectBatch(dir,run,decision,{solo=false,withPicks=false}={}){
  const date=run.tradeDate, setup=run.paramsForPlan, p=run.paramsSnapshot?.params,n=run.paramsSnapshot?.topN;
  if(run.liveScan!==true || !run.archive || !setup || !p || run.scoringVersion!=="v2")throw Error("旧批次或缺少完整 V2 归档");
  if(!solo && (!p.limit_up_enabled || p.limit_up_required || p.limit_up_days!==20 || p.limit_up_bonus!==5))
    throw Error("非标准对照配置，需启用 20 日涨停加 5 分且非必选");
  if(!inWindow(decision,setup.plan.entryWindow))throw Error("决策时间超出当时买入窗口");
  const block=screenBlock(run,archivedSetup(setup));
  if(block)throw Error(block.includes("配置已更新")?"当时的配置或风控版本无法复核":block);
  let e;
  try {e=evidenceFor(dir,run);} catch {throw Error("批次文件缺失或损坏");}
  const cutoff=decision.replace(":","");
  if(!e || e.provider!==run.marketProvider || e.day!==date || e.capturedAt!==run.generatedAt ||
      !/^\d{4}$/.test(e.cutoff)||e.cutoff>cutoff || e.cutoff>localTime(run.generatedAt).slice(11,16).replace(":","") ||
      !Array.isArray(e.stocks) || e.stocks.length!==run.total || !Number.isInteger(n) ||
      n<1 || n>80 || !equal(e.config,setup) || setup.params.board!==run.board || p.scoring_version!=="v2")
    throw Error("归档来源、参数或时间不匹配");
  if(e.study && (e.study.version!==1 || e.study.topN!==n))throw Error("研究证据版本或榜单长度不匹配");
  const byCode=new Map(e.stocks.map(s=>[s.full_code,s]));
  if(byCode.size!==e.stocks.length || (e.provider==="tencent"&&e.stocks.some(s=>!s.quote_time)))
    throw Error("全板含重复证券或缺报价时间");
  if(e.stocks.some(s=>s.quote_time && (normDate(s.quote_time)!==normDate(date)||
      !(quoteMillis(s.quote_time)<=Date.parse(run.generatedAt)))))throw Error("全板包含异日或未来报价");
  for(const [code,deep] of Object.entries(e.deepData)){
    const end=byCode.get(code)?.quote_time?.slice(8,12) || e.cutoff;
    if(!byCode.has(code) || (deep.minutes.points.length && isoDay(deep.minutes.date)!==date))
      throw Error("深检证券或分时日期不匹配");
    if(Object.keys(deep.toiHistory??{}).some(d=>d!=="error" && (!isoDay(d)||isoDay(d)>=date)))
      throw Error("TOI 证据日期无效或包含当日行情");
    if(deep.kline.some(b=>normDate(b.date)>=normDate(date))||
       deep.minutes.points.some(pt=>pt.time>end||pt.time>e.cutoff))throw Error("深检包含决策后的行情");
  }
  for(const idx of Object.values(e.indexes)){
    if(!idx.quote_time || !idx.minutes?.points?.length || isoDay(idx.minutes.date)!==date ||
       idx.minutes.points.some(pt=>pt.time>e.cutoff || pt.time>idx.quote_time.slice(8,12)) || (idx.quote_time &&
       (normDate(idx.quote_time)!==normDate(date)||!(quoteMillis(idx.quote_time)<=Date.parse(run.generatedAt)))))
      throw Error("指数行情日期或时点无效");
  }
  if((e.closes??[]).some(([,rows])=>rows.some(([d])=>!isoDay(d)||isoDay(d)>=date)))
    throw Error("封板证据日期无效或包含当日行情");
  const calendars=Object.fromEntries(Object.entries(e.study?.calendars??{}).map(([y,days])=>[y,new Set(days)]));
  if(e.study && JSON.stringify(e.study.sessions)!==JSON.stringify(previousTradingDays(date,Math.max(5,p.limit_up_days),calendars)))
    throw Error("评分交易日历与归档不符");
  const history={provider:e.provider,calendars,closes:new Map((e.closes??[]).map(([c,x])=>[c,new Map(x)]))};
  // 未保存开关的旧批次沿用原评分。
  const originalSetup={...archivedSetup(setup),params:{toi_enabled:false,...setup.params}};
  const screen=screenCandidates(e.stocks,originalSetup,{tradeDate:date,topN:80,deepData:e.deepData,indexData:e.indexes,history});
  const ranked=run.top[0]?.steps?.s8?.max===8 ? replayEightPointTail(screen.top) : screen.top;
  const pool=ranked.filter(s=>e.provider!=="klineapi"||byCode.get(s.full_code)?.quote_time);
  if(!equal(screen.paramsSnapshot.params,strategyParams({params:{toi_enabled:false,...p}})) ||
     !equal(screen.paramsSnapshot.factors,run.paramsSnapshot.factors) ||
     !equal(screen.market.regime,run.market.regime) || screen.market.quote_time!==run.market.quote_time ||
     screen.evaluated!==run.evaluated || pool.length!==run.accepted ||
     fingerprint(pool.slice(0,n))!==fingerprint(run.top) ||
     (e.study && (fingerprint(e.study.pool)!==fingerprint(pool) || !equal(e.study.factors,run.paramsSnapshot.factors))))
    throw Error("归档无法复现原始候选池或排名");
  // 原策略单独归因可使用非标准涨停配置，绝不虚构被必选条件剔除的股票。
  const original=rankedTop(pool,n);
  const {a,b,targets}=solo?{a:original,b:[],targets:original.map(s=>({
    code:s.code,name:s.name,rankA:s.rank,rankB:null,quoteTime:s.quote_time,lastMinute:s.minute_summary?.last_time,
    gene:s.factors?.limit_up_gene?.pass??null,checkedDays:s.factors?.limit_up_gene?.checkedDays??0
  }))}:dualRanks(pool,n);
  const end=Date.parse(date+"T"+decision+":00+08:00");
  let maxAge=0;
  for(const pick of new Map([...a,...b].map(s=>[s.code,s])).values()){
    const issue=snapshotIssue(pick,date,run.generatedAt,setup);
    if(issue)throw Error(pick.code+" "+issue);
    maxAge=Math.max(maxAge,(end-quoteMillis(pick.quote_time))/1000);
  }
  maxAge=Math.max(maxAge,(end-quoteMillis(run.market.quote_time))/1000);
  return {...(withPicks?{picks:{a,b}}:{}),targets,topN:n,poolSize:pool.length,maxAge,stale:maxAge>setup.risk.quoteSeconds,
    cutoff:e.cutoff,setupKey:run.settingsKey,entryEnd:setup.plan.entryWindow.split("-")[1].replace(":","")};
}
