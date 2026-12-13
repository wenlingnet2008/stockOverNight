import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { OvernightTradingService } from "../lib/trading-service.js";
import { DEFAULT_PARAMS } from "../lib/engine.js";
import { withDatabase } from "../lib/database.js";
import { shanghaiDate } from "../lib/strategy.js";
import { quoteRecord } from "./fixtures/strategy-data.mjs";
const dir=mkdtempSync(join(tmpdir(),"overnight-service-"));
const params={...DEFAULT_PARAMS,stateDir:dir,capital:100000,topN:3,maxPositionPct:35,cashBufferPct:20};
const ctx={invocation:{peer:{principal:{kind:"owner"}}},sessions:{get:(id)=>id==="session-test"?{header:{cwd:dir}}:undefined},workingDirectory:{get:()=>dir},get:()=>undefined};
const service=new OvernightTradingService(ctx,()=>params);
const today=shanghaiDate(),stamp=today.replaceAll("-","")+"144000";
const saved=withDatabase(dir,(db)=>db.saveRecommendation({tradeDate:today,generatedAt:new Date().toISOString(),top:[{code:"300001",name:"Sample",price:20,score:90}]}));
service.quote=async(code)=>({code,name:"Sample",price:20,tradeDate:today,quoteTime:stamp});
const before=await service.dashboard({sessionId:"session-test"});assert.equal(before.records.length,1);assert.equal(before.account.cash,100000);
const prepared=await service.prepareOrder({sessionId:"session-test",recommendationId:saved.recommendationId,code:"300001",side:"buy",shares:100});
assert.equal(prepared.order.status,"pending");
await assert.rejects(()=>service.confirmOrder({sessionId:"session-test",orderId:prepared.order.id,confirmationToken:prepared.confirmationToken}),/明确确认/);
const result=await service.confirmOrder({sessionId:"session-test",orderId:prepared.order.id,confirmationToken:prepared.confirmationToken,userConfirmed:true});
assert.equal(result.order.status,"filled");assert.equal(result.account.positions[0].shares,100);
assert.equal((await service.confirmOrder({sessionId:"session-test",orderId:prepared.order.id,confirmationToken:prepared.confirmationToken,userConfirmed:true})).duplicate,true);
ctx.invocation.peer.principal.kind="guest";
await assert.rejects(()=>service.dashboard({sessionId:"session-test"}),/仅允许本机用户/);
await assert.rejects(()=>service.confirmOrder({sessionId:"session-test",orderId:prepared.order.id,confirmationToken:prepared.confirmationToken,userConfirmed:true}),/仅允许本机用户/);
ctx.invocation.peer.principal.kind="owner";
await assert.rejects(()=>service.dashboard({sessionId:"bad-session"}),/不存在/);
const metadata=Object.getPrototypeOf(service)['@deepseek-ai/dsh-typert-protocol/remote-methods'];
assert.deepEqual(metadata.methods.map((m)=>m.method),['dashboard','prepareOrder','reviewOrder','confirmOrder','cancelOrder','refreshPnl','generateRecommendations','backtestRun','backtestList','backtestGet']);
// 模拟下单复核与估值都跟随当前行情源；不会仅切换选股接口。
service.quote=Object.getPrototypeOf(service).quote;
const originalFetch=globalThis.fetch, originalKey=process.env.KLINEAPI_KEY, hosts=[];
process.env.KLINEAPI_KEY='service-fixture-key';
globalThis.fetch=async(url)=>{
  const u=new URL(url);hosts.push(u.host);
  if(u.host==='klineapi.com')return{ok:true,status:200,json:async()=>({code:0,data:[{code:'300001',data:{code:'300001',symbol:'sz300001',name:'Sample',price:21,pre_close:20,turnover_rate:6,volume_ratio:2,quote_time:stamp,volume:1000}}]})};
  return{ok:true,arrayBuffer:async()=>new TextEncoder().encode(quoteRecord('sz300001',{30:stamp})).buffer};
};
try{
  params.market={provider:'klineapi'};
  assert.equal((await service.quote('300001',params)).price,21);
  const marked=await service.refreshPnl({sessionId:'session-test'});assert.equal(marked.account.positions[0].price,21);
  params.market={provider:'tencent'};
  assert.equal((await service.quote('300001',params)).price,20);
  assert.ok(hosts.includes('klineapi.com')&&hosts.includes('qt.gtimg.cn'));
}finally{globalThis.fetch=originalFetch;if(originalKey===undefined)delete process.env.KLINEAPI_KEY;else process.env.KLINEAPI_KEY=originalKey;}
console.log("trading-service.test.mjs: 工作会话、身份校验、用户确认与防重复成交通过");
