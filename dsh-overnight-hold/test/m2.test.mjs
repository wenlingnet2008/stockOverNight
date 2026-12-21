import assert from "node:assert/strict";
import {mkdtempSync,existsSync,readFileSync} from "node:fs";
import {join} from "node:path";
import {tmpdir} from "node:os";
import {batch,config,day,next,range,close,morning,mockReader} from "./v22-fixtures.mjs";
import {capture} from "../lib/archive.js";
import {collectStudy} from "../lib/study-collect.js";
import {attribute,entryQuote,prepareEntries,settleEntry,totals} from "../lib/study-attribution.js";
import {groupStatistics,blockInterval,summarize} from "../lib/study-statistics.js";
import {compareBooks,studyReport} from "../lib/study-report.js";
import {review} from "../lib/review.js";
import {withDatabase} from "../lib/database.js";

const temp=()=>mkdtempSync(join(tmpdir(),"overnight-m2-"));
const ab={...range,view:"limit_up_ab",action:"study"};
const report=(dir,options={},setup=config)=>studyReport(dir,setup,{...ab,...options},morning);
const code="300010",pick=batch().evidence.study.pool.at(-1);
const tail=()=>mockReader(day).minutes(code);
const am=()=>mockReader(next).minutes(code);
const planEntry={code,name:"样本",shares:1000,amountCents:2000000,entryCents:2000,buyTime:"1451",status:"quoted"};
const context=(minutes,price={},entryMinutes)=>({row:{date:day,nextDay:next},setup:config,decision:"14:50",
  read:d=>d===day?{px:{close:2000},minutes:entryMinutes}:{minutes,px:{open:1990,...price}}});
{
  const values=attribute({entryCents:1000,closeCents:1010,openCents:990,exitCents:1030,shares:1000},config);
  assert.deepEqual([values.tailCents,values.overnightCents,values.morningCents,values.grossCents,values.feesCents,
    values.slippageCents,values.netCents,values.returnPct,values.contributionBps],[10000,-20000,40000,30000,1535,1015,27450,2.745,27.45]);
  const flat=attribute({entryCents:1000,closeCents:1000,openCents:1000,exitCents:1000,shares:1000},config);
  assert.equal(flat.netCents,-2520);
  assert.throws(()=>attribute({entryCents:1000,closeCents:0,openCents:1000,exitCents:1000,shares:1000},config),/价格/);
}
{
  const raw=await tail(),entry=(t="14:50")=>entryQuote(pick,raw,day,t,config);
  assert.equal(entry().buyTime,"1451");
  assert.equal(entry("14:54").status,"noFill");
  raw.points[1].cum_vol=100;
  assert.equal(entry().buyTime,"1452");
  raw.points.slice(1,5).forEach(p=>p.price=23.04);
  assert.equal(entry().status,"noFill");
  raw.points.splice(2,1);
  assert.match(entry().reason,/1452/);
  const high=await tail();high.points[1].price=22.9;
  const reduced=prepareEntries({...context(null,{},high),picks:[{...pick,rank:1}]});
  assert.ok(reduced.outcomes[0].shares<reduced.outcomes[0].plannedShares);
  assert.equal(reduced.outcomes[0].shares%100,0);
  const wrong=await tail();wrong.date=next;
  assert.equal(entryQuote(pick,wrong,day,"14:50",config).status,"gap");
}
{
  const raw=await am(),run=(p={},strategy="rules")=>settleEntry(planEntry,context(raw,p),strategy);
  assert.equal(run().sellTime,"1000");
  assert.equal(run({open:2060}).sellTime,"0931");
  assert.equal(run({open:1960}).signalReason,"开盘止损");
  assert.equal(run({open:1960}).sellTime,"0931");
  assert.equal(run({open:1950},"0935").sellTime,"0935");
  raw.points[10].price=19.7;
  assert.equal(run().signalTime,"0940");
  assert.equal(run().sellTime,"0941");
  raw.points[11].cum_vol=raw.points[10].cum_vol;
  assert.equal(run().sellTime,"0942");
  raw.points[10].avg=null;
  assert.match(run().reason,/均价/);
  raw.points[10].avg=19.9;
  raw.points.splice(11,1);
  assert.equal(run().status,"gap");
  assert.equal(run({open:2060}).status,"closed","已卖出后的缺口不影响早先的退出");
  raw.conflicts=["0931"];
  assert.match(run().reason,/冲突/);
  delete raw.conflicts;
  raw.points.shift();
  assert.match(run().reason,/0930/);
  assert.equal(run({corporateAction:true}).netCents,null);
  assert.match(run({prev:1900}).reason,/前收/);
  assert.match(run({lower:1900}).reason,/特殊/);
}
{
  const raw=await am(),run=()=>settleEntry(planEntry,context(raw));
  raw.points.at(-1).price=16;
  const stuck=run();
  assert.equal(stuck.status,"unresolved");
  assert.equal(stuck.netCents,null);
  assert.equal(stuck.marketValueCents,1600000);
  assert.equal(stuck.floatingCents,-400000);
  assert.equal(stuck.stressLossCents,320000);
  raw.points.push({time:"1001",price:16.01,cum_vol:3300});
  assert.equal(run().sellTime,"1001");
  assert.equal(run().delayed,true);
  raw.points.at(-1).time="1002";
  assert.match(run().reason,/1001/);
  raw.points.pop();
  for(let i=601;i<=690;i++)raw.points.push({time:String(Math.floor(i/60)*100+i%60),price:16,cum_vol:4000+i});
  assert.equal(run().markTime,"1130");
  assert.equal(run().netCents,null);
  raw.points.at(-1).price=16.03;
  assert.equal(run().sellTime,"1130");
}
{
  const dir=join(temp(),"none");
  for(const view of ["segments","limit_up_ab","exits"]){
    const empty=await review(dir,config,{action:"study",view});
    assert.equal(empty.summary.complete,0);assert.equal(empty.groups.length,0);
  }
  assert.equal(existsSync(dir),false);
  assert.throws(()=>report(dir,{split:"2027-01-01"}),/起始日期/);
  assert.throws(()=>report(dir,{strategy:"trail"}),/固定/);
}
async function setupSample(c=config,opts={},gap){
  const dir=temp();
  capture(dir,batch({setup:c,...opts}),c,true,{studyOnly:true});
  await collectStudy(dir,c,range,close,mockReader(day));
  await collectStudy(dir,c,range,morning,mockReader(next,{gap}));
  return dir;
}
{
  const dir=await setupSample(config,{},code);
  const broken=report(dir);
  assert.equal(broken.summary.paired,0);
  assert.match(broken.issues[0].reason,/300010.*0942/);
  assert.equal(broken.groups[0].risk.b.positions,1);
  assert.equal(broken.groups[0].books.a.amounts,null);
  assert.equal(broken.groups[0].delta.meanBps,null);
  assert.equal(report(dir,{view:"segments"}).summary.complete,1);
  await collectStudy(dir,config,range,morning,mockReader(next));
  const dbFile=join(dir,"overnight.sqlite"),before=readFileSync(dbFile);
  const one=report(dir);
  assert.equal(one.summary.paired,1);assert.equal(one.summary.status,"样本不足");
  assert.equal(one.daily[0].delta.bps,3.128);
  assert.equal(one.daily[0].changes.codes,true);
  assert.equal(one.daily[0].stressedBps,4.528);
  assert.equal(one.trades[0].shares,700);
  assert.equal(one.trades[0].netCents,-3128);
  assert.equal(one.groups[0].delta.oneEmptyDays,1);
  const modified={...config,capital:12345,risk:{...config.risk,highFilter:false,slippageBps:30},params:{...config.params,min_score:100}};
  assert.deepEqual(report(dir,{},modified),one);
  assert.deepEqual(readFileSync(dbFile),before);
  assert.equal(existsSync(join(dir,"research.sqlite")),false);
  assert.equal(report(dir,{},{...config,market:{provider:"klineapi"}}).summary.complete,0);
  assert.equal(studyReport(dir,config,ab,close).summary.complete,0);
  assert.equal(report(dir,{from:"2026-12-09"}).groups[0].pairedPct,50);
  withDatabase(dir,db=>{
    assert.equal(db.db.prepare("SELECT count(*) n FROM simulation_accounts").get().n,0);
    assert.equal(db.db.prepare("SELECT count(*) n FROM recommendation_runs").get().n,0);
  });
}
{
  const dir=await setupSample(config,{},"300002");
  const result=report(dir);
  assert.equal(result.summary.ready,0);
  assert.equal(result.summary.paired,1,"未入计划的候选缺分时只降低 M1 覆盖");
  const empty=report(await setupSample(config,{empty:true}));
  assert.equal(empty.groups[0].delta.bothEmptyDays,1);
  assert.equal(empty.groups[0].delta.meanBps,0);
  assert.equal(empty.groups[0].books.a.tradeWinPct,null);
  const nonstandard={...config,params:{...config.params,limit_up_enabled:false}};
  const custom=temp();
  capture(custom,batch({setup:nonstandard,empty:true}),nonstandard,true);
  assert.equal(report(custom).summary.complete,0);
  assert.equal(report(custom,{view:"segments"}).summary.complete,1);
}
{
  const c={...config,risk:{...config.risk,highFilter:false}};
  const dir=await setupSample(c);
  const r=report(dir,{view:"exits"}),books=r.daily[0].books;
  assert.equal(r.summary.complete,1);
  assert.ok(books.rules.outcomes.length);
  for(const key of ["0935","1000"]){
    assert.deepEqual(books[key].allocation,books.rules.allocation);
    assert.equal(books[key].outcomes[0].shares,books.rules.outcomes[0].shares);
    assert.equal(books[key].outcomes[0].sellTime,key);
  }
}
function book(code,exitCents,shares=1000){
  const t={code,status:"closed",shares,plannedShares:shares,amountCents:shares*1000,
    ...attribute({entryCents:1000,closeCents:1000,openCents:1000,exitCents,shares},config)};
  return {complete:true,allocation:[{code,shares}],outcomes:[t],amounts:totals([t]),count:1,investedCents:t.amountCents};
}
{
  const a=book("300001",1030),b=book("300002",1020),capitalCents=10000000;
  const equal=compareBooks(a,a,capitalCents,[]);
  const contrast=compareBooks(a,b,capitalCents,[]);
  assert.equal(contrast.delta.bps,9.99);
  assert.equal(contrast.delta.netCents,9990);
  assert.ok(compareBooks(a,book("300001",1030,800),capitalCents,[]).changes.sharesOnly);
  const rec={capitalCents,complete:true,books:{a,b},genesKnown:true,...contrast};
  assert.equal(summarize([rec,{...rec,books:{a,b:a},...equal}],["a","b"]).delta.meanBps,4.995);
  const series=Array.from({length:120},(_,i)=>({...rec,ordinal:i,date:new Date(Date.UTC(2026,0,1+i)).toISOString().slice(0,10),
    mature:true,runId:String(i),regime:"strong",stressedBps:9.5}));
  const stats=groupStatistics(series,["a","b"],series,series[80].date);
  assert.equal(stats.stability.verdict,"支持保留加分");
  assert.equal(stats.samples.outOfSample.days,40);
  assert.deepEqual(blockInterval(series),blockInterval(series));
  const gap=series.filter(d=>d.ordinal!==3);
  assert.equal(blockInterval(gap).lowBps,null);
  assert.equal(groupStatistics(series,["a","b"],series,null).stability.verdict,"样本不足");
  const sparse=series.map((r,i)=>i===119?{...r,delta:{bps:200}}:{...r,delta:{bps:0}});
  assert.equal(blockInterval(sparse).lowBps,0);
}
console.log("m2.test.mjs: 三段对账、次分钟成交、延迟与缺口、双榜配对、固定本金、卖点及分块抽样通过");
