#!/usr/bin/env node
/** WorkBuddy Bash 入口：复用项目计算与存储，不加载 Harness。 */
import { readFileSync, realpathSync } from "node:fs";
import { resolve, join } from "node:path";
import { pathToFileURL, fileURLToPath } from "node:url";
import { fork } from "node:child_process";
import { effectiveConfig } from "./config.mjs";
import { DEFAULT_PARAMS, buildPlan, FIELD_ALIASES, screenCandidates } from "./engine.js";
import { BOARD_CONFIG, STEP_NAMES, fullCode, shanghaiDate } from "./strategy.js";
import { fetchBoardSnapshot, fetchIndexData, fetchKline, fetchMinutes, fetchStocks,
  screenLive, marketOptions, MARKET_PROVIDERS } from "./market.js";
import { resolveApiKey } from "./market-klineapi.js";
import { listEntries, recordEntries, summarizeJournal } from "./journal.js";
import { ensureDir, readJson, writeJsonAtomic } from "./store.js";

const COMMON = ["workspace", "state-dir", "config", "provider", "board"];
const OPTIONS = {
  help: [], doctor: [], strategy: ["section"],
  fetch: ["action", "code", "codes", "count"],
  screen: ["input", "codes", "trade-date", "top", "no-persist"],
  plan: ["input", "trade-date", "recommendation-id", "capital", "holdings", "no-persist"],
  history: ["limit", "recommendation-id"],
  simulation: ["action", "order-id", "recommendation-id", "code", "side", "shares"],
  journal: ["action", "input", "limit"],
};
const CONFIG_KEYS = ["stateDir", "market", "capital", "topN", "maxPositionPct", "cashBufferPct", "params", "plan", "fees"];
export function checkedDate(value = shanghaiDate()) {
  const date = typeof value === "string" ? new Date(value + "T00:00:00Z") : new Date(NaN);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || !Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== value) {
    throw new Error("交易日必须是有效 YYYY-MM-DD 日期");
  }
  return value;
}
function integer(value, label, min, max) {
  const n = Number(value);
  if (!Number.isSafeInteger(n) || n < min || n > max) throw new Error(`${label} 必须是 ${min}–${max} 的整数`);
  return n;
}
function object(value, label) {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error(`${label} 必须是 JSON 对象`);
  return value;
}
function onlyKeys(value, allowed, label) {
  for (const key of Object.keys(value)) if (!allowed.includes(key)) throw new Error(`${label} 不支持字段 ${key}`);
}
export function parseArgs(argv) {
  const command = argv[0] ?? "help", opts = {};
  if (!Object.hasOwn(OPTIONS, command)) throw new Error(`未知命令 ${command}；运行 help 查看用法`);
  for (let i = 1; i < argv.length; i++) {
    const key = argv[i].startsWith("--") ? argv[i].slice(2) : "";
    if (![...COMMON, ...OPTIONS[command]].includes(key) || Object.hasOwn(opts, key)) throw new Error(`未知或重复参数 ${argv[i]}`);
    if (key === "no-persist") { opts[key] = true; continue; }
    if (argv[i + 1] === undefined || argv[i + 1].startsWith("--")) throw new Error(`--${key} 缺少参数`);
    opts[key] = argv[++i];
  }
  return { command, opts };
}
function loadJson(path, workspace) {
  try { return JSON.parse(readFileSync(path === "-" ? 0 : resolve(workspace, path), "utf8")); }
  catch { throw new Error(`无法读取有效 JSON：${path === "-" ? "标准输入" : path}`); }
}
function settings(opts) {
  const workspace = resolve(opts.workspace ?? process.cwd());
  const configFile = opts.config ? resolve(workspace, opts.config) : join(workspace, ".overnight-hold", "config.json");
  let input = {};
  // 缺省配置文件可以不存在；显式文件、格式错误和未知字段不能静默忽略。
  try { input = JSON.parse(readFileSync(configFile, "utf8")); }
  catch (error) { if (opts.config || error.code !== "ENOENT") throw new Error(`无法读取有效配置：${configFile}`); }
  object(input, "配置"); onlyKeys(input, CONFIG_KEYS, "配置");
  const groups = { market: ["provider"], params: Object.keys(DEFAULT_PARAMS.params), plan: Object.keys(DEFAULT_PARAMS.plan), fees: Object.keys(DEFAULT_PARAMS.fees) };
  for (const [key, keys] of Object.entries(groups)) if (input[key] !== undefined) onlyKeys(object(input[key], key), keys, key);
  const config = effectiveConfig({ ...input,
    ...(opts.provider ? { market: { provider: opts.provider } } : {}),
    ...(opts.board ? { params: { ...input.params, board: opts.board } } : {}),
    ...(opts["state-dir"] ? { stateDir: opts["state-dir"] } : {}),
  });
  const stateDir = resolve(workspace, config.stateDir);
  return { workspace, stateDir, configFile, config };
}
async function database(stateDir, fn) {
  const { withDatabase } = await import("./database.js");
  return withDatabase(stateDir, fn);
}
async function archives() { return import("./recommendations.js"); }
function codesFrom(value) {
  if (value === undefined) return undefined;
  const codes = value.split(",").map((v) => fullCode(v));
  if (!codes.length || codes.length > 10000) throw new Error("codes 数量无效");
  return [...new Set(codes)];
}
function quoteDate(value) {
  if (!/^\d{14}$/.test(value ?? "")) throw new Error("行情缺少有效日期，不能准备模拟订单或更新估值");
  return checkedDate(`${value.slice(0, 4)}-${value.slice(4, 6)}-${value.slice(6, 8)}`);
}
async function currentQuote(code, config) {
  const full = fullCode(code), result = await fetchStocks([full], marketOptions(config));
  const stock = result.stocks.find((s) => fullCode(s.full_code ?? s.code) === full);
  if (!stock) throw new Error("未获取该股票的有效行情");
  const tradeDate = quoteDate(stock.quote_time);
  if (tradeDate !== shanghaiDate()) throw new Error(`行情属于 ${tradeDate}，不能用于今天的模拟交易或估值`);
  if (!Number.isFinite(stock.price) || stock.price <= 0) throw new Error("报价无效");
  return { code: full.slice(2), name: stock.name, price: stock.price, quoteTime: stock.quote_time, tradeDate };
}
function startConfirmation(payload) {
  return new Promise((resolvePromise, reject) => {
    const child = fork(fileURLToPath(new URL("./confirm-server.mjs", import.meta.url)), [], {
      stdio: ["ignore", "ignore", "ignore", "ipc"], execArgv: [],
    });
    let settled = false;
    const timeout = setTimeout(() => fail(new Error("本地确认页启动超时；订单尚未成交")), 10000);
    function fail(error) {
      if (settled) return;
      settled = true; clearTimeout(timeout); child.kill(); reject(error);
    }
    child.on("error", fail);
    child.on("exit", () => { if (!settled) fail(new Error("无法启动本地确认页；请检查本机端口权限，订单尚未成交")); });
    child.on("message", (message) => {
      if (message.error) return fail(new Error(message.error));
      if (!message.ready || settled) return;
      settled = true; clearTimeout(timeout); child.disconnect(); child.unref(); resolvePromise(message.result);
    });
    child.send(payload);
  });
}
export async function runCommand(command, opts = {}) {
  if (command === "help") return { skill: "overnight-hold", version: "1.0.2", commands: OPTIONS,
    usage: "node <技能目录>/scripts/overnight.mjs <command> [--workspace <工作目录>] [options]",
    defaults: "腾讯财经（无需密钥）、创业板、10万元、候选10名、持股3只；config.json 位于工作目录 .overnight-hold/",
    input: "--input 支持 JSON 文件或 -（标准输入）；相对输入路径相对 workspace",
    confirmation: "simulation --action confirm 返回本机用户确认页；模型不得提交确认表单" };
  const { workspace, stateDir, configFile, config } = settings(opts);
  if (command === "doctor") {
    const [major, minor] = process.versions.node.split(".").map(Number);
    const supportedNode = major === 22 && minor >= 19 || major >= 24;
    let sqlite = false;
    try { const { DatabaseSync } = await import("node:sqlite"); const db = new DatabaseSync(":memory:"); db.close(); sqlite = true; } catch { /* 只检测运行时，不创建账本。 */ }
    let keyConfigured = false;
    if (config.market.provider === "klineapi") {
      try { keyConfigured = Boolean(resolveApiKey()); } catch { /* 不打印密钥内容。 */ }
    }
    return { node: process.version, supportedNode, sqlite, ready: supportedNode && sqlite && (config.market.provider !== "klineapi" || keyConfigured),
      workspace, stateDir, configFile, provider: config.market.provider, keyConfigured,
      warnings: [...(!supportedNode || !sqlite ? ["需要 Node.js 22.19+（22系列）或24+，并支持 node:sqlite"] : []),
        ...(config.market.provider === "klineapi" && !keyConfigured ? ["所选 KLineAPI 缺少密钥；配置环境变量或使用默认的腾讯财经"] : []),
        "模拟交易确认页须由用户在脚本所在电脑的浏览器打开；远程或无浏览器环境仅使用准备、复核、取消"] };
  }
  if (command === "strategy") {
    const section = opts.section ?? "all";
    if (!["all", "params", "plan", "fees", "fields"].includes(section)) throw new Error("section 必须是 all/params/plan/fees/fields");
    if (section === "fields") return { fields: FIELD_ALIASES };
    if (section !== "all") return { [section]: config[section] };
    return { skill: "overnight-hold", version: "1.0.2", sourceEngine: "dsh-overnight-hold/0.4.1", workspace, stateDir, config,
      boards: BOARD_CONFIG, fields: FIELD_ALIASES, scoring: { maxScore: 100, steps: STEP_NAMES, rubric: "s1=5 s2=10 s3=10 s4=0 s5/s6/s7/s8=15 each x1=10 x2=5" } };
  }
  if (command === "fetch") {
    const action = opts.action ?? "snapshot", options = marketOptions(config), source = MARKET_PROVIDERS[options.provider];
    if (action === "indexes") return { ...await fetchIndexData(options), source };
    if (["kline", "minutes"].includes(action)) {
      if (!opts.code) throw new Error(`${action} 需要 --code`);
      const code = fullCode(opts.code);
      return action === "kline" ? { code, source, kline: await fetchKline(code, { ...options, count: opts.count === undefined ? 80 : integer(opts.count, "count", 20, 320) }) }
        : { code, source, minutes: await fetchMinutes(code, options) };
    }
    if (action !== "snapshot") throw new Error("action 必须是 snapshot/kline/minutes/indexes");
    const codes = codesFrom(opts.codes);
    return { ...await fetchBoardSnapshot(config.params.board, { ...options, codes }), scope: codes ? "specified-codes" : "board" };
  }
  if (command === "screen") {
    const topN = opts.top === undefined ? undefined : integer(opts.top, "候选数量", 1, 80);
    let result;
    if (opts.input) {
      if (opts.codes) throw new Error("离线筛选不接受 --codes，请在输入中提供完整候选数组");
      const input = loadJson(opts.input, workspace), data = Array.isArray(input) ? { candidates: input } : object(input, "离线数据");
      onlyKeys(data, ["candidates", "indexData", "tradeDate"], "离线数据");
      if (!Array.isArray(data.candidates)) throw new Error("离线数据需要 candidates 数组");
      if (!opts["trade-date"] && !data.tradeDate) throw new Error("离线筛选必须提供 tradeDate 或 --trade-date，不用今天日期替代历史数据");
      if (opts["trade-date"] && data.tradeDate && opts["trade-date"] !== data.tradeDate) throw new Error("命令日期与离线数据 tradeDate 不一致");
      const tradeDate = checkedDate(opts["trade-date"] ?? data.tradeDate);
      result = { ...screenCandidates(data.candidates, config, { tradeDate, topN, indexData: data.indexData, allowEmpty: true }), source: "离线输入", marketProvider: "offline", scope: "input" };
      result.warnings.push("离线输入只用于研究或复盘，不代表当日实时行情；模拟订单仍须重新取得当日行情");
    } else {
      if (opts["trade-date"]) throw new Error("实时筛选使用行情自己的交易日；历史复盘请用 --input");
      const codes = codesFrom(opts.codes);
      result = { ...await screenLive(config, { codes, topN }), scope: codes ? "specified-codes" : "board" };
      if (codes) result.warnings.push("本次只扫描指定代码，不能称为整个板块的排名");
    }
    const { quoteSnapshot, ...screen } = result;
    if (opts["no-persist"]) return { ...screen, snapshot: null, quoteSnapshotFile: null };
    const { archiveRecommendation } = await archives();
    const saved = archiveRecommendation(stateDir, { ...screen,
      paramsForPlan: { capital: config.capital, topN: config.topN, maxPositionPct: config.maxPositionPct, cashBufferPct: config.cashBufferPct, plan: config.plan, fees: config.fees } });
    const snapshot = writeJsonAtomic(join(ensureDir(join(stateDir, "screens")), `${checkedDate(saved.tradeDate)}.json`), saved);
    const quoteSnapshotFile = quoteSnapshot ? writeJsonAtomic(join(ensureDir(join(stateDir, "quotes")), `${saved.board}-${saved.tradeDate}.json`),
      { board: saved.board, tradeDate: saved.tradeDate, stocks: quoteSnapshot, quote_fetch: saved.market.quote_fetch }) : null;
    return { ...saved, snapshot, quoteSnapshotFile };
  }
  if (command === "plan") {
    let tradeDate = checkedDate(opts["trade-date"]), picks, sourceScreen = null, source = "输入 picks";
    if (opts.input && opts["recommendation-id"]) throw new Error("--input 与 --recommendation-id 不能同时使用");
    if (opts.input) {
      const input = loadJson(opts.input, workspace);
      if (!Array.isArray(input)) throw new Error("计划输入必须是 picks 数组");
      picks = input;
    } else if (opts["recommendation-id"]) {
      sourceScreen = await database(stateDir, (db) => db.getRecommendation(opts["recommendation-id"]));
      if (!sourceScreen) throw new Error("推荐记录不存在");
      if (sourceScreen.tradeDate !== tradeDate) throw new Error("推荐交易日不匹配；历史计划请显式给 --trade-date");
      picks = sourceScreen.top; source = sourceScreen.recommendationId;
    } else {
      source = join(stateDir, "screens", `${tradeDate}.json`);
      sourceScreen = readJson(source);
      if (!Array.isArray(sourceScreen?.top)) throw new Error("没有该交易日的筛选快照，请先 screen；历史计划请显式给 --trade-date");
      picks = sourceScreen.top;
    }
    const capital = Number(opts.capital ?? config.capital);
    const params = { ...config, topN: opts.holdings === undefined ? config.topN : integer(opts.holdings, "持股数量", 1, 10) };
    const plan = { ...buildPlan({ picks, params, capital, tradeDate }), source,
      ...(sourceScreen?.recommendationId ? { recommendationId: sourceScreen.recommendationId, screenGeneratedAt: sourceScreen.generatedAt } : {}) };
    if (!opts["no-persist"]) {
      plan.saved = writeJsonAtomic(join(ensureDir(join(stateDir, "plans")), `${tradeDate}.json`), plan);
      const { archiveRecommendationPlan } = await archives();
      archiveRecommendationPlan(stateDir, plan, sourceScreen);
    } else plan.saved = null;
    return plan;
  }
  if (command === "history") {
    const limit = opts.limit === undefined ? 20 : integer(opts.limit, "limit", 1, 1000);
    const { importRecommendationFiles, recommendationSummary } = await archives();
    return database(stateDir, (db) => {
      importRecommendationFiles(stateDir, db);
      if (opts["recommendation-id"]) {
        const screen = db.getRecommendation(opts["recommendation-id"]);
        if (!screen) throw new Error("推荐记录不存在");
        return { screen, plan: db.getPlan(screen.recommendationId) };
      }
      return { records: db.listRecommendations(limit).map(recommendationSummary), limit };
    });
  }
  if (command === "journal") {
    const action = opts.action ?? "list";
    if (action === "list") return listEntries(stateDir, opts.limit === undefined ? 20 : integer(opts.limit, "limit", 1, 1000));
    if (action === "stats") return summarizeJournal(stateDir, config);
    if (action !== "record" || !opts.input) throw new Error("journal action 必须是 list/stats/record；record 需要 --input");
    const entries = loadJson(opts.input, workspace);
    if (!Array.isArray(entries) || !entries.length) throw new Error("成交日志输入必须是非空数组");
    for (const entry of entries) {
      object(entry, "成交记录"); checkedDate(entry.tradeDate);
      if (!entry.tradeDate) throw new Error("真实成交必须提供 tradeDate");
      if (!/^\d{6}$/.test(entry.code ?? "") || !Number.isSafeInteger(entry.shares) || entry.shares <= 0) throw new Error("成交记录需要六位 code 和正整数 shares");
    }
    return recordEntries(stateDir, entries);
  }
  if (command === "simulation") {
    const action = opts.action ?? "account";
    if (action === "account") return database(stateDir, (db) => { db.expireOrders(); return db.summary(config.capital); });
    if (action === "refresh") {
      const positions = await database(stateDir, (db) => db.positions()), quotes = [], warnings = [];
      for (const p of positions) {
        try { quotes.push(await currentQuote(p.code, config)); }
        catch (error) { warnings.push(`${p.code}：${error.message}；保留上次估值`); }
      }
      return { account: await database(stateDir, (db) => quotes.length ? db.markToMarket(quotes, config.capital) : db.summary(config.capital)), warnings };
    }
    if (!["prepare", "review", "confirm", "cancel"].includes(action)) throw new Error("action 必须是 account/refresh/prepare/review/confirm/cancel");
    if (action === "prepare") {
      if (!opts.code || !opts.side || !opts.shares) throw new Error("prepare 需要 --code --side --shares；买入还需要 --recommendation-id");
      const code = fullCode(opts.code).slice(2), shares = integer(opts.shares, "shares", 100, 100000000);
      if (!["buy", "sell"].includes(opts.side) || shares % 100 !== 0) throw new Error("模拟订单方向为 buy/sell，股数为100股整手");
      const quote = await currentQuote(code, config), { importRecommendationFiles } = await archives();
      return database(stateDir, (db) => {
        importRecommendationFiles(stateDir, db);
        const prepared = db.prepareOrder({ code, shares, side: opts.side, recommendationId: opts["recommendation-id"] }, config, quote);
        return { order: prepared.order, nextStep: "尚未成交；confirm 打开本机确认页供用户核对并点击，或 cancel 取消" };
      });
    }
    if (!opts["order-id"]) throw new Error(`${action} 需要 --order-id`);
    if (action === "cancel") return database(stateDir, (db) => ({ order: db.cancelOrder(opts["order-id"]) }));
    const original = await database(stateDir, (db) => db.getOrder(opts["order-id"]));
    if (!original) throw new Error("模拟订单不存在");
    if (action === "confirm" && original.status === "filled") return { order: original, duplicate: true };
    if (!["pending", "expired"].includes(original.status)) throw new Error("订单已取消或成交，不能重新报价");
    const quote = await currentQuote(original.code, config);
    const reviewed = await database(stateDir, (db) => db.reviewOrder(original.id, config, quote));
    if (action === "review") return { order: reviewed.order, nextStep: "仅复核，尚未成交；confirm 会重新取价并生成用户确认页" };
    const started = await startConfirmation({ stateDir, config, order: reviewed.order, confirmationToken: reviewed.confirmationToken });
    return { ...started, nextStep: "请用户在本机浏览器打开 confirmationUrl，亲自核对并点击确认；模型不得提交表单。随后 account 查询实际状态" };
  }
  throw new Error(`未知命令 ${command}`);
}
if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) {
  try { const { command, opts } = parseArgs(process.argv.slice(2)); console.log(JSON.stringify(await runCommand(command, opts), null, 2)); }
  catch (error) { console.error(JSON.stringify({ error: error.message })); process.exitCode = 1; }
}
