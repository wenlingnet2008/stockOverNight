import {withDatabase} from "./database.js";
import {importRecommendationFiles} from "./recommendations.js";
import {evaluatePendingOutcomes,repairEarly,summarizeOutcomes} from "./audit.js";
import {fetchKline,fetchMinutes,marketOptions,MARKET_PROVIDERS} from "./market.js";
import {shanghaiDate} from "./strategy.js";
import {cutMinutes} from "./archive.js";
import {mapLimit} from "./market-tencent.js";
import {localTime} from "./risk.js";
import {replayArchive,simulateRoundTrip} from "./replay.js";

export async function review(dir,config,options={}){
  if(options.action==="scenario"){
    if(!config.risk?.research)throw Error("指定价测算仅限研究模式");
    return {...simulateRoundTrip(options.entryPrice,options.exitPrice,options.shares,config),studyOnly:true};
  }
  const opts=marketOptions(config), provider=opts.provider, today=shanghaiDate();
  const use=fn=>withDatabase(dir,fn);
  const summary=db=>summarizeOutcomes(db.listOutcomes(-1),{mode:"unique",...options.filters},db.auditBatches());
  const calendars=use(db=>{if(options.action!=="backtest")importRecommendationFiles(dir,db);return db.calendars();});
  if(options.action==="backtest") return use(db=>replayArchive(db,dir,config,options));
  if(options.action==="repair") return use(db=>repairEarly(db,dir));
  if(options.action==="summary" || options.refresh===false) return use(db=>({evaluated:0,failed:0,skipped:0,warnings:[],
    pendingCount:db.pendingOutcomeTargets(today,-1).length,summary:summary(db)}));
  const limit=Math.min(320,Math.max(1,Math.trunc(Number(options.limit)||80)));
  const result=await evaluatePendingOutcomes({
    readTargets:(day,lim)=>use(db=>db.pendingOutcomeTargets(day,lim,provider)),
    writeOutcomes:(_rows,finalize)=>use(finalize),
    fetchKline:(code,o)=>fetchKline(code,{...opts,...o}),fetchMinutes:code=>fetchMinutes(code,opts),
    source:MARKET_PROVIDERS[provider],provider,today,calendars,limit
  });
  // 当天尾盘信号之后的成交点必须单独采集，不能回写评分输入。
  const clock=localTime(new Date()).slice(11,16).replace(":","");
  let archived=0;
  if(clock>="1430"){
    const codes=use(db=>db.db.prepare(`SELECT DISTINCT s.code FROM recommendation_stocks s JOIN recommendation_runs r ON s.run_id=r.id
      WHERE r.trade_date=? AND json_extract(r.payload,'$.marketProvider')=? AND json_extract(r.payload,'$.liveScan')=1`).all(today,provider));
    await mapLimit(codes,3,async ({code})=>{
      try{
        const m=cutMinutes(await fetchMinutes(code,opts),today,clock);
        if(m.points.length){use(db=>db.storeMinutes(provider,code,today,m));archived++;}
        else result.warnings.push(code+" 缺少当日可归档的分时");
      } catch(e){result.warnings.push(code+" 分时归档失败 "+e.message);}
    });
  }
  result.archived=archived;
  result.summary=use(summary);
  return result;
}
