/** SQLite 为推荐的主存储；JSON 是兼容旧工具及工作区读取接口的镜像。 */
import { existsSync } from "node:fs";
import { join } from "node:path";
import { ensureDir, listFilesNewestFirst, readJson, writeJsonAtomic } from "./store.js";
import { withDatabase } from "./database.js";
const validScreen = (s) => s && /^\d{4}-\d{2}-\d{2}$/.test(s.tradeDate) && Array.isArray(s.top);
// 只比较所选批次之前最近一次同日、同源、同板块的全板扫描。旧批次不补算。
export function fromWatchlist(screen, runs) {
  if (!screen?.liveScan || !screen.paramsSnapshot?.params?.watch_enabled || !screen.top.length) return [];
  const previous = runs.find(r => r.liveScan && r.tradeDate === screen.tradeDate &&
    r.marketProvider === screen.marketProvider && r.board === screen.board && r.generatedAt < screen.generatedAt);
  if (!previous?.watchlist?.length) return [];
  const watched = new Set(previous.watchlist.map(s => s.code));
  return screen.top.filter(s => watched.has(s.code)).map(s => s.code);
}
const summary = (s) => ({ id: s.recommendationId, tradeDate: s.tradeDate, generatedAt: s.generatedAt ?? "", count: s.top.length, scanned: s.total ?? 0,
  accepted: s.accepted ?? s.top.length, boardName: s.board_name ?? "", source: s.source ?? "", sequence: s.sequence,
  file: `${s.recommendationId}.json`, picks: s.top.slice(0,3).map(({code,name,price,score,rank_score,factor_bonus,pct,pctChange}) => ({code,name,price,score,rank_score,factor_bonus,pct:pct??pctChange??null})) });
/** 导入既有 JSON，保持原推荐id，重复加载不会产生重复记录。 */
export function importRecommendationFiles(stateDir, db) {
  const index = readJson(join(stateDir,"recommendations","index.json"),null);
  for (const record of index?.records ?? []) {
    if (typeof record.file !== "string" || !/^[a-zA-Z0-9-]+\.json$/.test(record.file)) continue;
    if(record.id && db.hasRecommendation(record.id) && (!record.planFile || db.getPlan(record.id))) continue;
    const s = readJson(join(stateDir,"recommendations",record.file),null);
    if (!validScreen(s)) continue;
    const id=s.recommendationId??record.id;
    if (!db.hasRecommendation(id)) db.saveRecommendation({...s,recommendationId:id});
    if (record.planFile && /^[a-zA-Z0-9-]+\.plan\.json$/.test(record.planFile) && !db.getPlan(id)) {
      const plan=readJson(join(stateDir,"recommendations",record.planFile),null);
      if (plan?.recommendationId===id) db.savePlan(plan,id);
    }
  }
  for (const path of listFilesNewestFirst(join(stateDir,"screens"))) {
    const s=readJson(path,null);if(!validScreen(s))continue;
    const id=s.recommendationId??`legacy-${s.tradeDate}`;
    if (!db.hasRecommendation(id)) db.saveRecommendation({...s,recommendationId:id});
    const plan=readJson(join(stateDir,"plans",s.tradeDate+".json"),null);
    if (!db.getPlan(id) && Array.isArray(plan?.allocation) && plan.source!=="传入的 picks" && plan.generatedAt>=s.generatedAt
      && (!plan.recommendationId||plan.recommendationId===id)) db.savePlan(plan,id);
  }
}
function mirror(stateDir,db,planId) {
  const dir=ensureDir(join(stateDir,"recommendations"));
  const records=db.listRecommendations(100000).map((s)=>{
    const path=join(dir,`${s.recommendationId}.json`);
    if(!existsSync(path)) writeJsonAtomic(path,s);
    const r=summary(s),plan=db.getPlan(s.recommendationId);
    if(plan){r.planFile=`${s.recommendationId}.plan.json`;if (s.recommendationId===planId || !existsSync(join(dir,r.planFile))) writeJsonAtomic(join(dir,r.planFile),plan)}
    return r;
  });
  writeJsonAtomic(join(dir,"index.json"),{version:1,updatedAt:new Date().toISOString(),records});
}
export function archiveRecommendation(stateDir,screen) {
  if(!validScreen(screen))throw new Error("推荐快照必须含有效交易日与 top 数组");
  return withDatabase(stateDir,(db)=>{importRecommendationFiles(stateDir,db);const saved=db.saveRecommendation(screen);mirror(stateDir,db);return saved;});
}
export function archiveRecommendationPlan(stateDir,plan,screen) {
  if(!screen?.recommendationId)return null;
  return withDatabase(stateDir,(db)=>{if(!db.savePlan(plan,screen.recommendationId))return null;mirror(stateDir,db,screen.recommendationId);return `${screen.recommendationId}.plan.json`;});
}
export { summary as recommendationSummary };
