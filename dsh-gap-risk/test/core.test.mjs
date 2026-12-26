import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync,writeFileSync,existsSync,mkdirSync,mkdtempSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {DatabaseSync} from 'node:sqlite';
import {gunzipSync} from 'node:zlib';
import {assess,dates,grid,modelsFor,codes,replay,tail,tencentTail,validation,history} from '../lib/score.js';
import {run} from '../lib/service.js';
import {parseMinutes,parseDaily,request} from '../lib/kline.js';
import {previousTradingDays} from '../lib/calendar.js';

const state=fileURLToPath(new URL('../../.overnight-hold/',import.meta.url));
const csv=new URL('../../outputs/gap-risk/v3-m1-m2/候选滚动预测.csv',import.meta.url);
const now=new Date('2026-12-24T06:50:00Z'),date='2026-12-24';
const temp=()=>mkdtempSync(join(tmpdir(),'gap-test-'));
const prior=previousTradingDays(date,252,{});
const series=prior.map(d=>({date:d,c:1000,o:990}));
const quote=()=>[10,10,10,10,2,2000];
const bars=grid.map(quote);
const manual={action:'score',codes:'600259',date};
function close(a,b){assert.ok(Math.abs(a-b)<1e-10,a+' != '+b);}
function dbFile(root,file,fn){
  mkdirSync(join(root,file,'..'),{recursive:true});
  const db=new DatabaseSync(join(root,file));
  try{fn(db);}finally{db.close();}
}

test('43 dates and 152 frozen cases, excluding three unconfirmed outcomes',async()=>{
  assert.equal(dates.length,43);
  const check=validation();
  assert.deepEqual([check.total,check.n],[152,149]);
  assert.deepEqual(check.groups.map(r=>[r.n,r.deep]),[[21,2],[80,26],[48,27]]);
  assert.deepEqual(check.strongGroups.map(r=>[r.n,r.deep]),[[15,1],[84,24],[50,30]]);
  for(const row of dates.flatMap(d=>replay(d))){
    assert.equal(row.modelName,'M1');
    assert.equal(row.primaryModel,'strong');
    for(const field of ['deep','down','scoreRisk','level','low','high','n','lastOpen'])
      assert.equal(row[field],row.strong[field],field+' must use the strong model');
    assert.equal(row.features.length,10);
    for(const model of [row.group,row.strong]){
      assert.ok(model.lastOpen<row.date);
      assert.ok(model.deep>=0&&model.deep<=model.down&&model.down<=1);
    }
  }
  assert.equal((await run(null,{action:'replay'},now)).rows[0].code,'sh600259');
  assert.equal((await run(null,{action:'status'},now)).minute,undefined);
  await assert.rejects(run(null,{action:'replay',date:'2026-10-09'},now),/没有验证/);
});

test('both monthly models reproduce the Python probabilities and levels', {skip:!existsSync(csv)},()=>{
  const rows=new Map(dates.flatMap(d=>replay(d).map(r=>[r.date+r.code,r])));
  const records=readFileSync(csv,'utf8').trim().split(/\r?\n/).slice(1);
  let count=0;
  for(const line of records){
    const [code,d,,,,,model,n,last,,down,deep,,level,valid]=line.split(',');
    if(model!=='M1分组'&&model!=='M1强势')continue;
    const row=rows.get(d+code),prediction=row[model==='M1分组'?'group':'strong'];
    assert.equal(prediction.n,+n);
    assert.equal(prediction.lastOpen,last);
    close(prediction.down,+down);close(prediction.deep,+deep);
    assert.equal(prediction.level,level);
    assert.equal(row.gap!=null,valid==='1');
    count++;
  }
  assert.equal(count,304);
});

