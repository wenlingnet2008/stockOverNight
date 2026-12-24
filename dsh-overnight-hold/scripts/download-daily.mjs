// Public Tencent data only. Keep a resumable, date-specific cache separate from trading.
import {existsSync, mkdirSync, readFileSync, renameSync, statfsSync, writeFileSync} from 'node:fs';
import {gzipSync} from 'node:zlib';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {setTimeout as sleep} from 'node:timers/promises';
import {ENDPOINTS} from '../lib/market-tencent.js';
import {BOARD_CONFIG} from '../lib/strategy.js';
import {isoDay} from '../lib/trading-calendar.js';

const end=isoDay(process.argv[2]);
if(!end || end>=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Shanghai'}).format(new Date()))
  throw Error('请指定已结束的日期 YYYY-MM-DD');
const dir=fileURLToPath(new URL('../../.overnight-hold/history/'+end+'/',import.meta.url));
const raw=join(dir,'raw');
mkdirSync(raw,{recursive:true});
const headers={'User-Agent':'Mozilla/5.0',Referer:'https://gu.qq.com/'};
function save(path,bytes){
  const {bavail,bsize}=statfsSync(dir);
  if(bavail*bsize < 1024**3)throw Error('磁盘剩余不足 1 GiB，暂停下载');
  writeFileSync(path+'.part',bytes);
  renameSync(path+'.part',path);
}
let next=0,delay=65;
async function request(url,decode){
  for(let attempt=0;;attempt++){
    while(Date.now()<next)await sleep(next-Date.now());
    next=Date.now()+delay;
    try{
      const res=await fetch(url,{headers,signal:AbortSignal.timeout(18000)});
      if(!res.ok){
        await res.body?.cancel();
        if([403,429].includes(res.status)){
          next=Date.now()+15000;
          delay=Math.min(1500,delay*2);
        }
        throw Error('HTTP '+res.status);
      }
      return decode(await res.arrayBuffer());
    }catch(e){
      if(attempt>=2)throw e;
      await sleep(700*3**attempt);
    }
  }
}
async function workers(list,fn){
  let i=0;
  await Promise.all(Array.from({length:5},async()=>{
    while(i<list.length)await fn(list[i++]);
  }));
}
const catalog=join(dir,'universe.json');
if(!existsSync(catalog)){
  const prefixes=[...BOARD_CONFIG.all.prefixes,...BOARD_CONFIG.scb.prefixes,'bj920'];
  const batches=[];
  for(const p of prefixes){
    for(let j=0;j<1000;j+=125)batches.push(Array.from({length:125},(_,k)=>p+String(j+k).padStart(3,'0')));
  }
  const seen=new Map();
  await workers(batches,async batch=>{
    const rows=await request(ENDPOINTS.quotes+batch.join(','),bytes=>{
      const text=new TextDecoder('gbk').decode(bytes);
      if(!text.includes('v_')||!text.trim().endsWith(';'))throw Error('行情响应不完整 '+batch[0]);
      const out=[];
      for(const [,code,body] of text.matchAll(/v_([a-z]{2}\d{6})="([^"]*)";/g)){
        if(!batch.includes(code)||!body)continue;
        const f=body.split('~');
        if(!f[1]||f[2]!==code.slice(2)||!f[30])throw Error('行情字段异常 '+code);
        out.push({code,name:f[1],timestamp:f[30],type:f[61],price:f[3]});
      }
      return out;
    });
    for(const row of rows)seen.set(row.code,row);
  });
  if(seen.size<5000)throw Error('股票名单覆盖异常 '+seen.size);
  save(catalog,JSON.stringify([...seen.values()].sort((a,b)=>a.code.localeCompare(b.code)),null,1));
}
// CNInfo also lists legacy codes. Avoid double-counting the 920 renumbering
// when both symbols belong to the same Beijing issuer.
const stocks=JSON.parse(readFileSync(catalog));
const cninfo=join(dir,'cninfo.json');
if(!existsSync(cninfo)){
  const data=await request('https://www.cninfo.com.cn/new/data/szse_stock.json',bytes=>{
    const json=JSON.parse(new TextDecoder().decode(bytes));
    if(!json.stockList?.length)throw Error('巨潮证券表为空');
    return json;
  });
  save(cninfo,JSON.stringify(data));
}
const ref=JSON.parse(readFileSync(cninfo)).stockList.filter(s=>['A股','CDR'].includes(s.category));
const bjIds=new Set(ref.filter(s=>s.code.startsWith('920')).map(s=>s.orgId));
const known=new Set(stocks.map(s=>s.code.slice(2)));
for(const s of ref){
  if(known.has(s.code)||(/^[48]/.test(s.code)&&bjIds.has(s.orgId)))continue;
  const prefix=/^6/.test(s.code)?'sh':/^[03]/.test(s.code)?'sz':'bj';
  stocks.push({code:prefix+s.code,name:s.zwjc,type:'cninfo'});
  known.add(s.code);
}
save(join(dir,'catalog.json'),JSON.stringify(stocks,null,1));
console.log('证券',stocks.length,Object.fromEntries(Object.entries(Object.groupBy(stocks,s=>s.type)).map(([k,v])=>[k,v.length])));
const pending=['sh000001','sz399001',...stocks.map(s=>s.code)].filter(c=>!existsSync(join(raw,c+'.gz')));
const failed=[];
let completed=0,consecutive=0;
const start=Date.now();
console.log('待下载',pending.length);
await workers(pending,async code=>{
  if(!/^(sh|sz|bj)\d{6}$/.test(code))throw Error('无效代码');
  let rows;
  try{
    rows=await request(ENDPOINTS.kline+'?_var=kline_day&param='+code+',day,,'+end+',2000,',bytes=>{
      const json=JSON.parse(new TextDecoder().decode(bytes).trim().replace(/^kline_day\s*=\s*/,'').replace(/;$/,''));
      const data=json.data?.[code]?.day;
      if(+json.code===0&&Array.isArray(data)&&!data.length)return null;
      if(+json.code!==0||!Array.isArray(data)||!data.length||data.length>2000||data.at(-1)[0]>end)
        throw Error('不复权日线异常 '+(json.msg||data?.length||'empty'));
      return data;
    });
    if(rows===null)failed.push({code,error:'empty'});
    consecutive=0;
  }catch(e){
    failed.push({code,error:e.message});
    console.log('失败',code,e.message);
    if(++consecutive>=10)throw Error('连续失败，已暂停');
  }
  if(rows)save(join(raw,code+'.gz'),gzipSync(JSON.stringify(rows),{level:2}));
  if(++completed%250===0||completed===pending.length)console.log(completed,pending.length,failed.length,Math.round((Date.now()-start)/1000)+'s');
});
save(join(dir,'failures.json'),JSON.stringify(failed,null,1));
if(failed.some(f=>f.error!=='empty'))process.exitCode=1;
