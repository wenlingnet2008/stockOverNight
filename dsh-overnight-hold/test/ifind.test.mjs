import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { DEFAULT_PARAMS, buildPlan, screenCandidates } from "../lib/engine.js";
import { capture, evidenceFor } from "../lib/archive.js";
import { settingsKey } from "../lib/execution.js";
import { strategyParams } from "../lib/strategy.js";
import { screenLive } from "../lib/market.js";
import { loadIfind, parseIfindReports } from "../lib/ifind.js";
import { stock, indexes, tradeDate, marketFetch } from "./fixtures/strategy-data.mjs";

const config = { ...DEFAULT_PARAMS, risk:{...DEFAULT_PARAMS.risk,highFilter:false}, capital:100000, topN:3, maxPositionPct:35, cashBufferPct:20 };
const enabled = strategyParams({ ifind_enabled:true });
const required = { ...enabled, ifind_required:true };
const off = { ...required, ifind_enabled:false };
const v1 = { ...required, scoring_version:"v1" };
const legacy = Object.fromEntries(Object.entries(config.params).filter(([key])=>!key.startsWith("ifind_")));
assert.equal(settingsKey({...config,params:legacy}), settingsKey({...config,params:off}));
assert.notEqual(settingsKey(config), settingsKey({...config,params:enabled}));
for (const p of [{ifind_bonus:101},{ifind_bonus:2.5},{ifind_required:"yes"},{ifind_enabled:1}])
  assert.throws(()=>strategyParams(p),/ifind/);
const report = { period:"2026-09-30", disclosed:"2026-10-29", profit:2e8, cashFlow:100000, revenueYoY:0, profitYoY:1.25 };
const screen = (params, rows, topN=10) => screenCandidates(rows, {params}, {tradeDate, indexData:indexes, topN});
const at = (patch, params=enabled) => screen(params,[{...stock, ifind:{...report,...patch}}]).top[0];
const factor = pick => pick.factors.ifind_fundamentals;
const hit = at({}), miss = at({profitYoY:-90.91,revenueYoY:-7.85}), unknown = at({cashFlow:null});
assert.equal(factor(hit).value, "支持买入");
assert.equal(factor(hit).awarded, 5);
assert.equal(hit.rank_score, hit.score+5);
assert.equal(hit.ifind, undefined);
assert.equal(factor(at({profitYoY:0})).pass, true);
assert.match(factor(miss).desc, /营收同比 -7.85%.*归母净利润同比 -90.91%/);
for (const patch of [{profit:0},{profit:-1},{cashFlow:0},{cashFlow:-1},{profitYoY:-1},{revenueYoY:-1}]) {
  const pick = at(patch);
  assert.equal(factor(pick).pass,false);
  assert.equal(pick.rank_score,hit.score);
}
for (const patch of [{cashFlow:null},{profit:"1"},{revenueYoY:Infinity},{period:"2026-06-30"},{period:"2026-09-29"},
  {disclosed:tradeDate},{disclosed:"2026-12-11"},{disclosed:"2026-09-30"},{disclosed:"2026-13-03"},{error:"private"}]) {
  const f = factor(at(patch));
  assert.equal(f.pass,null);
  assert.equal(f.awarded,0);
  assert.doesNotMatch(f.desc,/private/);
}
assert.equal(factor(at({},off)),undefined);
assert.equal(factor(at({},v1)),undefined);
const rows = [stock, {...stock,code:"300002",full_code:"sz300002",ifind:report},
  {...stock,code:"300003",full_code:"sz300003",ifind:{...report,profit:0}}];
assert.equal(screen(off,rows,1).top[0].code,"300001");
assert.equal(screen(enabled,rows,1).top[0].code,"300002");
assert.equal(screen({...enabled,ifind_bonus:0},rows,1).top[0].code,"300001");
const filtered = screen(required,rows);
assert.deepEqual(filtered.stats.ifind,{total:3,hits:1,misses:1,unknown:1,required:true});
assert.deepEqual(filtered.top.map(s=>s.code),["300002"]);
assert.deepEqual(filtered.rejected.map(p=>p.ifind.value).sort(),["不支持买入","未评估"].sort());
assert.ok(filtered.warnings.some(line=>line.includes("1/3")));
const plan = (pick, params) => buildPlan({picks:[pick],params:{...config,params},capital:config.capital,tradeDate});
assert.equal(plan(hit,required).allocation.length,1);
assert.equal(plan({...hit,score:69},enabled).allocation.length,0);
for (const pick of [miss,unknown,at({},off)]) {
  assert.deepEqual(plan(pick,enabled).allocation,plan(hit,enabled).allocation);
  assert.match(plan(pick,required).skipped[0].reason,/iFinD/);
}
function answer(symbols) {
  return [
    "|证券代码|定期报告最新报告期|定期报告实际披露日期|定期报告预计披露日期|",
    "|---|---|---|---|",
    ...symbols.map(s=>"|"+s+"|20260930|2026-10-29|2026-10-30|"),"",
    "|证券代码|归属于母公司所有者的净利润（单位：亿元）|营业收入(同比增长率)（单位：%）|归属母公司股东的净利润(同比增长率)（单位：%）|经营活动产生的现金流量净额（单位：万元）|单季度归母净利润（单位：亿元）|",
    ...symbols.toReversed().map(s=>"|"+s+"|2|0%|1.25|"+(s.endsWith(".SH")?"-1,000":"10")+"|-9|"),
  ].join("\n");
}
const sample = answer(["300001.SZ","600903.SH"]);
const parse = text=>parseIfindReports(text,["sz300001","sh600903","sh300001"]);
assert.deepEqual(parse(sample).get("sz300001"),report);
assert.equal(parse(sample).get("sh600903").cashFlow,-1e7);
assert.equal(parse(sample).get("sh300001").error,"format");
for (const invalid of [sample.replaceAll("1.25","--"),sample.replaceAll("单位：万元","单位：手"),
  sample+"\n|证券代码|报告期|\n|300001.SZ|2026-06-30|",sample.replaceAll("实际披露日期","预计披露日期")])
  assert.equal(parse(invalid).get("sz300001").error,"format");