test('recalculate every frozen case directly from local KLineAPI and daily SQLite', {
  skip:!existsSync(join(state,'klineapi-1m-2026H2/minute.sqlite'))||!existsSync(join(state,'history/2026-12-23/daily.sqlite'))
},async()=>{
  // Frozen fixtures emulate the provider responses. Production run() never opens these files.
  const minute=new DatabaseSync(join(state,'klineapi-1m-2026H2/minute.sqlite'),{readOnly:true});
  const daily=new DatabaseSync(join(state,'history/2026-12-23/daily.sqlite'),{readOnly:true});
  const fixture=(code,day,period)=>period==='min1'
    ? JSON.parse(gunzipSync(minute.prepare('select content from minutes where code=? and d=?').get(code,day).content))
    : daily.prepare('select trade_date date,o,c,ex_json is not null ex from bars where code=? and trade_date<? and volume_raw>0 order by trade_date desc limit 252').all(code,day);
  let count=0;
  for(const date of dates){
    const expected=replay(date);
    for(let i=0;i<expected.length;i+=10){
      const batch=expected.slice(i,i+10);
      const {rows}=await run(state,{action:'score',date,codes:batch.map(r=>r.code).join(',')},now,fixture);
      assert.equal(rows.length,batch.length);
      rows.forEach((r,j)=>{
        assert.equal(r.error,undefined);
        assert.equal(r.source,'KLineAPI 联网');
        assert.equal(r.code,batch[j].code);
        assert.equal(r.features.length,10);
        r.features.forEach((v,k)=>{
          const ref=batch[j].features[k];
          if(ref===null)assert.equal(v,null);
          else {assert.ok(Number.isFinite(v));close(v,ref);}
        });
        for(const m of ['group','strong']){
          close(r[m].down,batch[j][m].down);
          close(r[m].deep,batch[j][m].deep);
        }
        count++;
      });
    }
  }
  minute.close();daily.close();
  assert.equal(count,152);
});

test('time windows, supported markets, invalid dates and caps',async()=>{
  assert.deepEqual(codes('600259，sh600259、000001 300750'),['sh600259','sz000001','sz300750']);
  for(const input of ['688001','sh300001','sz600259','',Array.from({length:11},(_,i)=>600100+i).join(',')])assert.throws(()=>codes(input));
  const dir=temp();
  for(const d of ['2026-12-25','2026-12-19','2026-02-29','2026-10-01','2026-09-28','20261222'])await assert.rejects(run(dir,{...manual,date:d},now));
  await assert.rejects(run(dir,manual,new Date(now.getTime()-1)),/14:50/);
  await assert.rejects(run(null,manual,now),/会话/);
  assert.throws(()=>modelsFor('2026-10-07'));
  assert.equal(modelsFor('2026-12-23').group.lastOpen,'2026-11-30');
  assert.equal(modelsFor(date).group.n,41097);
  assert.equal(modelsFor(date).strong.n,10996);
  const x=assess(date,[.1,.2,null,0,0,.1,0,.04,.02,-.03]);
  assert.deepEqual(x.imputed,['同类5日大幅低开率']);
  close(x.group.deep,assess(date,[.1,.2,modelsFor(date).group.median[2],0,0,.1,0,.04,.02,-.03]).group.deep);
});

test('M1 uses adjacent sessions through T-1, never crossing a halt or ex-date',()=>{
  const daily=xs=>history('sh600259',date,xs).daily;
  const moved=series.map((b,i)=>i===0?{...b,c:1100,o:1050}:b);
  const features=daily(moved);
  close(features[0],.1*Math.sqrt(19)/20);
  close(features[1],.06*Math.sqrt(19)/20);
  close(features[2],.1);
  assert.deepEqual(daily([{date,o:5000,c:5000},...moved]),features);
  assert.deepEqual(daily(moved.filter((_,i)=>i!==3)),daily(moved.map((b,i)=>({...b,ex:i===3}))));
  assert.equal(daily(moved.filter((_,i)=>i!==3))[2],null);
  assert.equal(daily(moved.map((b,i)=>({...b,ex:i===5})))[2],null);
  close(daily(moved.slice(0,11))[0],.03);
  assert.deepEqual(daily(moved.slice(0,10)),[null,null,features[2]]);
  assert.deepEqual(daily(moved.slice(0,5)),[null,null,null]);
});

test('M1 imputes missing daily inputs per arm and rejects an incomplete minute vector',()=>{
  const x=[.2,.17,null,.3,-.7,.065,1.4,null,null,null];
  const row=assess(date,x);
  assert.deepEqual(row.imputed,['同类5日大幅低开率','日波动20','缺口波动20','动量5']);
  for(const arm of ['group','strong']){
    const model=modelsFor(date)[arm];
    const filled=x.map((v,i)=>v??model.median[i]);
    close(row[arm].deep,assess(date,filled)[arm].deep);
  }
  assert.throws(()=>assess(date,x.slice(0,7)),/M1/);
  assert.throws(()=>assess(date,x.with(3,null)),/尾盘/);
  assert.throws(()=>assess(date,x.with(9,NaN)),/M1/);
});

