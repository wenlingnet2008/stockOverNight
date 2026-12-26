import {DatabaseSync} from 'node:sqlite';
import {existsSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {modelName,primaryModel,dates,modelsFor,replay,validation,scoreBars,tencentTail,ensure,codes,norm} from './score.js?v=1.1.1';
import {isoDay,isTradingDay,previousTradingDays} from './calendar.js';
import {apiKey,request,parseDaily} from './kline.js';

export const shanghai=(now=new Date())=>new Date(now.getTime()+28800000).toISOString().slice(0,19);
function select(path,fn,fallback){
  if(!path||!existsSync(path))return fallback;
  let db;
  try{
    db=new DatabaseSync(path,{readOnly:true});
    return fn(db);
  }catch{throw Error('无法读取工作区推荐代码');}
  finally{db?.close();}
}
// 工作区只在显式导入 V2 推荐代码时使用。风险预测不访问本地行情。
export function sessionPaths(directory,config={}){
  ensure(directory,'请先选择有工作目录的会话');
  return {state:resolve(directory,config.stateDir||'.overnight-hold')};
}
const hasTable=(db,name)=>!!db.prepare("select 1 from sqlite_master where type='table' and name=?").get(name);
async function tradingCalendar(date,fetchTencent){
  if(isTradingDay(date,{})!=null)return {};
  // 新年度没有内置休市表时，使用上证指数已成交的交易日。
  const bars=await fetchTencent?.('sh000001',date,'calendar').catch(()=>null);
  const sessions=[...new Set((bars??[]).map(b=>isoDay(b.date)).filter(d=>d&&d<=date))].sort();
  ensure(sessions.length>=253 && sessions.at(-1)===date,'缺交易日历，腾讯指数未覆盖所选交易日');
  const calendar={};
  for(const d of sessions)(calendar[d.slice(0,4)]??=new Set()).add(d);
  return calendar;
}
function latestCodes(path,date){
  return select(path,db=>{
    const best=[];
    for(const t of ['recommendation_runs','study_runs']){
      if(!hasTable(db,t))continue;
      const rec=db.prepare("SELECT json_extract(payload,'$.top') picks,generated_at stamp, rowid seq FROM "+t+
        " WHERE trade_date=? AND json_extract(payload,'$.liveScan')=1 AND json_extract(payload,'$.scoringVersion')='v2'"+
        " AND julianday(generated_at) BETWEEN julianday(?) AND julianday(?) ORDER BY julianday(generated_at) DESC,rowid DESC LIMIT 1")
        .get(date,date+'T14:30:00+08:00',date+'T14:50:00+08:00');
      if(rec)best.push(rec);
    }
    const chosen=best.sort((a,b)=>Date.parse(b.stamp)-Date.parse(a.stamp))[0];
    if(!chosen)return [];
    const picks=new Set();
    for(const p of JSON.parse(chosen.picks)??[]){
      try{picks.add(norm(p.code).slice(2));}catch{continue;}
      if(picks.size===10)break;
    }
    return [...picks];
  },[]);
}
export async function run(root,req={},now=new Date(),fetchBars=request,fetchTencent){
  const clock=shanghai(now),today=clock.slice(0,10),action=req.action??'status';
  const date=req.date||today;
  ensure(typeof date==='string' && isoDay(date)===date && date<=today,'请使用有效的上海日期，不能晚于今天');
  if(action==='replay'){
    const d=req.date||dates[0];
    return {action,modelName,primaryModel,date:d,rows:replay(d),asOf:clock};
  }
  if(action==='status')return {action,modelName,primaryModel,today,asOf:clock,dates,validation:validation(),serviceVersion:'1.1.1',manualProvider:true,
    source:'默认腾讯财经优先，KLineAPI 备用，可指定单一行情源',mode:'observe-only',online:true,klineConfigured:!!apiKey()};
  ensure(root,'请先选择有工作目录的会话');
  if(action==='candidates'){
    const list=latestCodes(join(typeof root==='string'?root:root.state,'overnight.sqlite'),date);
    ensure(list.length,'该日没有可导入的 14:30–14:50 V2 扫描记录，请手动输入股票代码');
    return {action,date,codes:list};
  }
  // 独立面板手动选源使用单独的动作。旧服务会拒绝未知动作，不能按默认源取数。
  ensure(action==='score'||action==='scoreSelected','不支持此操作');
  const {provider='auto'}=req;
  ensure(action!=='scoreSelected'||provider!=='auto','手动识别必须指定单一行情源');
  ensure(['auto','tencent','klineapi'].includes(provider),'行情源必须为 auto、tencent 或 klineapi');
  const list=codes(req.codes);
  ensure(date!==today||clock.slice(11)>='14:50:00','请等待上海时间 14:50，暂不使用未完成分钟');
  modelsFor(date);
  const onlyTencent=provider==='tencent';
  if(onlyTencent){
    ensure(date===today,'腾讯财经仅支持当日分时，往日请选择自动或 KLineAPI');
    ensure(fetchTencent,'腾讯财经接口不可用，请启用新版「隔夜持股」插件');
  }
  if(provider==='klineapi'){
    ensure(isTradingDay(date,{})!=null,'内置交易日历未覆盖该日期，请选择自动模式以通过腾讯指数核对交易日');
  }
  const tencentFeed=provider==='klineapi'?undefined:fetchTencent;
  const calendar=await tradingCalendar(date,tencentFeed);
  ensure(isTradingDay(date,calendar),'所选日期为休市日');
  const days=previousTradingDays(date,252,calendar);
  let limited=false;
  const kline=async(code,period)=>{
    ensure(!limited,'因接口受限停止后续 KLineAPI 请求');
    try{return await fetchBars(code,date,period);}
    catch(error){
      if(/密钥|权限不足|额度或频率|KLINEAPI_KEY/.test(error.message))limited=true;
      throw error;
    }
  };
  const rows=[];
  for(const code of list){
    try{
      let tencent,raw,series;
      const notes=[];
      if(date===today && tencentFeed){
        try{
          const minutes=await tencentFeed(code,date,'min1');
          ensure(minutes,'腾讯财经接口不可用，请启用新版「隔夜持股」插件');
          tencent=tencentTail(minutes,date);
        }catch(error){
          if(onlyTencent)throw error;
          notes.push('腾讯分时不可用，已切换到 KLineAPI');
        }
      }
      if(!tencent)raw=await kline(code,'min1');
      const minuteProvider=tencent?'tencent':'klineapi';
      const source=minuteProvider==='tencent'?'腾讯财经 · 联网':'KLineAPI 联网';
      if(tencentFeed){
        try{
          const bars=await tencentFeed(code,date,'day');
          ensure(Array.isArray(bars),'腾讯日线不可用，请检查「隔夜持股」行情接口');
          const past=parseDaily(bars.map(b=>({...b,vol:b.volume})),date);
          ensure(past.some(b=>b.date===days[0]),'腾讯日线缺前一交易日');
          ensure(bars.length<320 || past.some(b=>b.date<=days.at(-1)),'腾讯日线窗口不足');
          series=past;
        }catch(error){
          if(onlyTencent)throw error;
          notes.push('腾讯日线不可用，已切换到 KLineAPI');
        }
      }
      const dailyProvider=series?'tencent':'klineapi';
      if(!series){
        series=await kline(code,'day');
        notes.push('KLineAPI 日线的除权与复权口径待核实');
      }
      const dailySource=dailyProvider==='tencent'?'腾讯财经 · 不复权':'KLineAPI 联网';
      ensure(provider==='auto'||(minuteProvider===provider&&dailyProvider===provider),'返回的行情源与指定来源不符');
      rows.push({...scoreBars({code,date,raw,tencent,series,calendar,source,notes}),dailySource,minuteProvider,dailyProvider});
    }catch(err){
      rows.push({code,date,error:err.message??'联网识别失败'});
    }
  }
  return {action:'score',modelName,primaryModel,date,provider,asOf:clock,assumption:'主模型为 M1 强势，适用 14:49 涨幅 2% 至 8%；M1 分组按 V2 候选假设估计，仅作对照',rows};
}
