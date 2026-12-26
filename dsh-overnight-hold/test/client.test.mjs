import {liveRun} from "./fixtures/live.mjs";
import {planFor} from "../lib/execution.js";
/** 工作台真实数据读取、首页/设置导航、历史选择与设置保存契约。 */
import assert from "node:assert/strict";
import { readFileSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DEFAULT_PARAMS, screenCandidates, buildPlan } from "../lib/engine.js";
import { stock, indexes } from "./fixtures/strategy-data.mjs";
import { withDatabase } from "../lib/database.js";
import { recommendationSummary, archiveRecommendation, archiveRecommendationPlan } from "../lib/recommendations.js";
const NativeDate=Date;
globalThis.Date=class extends NativeDate { constructor(...args){super(...(args.length?args:["2026-12-11T06:40:00.000Z"]));} static now(){return NativeDate.parse("2026-12-11T06:40:00.000Z");} };
const hookState = new Map(); let hookPath = "root", hookIndex = 0;
const React = {
  createElement(type, props, ...children) { return { type, props: { ...(props ?? {}), children: children.flat() }, children: children.flat() }; },
  useState(initial) { const key = hookPath + ":" + hookIndex++; if (!hookState.has(key)) hookState.set(key, typeof initial === "function" ? initial() : initial);
    return [hookState.get(key), (next) => hookState.set(key, typeof next === "function" ? next(hookState.get(key)) : next)]; },
  useEffect() {}, useMemo(fn) { return fn(); },
};
let plugin;
globalThis.window = { __ModuleLoader__: { load(def) { plugin = def.factory((id) => { assert.equal(id, "react"); return React; }); } } };
await import(new URL("../client.js", import.meta.url).href + "?test=" + Date.now());
assert.deepEqual(plugin.inject, ["slots", "locale", "layout", "configForms", "sessions", "uiSession", "connection"]);
const config = { ...DEFAULT_PARAMS, risk:{...DEFAULT_PARAMS.risk,highFilter:false}, params:{...DEFAULT_PARAMS.params,watch_enabled:true}, stateDir: ".overnight-hold", capital: 100000, topN: 3, maxPositionPct: 35, cashBufferPct: 20 };
const dir = mkdtempSync(join(tmpdir(), "overnight-client-"));
const otherDir = mkdtempSync(join(tmpdir(), "overnight-client-other-"));
archiveRecommendation(otherDir, { ...screenCandidates([{ ...stock, name: "Other workspace pick" }], config, { tradeDate: "2026-12-11", indexData: indexes }) });
const older = archiveRecommendation(dir, { ...screenCandidates([stock], config, { tradeDate: "2026-12-10", indexData: indexes }), generatedAt: "2026-12-10T06:40:00Z", paramsForPlan: { ...config } });
const newer = archiveRecommendation(dir,liveRun(config,{...screenCandidates([{...stock,name:"Today pick"}],config,{tradeDate:"2026-12-11",indexData:indexes}),paramsForPlan:{...config}}));
archiveRecommendationPlan(dir,withDatabase(dir,db=>planFor(db,newer,config)),newer);
const calls = [], writes = [], services = new Map(), registrations = []; let dictionaries;
const formSnapshot = { status: "ready", value: config, revision: 7, writable: true };
const form = { getSnapshot: () => formSnapshot, subscribe: () => () => {}, mutate: async (ops, revision) => { writes.push({ ops, revision }); return true; } };
const ctx = {
  layout: { toggleSidebar() { calls.push({action:"toggleSidebar"}); } },
  effect(fn) { return fn() ?? (() => {}); }, reflect: { provide(name, service) { services.set(name, service); return () => services.delete(name); } },
  locale: { register(_ns, dict) { dictionaries = dict; }, bind: () => (key) => dictionaries.zh[key] ?? key },
  configForms: { get: () => form, describe: () => ({ getSnapshot: () => ({ view: { namespaces: [{ ns: "overnight-hold" }] } }) }) },
  sessions: { list: { getSnapshot: () => ({ ids: ["session-stock", "session-same-directory", "session-other"], byId: {
    "session-stock": { id: "session-stock", displayTitle: "stockOverNight", cwd: "/workspace-one", retainedBy: { mainView: 1 } },
    "session-same-directory": { id: "session-same-directory", cwd: "/workspace-one/" },
    "session-other": { id: "session-other", cwd: "/workspace-two" },
  } }), subscribe: () => () => {} } },
  uiSession: { adapter: { current: { getSnapshot: () => ({ key: "session-stock" }), subscribe: () => () => {} } } },
  connection: { rpc: { async call(channel,endpoint,payload) {
    calls.push({channel,endpoint,request:payload.args.request});
    if (endpoint==="overnightTrading/ifindSetup") {
      if (payload.args.request.action==="save") throw new Error("transport failure " + JSON.stringify(payload.args.request));
      return {ok:true,value:{installed:true,configured:true,ready:true,source:"env",canSave:false}};
    }
    if(!["session-stock", "session-other"].includes(payload.args.request.sessionId))return {ok:false,error:{code:"remote-access/denied",message:"读取未获授权"}};
    return withDatabase(payload.args.request.sessionId === "session-other" ? otherDir : dir,(db)=>{
      const request=payload.args.request,method=endpoint.split("/")[1];
      const quote={code:request.code,name:"Today pick",price:20,prev_close:19.2,volume:10000,tradeDate:"2026-12-11",quoteTime:"20261211144000"};
      const now="2026-12-11T06:40:00.000Z";
      if(method==="prepareOrder")return {ok:true,value:db.prepareOrder(request,config,quote,now)};
      if(method==="confirmOrder"){
        assert.equal(request.userConfirmed,true,"确认请求必须明确标记用户确认");
        return {ok:true,value:db.confirmOrder(request.orderId,request.confirmationToken,config,now)};
      }
      if(method==="cancelOrder")return {ok:true,value:db.cancelOrder(request.orderId)};
      const runs=db.listRecommendations(),records=runs.map(recommendationSummary);
      const screen=db.getRecommendation(payload.args.request.recommendationId??records[0]?.id);
      const value={status:"ready",records,latestId:records[0]?.id,selected:screen?{record:records.find((r)=>r.id===screen.recommendationId),screen,plan:db.getPlan(screen.recommendationId)}:null,account:db.summary(config.capital),warnings:[]};
      return {ok:true,value};
    });
  } } },
  get(name) { return services.get(name) ?? this[name]; },
  slots: { inject(_slot, fn) { fn(); }, register(options, component) { registrations.push({ options, component }); return () => {}; } },
};
plugin.apply(ctx);
const bySlot = new Map(registrations.map((r) => [r.options.name + ":" + (r.options.key ?? r.options.id), r.component]));
assert.ok(bySlot.has("main:overnight-hold")); assert.ok(bySlot.has("sidebar.panellist:overnight-hold")); assert.ok(bySlot.has("plugins.row.config:dsh-overnight-hold#overnight-hold"));
const data = services.get("overnightHoldData");
await data.load({ sessionId: "session-stock", cwd: "/wrong-initial", stateDir: config.stateDir });
assert.equal(data.getSnapshot().selected.screen.top[0].name, "Today pick"); assert.equal(data.getSnapshot().records.length, 2);
assert.equal(data.getSnapshot().selected.plan.recommendationId, newer.recommendationId);
assert.ok(calls.every((c) => c.channel === "/api" && c.endpoint === "overnightTrading/dashboard" && c.request.sessionId === "session-stock"), "必须走认证RPC并携带选定工作会话");
await data.ifindSetup("check","fixture-unused");
assert.deepEqual(calls.at(-1).request,{action:"check",sessionId:"session-stock"});
assert.equal(data.getSnapshot().ifindSetup.ready,true);
await assert.rejects(data.ifindSetup("save","fixture-private"),error=>error.message==="iFinD 检查未完成，请检查工作区和宿主连接。");
assert.equal(calls.at(-1).request.confirmed,true);
assert.doesNotMatch(JSON.stringify([data.getSnapshot(),writes]),/fixture-private/);
const main = bySlot.get("main:overnight-hold"), row = bySlot.get("plugins.row.config:dsh-overnight-hold#overnight-hold");
function expand(node, path = "root") {
  if (node == null || typeof node !== "object") return node;
  if (Array.isArray(node)) return node.map((child, i) => expand(child, path + "/" + i));
  if (typeof node.type === "function") {
    const priorPath = hookPath, priorIndex = hookIndex; hookPath = path + "/" + node.type.name; hookIndex = 0;
    const result = node.type(node.props); hookPath = priorPath; hookIndex = priorIndex; return expand(result, path + "/body");
  }
  return { ...node, children: (node.children ?? []).map((child, i) => expand(child, path + "/" + (child?.props?.key ?? i))) };
}
const text = (node) => node == null || typeof node === "boolean" ? "" : typeof node !== "object" ? String(node) : Array.isArray(node) ? node.map(text).join("") : (node.children ?? []).map(text).join("");
function nodes(node, match) { if (!node || typeof node !== "object") return []; if (Array.isArray(node)) return node.flatMap((n) => nodes(n, match)); return [...(match(node) ? [node] : []), ...(node.children ?? []).flatMap((n) => nodes(n, match))]; }
const draw = () => expand(main({}));
let home=draw();
const button=(tree,label)=>nodes(tree,(n)=>n.type==="button"&&text(n)===label)[0];
const nav=(id)=>{const b=nodes(home,(n)=>n.props.role==="tab"&&text(n).startsWith(id))[0];assert.ok(b,id);b.props.onClick();home=draw();};
nodes(home,n=>n.type==="button"&&n.props["aria-label"]==="切换侧边栏")[0].props.onClick();
assert.deepEqual(calls.pop(),{action:"toggleSidebar"},"工作台按钮必须调用宿主的侧边栏切换接口");
for(const label of ["今日工作台","尾盘选股","建仓计划","持仓与订单","复盘与历史","策略设置","Today pick","总权益","模拟账户 · 逐笔确认"])assert.ok(text(home).includes(label),label);
assert.equal(nodes(home,(n)=>n.props.id==="oh-params.board").length,0);
const workspaceControl=()=>nodes(home,(n)=>n.props.id==="oh-workspace")[0];
assert.equal(workspaceControl().props.value,"/workspace-one");assert.equal(workspaceControl().children.length,3);
await workspaceControl().props.onChange({target:{value:"/workspace-two"}});home=draw();
assert.equal(workspaceControl().props.value,"/workspace-two");assert.equal(data.getSnapshot().selected.screen.top[0].name,"Other workspace pick");assert.equal(data.getSnapshot().account.positions.length,0);
nav("策略设置");nav("今日工作台");assert.equal(workspaceControl().props.value,"/workspace-two");
await workspaceControl().props.onChange({target:{value:"/workspace-one"}});hookState.clear();home=draw();
assert.doesNotMatch(text(home),/次日低开风险/);
const beforeReminder=structuredClone(data.getSnapshot().selected);
const originalEffect=React.useEffect, originalCall=ctx.connection.rpc.call;
const screenEffects=[];
React.useEffect=fn=>{if(hookPath.endsWith("/Screener"))screenEffects.push(fn);};
nav("尾盘选股");assert.ok(text(home).includes("候选榜"));
React.useEffect=originalEffect;
const runScreenEffects=async()=>{
  const cleanup=screenEffects.map(fn=>fn());
  await new Promise(resolve=>setImmediate(resolve));
  home=draw();
  for(const dispose of cleanup)dispose?.();
};
await runScreenEffects();
assert.match(text(home),/14:50 自动评估/);
assert.match(text(home),/低开风险 · 14:50 评估/);
assert.ok(!calls.some(c=>c.endpoint==="gapRisk/analyze"));
const originalNow=Date.now;
Date.now=()=>NativeDate.parse("2026-12-11T06:51:00Z");
let gapRequest, gapLevel="高";
ctx.connection.rpc.call=async(channel,endpoint,payload)=>{
  gapRequest={channel,endpoint,...payload.args.request};
  return {ok:true,value:{date:"2026-12-11",rows:[{date:"2026-12-11",code:"sz300001",source:"腾讯财经 · 联网",group:{level:"高",deep:0.8},strong:{level:gapLevel,deep:0.339}}]}};
};
await runScreenEffects();
assert.deepEqual(gapRequest,{channel:"/api",endpoint:"gapRisk/analyze",sessionId:"session-stock",action:"score",date:"2026-12-11",codes:"300001"});
assert.match(text(home),/分时来源 · 腾讯财经 · 联网/);
assert.match(text(home),/大幅低开 33.9% · 高风险/);
assert.match(text(home),/M1 强势主模型/);
assert.doesNotMatch(text(home),/大幅低开 80.0%/);
const reminderTone=label=>nodes(home,n=>n.type==="span"&&text(n)===label)[0]?.props.className;
assert.equal(reminderTone("高风险 1 只"),"wb-badge gap-high");
for (const [level,tone] of [["高","gap-high"],["中","gap-medium"],["低","gap-low"]]) {
  gapLevel=level;
  await runScreenEffects();
  assert.equal(reminderTone("大幅低开 33.9% · "+level+"风险"),"wb-badge "+tone);
  if (level !== "高") assert.equal(reminderTone("高风险 0 只"),"wb-badge neutral");
}
assert.deepEqual(data.getSnapshot().selected,beforeReminder,"提醒不改变候选、评分、排名或计划");
ctx.connection.rpc.call=async()=>({ok:true,value:{date:"2026-12-11",rows:[
  {date:"2026-12-11",code:"sz300001",error:"KLineAPI 连接失败，请检查网络后重试"}
]}});
await runScreenEffects();
assert.match(text(home),/KLineAPI 连接失败/);
assert.doesNotMatch(text(home),/腾讯联网补取|本地行情/);
assert.match(text(nodes(home,n=>n.type==="tr"&&text(n).includes("300001"))[0]),/低开风险 · 未评估/);
assert.equal(reminderTone("低开风险 · 未评估"),"wb-badge neutral");
assert.doesNotMatch(text(home),/33.9%/);
ctx.connection.rpc.call=async()=>({ok:false,error:{message:"service unavailable"}});
await runScreenEffects();
assert.match(text(home),/未评估 1 只/);
assert.doesNotMatch(text(home),/33.9%/);
assert.deepEqual(data.getSnapshot().selected,beforeReminder);
assert.equal(data.getSnapshot().error,null);
ctx.connection.rpc.call=originalCall;
Date.now=originalNow;
nodes(home,(n)=>n.props.id==="wb-candidate-search")[0].props.onChange({target:{value:"missing"}});home=draw();assert.ok(text(home).includes("没有匹配的候选"));
nodes(home,(n)=>n.props.id==="wb-candidate-search")[0].props.onChange({target:{value:"300001"}});home=draw();assert.ok(text(home).includes("Today pick"));
nav("建仓计划");assert.ok(text(home).includes("策略测算计划"));assert.ok(text(home).includes("实际可执行状态"));
assert.doesNotMatch(text(home),/次日低开风险/);
nav("复盘与历史");assert.ok(text(home).includes("2026-12-10"));
await data.select(older.recommendationId);hookState.clear();home=draw();assert.ok(text(home).includes("历史记录"));assert.ok(text(home).includes("Sample"));
assert.ok(nodes(home,(n)=>n.type==="button"&&text(n)==="准备模拟买入").every((b)=>b.props.disabled));
const historyCalls=calls.length;
const archivedDetail=await data.stockDetails({recommendationId:older.recommendationId,code:older.top[0].code});
assert.equal(archivedDetail.historical,true);assert.deepEqual(archivedDetail.kline,[]);assert.equal(calls.length,historyCalls,'历史详情使用已认证归档，不请求新增 RPC');
await assert.rejects(()=>data.stockDetails({recommendationId:older.recommendationId,code:'300099'}),/不在所选推荐/);
await data.latest();hookState.clear();home=draw();nav("策略设置");let settings=home;
for(const id of ["params.board","params.mv_min","params.amp_max","params.s8_required","market.provider","market.requestIntervalMs"])assert.ok(nodes(settings,(n)=>n.props.id==="oh-"+id).length,id);
const change=(id,value)=>{nodes(settings,(n)=>n.props.id==="oh-"+id)[0].props.onChange({target:{value,checked:value}});home=draw();settings=home;};
change("params.board","main");change("params.pct_min","3.1");change("params.s5_required",true);
assert.equal(nodes(settings,n=>n.props.id==="oh-market.requestIntervalMs")[0].props.value,"150");
change("market.requestIntervalMs","320");
nav("今日工作台");nav("策略设置");settings=home;
assert.equal(nodes(settings,(n)=>n.props.id==="oh-params.pct_min")[0].props.value,"3.1","切换页面保留草稿");
await button(settings,"保存设置").props.onClick();assert.equal(writes.length,1);assert.equal(writes[0].revision,7);
assert.deepEqual(writes[0].ops.filter((op)=>op.path[0]==="params"),[{op:"set",path:["params","board"],value:"main"},{op:"set",path:["params","pct_min"],value:3.1},{op:"set",path:["params","s5_required"],value:true}]);
assert.deepEqual(writes[0].ops.filter(op=>op.path[0]==="market"),[{op:"set",path:["market","requestIntervalMs"],value:320}]);
for(const value of ["","-1","0.5","60001"]){
  change("market.requestIntervalMs",value);
  await button(settings,"保存设置").props.onClick();home=draw();settings=home;
  assert.equal(writes.length,1,"无效间隔不能保存");
  assert.ok(text(home).includes("参数无效"));
}
change("market.requestIntervalMs","320");
change("plan.forceExitTime","99:00");await button(settings,"保存设置").props.onClick();home=draw();assert.equal(writes.length,1);assert.ok(text(home).includes("参数无效"));
button(home,"放弃修改").props.onClick();home=draw();const configPage=expand(row({view:"page"}),"plugin-config");assert.ok(nodes(configPage,(n)=>n.props.id==="oh-params.board").length);
{
  settings=home;
  const props=id=>nodes(settings,n=>n.props.id==="oh-"+id)[0].props;
  const redraw=()=>{settings=home=draw();};
  const click=async label=>{await button(settings,label).props.onClick();redraw();};
  assert.ok(text(configPage).includes("建仓资格过滤"));
  assert.equal(props("risk.minPosition").value,"75");
  assert.equal(props("params.min_close_pos").value,"72");
  assert.equal(props("risk.minPosition").max,100);
  assert.equal(props("risk.minPosition").disabled,true);
  assert.equal(writes[0].ops.some(op=>op.path[0]==="risk"),false);
  change("risk.singlePct","0.4");
  await click("套用三组过滤预设");
  assert.equal(props("risk.singlePct").value,"0.4");
  assert.equal(props("risk.minPosition").disabled,false);
  change("risk.minPosition","80");
  change("risk.tailFilter",false);
  assert.equal(props("risk.maxPullback").disabled,true);
  assert.equal(props("risk.maxBias20").disabled,false);
  change("risk.tailFilter",true);
  assert.equal(props("risk.minPosition").value,"80");
  change("risk.maxBias5","6.25");
  change("risk.maxBias20","0");
  change("risk.maxPullback","1.7");
  change("risk.weakScore","83");
  change("params.min_score","87");
  assert.ok(text(settings).includes("弱市基础分 ≥ 87 分"));
  change("params.scoring_version","v1");
  assert.ok(text(settings).includes("弱市基础分 ≥ 83 分"));
  change("params.scoring_version","v2");
  change("params.min_close_pos","72.5");
  await click("保存设置");
  assert.equal(writes.length,2);
  assert.deepEqual(Object.fromEntries(writes.at(-1).ops.map(o=>[o.path.join("."),o.value])),{
    "params.min_close_pos":0.725, "params.min_score":87, "risk.singlePct":0.4,
    "risk.tailFilter":true, "risk.minPosition":0.8, "risk.maxPullback":1.7,
    "risk.highFilter":true, "risk.maxBias5":6.25, "risk.maxBias20":0, "risk.weakFilter":true, "risk.weakScore":83,
  });
  change("risk.minPosition","100.1");
  await click("保存设置");
  assert.equal(writes.length,2);
  assert.equal(props("risk.minPosition")["aria-invalid"],true);
  change("risk.tailFilter",false);
  assert.equal(props("risk.minPosition").value,"75");
  await click("放弃修改");
  assert.equal(props("risk.tailFilter").checked,false);
  change("risk.tailFilter",true);
  change("risk.maxPullback","");
  change("risk.tailFilter",false);
  await click("保存设置");
  assert.equal(writes.length,2);
  assert.equal(props("risk.maxPullback").value,"1.5");
  await click("套用三组过滤预设");
  // The mock renderer has no subscriptions. Advance its snapshot before the next render.
  Object.assign(formSnapshot,{revision:8,value:{...config,risk:{...config.risk,minPosition:0.83,tailFilter:true}}});
  redraw();
  await click("保存设置");
  assert.equal(writes.length,2);
  assert.ok(text(settings).includes("保存冲突"));
  await click("放弃修改");
  assert.equal(props("risk.minPosition").value,"83");
  await click("套用三组过滤预设");
  await click("保存设置");
  assert.deepEqual(writes.at(-1).ops.find(o=>o.path[1]==="minPosition"),{op:"set",path:["risk","minPosition"],value:0.75});
  await click("恢复默认值");
  for (const [key,value] of Object.entries({pct_min:3,pct_max:6,vr_min:2,turnover_min:3,turnover_max:8,
    mv_min:80,mv_max:200,amp_min:3,amp_max:7,min_score:72})) {
    assert.equal(props("params."+key).value,String(value),key);
  }
  assert.equal(props("params.board").value,"all");
  assert.equal(props("params.buy_ratio_min").value,"1.1");
  assert.equal(props("params.watch_enabled").checked,false);
  assert.equal(props("params.regime_control").checked,false);
  assert.equal(props("params.toi_enabled").checked,true);
  assert.equal(props("params.ifind_enabled").checked,false);
  assert.equal(props("risk.highFilter").checked,true);
  assert.equal(props("risk.singlePct").value,"0.5");
  assert.equal(props("risk.portfolioPct").value,"1.2");
  assert.equal(props("risk.tieredGap").checked,false);
  assert.equal(props("risk.fixedGap").value,"3");
  assert.equal(props("risk.tailFilter").checked,false);
  assert.equal(props("risk.minPosition").value,"75");
  assert.equal(props("params.min_close_pos").value,"72");
  await click("放弃修改");
  assert.equal(props("risk.slippageBps").value,"0.05");
  change("risk.tieredGap",true);
  change("risk.highGap","");
  change("risk.tieredGap",false);
  change("risk.fixedGap","4");
  await click("保存设置");
  assert.deepEqual(writes.at(-1).ops,[{op:"set",path:["risk","fixedGap"],value:4}]);
  await click("放弃修改");
  change("risk.slippageBps","0.0625");
  change("gene-mode","required");
  await click("保存设置");
  assert.deepEqual(writes.at(-1).ops.map(x=>[x.path.join("."),x.value]).sort(),[["params.limit_up_required",true],["risk.slippageBps",6.25]]);
  change("params.limit_up_days","13");
  change("params.limit_up_bonus","");
  change("gene-mode","off");
  assert.equal(props("params.limit_up_days").disabled,true);
  assert.equal(props("params.limit_up_days").value,"13");
  assert.equal(props("params.limit_up_bonus").value,"5");
  await click("保存设置");
  assert.ok(writes.at(-1).ops.some(o=>o.path[1]==="limit_up_enabled" && !o.value));
  await click("放弃修改");
  assert.equal(props("params.ifind_enabled").checked,false);
  assert.equal(props("params.ifind_required").disabled,true);
  assert.equal(props("params.ifind_bonus").disabled,true);
  change("params.ifind_enabled",true);
  change("params.ifind_required",true);
  change("params.ifind_bonus","8");
  change("params.scoring_version","v1");
  assert.equal(props("params.ifind_enabled").disabled,true);
  assert.equal(props("params.ifind_bonus").disabled,true);
  change("params.scoring_version","v2");
  assert.equal(props("params.ifind_required").checked,true);
  assert.equal(props("params.ifind_bonus").value,"8");
  await click("保存设置");
  assert.deepEqual(Object.fromEntries(writes.at(-1).ops.map(o=>[o.path.join("."),o.value])),{
    "params.ifind_enabled":true,"params.ifind_required":true,"params.ifind_bonus":8,
  });
  change("params.ifind_bonus","");
  change("params.ifind_enabled",false);
  assert.equal(props("params.ifind_bonus").value,"5");
  assert.equal(props("params.ifind_required").disabled,true);
  assert.ok(text(settings).includes("选股不查询 iFinD"));
  await click("放弃修改");
  assert.equal(props("params.watch_enabled").checked,true);
  assert.equal(props("params.watch_turnover_min").value,"2.5");
  assert.equal(props("params.watch_pct_max").value,"7");
  change("params.watch_pct_max","101");
  await click("保存设置");
  assert.equal(props("params.watch_pct_max")["aria-invalid"],true);
  change("params.watch_enabled",false);
  assert.equal(props("params.watch_pct_max").value,"7");
  assert.equal(props("params.watch_turnover_min").disabled,true);
  await click("保存设置");
  assert.deepEqual(writes.at(-1).ops,[{op:"set",path:["params","watch_enabled"],value:false}]);
  Object.assign(formSnapshot,{revision:7,value:config});
}
const cash=()=>withDatabase(dir,(db)=>db.summary(config.capital).cash);
hookState.clear();home=draw();const buyButton=button(home,"准备模拟买入");assert.equal(buyButton.props.disabled,false);buyButton.props.onClick();home=draw();assert.equal(cash(),100000);
nodes(home,(n)=>n.props.id==="oh-order-shares")[0].props.onChange({target:{value:"150"}});home=draw();await button(home,"获取报价并复核").props.onClick();home=draw();assert.ok(text(home).includes("100 股整手"));assert.equal(cash(),100000);
nodes(home,(n)=>n.props.id==="oh-order-shares")[0].props.onChange({target:{value:"100"}});home=draw();await button(home,"获取报价并复核").props.onClick();home=draw();assert.ok(text(home).includes("确认模拟买入"));assert.equal(cash(),100000);assert.equal(withDatabase(dir,(db)=>db.positions().length),0);
assert.equal(button(home,"确认模拟买入").props.disabled,false);await button(home,"确认模拟买入").props.onClick();home=draw();assert.equal(cash(),97994.98);assert.equal(withDatabase(dir,(db)=>db.positions()[0].shares),100);assert.ok(text(home).includes("模拟成交回执"));button(home,"完成").props.onClick();home=draw();assert.equal(nodes(home,(n)=>n.props.role==="dialog").length,0);
withDatabase(dir,(db)=>{const position=db.positions()[0];for(const [time,equity,price]of [["10:00:00",100000,20],["10:01:00",110000,20],["10:02:00",110100,21]])db.db.prepare("INSERT INTO simulation_valuations(valued_at,payload) VALUES(?,?)").run(`2026-12-11T${time}Z`,JSON.stringify({valuedAt:`2026-12-11T${time}Z`,equity,realizedPnl:0,unrealizedPnl:0,totalPnl:0,positions:[{...position,price}]}));});
await data.refresh();hookState.clear();home=draw();nav("复盘与历史");button(home,"估值历史").props.onClick();home=draw();const tables=nodes(home,(n)=>n.type==="table");assert.equal(nodes(tables[0],(n)=>n.type==="tbody")[0].children.length,2);assert.ok(text(home).includes("21.00"));
const expired=withDatabase(dir,(db)=>{const p=db.prepareOrder({side:"sell",code:"300001",shares:100},config,{code:"300001",name:"Today pick",price:20,prev_close:19.2,volume:10000,tradeDate:"2026-12-14",quoteTime:"20261214094000"},"2026-12-14T01:40:00.000Z");db.expireOrders("2026-12-14T01:50:00.000Z");return p.order;});
await data.refresh();hookState.clear();home=draw();nav("持仓与订单");nodes(home,(n)=>n.props.role==="tab"&&text(n).startsWith("模拟订单"))[0].props.onClick();home=draw();button(home,"重新报价 / 复核").props.onClick();home=draw();await button(home,"取消该订单").props.onClick();assert.equal(withDatabase(dir,(db)=>db.getOrder(expired.id).status),"cancelled");
ctx.connection.rpc.call=async()=>{throw Error('transport failure for /api/overnightTrading/stockDetails: HTTP 404');};
await assert.rejects(()=>data.stockDetails({code:'300001',recommendationId:newer.recommendationId}),error=>error.code==='overnight/backend-outdated'&&error.message.includes('重启'));
ctx.connection.rpc.call=async()=>({ok:false,error:{code:'provider/missing',message:'行情接口 HTTP 404'}});
await assert.rejects(()=>data.stockDetails({code:'300001',recommendationId:newer.recommendationId}),error=>error.code==='provider/missing'&&error.message==='行情接口 HTTP 404');
ctx.connection.rpc.call=originalCall;
await data.load({sessionId:"session-blocked",cwd:"/other",stateDir:config.stateDir});assert.equal(data.getSnapshot().status,"failed");assert.equal(data.getSnapshot().selected,null);assert.match(data.getSnapshot().error,/未获授权/);
await data.load({});assert.equal(data.getSnapshot().status,"empty");assert.equal(data.getSnapshot().records.length,0);assert.deepEqual(data.getSnapshot().positionQuotes,[]);
data.dispose();globalThis.Date=NativeDate;
console.log("client.test.mjs: 六页导航、工作区隔离、历史禁买、搜索、设置草稿与校验、逐笔确认及过期取消通过");
