import {DatabaseSync} from 'node:sqlite';
import {existsSync,readdirSync,readFileSync,realpathSync} from 'node:fs';
import {join,dirname,basename,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {gunzipSync} from 'node:zlib';
import {dates,modelsFor,replay,validation,scoreBars,ensure,codes,norm} from './score.js';
import {isoDay,isTradingDay,previousTradingDays} from './calendar.js';
import {apiKey,request} from './kline.js';

export const shanghai=(now=new Date())=>new Date(now.getTime()+28800000).toISOString().slice(0,19);
function select(path,fn,fallback){
  if(!path||!existsSync(path))return fallback;
  let db;
  try{
    db=new DatabaseSync(path,{readOnly:true});
    return fn(db);
  }catch{throw Error('本地行情归档不可读，请检查目录、数据库版本或文件锁');}
  finally{db?.close();}
}
// Harness links either the source package or its dist/dsh-gap-risk build.
// Follow that link, never search unrelated workspaces or use client-supplied paths.
function projectMarket(){
  const pkg=dirname(dirname(realpathSync(fileURLToPath(import.meta.url))));
  const parent=dirname(pkg);
  const project=basename(parent)==='dist'&&basename(dirname(parent))==='dsh-gap-risk'
    ?dirname(dirname(parent)):parent;
  return join(project,'.overnight-hold');
}
export function sessionPaths(directory,config={}){
  ensure(directory,'请先选择有工作目录的会话');
  const state=resolve(directory,config.stateDir||'.overnight-hold');
  const market=config.marketDir?resolve(directory,config.marketDir):null;
  const auto=!market&&(!config.stateDir||config.stateDir==='.overnight-hold');
  return {state,market,project:auto?projectMarket():null};
}
function paths(root,date){
  const {state,market,project}=typeof root==='string'?{state:root}:root;
  const part='klineapi-1m-'+date.slice(0,4)+'H'+(date.slice(5,7)<='06'?'1':'2');
  const minutePath=dir=>join(dir,part,'minute.sqlite');
  const fallback=!market&&project&&project!==state&&!existsSync(minutePath(state))&&existsSync(minutePath(project));
  const base=market||(fallback?project:state);
  const history=join(base,'history');
  const find=(dir,pattern)=>existsSync(dir)?readdirSync(dir).filter(n=>pattern.test(n)).sort().reverse():[];
  const valid=find(history,/^\d{4}-\d{2}-\d{2}$/).filter(d=>isoDay(d));
  const daily=valid.map(d=>join(history,d,'daily.sqlite')).find(existsSync);
  return {daily,minute:minutePath(base),part,host:join(state,'overnight.sqlite'),
    location:market?'指定目录':fallback?'插件所在项目':'工作区数据目录',
    folder:basename(basename(base)==='.overnight-hold'?dirname(base):base)};
}
const hasTable=(db,name)=>!!db.prepare("select 1 from sqlite_master where type='table' and name=?").get(name);
function calendars(path,day){
  if(day<'2027-01-01')return {};
  const result={},year=Number(day.slice(0,4));
  for(let y=year;y>=Math.max(2027,year-2);y--){
    const file=join(dirname(path),'trading-calendar-'+y+'.json');
    let sessions;
    if(existsSync(file)){
      try{sessions=JSON.parse(readFileSync(file,'utf8')).sessions;}
      catch{throw Error(y+' 年交易日历文件不可读');}
    }else{
      const data=select(path,db=>hasTable(db,'trading_calendars')?
        db.prepare('SELECT sessions FROM trading_calendars WHERE year=?').get(String(y))?.sessions:null);
      if(!data)continue;
      sessions=JSON.parse(data);
    }
    ensure(Array.isArray(sessions)&&sessions.length>=230&&sessions.length<=255&&
      sessions.every((d,i)=>typeof d==='string'&&isoDay(d)===d&&d.startsWith(y+'-')&&
      ![0,6].includes(new Date(d).getUTCDay())&&(!i||d>sessions[i-1])),y+' 年交易日历不完整或日期有误');
    result[y]=new Set(sessions);
  }
  return result;
}
function localMinutes(path,code,date){
  const row=select(path,db=>db.prepare('SELECT n,content FROM minutes WHERE code=? AND d=?').get(code,date));
  if(!row)return null;
  let bars;
  try{bars=JSON.parse(gunzipSync(row.content,{maxOutputLength:128*1024}));}
  catch{throw Error('主库分钟数据损坏');}
  ensure(Array.isArray(bars)&&bars.length===row.n&&row.n<=240,'主库分钟记录数不符');
  return bars;
}
function localDaily(path,code,date,calendar){
  return select(path,db=>{
    const prev=previousTradingDays(date,1,calendar)[0];
    if(!db.prepare('SELECT 1 FROM trading_days WHERE trade_date=?').get(prev))return null;
    const rows=db.prepare('SELECT trade_date date,o,c,ex_json IS NOT NULL ex FROM bars WHERE code=? AND trade_date<? AND volume_raw>0 ORDER BY trade_date DESC LIMIT 252').all(code,date);
    if(rows[0]?.date!==prev)return null;
    return {series:rows,name:hasTable(db,'securities')?db.prepare('SELECT name FROM securities WHERE code=?').get(code)?.name:undefined};
  },null);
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
export async function run(root,req={},now=new Date(),fetchBars=request){
  const clock=shanghai(now),today=clock.slice(0,10),action=req.action??'status';
  const date=req.date||today;
  ensure(typeof date==='string' && isoDay(date)===date && date<=today,'请使用有效的上海日期，不能晚于今天');
  if(action==='replay'){
    const d=req.date||dates[0];
    return {action,date:d,rows:replay(d),asOf:clock};
  }
  if(action==='status'){
    const status={action,today,asOf:clock,dates,validation:validation(),source:'KLineAPI',mode:'observe-only'};
    if(!root)return status;
    try{
      const files=paths(root,date);
      const days=select(files.minute,db=>db.prepare('SELECT d, count(*) n FROM minutes WHERE d<=? GROUP BY d ORDER BY d').all(today),[]);
      const coverage=Object.fromEntries(days.map(({d,n})=>[d,n]));
      return {...status,minute:existsSync(files.minute),latest:days.at(-1)?.d,coverage,
        location:files.location,folder:files.folder,part:files.part,
        daily:!!files.daily,online:!!apiKey(),host:existsSync(files.host)};
    }catch{return {...status,warning:'主库目录或数据库不可读，请检查工作区。仍可查看历史验证。'};}
  }
  ensure(root,'请先选择有工作目录的会话');
  const files=paths(root,date);
  if(action==='candidates'){
    const list=latestCodes(files.host,date);
    ensure(list.length,'该日没有可导入的 14:30–14:50 V2 扫描记录，请手动输入股票代码');
    return {action,date,codes:list};
  }
  ensure(action==='score','不支持此操作');
  const list=codes(req.codes);
  const calendar=calendars(files.host,date);
  const trading=isTradingDay(date,calendar);
  ensure(trading!=null,'缺交易日历，请在数据目录提供 trading-calendar-'+date.slice(0,4)+'.json 或在隔夜持股工作台导入完整年度日历');
  ensure(trading,'所选日期为休市日');
  ensure(date!==today||clock.slice(11)>='14:50:00','请等待上海时间 14:50，暂不使用未完成分钟');
  modelsFor(date);
  const rows=[];
  for(const code of list){
    try{
      let raw=localMinutes(files.minute,code,date),source='KLineAPI 主库';
      const notes=[];
      if(!raw){
        ensure(req.online===true,existsSync(files.minute)
          ?'主库缺 '+date+' 该股的分钟行情，可更换日期或勾选联网补取'
          :'主库缺少 '+files.part+'/minute.sqlite，请核对行情目录或勾选联网补取');
        raw=await fetchBars(code,date,'min1');
        source='KLineAPI 联网';
      }
      let day=localDaily(files.daily,code,date,calendar);
      const dailySource=day?'本地历史日线':'KLineAPI 联网';
      if(!day){
        ensure(req.online===true,'缺截至前一交易日的历史日线，可选择联网取数');
        day={series:await fetchBars(code,date,'day')};
        notes.push('日线由 KLineAPI 补取，除权与复权口径待核实');
      }
      rows.push({...scoreBars({code,name:day.name,date,raw,series:day.series,calendar,source,notes}),dailySource});
    }catch(err){
      const message=err.message??'识别失败';
      rows.push({code,date,error:message});
      if(/密钥|权限不足|额度或频率/.test(message)){
        for(const rest of list.slice(rows.length))rows.push({code:rest,date,error:'因接口受限停止后续请求'});
        break;
      }
    }
  }
  return {action,date,asOf:clock,assumption:'分组模型按 V2 候选估计，强势模型适用涨幅为 2% 至 8%',rows};
}
