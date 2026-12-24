import assert from 'node:assert/strict';
import { fetchStocks, fetchBoardSnapshot, fetchKline, fetchMinutes, fetchIndexData, screenLive } from '../lib/market.js';
import { normalizeQuote, parseMinutes, resolveQuoteDate } from '../lib/market-klineapi.js';
import { DEFAULT_PARAMS } from '../lib/engine.js';
import { stock, kline, points, indexes, tradeDate } from './fixtures/strategy-data.mjs';
const apiKey='fixture-secret', options={provider:'klineapi',apiKey,retries:0};
const quote={code:'300001',symbol:'sz300001',name:'Sample',price:20,pre_close:19.2,open:19.5,high:20.1,low:19.3,change_pct:4,turnover_rate:6,volume_ratio:2,volume:10000,amount:200000000,float_market_cap:100e8,outer_volume:1600,inner_volume:1000,limit_up:23.04,time:'14:33:00'};
export function fixtureFetch(calls=[]){return async(url)=>{
 const u=new URL(url);calls.push(u);
 assert.equal(u.origin,'https://klineapi.com');assert.equal(u.searchParams.get('key'),apiKey);
 let data;
 if(u.pathname==='/v1/batch')data=u.searchParams.get('codes').split(',').map(code=>code==='300001'?{code,data:quote}:{code,error:'未找到该代码的行情'});
 else if(u.pathname==='/v1/kline')data=kline.map(b=>({datetime:b.date,open:b.open,close:b.close,high:b.high,low:b.low,vol:b.volume})).reverse();
 else if(u.pathname==='/v1/index')data={list:[{symbol:'sz399006',code:'399006',price:100.5,change:0.5,change_pct:0.5},{symbol:'sh000001',code:'000001',price:3000,change:10,change_pct:0.33}]};
 else if(u.pathname==='/v1/intraday'){
  const code=u.searchParams.get('code');const index=code==='sz399006';let lastVol=0,lastAmount=0;
  data={date:'20261210',symbol:index?'sz399006':'sz300001',meta:{pre_close:index?100:19.2,last:index?100.5:20},points:(index?indexes.sz399006.minutes.points:points).map(p=>{
   const amount=p.avg*p.cum_vol*100;const row={time:p.time.slice(0,2)+':'+p.time.slice(2),price:p.price,volume:p.cum_vol-lastVol,amount:amount-lastAmount};lastVol=p.cum_vol;lastAmount=amount;return row;
  })};
 }else throw Error('unexpected endpoint '+u.pathname);
 return{ok:true,status:200,json:async()=>({code:0,data,timestamp:'2099-01-01 23:59:59'})};
}}
const calls=[],fetch=fixtureFetch(calls),opts={...options,fetch};
const normalized=normalizeQuote(quote);
assert.equal(normalized.float_mv,stock.float_mv);assert.equal(normalized.volume,stock.volume);assert.equal(normalized.amount,200000000);assert.equal(normalized.buy_ratio,1.6);
assert.equal(normalized.quote_time,'','响应时间不能用作行情日期');
const missing=normalizeQuote({...quote,volume_ratio:undefined,inner_volume:undefined});assert.equal(missing.vol_ratio,null);assert.equal(missing.buy_ratio,null);
assert.throws(()=>normalizeQuote({...quote,code:'000001',symbol:'sz000001'},'sh000001'),/市场与请求不一致/);
const stocks=await fetchStocks(['300001'],opts);assert.equal(stocks.stocks[0].quote_time,'20261210143300');
assert.equal(JSON.stringify(stocks).includes(apiKey),false);
const bars=await fetchKline('300001',opts);assert.equal(bars.length,30);assert.equal(bars[0].date,'20261101');assert.equal(bars.at(-1).volume,kline.at(-1).volume);
await assert.rejects(fetchMinutes('300002',opts),/分时证券代码/);
const minutes=await fetchMinutes('300001',opts);assert.equal(minutes.points[1].cum_vol,200);assert.equal(minutes.points[1].avg,19.4);assert.equal(minutes.avg_estimated,false);
const fallback=parseMinutes({data:{date:'20261210',points:[{time:'09:30',price:20,volume:100},{time:'09:31',price:21,volume:100}]}});assert.equal(fallback.points[1].avg,20.5);assert.equal(fallback.avg_estimated,true);
const index=await fetchIndexData({...opts,indexCodes:['sz399006']});assert.equal(index.indexes.sz399006.prev_close,100);
const wrongIndex=await fetchIndexData({...opts,indexCodes:['sh000001']});assert.equal(wrongIndex.indexes.sh000001.price,3000);assert.equal(wrongIndex.indexes.sh000001.minutes.points.length,0);assert.ok(wrongIndex.warnings.some(w=>w.includes('拒绝')));
const cfg={...DEFAULT_PARAMS,capital:100000,topN:3,maxPositionPct:35,cashBufferPct:20};
const result=await screenLive(cfg,{...opts,codes:['300001'],tradeDate});
{
 const NativeDate=Date;
 let clock=tradeDate+'T06:33:02.000Z';
 globalThis.Date=class extends NativeDate { constructor(...args){super(...(args.length?args:[clock]));} };
 try {
  const delayed=await screenLive(cfg,{...opts,codes:['300001'],tradeDate,fetch:url=>{
   if(new URL(url).pathname!=='/v1/batch')clock=tradeDate+'T06:33:33.955Z';
   return fetch(url);
  }});
  assert.equal(delayed.market.snapshot_received_at,tradeDate+'T06:33:02.000Z');
  assert.equal(delayed.generatedAt,tradeDate+'T06:33:33.955Z');
  assert.equal(delayed.top[0].quote_time,'20261210143300','日期仍由该证券分时确认');
  assert.equal(delayed.top[0].score,result.top[0].score);
 }finally{globalThis.Date=NativeDate;}
}
assert.equal(result.evidence.study.pool[0].score,100);
assert.equal(result.evidence.study.topN,10);
assert.equal(result.source,'KLineAPI');assert.equal(result.top[0].score,100);assert.equal(result.top[0].quote_time,'20261210143300');assert.equal(result.top[0].missingFactors.length,0);
assert.ok(result.warnings.some(w=>w.includes('复权')));assert.ok(calls.every(u=>!u.host.includes('gtimg')));
// 先从分时确认日期。历史快照即使没有显式 tradeDate 也不能请求今天的财报。
const NativeDate=Date;
let today='2026-12-11';
globalThis.Date=class extends NativeDate { constructor(...args){super(...(args.length?args:[today+'T06:33:00Z']));} };
const withFactor={...cfg,params:{...cfg.params,ifind_enabled:true}};
let requests=0;
const scan=()=>screenLive(withFactor,{...opts,codes:['300001'],ifind:{token:'fixture',fetch:async()=>{
  requests++;return new Response(null,{status:403});
}}});
assert.match((await scan()).top[0].factors.ifind_fundamentals.desc,/非当日/);
assert.equal(requests,0);
today=tradeDate;
assert.match((await scan()).top[0].factors.ifind_fundamentals.desc,/鉴权/);
assert.equal(requests,1);
globalThis.Date=NativeDate;
// 全板范围仍按原前缀枚举，不使用最多200名的涨幅榜。
const universeCalls=[];await fetchBoardSnapshot('cyb',{...options,resolveDates:false,fetch:fixtureFetch(universeCalls)});
const batches=universeCalls.filter(u=>u.pathname==='/v1/batch');assert.equal(batches.length,60);assert.ok(batches.every(u=>u.searchParams.get('codes').split(',').length<=50));
const symbols=batches.flatMap(u=>u.searchParams.get('codes').split(','));assert.ok(symbols.includes('300000')&&symbols.includes('301999')&&symbols.includes('302999'));
let attempts=0;
await fetchStocks(['300001'],{...opts,retries:1,retryDelayMs:0,fetch:async(url)=>++attempts===1?{ok:false,status:429,json:async()=>({code:429})}:fetch(url),resolveDates:false});assert.equal(attempts,2);
for(const status of [401,403]){
 let count=0;await assert.rejects(()=>fetchStocks(['300001'],{...opts,fetch:async()=>{count++;return{ok:false,status,json:async()=>({code:status,message:'unsafe '+apiKey})}}}),e=>!e.message.includes(apiKey)&&e.message.includes(String(status)));assert.equal(count,1);
}
const partial=await fetchStocks(['300001','300002'],{...opts,batchSize:1,fetch:async(url)=>new URL(url).searchParams.get('codes')==='300002'?{ok:false,status:503,json:async()=>({code:503})}:fetch(url)});assert.equal(partial.diagnostics.partial,true);assert.equal(partial.stocks.length,1);
const noDate=await fetchStocks(['300001'],{...opts,fetch:async(url)=>new URL(url).pathname==='/v1/intraday'?{ok:true,json:async()=>({code:0,data:{points:[]},timestamp:'2099-01-01'})}:fetch(url)});assert.equal(noDate.stocks[0].quote_time,'');assert.equal(noDate.diagnostics.partial,true);
const invalidDate={quote_clock:'143300'};resolveQuoteDate(invalidDate,[],{date:'20261399'});assert.equal(invalidDate.quote_time,undefined);
console.log('klineapi.test.mjs: 双行情契约、整板范围、日期/单位、100分评分、权限/重试及密钥脱敏通过');
