import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {homedir} from 'node:os';
import {isoDay} from './calendar.js';
import {ensure,grid} from './score.js';

export function apiKey(){
  if(process.env.KLINEAPI_KEY?.trim())return process.env.KLINEAPI_KEY.trim();
  const paths=process.env.KLINEAPI_KEY_FILE?[process.env.KLINEAPI_KEY_FILE]:
    ['.config/klineapi','.codex/skills/klineapi','.agents/skills/klineapi'].map(d=>join(homedir(),d,'.env'));
  for(const file of paths){
    try{
      const key=readFileSync(file,'utf8').match(/^\s*(?:export\s+)?KLINEAPI_KEY\s*=\s*(.*?)\s*$/m)?.[1]?.replace(/^(["'])(.*)\1$/,'$2').trim();
      if(key)return key;
    }catch{}
  }
  return '';
}
export function parseMinutes(data,date){
  const byTime=new Map();
  for(const row of data){
    const time=row.datetime?.slice(11,16).replace(':','');
    if(row.datetime?.slice(0,10)!==date||!grid.includes(time))continue;
    ensure(!byTime.has(time),time+' 重复分钟，无法评估');
    byTime.set(time,[row.open,row.high,row.low,row.close,row.vol,row.amount]);
  }
  ensure(byTime.size===229,'KLineAPI '+date+' 仅有 '+byTime.size+'/229 个有效时点，请检查行情日期和数据权限');
  return grid.map(t=>byTime.get(t));
}
export function parseDaily(data,date){
  const seen=new Map();
  for(const b of data){
    const d=isoDay((b.datetime??b.date??'').slice(0,10));
    if(!d||d>=date||!(b.vol>0&&b.open>0&&b.close>0))continue;
    ensure(!seen.has(d),'日线返回重复日期');
    seen.set(d,{date:d,o:Math.round(b.open*100),c:Math.round(b.close*100),ex:!!b.corporateAction});
  }
  return [...seen.values()];
}
let nextTime=0;
export async function request(code,date,period,fetchFn=globalThis.fetch){
  const key=apiKey();
  ensure(key,'请在 Harness 环境配置 KLINEAPI_KEY 或 KLINEAPI_KEY_FILE，重启后再取数');
  const stamp=Math.max(Date.now(),nextTime);
  nextTime=stamp+720;
  if(stamp>Date.now())await new Promise(resolve=>setTimeout(resolve,stamp-Date.now()));
  const url=new URL('https://klineapi.com/v1/kline');
  url.search=new URLSearchParams({code:code.slice(2),period,end:date,count:'320',...(period==='min1'?{start:date}:{})});
  let response,payload;
  try{
    response=await fetchFn(url,{headers:{'X-API-Key':key},signal:AbortSignal.timeout(12000),redirect:'error'});
    if(response.ok)payload=await response.json();
  }catch{throw Error('KLineAPI 连接失败，请检查网络后重试');}
  const status=response.ok?Number(payload?.code):response.status;
  ensure(status===0 && Array.isArray(payload?.data),'KLineAPI '+({401:'密钥无效',403:'权限不足',429:'额度或频率受限'}[status]??'行情请求失败'));
  for(const r of payload.data){
    const symbol=r.code??r.symbol;
    ensure(symbol==null||[code,code.slice(2)].includes(String(symbol)),'接口证券代码不匹配');
  }
  return period==='min1'?parseMinutes(payload.data,date):parseDaily(payload.data,date);
}
