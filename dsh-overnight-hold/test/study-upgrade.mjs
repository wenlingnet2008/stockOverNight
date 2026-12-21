// 发布验收。传入已解压的旧插件根目录，所有写入均在独立临时库。
import {mkdtempSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
import {withDatabase} from '../lib/database.js';
import {capture} from '../lib/archive.js';
import {studyReport} from '../lib/study-report.js';
import {formatStudy} from '../lib/study-export.js';
import {collectStudy} from '../lib/study-collect.js';
import {config,day,next,range,batch,close,morning,mockReader} from './v22-fixtures.mjs';

if(!process.argv[2])throw Error('请传入解压后的旧版插件根目录');
const legacy=name=>import(pathToFileURL(join(process.argv[2],'lib',name+'.js')));
const old=await legacy('database');
const dir=mkdtempSync(join(tmpdir(),'study-upgrade-'));
const snapshot=({db})=>Object.fromEntries(['simulation_accounts','simulation_orders','simulation_fills',
  'simulation_lots','simulation_order_events','simulation_marks','simulation_valuations','simulation_realized_pnl',
  'recommendation_runs','recommendation_stocks','recommendation_plans','recommendation_outcomes','audit_stages','audit_revisions']
  .map(table=>[table,db.prepare('SELECT * FROM '+table+' ORDER BY rowid').all()]));
const previous=[false,true].map(research=>old.withDatabase(dir,db=>{
  const now=day+'T06:40:00.000Z';
  const stock={code:'300001',name:'测试',price:20,score:90};
  const run=db.saveRecommendation({tradeDate:day,generatedAt:now,top:[stock]});
  db.savePlan({allocation:[]},run.recommendationId);
  const outcome={runId:run.recommendationId,code:stock.code,tradeDate:day,nextTradeDate:next,entryPrice:20,open:19.9,source:'测试'};
  db.saveOutcome({...outcome,stage:'open',evaluatedAt:morning});
  db.saveOutcome({...outcome,stage:'final',close:20.2,evaluatedAt:next+'T07:06:00.000Z'});
  db.account(config.capital);
  if(research){
    const setup={...config,risk:{...config.risk,research:true}};
    const buy=db.prepareOrder({recommendationId:run.recommendationId,code:stock.code,side:'buy',shares:100},
      setup,{...stock,tradeDate:day,quoteTime:'20261210144000'},now);
    db.confirmOrder(buy.order.id,buy.confirmationToken,setup,now);
    assert.equal(db.positions(next)[0].shares,100);
  }
  return snapshot(db);
},research));
const compare=open=>[false,true].forEach((research,i)=>assert.deepEqual(open(dir,snapshot,research),previous[i]));
const opts={...range,view:'limit_up_ab'};
const replay=()=>studyReport(dir,config,opts,morning);
assert.equal(replay().summary.complete,0);
// 基线版由新版补采，M1/M2 则用当时的存储实现生成证据，验证升级后可直接回放。
const hasStudy=old.withDatabase(dir,({db})=>!!db.prepare("SELECT 1 FROM sqlite_master WHERE name='study_runs'").get());
if(!hasStudy)compare(withDatabase);
const save=hasStudy?(await legacy('archive')).capture:capture;
const collect=hasStudy?(await legacy('study-collect')).collectStudy:collectStudy;
const saved=save(dir,batch(),config,true,{studyOnly:true});
const archive=join(dir,'batches',saved.archive),before=readFileSync(archive);
await collect(dir,config,range,close,mockReader(day));
await collect(dir,config,range,morning,mockReader(next));
const report=replay();
assert.equal(report.summary.paired,1);
assert.equal(studyReport(dir,config,{...range,view:'segments'},morning).summary.complete,1);
compare(withDatabase);
compare(old.withDatabase);
compare(withDatabase);
assert.deepEqual(replay(),report);
assert.deepEqual(readFileSync(archive),before);
assert.equal(formatStudy(replay(),'csv').content,formatStudy(report,'csv').content);
console.log('旧库升级、回退、再次升级通过，双账本、订单、持仓、推荐、审计修订、压缩归档与对照报告一致');
