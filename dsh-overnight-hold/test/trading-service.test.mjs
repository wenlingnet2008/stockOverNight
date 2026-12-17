import {freezeClock,setupRun} from "./fixtures/live.mjs";
freezeClock();
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { OvernightTradingService } from "../lib/trading-service.js";
import { DEFAULT_PARAMS } from "../lib/engine.js";
import { withDatabase } from "../lib/database.js";
import { shanghaiDate } from "../lib/strategy.js";
import { quoteRecord, marketFetch } from "./fixtures/strategy-data.mjs";
const dir=mkdtempSync(join(tmpdir(),"overnight-service-"));
const params={...DEFAULT_PARAMS,stateDir:dir,capital:100000,topN:3,maxPositionPct:35,cashBufferPct:20};
const ctx={invocation:{peer:{principal:{kind:"owner"}}},sessions:{get:(id)=>id==="session-test"?{header:{cwd:dir}}:undefined},workingDirectory:{get:()=>dir},get:()=>undefined};
const service=new OvernightTradingService(ctx,()=>params);
const today=shanghaiDate(),stamp=today.replaceAll("-","")+"144000";
const saved=withDatabase(dir,(db)=>setupRun(db,params));
service.quote=async(code)=>({code,name:"Sample",price:20,prev_close:19.2,volume:10000,tradeDate:today,quoteTime:stamp});
const before=await service.dashboard({sessionId:"session-test"});assert.equal(before.records.length,1);assert.equal(before.account.cash,100000);
assert.equal(before.records[0].planCount,1);
// 研究账本按批次覆盖，空仓计划不能误回退为主库计划。
withDatabase(dir,db=>{
  db.saveRecommendation(saved);
  db.savePlan(before.selected.plan,saved.recommendationId);
  db.savePlan({allocation:[]},saved.recommendationId);
},true);
const research=new OvernightTradingService(ctx,()=>({...params,risk:{...params.risk,research:true}}));
const separate=await research.dashboard({sessionId:"session-test"});
assert.equal(separate.records[0].planCount,0);
assert.deepEqual(separate.selected.plan.allocation,[]);
assert.equal((await service.dashboard({sessionId:"session-test"})).records[0].planCount,1);
const prepared=await service.prepareOrder({sessionId:"session-test",recommendationId:saved.recommendationId,code:"300001",side:"buy",shares:100});
assert.equal(prepared.order.status,"pending");
await assert.rejects(()=>service.confirmOrder({sessionId:"session-test",orderId:prepared.order.id,confirmationToken:prepared.confirmationToken}),/明确确认/);
const linked=await service.dashboard({sessionId:"session-test"});assert.equal(linked.linkedOrders[0].id,prepared.order.id);
const result=await service.confirmOrder({sessionId:"session-test",orderId:prepared.order.id,confirmationToken:prepared.confirmationToken,userConfirmed:true});
assert.equal(result.order.status,"filled");assert.equal(result.account.positions[0].shares,100);
assert.equal((await service.confirmOrder({sessionId:"session-test",orderId:prepared.order.id,confirmationToken:prepared.confirmationToken,userConfirmed:true})).duplicate,true);
const details=await service.orderDetails({sessionId:"session-test",orderId:prepared.order.id});assert.equal(details.fill.shares,100);assert.equal(details.events.at(-1).event,"user_confirmed");
ctx.invocation.peer.principal.kind="guest";
await assert.rejects(()=>service.dashboard({sessionId:"session-test"}),/仅允许本机用户/);
await assert.rejects(()=>service.orderDetails({sessionId:"session-test",orderId:prepared.order.id}),/仅允许本机用户/);
await assert.rejects(()=>service.stockDetails({sessionId:"session-test",recommendationId:saved.recommendationId,code:"300001"}),/仅允许本机用户/);
await assert.rejects(()=>service.evaluateOutcomes({sessionId:"session-test"}),/仅允许本机用户/);
await assert.rejects(()=>service.confirmOrder({sessionId:"session-test",orderId:prepared.order.id,confirmationToken:prepared.confirmationToken,userConfirmed:true}),/仅允许本机用户/);
ctx.invocation.peer.principal.kind="owner";
await assert.rejects(()=>service.dashboard({sessionId:"bad-session"}),/不存在/);
const archived=withDatabase(dir,(db)=>db.saveRecommendation({tradeDate:"2000-01-01",top:[{code:"300001",name:"Archive",score:75}]}));
const archiveDetail=await service.stockDetails({sessionId:"session-test",recommendationId:archived.recommendationId,code:"300001"});
assert.equal(archiveDetail.historical,true);assert.deepEqual(archiveDetail.kline,[]);assert.equal(archiveDetail.minutes,null);
await assert.rejects(()=>service.stockDetails({sessionId:"session-test",recommendationId:archived.recommendationId,code:"300099"}),/不在所选推荐/);
const metadata=Object.getPrototypeOf(service)['@deepseek-ai/dsh-typert-protocol/remote-methods'];
assert.deepEqual(metadata.methods.map((m)=>m.method),['dashboard','prepareOrder','reviewOrder','confirmOrder','cancelOrder','refreshPnl','generateRecommendations','stockDetails','orderDetails','evaluateOutcomes','closingData']);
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
  globalThis.fetch=marketFetch();
  const chart=await service.stockDetails({sessionId:'session-test',recommendationId:saved.recommendationId,code:'300001'});
  assert.equal(chart.historical,false);assert.ok(chart.kline.length>0);assert.equal(chart.adjustment,'前复权');
  if(today!=='2026-12-10'){assert.equal(chart.minutes,null);assert.ok(chart.warnings.some(w=>w.includes('日期')));}
  const oldPrice=(await service.dashboard({sessionId:'session-test'})).account.positions[0].price;
  globalThis.fetch=async()=>({ok:true,arrayBuffer:async()=>new TextEncoder().encode(quoteRecord('sz300001',{3:'99',30:'20000101143300'})).buffer});
  const partial=await service.refreshPnl({sessionId:'session-test'});assert.deepEqual(partial.failedCodes,['300001']);assert.equal(partial.account.positions[0].price,oldPrice);assert.ok(partial.warnings.length);
}finally{globalThis.fetch=originalFetch;if(originalKey===undefined)delete process.env.KLINEAPI_KEY;else process.env.KLINEAPI_KEY=originalKey;}
console.log("trading-service.test.mjs: 工作会话、身份校验、用户确认与防重复成交通过");
