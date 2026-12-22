import {withDatabase} from "./database.js";
import {importRecommendationFiles} from "./recommendations.js";
import {evaluatePendingOutcomes,repairEarly,summarizeOutcomes} from "./audit.js";
import {studyReport} from "./study-report.js";
import {formatStudy} from "./study-export.js";
import {coverage} from "./study-store.js";
import {collectStudy,marketReader} from "./study-collect.js";
import {marketOptions,MARKET_PROVIDERS} from "./market.js";
import {BOARD_CONFIG,shanghaiDate} from "./strategy.js";
import {cutMinutes} from "./archive.js";
import {mapLimit} from "./market-tencent.js";
import {localTime} from "./risk.js";
import {replayArchive,simulateRoundTrip} from "./replay.js";

export async function review(dir,config,options={}){
  if(options.action==="study"){
    // 限于只读查询。切换历史来源不改变正式选股、回填或定时任务的配置。
    const provider=options.provider??config.market.provider,board=options.board??config.params.board;
    if(typeof provider!=="string"||!Object.hasOwn(MARKET_PROVIDERS,provider))throw Error("研究行情源必须是 tencent 或 klineapi");
    if(typeof board!=="string"||!Object.hasOwn(BOARD_CONFIG,board))throw Error("研究板块必须是 cyb、main、scb 或 all");
    const scope={...config,market:{...config.market,provider},params:{...config.params,board}};
    if(options.view==null || options.view==="coverage"){
      if(options.format!=null)throw Error("导出时请选择 segments、limit_up_ab 或 exits");
      return coverage(dir,scope,options);
    }
    const report=studyReport(dir,scope,options);
    return options.format==null?report:formatStudy(report,options.format);
  }
  if(options.action==="studyCollect"){
    if(options.refresh===false)return coverage(dir,config,options);
    return collectStudy(dir,config,options);
  }
  if(options.action!=null && !["audit","summary","repair","backtest","scenario"].includes(options.action))throw Error("未知复盘操作");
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
  const reader=marketReader(dir,provider,today,undefined,opts);
  const study=options.includeStudy===true?await collectStudy(dir,config,options,new Date().toISOString(),reader):null;
  const result=await evaluatePendingOutcomes({
    readTargets:(day,lim)=>use(db=>db.pendingOutcomeTargets(day,lim,provider)),
    writeOutcomes:(_rows,finalize)=>use(finalize),
    fetchKline:reader.bars,fetchMinutes:reader.minutes,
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
        const m=cutMinutes(await reader.minutes(code),today,clock);
        if(m.points.length){use(db=>db.storeMinutes(provider,code,today,m));archived++;}
        else result.warnings.push(code+" 缺少当日可归档的分时");
      } catch(e){result.warnings.push(code+" 分时归档失败 "+e.message);}
    });
  }
  result.archived=archived;
  if(study){result.study=study;result.warnings.push(...study.warnings);}
  result.summary=use(summary);
  return result;
}
