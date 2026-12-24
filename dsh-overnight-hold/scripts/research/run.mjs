import {mkdirSync,writeFileSync,renameSync} from 'node:fs';
import {join} from 'node:path';
import {parseArgs} from 'node:util';
import {signals,output,cache} from './base.mjs';
import {replay} from './replay.mjs';
import {usage} from './market.mjs';
import {cases,setup} from './cases.mjs';
const {values}=parseArgs({options:{pilot:{type:'string'}}});
const pilot=!!values.pilot;
const dest=pilot?join(cache,'test'):output;
mkdirSync(dest,{recursive:true});
const all=[];
for(const d of signals.filter(d=>!pilot||d>=values.pilot)){
  const r=replay(d,{pilot});
  // Retain the same signal dates as the previous study. A day with an
  // incomplete historical reference must not turn into an extra flat day.
  const gap=r.books.eight.issues??r.books.wide8.issues;
  if(gap&&!r.books.base.issues){
    r.standalone=r.books.base;
    const reason='与上一轮对齐，旧版缺少结算依据。'+gap.join('，');
    r.books.base={issues:[reason]};
    r.issues.push({d,code:'',stage:'样本对齐',reason,scope:'历史对照',impact:'共同排除'});
  }
  all.push(r);
  if(all.length%10===0||pilot)console.log(d,r.checks,r.excluded,r.candidates.length,r.above,r.books.base?.net??'未结算');
}
if(!all.length||all.every(x=>x.books.base.issues))throw Error('尚无完整交易日，请检查缓存');
if(!pilot&&all.filter(x=>x.books.base.issues).length>10)throw Error('缺失日期过多，先补下载或使用 --pilot 试跑');
const data={source:usage(),setup,pilot,all,cases:cases.map(({config,...spec})=>spec)};
const temp=join(dest,'replay.json.tmp');
writeFileSync(temp,JSON.stringify(data));renameSync(temp,join(dest,'replay.json'));
console.log(dest,all.length,'交易日',cases.length,'方案',data.source);
