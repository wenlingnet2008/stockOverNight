import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DEFAULT_PARAMS, buildPlan, screenCandidates } from "../lib/engine.js";
import { strategyParams } from "../lib/strategy.js";
import { previousTradingDays } from "../lib/trading-calendar.js";
import { historyLoader, parseClosingData, storeClosingData, archiveClosingQuotes } from "../lib/close-history.js";
import { tencentDailyCloses, parseKline, screenLive } from "../lib/market-tencent.js";
import { withDatabase } from "../lib/database.js";
import { summarizeOutcomes } from "../lib/audit.js";
import { stock, indexes, tradeDate, marketFetch } from "./fixtures/strategy-data.mjs";

const provider = "tencent", code = stock.full_code;
const days = previousTradingDays(tradeDate, 26);
assert.equal(days[0], "2026-12-09");
assert.deepEqual(previousTradingDays("2026-10-09", 2), ["2026-10-08", "2026-09-30"]);
assert.deepEqual(previousTradingDays("2026-02-24", 1), ["2026-02-13"]);
const row = (date, close = 12) => ({ code, date, close, limit_up: 12 });
const records = days.slice(0,20).map(d => row(d, 11.99));
const input = records => ({ provider, records });
const screen = (rows, p = {}, stocks = [stock]) => screenCandidates(stocks, {params:p}, {
  tradeDate, indexData:indexes, history: parseClosingData(input(rows),provider),
});
const at = (i, p) => screen(records.map((r,j) => i.includes(j) ? row(r.date) : r),p).top[0];
const hit = at([0,19]), miss = at([]), unknown = screen([row(days[0],11.99)]).top[0];
assert.equal(hit.factors.limit_up_gene.count,2);
assert.equal(hit.factors.limit_up_gene.lastDate,days[0]);
assert.equal(hit.factor_bonus,5);
assert.equal(hit.score,100);
assert.equal(hit.rank_score,105);
assert.equal(hit.passed_count,8);
assert.equal(miss.factors.limit_up_gene.pass,false);
assert.equal(unknown.factors.limit_up_gene.pass,null);
assert.deepEqual(unknown.missingFactors,miss.missingFactors);
assert.equal(screen([...records,row(days[20]),row(tradeDate),row('2026-12-11')]).top[0].factor_bonus,0);
assert.equal(at([19]).factor_bonus,5);
assert.equal(at([19],{limit_up_days:19}).factor_bonus,0);
assert.equal(at([0],{limit_up_bonus:9}).rank_score,109);
assert.deepEqual(at([0],{limit_up_enabled:false,limit_up_required:true}).factors,{});
assert.equal(screen(records,{limit_up_required:true}).accepted,0);
assert.equal(screen([row(days[0],11)],{limit_up_required:true}).accepted,0);
assert.equal(screen([row(days[0])],{limit_up_required:true}).accepted,1);
for (const p of [{limit_up_days:121},{limit_up_days:0},{limit_up_days:2.5},{limit_up_bonus:101},{limit_up_enabled:1}])
  assert.throws(()=>strategyParams(p),/limit_up/);
const second = {...stock,code:"300002",full_code:"sz300002"};
const ranked = (p) => screen([row(days[0])],p,[second,{...stock,buy_ratio:1.3}]).top;
assert.equal(ranked({})[0].code,stock.code);
assert.equal(ranked({limit_up_bonus:2})[0].code,second.code);
assert.equal(ranked({limit_up_enabled:false})[0].code,second.code);
const params = {...DEFAULT_PARAMS,risk:{...DEFAULT_PARAMS.risk,singlePct:0.3,portfolioPct:0.8,highFilter:false},params:{...DEFAULT_PARAMS.params,regime_control:true},topN:2,capital:100000,maxPositionPct:35,cashBufferPct:20};
const plan = picks => buildPlan({picks,params,capital:params.capital,tradeDate});
assert.equal(plan([{...hit,score:69,rank_score:74}]).allocation.length,0);
assert.deepEqual(plan([miss]).allocation,plan([hit]).allocation);
assert.deepEqual(plan([unknown]).allocation,plan([hit]).allocation);

// 连板风险只取固定五日窗口。因子开关、排名窗口和评分版本不改变证据。
const invalidHistory={provider,closes:new Map([[code,new Map([[days[0],{}],[days[1],{closeCents:0,limitCents:0}]])]])};
const invalid=screenCandidates([stock],{params:{}},{tradeDate,indexData:indexes,history:invalidHistory}).top[0];
assert.equal(invalid.tail.limitUpCoverage,0);
assert.equal(invalid.factors.limit_up_gene.pass,null);
assert.equal(unknown.tail.consecutive,null);
assert.equal(unknown.tail.limitUpCoverage,1);
assert.equal(at([0,2]).tail.consecutive,false);
assert.equal(at([4,5]).tail.consecutive,false);
assert.equal(screen([row(days[3]),row(days[4])]).top[0].tail.consecutive,true);
assert.deepEqual(screen([row(days[1],11.99)],{limit_up_required:true}).stats.limitUp,
  {days:20,total:1,complete:0,hits:0,unknown:1});
