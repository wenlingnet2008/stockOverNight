import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { batch } from "./v22-fixtures.mjs";
import { capture } from "../lib/archive.js";
import { inspectBatch } from "../lib/study-selection.js";
import { evaluateToi, toiPenalty } from "../lib/toi.js";
import { previousTradingDays } from "../lib/trading-calendar.js";
import { buildPlan, DEFAULT_PARAMS, screenCandidates } from "../lib/engine.js";
import { settingsKey } from "../lib/execution.js";
import { preloadStudyHistory, screenLive } from "../lib/market-tencent.js";
import { marketFetch, indexes, stock, tradeDate } from "./fixtures/strategy-data.mjs";

const days = previousTradingDays(tradeDate,21).reverse();
const history = Object.fromEntries(days.map((date,i) => [date,{
  o:i >= 17 ? 10+(i-16)/10 : 10, c:10, v:100,
  ...(i >= 17 ? {auction:(i-16)*100,total:10000} : {}),
}]));
const get = overrides => evaluateToi({...history,...overrides},tradeDate);
const low = get();
assert.equal(low.eventCount,4);
assert.ok(low.value < -0.999);
assert.equal(low.penalty,5);
assert.equal(toiPenalty(-0.5),0);
assert.equal(toiPenalty(-0.50000001),5);
assert.equal(toiPenalty(null),0);
assert.deepEqual(get({[tradeDate]:{}, "2026-12-11":{}}),low);
assert.match(get({[days[0]]:undefined}).reason,/前收/);
assert.match(get({[days[1]]:{...history[days[1]],v:0}}).reason,/停牌/);
assert.match(get({[days[17]]:{...history[days[17]],o:10}}).reason,/事件不足/);
assert.equal(get({[days[17]]:{...history[days[17]],o:11,c:12.10}}).events.some(e=>e.date===days[17]),false);
assert.match(get({[days[17]]:{...history[days[17]],total:null}}).reason,/成交量缺失/);
assert.match(get({[days[17]]:{...history[days[17]],ex:{}}}).reason,/除权/);
const cash = {cqr:days[17],FHcontent:"10派0.15元",fh_sh:"0.15"};
assert.equal(get({[days[17]]:{...history[days[17]],ex:cash}}).events[0].spread,1010/999-1000/1010);
const changeVolume = f => get(Object.fromEntries(days.slice(-4).map((d,i)=>[d,{...history[d],auction:f(i)}])));
assert.match(changeVolume(()=>200).reason,/方差/);
assert.ok(changeVolume(i=>500-i*100).value>0.99);
assert.equal(changeVolume(i=>500-i*100).penalty,0);

const params = {...DEFAULT_PARAMS, capital:100000, topN:3, maxPositionPct:35, cashBufferPct:20,
  params:{...DEFAULT_PARAMS.params,min_score:97},risk:{...DEFAULT_PARAMS.risk,highFilter:false}};
const off = {...params,params:{...params.params,toi_enabled:false}};
const v1 = {...params,params:{...params.params,scoring_version:"v1"}};
assert.notEqual(settingsKey(params),settingsKey(off));
// 未带开关的旧批次按当时的原分复核。
const dir=mkdtempSync(join(tmpdir(),"overnight-toi-"));
const legacy=structuredClone(off);
delete legacy.params.toi_enabled;
assert.equal(settingsKey(legacy),settingsKey(off));
const archived=batch({setup:off});
delete archived.paramsSnapshot.params.toi_enabled;
const saved=capture(dir,archived,legacy,true,{studyOnly:true});
assert.ok(inspectBatch(dir,saved,"14:50").poolSize>0);
const code=stock.full_code;
const options={tradeDate,indexData:indexes,history:{provider:"tencent",closes:new Map([[code,
  new Map([[days.at(-1),{closeCents:1200,limitCents:1200}]])]])}};
const sample={...stock,toiHistory:history};
const run = config => screenCandidates([sample],config,options).top[0];
const a=run(params), b=run(off);
assert.equal(a.raw_score,100);
assert.equal(a.score,95);
assert.equal(a.quant_score,a.score);
assert.equal(a.factor_bonus,5);
assert.equal(a.rank_score,100);
assert.equal(b.score,100);
assert.equal(b.toi,undefined);
assert.equal(run(v1).toi,undefined);
assert.equal(a.toiHistory,undefined);
const plan=(picks,config)=>buildPlan({picks,params:config,capital:100000,tradeDate});
assert.match(plan([a],params).skipped[0].reason,/低 TOI 扣 5 分.*95 分低于.*97 分/);
assert.equal(plan([b],off).allocation.length,1);
const other={...stock,code:"300002",full_code:"sz300002",toi:-1};
const ranked=screenCandidates([sample,other],params,{tradeDate,indexData:indexes});
assert.equal(ranked.top[0].code,other.code);
assert.equal(ranked.top[0].score,100);
assert.deepEqual(ranked.stats.toi,{total:2,evaluated:1,penalized:1,unknown:1});

// 真实请求路径的合成日线和 241 个分钟点。非事件日无分钟数据，选股日不归档。
const raw=days.map(d=>[d,history[d].o,10,history[d].o,10,100]);
raw.push([tradeDate,11,10,11,10,100]);
const lines=days.slice(-4).flatMap(d=>Array.from({length:241},(_,i)=>{
  const m=570+i+(i>120?90:0);
  const stamp=d.replaceAll("-","")+String(Math.floor(m/60)*100+m%60).padStart(4,"0");
  const price=i===0?history[d].o:10;
  const volume=i===0?history[d].auction:i===240?10000-history[d].auction:0;
  return [stamp,price,price,price,price,volume,price*volume].join(",");
}));
let requests=0, data=lines.join(";");
const normal=marketFetch();
const fetch=async url=>{
  if(url.includes("fqkline") && url.endsWith(",")) return Response.json({data:{[code]:{day:raw}}});
  if(url.includes("/60/last5302.js")) {
    requests++;
    return data ? new Response("quotebridge_v6_line_hs_300001_60_last5302("+JSON.stringify({data})+")")
      : new Response("",{status:503});
  }
  return normal(url);
};
const live={fetch,codes:[code],requestIntervalMs:0,retries:0};
const studyHistory=await preloadStudyHistory(params,tradeDate,live);
const screen=await screenLive(params,{...live,studyHistory});
assert.deepEqual(screen.top[0].toi,low);
assert.equal(screen.evidence.deepData[code].toiHistory[tradeDate],undefined);
const replay=screenCandidates(screen.quoteSnapshot,params,{tradeDate,deepData:screen.evidence.deepData,indexData:screen.evidence.indexes});
assert.deepEqual(replay.top[0].toi,low);
await screenLive(off,live);
await screenLive(v1,live);
assert.equal(requests,1);
data=lines.slice(1).join(";");
assert.match((await screenLive(params,live)).top[0].toi.reason,/分时不完整/);
data=lines.join(";").replace(",100,1010;",",100,1100;");
assert.match((await screenLive(params,live)).top[0].toi.reason,/量价不符/);
data=null;
const unavailable=await screenLive(params,live);
assert.match(unavailable.top[0].toi.reason,/获取失败/);
assert.equal(unavailable.top[0].score,100);
console.log("toi.test.mjs: TOI 事件、阈值、前收、缺失、基础分、建仓、预取及回放通过");
