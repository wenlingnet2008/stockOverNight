/** 本机开发预览，样例数据与真实会话账户完全隔离。 */
import './build-preview.mjs';
import {batch,config as demoConfig,day,next,range,close,morning,mockReader} from '../test/v22-fixtures.mjs';
import {capture} from '../lib/archive.js';
import {collectStudy} from '../lib/study-collect.js';
import {studyReport} from '../lib/study-report.js';
import {review} from '../lib/review.js';
import { exposure } from '../lib/execution.js';
import {replayArchive,simulateRoundTrip} from '../lib/replay.js';
import {repairEarly} from '../lib/audit.js';
import { createServer } from 'node:http';
import { readFileSync,mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';import{join}from'node:path';
import { minimumPeriod } from '../lib/factor-ifind.js';
import { previousTradingDays } from '../lib/trading-calendar.js';
import { historyLoader, storeClosingData } from '../lib/close-history.js';
import { TradingDatabase } from '../lib/database.js';
import { DEFAULT_PARAMS,screenCandidates,buildPlan } from '../lib/engine.js';
import {stock,indexes}from'../test/fixtures/strategy-data.mjs';
import {shanghaiDate}from'../lib/strategy.js';
import {recommendationSummary}from'../lib/recommendations.js';
import {summarizeOutcomes,computeOutcomeMetrics}from'../lib/audit.js';
const params={...structuredClone(DEFAULT_PARAMS),capital:100000,topN:3,maxPositionPct:35,cashBufferPct:20};
const dir=mkdtempSync(join(tmpdir(),'overnight-preview-db-'));
params.risk.research=true;
const db=new TradingDatabase(dir,true),today=shanghaiDate();
const names=['样例科技','示例股份','演示电子','样例光电','示例材料','演示能源','样例软件','示例装备','演示智造','样例通信'];
// Production stores shared closing evidence separately from the research ledger.
const historyDb=new TradingDatabase(dir);
function previewCloses(day, count) {
 const provider=params.market.provider;
 const records=previousTradingDays(day,count).flatMap((date,j) => names.slice(0,8).map((_,i) => ({
   code: String(300001+i),date,close:i<2 && j%10===0 ? 12 : 11.99,limit_up:12
 })));
 return storeClosingData(historyDb,{provider,records},provider);
}
previewCloses(today,40);
function synthKline(basePrice,idx,day){
  // 为每只样例股生成低相关性的 25 日多头趋势 K 线；索引 3（样例光电）刻意复用 0 号波形以演示相关性去重与自动递补。
  const seed = idx === 3 ? 0 : idx;
  const freqA = 0.65 + (seed % 5) * 0.42;
  const phaseA = seed * 1.37;
  const freqB = 1.15 + Math.floor(seed / 2) * 0.55;
  const phaseB = seed * 2.11 + 0.4;
  const raw = [];
  let p = 100;
  for(let j=0;j<24;j++){
    const step = 0.0045 + Math.sin((j+1)*freqA + phaseA)*0.014 + Math.cos((j+1)*freqB + phaseB)*0.009;
    p = p * (1 + step);
    raw.push(p);
  }
  const scale = (basePrice * 0.96) / raw.at(-1);
  return raw.map((v,j)=>{
    const close = Number((v * scale).toFixed(2));
    const open = Number((close * (j % 3 === 0 ? 1.003 : 0.993)).toFixed(2));
    const high = Number((Math.max(open,close) * 1.008).toFixed(2));
    const low = Number((Math.min(open,close) * 0.992).toFixed(2));
    const d = new Date(Date.parse(day + 'T00:00:00Z') - (24 - j) * 86400000).toISOString().slice(0,10);
    return { date: d, open, close, high, low, volume: Math.round(12000 + j * 300 + (seed % 3) * 800) };
  });
}
function createPicks(day=today, indexPct=1.15){
 const samples=names.map((name,i)=>{
  const price=20+i*2;
  // 按排名微调核心参数：300001(#1)、300002(#2)、300004(#3 与#1强相关→去重)、300003(#4 自动递补进计划)
  const pctMap=[4.2,4.4,3.7,4.1,3.3,5.1,2.9,5.4,3.1,4.8];
  const turnMap=[6.4,6.1,5.6,6.3,4.8,7.9,3.9,8.6,4.2,7.2];
  const highFactor=[1.004,1.005,1.006,1.005,1.008,1.018,1.010,1.022,1.009,1.012];
  const pct=pctMap[i]??4.0;
  const sample={...structuredClone(stock),code:String(300001+i),full_code:'sz'+String(300001+i),name,price,pct,
   turnover:turnMap[i]??6.0,vol_ratio:i===6||i===8?1.65:2.25-i*0.04,
   prev_close:price/(1+pct/100),open:price*.975,high:price*(highFactor[i]??1.005),low:price*.95,limit_up:price*1.2,
   volume:38000,amount:price*38000*100,quote_time:day.replaceAll('-','')+'144000'};
  if (params.params.ifind_enabled && i !== 9) {
    const period=minimumPeriod(day);
    sample.ifind={period,disclosed:new Date(Date.parse(period)+20*86400000).toISOString().slice(0,10),
      profit:120000000,cashFlow:80000000,revenueYoY:8.4,profitYoY:i%3===1 ? -12.5 : 15.2};
  }
  sample.kline=synthKline(price,i,day);
  if(i===7)sample.kline[sample.kline.length-1].volume=260000; // 演示天量放量受限
  sample.minutes.date=day.replaceAll('-','');
  sample.minutes.points=sample.minutes.points.map((pt,k)=>{
    const base=pt.price*price/20, avg=pt.avg*price/20;
    const dip=(i===5||i===7)&&k>=sample.minutes.points.length-3 ? 0.983 : 1;
    return {...pt,price:base*dip,avg};
  });
  if(i===4||i===8)sample.minutes.points=[];
  return sample;
 });
 // 三种仅差换手率、仅超涨幅上限、两项均未达标的快照。
 for (const [code,name,pct,turnover] of [['300011','样例新材',5.96,2.96],['300012','模拟动力',6.12,4.85],['300013','演示精工',6.22,2.97]]) {
   const price=Number((20*(1+pct/100)).toFixed(2));
   samples.push({code,name,pct,turnover,price,prev_close:20,open:20.3,high:21.4,low:20.1,amount:220000000,
     volume:104000,vol_ratio:2.49,buy_ratio:1.54,float_mv:155e8,quote_time:day.replaceAll('-','')+'144000'});
 }
 const idxData=Object.fromEntries(Object.entries(indexes).map(([id,index])=>[id,{...index,pct:indexPct,minutes:{...index.minutes,date:day.replaceAll('-','')}}]));
 const screen=screenCandidates(samples,params,{tradeDate:day,indexData:idxData,loadHistory:historyLoader(dir, params.market.provider)});
 const run=db.saveRecommendation({...screen,source:'本地演示样例',generatedAt:new Date().toISOString(),paramsForPlan:params});
 db.savePlan(buildPlan({picks:run.top,params,capital:params.capital,tradeDate:day,marketRegime:run.market?.regime}),run.recommendationId);return run;
}
const histRuns = [
  createPicks('2026-12-08', 1.35),
  createPicks('2026-12-09', 0.15),
  createPicks('2026-12-10', -1.45),
];
// 为历史批次预埋 T+1 后验表现（保留 2026-12-10 末尾 3 条待回填，便于演示一键回填）。
const nextDayMap = { '2026-12-08': '2026-12-09', '2026-12-09': '2026-12-10', '2026-12-10': '2026-12-11' };
const regimeDrift = { strong: 1.55, neutral: 0.45, weak: -0.65 };
for (const run of histRuns) {
  const drift = regimeDrift[run.market?.regime?.level] ?? 0.3;
  const limit = run.tradeDate === '2026-12-10' ? Math.max(0, run.top.length - 3) : run.top.length;
  for (let i = 0; i < limit; i++) {
    const p = run.top[i];
    const scoreBoost = ((p.score ?? 80) - 78) * 0.12;
    const s8Boost = p.steps?.s8?.pass === true ? 0.85 : p.steps?.s8?.pass === false ? -1.15 : 0;
    const openPct = Number((drift + scoreBoost + s8Boost + ((i % 3) - 1) * 0.35).toFixed(2));
    const nextBar = {
      date: nextDayMap[run.tradeDate],
      open: p.price * (1 + openPct / 100),
      high: p.price * (1 + (openPct + 1.85) / 100),
      low: p.price * (1 + (openPct - 1.35) / 100),
      close: p.price * (1 + (openPct + 0.35) / 100),
    };
    const m = computeOutcomeMetrics(p.price, nextBar);
    db.saveOutcome({ runId: run.recommendationId, code: p.code, tradeDate: run.tradeDate, ...m, source: '本地演示样例' });
  }
}
createPicks(today, 1.15);
const quote=(code,side)=>{const idx=Number(code.slice(-2))-1;return {code,name:names[idx]??code,price:side==='sell'?22:20+2*Math.max(0,idx),tradeDate:today,quoteTime:today.replaceAll('-','')+'144000'};};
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
// 预览专用样本，始终独立于预览的账户和真实工作区。
const studyDemo=mkdtempSync(join(tmpdir(),'overnight-study-preview-'));
capture(studyDemo,batch(),demoConfig,true,{studyOnly:true});
await collectStudy(studyDemo,demoConfig,range,close,mockReader(day));
await collectStudy(studyDemo,demoConfig,range,morning,mockReader(next));
let configRevision=0;
const ifindSetup={installed:true,version:'1.6.0',configured:true,ready:true,source:'skill',canSave:false,issue:'',demo:true};
async function dispatch(method,r){
 if(method==='ifindSetup' && r.action==='check')return ifindSetup;
 if(method==='dashboard'){db.expireOrders();const runs=db.listRecommendations(),records=runs.map(run=>({...recommendationSummary(run),planCount:db.getPlan(run.recommendationId)?.allocation?.length??null})),id=r.recommendationId??records[0]?.id,screen=db.getRecommendation(id);const auditSummary={...summarizeOutcomes(db.listOutcomes(-1),{mode:'unique',...r.filters},db.auditBatches(runs)),pendingCount:db.pendingOutcomeTargets(today,1000).length};return{status:'ready',studyTimer:{preview:true},ifindSetup,records,latestId:records[0]?.id,selected:screen?{record:records.find(x=>x.id===id),screen,plan:db.getPlan(id)}:null,account:db.summary(params.capital),exposure:exposure(db,params,today,new Date().toISOString()),linkedOrders:id?db.ordersForRecommendation(id):[],auditSummary,warnings:[],database:'SQLite',simulation:true}}
 if(method==='closingData')return r.action==='import'?storeClosingData(historyDb,r.input,params.market.provider):previewCloses(today,1);
 if(method==='evaluateOutcomes'){
  if(r.action==='study'&&r.demo){
    const report=studyReport(studyDemo,demoConfig,{view:r.view,...range},morning);
    report.meta.demo=true;
    return report;
  }
  if(r.action==='study')return review(dir,params,r);
  if(r.action==='studyTimer'||r.action==='studyCollect')throw Error('隔离预览不启用定时行情请求');
  if(r.action==='scenario')return simulateRoundTrip(r.entryPrice,r.exitPrice,r.shares,params);
  if(r.action==='backtest')return replayArchive(db,dir,params,r);
  if(r.action==='repair')return repairEarly(db,dir);
  const targets=db.pendingOutcomeTargets(today,Number(r?.limit)||80);
  let evaluated=0;
  for(const t of targets){
    const nextIso=nextDayMap[t.tradeDate]??new Date(Date.parse(t.tradeDate+'T00:00:00Z')+86400000).toISOString().slice(0,10);
    const openPct=Number((((Number(t.code.slice(-2))%5)-1.4)*0.65+0.55).toFixed(2));
    const m=computeOutcomeMetrics(t.entryPrice,{date:nextIso,open:t.entryPrice*(1+openPct/100),high:t.entryPrice*(1+(openPct+1.6)/100),low:t.entryPrice*(1+(openPct-1.2)/100),close:t.entryPrice*(1+(openPct+0.25)/100)});
    if(m){db.saveOutcome({runId:t.runId,code:t.code,tradeDate:t.tradeDate,...m,source:'本地演示样例'});evaluated++;}
  }
  return {evaluated,skipped:0,failed:0,pendingCount:db.pendingOutcomeTargets(today,1000).length,warnings:[],summary:summarizeOutcomes(db.listOutcomes(500))};
 }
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
  let body='';try{for await(const chunk of req){body+=chunk;if(body.length>16777216)throw Error('请求过大')}const {method,request}=JSON.parse(body);const value=await dispatch(method,request);res.setHeader('Content-Type','application/json');res.end(JSON.stringify({ok:true,value}))}
  catch(error){res.setHeader('Content-Type','application/json');res.end(JSON.stringify({ok:false,error:{message:error.message}}))}return;
 }
 if(req.url==='/favicon.ico'){res.writeHead(204);res.end();return}
 res.setHeader('Content-Type','text/html; charset=utf-8');res.end(readFileSync(new URL('../preview/index.html',import.meta.url)));
});
server.listen(8767,'127.0.0.1',()=>console.log('Preview: http://127.0.0.1:8767/ (isolated demo database)'));
process.on('SIGINT',()=>{server.close();db.close();historyDb.close();process.exit(0)});