// 冻结行情日，限速使用不受影响的单调时钟。模拟两个同时扫描的窗口和首次 429。
const NativeDate=Date;
globalThis.Date=class extends NativeDate {
  constructor(...args) { super(...(args.length ? args : [tradeDate+"T06:33:09Z"])); }
};
const token = "fixture-only-ifind", starts = [], groups = [];
let active = 0, peak = 0;
async function mock(url, init) {
  starts.push(performance.now());
  peak=Math.max(peak,++active);
  try {
    assert.equal(new URL(url).host,"api-mcp.51ifind.com:8643");
    assert.equal(init.headers.Authorization,token);
    if (starts.length === 1) return new Response(null,{status:429});
    const {id,method,params} = JSON.parse(init.body);
    const response = result=>Response.json({jsonrpc:"2.0",id,result},{headers:{"mcp-session-id":"demo"}});
    if (method === "initialize") return response({});
    assert.equal(init.headers["Mcp-Session-Id"],"demo");
    if (method === "notifications/initialized") return new Response(null,{status:202});
    assert.equal(params.name,"get_stock_financials");
    const symbols=params.arguments.query.match(/\d{6}\.(?:SH|SZ)/g);
    groups.push(symbols.length);
    await sleep(1100);
    return response({content:[{text:JSON.stringify({code:1,data:{answer:answer(symbols)}})}]});
  } finally { active--; }
}
const options = {ifind:{token,fetch:mock}};
for(const p of [off,v1,config.params]) assert.equal((await loadIfind([stock],p,options)).size,0);
assert.equal((await loadIfind([stock],enabled,{...options,tradeDate:"2026-12-09"})).get(stock.full_code).error,"history");
assert.equal((await loadIfind([{...stock,quote_time:""}],enabled,options)).get(stock.full_code).error,"history");
assert.equal((await loadIfind([stock],enabled,{ifind:{token:"",fetch:mock}})).get(stock.full_code).error,"config");
assert.equal(starts.length,0);
const batch = offset=>Array.from({length:6},(_,i)=>({...stock,full_code:"sz"+(300001+offset+i)}));
const scans=await Promise.all([0,6].map(n=>loadIfind(batch(n),enabled,options)));
for(const results of scans) {
  assert.equal(results.size,6);
  for(const r of results.values()) assert.deepEqual(r,report);
}
assert.equal(peak,2);
assert.deepEqual(groups.sort(),[1,1,5,5]);
assert.equal(starts.length,9); // 两次握手、两次通知、四次查询、一次重试
assert.ok(starts[1]-starts[0]>=1490);
for(let i=2;i<starts.length;i++) assert.ok(starts[i]-starts[i-2]>=1000,JSON.stringify(starts));
const live=await screenLive({...config,params:required},{...options,fetch:marketFetch(),codes:[stock.full_code],retries:0});
assert.equal(starts.length,9,"同日复用缓存");
assert.equal(factor(live.top[0]).pass,true);
assert.ok(!JSON.stringify(live).includes(token));
const dir=mkdtempSync(join(tmpdir(),"ifind-archive-"));
const saved=capture(dir,live,{...config,params:required},true);
const archive=evidenceFor(dir,saved);
assert.ok(!JSON.stringify(archive).includes(token));
const replay=screenCandidates(archive.stocks,archive.config,{tradeDate,deepData:archive.deepData,indexData:archive.indexes});
assert.deepEqual(factor(replay.top[0]),factor(live.top[0]));
const broken=await loadIfind([stock],enabled,{ifind:{token:token+"2",fetch:async()=>{throw Error(token);}}});
assert.deepEqual(broken.get(stock.full_code),{error:"network"});
globalThis.Date=NativeDate;
console.log("ifind.test.mjs: 开关、必选、财报口径、归档与缓存通过。两轮并行含重试共 "+starts.length+" 次，峰值 "+peak+"，任意一秒最多两次");
