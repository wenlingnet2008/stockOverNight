import assert from "node:assert/strict";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { candidates as rows, indexes, marketFetch, tradeDate } from "./fixtures/strategy-data.mjs";
import { effectiveConfig, plainConfig } from "../lib/config.js";
import { DEFAULT_PARAMS } from "../lib/engine.js";
import { ENDPOINTS, marketOptions } from "../lib/market.js";
import { apply, Config, inject, name } from "../index.js";


const stateDir = mkdtempSync(join(tmpdir(), "overnight-smoke-"));

assert.equal(name, "overnight-hold");
assert.deepEqual(inject, ["tools", "systemPrompt", "userQuestions"]);

// Config 必须补齐全部默认值，Loader 才能把部分配置交给 apply
const config = Config({ stateDir, topN: 2, capital: 200000, params:{board:"cyb"}, risk:{highFilter:false} });
assert.equal(config.stateDir.get(), stateDir);
assert.equal(config.topN.get(), 2);
assert.equal(config.params.get().pct_min, 3);
assert.equal(config.params.get().top_n, 10);
assert.equal(config.market.get().provider,"tencent");
assert.equal(Config({}).market.get().provider,"tencent","新安装默认腾讯财经");
assert.equal(DEFAULT_PARAMS.market.provider,"tencent");
const freshDefaults = effectiveConfig(Config({}));
assert.deepEqual(freshDefaults.params, DEFAULT_PARAMS.params);
assert.deepEqual(freshDefaults.risk, DEFAULT_PARAMS.risk);
assert.equal(freshDefaults.params.board,"all");
const customFilters = {pct_min:2.5,vr_min:1.5,turnover_max:10,mv_min:50,amp_max:9};
const savedFilters = effectiveConfig(Config({params:customFilters})).params;
for (const [key,value] of Object.entries(customFilters)) assert.equal(savedFilters[key],value);
assert.equal(freshDefaults.params.buy_ratio_min,1.1);
assert.equal(freshDefaults.params.watch_enabled,false);
assert.equal(freshDefaults.params.regime_control,false);
assert.equal(freshDefaults.params.ifind_enabled,false);
assert.equal(freshDefaults.risk.singlePct,0.5);
assert.equal(freshDefaults.risk.portfolioPct,1.2);
assert.equal(freshDefaults.risk.highFilter,true);
const savedProfile = effectiveConfig(Config({params:{board:"cyb",watch_enabled:true,regime_control:true},risk:{singlePct:0.3,portfolioPct:0.8,highFilter:false}}));
assert.equal(savedProfile.params.board,"cyb");
assert.equal(savedProfile.params.watch_enabled,true);
assert.equal(savedProfile.params.regime_control,true);
assert.equal(savedProfile.risk.singlePct,0.3);
assert.equal(savedProfile.risk.portfolioPct,0.8);
assert.equal(savedProfile.risk.highFilter,false);
assert.equal(effectiveConfig({}).market.provider,"tencent");
assert.equal(effectiveConfig({market:{}}).market.provider,"tencent");
assert.equal(marketOptions({}).provider,"tencent");
assert.equal(config.market.get().requestIntervalMs,150);
assert.equal(effectiveConfig({market:{provider:"tencent"}}).market.requestIntervalMs,150,"旧配置沿用 150ms");
assert.deepEqual(marketOptions(effectiveConfig({market:{requestIntervalMs:320}})),{provider:"tencent",requestIntervalMs:320});
assert.equal(effectiveConfig(Config({market:{requestIntervalMs:0}})).market.requestIntervalMs,0);
assert.equal(effectiveConfig(Config({market:{requestIntervalMs:60000}})).market.requestIntervalMs,60000);
for (const requestIntervalMs of [-1,0.5,60001,NaN,Infinity])
  assert.throws(()=>effectiveConfig({market:{requestIntervalMs}}),/请求间隔/);
assert.equal(Config({market:{provider:"klineapi"}}).market.get().provider,"klineapi","用户明确选择KLineAPI时保留");
assert.equal(effectiveConfig({market:{provider:"klineapi"}}).market.provider,"klineapi");

const sections = [];
const tools = new Map();
const ctx = {
  systemPrompt: {
    section(section) {
      sections.push(section);
      return () => {};
    },
  },
  get: () => undefined,
  tools: {
    register(definition) {
      tools.set(definition.name, definition);
      return () => {};
    },
  },
};

apply(ctx, config);

