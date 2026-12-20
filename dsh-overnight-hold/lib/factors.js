import { ifindFundamentals } from "./factor-ifind.js";
import { limitUpGene } from "./factor-limit-up.js";

// 新因子在这里注册一次。配置表单只打包元数据，计算函数留在服务端。
const registry = [limitUpGene, ifindFundamentals];
export const factorDefinitions = registry.map(({ evaluate, historyDays, params, prefix, bonus, ...meta }) => {
  const fields = {
    enabled: { label: "启用", default: true },
    ...params,
    bonus: { label: "排名加分", default: bonus, min: 0, max: 100 },
    required: { label: "必须满足", default: false },
  };
  return { ...meta, fields: Object.entries(fields).map(([key, field]) =>
    ({ ...field, key, param: prefix + "_" + key })) };
});
export const factorFields = factorDefinitions.flatMap(f => f.fields.map(field => ({ ...field, name: f.name })));
export const factorDefaults = Object.fromEntries(factorFields.map(f => [f.param, f.default]));
if (Object.keys(factorDefaults).length !== factorFields.length || new Set(registry.map(f => f.id)).size !== registry.length)
  throw new Error("重复的扩展因子或参数名");

export function validateFactors(p) {
  for (const { param, min, max } of factorFields) {
    if (min !== undefined && (!Number.isInteger(p[param]) || p[param] < min || p[param] > max))
      throw new Error(param + " 必须是 " + min + "–" + max + " 的整数");
  }
}

export function activeFactors(p) {
  if (p.scoring_version !== "v2") return [];
  return factorDefinitions.flatMap(({ fields, ...meta }) => {
    const { enabled, bonus, required, ...params } = Object.fromEntries(fields.map(f => [f.key, p[f.param] ?? f.default]));
    return enabled ? [{ ...meta, enabled, bonus, required, params }] : [];
  });
}

export function requiredHistoryDays(p) {
  return Math.max(0, ...activeFactors(p).map(f => registry.find(r => r.id === f.id).historyDays?.(f.params) ?? 0));
}

export function evaluateFactors(active, context) {
  const factors = {};
  let factor_bonus = 0;
  for (const spec of active) {
    const result = registry.find(f => f.id === spec.id).evaluate(context, spec.params);
    const bonus = result.pass === true ? spec.bonus : 0;
    factors[spec.id] = { ...spec, ...result, awarded: bonus };
    factor_bonus += bonus;
  }
  return { factors, factor_bonus, rank_score: Math.round(context.score * 100 + factor_bonus * 100) / 100 };
}
