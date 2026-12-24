// Read-only adapter to the host's live, timestamp-checked, full-board evidence.
import { DatabaseSync } from 'node:sqlite';
import { join } from 'node:path';
import { scanStudy, priceEvidence } from '../../../lib/study-store.js';
import { evidenceFor } from '../../../lib/archive.js';
import { prepareEntries } from '../../../lib/study-attribution.js';
import { previousTradingDays } from '../../../lib/trading-calendar.js';
import { quoteMillis } from '../../../lib/risk.js';

const [dir, date, provider, action] = process.argv.slice(2);
const options = {from:date, to:date, decision:'14:50'};
const now = new Date().toISOString();
let outcome;
function visit({row, run, read, picks}) {
  const setup = run.paramsForPlan;
  const book = prepareEntries({row, read, setup, picks:picks.a, decision:'14:50', regime:run.market.regime});
  const e = evidenceFor(dir, run);
  outcome = e.study.pool.map(s => {
    const a = read(date, s.code), b = read(row.nextDay, s.code);
    const {close, open, prices} = priceEvidence(a,b,s,provider);
    const t = book.outcomes.find(t=>t.code===s.code);
    return {code:s.full_code, close, open, prices, bought:t?.status==='gap'?null:!!t?.shares};
  });
}
const study = scanStudy(dir, {market:{provider},params:{board:'all'}}, options, now,
  {solo:true, visit:action==='settle'?visit:undefined});
const row = study.days[0];
if (!row?.runId || row.stale || row.poolSize == null || !row.nextDay)
  throw Error(row?.reason || '非交易日或没有合格批次');
if (action === 'settle') {
  if (!outcome) throw Error('尚未到次晨核验时点');
  console.log(JSON.stringify({id:row.runId, outcome}));
} else {
  const db = new DatabaseSync(join(dir,'overnight.sqlite'),{readOnly:true});
  const table = row.studyOnly?'study_runs':'recommendation_runs';
  const run = JSON.parse(db.prepare('SELECT payload FROM '+table+' WHERE id=?').get(row.runId).payload);
  db.close();
  const e = evidenceFor(dir, run);
  const past = previousTradingDays(date, 252, Object.fromEntries(
    Object.entries(e.study.calendars).map(([y,days])=>[y,new Set(days)]))).reverse();
  const pool = e.study.pool.map(s=>{
    const m = e.deepData[s.full_code].minutes;
    const age = Date.parse(date+'T14:50:00+08:00')-quoteMillis(s.quote_time);
    const bad = new Set([...(m.conflicts??[]), ...(m.provisional??[])]);
    const points = m.points.filter(p=>p.time>='1434' && p.time<='1449' && !bad.has(p.time));
    return {code:s.full_code, name:s.name, score:s.score, quote:s.quote_time, points,
      stale:!(age>=0 && age<=1000*run.paramsForPlan.risk.quoteSeconds), estimated:!!m.avg_estimated};
  });
  console.log(JSON.stringify({date, provider, id:row.runId, next:row.nextDay, stamp:row.generatedAt,
    params:run.paramsForPlan.params, key:row.setupKey, past, pool,
    quotes:e.stocks.map(s=>[s.full_code,s.open,s.prev_close,s.volume])}));
}