const studyReport=await tools.get("overnight_journal").execute({action:"study",view:"coverage"});
assert.equal(studyReport.summary.selected,0);
assert.equal(studyReport.meta.decision,"14:50");
const studyCsv=await tools.get("overnight_journal").execute({action:"study",view:"segments",format:"csv"});
assert.equal(studyCsv.format,"csv");
assert.match(studyCsv.content,/^type,date,nextDay/);
// 1. 段落与工具注册
assert.equal(sections.length, 1);
assert.equal(sections[0].name, "overnight-hold:method");
assert.ok(sections[0].order > 0);
assert.ok(sections[0].text.includes("隔夜持股"));
assert.deepEqual([...tools.keys()].sort(), [
  "overnight_fetch",
  "overnight_journal",
  "overnight_plan",
  "overnight_screen",
  "overnight_simulation",
  "overnight_strategy",
]);

// 2. 每个工具都要满足注册契约：output.schema + output.render
for (const [toolName, definition] of tools) {
  assert.equal(definition.name, toolName);
  assert.equal(typeof definition.execute, "function");
  assert.ok(definition.description.length > 10);
  assert.ok(definition.output && definition.output.schema, `${toolName} 缺少 output.schema`);
  assert.equal(typeof definition.output.render, "function", `${toolName} 缺少 output.render`);
  const rendered = definition.output.render({}, { ok: true });
  assert.equal(rendered[0].type, "text");
}

const call = (toolName, args) => tools.get(toolName).execute(args);

// 3. 策略自述
const summary = await call("overnight_strategy", {});
assert.equal(summary.plugin, "dsh-overnight-hold");
assert.deepEqual(Object.keys(summary.ifindSetup).sort(), ["canSave","configured","installed","issue","ready","source","version"]);
assert.equal(summary.ifindSetup.ready, summary.ifindSetup.installed && summary.ifindSetup.configured);
assert.ok(sections[0].text.includes("ifindSetup"));
assert.equal(summary.pipeline.length, 5);
assert.equal(summary.config.topN, 2);
assert.equal(summary.scoring.version, "v2");
assert.equal(summary.version, "0.8.13");
assert.equal(summary.scoring.maxScore, 100);
assert.match(summary.scoring.rubric, /s8=15/);
assert.ok(summary.boardPresets?.cyb && summary.boardPresets?.main);
assert.ok(summary.fields.code.includes("代码"));

// 4. 筛选 → 快照落盘
const screen = await call("overnight_screen", { candidates: rows, tradeDate: "2026-12-10", indexData: indexes });
assert.equal(screen.accepted, 3);
assert.equal(screen.top.length, 3);
assert.ok(screen.snapshot.endsWith("2026-12-10.json"));

// 5. 快照 → 计划
const plan = await call("overnight_plan", { tradeDate: "2026-12-10" });
assert.equal(plan.tradeDate, "2026-12-10");
assert.ok(plan.allocation.length > 0);
assert.ok(plan.saved.endsWith("2026-12-10.json"));

// 6. 日志记录、回看、汇总
const recorded = await call("overnight_journal", {
  action: "record",
  entries: [
    { tradeDate: "2026-12-10", code: plan.allocation[0].code, name: plan.allocation[0].name, action: "buy", price: plan.allocation[0].price, shares: plan.allocation[0].shares },
    { tradeDate: "2026-12-11", code: plan.allocation[0].code, name: plan.allocation[0].name, action: "sell", price: plan.allocation[0].price * 1.03, shares: plan.allocation[0].shares },
  ],
});
assert.equal(recorded.recorded, 2);
const listed = await call("overnight_journal", { action: "list", limit: 5 });
assert.equal(listed.total, 2);
const stats = await call("overnight_journal", { action: "stats" });
assert.equal(stats.closedTrades, 1);
assert.equal(stats.winRatePct, 100);
assert.ok(stats.totalRealizedPnl > 0);
const audit = await call("overnight_journal", { action: "audit", refresh: false });
assert.equal(audit.evaluated, 0);
assert.ok(typeof audit.pendingCount === "number" && audit.summary && typeof audit.summary.total === "number");

// 7. 失败路径可读
await assert.rejects(() => call("overnight_screen", { candidates: [] }), /candidates 为空/);
await assert.rejects(
  () => call("overnight_journal", { action: "record", entries: [] }),
  /非空 entries/,
);

