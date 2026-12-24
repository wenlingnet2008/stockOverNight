import assert from "node:assert/strict";
import {mkdtempSync,existsSync,writeFileSync,mkdirSync,readFileSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {DatabaseSync} from "node:sqlite";
import {batch,config,day,next,range,close,morning,mockReader} from "./v22-fixtures.mjs";
import {capture,evidenceFor} from "../lib/archive.js";
import {withDatabase} from "../lib/database.js";
import {buildPlan} from "../lib/engine.js";
import {nextSession} from "../lib/audit.js";
import {review} from "../lib/review.js";
import {coverage,storePrice} from "../lib/study-store.js";
import {collectStudy,marketReader} from "../lib/study-collect.js";
import {dualRanks,inspectBatch,lastBefore,replayEightPointTail} from "../lib/study-selection.js";
import {StudyScheduler} from "../lib/study-scheduler.js";
const temp=()=>mkdtempSync(join(tmpdir(),"overnight-v22-"));
const get=(dir,now=morning,c=config)=>coverage(dir,c,range,now).days[0];
const count=(db,table)=>db.db.prepare("SELECT count(*) n FROM "+table).get().n;
const due=day+"T06:50:00.000Z",late=day+"T06:50:00.001Z";
const bOnly="300010";
{
  // Historical 93-point evidence must still reproduce its original ranking.
  const dir=temp(),r=batch(),pool=r.evidence.study.pool;
  const old=replayEightPointTail(pool);
  assert.ok(pool.every(p=>p.steps.s8.max===15&&p.score_max===100));
  assert.ok(old.every(p=>p.steps.s8.max===8&&p.score_max===93));
  assert.equal(old[0].score,pool[0].score-7);
  r.evidence.study.pool=old;
  r.top=old.slice(0,r.top.length).map((p,i)=>({...p,rank:i+1}));
  const saved=capture(dir,r,config,true);
  const check=inspectBatch(dir,saved,"14:50",{withPicks:true});
  assert.deepEqual(check.picks.a.map(p=>[p.code,p.score]),r.top.map(p=>[p.code,p.score]));
}
{
  const dir=join(temp(),"none");
  assert.equal(get(dir).state,"missing");
  assert.equal(get(dir,day+"T06:49:59.999Z").state,"waiting");
  const future={from:"2027-01-04",to:"2027-01-04"};
  assert.equal(coverage(dir,config,future,"2027-01-05").days[0].state,"calendar");
  assert.equal(nextSession("2026-12-31",{}),null);
  assert.equal(nextSession("2026-09-30",{}),"2026-10-08");
  assert.equal(nextSession(next,{}),"2026-12-14");
  assert.throws(()=>coverage(dir,config,{to:"bad"}),/有效/);
  assert.throws(()=>coverage(dir,config,{decision:"14:59"}),/决策/);
  await review(dir,config,{action:"study"});
  await review(dir,config,{action:"studyCollect",refresh:false});
  assert.equal(existsSync(dir),false);
  await assert.rejects(review(dir,config,{action:"study",view:"unsupported"}),/coverage/);
  mkdirSync(dir);
  const file=join(dir,"overnight.sqlite");
  const old=new DatabaseSync(file);
  old.exec("PRAGMA user_version=2; CREATE TABLE legacy(id INTEGER); INSERT INTO legacy VALUES(7)");old.close();
  const before=readFileSync(file);
  get(dir);
  assert.deepEqual(readFileSync(file),before);
  for(let i=0;i<2;i++)withDatabase(dir,db=>{
    assert.equal(db.db.prepare("PRAGMA user_version").get().user_version,3);
    assert.equal(db.db.prepare("SELECT id FROM legacy").get().id,7);
    assert.equal(count(db,"simulation_accounts"),0);
  });
  assert.equal(existsSync(join(dir,"research.sqlite")),false);
}
{
  const dir=temp(),r=batch(),saved=capture(dir,r,config,true),e=evidenceFor(dir,saved);
  assert.equal(e.study.sessions.length,20);
  assert.equal(e.study.pool.length,11);
  assert.equal(e.study.pool[10].code,bOnly);
  const {a,b,targets}=dualRanks(e.study.pool,10);
  assert.deepEqual(a.map(t=>t.code),saved.top.map(t=>t.code));
  assert.equal(targets.length,11);
  assert.equal(b.at(-1).code,bOnly);
  assert.equal(b[0].score,a[1].score);
  const plan=picks=>buildPlan({picks,params:config,capital:config.capital,tradeDate:day,strict:true,marketRegime:r.market.regime});
  assert.deepEqual(plan(b).allocation.map(p=>p.code),[bOnly]);
  assert.equal(plan(a).allocation.length,0);
  assert.equal(plan([{...b.at(-1),score:60,rank_score:100}]).allocation.length,0);
  const hit={...a[0],rank_score:101,factor_bonus:10};
  assert.equal(dualRanks([hit],1).b[0].factor_bonus,5);
  assert.equal(hit.rank_score,101);
  assert.equal(get(dir,due).state,"waiting");
  assert.equal(get(dir,close).bOnly,1);
  assert.equal(get(dir,close,{...config,market:{provider:"klineapi"}}).state,"missing");
  const tail=mockReader(day,{fail:bOnly});
  const first=await collectStudy(dir,config,range,close,tail);
  assert.equal(first.archived,11);
  assert.equal(tail.calls[11],"q");
  assert.equal(first.days[0].tailCount,11);
  assert.ok(first.warnings.some(w=>w.includes(bOnly)));
  const retry=mockReader(day);
  await collectStudy(dir,config,range,close,retry);
  assert.deepEqual(retry.calls,["q","b"+bOnly]);
  const missing=mockReader(next,{gap:bOnly});
  const partial=await collectStudy(dir,config,range,morning,missing);
  assert.equal(partial.summary.ready,0);
  assert.equal(partial.summary.pending,1);
  assert.match(partial.days[0].targets.find(t=>!t.rankA).issues.join(),/0942/);
  const past=get(dir,"2026-12-14T02:10:00Z").targets.find(t=>!t.rankA);
  assert.ok(past.pastGap&&!past.needMinutes);
  const fix=mockReader(next);
  const completed=await collectStudy(dir,config,range,morning,fix);
  assert.deepEqual(fix.calls,["m"+bOnly]);
  assert.equal(completed.summary.ready,1);
  assert.equal(completed.summary.pending,0);
  assert.equal((await collectStudy(dir,config,range,morning,fix)).requested,0);
  assert.deepEqual(fix.calls,["m"+bOnly]);
  withDatabase(dir,db=>{
    assert.equal(count(db,"recommendation_stocks"),10);
    assert.equal(count(db,"study_targets"),11);
    assert.equal(count(db,"minute_archive"),22);
    assert.equal(count(db,"study_prices"),22);
    for(const table of ["simulation_accounts","simulation_orders","simulation_lots","recommendation_plans","recommendation_outcomes"])
      assert.equal(count(db,table),0);
    const points=[{time:"0942",price:19,avg:19.99,cum_vol:1300}];
    for(let i=0;i<2;i++)db.storeMinutes("tencent",bOnly,next,{date:next,points},morning);
    const minutes=db.minutes("tencent",bOnly,next);
    assert.equal(minutes.points.length,31);
    assert.equal(minutes.points.find(p=>p.time==="0942").price,20);
    assert.equal(count(db,"minute_revisions"),1);
    storePrice(db,"tencent",bOnly,next,{open:1000},morning);
    assert.equal(count(db,"study_prices"),23);
  });
  const after=get(dir);
  assert.equal(after.state,"gap");
  assert.match(after.targets.at(-1).issues.join(),/行情冲突.*价格冲突/);
  assert.deepEqual(inspectBatch(dir,saved,"14:50").targets,targets);
}
{
  const dir=temp();
  capture(dir,batch(),config,true);
  const empty=capture(dir,batch({empty:true,generatedAt:due}),config,true);
  capture(dir,batch({generatedAt:late}),config,true);
  capture(dir,batch({generatedAt:due}),config,false);
  assert.equal(get(dir).runId,empty.recommendationId);
  assert.equal(get(dir).reason,"有效空榜");
  const bad=batch({generatedAt:due});bad.market.quote_fetch.partial=true;
  const invalid=capture(dir,bad,config,true);
  assert.equal(get(dir).runId,invalid.recommendationId);
  assert.equal(get(dir).state,"invalid");
  assert.equal(lastBefore([{...empty,sequence:1},{...empty,sequence:2}],day,"14:50").sequence,2);
}
{
  const dir=temp();
  capture(dir,batch(),config,true);
  await collectStudy(dir,config,range,close,mockReader(day));
  await collectStudy(dir,config,range,morning,mockReader(next));
  const key=["tencent",bOnly,day];
  const p={time:"1500",price:20,cum_vol:1100,avg:19.99};
  const save=(db,point)=>db.storeMinutes(...key,{date:day,points:[point]},morning);
  withDatabase(dir,db=>{
    for(const avg of [19.990056,19.991,19.989])save(db,{...p,avg});
    assert.equal(count(db,"minute_revisions"),0);
    assert.deepEqual(db.minutes(...key).points.at(-1),p);
    // 模拟旧版已固化的 15:00 均价冲突。
    const raw=db.minutes(...key);
    db.db.prepare("INSERT INTO minute_revisions VALUES(?,?,?,?,?,?)")
      .run(...key,close,JSON.stringify(raw),JSON.stringify([{...p,avg:19.990056}]));
    db.db.prepare("UPDATE minute_archive SET payload=? WHERE provider=? AND code=? AND day=?")
      .run(JSON.stringify({...raw,conflicts:["1500"]}),...key);
  });
  assert.equal(get(dir).state,"ready");
  withDatabase(dir,db=>{
    assert.deepEqual(db.minutes(...key).conflicts??[],[]);
    assert.deepEqual(JSON.parse(db.db.prepare("SELECT payload FROM minute_archive WHERE provider=? AND code=? AND day=?").get(...key).payload).conflicts,["1500"]);
    // 相同分钟后续出现真实冲突时仍须归档，不能被旧版轻微差异遮盖。
    save(db,{...p,avg:19.991001});
    assert.equal(count(db,"minute_revisions"),2);
    assert.deepEqual(db.minutes(...key).conflicts,["1500"]);
    for(const [time,field,delta] of [["1457","price",0.0001],["1458","cum_vol",1]]){
      const point=db.minutes(...key).points.find(x=>x.time===time);
      save(db,{...point,[field]:point[field]+delta,avg:19.990056});
    }
    assert.deepEqual(db.minutes(...key).conflicts,["1500","1457","1458"]);
  });
  assert.deepEqual(get(dir).targets.find(t=>t.code===bOnly).issues,["尾盘1457 行情冲突","尾盘1458 行情冲突","尾盘1500 行情冲突"]);
}
{
  const merge=temp();
  withDatabase(merge,db=>{
    const store=(points,ts)=>db.storeMinutes("tencent",bOnly,next,{date:next,points},next+"T"+ts+"Z");
    const p={time:"1000",price:19.8,cum_vol:300};
    store([p],"02:00:01");
    store([{...p,time:"0959"}],"02:01:00");
    assert.deepEqual(db.minutes("tencent",bOnly,next).provisional,["1000"]);
    store([{...p,price:20}],"02:02:00");
    const result=db.minutes("tencent",bOnly,next);
    assert.deepEqual(result.provisional,[]);
    assert.equal(result.points.length,2);
    assert.equal(result.points.at(-1).price,20);
    assert.equal(count(db,"minute_revisions"),0);
  });
  const stale=temp();
  capture(stale,batch({generatedAt:day+"T06:49:27.000Z",stamp:"20261210144925"}),config,true);
  assert.equal(get(stale).state,"stale");
  for(const [change,pattern] of [
    [r=>r.evidence.deepData.sz300001.minutes.points.push({time:"1450"}),/决策后/],
    [r=>r.evidence.deepData.sz300001.kline.push({date:day}),/决策后/],
    [r=>r.evidence.indexes.sz399006.quote_time="20261210145010",/指数/],
    [r=>r.evidence.study.pool[10].score++,/复现/],
    [r=>r.evidence.study.sessions.pop(),/日历/],
    [r=>r.evidence.closes[0][1].push([day,{}]),/封板证据/],
    [r=>r.evidence.deepData.sz300001.minutes.date="20261209",/日期/],
    [r=>r.evidence.indexes.sz399006.minutes.points=[],/指数/],
    [r=>r.scoringVersion="v1",/V2/],
    [r=>r.paramsSnapshot.params.limit_up_bonus=7,/非标准/],
    [r=>r.top[1].price++,/复现/]
  ]){
    const dir=temp(),r=batch();change(r);capture(dir,r,config,true);
    assert.match(get(dir).reason,pattern);
  }
  const dir=temp(),saved=capture(dir,batch(),config,true);
  writeFileSync(join(dir,"batches",saved.archive),"corrupt");
  assert.match(get(dir).reason,/损坏/);
  const fail=temp();writeFileSync(join(fail,"batches"),"fixture");
  const screen=capture(fail,batch(),config,true);
  assert.equal(screen.top.length,10);
  assert.match(screen.warnings.join(),/归档失败/);
}
{
  const dir=temp(),c={...config,market:{provider:"klineapi"}};
  capture(dir,batch({setup:c,undated:true}),c,true);
  const row=get(dir,close,c);
  assert.equal(row.targets.length,10);
  assert.ok(!row.targets.some(t=>t.code==="300011"));
  await collectStudy(dir,c,range,close,mockReader(day,{raw:true}));
  const report=await collectStudy(dir,c,range,morning,mockReader(next));
  assert.match(report.days[0].targets[0].issues.join(),/口径/);
  assert.equal((await collectStudy(dir,c,range,morning,mockReader(next,{raw:true}))).summary.ready,1);
  const src=temp();capture(src,batch(),config,true);
  await collectStudy(src,config,range,close,mockReader(day));
  await collectStudy(src,config,range,morning,mockReader(next,{corporate:true}));
  assert.match(get(src).targets[0].issues.join(),/公司行为/);
}
{
  const dir=temp();capture(dir,batch(),config,true,{studyOnly:true});
  const mock=mockReader(day);
  const mk=()=>marketReader(dir,"tencent",day,{fetchMinutes:mock.minutes,fetchKline:mock.bars,fetchStocks:mock.quotes});
  await Promise.all([1,2].map(()=>collectStudy(dir,config,range,close,mk())));
  assert.equal(mock.calls.length,23);
  withDatabase(dir,db=>{
    assert.equal(count(db,"study_targets"),11);
    assert.equal(count(db,"study_prices"),11);
    assert.equal(count(db,"recommendation_runs"),0);
  });
}
{
  const dir=temp(),events=[];
  let time=day+"T06:46:59Z",current=config;
  const timer=new StudyScheduler(()=>current,{interval:60000,clock:()=>new Date(time),
    preload:async()=>{events.push("preload");return {day};},
    scan:async(_,opts)=>{assert.equal(opts.studyHistory.day,day);events.push("scan");return batch();},
    collect:async()=>{events.push("collect");return {requested:0,summary:{pending:0},warnings:[]};}});
  assert.equal(timer.status(dir).enabled,false);
  timer.set(dir,config,true);
  await new Promise(resolve=>setImmediate(resolve));
  time=day+"T06:47:01Z";await timer.tick(dir);await timer.tick(dir);
  time=day+"T06:49:34Z";
  await Promise.all([timer.tick(dir),timer.tick(dir)]);await timer.tick(dir);
  assert.equal(get(dir).studyOnly,true);
  assert.equal(existsSync(join(dir,"screens")),false);
  assert.equal(existsSync(join(dir,"research.sqlite")),false);
  time=close;await timer.tick(dir);
  time=morning;current={...config,capital:200000};await timer.tick(dir);
  assert.equal(timer.status(dir).paused,true);
  current=config;await timer.tick(dir);
  assert.deepEqual(events,["preload","scan","collect","collect"]);
  timer.stop();
  assert.equal(timer.status(dir).enabled,false);
  withDatabase(dir,db=>{
    assert.equal(count(db,"study_runs"),1);
    for(const table of ["simulation_accounts","recommendation_runs","recommendation_plans","simulation_orders"])assert.equal(count(db,table),0);
  });
}
console.log("v22.test.mjs: M1 选批、双榜换股、分时补采、价格冲突、并发去重、定时隔离通过");
