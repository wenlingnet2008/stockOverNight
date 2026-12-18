/** A plugin restart must mount fresh RPC code even when Node retains old dependencies. */
import assert from 'node:assert/strict';
import {mkdtempSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {apply} from '../index.js';
import {OvernightTradingService as CachedService} from '../lib/trading-service.js';
import {TradingDatabase,withDatabase} from '../lib/database.js';
import {DEFAULT_PARAMS} from '../lib/engine.js';
const methods=['dashboard','prepareOrder','reviewOrder','confirmOrder','cancelOrder','refreshPnl','generateRecommendations','stockDetails','orderDetails','evaluateOutcomes','closingData','ifindSetup'];
const key='@deepseek-ai/dsh-typert-protocol/remote-methods';
assert.deepEqual(CachedService.prototype[key].methods.map(m=>m.method),methods,'完整元数据在 Service 构造之前就绪');
// Prime an old, cached module exactly as a long-running Host can retain it.
CachedService.prototype.stockDetails=()=>{throw Error('stale service implementation');};
Object.defineProperty(CachedService.prototype,key,{configurable:true,value:{version:1,methods:CachedService.prototype[key].methods.slice(0,7)}});
delete TradingDatabase.prototype.ordersForRecommendation;
delete TradingDatabase.prototype.orderDetails;
const dir=mkdtempSync(join(tmpdir(),'overnight-reload-'));
const params={...structuredClone(DEFAULT_PARAMS),stateDir:dir,capital:100000,topN:3,maxPositionPct:35,cashBufferPct:20};
let mount,service;
const child={invocation:{peer:{principal:{kind:'owner'}}},sessions:{get:id=>id==='test-session'?{header:{cwd:dir}}:undefined},workingDirectory:{get:()=>dir},get:()=>undefined,
 onRemoteServiceMount(instance,name){assert.equal(name,'overnightTrading');assert.deepEqual(Object.getPrototypeOf(instance)[key].methods.map(m=>m.method),methods);service=instance;}};
const ctx={systemPrompt:{section(){}},tools:{register(){}},inject(names,callback){if(names.includes('typert'))mount=callback;},get:()=>undefined};
params.risk.research=true;
apply(ctx,params);await mount(child);
assert.ok(service);assert.notEqual(service.constructor,CachedService,'重启不能复用旧的无查询 URL 模块');
const run=withDatabase(dir,db=>db.saveRecommendation({tradeDate:'2000-01-01',top:[{code:'300001',name:'历史样例',price:20,score:75}]}));
const detail=await service.stockDetails({sessionId:'test-session',recommendationId:run.recommendationId,code:'300001'});
assert.equal(detail.historical,true);assert.equal(detail.pick.code,'300001');
const quote={code:'300001',name:'历史样例',price:20,tradeDate:'2000-01-01',quoteTime:'20000101144000'};
const order=withDatabase(dir,db=>{db.saveRecommendation(run);return db.prepareOrder({code:'300001',side:'buy',shares:100,recommendationId:run.recommendationId},params,quote,'2000-01-01T06:40:00.000Z').order;},true);
const home=await service.dashboard({sessionId:'test-session'});assert.equal(home.linkedOrders[0].id,order.id);
assert.equal(home.records[0].planCount,null,'未归档计划不计为入选 0 只');
const receipt=await service.orderDetails({sessionId:'test-session',orderId:order.id});assert.equal(receipt.order.id,order.id);assert.equal(receipt.events[0].event,'prepared');
await assert.rejects(()=>service.orderDetails({sessionId:'missing-session',orderId:order.id}),/不存在/);
console.log('service-reload.test.mjs: 首次挂载完整端点、绕过旧模块缓存、兼容旧账本缓存及会话认证通过');
