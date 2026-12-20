import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DEFAULT_PARAMS, buildPlan, screenCandidates } from "../lib/engine.js";
import { strategyParams } from "../lib/strategy.js";
import { settingsKey } from "../lib/execution.js";
import { fromWatchlist } from "../lib/recommendations.js";
import { TradingDatabase } from "../lib/database.js";
import { screenLive } from "../lib/market.js";
import { stock, indexes, tradeDate, quoteRecord } from "./fixtures/strategy-data.mjs";

const config = { ...DEFAULT_PARAMS, topN:3, capital:100000, maxPositionPct:35, cashBufferPct:20 };
const scan = (rows,params={})=>screenCandidates(rows,{params:{board:"cyb",watch_enabled:true,...params}},{tradeDate,indexData:indexes});
const row = (i,pct,turnover)=>({...stock,code:String(300000+i),full_code:"sz"+(300000+i),pct,turnover});
const rows=[row(1,5.96,2.96),row(2,6.22,2.97),row(3,6.01,4),row(4,6,3),row(5,7,2.5)];
const screen=scan(rows),off=scan(rows,{watch_enabled:false});
assert.deepEqual(screen.watchlist.map(s=>[s.code,s.turnoverShortfall,s.pctExcess]),[
  ["300003",0,0.01],["300001",0.04,0],["300002",0.03,0.22],["300005",0.5,1]]);
assert.equal(screen.top.length,1);
assert.equal(screen.top[0].code,"300004");
assert.equal(off.watchlist.length,0);
for(const key of ["rejected","market","top","accepted","evaluated","stats","dataGaps","warnings"])
  assert.deepEqual(screen[key],off[key],key);
assert.equal(settingsKey(config),settingsKey({...config,params:strategyParams({watch_enabled:false,watch_pct_max:8})}));
assert.ok(screen.watchlist.every(s=>s.watchOnly && !s.score && !s.factors && !s.minutes && !s.kline));
assert.equal(scan([rows[0],rows[0]]).watchlist.length,1);
assert.equal(scan([stock,rows[0]]).watchlist.length,0);
assert.equal(scan(rows,{watch_turnover_min:2.99,watch_pct_max:6.1}).watchlist.length,1);
assert.equal(scan(rows,{watch_turnover_min:4,watch_pct_max:5}).watchlist.length,0);
assert.deepEqual(scan(rows,{pct_max:6.5,turnover_min:2.95}).watchlist.map(s=>s.code),["300005"]);
assert.equal(scan(rows,{ifind_enabled:true,ifind_required:true}).watchlist.length,4);
assert.equal(scan(rows,{ifind_enabled:true,ifind_required:true}).stats.ifind.total,1);
for(const invalid of [{watch_turnover_min:101},{watch_pct_max:-1},{watch_enabled:1}])
  assert.throws(()=>strategyParams(invalid));
for(const change of [{turnover:2.49},{pct:7.01},{pct:2.49},{turnover:10.1,pct:6.3},{turnover:null},
  {vol_ratio:1.49},{amplitude:2.99},{float_mv:49e8},{buy_ratio:null},{amount:49999999},{price:23},
  {name:"ST Test"},{suspended:true},{limitUp:true},{full_code:"sh600903"},{quote_time:"20261209143300"}])
  assert.deepEqual(scan([{...rows[0],...change}]).watchlist,[],JSON.stringify(change));

// 只差两项快照条件的观察股不用日 K、分时、iFinD，也不向模拟账本提供可交易的记录。
let quotes=0, financials=0;
const live=await screenLive({...config,params:strategyParams({board:"cyb",watch_enabled:true,ifind_enabled:true})},{
  codes:[stock.full_code],retries:0,
  fetch:async url=>{
    quotes++;
    assert.match(url,/qt\.gtimg\.cn/);
    return {ok:true,arrayBuffer:async()=>new TextEncoder().encode(quoteRecord(stock.full_code,{38:"2.97",32:"6.22"})).buffer};
  },
  ifind:{token:"test",fetch:async()=>{financials++;throw Error("unexpected iFinD request");}},
});
assert.equal(quotes,1);
assert.equal(financials,0);
assert.equal(live.watchlist.length,1);
assert.equal(live.top.length,0);
assert.equal(live.evaluated,0);
assert.deepEqual(live.evidence.deepData,{});
assert.equal(live.stats.ifind.total,0);
for(const scoring_version of ["v1","v2"]){
  const params={...config,params:strategyParams({scoring_version,min_score:0})};
  const plan=buildPlan({picks:screen.watchlist,params,capital:100000,tradeDate});
  assert.equal(plan.allocation.length,0);
  assert.ok(plan.skipped.every(s=>s.reason.includes("仅供观察")));
}
const db=new TradingDatabase(mkdtempSync(join(tmpdir(),"watchlist-test-")));
const run=db.saveRecommendation({...screen,liveScan:true,marketProvider:"tencent",generatedAt:tradeDate+"T06:35:00Z"});
assert.deepEqual(run.watchlist,screen.watchlist);
assert.equal(db.db.prepare("SELECT count(*) n FROM recommendation_stocks").get().n,1);
assert.throws(()=>db.prepareOrder({recommendationId:run.recommendationId,code:stock.code,side:"buy",shares:100},config,
  {tradeDate,price:20}),/不在所选推荐/);
const next=db.saveRecommendation({...scan([stock,rows[3]]),liveScan:true,marketProvider:"tencent",generatedAt:tradeDate+"T06:43:00Z"});
assert.deepEqual(fromWatchlist(next,db.listRecommendations()),[stock.code]);
assert.deepEqual(fromWatchlist(run,db.listRecommendations()),[]);
for(const change of [{board:"main"},{marketProvider:"klineapi"},{tradeDate:"2026-12-09"},{liveScan:false},{watchlist:undefined}])
  assert.deepEqual(fromWatchlist(next,[{...run,...change}]),[]);
assert.deepEqual(fromWatchlist(next,[{...run,watchlist:[],generatedAt:tradeDate+"T06:40:00Z"},run]),[]);
db.close();
console.log("watchlist.test.mjs: 观察阈值、差距排序、零额外取数、榜单转入、归档与建仓隔离通过");
