import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync,existsSync,mkdirSync,mkdtempSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {DatabaseSync} from 'node:sqlite';
import {gzipSync} from 'node:zlib';
import {assess,dates,grid,modelsFor,codes,replay,tail,validation,history} from '../lib/score.js';
import {run,sessionPaths} from '../lib/service.js';
import {parseMinutes,parseDaily,request} from '../lib/kline.js';
import {previousTradingDays} from '../lib/calendar.js';

const state=fileURLToPath(new URL('../../.overnight-hold/',import.meta.url));
const csv=new URL('../../outputs/gap-risk/klineapi-v2/逐股滚动预测.csv',import.meta.url);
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
  assert.deepEqual(check.groups.map(r=>[r.n,r.deep]),[[28,5],[79,26],[42,24]]);
  for(const row of dates.flatMap(d=>replay(d))){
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
    const [code,d,,,,,model,n,last,,down,deep,level,,valid]=line.split(',');
    if(model!=='分组'&&model!=='强势')continue;
    const row=rows.get(d+code),prediction=row[model==='分组'?'group':'strong'];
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
  let count=0;
  for(const date of dates){
    const expected=replay(date);
    for(let i=0;i<expected.length;i+=10){
      const batch=expected.slice(i,i+10);
      const {rows}=await run(state,{action:'score',date,codes:batch.map(r=>r.code).join(',')},now);
      assert.equal(rows.length,batch.length);
      rows.forEach((r,j)=>{
        assert.equal(r.error,undefined);
        assert.equal(r.source,'KLineAPI 主库');
        assert.equal(r.code,batch[j].code);
        r.features.forEach((v,k)=>close(v,batch[j].features[k]));
        for(const m of ['group','strong']){
          close(r[m].down,batch[j][m].down);
          close(r[m].deep,batch[j][m].deep);
        }
        count++;
      });
    }
  }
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
  const x=assess(date,[.1,.2,null,0,0,.1,0]);
  assert.deepEqual(x.imputed,['同类5日大幅低开率']);
  close(x.group.deep,assess(date,[.1,.2,modelsFor(date).group.median[2],0,0,.1,0]).group.deep);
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

test('offline by default, explicit online fallback and API errors',async()=>{
  const dir=temp(),calls=[];
  const fake=async(c,d,p)=>{calls.push(p);return p==='min1'?bars:series;};
  for(const online of [false,undefined,'true']){
    const r=await run(dir,{...manual,online},now,fake);
    assert.match(r.rows[0].error,/主库缺/);
  }
  assert.equal(calls.length,0);
  const {rows:[r]}=await run(dir,{...manual,online:true},now,fake);
  assert.deepEqual(calls,['min1','day']);
  assert.equal(r.source,'KLineAPI 联网');
  assert.equal(r.group.n,41097);
  assert.equal(r.imputed.length,1);
  assert.ok(r.notes.some(s=>s.includes('超出')));
  const limited=await run(dir,{...manual,online:true,codes:'600259,300750'},now,()=>{throw Error('额度或频率受限');});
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

test('local data wins over optional network and unrelated databases',async()=>{
  const dir=temp(),file='klineapi-1m-2026H2/minute.sqlite';
  dbFile(dir,file,db=>{
    db.exec('CREATE TABLE minutes(code TEXT,d TEXT,n INTEGER,content BLOB)');
    const insert=db.prepare('INSERT INTO minutes VALUES(?,?,?,?)');
    insert.run('sh600259',date,229,gzipSync(JSON.stringify(bars)));
    insert.run('sz300750',date,240,gzipSync(JSON.stringify(bars)));
  });
  dbFile(dir,'history/'+date+'/daily.sqlite',db=>{
    db.exec('CREATE TABLE trading_days(trade_date TEXT); CREATE TABLE bars(code TEXT,trade_date TEXT,o INTEGER,c INTEGER,ex_json TEXT,volume_raw INTEGER)');
    db.prepare('INSERT INTO trading_days VALUES(?)').run(prior[0]);
    const insert=db.prepare('INSERT INTO bars VALUES(?,?,?,?,NULL,1)');
    for(const x of series)insert.run('sh600259',x.date,x.o,x.c);
  });
  const status=await run(dir,{action:'status'},now);
  assert.equal(status.latest,date);
  const result=await run(dir,{...manual,codes:'600259,300750',online:true},now,()=>assert.fail('unexpected network'));
  assert.equal(result.rows[0].source,'KLineAPI 主库');
  assert.equal(result.rows[0].price,10);
  assert.match(result.rows[1].error,/记录数/);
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

test('workspace V2 records stay separate from a shared project quote database',async()=>{
  const dir=temp(),project=join(dir,'project','.overnight-hold');
  const roots={...sessionPaths(dir),project};
  const file='klineapi-1m-2026H2/minute.sqlite';
  dbFile(project,file,db=>{
    db.exec("CREATE TABLE minutes(code TEXT,d TEXT,n INTEGER,content BLOB)");
    db.prepare('INSERT INTO minutes VALUES(?,?,?,?)').run('sh600259',date,229,gzipSync(JSON.stringify(bars)));
  });
  dbFile(project,'history/'+date+'/daily.sqlite',db=>{
    db.exec("CREATE TABLE trading_days(trade_date TEXT); CREATE TABLE bars(code TEXT,trade_date TEXT,o INTEGER,c INTEGER,ex_json TEXT,volume_raw INTEGER)");
    db.prepare('INSERT INTO trading_days VALUES(?)').run(prior[0]);
    const add=db.prepare('INSERT INTO bars VALUES(?,?,?,?,NULL,1)');
    for(const x of series)add.run('sh600259',x.date,x.o,x.c);
  });
  for(const root of [roots.state,project])dbFile(root,'overnight.sqlite',db=>{
    db.exec('CREATE TABLE recommendation_runs(trade_date TEXT,generated_at TEXT,payload TEXT)');
    db.prepare('INSERT INTO recommendation_runs VALUES(?,?,?)').run(date,date+'T14:45:00+08:00',
      JSON.stringify({scoringVersion:'v2',liveScan:true,top:[{code:root===project?'300750':'600259'}]}));
  });
  const status=await run(roots,{action:'status'},now);
  assert.deepEqual([status.location,status.folder,status.latest,status.coverage[date],status.daily],
    ['插件所在项目','project',date,1,true]);
  const {codes}=await run(roots,{action:'candidates',date},now);
  assert.deepEqual(codes,['600259']);
  const score=await run(roots,{...manual,marketDir:'/invalid',stateDir:'/invalid'},now);
  assert.equal(score.rows[0].source,'KLineAPI 主库');
  assert.equal(score.rows[0].price,10);
  dbFile(roots.state,file,db=>db.exec("CREATE TABLE minutes(code TEXT,d TEXT,n INTEGER,content BLOB)"));
  const local=await run(roots,{action:'status'},now);
  assert.deepEqual([local.location,local.minute,local.latest],['工作区数据目录',true,undefined]);
  const pinned=sessionPaths(dir,{marketDir:project});
  assert.equal((await run(pinned,manual,now)).rows[0].price,10);
  assert.equal((await run(sessionPaths(dir,{stateDir:'isolated'}),{action:'status'},now)).minute,false);
  assert.equal((await run(sessionPaths(dir,{marketDir:'absent'}),{action:'status'},now)).minute,false);
});

test('final fitted weights match Python model inference even with a missing peer rate',()=>{
  const r=assess(date,[.2,.17,null,.3,-.7,.065,1.4]);
  close(r.group.down,.6016272124597463);
  close(r.group.deep,.24847435962734807);
  close(r.strong.down,.5819606934845353);
  close(r.strong.deep,.23417424410501866);
  close(r.group.scoreRisk,r.group.deep*100);
});

test('a new year requires a complete trading calendar, no guessed holidays',async()=>{
  const dir=temp(),next=new Date('2027-01-08T07:00:00Z');
  const req={action:'score',codes:'600259',date:'2027-01-08'};
  await assert.rejects(run(dir,req,next),/缺交易日历/);
  dbFile(dir,'overnight.sqlite',db=>{
    db.exec("CREATE TABLE trading_calendars(year TEXT, sessions TEXT); INSERT INTO trading_calendars VALUES('2027','[]')");
  });
  await assert.rejects(run(dir,req,next),/日历不完整/);
});
