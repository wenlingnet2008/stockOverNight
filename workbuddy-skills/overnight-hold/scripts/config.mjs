/* 由项目 effectiveConfig 生成；WorkBuddy 不依赖 Harness Schema。 */
import { DEFAULT_PARAMS } from "./engine.js";
import { strategyParams } from "./strategy.js";
export function effectiveConfig(config = {}) {
  const result = { stateDir: String(config.stateDir ?? ".overnight-hold"), promptOrder: Number(config.promptOrder ?? 6100),
    market: { provider: String(config.market?.provider ?? "tencent") },
    capital: Number(config.capital ?? 100000), topN: Number(config.topN ?? 3), maxPositionPct: Number(config.maxPositionPct ?? 35), cashBufferPct: Number(config.cashBufferPct ?? 20),
    params: strategyParams({ params: config.params ?? {} }), plan: { ...DEFAULT_PARAMS.plan, ...config.plan }, fees: { ...DEFAULT_PARAMS.fees, ...config.fees } };
  if (!Number.isFinite(result.capital) || result.capital <= 0) throw new Error("capital 必须是正数");
  if (!["tencent", "klineapi"].includes(result.market.provider)) throw new Error("行情接口必须是 tencent 或 klineapi");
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
