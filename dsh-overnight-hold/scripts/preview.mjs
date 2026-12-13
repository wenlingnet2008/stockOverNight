/** 本机开发预览，样例数据与真实会话账户完全隔离。 */
import './build-preview.mjs';
import { createServer } from 'node:http';
import { readFileSync,mkdtempSync,writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';import{join}from'node:path';
import { TradingDatabase } from '../lib/database.js';
import { DEFAULT_PARAMS,screenCandidates,buildPlan } from '../lib/engine.js';
import {stock,indexes}from'../test/fixtures/strategy-data.mjs';
import {shanghaiDate}from'../lib/strategy.js';
import {recommendationSummary}from'../lib/recommendations.js';
import {executeBacktest,getBacktest,listBacktests}from'../lib/backtest-service.js';
import {backtestDataset}from'../test/fixtures/backtest-data.mjs';
const params={...DEFAULT_PARAMS,capital:100000,topN:3,maxPositionPct:35,cashBufferPct:20};
const previewDir=mkdtempSync(join(tmpdir(),'overnight-preview-db-')),stateDir=join(previewDir,'.overnight-hold');
const db=new TradingDatabase(stateDir),today=shanghaiDate();
writeFileSync(join(previewDir,'backtest-example.json'),JSON.stringify(backtestDataset()));
const names=['样例科技','示例股份','演示电子'];
function createPicks(day=today){
 const samples=names.map((name,i)=>({...structuredClone(stock),code:'30000'+(i+1),full_code:'sz30000'+(i+1),name,price:20+i*2,pct:4+i*.3,quote_time:day.replaceAll('-','')+'144000'}));
 const screen=screenCandidates(samples,params,{tradeDate:day,indexData:indexes});
 const run=db.saveRecommendation({...screen,source:'本地演示样例',generatedAt:new Date().toISOString(),paramsForPlan:params});
 db.savePlan(buildPlan({picks:run.top,params,capital:params.capital,tradeDate:day}),run.recommendationId);return run;
}
for(const day of ['2026-12-08','2026-12-09','2026-12-10'])createPicks(day);
createPicks();
const quote=(code,side)=>({code,name:names[Number(code.at(-1))-1]??code,price:side==='sell'?22:20+2*(Number(code.at(-1))-1),tradeDate:today,quoteTime:today.replaceAll('-','')+'144000'});
// 展示已有持仓与已实现盈亏，用的是隔离的演示库。
const oldRun=db.saveRecommendation({...db.listRecommendations().at(-1),recommendationId:undefined,tradeDate:'2026-12-07'});
const buy=db.prepareOrder({recommendationId:oldRun.recommendationId,code:'300001',side:'buy',shares:100},params,{...quote('300001','buy'),tradeDate:'2026-12-07'},'2026-12-07T06:40:00.000Z');
db.confirmOrder(buy.order.id,buy.confirmationToken,params,'2026-12-07T06:40:01.000Z');
const sell=db.prepareOrder({code:'300001',side:'sell',shares:100},params,{...quote('300001','sell'),tradeDate:'2026-12-08'},'2026-12-08T01:40:00.000Z');
db.confirmOrder(sell.order.id,sell.confirmationToken,params,'2026-12-08T01:40:01.000Z');
async function dispatch(method,r){
 if(method==='backtestRun')return executeBacktest({workspace:previewDir,stateDir,params,request:r});
 if(method==='backtestList')return listBacktests(stateDir,r.limit);
 if(method==='backtestGet')return getBacktest(stateDir,r);
 if(method==='dashboard'){db.expireOrders();const runs=db.listRecommendations(),records=runs.map(recommendationSummary),id=r.recommendationId??records[0]?.id,screen=db.getRecommendation(id);return{status:'ready',records,latestId:records[0]?.id,selected:screen?{record:records.find(x=>x.id===id),screen,plan:db.getPlan(id)}:null,account:db.summary(params.capital),warnings:[],database:'SQLite',simulation:true}}
 if(method==='prepareOrder')return db.prepareOrder(r,params,quote(r.code,r.side));
 if(method==='reviewOrder'){const o=db.getOrder(r.orderId);return db.reviewOrder(r.orderId,params,quote(o.code,o.side))}
 if(method==='confirmOrder'){if(r.userConfirmed!==true)throw Error('需要用户确认');return db.confirmOrder(r.orderId,r.confirmationToken,params)}
 if(method==='cancelOrder')return db.cancelOrder(r.orderId);
 if(method==='refreshPnl')return{account:db.markToMarket(db.positions().map(p=>({...quote(p.code,'sell'),price:p.price+0.2})),params.capital),warnings:[]};
 if(method==='generateRecommendations')return{recommendationId:createPicks().recommendationId};
 throw Error('未知演示接口');
}
const server=createServer(async(req,res)=>{
 res.setHeader('Cache-Control','no-store');
 if(req.url==='/preview-api'&&req.method==='POST'){
  if(req.headers.origin&&req.headers.origin!==`http://${req.headers.host}`){res.writeHead(403);res.end();return}
  let body='';try{for await(const chunk of req){body+=chunk;if(body.length>16384)throw Error('请求过大')}const {method,request}=JSON.parse(body);const value=await dispatch(method,request);res.setHeader('Content-Type','application/json');res.end(JSON.stringify({ok:true,value}))}
  catch(error){res.setHeader('Content-Type','application/json');res.end(JSON.stringify({ok:false,error:{message:error.message}}))}return;
 }
 if(req.url==='/favicon.ico'){res.writeHead(204);res.end();return}
 res.setHeader('Content-Type','text/html; charset=utf-8');res.end(readFileSync(new URL('../preview/index.html',import.meta.url)));
});
const previewPort=Number(process.env.OVERNIGHT_PREVIEW_PORT??8767);
server.listen(previewPort,'127.0.0.1',()=>console.log(`Preview: http://127.0.0.1:${previewPort}/ (isolated demo database; backtest-example.json)`));
process.on('SIGINT',()=>{server.close();db.close();process.exit(0)});
