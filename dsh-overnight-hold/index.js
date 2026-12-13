/**
 * dsh-overnight-hold：隔夜持股量化策略插件。
 *
 * 宿主插件契约：导出 name / inject / Config / apply(ctx, config)。
 * 策略计算在 lib/strategy.js 与 lib/engine.js，日志与统计在 lib/journal.js，方法段落注入在 lib/prompt.js；
 * 本文件只负责接线路由：系统提示一段 + 七个工具，新增信号或数据源时不必改这里。
 */
import { defineTool } from "@deepseek-ai/dsh-tools";
import { isAbsolute, join } from "node:path";
import { fetchBoardSnapshot, fetchIndexData, fetchKline, fetchMinutes, screenLive, marketOptions, MARKET_PROVIDERS } from "./lib/market.js";
import { BOARD_CONFIG, STEP_NAMES } from "./lib/strategy.js";
import { Config, effectiveConfig } from "./lib/config.js";
import { buildPlan, FIELD_ALIASES, screenCandidates } from "./lib/engine.js";
import { listEntries, recordEntries, summarizeJournal } from "./lib/journal.js";
import { withDatabase } from "./lib/database.js";
import { confirmChatOrder } from "./lib/chat-trading.js";
import { archiveRecommendation, archiveRecommendationPlan, importRecommendationFiles } from "./lib/recommendations.js";
import { METHODOLOGY } from "./lib/prompt.js";
import { ensureDir, readJson, writeJsonAtomic } from "./lib/store.js";
import { executeBacktest, getBacktest, listBacktests } from "./lib/backtest-service.js";

export const name = "overnight-hold";
export const inject = ["tools", "systemPrompt", "userQuestions"];
export { Config };

const VERSION = "0.5.0";
function checkedDate(value) {
  const date = value ?? shanghaiDate();
  const timestamp = typeof date === "string" ? Date.parse(date + "T00:00:00Z") : NaN;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(date)) || !Number.isFinite(timestamp) || new Date(timestamp).toISOString().slice(0, 10) !== date) {
    throw new Error("tradeDate 必须是有效 YYYY-MM-DD 日期");
  }
  return date;
}
const json = (value) => JSON.parse(JSON.stringify(value));
const asJsonResult = (value) => [{ type: "text", text: JSON.stringify(json(value)) }];

function shanghaiDate(date = new Date()) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Shanghai" }).format(date);
}

/**
 * 挂载插件：注入策略方法段落，注册行情、策略自述、筛选、计划与日志七个工具。
 * @param {import("@deepseek-ai/cordis").Context} ctx 已注入 tools / systemPrompt 的上下文
 * @param {object} config Loader 用 Config 校验后的插件行配置
 */
