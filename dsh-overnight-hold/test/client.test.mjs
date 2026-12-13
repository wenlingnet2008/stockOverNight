/** 工作台真实数据读取、首页/设置导航、历史选择与设置保存契约。 */
import assert from "node:assert/strict";
import { readFileSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DEFAULT_PARAMS, screenCandidates, buildPlan } from "../lib/engine.js";
import { stock, indexes } from "./fixtures/strategy-data.mjs";
import { withDatabase } from "../lib/database.js";
import { recommendationSummary, archiveRecommendation, archiveRecommendationPlan } from "../lib/recommendations.js";
import { executeBacktest, getBacktest, listBacktests } from "../lib/backtest-service.js";
import { backtestDataset } from "./fixtures/backtest-data.mjs";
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
assert.deepEqual(plugin.inject, ["slots", "locale", "configForms", "sessions", "uiSession", "connection"]);
const config = { ...DEFAULT_PARAMS, stateDir: ".overnight-hold", capital: 100000, topN: 3, maxPositionPct: 35, cashBufferPct: 20 };
const dir = mkdtempSync(join(tmpdir(), "overnight-client-"));
const otherDir = mkdtempSync(join(tmpdir(), "overnight-client-other-"));
archiveRecommendation(otherDir, { ...screenCandidates([{ ...stock, name: "Other workspace pick" }], config, { tradeDate: "2026-12-11", indexData: indexes }) });
const older = archiveRecommendation(dir, { ...screenCandidates([stock], config, { tradeDate: "2026-12-10", indexData: indexes }), generatedAt: "2026-12-10T06:40:00Z", paramsForPlan: { ...config } });
const newer = archiveRecommendation(dir, { ...screenCandidates([{ ...stock, name: "Today pick" }], config, { tradeDate: "2026-12-11", indexData: indexes }), generatedAt: "2026-12-11T06:40:00Z", paramsForPlan: { ...config } });
archiveRecommendationPlan(dir, { ...buildPlan({ picks: newer.top, params: config, capital: config.capital, tradeDate: newer.tradeDate }), recommendationId: newer.recommendationId }, newer);
const calls = [], writes = [], services = new Map(), registrations = []; let dictionaries;
const form = { getSnapshot: () => ({ status: "ready", value: config, revision: 7, writable: true }), subscribe: () => () => {}, mutate: async (ops, revision) => { writes.push({ ops, revision }); return true; } };
const ctx = {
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
    if(!["session-stock", "session-other"].includes(payload.args.request.sessionId))return {ok:false,error:{code:"remote-access/denied",message:"读取未获授权"}};
    const backtestMethod = endpoint.split("/")[1], request = payload.args.request, scope = request.sessionId === "session-other" ? otherDir : dir;
    if (backtestMethod.startsWith("backtest")) {
      try {
        const value = backtestMethod === "backtestRun" ? await executeBacktest({workspace:scope,stateDir:scope,params:config,request})
          : backtestMethod === "backtestList" ? listBacktests(scope,request.limit) : getBacktest(scope,request);
        return {ok:true,value};
      } catch(error) { return {ok:false,error:{message:error.message}}; }
    }
    return withDatabase(payload.args.request.sessionId === "session-other" ? otherDir : dir,(db)=>{
      const request=payload.args.request,method=endpoint.split("/")[1];
      const quote={code:request.code,name:"Today pick",price:20,tradeDate:"2026-12-11",quoteTime:"20261211144000"};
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
let home = draw();
for (const label of ["推荐持股", "历史推荐", "Today pick", "持股盈亏历史", "计划股数", "参数设置"]) assert.ok(text(home).includes(label), label);
assert.equal(nodes(home, (n) => n.props.id === "oh-params.board").length, 0, "首页不能再展示参数表单");
assert.equal(nodes(home,(n)=>n.type==="select"&&n.props["aria-label"]==="工作会话").length,0,"首页去掉工作会话选择器");
assert.equal(nodes(home,(n)=>n.props.id==="oh-market-source").length,0,"首页移除行情接口选择器");
assert.equal(text(home).includes("行情接口"),false,"首页不再显示行情接口文字");
const workspaceControl=()=>nodes(home,(n)=>n.props.id==="oh-workspace")[0];
assert.equal(workspaceControl().props.value,"/workspace-one");assert.equal(workspaceControl().children.length,2,"同一目录的多个会话合并为一个工作区");
await workspaceControl().props.onChange({target:{value:"/workspace-two"}});home=draw();
assert.equal(workspaceControl().props.value,"/workspace-two");assert.equal(data.getSnapshot().selected.screen.top[0].name,"Other workspace pick");
assert.equal(data.getSnapshot().account.positions.length,0,"工作区切换读取独立账户");
nodes(home,(n)=>n.type==="button"&&text(n)==="参数设置")[0].props.onClick();
let workspaceSettings=draw();
nodes(workspaceSettings,(n)=>n.type==="button"&&text(n).includes("返回工作台"))[0].props.onClick();home=draw();
assert.equal(workspaceControl().props.value,"/workspace-two","从设置返回应保留用户选择的工作区");
await workspaceControl().props.onChange({target:{value:"/workspace-one"}});hookState.clear();home=draw();
assert.equal(data.getSnapshot().selected.screen.top[0].name,"Today pick");
const historyButton=(label)=>nodes(home,(n)=>n.type==="button"&&text(n)===label)[0];
historyButton("历史推荐").props.onClick();home=draw();assert.ok(text(home).includes("2026-12-10"));
historyButton("持股盈亏历史").props.onClick();home=draw();
assert.ok(text(home).includes("已实现盈亏记录"));assert.ok(text(home).includes("持仓估值历史"));
assert.equal(nodes(home,(n)=>n.props.id==="oh-history-title").length,0,"切换后仅展示盈亏历史");
historyButton("持股盈亏历史").props.onClick();home=draw();

await data.select(older.recommendationId); hookState.clear(); home = draw();
assert.ok(text(home).includes("历史记录")); assert.ok(text(home).includes("Sample")); assert.equal(data.getSnapshot().selected.plan, null);
await data.latest(); hookState.clear(); home = draw();
nodes(home, (n) => n.type === "button" && text(n) === "参数设置")[0].props.onClick();
let settings = draw();
assert.ok(text(settings).includes("返回工作台")); assert.ok(text(settings).includes("资金与仓位"));
for (const id of ["params.board", "params.mv_min", "params.amp_max", "params.s8_required"]) assert.ok(nodes(settings, (n) => n.props.id === "oh-" + id).length, id);
const change = (id, value) => { nodes(settings, (n) => n.props.id === "oh-" + id)[0].props.onChange({ target: { value, checked: value } }); settings = draw(); };
change("params.board", "main"); change("params.pct_min", "3.1"); change("params.s5_required", true);
const save = () => nodes(settings, (n) => n.type === "button" && n.props.className?.includes("primary") && text(n) === "保存")[0];
assert.equal(save().props.disabled, false); await save().props.onClick();
assert.equal(writes.length, 1); assert.equal(writes[0].revision, 7);
assert.deepEqual(writes[0].ops.filter((op) => op.path[0] === "params"), [{ op: "set", path: ["params", "board"], value: "main" }, { op: "set", path: ["params", "pct_min"], value: 3.1 }, { op: "set", path: ["params", "s5_required"], value: true }]);
assert.ok(nodes(settings,(n)=>n.props.id==="oh-market.provider").length,"设置页提供行情接口选择");
settings = draw(); nodes(settings, (n) => n.type === "button" && text(n).includes("返回工作台"))[0].props.onClick(); home = draw(); assert.ok(text(home).includes("推荐持股"));
const configPage = expand(row({ view: "page" }), "plugin-config"); assert.ok(nodes(configPage, (n) => n.props.id === "oh-params.board").length);
// 打开和准备订单不能成交；只有用户点击确认，才能扣款并产生持仓。
const button=(tree,label)=>nodes(tree,(n)=>n.type==="button"&&text(n)===label)[0];
const cash=()=>withDatabase(dir,(db)=>db.summary(config.capital).cash);
hookState.clear();home=draw();button(home,"模拟买入").props.onClick();home=draw();
assert.ok(text(home).includes("准备模拟订单"));assert.equal(cash(),100000);
nodes(home,(n)=>n.props.id==="oh-order-shares")[0].props.onChange({target:{value:"100"}});home=draw();
await button(home,"获取报价并复核").props.onClick();home=draw();
assert.ok(text(home).includes("确认模拟下单"));assert.equal(cash(),100000);
assert.equal(withDatabase(dir,(db)=>db.positions().length),0);
await button(home,"确认模拟下单").props.onClick();home=draw();
assert.equal(cash(),97994.98);assert.equal(withDatabase(dir,(db)=>db.positions()[0].shares),100);
assert.equal(nodes(home,(n)=>n.props.role==="dialog").length,0);
assert.ok(calls.some((c)=>c.endpoint==="overnightTrading/confirmOrder"));
// 账户增减了其他股票时，同一股票的相同估值也只显示一次。
withDatabase(dir,(db)=>{
  const position=db.positions()[0];
  for(const [time,equity,price] of [["10:00:00",100000,20],["10:01:00",110000,20],["10:02:00",110100,21]]){
    const v={valuedAt:`2026-12-11T${time}Z`,equity,realizedPnl:0,unrealizedPnl:0,totalPnl:0,positions:[{...position,price}]};
    db.db.prepare("INSERT INTO simulation_valuations(valued_at,payload) VALUES(?,?)").run(v.valuedAt,JSON.stringify(v));
  }
});
await data.refresh();hookState.clear();home=draw();button(home,"持股盈亏历史").props.onClick();home=draw();
const history=nodes(home,(n)=>n.props['aria-labelledby']==="oh-holdings-history-title")[0];
const tables=nodes(history,(n)=>n.type==="table");
assert.equal(tables.length,1);
assert.equal(nodes(tables[0],(n)=>n.type==="tbody")[0].children.length,2,"相同报价/股数/成本合并，价格变化保留");
assert.ok(text(history).includes("21.00"));
button(home,"持股盈亏历史").props.onClick();home=draw();
// 已过期且无法取得新行情时，仍可从复核窗口直接取消原订单。
const expired=withDatabase(dir,(db)=>{
  const p=db.prepareOrder({side:"sell",code:"300001",shares:100},config,{...quoteForCancel()},"2026-12-14T01:40:00.000Z");
  db.expireOrders("2026-12-14T01:50:00.000Z");return p.order;
});
function quoteForCancel(){return {code:"300001",name:"Today pick",price:20,tradeDate:"2026-12-14",quoteTime:"20261214094000"};}
await data.refresh();hookState.clear();home=draw();
button(home,"复核订单").props.onClick();home=draw();
await button(home,"取消该订单").props.onClick();
assert.equal(withDatabase(dir,(db)=>db.getOrder(expired.id).status),"cancelled");
// 权限错误不能伪装成空推荐；切换工作会话必须先清除上个工作区的数据。
await data.load({ sessionId: "session-blocked", cwd: "/other", stateDir: config.stateDir });
assert.equal(data.getSnapshot().status,"failed");assert.equal(data.getSnapshot().selected,null);assert.match(data.getSnapshot().error,/未获授权/);
await data.load({});assert.equal(data.getSnapshot().status,"empty");assert.equal(data.getSnapshot().records.length,0);
data.dispose();
console.log("client.test.mjs: 推荐历史、会话隔离、设置保存、用户确认及过期订单取消通过");

// 同份工作台组件通过真实回测服务运行、读取、导出，并保留失败前的结果。
writeFileSync(join(dir,"history.json"),JSON.stringify(backtestDataset()));
hookState.clear();home=draw();
nodes(home,(n)=>n.type==="button"&&text(n)==="历史回测")[0].props.onClick();
home=draw();assert.ok(text(home).includes("回放尾盘决策"));
nodes(home,(n)=>n.props.id==="oh-backtest-inputFile")[0].props.onChange({target:{value:"history.json"}});
home=draw();
await nodes(home,(n)=>n.type==="form")[0].props.onSubmit({preventDefault(){}});
home=draw();
for(const label of ["权益曲线","逐日回放","已平仓交易","期末权益","虚构回测样例"])assert.ok(text(home).includes(label),label);
assert.ok(nodes(home,(n)=>n.type==="path"&&n.props.d).length,"回测曲线应有实际数据路径");
assert.ok(calls.some((call)=>call.endpoint==="overnightTrading/backtestRun"&&call.request.inputFile==="history.json"&&call.request.sessionId==="session-stock"));
const downloads=[];globalThis.document={body:{append(){}},createElement(){return{click(){downloads.push(this.download)},remove(){}}}};
await nodes(home,(n)=>n.type==="button"&&text(n)==="导出 已平仓交易 CSV")[0].props.onClick();
assert.ok(downloads[0].endsWith("-trades.csv"));delete globalThis.document;
nodes(home,(n)=>n.props.id==="oh-backtest-inputFile")[0].props.onChange({target:{value:"missing.json"}});home=draw();
await nodes(home,(n)=>n.type==="form")[0].props.onSubmit({preventDefault(){}});home=draw();
assert.ok(text(home).includes("无法读取历史文件"));assert.ok(text(home).includes("权益曲线"));
console.log("client.test.mjs: 回测入口、运行、曲线、认证RPC、CSV下载及失败保留结果通过");
