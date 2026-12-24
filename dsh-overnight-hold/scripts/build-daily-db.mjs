// Offline import. Each security and its coverage record are committed together.
// Re-running reads the cache, skipping previously imported byte-identical series.
import {DatabaseSync} from 'node:sqlite';
import {createHash} from 'node:crypto';
import {readFileSync,existsSync,statfsSync,writeFileSync,statSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {fileURLToPath} from 'node:url';
import {join} from 'node:path';
import assert from 'node:assert/strict';
import {isoDay} from '../lib/trading-calendar.js';

const end=isoDay(process.argv[2]);
if(!end)throw Error('请指定下载日期 YYYY-MM-DD');
const dir=fileURLToPath(new URL('../../.overnight-hold/history/'+end+'/',import.meta.url));
const file=name=>join(dir,name);
const data=name=>JSON.parse(readFileSync(file(name),'utf8'));
const prices=code=>file('raw/'+code+'.gz');
const decode=bytes=>JSON.parse(gunzipSync(bytes));
const sessions=code=>decode(readFileSync(prices(code))).map(r=>r[0]);
const days=sessions('sh000001');
assert.deepEqual(days,sessions('sz399001'));
assert.ok(days.length===2000 && days.at(-1)===end && days.every((d,i)=>isoDay(d)&&(!i||days[i-1]<d)));
const calendar=new Set(days);
const catalog=data(existsSync(file('catalog.json'))?'catalog.json':'universe.json');
const errors=new Map((existsSync(file('failures.json'))?data('failures.json'):[]).map(r=>[r.code,r.error]));
const dbFile=file('daily.sqlite');
const db=new DatabaseSync(dbFile);
db.exec(`
  PRAGMA foreign_keys=ON;
  PRAGMA journal_mode=WAL;
  PRAGMA synchronous=NORMAL;
  PRAGMA cache_size=-65536;
  CREATE TABLE IF NOT EXISTS trading_days(trade_date TEXT PRIMARY KEY) WITHOUT ROWID;
  CREATE TABLE IF NOT EXISTS securities(
    code TEXT PRIMARY KEY, name TEXT NOT NULL, board TEXT NOT NULL, unit INTEGER NOT NULL,
    first_date TEXT, last_date TEXT, bar_count INTEGER NOT NULL, window_count INTEGER NOT NULL,
    status TEXT NOT NULL, sha256 TEXT
  ) WITHOUT ROWID;
  CREATE TABLE IF NOT EXISTS bars(
    code TEXT NOT NULL REFERENCES securities(code), trade_date TEXT NOT NULL,
    o INTEGER NOT NULL, h INTEGER NOT NULL, l INTEGER NOT NULL, c INTEGER NOT NULL,
    volume_raw REAL NOT NULL, amount_wan REAL, turnover REAL, ex_json TEXT,
    PRIMARY KEY(code,trade_date)
  ) WITHOUT ROWID;
  PRAGMA busy_timeout=10000;
  CREATE TABLE IF NOT EXISTS code_changes(
    old_code TEXT PRIMARY KEY, new_code TEXT NOT NULL
  ) WITHOUT ROWID;
  INSERT OR IGNORE INTO code_changes VALUES
    ('sz000022','sz001872'),('sz000043','sz001914'),('sz300114','sz302132');
  CREATE VIEW IF NOT EXISTS daily_kline AS
    SELECT b.code,s.name,s.board,b.trade_date,b.o/100.0 AS open,b.h/100.0 AS high,
           b.l/100.0 AS low,b.c/100.0 AS close,b.volume_raw,
           round(b.volume_raw*s.unit) AS volume_shares,round(b.amount_wan*10000,2) AS amount,
           b.turnover,b.ex_json FROM bars b JOIN securities s USING(code);
  CREATE VIEW IF NOT EXISTS daily_2000 AS
    SELECT * FROM daily_kline WHERE trade_date >= (SELECT min(trade_date) FROM trading_days)
      AND trade_date <= (SELECT max(trade_date) FROM trading_days);
  -- A shares only. Preserve the old series in daily_2000 for audit.
  CREATE VIEW IF NOT EXISTS backtest_daily AS
    SELECT d.* FROM daily_2000 d
    WHERE (d.code NOT LIKE 'bj%' OR d.trade_date>='2021-11-15')
      AND d.code NOT LIKE 'sh689%'
      AND (d.code NOT IN (SELECT old_code FROM code_changes) OR NOT EXISTS (
        SELECT 1 FROM code_changes m JOIN bars b ON b.code=m.new_code
        WHERE m.old_code=d.code AND b.trade_date=d.trade_date
      ));
`);
const dayInsert=db.prepare('INSERT OR IGNORE INTO trading_days VALUES (?)');
db.exec('BEGIN');
for(const d of days)dayInsert.run(d);
db.exec('COMMIT');
const putStock=db.prepare('INSERT OR REPLACE INTO securities VALUES (?,?,?,?,?,?,?,?,?,?)');
const clear=db.prepare('DELETE FROM bars WHERE code=?');
const insert=db.prepare('INSERT INTO bars VALUES (?,?,?,?,?,?,?,?,?,?)');
const known=db.prepare('SELECT sha256 FROM securities WHERE code=?');
function coverage(code,name,rows,hash,reason){
  const board=code.startsWith('bj')?'北交所':code.startsWith('sh68')?'科创板':
    code.startsWith('sz30')?'创业板':code.startsWith('sh')?'沪市主板':'深市主板';
  const unit=board==='科创板'?1:100;
  const n=rows.filter(r=>calendar.has(r[0])).length;
  const state=reason || (!n?'窗口前结束':rows.at(-1)[0]!==end?'末日无记录':n===days.length?'完整':'部分');
  putStock.run(code,name,board,unit,rows[0]?.[0]??null,rows.at(-1)?.[0]??null,rows.length,n,state,hash);
}
const number=v=>v==null||v===''||!Number.isFinite(+v)?null:+v;
function cents(v){
  const c=Math.round(Number(v)*100);
  if(!(c>0&&Math.abs(c-v*100)<1e-5))throw Error('价格精度异常 '+v);
  return c;
}
let added=0;
for(const {code,name} of catalog){
  assert.match(code,/^(sh|sz|bj)\d{6}$/);
  if(!existsSync(prices(code))){
    if(!known.get(code)?.sha256)coverage(code,name,[],null,errors.get(code)??'待下载');
    continue;
  }
  const bytes=readFileSync(prices(code)),hash=createHash('sha256').update(bytes).digest('hex');
  if(known.get(code)?.sha256===hash)continue;
  const rows=decode(bytes);
  assert.ok(rows.length>0 && rows.length<=2000);
  if(added%100===0){
    const space=statfsSync(dir);
    if(space.bavail*space.bsize<768*1024**2)throw Error('剩余空间不足，导入暂停');
  }
  db.exec('BEGIN');
  try{
    clear.run(code);
    coverage(code,name,rows,hash,null);
    let prev='';
    for(const [d,o,c,h,l,v,ex,t,a] of rows){
      if(!(d>prev&&d<=end&&(calendar.has(d)||(d<days[0]&&isoDay(d)))&&number(v)!==null&&+v>=0))
        throw Error('无效日期或成交量 '+d);
      insert.run(code,d,cents(o),cents(h),cents(l),cents(c),+v,number(a),number(t),
        ex&&Object.keys(ex).length?JSON.stringify(ex):null);
      prev=d;
    }
    db.exec('COMMIT');
    if(++added%500===0)console.log('已导入',added,code);
  }catch(e){
    db.exec('ROLLBACK');
    throw Error(code+' '+e.message);
  }
}
// Historical Tencent rows for these two archived codes use shares, not lots.
// Amount / volume is consistent with OHLC without a 100-share multiplier.
db.exec("UPDATE securities SET unit=1 WHERE code IN ('sz000022','sz000043')");
if(!process.argv.includes('--partial')){
  db.exec('CREATE INDEX IF NOT EXISTS idx_bars_day ON bars(trade_date)');
}
db.exec('PRAGMA wal_checkpoint(TRUNCATE); PRAGMA journal_mode=DELETE;');
const stats=db.prepare(`SELECT count(*) AS codes,sum(bar_count>0) AS downloaded,
  sum(bar_count) AS rows,sum(bar_count=2000) AS fullSeries,sum(window_count>0) AS inWindow,
  sum(window_count) AS windowRows,sum(window_count=2000) AS fullWindow,sum(last_date=?) AS onLastDay
  FROM securities`).get(end);
const report={from:days[0],to:end,days:days.length,...stats,bytes:statSync(dbFile).size,
  boards:db.prepare('SELECT board,count(*) AS codes,sum(window_count>0) AS inWindow,sum(window_count) AS rows FROM securities GROUP BY board').all(),
  status:db.prepare('SELECT status,count(*) AS n FROM securities GROUP BY status').all()};
if(!process.argv.includes('--partial')){
  const actual=db.prepare(`SELECT count(*) AS n, sum(trade_date>=?) AS nw,
    sum(h<max(o,c) OR l>min(o,c) OR l<=0) AS badOHLC,
    sum(volume_raw=0) AS zeroVolume,sum(amount_wan IS NULL) AS missingAmount,
    sum(turnover IS NULL) AS missingTurnover, sum(ex_json IS NOT NULL) AS events FROM bars`).get(days[0]);
  assert.equal(actual.n,stats.rows);
  assert.equal(actual.nw,stats.windowRows);
  assert.equal(actual.badOHLC,0);
  assert.equal(db.prepare('PRAGMA quick_check').get().quick_check,'ok');
  const verified=db.prepare(`SELECT count(*) AS n,count(DISTINCT code) AS stocks,
    min(trade_date) AS first,max(trade_date) AS last FROM backtest_daily`).get();
  const dates=db.prepare(`SELECT count(*) AS n FROM trading_days t WHERE EXISTS
    (SELECT 1 FROM backtest_daily b WHERE b.trade_date=t.trade_date)`).get().n;
  assert.equal(dates,days.length);
  report.checks={...actual,quickCheck:'ok'};
  report.backtest={...verified,days:dates};
}
console.log(report);
writeFileSync(file('summary.json'),JSON.stringify(report,null,2));
const stocks=db.prepare('SELECT code,name,board,first_date,last_date,bar_count,window_count,status FROM securities ORDER BY code').all();
const csv=stocks.map(row=>Object.values(row).map(v=>'"'+String(v??'').replaceAll('"','""')+'"').join(','));
writeFileSync(file('coverage.csv'),'\ufeff证券代码,证券简称,板块,首日,末日,全部根数,窗口根数,覆盖状态\r\n'+csv.join('\r\n')+'\r\n');
db.close();
if(report.status.some(r=>!['窗口前结束','末日无记录','完整','部分','empty'].includes(r.status)))process.exitCode=1;