export function apply(ctx, config) {
  const currentParams = () => effectiveConfig(config);
  currentParams(); // 在挂载时校验；以后每个工具调用各自捕获一次当前参数。
  ctx.inject?.(["settings"], (child) => {
    if (typeof child.settings?.configure === "function") child.effect(() => child.settings.configure({ auto: false }, ctx.fiber));
  });

  ctx.inject?.(["sessions", "workingDirectory", "typert"], async (child) => {
    const { OvernightTradingService } = await import("./lib/trading-service.js");
    new OvernightTradingService(child, currentParams);
  });

  /**
   * 状态目录按「调用会话的工作目录」解析，而不是插件加载时进程的 cwd，
   * 否则所有会话的快照与日志都会落到 profile 目录里。
   * @param {object} exec 工具执行上下文
   */
  const pathsFor = (exec) => {
    const params = currentParams();
    const workingDirectory = ctx.get("workingDirectory");
    const session = exec?.agent?.session;
    const base = workingDirectory && session ? workingDirectory.get(session) : process.cwd();
    const stateDir = isAbsolute(params.stateDir) ? params.stateDir : join(base, params.stateDir);
    return { workspace: base, stateDir, screensDir: join(stateDir, "screens"), plansDir: join(stateDir, "plans") };
  };

  ctx.systemPrompt.section({
    name: "overnight-hold:method",
    order: currentParams().promptOrder,
    text: METHODOLOGY,
  });

  const register = (definition) => ctx.tools.register(defineTool(definition));

  register({
    name: "overnight_strategy",
    description:
      "读取本插件当前的策略参数、流水线阶段、候选字段别名与后续扩展点。改参数请改 profile 的插件配置，不要在对话里临时改阈值。",
    parameters: {
      section: {
        type: "string",
        enum: ["all", "params", "plan", "fees", "fields"],
        description: "只看某一段配置；默认返回全部",
      },
    },
    output: { schema: { type: "json" }, render: (_args, value) => asJsonResult(value) },
    isConcurrencySafe: () => true,
    async execute(args, exec) {
      const params = currentParams();
      const section = args.section ?? "all";
      const { stateDir } = pathsFor(exec);
      const base = {
        plugin: "dsh-overnight-hold",
        version: VERSION,
        stateDir,
        pipeline: [
          { stage: "universe", tool: "overnight_fetch", output: `${MARKET_PROVIDERS[params.market.provider]}板块行情快照、日K、分时与指数` },
          { stage: "screen", tool: "overnight_screen", output: "通过者与拒绝原因" },
          { stage: "plan", tool: "overnight_plan", output: "整手仓位与卖出纪律" },
          { stage: "execute", tool: "overnight_journal", output: "成交回报" },
          { stage: "review", tool: "overnight_journal", output: "胜率、均收益、盈亏比" },
        ],
        scoring: { maxScore: 100, steps: STEP_NAMES, rubric: "s1=5 s2=10 s3=10 s4=0 s5/s6/s7/s8=15 each x1=10 x2=5" },
        boards: BOARD_CONFIG,
        backtest: { tool: "overnight_backtest", input: "工作区内历史JSON，schemaVersion=1", signalTime: "14:50", slippageBps: 5,
          exitRule: "次日开盘涨跌幅相对昨收触发退出，否则按配置清仓时间退出", isolatedLedger: true },
        extensions: ["历史回测通过 overnight_backtest 运行；腾讯历史日K不能单独还原历史尾盘快照与分时"],
        config: {
          market: params.market,
          capital: params.capital,
          topN: params.topN,
          maxPositionPct: params.maxPositionPct,
          cashBufferPct: params.cashBufferPct,
          params: params.params,
          plan: params.plan,
          fees: params.fees,
        },
      };
      if (section === "all") return { ...base, fields: FIELD_ALIASES };
      if (section === "fields") return { fields: FIELD_ALIASES };
      return { [section]: base.config[section] };
    },
  });

  const saveScreen = (result, exec, persist, params) => {
    const { quoteSnapshot, ...screen } = result;
    if (persist === false) return { ...screen, snapshot: null, quoteSnapshotFile: null };
    const { screensDir } = pathsFor(exec);
    const archived = archiveRecommendation(pathsFor(exec).stateDir, {
      ...screen, paramsForPlan: { capital: params.capital, topN: params.topN, maxPositionPct: params.maxPositionPct, cashBufferPct: params.cashBufferPct, plan: params.plan, fees: params.fees },
    });
    const file = writeJsonAtomic(join(ensureDir(screensDir), `${checkedDate(result.tradeDate)}.json`), archived);
    let quoteSnapshotFile = null;
    if (quoteSnapshot) quoteSnapshotFile = writeJsonAtomic(join(ensureDir(join(pathsFor(exec).stateDir, "quotes")), `${result.board}-${result.tradeDate}.json`), {
      board: result.board, tradeDate: result.tradeDate, stocks: quoteSnapshot, quote_fetch: result.market.quote_fetch,
    });
    return { ...archived, snapshot: file, quoteSnapshotFile };
  };

  register({
    name: "overnight_backtest",
    description: "历史八步法回测：run读取工作区历史JSON并独立模拟资金及次日退出；list/get查历史及分页明细。默认14:50选股、14:51分钟价加滑点成交。不改动模拟账户或真实日志。仅历史日K不足以回测。",
    parameters: {
      action: { type: "string", enum: ["run", "list", "get"], required: true, description: "run运行；list查历史；get查结果或导出" },
      inputFile: { type: "string", description: "run必填，当前会话工作区内schemaVersion=1的历史JSON路径" },
      startDate: { type: "string", description: "YYYY-MM-DD；默认输入第一个交易日" },
      endDate: { type: "string", description: "YYYY-MM-DD；默认输入最后交易日，期末未平仓按收盘估值" },
      capital: { type: "number", description: "覆盖本次初始资金（元）" },
      topN: { type: "integer", description: "本次最多持股数量1–10，与候选榜数量分开" },
      signalTime: { type: "string", description: "默认14:50；选股和下一分钟成交都须在买入窗口内" },
      slippageBps: { type: "number", description: "双边滑点，默认5基点，范围0–100" },
      persist: { type: "boolean", description: "默认保存独立回测；false完整返回且不写文件" },
      runId: { type: "string", description: "get必填的回测ID" },
      section: { type: "string", enum: ["summary", "daily", "trades", "positions"], description: "get默认summary；daily/trades/positions分页" },
      offset: { type: "integer", description: "分页偏移，默认0" },
      limit: { type: "integer", description: "list默认20，get默认100；范围1–1000" },
      format: { type: "string", enum: ["json", "csv"], description: "get导出JSON或trades/daily CSV；省略返回结构化数据" },
    },
    timeoutMs: 180000,
    isConcurrencySafe: (args) => args.action !== "run",
    output: { schema: { type: "json" }, render: (_args, value) => asJsonResult(value) },
    async execute(args, exec) {
      const params = currentParams(), paths = pathsFor(exec);
      if (args.action === "run") return executeBacktest({ ...paths, params, request: args });
      if (args.action === "list") return listBacktests(paths.stateDir, args.limit);
      if (args.action === "get") return getBacktest(paths.stateDir, args);
      throw new Error("回测action必须是run/list/get");
    },
  });

  register({
    name: "overnight_fetch",
    description: "通过配置的KLineAPI或腾讯财经获取板块快照、日K、当日分时或指数。默认创业板快照；筛选请用 overnight_screen。只取行情，不下单。",
    parameters: {
      action: { type: "string", enum: ["snapshot", "kline", "minutes", "indexes"], description: "默认 snapshot" },
      board: { type: "string", enum: ["cyb", "main", "scb", "all"], description: "覆盖本次取数市场" },
      codes: { type: "json", description: "快照可选沪深代码数组；省略扫描整板" },
      code: { type: "string", description: "kline/minutes 必填，如 sz300750 或 300750" },
      count: { type: "integer", description: "日K数量，20–320，默认80" },
    },
    output: { schema: { type: "json" }, render: (_args, value) => asJsonResult(value) },
    isConcurrencySafe: () => true,
    async execute(args) {
      const params = currentParams();
      const action = args.action ?? "snapshot";
      if (action === "kline" || action === "minutes") {
        if (!args.code) throw new Error(`${action} 需要 code`);
        return action === "kline" ? { code: args.code, source: MARKET_PROVIDERS[params.market.provider], kline: await fetchKline(args.code, { ...marketOptions(params), count: args.count }) }
          : { code: args.code, source: MARKET_PROVIDERS[params.market.provider], minutes: await fetchMinutes(args.code, marketOptions(params)) };
      }
      if (action === "indexes") return fetchIndexData(marketOptions(params));
      if (action !== "snapshot") throw new Error("未知取数 action");
      if (args.codes !== undefined && (!Array.isArray(args.codes) || !args.codes.length)) throw new Error("codes 必须是非空数组");
      return fetchBoardSnapshot(args.board ?? params.params.board, { ...marketOptions(params), codes: args.codes });
    },
  });

  register({
    name: "overnight_screen",
    description: "尾盘八步法：不传 candidates 时按配置行情源自动扫描并取日K/分时；传快照时可带 kline/minutes 与 indexData 离线筛选。返回100分排名、逐步解释、拒绝原因及数据缺口。",
    parameters: {
      candidates: { type: "json", description: "可选快照数组，使用 market.py 字段：code、price、pct、vol_ratio、turnover、float_mv（元）、amplitude、buy_ratio、volume（手）、open、prev_close、quote_time，可嵌入 kline/minutes" },
      indexData: { type: "json", description: "离线指数，按 sh000001/sz399001/sz399006 索引，含 prev_close/minutes" },
      board: { type: "string", enum: ["cyb", "main", "scb", "all"], description: "本次市场，省略取配置" },
      codes: { type: "json", description: "自动取数时可选代码范围；省略整板扫描" },
      tradeDate: { type: "string", description: "交易日 YYYY-MM-DD；实时模式省略取行情日期" },
      topN: { type: "integer", description: "本次候选榜数量1–80；默认 params.top_n，与持股数量分开" },
      persist: { type: "boolean", description: "默认保存筛选快照供计划使用" },
    },
    output: { schema: { type: "json" }, render: (_args, value) => asJsonResult(value) },
    async execute(args, exec) {
      const params = currentParams();
      if (args.tradeDate !== undefined) checkedDate(args.tradeDate);
      if (args.topN !== undefined && (!Number.isInteger(args.topN) || args.topN < 1 || args.topN > 80)) throw new Error("候选数量必须是1–80的整数");
      const config = args.board === undefined ? params : { ...params, params: { ...params.params, board: args.board } };
      if (args.codes !== undefined && (!Array.isArray(args.codes) || !args.codes.length)) throw new Error("codes 必须是非空数组");
      const result = args.candidates !== undefined
        ? screenCandidates(args.candidates, config, { tradeDate: checkedDate(args.tradeDate), topN: args.topN, indexData: args.indexData })
        : await screenLive(config, { codes: args.codes, tradeDate: args.tradeDate, topN: args.topN });
      return saveScreen(result, exec, args.persist, params);
    },
  });

  register({
    name: "overnight_plan",
    description:
      "按持股数量、单票上限与现金缓冲，把入选标的换算成整手仓位、费用估算与次日卖出纪律。不传 picks 时读取指定交易日（默认今天）快照，避免使用过期信号。",
    parameters: {
      tradeDate: { type: "string", description: "交易日 YYYY-MM-DD；配合快照定位" },
      picks: {
        type: "json",
        description: "入选标的数组，元素至少含 code、name、price；省略则用指定交易日（默认今天）快照的 top",
      },
      capital: { type: "number", description: "本次可用资金（元），覆盖配置里的 capital" },
      topN: { type: "integer", description: "持股数量，覆盖配置里的 topN" },
      persist: { type: "boolean", description: "是否把计划写入 plans/，默认写入" },
    },
    output: { schema: { type: "json" }, render: (_args, value) => asJsonResult(value) },
    async execute(args, exec) {
      const params = currentParams();
      const { screensDir, plansDir } = pathsFor(exec);
      let picks = args.picks;
      let sourceScreen = null;
      let tradeDate = checkedDate(args.tradeDate);
      let source = "传入的 picks";
      if (picks !== undefined && !Array.isArray(picks)) throw new Error("picks 必须是数组");
      if (picks === undefined) {
        const file = join(screensDir, `${tradeDate}.json`);
        const snapshot = file ? readJson(file, null) : null;
        if (!snapshot || !Array.isArray(snapshot.top)) {
          throw new Error("没有可用的筛选快照：先调用 overnight_screen，或直接传入 picks（历史复盘请显式指定 tradeDate）");
        }
        picks = snapshot.top;
        sourceScreen = snapshot;
        tradeDate = args.tradeDate ?? snapshot.tradeDate ?? tradeDate;
        source = file;
      }
      const capital = Number(args.capital ?? params.capital);
      if (!Number.isFinite(capital) || capital <= 0) throw new Error("capital 必须是正数（元）");
      const effective = args.topN === undefined ? params : { ...params, topN: args.topN };
      const plan = { ...buildPlan({ picks, params: effective, capital, tradeDate }),
        ...(sourceScreen?.recommendationId ? { recommendationId: sourceScreen.recommendationId, screenGeneratedAt: sourceScreen.generatedAt } : {}) };

      let saved = null;
      if (args.persist !== false) {
        saved = writeJsonAtomic(join(ensureDir(plansDir), `${tradeDate}.json`), { ...plan, source });
        archiveRecommendationPlan(pathsFor(exec).stateDir, { ...plan, source }, sourceScreen);
      }
      return { ...plan, source, saved };
    },
  });

  register({
    name: "overnight_simulation",
    description: "模拟账户：account读账户，prepare准备订单，review复核报价，confirm在当前chat展示用户确认卡片，只有用户点击确认才模拟成交；cancel取消订单。不会发送真实股票订单。",
    parameters: {
      action: { type: "string", enum: ["account", "prepare", "review", "confirm", "cancel"], required: true, description: "prepare不成交；confirm携带orderId向用户展示chat确认卡片；review重新取价；cancel取消订单" },
      recommendationId: { type: "string", description: "模拟买入对应的推荐记录id" },
      code: { type: "string", description: "六位股票代码" }, side: { type: "string", enum: ["buy", "sell"], description: "模拟买入或卖出" },
      shares: { type: "integer", description: "100股整手；用户确认前不会扣款" },
      orderId: { type: "string", description: "review/confirm/cancel必填，待确认订单id；confirm不能覆盖原订单股票或数量" },
    },
    timeoutMs: 180000,
    isConcurrencySafe: (args) => args.action === "account",
    output: { schema: { type: "json" }, render: (_args, value) => asJsonResult(value) },
    async execute(args, exec) {
      const params = currentParams(), { stateDir } = pathsFor(exec);
      if (args.action === "account") return withDatabase(stateDir, (db) => db.summary(params.capital));
      if (["cancel", "review", "confirm"].includes(args.action) && (typeof args.orderId !== "string" || !args.orderId)) throw new Error("需要有效的模拟订单orderId");
      if (args.action === "cancel") return withDatabase(stateDir, (db) => db.cancelOrder(args.orderId));
      const quoteFor = async (code, config) => {
        const quotes = await fetchBoardSnapshot("all", { ...marketOptions(config), codes: [code] });
        const quote = quotes.stocks[0];
        if (!quote) throw new Error("未获取有效行情");
        const day = quote.quote_time.slice(0,8), tradeDate = day.slice(0,4) + "-" + day.slice(4,6) + "-" + day.slice(6);
        if (tradeDate !== shanghaiDate() || !/^\d{14}$/.test(quote.quote_time)) throw new Error("行情不是当前交易日或缺少日期，不能准备模拟订单");
        return { code, name: quote.name, price: quote.price, quoteTime: quote.quote_time, tradeDate };
      };
      if (args.action === "confirm") return confirmChatOrder({ ctx, exec, stateDir, orderId: args.orderId, currentParams, quote: quoteFor });
      if (args.action === "review") {
        const order = withDatabase(stateDir, (db) => db.getOrder(args.orderId));
        if (!order) throw new Error("模拟订单不存在");
        const quote = await quoteFor(order.code, params);
        const reviewed = withDatabase(stateDir, (db) => db.reviewOrder(args.orderId, params, quote));
        return { order: reviewed.order, nextStep: "向用户展示订单详情；调用confirm可在当前chat中请求用户确认，尚未成交" };
      }
      if (args.action !== "prepare") throw new Error("模拟账户action无效");
      if (!/^\d{6}$/.test(args.code ?? "")) throw new Error("需要六位股票代码");
      const quote = await quoteFor(args.code, params);
      const prepared = withDatabase(stateDir, (db) => {
        importRecommendationFiles(stateDir, db);
        return db.prepareOrder(args, params, quote);
      });
      return { order: prepared.order, nextStep: "订单尚未成交。展示股票、方向、股数、报价和费用；调用confirm可在当前chat请求用户确认，也可在工作台确认或取消" };
    },
  });

  register({
    name: "overnight_journal",
    description:
      "记录成交回报、回看历史记录、汇总已平仓交易的胜率与盈亏比。记录动作只追加，不回改历史。",
    parameters: {
      action: {
        type: "string",
        enum: ["record", "list", "stats"],
        required: true,
        description: "record 追加成交；list 看最近记录；stats 汇总已平仓交易",
      },
      entries: {
        type: "json",
        description: "record 时必填：数组，元素含 tradeDate、code、name、action（buy/sell）、price、shares，可选 score、note",
      },
      limit: { type: "integer", description: "list 返回条数，默认 20" },
    },
    output: { schema: { type: "json" }, render: (_args, value) => asJsonResult(value) },
    async execute(args, exec) {
      const params = currentParams();
      const { stateDir } = pathsFor(exec);
      if (args.action === "record") {
        if (!Array.isArray(args.entries) || args.entries.length === 0) {
          throw new Error("record 需要非空 entries 数组");
        }
        return recordEntries(stateDir, args.entries);
      }
      if (args.action === "list") return listEntries(stateDir, args.limit ?? 20);
      return summarizeJournal(stateDir, params);
    },
  });
}