console.log("smoke.mjs: 插件加载、六个工具与失败路径全部通过");
// 自动腾讯取数入口，所有请求经fixture替身，验证快照与策略的完整接线。
const originalFetch = globalThis.fetch; globalThis.fetch = marketFetch();
try {
  const fetched = await call("overnight_fetch", { codes: ["300001"] }); assert.equal(fetched.stocks.length, 1);
  assert.equal(Object.hasOwn(tools.get("overnight_fetch").parameters, "backup"), false);
  const minuteUrls = [];
  globalThis.fetch = async (url) => {
    const target = new URL(url);
    const endpoint = target.origin + target.pathname;
    minuteUrls.push(endpoint);
    return { ok: true, json: async () => ({ code: 0, data: { stockCode: "sh603889", fs: { fsType: "d1", fsList: [{ date: "20261214", pointList: [
      { tm: "0930", pix: "7.19", vol: "1577", amt: "1133863.00" },
      { tm: "1500", pix: "7.47", vol: "354216", amt: "262477934.95" },
      { tm: "1530", pix: "7.47", vol: "354247", amt: "262501093.75" } ] }] } } }) };
  };
  const backupMinutes = await call("overnight_fetch", { action: "minutes", code: "603889" });
  assert.deepEqual(minuteUrls, [ENDPOINTS.minutes]);
  assert.equal(backupMinutes.code, "603889");
  assert.equal(backupMinutes.minutes.points.length, 3);
  assert.equal(backupMinutes.minute_fallbacks, undefined, "优选接口成功不报告回退");
  globalThis.fetch = marketFetch();
  const automatic = await call("overnight_screen", { codes: ["300001"], tradeDate });
  assert.equal(automatic.top[0].score, 100); assert.ok(automatic.quoteSnapshotFile); assert.ok(automatic.snapshot);
  assert.equal(automatic.quoteSnapshot, undefined, "完整快照通过文件路径返回，避免重复巨量工具输出");
  await assert.rejects(() => call("overnight_screen", { tradeDate: "../bad" }), /tradeDate/);
  await assert.rejects(() => call("overnight_plan", { tradeDate: "2026-12-09" }), /没有可用/);
  const empty = await call("overnight_plan", { picks: [], tradeDate, persist: false }); assert.equal(empty.allocation.length, 0);
} finally { globalThis.fetch = originalFetch; }
console.log("smoke.mjs: 腾讯取数、原始快照保存、离线/自动筛选与空仓计划通过");

// 真实Host只投影volatile字段：缺少标记会导致整个配置命名空间不可用。
for (const key of ["market", "capital", "topN", "maxPositionPct", "cashBufferPct", "params", "plan", "fees"]) assert.equal((Config.dict ?? Config.meta.dict)[key].meta.volatile, true, key);
assert.equal((Config.dict ?? Config.meta.dict).stateDir.meta.volatile, true, "工作台需通过配置投影定位状态目录，界面不提供编辑控件");
config.params[Symbol.for("cosmokit.volatile.write")]({ ...config.params.get(), pct_min: 5.5 });
assert.equal((await call("overnight_strategy", {})).config.params.pct_min, 5.5);
const changedScreen = await call("overnight_screen", { candidates: rows, indexData: indexes, tradeDate, persist: false });
assert.equal(changedScreen.accepted, 1, "参数修改应立即影响已注册工具，而无需重挂插件");
config.capital[Symbol.for("cosmokit.volatile.write")](150000);
assert.equal((await call("overnight_plan", { picks: [{ code: "300002", price: 20 }], tradeDate, persist: false })).capital, 150000);
assert.equal(effectiveConfig(config).params.pct_min, 5.5);
console.log("smoke.mjs: volatile配置投影与运行中参数热更新通过");

// 回归真实 Volatile 形态：没有watch()，金额仍须解包为有效正数。
assert.equal(config.capital.watch, undefined);
assert.equal(effectiveConfig(config).capital, 150000);
assert.equal(plainConfig(config).topN, 2);
assert.equal(plainConfig(config).params.top_n, 10);
const invalidCapital = { ...config, capital: { get: () => 0, [Symbol.for("cosmokit.volatile.write")]: () => {} } };
assert.throws(() => effectiveConfig(invalidCapital), /capital 必须是正数/, "真实无效资金仍然应拒绝");
console.log("smoke.mjs: 真实Volatile协议无watch，资金解包与无效资金回归通过");

const sim = tools.get("overnight_simulation");
config.market[Symbol.for("cosmokit.volatile.write")]({provider:"tencent",requestIntervalMs:320});
assert.equal((await call("overnight_strategy",{})).config.market.requestIntervalMs,320,"运行中修改请求间隔立即投影");
config.market[Symbol.for("cosmokit.volatile.write")]({provider:"klineapi"});
assert.equal((await call("overnight_strategy",{})).config.market.provider,"klineapi","运行中切换无需重挂工具");
assert.throws(()=>effectiveConfig({...config,market:{provider:"unknown"}}),/行情接口/);
assert.deepEqual(sim.parameters.action.enum, ["account","prepare","review","confirm","cancel"]);
assert.equal((await call("overnight_simulation", { action: "account" })).simulation, true);
await assert.rejects(() => call("overnight_simulation", { action: "confirm", orderId: "anything" }), /会话工具调用/);
assert.equal(sim.parameters.confirmationToken,undefined);assert.equal(sim.parameters.userConfirmed,undefined);
console.log("smoke.mjs: 模拟工具提供chat确认且不接受模型自填确认凭证通过");
