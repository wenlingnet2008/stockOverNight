import {DatabaseSync} from 'node:sqlite';
import {existsSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {dates,modelsFor,replay,validation,scoreBars,tencentTail,ensure,codes,norm} from './score.js?v=1.0.3';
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
    return {action,date:d,rows:replay(d),asOf:clock};
  }
  if(action==='status')return {action,today,asOf:clock,dates,validation:validation(),
    source:'腾讯财经优先，KLineAPI 备用',mode:'observe-only',online:true,klineConfigured:!!apiKey()};
  ensure(root,'请先选择有工作目录的会话');
  if(action==='candidates'){
    const list=latestCodes(join(typeof root==='string'?root:root.state,'overnight.sqlite'),date);
    ensure(list.length,'该日没有可导入的 14:30–14:50 V2 扫描记录，请手动输入股票代码');
    return {action,date,codes:list};
  }
  ensure(action==='score','不支持此操作');
  const list=codes(req.codes);
  ensure(date!==today||clock.slice(11)>='14:50:00','请等待上海时间 14:50，暂不使用未完成分钟');
  modelsFor(date);
  const calendar=await tradingCalendar(date,fetchTencent);
  ensure(isTradingDay(date,calendar),'所选日期为休市日');
  const days=previousTradingDays(date,252,calendar);
  let limited=false;
  const backup=async(code,period)=>{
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
      if(date===today && fetchTencent){
        try{tencent=tencentTail(await fetchTencent(code,date,'min1'),date);}
        catch{notes.push('腾讯分时不可用，已切换到 KLineAPI');}
      }
      if(!tencent)raw=await backup(code,'min1');
      const source=tencent?'腾讯财经 · 联网':'KLineAPI 联网';
      let dailySource='腾讯财经 · 不复权';
      if(fetchTencent){
        try{
          const bars=await fetchTencent(code,date,'day');
          const past=parseDaily(bars.map(b=>({...b,vol:b.volume})),date);
          ensure(past.some(b=>b.date===days[0]),'腾讯日线缺前一交易日');
          ensure(bars.length<320 || past.some(b=>b.date<=days.at(-1)),'腾讯日线窗口不足');
          series=past;
        }catch{notes.push('腾讯日线不可用，已切换到 KLineAPI');}
      }
      if(!series){
        series=await backup(code,'day');
        dailySource='KLineAPI 联网';
        notes.push('日线由 KLineAPI 补取，除权与复权口径待核实');
      }
      rows.push({...scoreBars({code,date,raw,tencent,series,calendar,source,notes}),dailySource});
    }catch(err){
      rows.push({code,date,error:err.message??'联网识别失败'});
    }
  }
  return {action,date,asOf:clock,assumption:'分组模型按 V2 候选估计，强势模型适用涨幅为 2% 至 8%',rows};
}
