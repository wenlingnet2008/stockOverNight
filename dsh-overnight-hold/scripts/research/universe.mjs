import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {cache,pool,signals} from './base.mjs';
export const expanded = ['涨幅低','涨幅高','振幅'];
export function additional(){
  const map=new Map(signals.map(d=>[d,[]]));
  for(const r of JSON.parse(readFileSync(join(cache,'extra.json')))){
    if(r.hits.includes('送转补充'))map.get(r.d).push({code:r.code,name:r.name,corrected:true});
    else if(r.hits.some(k=>expanded.includes(k))&&!pool.get(r.d).has(r.code))map.get(r.d).push(r);
  }
  return map;
}
