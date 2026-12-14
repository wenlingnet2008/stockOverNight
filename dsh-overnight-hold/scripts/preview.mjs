/** 本机开发预览，样例数据与真实会话账户完全隔离。 */
import './build-preview.mjs';
import { createServer } from 'node:http';
import { readFileSync,mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';import{join}from'node:path';
import { TradingDatabase } from '../lib/database.js';
import { DEFAULT_PARAMS,screenCandidates,buildPlan } from '../lib/engine.js';
import {stock,indexes}from'../test/fixtures/strategy-data.mjs';
import {shanghaiDate}from'../lib/strategy.js';
import {recommendationSummary}from'../lib/recommendations.js';
const params={...structuredClone(DEFAULT_PARAMS),capital:100000,topN:3,maxPositionPct:35,cashBufferPct:20};
const db=new TradingDatabase(mkdtempSync(join(tmpdir(),'overnight-preview-db-'))),today=shanghaiDate();
const names=['样例科技','示例股份','演示电子','样例光电','示例材料','演示能源','样例软件','示例装备','演示智造','样例通信'];
function createPicks(day=today){
 const samples=names.map((name,i)=>{
  const price=20+i*2,pct=4+i*.15;
  const sample={...structuredClone(stock),code:String(300001+i),full_code:'sz'+String(300001+i),name,price,pct,
   prev_close:price/(1+pct/100),open:price*.975,high:price*1.005,low:price*.95,limit_up:price*1.2,quote_time:day.replaceAll('-','')+'144000'};
  sample.minutes.date=day.replaceAll('-','');
  sample.minutes.points=sample.minutes.points.map(p=>({...p,price:p.price*price/20,avg:p.avg*price/20}));
  if(i===4||i===8)sample.minutes.points=[];
  return sample;
 });
 const screen=screenCandidates(samples,params,{tradeDate:day,indexData:Object.fromEntries(Object.entries(indexes).map(([id,index])=>[id,{...index,minutes:{...index.minutes,date:day.replaceAll('-','')}}]))});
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
const holding=db.prepareOrder({recommendationId:oldRun.recommendationId,code:'300002',side:'buy',shares:100},params,{...quote('300002','buy'),tradeDate:'2026-12-07'},'2026-12-07T06:41:00.000Z');
db.confirmOrder(holding.order.id,holding.confirmationToken,params,'2026-12-07T06:41:01.000Z');
db.markToMarket([{...quote('300002','buy'),price:23}],params.capital);
{
  const pos=db.summary(params.capital).positions[0];
  if(pos){
    const seedVal=(iso,price,qTime)=>{
      const unrealizedPnl=Math.round((price*pos.shares-pos.averageCost*pos.shares)*100)/100;
      const equity=Math.round((db.summary(params.capital).cash+price*pos.shares)*100)/100;
      const p={...pos,price,quoteTime:qTime,marketValue:price*pos.shares,unrealizedPnl};
      db.db.prepare("INSERT INTO simulation_valuations(valued_at,payload) VALUES(?,?)").run(iso,JSON.stringify({valuedAt:iso,equity,realizedPnl:188.86,unrealizedPnl,totalPnl:188.86+unrealizedPnl,positions:[p]}));
    };
    seedVal('2026-12-08T01:45:00.000Z',22.4,'20261208094500');
    seedVal('2026-12-08T06:50:00.000Z',22.7,'20261208145000');
    seedVal('2026-12-10T02:00:00.000Z',22.1,'20261210100000');
    seedVal('2026-12-10T06:55:00.000Z',22.6,'20261210145500');
    seedVal(new Date(Date.now()-3600000).toISOString(),22.8,today.replaceAll('-','')+'134000');
  }
}
db.prepareOrder({code:'300002',side:'sell',shares:100},params,quote('300002','sell'));
let configRevision=0;
async function dispatch(method,r){
 if(method==='dashboard'){db.expireOrders();const runs=db.listRecommendations(),records=runs.map(recommendationSummary),id=r.recommendationId??records[0]?.id,screen=db.getRecommendation(id);return{status:'ready',records,latestId:records[0]?.id,selected:screen?{record:records.find(x=>x.id===id),screen,plan:db.getPlan(id)}:null,account:db.summary(params.capital),linkedOrders:id?db.ordersForRecommendation(id):[],warnings:[],database:'SQLite',simulation:true}}
 if(method==='prepareOrder')return db.prepareOrder(r,params,quote(r.code,r.side));
 if(method==='reviewOrder'){const o=db.getOrder(r.orderId);return db.reviewOrder(r.orderId,params,quote(o.code,o.side))}
 if(method==='confirmOrder'){if(r.userConfirmed!==true)throw Error('需要用户确认');return db.confirmOrder(r.orderId,r.confirmationToken,params)}
 if(method==='cancelOrder')return db.cancelOrder(r.orderId);
 if(method==='refreshPnl')return{account:db.markToMarket(db.positions().map(p=>({...quote(p.code,'sell'),price:p.price+0.2})),params.capital),warnings:[],failedCodes:[],positionQuotes:db.positions().map(p=>({code:p.code,quoteTime:quote(p.code,'sell').quoteTime,openPct:1.2,source:'本地演示样例'}))};
 if(method==='generateRecommendations')return{recommendationId:createPicks().recommendationId};
 if(method==='orderDetails')return db.orderDetails(r.orderId);
 if(method==='stockDetails'){
  const run=db.getRecommendation(r.recommendationId),pick=run?.top.find(p=>p.code===r.code);if(!pick)throw Error('股票不在推荐批次中');
  const historical=run.tradeDate!==today||run.recommendationId!==db.listRecommendations(1)[0].recommendationId;
  if(historical)return{pick,historical:true,kline:[],minutes:null,source:'本地演示样例',warnings:[]};
  const kline=Array.from({length:60},(_,i)=>{const close=pick.price*(.9+i*.0018+Math.sin(i/4)*.012);const up=(i%3!==1);const open=up?close*(.991-Math.abs(Math.cos(i))*.005):close*(1.007+Math.abs(Math.sin(i))*.004);const high=Math.max(open,close)*1.009,low=Math.min(open,close)*.991,volume=Math.round(18000+i*240+Math.abs(Math.sin(i*1.3))*14000+(i>52?12000:0));return{date:new Date(Date.now()-(60-i)*86400000).toISOString().slice(0,10),open,close,high,low,volume};});
  const mins=[];
  for(let m=0;m<=120;m+=5)mins.push(`${String(9+Math.floor((30+m)/60)).padStart(2,'0')}${String((30+m)%60).padStart(2,'0')}`);
  for(let m=5;m<=115;m+=5)mins.push(`${String(13+Math.floor(m/60)).padStart(2,'0')}${String(m%60).padStart(2,'0')}`);
  let cumVol=0;
  const minutes={date:today.replaceAll('-',''),points:mins.map((t,i)=>{const stepVol=Math.round(450+Math.abs(Math.sin(i/3))*600+(t>='1430'?550:0));cumVol+=stepVol;const ratio=i/Math.max(1,mins.length-1);const price=pick.price*(.965+ratio*.035+Math.sin(i/4)*.005);return{time:t,price,avg:pick.price*(.965+ratio*.021),cum_vol:cumVol};})};
  return{pick,historical:false,kline,minutes,source:'本地演示样例',adjustment:'合成演示数据',warnings:[]};
 }
 if(method==='configure'){
  if(r.revision!==configRevision)return{accepted:false};
  for(const op of r.ops){let node=params;for(const key of op.path.slice(0,-1))node=node[key];node[op.path.at(-1)]=op.value;}
  configRevision++;return{accepted:true};
 }
 if(method==='configuration')return{value:params,revision:configRevision};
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
server.listen(8767,'127.0.0.1',()=>console.log('Preview: http://127.0.0.1:8767/ (isolated demo database)'));
process.on('SIGINT',()=>{server.close();db.close();process.exit(0)});