test('minute checks exclude all bars after 14:49 and catch malformed input',()=>{
  assert.deepEqual([grid[0],grid[119],grid[120],grid.at(-1)],['0931','1130','1301','1449']);
  const samples=grid.map(t=>({datetime:date+' '+t.slice(0,2)+':'+t.slice(2)+':00',open:10,high:10,low:10,close:10,vol:2,amount:2000}));
  assert.deepEqual(parseMinutes([...samples.reverse(),{datetime:date+' 15:00:00'}],date),bars);
  assert.throws(()=>parseMinutes(samples.slice(1),date),/228/);
  assert.throws(()=>parseMinutes([...samples,samples[0]],date),/重复/);
  assert.deepEqual(tail([...bars,null,[0,0,0,0,0,0]]),[0,0,15/229,0]);
  assert.throws(()=>tail(bars.slice(1)),/229/);
  assert.throws(()=>tail(bars.map(()=>[10,10,10,10,2,20])),/单位/);
  assert.throws(()=>tail(bars.map(()=>[10,9,10,10,2,20])),/有误/);
});

const minutes={date:'20261224',avg_estimated:false,points:grid.map((time,i)=>({time,price:10,cum_vol:2*(i+1),avg:10}))};
test('Tencent cumulative volume, exact times and observed VWAP produce the same model inputs',()=>{
  assert.deepEqual(tencentTail(minutes,date).features,tail(bars));
  const points=structuredClone(minutes.points);
  points[213].price=9.8;
  points[223].price=10.2;
  points[228].avg=9.95;
  points.push({time:'1450',price:100,cum_vol:9999,avg:100});
  const result=tencentTail({...minutes,points},date);
  assert.equal(result.price,10);
  assert.deepEqual(result.features,[(10/10.2-1)*100,(10/9.8-1)*100,15/229,(10/9.95-1)*100]);
  for(const bad of [{date:'20261223'},{source:'ths'},{avg_estimated:true},{points:points.slice(1)},
    {points:[...points,points[0]]},{points:points.map(p=>p.time==='1434'?{...p,cum_vol:0}:p)}]){
    assert.throws(()=>tencentTail({...minutes,...bad},date));
  }
});

test('only network quotes, automatic Tencent priority and per-feed KLineAPI fallback',async()=>{
  const dir=temp(),calls=[];
  const tencent=async(c,d,p)=>{calls.push('tx:'+p);return p==='min1'?minutes:series.map(b=>({date:b.date,open:b.o/100,close:b.c/100,volume:100}));};
  const backup=async(c,d,p)=>{calls.push('kl:'+p);return p==='min1'?bars:series;};
  const score=async (tx=tencent,opts={})=>(await run(dir,{...manual,...opts},now,backup,tx)).rows[0];
  for(const file of ['klineapi-1m-2026H2/minute.sqlite','history/'+date+'/daily.sqlite','overnight.sqlite','recommendations/index.json']){
    mkdirSync(join(dir,file,'..'),{recursive:true});writeFileSync(join(dir,file),'invalid');
  }
  const status=await run(dir,{action:'status'},now);
  assert.equal(status.online,true);assert.equal(status.coverage,undefined);
  const r=await score();
  assert.deepEqual([r.source,r.dailySource],['腾讯财经 · 联网','腾讯财经 · 不复权']);
  assert.deepEqual(calls.splice(0),['tx:min1','tx:day']);
  const failed=async()=>{throw Error('no provider')};
  assert.equal((await score(failed)).source,'KLineAPI 联网');
  assert.deepEqual(calls.splice(0),['kl:min1','kl:day']);
  const incomplete=await score((c,d,p)=>p==='min1'?{...minutes,avg_estimated:true}:tencent(c,d,p));
  assert.deepEqual([incomplete.source,incomplete.dailySource],['KLineAPI 联网','腾讯财经 · 不复权']);
  assert.deepEqual(calls.splice(0),['kl:min1','tx:day']);
  const absentDay=await score((c,d,p)=>p==='day'?[]:tencent(c,d,p));
  assert.deepEqual([absentDay.source,absentDay.dailySource],['腾讯财经 · 联网','KLineAPI 联网']);
  assert.deepEqual(calls.splice(0),['tx:min1','kl:day']);
  const past=await score(tencent,{date:prior[0]});
  assert.equal(past.source,'KLineAPI 联网');
  assert.deepEqual(calls,['kl:min1','tx:day']);
  const offline=await run(dir,manual,now,failed,failed);
  assert.ok(offline.rows[0].error && !offline.rows[0].group);
});

