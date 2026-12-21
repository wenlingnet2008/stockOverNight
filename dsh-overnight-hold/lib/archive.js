import {join} from "node:path";
import {readFileSync, writeFileSync, mkdirSync} from "node:fs";
import {gzipSync,gunzipSync} from "node:zlib";
import {randomUUID} from "node:crypto";
import {settingsKey,planFor} from "./execution.js";
import {archiveRecommendation,archiveRecommendationPlan,importRecommendationFiles} from "./recommendations.js";
import {withDatabase} from "./database.js";
import {archiveClosingQuotes} from "./close-history.js";
import {ensureDir,writeJsonAtomic} from "./store.js";
import {localTime} from "./risk.js";

export function withAccount(dir,params,action){
  if(!params.risk?.research) return withDatabase(dir,action);
  return withDatabase(dir,db=>{importRecommendationFiles(dir,db); return action(db);},true);
}
export function cutMinutes(raw,day,cutoff="1500"){
  if(!raw || String(raw.date).replaceAll("-","")!==day.replaceAll("-","")) return {date:day,points:[]};
  return {...raw,points:(raw.points??[]).filter(p=>p.time<=cutoff && ((p.time>="0930" && p.time<="1130") || (p.time>="1300" && p.time<="1500")))};
}
export function capture(dir,result,config,liveScan,{studyOnly=false}={}){
  const {quoteSnapshot,evidence,...screen}=result;
  const id=randomUUID();
  const setup={};
  for(const k of ["capital","topN","maxPositionPct","cashBufferPct","params","plan","fees","risk","market"]) setup[k]=config[k];
  if(quoteSnapshot && !studyOnly) archiveClosingQuotes(dir,result);
  const data={...screen,liveScan,settingsKey:settingsKey(config),recommendationId:id,paramsForPlan:setup};
  if(evidence) try {
    const target=join(dir,"batches");
    mkdirSync(target,{recursive:true});
    data.archive=id+".json.gz";
    writeFileSync(join(target,data.archive),gzipSync(JSON.stringify({...evidence,stocks:quoteSnapshot,
      provider:screen.marketProvider,capturedAt:screen.generatedAt,day:screen.tradeDate,config:setup})),{flag:"wx"});
  } catch (error) {
    // 研究证据失败不能让正式扫描丢失，缺失批次会在检查页单列。
    if(studyOnly) throw error;
    delete data.archive;
    data.warnings=[...(data.warnings??[]),"批次归档失败，无法进行研究回放，请检查目录和可用空间"];
  }
  if(studyOnly){
    if(!data.archive)throw Error("研究扫描缺少行情证据");
    data.studyOnly=true;
    return withDatabase(dir,db=>{
      db.db.prepare("INSERT INTO study_runs VALUES(?,?,?,?)").run(id,data.tradeDate,data.generatedAt,JSON.stringify(data));
      return data;
    });
  }
  const saved=archiveRecommendation(dir,data);
  const snapshot=writeJsonAtomic(join(ensureDir(join(dir,"screens")),saved.tradeDate+".json"),saved);
  const quoteSnapshotFile=quoteSnapshot?writeJsonAtomic(join(ensureDir(join(dir,"quotes")),saved.board+"-"+saved.tradeDate+".json"),
    {provider:saved.marketProvider,tradeDate:saved.tradeDate,board:saved.board,stocks:quoteSnapshot,quote_fetch:saved.market.quote_fetch}):null;
  return {...saved,snapshot,quoteSnapshotFile};
}
export function evidenceFor(dir,screen){
  if(!screen.archive || !/^[a-f0-9-]+\.json\.gz$/.test(screen.archive)) return null;
  return JSON.parse(gunzipSync(readFileSync(join(dir,"batches",screen.archive))).toString());
}
export function buildSavedPlan(dir,screen,config,preview=false,persist=true){
  const plan=withAccount(dir,config,db=>planFor(db,screen,config,new Date().toISOString(),preview));
  if(!persist) return plan;
  if(config.risk?.research || preview){
    if(config.risk?.research)withAccount(dir,config,db=>db.savePlan(plan,screen.recommendationId));
    const saved=writeJsonAtomic(join(ensureDir(join(dir,"research-plans")),screen.recommendationId+".json"),plan);
    return {...plan,saved};
  }
  const saved=writeJsonAtomic(join(ensureDir(join(dir,"plans")),plan.tradeDate+".json"),plan);
  archiveRecommendationPlan(dir,plan,screen);
  return {...plan,saved};
}
export function clipEvidence(rows,deepData,indexes,day) {
  const now=localTime(new Date()), clock=now.slice(11,16).replace(":","");
  const ceiling=day<now.slice(0,10)?"1500":day>now.slice(0,10)?"0000":clock;
  const stamps=rows.map(s=>s.quote_time).filter(t=>t?.length===14 && t.slice(0,8)===day.replaceAll("-","")).sort();
  const end=[ceiling,stamps.at(-1)?.slice(8,12)??"1500","1500"].sort()[0];
  for(const s of rows){
    const deep=deepData[s.full_code];
    if(!deep) continue;
    const cut=[end,s.quote_time?.slice(8,12)||end].sort()[0];
    deep.minutes=cutMinutes(deep.minutes,day,cut);
    // 当日K只允许由快照重建。
    deep.kline=deep.kline.filter(b=>String(b.date).replaceAll("-","")<day.replaceAll("-",""));
  }
  for(const index of Object.values(indexes)) index.minutes=cutMinutes(index.minutes,day,end);
  return {cutoff:end,deepData,indexes};
}
