/** 配置：用户给定 params 原名保存，候选榜 top_n 与建仓 topN 分开。 */
import { riskConfig, riskFields } from "./risk.js";
import { factorFields } from "./factors.js";
import Schema from "@deepseek-ai/schemastery";
import { DEFAULT_PARAMS } from "./engine.js";
import { strategyParams } from "./strategy.js";
const num = (value, description, min = 0, max) => {
  let s = Schema.number().default(value).description(description).min(min);
  if (max !== undefined) s = s.max(max);
  return s;
};
const p = DEFAULT_PARAMS.params, plan = DEFAULT_PARAMS.plan, fees = DEFAULT_PARAMS.fees;
export const Config = Schema.object({
  stateDir: Schema.string().default(".overnight-hold").description("状态目录，相对调用会话工作目录").volatile(),
  market: Schema.object({
    provider: Schema.string().default("tencent").description("行情接口：tencent（默认，无需密钥）/ klineapi；密钥仅在宿主环境配置"),
    requestIntervalMs: num(DEFAULT_PARAMS.market.requestIntervalMs, "腾讯行情请求间隔（毫秒，0–60000 的整数；含重试及同花顺回退）", 0, 60000),
  }).description("行情数据源").volatile(),
  promptOrder: num(6100, "策略提示排序"), capital: num(100000, "单日可用资金（元）", 1).volatile(),
  topN: num(3, "实际持股数量上限，与候选榜数量分开", 1, 10).volatile(),
  maxPositionPct: num(35, "单票市值上限（%）", 5, 100).volatile(), cashBufferPct: num(20, "现金缓冲（%）", 0, 90).volatile(),
  risk: Schema.object(Object.fromEntries(Object.entries(riskFields).map(([k,[v,label,min,max]])=>[k,
    typeof v==="boolean" ? Schema.boolean().default(v).description(label) : num(v,label,min,max)
  ]))).description("V2.1 账户风控与研究").volatile(),
  params: Schema.object({
    board: Schema.string().default(p.board).description("市场：cyb 创业板 / main 沪深主板 / scb 科创板 / all 两者"),
    pct_min: num(p.pct_min, "涨幅下限（%）"), pct_max: num(p.pct_max, "涨幅上限（%）"),
    vr_min: num(p.vr_min, "量比下限"), turnover_min: num(p.turnover_min, "换手率下限（%）"), turnover_max: num(p.turnover_max, "换手率上限（%）"),
    mv_min: num(p.mv_min, "流通市值下限（亿）"), mv_max: num(p.mv_max, "流通市值上限（亿）"),
    amp_min: num(p.amp_min, "振幅下限（%）"), amp_max: num(p.amp_max, "振幅上限（%）"), buy_ratio_min: num(p.buy_ratio_min, "外盘/内盘下限"),
    exclude_st: Schema.boolean().default(p.exclude_st).description("剔除 ST / 退市风险"),
    watch_enabled: Schema.boolean().default(p.watch_enabled).description("启用潜力候选观察池"),
    watch_turnover_min: num(p.watch_turnover_min, "观察池换手率下限（%）", 0, 100),
    watch_pct_max: num(p.watch_pct_max, "观察池涨幅上限（%）", 0, 100),
    s5_required: Schema.boolean().default(false).description("⑤ 成交量持续放大必须满足"),
    s6_required: Schema.boolean().default(false).description("⑥ 均线多头排列必须满足"),
    s7_required: Schema.boolean().default(false).description("⑦ 分时强于大盘且站稳均价线必须满足"),
    s8_required: Schema.boolean().default(false).description("⑧ 尾盘创新高且站稳均价线必须满足"),
    s7_ratio: num(p.s7_ratio, "第⑦步时间占比阈值（%）", 0, 100), top_n: num(p.top_n, "候选榜数量", 1, 80),
    scoring_version: Schema.string().default(p.scoring_version).description("评分引擎版本：v2（增强风控） / v1（原Python基准）"),
    toi_enabled: Schema.boolean().default(p.toi_enabled).description("V2 低 TOI 扣基础分（前 20 个交易日，至少 4 次事件，低于 −0.5 扣 5 分）"),
    min_score: num(p.min_score, "常规最低基础分（V2 满分 93，超过满分将不建仓）", 0, 100),
    min_amount_wan: num(p.min_amount_wan, "最小日成交额（万元）", 0),
    min_list_bars: num(p.min_list_bars, "次新股门槛（最少有效日K根数）", 0, 120),
    max_bias_ma5: num(p.max_bias_ma5, "评分用 · MA5 最大乖离（%）", 0),
    max_bias_ma20: num(p.max_bias_ma20, "评分用 · MA20 最大乖离（%）", 0),
    max_tail_pullback: num(p.max_tail_pullback, "评分用 · 尾盘最大回落（%）", 0),
    min_close_pos: num(p.min_close_pos, "评分用 · 最低日内位置（0-1）", 0, 1),
    max_vol_expand: num(p.max_vol_expand, "今日量相对前5日均量上限（倍）", 0),
    max_corr: num(p.max_corr, "建仓标的20日收益最大相关性（0.1-1）", 0.1, 1),
    regime_control: Schema.boolean().default(p.regime_control).description("启用大盘情绪与市场广度动态仓位风控"),
    ...Object.fromEntries(factorFields.map(f => [f.param, typeof f.default === "boolean"
      ? Schema.boolean().default(f.default).description(f.name + " · " + f.label)
      : num(f.default, f.name + " · " + f.label, f.min, f.max)])),
  }).description("尾盘八步法：快照筛选与日K/分时深度校验").volatile(),
  plan: Schema.object({
    entryWindow: Schema.string().default(plan.entryWindow).description("尾盘买入窗口"), exitWindow: Schema.string().default(plan.exitWindow).description("次日卖出窗口"),
    forceExitTime: Schema.string().default(plan.forceExitTime).description("无条件清仓时间"),
    takeProfitGapPct: num(plan.takeProfitGapPct, "次日开盘止盈（%）"), stopLossGapPct: num(plan.stopLossGapPct, "次日开盘止损（%）"),
    maxHoldDays: num(plan.maxHoldDays, "最长持有交易日", 1),
  }).description("交易纪律").volatile(),
  fees: Schema.object({ commissionRate: num(fees.commissionRate, "双边佣金费率"), minCommission: num(fees.minCommission, "单笔最低佣金（元）"),
    stampDutyRate: num(fees.stampDutyRate, "卖出印花税率"), transferFeeRate: num(fees.transferFeeRate, "双边过户费率") }).description("估算费用").volatile(),
});
/** 解包宿主 Volatile 值；每次调用读取 get()，保持运行中的工具与表单一致。 */
export function plainConfig(value) {
  // 与宿主 cosmokit.isVolatile 一致：引用用共享写入 Symbol 标识，没有 watch()。
  if (value && typeof value === "object" && Symbol.for("cosmokit.volatile.write") in value && typeof value.get === "function") {
    return plainConfig(value.get());
  }
  if (Array.isArray(value)) return value.map(plainConfig);
  if (value && typeof value === "object") return Object.fromEntries(Object.entries(value).map(([key, child]) => [key, plainConfig(child)]));
  return value;
}
export function effectiveConfig(config = {}) {
  config = plainConfig(config);
  const result = { stateDir: String(config.stateDir ?? ".overnight-hold"), promptOrder: Number(config.promptOrder ?? 6100),
    market: { provider: String(config.market?.provider ?? "tencent"),
      requestIntervalMs: Number(config.market?.requestIntervalMs ?? DEFAULT_PARAMS.market.requestIntervalMs) },
    capital: Number(config.capital ?? 100000), topN: Number(config.topN ?? 3), maxPositionPct: Number(config.maxPositionPct ?? 35), cashBufferPct: Number(config.cashBufferPct ?? 20),
    risk:riskConfig(config.risk), params: strategyParams({ params: config.params ?? {} }), plan: { ...DEFAULT_PARAMS.plan, ...config.plan }, fees: { ...DEFAULT_PARAMS.fees, ...config.fees } };
  if (!Number.isFinite(result.capital) || result.capital <= 0) throw new Error("capital 必须是正数");
  if (!["tencent", "klineapi"].includes(result.market.provider)) throw new Error("行情接口必须是 tencent 或 klineapi");
  if (!Number.isInteger(result.market.requestIntervalMs) || result.market.requestIntervalMs < 0 || result.market.requestIntervalMs > 60000)
    throw new Error("腾讯行情请求间隔必须是 0–60000 的整数（毫秒）");
  if (!Number.isInteger(result.topN) || result.topN < 1 || result.topN > 10) throw new Error("持股数量必须是 1–10 的整数");
  if (!Number.isFinite(result.maxPositionPct) || result.maxPositionPct < 5 || result.maxPositionPct > 100 || !Number.isFinite(result.cashBufferPct) || result.cashBufferPct < 0 || result.cashBufferPct > 90) throw new Error("仓位与现金缓冲超出有效范围");
  for (const [key, value] of Object.entries(result.fees)) if (!Number.isFinite(value) || value < 0) throw new Error(`${key} 必须是非负数字`);
  for (const key of ["takeProfitGapPct", "stopLossGapPct", "maxHoldDays"]) {
    if (!Number.isFinite(result.plan[key]) || result.plan[key] < (key === "maxHoldDays" ? 1 : 0)) throw new Error(`${key} 超出有效范围`);
  }
  if (!Number.isInteger(result.plan.maxHoldDays)) throw new Error("maxHoldDays 必须是整数");
  const validTime = (time) => typeof time === "string" && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time);
  for (const key of ["entryWindow", "exitWindow"]) {
    const pair = String(result.plan[key]).split("-");
    if (pair.length !== 2 || !pair.every(validTime) || pair[0] >= pair[1]) throw new Error(`${key} 必须是有效 HH:MM-HH:MM 窗口`);
  }
  if (!validTime(result.plan.forceExitTime)) throw new Error("forceExitTime 必须是有效 HH:MM 时间");
  return result;
}