assert.deepEqual(screen([row(days[1])]).stats.limitUp,{days:20,total:1,complete:0,hits:1,unknown:0});
const adjusted = {...stock,kline:stock.kline.map(b=>({...b,open:b.open+1.5,close:b.close+1.5,high:b.high+1.5,low:b.low+1.5}))};
for(const change of [{},{limit_up_enabled:false},{limit_up_days:1},{scoring_version:"v1"}]){
  const pair=screen(records.map((r,i)=>[2,3].includes(i)?row(r.date):r),change,[adjusted]).top[0];
  assert.deepEqual(pair.tail.limitUpDays,[days[2],days[3]]);
  assert.equal(pair.tail.consecutive,true);
  assert.equal(pair.tail.limitUpCoverage,5);
  assert.deepEqual(pair.risk.notes,["近5日有连板"]);
  assert.equal(pair.risk.gap,5);
  const estimate=buildPlan({picks:[pair],params:{...params,params:strategyParams({regime_control:true,...change})},capital:100000,tradeDate,marketRegime:{level:"weak",budgetScale:0.35}});
  assert.equal(estimate.allocation[0].shares,200);
  assert.equal(estimate.allocation[0].stressGap,5);
}
const bars = days.slice().reverse().map(date => ({ date, close:10, high:10, volume:100 }));
const candidate = (patch, s = stock) => tencentDailyCloses(s, [...bars.slice(0,-1),{...bars.at(-1),...patch}],tradeDate).get(days[0]);
assert.equal(candidate({close:12,high:12}).limitCents,1200);
assert.equal(candidate({close:11.99,high:12}).closeCents,1199);
assert.equal(candidate({close:12,high:12,corporateAction:true}),undefined);
assert.equal(candidate({close:12,high:12},{...stock,isST:true}),undefined);
assert.equal(candidate({close:12,high:12.01}),undefined);
assert.equal(candidate({close:12,high:12,volume:0}),undefined);
assert.equal(candidate({close:12,high:12},{full_code:'sh688001'}).limitCents,1200);
assert.equal(candidate({close:11,high:11},{full_code:'sh600001'}).limitCents,1100);
assert.equal(tencentDailyCloses(stock, bars.slice(-5),tradeDate).size,0);
assert.equal(tencentDailyCloses(stock, [...bars.slice(0,-2),bars.at(-1)],tradeDate).has(days[0]),false);
assert.throws(()=>parseKline({data:{[code]:{qfqday:[]}}},code,true),/不复权/);
const dayRows = bars.map(b => [b.date,10,10,10,10,100]);
dayRows.at(-1)[2]=dayRows.at(-1)[3]=12;
const rawDays = {data:{[code]:{day:dayRows}}};
const calls = [];
const regular = marketFetch();
const fetch = async url => {
  if (url.includes("fqkline") && url.endsWith(",")) {
    calls.push(url);
    return {ok:true,json:async()=>rawDays,text:async()=>JSON.stringify(rawDays)};
  }
  return regular(url);
};
const run = p => screenLive({...params,params:{...params.params,...p}}, {codes:[code],fetch,retries:0});
const live = await run({});
assert.equal(live.top[0].rank_score,105);
assert.equal(live.top[0].factors.limit_up_gene.checkedDays,20);
assert.equal(live.top[0].factors.limit_up_gene.evidence[0].origin,"tencent-day");
dayRows.at(-1).push({cqr:days[0]});
assert.equal((await run({})).top[0].factors.limit_up_gene.pass,null);
await run({limit_up_days:120});
assert.ok(calls.at(-1).endsWith(",126,"));
await run({limit_up_enabled:false});
assert.ok(calls.at(-1).endsWith(",22,"), "TOI 保留前收、20 日窗口及当日");
await run({limit_up_enabled:false,toi_enabled:false});
await run({scoring_version:"v1"});
assert.equal(calls.length,6);
assert.ok(calls.slice(-2).every(url=>url.endsWith(",20,")), "关闭因子和 V1 仍须独立采集连板证据");

const dir = mkdtempSync(join(tmpdir(),"overnight-closes-"));
const load = () => historyLoader(dir,provider)([stock]).closes.get(code);
const store = data => withDatabase(dir,db=>storeClosingData(db,data,provider));
assert.equal(load(),undefined);
assert.equal(store(input(records)).saved,20);
assert.equal(store(input(records)).duplicates,20);
assert.equal(load().size,20);
assert.equal(historyLoader(dir,"klineapi")([stock]).closes.size,0);
assert.throws(()=>store({...input(records),provider:"klineapi"}),/provider/);
assert.throws(()=>store(input([row(days[21]),row(days[0])])),/冲突/);
assert.equal(load().size,20);
assert.equal(store(input([{...row(days[20]),quote_time:"20261210142200"},{...row(days[20]),suspended:true},
 {...row(days[21]),adjusted:true},{...row(days[22]),limit_up:0}])).skipped,4);
const date = days[21], quote = {...stock,price:12,limit_up:12,quote_time:date.replaceAll("-","")+"150005"};
const result = {quoteSnapshot:[quote],warnings:[],tradeDate:date,marketProvider:provider};
archiveClosingQuotes(dir,result);
assert.equal(result.closingArchive.saved,1);
assert.equal(load().get(date).closeCents,1200);
assert.equal(store(input([row("2026-12-06")])).skipped,1);
assert.throws(()=>store({provider,calendar:{year:2027,sessions:["2027-01-04"]}}),/完整年度/);
const summary = summarizeOutcomes([hit,miss,unknown,at([0],{limit_up_days:5}),{}].map((p,i)=>({...p,openPct:2-i})));
assert.equal(summary.byFactor.length,2);
assert.equal(summary.byFactor[0].hit.count,1);
assert.equal(summary.byFactor[0].miss.count,1);
assert.equal(summary.byFactor[0].unknownCount,1);
assert.equal(summary.byFactor[0].liftOpenPct,1);
console.log("factors.test.mjs: 腾讯不复权日 K、封板边界、排名与建仓隔离、同源归档及归因通过");