test('manual provider applies to both feeds and never falls back on failure',async()=>{
  const calls=[];
  const query=(provider,tx=goodTx,kl=goodKl)=>run('unused',{...manual,provider},now,kl,tx);
  const goodTx=async(c,d,p)=>{
    calls.push('tx:'+p);
    return p==='min1'?minutes:series.map(b=>({date:b.date,open:10,close:10,volume:2}));
  };
  const goodKl=async(c,d,p)=>{
    calls.push('kl:'+p);
    return p==='min1'?bars:series;
  };
  const tx=await query('tencent');
  assert.equal(tx.provider,'tencent');
  assert.equal(tx.rows[0].dailySource,'腾讯财经 · 不复权');
  assert.deepEqual(calls.splice(0),['tx:min1','tx:day']);
  const kl=await query('klineapi');
  assert.equal(kl.provider,'klineapi');
  assert.equal(kl.rows[0].dailySource,'KLineAPI 联网');
  assert.deepEqual(calls.splice(0),['kl:min1','kl:day']);
  assert.deepEqual(tx.rows[0].peerRate,kl.rows[0].peerRate);
  assert.equal(tx.rows[0].peerRate.source,'训练中位数');
  close(tx.rows[0].peerRate.group,modelsFor(date).group.median[2]);
  close(tx.rows[0].peerRate.strong,modelsFor(date).strong.median[2]);
  const noTx=await query('tencent',async()=>undefined);
  assert.match(noTx.rows[0].error,/启用新版/);
  const badMinutes=await query('tencent',async()=>({...minutes,avg_estimated:true}));
  assert.match(badMinutes.rows[0].error,/真实成交均价/);
  const badDay=await query('tencent',async(c,d,p)=>p==='min1'?minutes:[]);
  assert.match(badDay.rows[0].error,/前一交易日/);
  const noKl=await query('klineapi',goodTx,async()=>{throw Error('密钥无效');});
  assert.match(noKl.rows[0].error,/密钥无效/);
  await assert.rejects(query('other'),/行情源/);
  await assert.rejects(query(null),/行情源/);
  await assert.rejects(run('unused',{...manual,provider:'tencent',date:prior[0]},now,goodKl,goodTx),/当日分时/);
  await assert.rejects(run('unused',{...manual,provider:'klineapi',date:'2027-01-08'},
    new Date('2027-01-08T07:00:00Z'),goodKl,goodTx),/交易日历/);
  assert.deepEqual(calls,[]);
});

test('manual UI requests require a provider and return both actual sources',async()=>{
  const status=await run(null,{action:'status'},now);
  assert.equal(status.modelName,'M1');
  assert.equal(status.primaryModel,'strong');
  assert.ok(status.manualProvider);
  assert.equal(status.serviceVersion,JSON.parse(readFileSync(new URL('../package.json',import.meta.url))).version);
  const calls=[];
  const query=provider=>run('unused',{...manual,action:'scoreSelected',provider},now,async(c,d,p)=>{
    calls.push(p);
    return p==='min1'?bars:series;
  },async()=>{calls.push('unexpected tencent');});
  await assert.rejects(query(),/手动识别/);
  await assert.rejects(query('auto'),/手动识别/);
  assert.deepEqual(calls,[]);
  const response=await query('klineapi');
  assert.equal(response.action,'score');
  assert.equal(response.primaryModel,'strong');
  assert.equal(response.rows[0].primaryModel,'strong');
  assert.equal(response.rows[0].scoreRisk,response.rows[0].strong.scoreRisk);
  assert.equal(response.provider,'klineapi');
  assert.equal(response.rows[0].minuteProvider,'klineapi');
  assert.equal(response.rows[0].dailyProvider,'klineapi');
  assert.deepEqual(calls,['min1','day']);
});

test('the five-session peer statistic is shared, frozen, and independent of quote requests',async()=>{
  const day='2026-12-21',calls=[];
  const frozen=replay(day);
  for(const r of frozen){
    close(r.peerRate.group,0.3003370118284544);
    close(r.peerRate.strong,r.features[2]);
    assert.equal(r.peerRate.through,'2026-12-23');
    assert.equal(r.peerRate.source,'内置 V2 候选统计');
  }
  const result=await run('unused',{...manual,date:day,provider:'klineapi'},now,async(c,d,p)=>{
    calls.push(p);
    return p==='min1'?bars:series;
  });
  assert.deepEqual(result.rows[0].peerRate,frozen[0].peerRate);
  assert.deepEqual(calls,['min1','day']);
});

