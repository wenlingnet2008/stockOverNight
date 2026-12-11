/**
 * 浏览器半边的契约测试：用最小 React 与 Client 运行时替身加载 client.js，
 * 断言三个槽位注册、字典注册、以及配置页在 ready 状态下能渲染出字段。
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DEFAULT_PARAMS } from "../lib/engine.js";

const source = readFileSync(new URL("../client.js", import.meta.url), "utf8");

// --- React 替身：只需 createElement 与三个 hook ---
const hooks = [];
const React = {
  createElement(type, props, ...children) {
    return { type, props: { ...(props ?? {}), children: children.flat() }, children: children.flat() };
  },
  useState(initial) {
    const value = typeof initial === "function" ? initial() : initial;
    return [value, (next) => { hooks.push(next); }];
  },
  useEffect() {},
  useMemo(factory) {
    return factory();
  },
};
const require = (id) => {
  if (id === "react") return React;
  throw new Error("unexpected require: " + id);
};

// --- ModuleLoader 替身：捕获 factory 与插件对象 ---
let plugin = null;
globalThis.window = {
  __ModuleLoader__: {
    load(definition) {
      assert.equal(definition.id, "dsh-overnight-hold");
      plugin = definition.factory(require);
    },
  },
};
await import(new URL("../client.js", import.meta.url).href + "?test=" + Date.now());

assert.ok(plugin, "factory 必须返回插件对象");
assert.deepEqual(plugin.inject, ["slots", "locale", "configForms"]);

// --- Client 上下文替身 ---
const registrations = [];
let dictionaries = null;
const config = {
  capital: 100000,
  topN: 3,
  maxPositionPct: 35,
  cashBufferPct: 20,
  params: { ...DEFAULT_PARAMS.params },
  plan: { takeProfitGapPct: 3, stopLossGapPct: 2, maxHoldDays: 1, entryWindow: "14:30-14:55", exitWindow: "09:30-10:00", forceExitTime: "10:00" },
  fees: { commissionRate: 0.00025, minCommission: 5, stampDutyRate: 0.0005, transferFeeRate: 0.00001 },
};
const writes = [];
const form = {
  getSnapshot: () => ({ status: "ready", value: config, base: {}, user: {}, revision: 7, writable: true }),
  subscribe: () => () => {},
  mutate: async (ops, revision) => { writes.push({ ops, revision }); return true; },
};
const ctx = {
  effect(fn) { const dispose = fn(); return dispose ?? (() => {}); },
  locale: {
    register(ns, dicts) { dictionaries = { ns, dicts }; },
    bind: (ns) => (key) => (dictionaries?.dicts.zh ?? {})[key] ?? key,
  },
  // 注入服务：真实 provider 同时提供 get(entryId) 与 describe()（命名空间目录）
  configForms: {
    get: () => form,
    describe: () => ({ getSnapshot: () => ({ view: { namespaces: [{ ns: "overnight-hold" }] } }) }),
  },
  get(name) { return name === "configForms" ? this.configForms : undefined; },
  slots: {
    inject(slot, register) { register(); },
    register(options, component) { registrations.push({ slot: options.name, options, component }); return () => {}; },
  },
};
plugin.apply(ctx);

assert.equal(dictionaries.ns, "overnightHold");
assert.ok(dictionaries.dicts.zh.title && dictionaries.dicts.en.title, "中英字典都要有 title");

const bySlot = new Map(registrations.map((entry) => [entry.slot + ":" + (entry.options.key ?? entry.options.id), entry]));
assert.ok(bySlot.has("main:overnight-hold"), "main 面板必须用 panel id 作 key");
assert.ok(bySlot.has("sidebar.panellist:overnight-hold"), "侧边栏入口必须带 id 与 label");
assert.ok(bySlot.has("plugins.row.config:dsh-overnight-hold#overnight-hold"), "插件行配置页 key 必须是 <包名>#<行 id>");
assert.equal(typeof bySlot.get("sidebar.panellist:overnight-hold").options.label(), "string");

// --- 递归渲染替身：执行函数组件并收集文本 ---
function render(node) {
  if (node === null || node === undefined || typeof node === "boolean") return "";
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(render).join("");
  const { type, props } = node;
  if (typeof type === "function") return render(type(props));
  return render(node.children ?? props?.children ?? []);
}

const main = bySlot.get("main:overnight-hold").component;
const tree = main({});
const text = render(tree);
for (const expected of ["隔夜持股策略", "资金与仓位", "尾盘筛选", "深度校验", "交易纪律", "单日资金", "保存", "撤销修改"]) {
  assert.ok(text.includes(expected), "面板缺少文案：" + expected);
}
assert.ok(text.includes("100,000") || text.includes("10.0 万") || text.includes("¥10.0 万"), "应显示当前资金");
// 注入 configForms 之后就不能再落到“配置不可用”分支
assert.ok(!text.includes("Host 没有供出"), "服务可用时不应显示命名空间缺失提示");
assert.ok(!text.includes("configForms 服务未加载"), "服务可用时不应显示服务缺失提示");
assert.ok(text.includes("单日可用资金"), "应渲染出可编辑字段标签");

const row = bySlot.get("plugins.row.config:dsh-overnight-hold#overnight-hold").component;
const summary = render(row({ view: "summary" }));
assert.ok(summary.includes("隔夜持股"), "summary 视图要有一句话");
const page = render(row({ view: "page" }));
assert.ok(page.includes("策略参数") || page.includes("隔夜持股策略"), "page 视图要有标题");

console.log("client.test.mjs: 3 个槽位、字典与配置页渲染全部通过");

// 保留hook状态，模拟真实编辑与保存；验证字符串、布尔及revision栅栏。
let state = [], cursor = 0;
React.useState = (initial) => {
  const index = cursor++;
  if (!(index in state)) state[index] = typeof initial === "function" ? initial() : initial;
  return [state[index], (next) => { state[index] = typeof next === "function" ? next(state[index]) : next; }];
};
function expand(node) {
  if (node == null || typeof node !== "object") return node;
  if (Array.isArray(node)) return node.map(expand);
  if (typeof node.type === "function") return expand(node.type(node.props));
  return { ...node, children: (node.children ?? []).map(expand) };
}
function nodes(node, predicate) {
  if (!node || typeof node !== "object") return [];
  if (Array.isArray(node)) return node.flatMap((n) => nodes(n, predicate));
  return [...(predicate(node) ? [node] : []), ...(node.children ?? []).flatMap((n) => nodes(n, predicate))];
}
const draw = () => { cursor = 0; return expand(main({})); };
let editable = draw();
for (const id of ["params.board", "params.mv_min", "params.amp_max", "params.buy_ratio_min", "params.s8_required", "params.top_n"]) assert.ok(nodes(editable, (n) => n.props.id === "oh-" + id).length, id);
const change = (id, value) => { nodes(editable, (n) => n.props.id === "oh-" + id)[0].props.onChange({ target: { value, checked: value } }); editable = draw(); };
change("params.board", "main"); change("params.pct_min", "3.1"); change("params.s5_required", true);
const saveButton = () => nodes(editable, (n) => n.type === "button" && n.props.className.includes("primary"))[0];
assert.equal(saveButton().props.disabled, false); await saveButton().props.onClick();
assert.equal(writes.length, 1); assert.equal(writes[0].revision, 7);
assert.deepEqual(writes[0].ops.filter((op) => op.path[0] === "params"), [
  { op: "set", path: ["params", "board"], value: "main" },
  { op: "set", path: ["params", "pct_min"], value: 3.1 },
  { op: "set", path: ["params", "s5_required"], value: true },
]);
state = []; editable = draw(); change("params.pct_min", "9"); await saveButton().props.onClick(); assert.equal(writes.length, 1, "无效上下限不能提交");
console.log("client.test.mjs: 八步法字段、市场选择、保存操作与revision通过");
