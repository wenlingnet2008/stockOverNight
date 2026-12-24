import {DatabaseSync} from 'node:sqlite';
import {readFileSync,mkdirSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {join} from 'node:path';
export const root=fileURLToPath(new URL('../../../',import.meta.url));
export const cache=join(root,'.overnight-hold/klineapi-1m-2026H2');
export const output=join(root,'outputs/replay-1m-2026H2-tail15');
mkdirSync(cache,{recursive:true});
export const db=new DatabaseSync(join(root,'.overnight-hold/history/2026-12-23/daily.sqlite'),{readOnly:true});
export const days=db.prepare("select trade_date from trading_days where trade_date between '2026-07-01' and '2026-12-23' order by trade_date").all().map(r=>r.trade_date);
export const signals=days.slice(0,-1);
export const pool=new Map(signals.map(d=>[d,new Map()]));
const file=join(root,'outputs/coarse-2024-01-01-2026-12-23/逐日入围明细.csv');
for(const line of readFileSync(file,'utf8').trim().split(/\r?\n/).slice(1)){
  const [d,code,name,,passed]=line.slice(1,-1).split('","');
  if(pool.has(d)&&passed==='是'&&/^(sh|sz)\d{6}$/.test(code))pool.get(d).set(code,name);
}
export const times=Array.from({length:240},(_,i)=>{
  const m=571+i+(i>=120?90:0);
  return String(Math.floor(m/60)*100+m%60).padStart(4,'0');
});
export function openMinutes(readOnly=true){
  const con=new DatabaseSync(join(cache,'minute.sqlite'),{readOnly});
  if(!readOnly)con.exec(`PRAGMA journal_mode=WAL; PRAGMA synchronous=NORMAL;
    CREATE TABLE IF NOT EXISTS minutes(code TEXT,d TEXT,n INTEGER,content BLOB,PRIMARY KEY(code,d)) WITHOUT ROWID;
    CREATE TABLE IF NOT EXISTS attempts(ts INTEGER PRIMARY KEY,code TEXT,first TEXT,last TEXT,state TEXT);`);
  return con;
}