test('preceding sessions, company actions and exact 1% boundary',()=>{
  const h=history('sh600259',date,series);
  const common=history('sh600259',date,series.map(x=>({...x,o:991})));
  close(h.rates[0]-common.rates[0],60/80);
  assert.deepEqual(h.counts,[60,0]);
  assert.equal(history('sh600259',date,series.map((b,i)=>({...b,ex:i===0}))).counts[0],59);
  assert.equal(history('sh600259',date,series.filter((_,i)=>i!==2)).counts[0],58);
  assert.throws(()=>history('sh600259',date,series.slice(1)),/前一交易日/);
  const day={datetime:prior[0],open:9.90,close:10,vol:1};
  assert.deepEqual(parseDaily([day,{...day,datetime:date}],date),[{...series[0],ex:false}]);
  assert.throws(()=>parseDaily([day,day],date),/重复/);
});

test('KLineAPI is used automatically when Tencent is unavailable and handles API errors',async()=>{
  const dir=temp(),calls=[];
  const fake=async(c,d,p)=>{calls.push(p);return p==='min1'?bars:series;};
  const {rows:[r]}=await run(dir,manual,now,fake);
  assert.deepEqual(calls,['min1','day']);
  assert.equal(r.source,'KLineAPI 联网');
  assert.equal(r.group.n,41097);
  assert.equal(r.imputed.length,1);
  assert.ok(r.notes.some(s=>s.includes('超出')));
  const limited=await run(dir,{...manual,codes:'600259,300750'},now,()=>{throw Error('额度或频率受限');});
  assert.match(limited.rows[1].error,/停止/);
  const old=process.env.KLINEAPI_KEY;
  try{
    process.env.KLINEAPI_KEY='test-only';
    let captured;
    await assert.rejects(request('sh600259',date,'day',async(url,opts)=>{
      captured={url,opts};return {ok:false,status:401};
    }),/密钥无效/);
    assert.equal(captured.url.origin,'https://klineapi.com');
    assert.equal(captured.opts.headers['X-API-Key'],'test-only');
    assert.ok(!captured.url.href.includes('test-only'));
    assert.equal(captured.opts.redirect,'error');
  }finally{if(old==null)delete process.env.KLINEAPI_KEY;else process.env.KLINEAPI_KEY=old;}
});

test('V2 import only returns codes from the latest eligible scan',async()=>{
  const dir=temp();
  dbFile(dir,'overnight.sqlite',db=>{
    for(const table of ['recommendation_runs','study_runs']){
      db.exec('CREATE TABLE '+table+'(trade_date TEXT,generated_at TEXT,payload TEXT)');
      const save=(t,code,version='v2',live=true)=>db.prepare('INSERT INTO '+table+' VALUES(?,?,?)').run(date,date+'T'+t+':00+08:00',
        JSON.stringify({scoringVersion:version,liveScan:live,top:[{code},{code:'688001'},{code}],price:77}));
      save('14:29','000002');save('14:51','000003');save('14:50','000004','v1');save('14:49','000005','v2',false);
      if(table==='recommendation_runs')save('14:37','000001');else save('14:44','600259');
    }
  });
  assert.deepEqual((await run(dir,{action:'candidates',date},now)).codes,['600259']);
  await assert.rejects(run(dir,{action:'candidates',date:'2026-12-23'},now),/没有可导入/);
});

test('final fitted weights match Python model inference even with a missing peer rate',()=>{
  const r=assess(date,[.2,.17,null,.3,-.7,.065,1.4,.04,.02,-.03]);
  close(r.group.down,.5913979337150155);
  close(r.group.deep,.28559033582926446);
  close(r.strong.down,.5731604718572757);
  close(r.strong.deep,.23311097213191992);
  close(r.group.scoreRisk,r.group.deep*100);
  close(r.scoreRisk,23.311097213191992);
  close(r.deep,r.strong.deep);
  close(r.down,r.strong.down);
  assert.equal(r.level,r.strong.level);
  assert.notEqual(r.scoreRisk,r.group.scoreRisk);
});

test('a new year uses the online benchmark calendar and never a workspace calendar',async()=>{
  const dir=temp(),next=new Date('2027-01-08T07:00:00Z');
  const req={action:'score',codes:'600259',date:'2027-01-08'};
  await assert.rejects(run(dir,req,next),/缺交易日历/);
  const days=['2027-01-04','2027-01-05','2027-01-06','2027-01-07','2027-01-08',date,...prior];
  const tx=async(c,d,p)=>p==='calendar'?days.map(date=>({date})):p==='day'
    ?days.map(date=>({date,open:10,close:10,volume:1})):{...minutes,date:'20270108'};
  const {rows:[row]}=await run(dir,req,next,()=>assert.fail('unexpected fallback'),tx);
  assert.equal(row.source,'腾讯财经 · 联网');
});
