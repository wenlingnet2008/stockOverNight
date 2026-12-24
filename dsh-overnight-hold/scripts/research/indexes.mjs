import {cache,root,signals,times} from './base.mjs';
import {readFileSync,writeFileSync,existsSync} from 'node:fs';
import {join} from 'node:path';
import {gzipSync,gunzipSync} from 'node:zlib';
import {setTimeout as pause} from 'node:timers/promises';
import {INDEX_NAMES} from '../../lib/strategy.js';
const file=join(cache,'indexes.json');
const output=existsSync(file)?JSON.parse(readFileSync(file)): {};
const request=async(url,referer)=>{
  await pause(300);
  const r=await fetch(url,{headers:{'User-Agent':'Mozilla/5.0',Referer:referer},signal:AbortSignal.timeout(16000)});
  if(!r.ok)throw Error('HTTP '+r.status);
  return (await r.text()).trim();
};
const parse=s=>JSON.parse(s.slice(s.indexOf('(')+1,s.lastIndexOf(')')));
const date=t=>t.slice(0,4)+'-'+t.slice(4,6)+'-'+t.slice(6,8);
const codes=['sh000001','sz399001','sz399006','sh000300','sh000905','sh000852'];
for(const code of codes){
 const rec=output[code]??={intraday:{}};
 if(!rec.daily){
  try{
   const body=await request('https://proxy.finance.qq.com/ifzqgtimg/appstock/app/newfqkline/get?_var=kline_day&param='+code+',day,,2026-12-23,180,','https://gu.qq.com/');
   const node=JSON.parse(body.replace(/^kline_day\s*=\s*/,'').replace(/;$/,'')).data[code];
   rec.name=node.qt[code][1];
   if(!node.day?.length||node.day.at(-1)[0]!=='2026-12-23')throw Error('日期不足');
   rec.daily=Object.fromEntries(node.day.map(r=>[r[0],+r[2]]));
  }catch(e){console.log(code,e.message);continue}
 }
 console.log(code,rec.name,Object.keys(rec.daily).length,rec.daily['2026-12-23']);
 writeFileSync(file,JSON.stringify(output));
}
function integrate(code,rows,source,step){
 const rec=output[code],k=source+step,grid=times.filter((_,i)=>(i+1)%step===0);
 const sorted=Object.groupBy(rows,r=>date(r[0]));
 let n=0;
 for(const d of signals){
   const x=sorted[d]?.filter(r=>grid.includes(r[0].slice(8)));
   if(!x||x.length!==grid.length||x.some((r,i)=>r[0].slice(8)!==grid[i]||!(Number(r[4])>0)))continue;
   if(Math.abs(+x.at(-1)[4]-rec.daily[d])>.05)continue;
   const value=rec.intraday[d]??={};
   value[k]=x.map(r=>+r[4]);n++;
 }
 console.log(code,source,step,rows.length,rows[0]?.[0],rows.at(-1)?.[0],n);
 writeFileSync(file,JSON.stringify(output));
}
for(const code of codes.slice(0,3)){
 const symbol=code==='sh000001'?'1A0001':code.slice(2);
 for(const [adjustment,count,step] of [['60',30000,1]]){
   const path=join(cache,code+'-'+adjustment+'-'+count+'.gz');
   try{
    const text=existsSync(path)?gunzipSync(readFileSync(path)).toString():await request('https://d.10jqka.com.cn/v6/line/hs_'+symbol+'/'+adjustment+'/last'+count+'.js','https://stockpage.10jqka.com.cn/'+symbol+'/');
    const obj=parse(text);
    if(obj.name!==INDEX_NAMES[code])throw Error('名称不匹配 '+obj.name);
    writeFileSync(path,gzipSync(text));
    integrate(code,obj.data.split(';').filter(Boolean).map(x=>x.split(',')),'ths',step);
   }catch(e){console.log(code,adjustment,count,e.message)}
 }
 const path=join(root,'.overnight-hold/reports/eight-ths-full-20261218',code==='sz399006'?'history399006-2026.js':'index'+symbol+'.js');
 const obj=parse(readFileSync(path,'utf8'));
 if(obj.name===INDEX_NAMES[code]||(!obj.name&&readFileSync(path,'utf8').startsWith('quotebridge_v6_line_hs_'+symbol+'_60_')))integrate(code,obj.data.split(';').filter(Boolean).map(x=>x.split(',')),'archive',1);
}

for (const code of codes.slice(0,3)){
  const rows=[];
  for(let i=0;i<signals.length;i+=6){
    const end=signals[Math.min(signals.length,i+6)-1].replaceAll('-','')+'1501';
    const path=join(cache,code+'-m5-'+end+'.gz');
    let found=false;
    for(let n=0;n<3&&!found;n++)try{
      const url='https://proxy.finance.qq.com/ifzqgtimg/appstock/app/kline/mkline?param='+code+',m5,'+end+',288';
      const page=existsSync(path)?JSON.parse(gunzipSync(readFileSync(path))):JSON.parse(await request(url,'https://gu.qq.com/')).data[code].m5;
      if(page.length!==288||page.at(-1)[0].slice(0,8)!==end.slice(0,8))throw Error('指数缺失 '+end);
      writeFileSync(path,gzipSync(JSON.stringify(page)));
      for(const r of page)if(date(r[0])>=signals[i])rows.push([r[0],r[1],r[3],r[4],r[2]]);
      found=true;
    }catch(e){console.log(code,end,e.message);await pause(1500)}
  }
  integrate(code,rows,'qq',5);
}
