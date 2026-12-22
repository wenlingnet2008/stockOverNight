import { evaluateToi, toiEnabled } from "./toi.js";
import { tailMetrics, assessRisk, riskConfig } from "./risk.js";
import { previousTradingDays } from "./trading-calendar.js";
import { activeFactors, evaluateFactors, factorDefaults, validateFactors } from "./factors.js";
/** 尾盘八步法：支持 v1（原 Python 基准）与 v2（增强风控与市场择时），纯计算层。 */
export const DEFAULT_STRATEGY_PARAMS = Object.freeze({
  ...factorDefaults,
  watch_enabled: false, watch_turnover_min: 2.5, watch_pct_max: 7,
  board: "all", pct_min: 2.5, pct_max: 6, vr_min: 1.5, turnover_min: 3, turnover_max: 10,
  mv_min: 50, mv_max: 200, amp_min: 3, amp_max: 9, buy_ratio_min: 1.1, exclude_st: true,
  s5_required: false, s6_required: false, s7_required: false, s8_required: false, s7_ratio: 80, top_n: 10,
  scoring_version: "v2", toi_enabled: true, min_score: 72, min_amount_wan: 5000, min_list_bars: 20,
  max_bias_ma5: 10, max_bias_ma20: 22, max_tail_pullback: 1.0, min_close_pos: 0.72,
  max_vol_expand: 8.0, max_corr: 0.75, regime_control: false,
});
export const BOARD_CONFIG = {
  cyb: { name: "创业板", prefixes: ["sz300", "sz301", "sz302"], limit: 20 },
  main: { name: "沪深主板", prefixes: ["sh600", "sh601", "sh603", "sh605", "sz000", "sz001", "sz002", "sz003"], limit: 10 },
  scb: { name: "科创板", prefixes: ["sh688", "sh689"], limit: 20 },
};
BOARD_CONFIG.all = { name: "创业板+沪深主板", prefixes: [...BOARD_CONFIG.cyb.prefixes, ...BOARD_CONFIG.main.prefixes], limit: null };
export const BOARD_PRESETS = Object.freeze({
  cyb: { pct_min: 2.5, pct_max: 6.5, turnover_min: 3, turnover_max: 12, amp_min: 3, amp_max: 10, takeProfitGapPct: 4.0, stopLossGapPct: 2.5 },
  scb: { pct_min: 2.5, pct_max: 6.5, turnover_min: 3, turnover_max: 12, amp_min: 3, amp_max: 10, takeProfitGapPct: 4.0, stopLossGapPct: 2.5 },
  main: { pct_min: 2.0, pct_max: 5.0, turnover_min: 2.5, turnover_max: 8, amp_min: 2.5, amp_max: 7, takeProfitGapPct: 2.5, stopLossGapPct: 1.8 },
  all: { pct_min: 2.5, pct_max: 6.0, turnover_min: 3, turnover_max: 10, amp_min: 3, amp_max: 9, takeProfitGapPct: 3.0, stopLossGapPct: 2.0 },
});
export const INDEX_NAMES = { sh000001: "上证指数", sz399001: "深证成指", sz399006: "创业板指", sh000688: "科创50" };
export const MAX_DEEP_CHECK = 80;
export const STEP_NAMES = {
  s1: "① 涨幅区间", s2: "② 量比", s3: "③ 换手率", s4: "④ 流通市值", s5: "⑤ 成交量持续放大",
  s6: "⑥ 均线多头排列", s7: "⑦ 分时强于大盘", s8: "⑧ 尾盘创新高", x1: "外内比(主动买盘)", x2: "收盘强度与尾盘质量",
};
export const FIELD_ALIASES = {
  code: ["code", "代码", "股票代码", "symbol", "ts_code"], full_code: ["full_code", "fullCode"],
  name: ["name", "名称", "股票名称"], price: ["price", "close", "现价", "最新价"],
  pct: ["pct", "pctChange", "pct_chg", "涨跌幅", "涨幅"], vol_ratio: ["vol_ratio", "volumeRatio", "volume_ratio", "量比"],
  turnover: ["turnover", "turnoverRate", "turnover_rate", "换手率"], float_mv: ["float_mv", "floatMv", "流通市值"],
  amplitude: ["amplitude", "振幅"], buy_ratio: ["buy_ratio", "buyRatio", "外内比"], open: ["open", "今开"],
  prev_close: ["prev_close", "prevClose", "昨收"], high: ["high", "最高"], low: ["low", "最低"],
  volume: ["volume", "成交量"], quote_time: ["quote_time", "quoteTime", "行情时间"], amount: ["amount", "成交额"],
  amount_wan: ["amount_wan"], isST: ["isST", "is_st", "是否ST"], suspended: ["suspended", "停牌"],
  limitUp: ["limitUp", "isLimitUp", "是否涨停"], limit_up: ["limit_up", "limitUpPrice", "涨停价"],
};
export const round = (v, d = 2) => Number.isFinite(v) ? Math.round(v * 10 ** d) / 10 ** d : null;
export const normDate = (v) => String(v ?? "").replace(/\D/g, "").slice(0, 8);
export const shanghaiDate = (date = new Date()) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Shanghai" }).format(date);
export const number = (v) => {
  if (v === null || v === undefined || (typeof v === "string" && !v.trim())) return null;
  const n = typeof v === "string" ? Number(v.trim().replace(/[%,，\s]/g, "").replace(/[−–—]/g, "-")) : typeof v === "number" ? v : NaN;
  return Number.isFinite(n) ? n : null;
};
const bool = (v) => v === true || v === 1 || ["true", "1", "是", "yes"].includes(String(v).toLowerCase());
const mean = (xs) => xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0;
const step = (key, passed, score, max, value, desc, name) => ({ key, name: name ?? STEP_NAMES[key], pass: passed, score, max, value, desc });
const missing = (key, desc, max = 15) => step(key, null, 0, max, "-", desc);
const pick = (row, aliases) => aliases.map((key) => row[key]).find((v) => v !== undefined && v !== null);
export function fullCode(v) {
  const text = String(v ?? "").trim().toLowerCase();
  if (/^(sh|sz)\d{6}$/.test(text)) return text;
  const suffix = text.match(/^(\d{6})\.(sh|sz)$/);
  if (suffix) return suffix[2] + suffix[1];
  if (/^\d{6}$/.test(text)) return (/^6/.test(text) ? "sh" : "sz") + text;
  throw new Error(`无效沪深证券代码：${text}`);
}
export const indexFor = (code) => /^sz30[012]/.test(code) ? "sz399006" : /^sh68[89]/.test(code) ? "sh000688" : code.startsWith("sh") ? "sh000001" : "sz399001";
export const limitOf = (code) => /^sz30[012]|^sh68[89]/.test(code) ? 20 : 10;
export function strategyParams(config = {}) {
  const p = { ...DEFAULT_STRATEGY_PARAMS, ...(config.params ?? config) };
  if (!Object.hasOwn(BOARD_CONFIG, p.board)) throw new Error("board 必须是 cyb、main、scb 或 all");
  if (!["v1", "v2"].includes(p.scoring_version)) throw new Error("scoring_version 必须是 v1 或 v2");
  for (const key of Object.keys(DEFAULT_STRATEGY_PARAMS)) {
    if (key === "board" || key === "scoring_version") continue;
    if (typeof DEFAULT_STRATEGY_PARAMS[key] === "boolean") {
      if (typeof p[key] !== "boolean") throw new Error(`${key} 必须是布尔值`);
    } else {
      p[key] = number(p[key]);
      if (p[key] === null || p[key] < 0) throw new Error(`${key} 必须是非负数字`);
    }
  }
  for (const key of ["pct", "turnover", "mv", "amp"]) if (p[`${key}_min`] > p[`${key}_max`]) throw new Error(`${key}_min 不得大于 ${key}_max`);
  validateFactors(p);
  if (p.watch_turnover_min > 100 || p.watch_pct_max > 100) throw new Error("观察池阈值必须在 0–100 之间");
  if (p.s7_ratio > 100) throw new Error("s7_ratio 不得超过 100");
  if (p.min_score > 100) throw new Error("min_score 不得超过 100");
  if (p.min_close_pos > 1) throw new Error("min_close_pos 必须在 0–1 之间");
  if (p.max_corr < 0.1 || p.max_corr > 1) throw new Error("max_corr 必须在 0.1–1 之间");
  if (!Number.isInteger(p.min_list_bars) || p.min_list_bars > 120) throw new Error("min_list_bars 必须是 0–120 的整数");
  if (!Number.isInteger(p.top_n) || p.top_n < 1 || p.top_n > 80) throw new Error("top_n 必须是 1–80 的整数");
  return p;
}
export function closePosition(s) {
  if (s.high !== null && s.low !== null && s.price !== null && s.high > s.low) {
    return Math.max(0, Math.min(1, (s.price - s.low) / (s.high - s.low)));
  }
  return null;
}
export function uShapeVolumeFraction(elapsed) {
  if (elapsed <= 0) return 0;
  if (elapsed <= 30) return 0.22 * (elapsed / 30);
  if (elapsed <= 120) return 0.22 + 0.32 * ((elapsed - 30) / 90);
  if (elapsed <= 210) return 0.54 + 0.28 * ((elapsed - 120) / 90);
  if (elapsed < 240) return 0.82 + 0.18 * ((elapsed - 210) / 30);
  return 1;
}
function bellScore(val, low, high, idealLow, idealHigh, maxPts, minEdgeRatio = 0.45) {
  if (val >= idealLow && val <= idealHigh) return maxPts;
  if (val < idealLow) {
    if (idealLow <= low) return Math.round(maxPts * minEdgeRatio);
    const ratio = Math.max(0, Math.min(1, (val - low) / (idealLow - low)));
    return Math.round(maxPts * (minEdgeRatio + (1 - minEdgeRatio) * ratio));
  }
  if (!Number.isFinite(high) || high <= idealHigh) return Math.round(maxPts * 0.3);
  if (val > high) return 0;
  const ratio = Math.max(0, Math.min(1, (high - val) / (high - idealHigh)));
  return Math.round(maxPts * (0.3 + 0.7 * ratio));
}
export function computeReturnSeries(bars, limit = 20) {
  const closes = (bars ?? []).map((b) => number(b.close)).filter((c) => c > 0);
  if (closes.length < 2) return [];
  const start = Math.max(1, closes.length - limit);
  const out = [];
  for (let i = start; i < closes.length; i++) out.push(round((closes[i] - closes[i - 1]) / closes[i - 1], 5));
  return out;
}
export function pearsonCorrelation(a, b) {
  if (!Array.isArray(a) || !Array.isArray(b)) return null;
  const n = Math.min(a.length, b.length);
  if (n < 8) return null;
  const xs = a.slice(-n), ys = b.slice(-n);
  const mx = mean(xs), my = mean(ys);
  let cov = 0, vx = 0, vy = 0;
  for (let i = 0; i < n; i++) {
    const dx = xs[i] - mx, dy = ys[i] - my;
    cov += dx * dy; vx += dx * dx; vy += dy * dy;
  }
  if (vx <= 1e-12 || vy <= 1e-12) return 0;
  return Math.max(-1, Math.min(1, cov / Math.sqrt(vx * vy)));
}
export function assessMarketRegime(market, indexData = {}, board = "cyb") {
  const total = Number(market?.total) || 0, up = Number(market?.up) || 0;
  const upRatio = total >= 20 ? up / total : null;
  const pref = board === "cyb" ? "sz399006" : board === "scb" ? "sh000688" : "sh000001";
  const idx = indexData?.[pref] ?? Object.values(indexData ?? {}).find((v) => v && (v.pct != null || (v.price > 0 && v.prev_close > 0)));
  const idxPct = idx?.pct != null ? number(idx.pct) : (idx?.price > 0 && idx?.prev_close > 0 ? (idx.price / idx.prev_close - 1) * 100 : null);
  const lastMin = idx?.minutes?.points?.at(-1);
  const belowVwap = Boolean(lastMin && lastMin.avg > 0 && lastMin.price < lastMin.avg * 0.998);
  let level = "strong", label = "强势可配", budgetScale = 1.0;
  if ((upRatio !== null && upRatio < 0.18) || (idxPct !== null && idxPct <= -2.5) || (upRatio !== null && upRatio < 0.25 && idxPct !== null && idxPct <= -1.2)) {
    level = "avoid"; label = "普跌避险 · 建议空仓"; budgetScale = 0;
  } else if ((upRatio !== null && upRatio < 0.38) || (idxPct !== null && idxPct <= -1.2) || (idxPct !== null && idxPct < -0.5 && belowVwap)) {
    level = "weak"; label = "弱势减仓"; budgetScale = 0.35;
  } else if ((upRatio !== null && upRatio < 0.55) || (idxPct !== null && idxPct < 0.25)) {
    level = "neutral"; label = "震荡适度"; budgetScale = 0.7;
  }
  const parts = [];
  if (upRatio !== null) parts.push(`全板上涨占比 ${round(upRatio * 100, 1)}%（${up}/${total}）`);
  if (idxPct !== null) parts.push(`${idx?.name ?? "参考指数"} ${idxPct > 0 ? "+" : ""}${round(idxPct, 2)}%${belowVwap ? "（低于均价线）" : ""}`);
  if (!parts.length) parts.push("样本不足以判断大盘广度，按常规预算执行");
  return { level, label, budgetScale, upRatio: upRatio === null ? null : round(upRatio * 100, 1),
    indexCode: idx?.code ?? null, indexName: idx?.name ?? null, indexPct: idxPct === null ? null : round(idxPct, 2), reason: parts.join("；") };
}
export function normalizeCandidate(row, index = 0) {
  if (!row || typeof row !== "object" || Array.isArray(row)) throw new Error(`第 ${index + 1} 条候选不是对象`);
  const s = {};
  for (const [key, aliases] of Object.entries(FIELD_ALIASES)) s[key] = pick(row, aliases);
  try { s.full_code = fullCode(s.full_code ?? s.code); } catch { s.full_code = ""; }
  s.code = s.full_code ? s.full_code.slice(2) : String(s.code ?? "").trim();
  s.name = String(s.name ?? "").trim(); s.quote_time = String(s.quote_time ?? "");
  for (const key of ["price", "pct", "vol_ratio", "turnover", "float_mv", "amplitude", "buy_ratio", "open", "prev_close", "high", "low", "volume", "amount", "amount_wan", "limit_up"]) s[key] = number(s[key]);
  if (s.amount === null && s.amount_wan !== null) s.amount = s.amount_wan * 1e4;
  if (s.amplitude === null && s.high !== null && s.low !== null && s.prev_close > 0) s.amplitude = (s.high - s.low) / s.prev_close * 100;
  s.isST = bool(s.isST) || /ST|退/i.test(s.name);
  s.suspended = bool(s.suspended) || (s.turnover === 0 && s.vol_ratio === 0);
  s.limitUp = s.limitUp !== undefined ? bool(s.limitUp) : s.limit_up > 0 && s.price >= s.limit_up;
  if (row.toiHistory) s.toiHistory = row.toiHistory;
  if (row.ifind) s.ifind = row.ifind;
  s.kline = row.kline ?? []; s.minutes = row.minutes ?? { date: "", points: [] };
  return { ...s, pctChange: s.pct, volumeRatio: s.vol_ratio, turnoverRate: s.turnover };
}
export function evaluateFilters(s, p) {
  const reasons = [];
  if (!s.full_code) reasons.push("缺少有效沪深证券代码");
  else if (!BOARD_CONFIG[p.board].prefixes.some((v) => s.full_code.startsWith(v))) reasons.push(`不属于${BOARD_CONFIG[p.board].name}`);
  if (!(s.price > 0)) reasons.push("缺少有效价格");
  if (p.exclude_st && s.isST) reasons.push("ST 或退市风险标的");
  if (s.suspended) reasons.push("停牌或无有效交易");
  if (s.limitUp) reasons.push("已涨停，无法按计划买入");
  else if (p.scoring_version === "v2" && s.limit_up > 0 && s.price >= s.limit_up * 0.995) reasons.push("距涨停不足 0.5%（准涨停，难成交或易炸板）");
  for (const [key, label, low, high, divisor] of [
    ["pct", "涨幅", p.pct_min, p.pct_max, 1], ["vol_ratio", "量比", p.vr_min, Infinity, 1],
    ["turnover", "换手率", p.turnover_min, p.turnover_max, 1], ["float_mv", "流通市值（亿）", p.mv_min, p.mv_max, 1e8],
    ["amplitude", "振幅", p.amp_min, p.amp_max, 1], ["buy_ratio", "外内比", p.buy_ratio_min, Infinity, 1],
  ]) {
    if (s[key] === null) reasons.push(`缺少${label}，无法校验硬性条件`);
    else if (s[key] / divisor < low || s[key] / divisor > high) reasons.push(`${label} ${round(s[key] / divisor)} 不满足 ${low}${Number.isFinite(high) ? `~${high}` : " 以上"}`);
  }
  if (p.scoring_version === "v2" && p.min_amount_wan > 0 && s.amount !== null && s.amount < p.min_amount_wan * 1e4) {
    reasons.push(`成交额 ${round(s.amount / 1e4, 0)} 万低于流动性下限 ${p.min_amount_wan} 万`);
  }
  return reasons;
}
export function snapshotSteps(s, p) {
  const pct = s.pct, vr = s.vol_ratio, to = s.turnover, mv = s.float_mv / 1e8, br = s.buy_ratio;
  const up = s.open !== null && s.price >= s.open;
  if (p.scoring_version === "v1") {
    return {
      s1: step("s1", true, pct >= 3 && pct <= 5 ? 5 : 2, 5, `${pct.toFixed(2)}%`, `涨幅区间 ${p.pct_min}%~${p.pct_max}%；3%~5% 为最佳`),
      s2: step("s2", true, vr >= 1.5 && vr <= 2.5 ? 10 : vr > 2.5 && vr <= 3 ? 5 : 0, 10, vr.toFixed(2), "量比 1.5~2.5 满分，2.5~3.0 半分"),
      s3: step("s3", true, to >= 5 && to <= 8 ? 10 : to > 8 && to <= 10 ? 6 : 0, 10, `${to.toFixed(2)}%`, "换手率 5%~8% 满分，8%~10% 次之"),
      s4: step("s4", true, 0, 0, `${mv.toFixed(1)}亿`, `流通市值 ${p.mv_min}~${p.mv_max} 亿，仅过滤不计分`),
      x1: step("x1", br >= 1.2, br >= 1.5 ? 10 : br >= 1.2 ? 5 : 0, 10, br.toFixed(2), "外盘/内盘 ≥1.5 满分，≥1.2 半分"),
      x2: step("x2", s.open === null ? null : up, up ? 5 : 0, 5, `${s.price} / ${s.open ?? "-"}`, "现价≥今开加 5 分", "现价≥今开"),
    };
  }
  const pctSpan = Math.max(0.5, p.pct_max - p.pct_min);
  const pctIdealLow = p.pct_min + pctSpan * 0.14, pctIdealHigh = p.pct_min + pctSpan * 0.72;
  const s1Score = bellScore(pct, p.pct_min, p.pct_max, pctIdealLow, pctIdealHigh, 5, 0.45);
  const vrIdealLow = Math.max(p.vr_min, 1.5), vrIdealHigh = Math.max(vrIdealLow + 1.0, 2.5);
  const s2Score = bellScore(vr, p.vr_min, vrIdealHigh + 1.2, vrIdealLow, vrIdealHigh, 10, 0.5);
  const toSpan = Math.max(1, p.turnover_max - p.turnover_min);
  const toIdealLow = p.turnover_min + toSpan * 0.25, toIdealHigh = p.turnover_min + toSpan * 0.72;
  const s3Score = bellScore(to, p.turnover_min, p.turnover_max, toIdealLow, toIdealHigh, 10, 0.5);
  const cp = closePosition(s);
  const cpScore = cp === null ? 0 : cp >= 0.8 ? 4 : cp >= p.min_close_pos ? 2 : 0;
  return {
    s1: step("s1", true, s1Score, 5, `${pct.toFixed(2)}%`, `动态健康带 ${round(pctIdealLow, 1)}%~${round(pctIdealHigh, 1)}%（配置 ${p.pct_min}%~${p.pct_max}%）`),
    s2: step("s2", true, s2Score, 10, vr.toFixed(2), `连续量比带 ${round(vrIdealLow, 1)}~${round(vrIdealHigh, 1)} 满分，超 ${round(vrIdealHigh + 1.2, 1)} 防异常天量`),
    s3: step("s3", true, s3Score, 10, `${to.toFixed(2)}%`, `连续换手带 ${round(toIdealLow, 1)}%~${round(toIdealHigh, 1)}% 满分（配置 ${p.turnover_min}%~${p.turnover_max}%）`),
    s4: step("s4", true, 0, 0, `${mv.toFixed(1)}亿`, `流通市值 ${p.mv_min}~${p.mv_max} 亿，仅过滤不计分`),
    x1: step("x1", br >= 1.2, br >= 1.5 ? 5 : br >= 1.2 ? 3 : 0, 5, br.toFixed(2), "外盘/内盘 ≥1.5 得 5 分，≥1.2 得 3 分（v2 降权防盘口噪音）"),
    x2: step("x2", s.open === null ? null : up && (cp === null || cp >= p.min_close_pos), (up ? 4 : 0) + cpScore, 10,
      cp === null ? `${s.price} / ${s.open ?? "-"}` : `收位 ${Math.round(cp * 100)}%`,
      `现价${up ? "≥" : "<"}今开；日内收盘位置 ${cp === null ? "—" : Math.round(cp * 100) + "%"}`),
  };
}
export function elapsedTradeMinutes(hhmm) {
  if (!/^\d{4}$/.test(String(hhmm))) return 240;
  const h = Number(hhmm.slice(0, 2)), m = Number(hhmm.slice(2));
  if (h > 23 || m > 59) return 240;
  const t = h * 60 + m;
  if (t <= 570) return 0; if (t <= 690) return t - 570; if (t < 780) return 120;
  return Math.min(120 + t - 780, 240);
}
function cleanMinutes(minutes, date) {
  if (date && normDate(minutes?.date) !== date) return { date: "", points: [] };
  const map = new Map();
  for (const row of minutes?.points ?? []) {
    const time = String(row.time ?? "").replace(":", "");
    if (!/^\d{4}$/.test(time) || !(number(row.price) > 0)) continue;
    map.set(time, { ...row, time, price: number(row.price), avg: number(row.avg) });
  }
  return { date: minutes?.date ?? "", points: [...map.values()].sort((a, b) => a.time.localeCompare(b.time)) };
}
export function barsWithToday(s, kline, minutes, date = "") {
  const tradeDate = normDate(s.quote_time) || normDate(minutes.date) || normDate(date);
  const bars = (Array.isArray(kline) ? kline : []).map((b) => ({ ...b, date: normDate(b.date), close: number(b.close), volume: number(b.volume) }))
    .filter((b) => b.date.length === 8 && b.close > 0 && b.volume !== null && b.volume >= 0 && (!tradeDate || b.date <= tradeDate))
    .sort((a, b) => a.date.localeCompare(b.date));
  const out = [...new Map(bars.map((b) => [b.date, b])).values()];
  if (tradeDate && s.volume !== null && s.volume >= 0) {
    const today = { date: tradeDate, close: s.price, volume: s.volume, open: s.open, high: s.high, low: s.low };
    if (out.at(-1)?.date === tradeDate) out[out.length - 1] = today; else out.push(today);
  }
  return out;
}
export function step5Volume(bars, minutes, p = DEFAULT_STRATEGY_PARAMS) {
  const vols = bars.map((b) => b.volume);
  if (vols.length < 11) return missing("s5", `K线不足（${vols.length} 根），无法判断`);
  const v2 = p.scoring_version === "v2";
  let today = vols.at(-1), note = ""; const pts = minutes.points ?? [];
  if (pts.length) {
    const elapsed = elapsedTradeMinutes(pts.at(-1).time);
    if (elapsed >= 30 && elapsed < 240) {
      if (v2) {
        const frac = Math.max(0.15, uShapeVolumeFraction(elapsed));
        today /= frac;
        note = `；盘中按 U 型量能曲线（${elapsed}分钟/${Math.round(frac * 100)}%）折算`;
      } else {
        today *= 240 / elapsed;
        note = `；盘中按已交易 ${elapsed} 分钟折算全天量`;
      }
    }
  }
  const projected = [...vols.slice(0, -1), today], prev5 = mean(projected.slice(-6, -1)), ma5 = mean(projected.slice(-5)), ma10 = mean(projected.slice(-10));
  const expand = prev5 > 0 ? today / prev5 : 0;
  const c1 = ma5 > ma10, c2 = today > prev5;
  if (!v2) {
    return step("s5", c1 && c2, c1 && c2 ? 15 : c1 || c2 ? 8 : 0, 15, prev5 ? `${expand.toFixed(2)}倍` : "-",
      `5日均量 ${c1 ? ">" : "≤"} 10日均量（${round(ma5)} / ${round(ma10)} 手）；今日量 ${c2 ? ">" : "≤"} 前5日均量${note}`);
  }
  const climax = prev5 > 0 && p.max_vol_expand > 0 && expand > p.max_vol_expand;
  const passed = c1 && c2 && !climax;
  const sc = passed ? 15 : c1 && c2 && climax ? 6 : (c1 || c2) && !climax ? 8 : 0;
  return step("s5", passed, sc, 15, prev5 ? `${expand.toFixed(2)}倍` : "-",
    `5日均量 ${c1 ? ">" : "≤"} 10日均量（${round(ma5)} / ${round(ma10)} 手）；今日量 ${c2 ? ">" : "≤"} 前5日均量${climax ? `；超天量上限 ${p.max_vol_expand} 倍警惕对倒出货` : ""}${note}`);
}
export function step6MA(bars, price, p = DEFAULT_STRATEGY_PARAMS) {
  const closes = bars.map((b) => b.close);
  if (closes.length < 20) return missing("s6", `K线不足（${closes.length} 根），无法计算 MA20`);
  const ma5 = mean(closes.slice(-5)), ma10 = mean(closes.slice(-10)), ma20 = mean(closes.slice(-20));
  const align = ma5 > ma10 && ma10 > ma20, above = price >= ma5, rising = closes.length >= 25 && ma20 > mean(closes.slice(-25, -5));
  const bias5 = ma5 > 0 ? (price / ma5 - 1) * 100 : 0, bias20 = ma20 > 0 ? (price / ma20 - 1) * 100 : 0;
  if (p.scoring_version !== "v2") {
    return step("s6", align && above, (align ? 10 : 0) + (above ? 3 : 0) + (rising ? 2 : 0), 15, align ? "多头" : "非多头",
      `MA5 ${ma5.toFixed(2)} / MA10 ${ma10.toFixed(2)} / MA20 ${ma20.toFixed(2)}；股价${above ? "站上" : "跌破"}MA5；MA20${rising ? "向上" : "走平或向下"}`);
  }
  const over5 = p.max_bias_ma5 > 0 && bias5 > p.max_bias_ma5;
  const over20 = p.max_bias_ma20 > 0 && bias20 > p.max_bias_ma20;
  const overbought = over5 || over20;
  const bearish = price < ma20 && ma5 < ma10;
  let sc = (align ? 10 : 0) + (above ? 3 : 0) + (rising ? 2 : 0);
  if (overbought) sc = Math.max(0, Math.min(9, sc - 6));
  if (bearish) sc = 0;
  const passed = align && above && !overbought;
  const tag = overbought ? `超买(偏MA5 +${bias5.toFixed(1)}%)` : bearish ? "空头弱势" : align ? "多头健康" : "非多头";
  return step("s6", passed, sc, 15, tag,
    `MA5 ${ma5.toFixed(2)}(+${bias5.toFixed(1)}%) / MA10 ${ma10.toFixed(2)} / MA20 ${ma20.toFixed(2)}(+${bias20.toFixed(1)}%)；${overbought ? `超乖离上限(${p.max_bias_ma5}%/${p.max_bias_ma20}%)防追高` : bearish ? "跌破MA20空头排列" : `股价${above ? "站上" : "跌破"}MA5；MA20${rising ? "向上" : "走平或向下"}`}`);
}
export function step7Intraday(s, minutes, indexInfo, threshold) {
  const pts = minutes.points ?? [];
  if (pts.length < 10) return missing("s7", "分时数据不足 10 个点，无法判断");
  const pc = s.prev_close || pts[0].price, aboveAvg = pts.filter((p) => p.avg > 0 && p.price >= p.avg * 0.999).length / pts.length;
  const idxPts = new Map((indexInfo?.minutes?.points ?? []).map((p) => [p.time, p.price])), common = pts.filter((p) => idxPts.has(p.time));
  const ratioIdx = idxPts.size && indexInfo?.prev_close > 0 && common.length
    ? common.filter((p) => p.price / pc - 1 >= idxPts.get(p.time) / indexInfo.prev_close - 1).length / common.length : null;
  const scAvg = aboveAvg >= threshold ? 7 : aboveAvg >= 0.6 ? 3 : 0, text = `${Math.round(aboveAvg * 100)}%`;
  if (ratioIdx === null) return step("s7", null, scAvg, 15, `均价线上 ${text}`, `站上均价线 ${text}；缺少${indexInfo?.name ?? "大盘"}同期分时，强于大盘一项未评估`);
  const scIdx = ratioIdx >= threshold ? 8 : ratioIdx >= 0.6 ? 4 : 0;
  return step("s7", ratioIdx >= threshold && aboveAvg >= threshold, scIdx + scAvg, 15, `强于大盘 ${Math.round(ratioIdx * 100)}%`,
    `分时强于${indexInfo.name}占比 ${Math.round(ratioIdx * 100)}%；均价线上 ${text}；阈值 ${Math.round(threshold * 100)}%`);
}
export function step8TailHigh(s, minutes, p = DEFAULT_STRATEGY_PARAMS) {
  const pts = minutes.points ?? [], before = pts.filter((pt) => pt.time < "1430"), after = pts.filter((pt) => pt.time >= "1430");
  const max = p.scoring_version === "v2" ? 8 : 15;
  if (!before.length || !after.length) return missing("s8", "未到 14:30 或缺少尾盘前后分时，第8步暂不评估", max);
  const hb = Math.max(...before.map((pt) => pt.price)), ha = Math.max(...after.map((pt) => pt.price)), last = pts.at(-1);
  const newHigh = ha >= hb, hold = last.avg > 0 && last.price >= last.avg * 0.998;
  if (p.scoring_version !== "v2") {
    return step("s8", newHigh && hold, newHigh && hold ? max : newHigh ? 8 : ha >= hb * 0.99 ? 5 : 0, max,
      newHigh ? "创新高" : "未创新高", `14:30 前最高 ${hb.toFixed(2)}，之后 ${ha.toFixed(2)}；最新价${hold ? "站稳" : "跌破或缺少"}均价线`);
  }
  const dayHigh = Math.max(hb, ha, s.high ?? 0);
  const pullbackPct = dayHigh > 0 ? Math.max(0, (dayHigh - last.price) / dayHigh * 100) : 0;
  const cp = closePosition(s);
  const noFade = pullbackPct <= p.max_tail_pullback && (cp === null || cp >= p.min_close_pos);
  const passed = newHigh && hold && noFade;
  // V2 按原档位等比例缩减，其他步骤和建仓门槛保持原值。
  const original = passed ? 15 : newHigh && hold ? 6 : newHigh || (ha >= hb * 0.99 && noFade) ? 5 : 0;
  const sc = round(original * max / 15);
  const valText = passed ? "创新高且企稳" : newHigh && !noFade ? `回落 ${pullbackPct.toFixed(1)}%` : newHigh ? "破均价线" : "未创新高";
  return step("s8", passed, sc, max, valText,
    `14:30 前最高 ${hb.toFixed(2)}，之后 ${ha.toFixed(2)}；距高点回落 ${pullbackPct.toFixed(2)}%${cp !== null ? `，收盘位 ${Math.round(cp * 100)}%` : ""}；最新价${hold ? "站稳" : "跌破或缺少"}均价线${!noFade ? "（上影/回落超限）" : ""}`);
}
export function evaluateStock(s, p, indexData = {}, tradeDate = "", active = activeFactors(p), history = {}) {
  const date = normDate(s.quote_time) || normDate(tradeDate) || normDate(s.minutes.date);
  const minutes = cleanMinutes(s.minutes, date), bars = barsWithToday(s, s.kline, minutes, date), idx = indexData[indexFor(s.full_code)];
  const indexInfo = idx ? { ...idx, minutes: cleanMinutes(idx.minutes, date) } : undefined, snapshot = snapshotSteps(s, p);
  const x2Step = { ...snapshot.x2 };
  if (p.scoring_version === "v2") {
    const after = minutes.points.filter((pt) => pt.time >= "1430");
    const cp = closePosition(s);
    const tailLift = after.length >= 2 ? after.at(-1).price >= after[0].price : (cp !== null && cp >= 0.85);
    if (tailLift) {
      x2Step.score = Math.min(10, x2Step.score + 2);
      x2Step.desc += after.length >= 2 ? "；尾盘末价不低于起点 +2分" : "；收盘贴近高点 +2分";
    }
  }
  const steps = { s1: snapshot.s1, s2: snapshot.s2, s3: snapshot.s3, s4: snapshot.s4,
    s5: s.volume === null ? missing("s5", "缺少今日成交量，无法判断") : step5Volume(bars, minutes, p),
    s6: step6MA(bars, s.price, p), s7: step7Intraday(s, minutes, indexInfo, p.s7_ratio / 100),
    s8: step8TailHigh(s, minutes, p), x1: snapshot.x1, x2: x2Step };
  const raw_score = round(Object.values(steps).reduce((sum, st) => sum + st.score, 0));
  const toi = toiEnabled(p) ? evaluateToi(s.toiHistory, date, history.calendars) : null;
  const score = round(raw_score - (toi?.penalty ?? 0));
  const score_max = Object.values(steps).reduce((sum, st) => sum + st.max, 0);
  const { kline: _k, minutes: _m, ifind: _ifind, toiHistory: _toi, ...stock } = s;
  const closes = bars.map((b) => b.close);
  const ma5 = closes.length >= 5 ? mean(closes.slice(-5)) : null;
  const ma20 = closes.length >= 20 ? mean(closes.slice(-20)) : null;
  const bias5 = ma5 > 0 ? round((s.price / ma5 - 1) * 100, 2) : null;
  const bias20 = ma20 > 0 ? round((s.price / ma20 - 1) * 100, 2) : null;
  const cp = closePosition(s);
  // 排名和风控仅共享有效收盘记录，空值或不完整的归档不算覆盖。
  const daily = new Map();
  for (const [day,row] of history.closes?.get(s.full_code) ?? []) {
    if (Number.isSafeInteger(row?.closeCents) && row.closeCents > 0 && Number.isSafeInteger(row.limitCents)
      && row.closeCents <= row.limitCents) daily.set(day,row);
  }
  const extension = evaluateFactors(active, { stock: s, date, tradeDate, bars, minutes, indexInfo, steps, score,
    provider: history.provider, calendars: history.calendars, closes: daily });
  // 连板风险固定检查选股日前五个交易日，独立于评分版本、涨停因子的开关和窗口。
  const recent = previousTradingDays(date, 5, history.calendars);
  const covered = recent.filter(day => daily.has(day));
  const hits = covered.filter(day => daily.get(day).closeCents === daily.get(day).limitCents);
  const tail = tailMetrics(s, minutes.points, hits.map(date => ({date})), recent);
  tail.limitUpDays = hits;
  tail.limitUpCoverage = covered.length;
  if (!tail.consecutive && covered.length < 5) tail.consecutive = null;
  const interval=bars.slice(-21);
  return { ...stock, ...extension, ...(toi ? { raw_score, toi } : {}), tail, score, score_max, quant_score: score, scoring_version: p.scoring_version, steps,
    close_pos: cp === null ? null : round(cp, 3), bias5, bias20, bars_count: bars.length,
    returns_20d: computeReturnSeries(bars, 20),
    return_dates: interval.slice(1).map((b,i)=>interval[i].date+"/"+b.date),
    passed_count: Object.entries(steps).filter(([k, st]) => k.startsWith("s") && st.pass === true).length,
    missingFactors: Object.keys(steps).filter((k) => steps[k].pass === null),
    kline_tail: bars.slice(-10).map((b) => ({ date: b.date, close: round(b.close, 3), volume: round(b.volume, 0) })),
    minute_summary: { date: minutes.date, points: minutes.points.length, last_time: minutes.points.at(-1)?.time ?? null,
      high_time: minutes.points.reduce((best, point) => !best || point.price > best.price ? point : best, null)?.time ?? null },
    index_code: indexFor(s.full_code),
  };
}
// 仅复查因换手率偏低、涨幅偏高而落选的快照。观察股不占用深度取数名额。
function watchCandidate(s, p, relaxed, day) {
  if (s.turnover === null || s.pct === null) return;
  const turnoverShortfall = Math.max(0, p.turnover_min - s.turnover);
  const pctExcess = Math.max(0, s.pct - p.pct_max);
  if (!turnoverShortfall && !pctExcess) return;
  if (s.turnover < relaxed.turnover_min || s.pct > relaxed.pct_max) return;
  if (s.quote_time && normDate(s.quote_time) !== day) return;
  if (evaluateFilters(s, relaxed).length) return;
  const { code, full_code, name, price, pct, turnover, vol_ratio, buy_ratio, quote_time } = s;
  return { code, full_code, name, price, pct, turnover, vol_ratio, buy_ratio, quote_time, watchOnly:true,
    turnoverShortfall:round(turnoverShortfall, 6), pctExcess:round(pctExcess, 6) };
}

export function prepareCandidates(rows, p, tradeDate) {
  const accepted = [], rejected = [], seen = new Set();
  // 行情适配器第一次初筛只取正式股，第二次选股时才有完整的批次日期。
  const day = normDate(tradeDate);
  const relaxed = day && p.watch_enabled && { ...p, turnover_min:Math.min(p.turnover_min, p.watch_turnover_min),
    pct_max:Math.max(p.pct_max, p.watch_pct_max) };
  const watchlist = [];
  rows.forEach((row, i) => {
    const s = normalizeCandidate(row, i), reasons = evaluateFilters(s, p);
    const duplicate = seen.has(s.full_code) && s.full_code;
    if (duplicate) reasons.push("重复证券代码");
    if (s.full_code) seen.add(s.full_code);
    if (reasons.length) {
      rejected.push({ code: s.code, name: s.name, reasons });
      const watch = relaxed && !duplicate && watchCandidate(s, p, relaxed, day);
      if (watch) watchlist.push(watch);
    } else accepted.push(s);
  });
  const gaps = s => Number(s.turnoverShortfall > 0) + Number(s.pctExcess > 0);
  const distance = s => s.turnoverShortfall + s.pctExcess;
  watchlist.sort((a,b) => gaps(a) - gaps(b) || distance(a) - distance(b) || a.code.localeCompare(b.code));
  const prescore = (s) => Object.values(snapshotSteps(s, p)).reduce((sum, st) => sum + st.score, 0);
  if (accepted.length > MAX_DEEP_CHECK) {
    accepted.sort((a, b) => prescore(b) - prescore(a) || (closePosition(b) ?? 0) - (closePosition(a) ?? 0) || (b.amount ?? 0) - (a.amount ?? 0) || a.code.localeCompare(b.code));
  }
  return { candidates: accepted.slice(0, MAX_DEEP_CHECK), stage1: accepted.length, rejected, watchlist };
}
// 正式榜与研究榜共享同分规则，排名加分永远不改变基础分。
export function compareV2(a,b) {
  return b.rank_score - a.rank_score || b.score - a.score || b.passed_count - a.passed_count || (b.close_pos ?? -1) - (a.close_pos ?? -1) || Math.abs(a.bias5 ?? 99) - Math.abs(b.bias5 ?? 99) || a.code.localeCompare(b.code);
}
export const rankedTop = (pool,n) => pool.slice(0,n).map((s,i)=>({...s,rank:i+1}));
export function screenCandidates(rows, config, options = {}) {
  if (!Array.isArray(rows)) throw new Error("candidates 必须是数组");
  if (!rows.length && !options.allowEmpty) throw new Error("candidates 为空，先获取尾盘行情再筛选");
  const p = strategyParams(config), topN = options.topN ?? p.top_n;
  if (!Number.isInteger(topN) || topN < 1 || topN > 80) throw new Error("候选数量必须是 1–80 的整数");
  const tradeDate = options.tradeDate ?? shanghaiDate(), { candidates, stage1, rejected, watchlist } = prepareCandidates(rows, p, tradeDate);
  const warnings = [], dataGaps = [], kept = [];
  const risk = riskConfig(config.risk);
  if (stage1 > MAX_DEEP_CHECK) warnings.push(`初筛 ${stage1} 只，按快照质量仅深度校验前 ${MAX_DEEP_CHECK} 只`);
  const active = activeFactors(p);
  const history = candidates.length ? options.loadHistory?.(candidates, tradeDate) ?? options.history : undefined;
  const fundamental = active.find(f => f.id === "ifind_fundamentals");
  const ifind = fundamental && { total: candidates.length, hits: 0, misses: 0, unknown: 0, required: fundamental.required };
  const toi = toiEnabled(p) ? { total:candidates.length, evaluated:0, penalized:0, unknown:0 } : null;
  const ifindIssues = new Set();
  const gene = active.find(f => f.id === "limit_up_gene");
  const coverage = gene ? {days:gene.params.days, total:candidates.length, complete:0, hits:0, unknown:0} : null;
  for (const candidate of candidates) {
    const deep = options.deepData?.[candidate.full_code];
    const st = evaluateStock(deep ? { ...candidate, ...deep } : candidate, p, options.indexData, tradeDate, active, history);
    st.risk = assessRisk(st, risk);
    if (toi) {
      if (st.toi.value === null) {
        toi.unknown++;
        dataGaps.push(st.code + " TOI 未评估：" + st.toi.reason);
      } else {
        toi.evaluated++;
        if (st.toi.penalty) toi.penalized++;
      }
    }
    if (st.tail.consecutive === null) dataGaps.push(st.code + " 近5日连板未评估，已覆盖 " + st.tail.limitUpCoverage + "/5 日");
    if (ifind) {
      const { pass, desc } = st.factors.ifind_fundamentals;
      if (pass === null) ifindIssues.add(desc);
      ifind[pass === true ? "hits" : pass === false ? "misses" : "unknown"]++;
    }
    if (coverage) {
      const record = st.factors.limit_up_gene;
      if (record.checkedDays === coverage.days) coverage.complete++;
      if (record.pass === true) coverage.hits++;
      if (record.pass === null) coverage.unknown++;
    }
    for (const k of st.missingFactors) dataGaps.push(`${st.code} ${STEP_NAMES[k]}：${st.steps[k].desc}`);
    const reasons = [];
    if (p.scoring_version === "v2" && p.min_list_bars > 0 && st.bars_count > 1 && st.bars_count < p.min_list_bars) {
      reasons.push(`有效日K仅 ${st.bars_count} 根，少于次新门槛 ${p.min_list_bars} 根`);
    }
    for (const f of Object.values(st.factors)) {
      if (f.pass === null) dataGaps.push(st.code + " " + f.name + "：" + f.desc);
      if (f.required && f.pass !== true) reasons.push(f.name + "为必须满足：" + f.desc);
    }
    const bad = ["s5", "s6", "s7", "s8"].filter((k) => p[`${k}_required`] && st.steps[k].pass !== true);
    for (const k of bad) reasons.push(`${STEP_NAMES[k]}为必须满足：${st.steps[k].desc}`);
    if (reasons.length) {
      const f = st.factors.ifind_fundamentals;
      rejected.push({ code: st.code, name: st.name, reasons,
        ...(f?.required && f.pass !== true ? { ifind: { value: f.value, desc: f.desc } } : {}) });
    } else kept.push(st);
  }
  if (toi?.unknown) warnings.push("TOI 有 " + toi.unknown + "/" + toi.total + " 只未评估，保留原基础分");
  if (ifind?.unknown) {
    const reason = [...ifindIssues].join("、");
    warnings.push(`iFinD 基本面有 ${ifind.unknown}/${ifind.total} 只未评估，${ifind.required ? "已按必选规则剔除" : "未加分"}。${reason}`);
  }
  if (p.scoring_version === "v1") {
    kept.sort((a, b) => b.score - a.score || b.passed_count - a.passed_count || b.vol_ratio - a.vol_ratio || a.code.localeCompare(b.code));
  } else {
    kept.sort(compareV2);
  }
  if (options.evidence) {
    const excluded = new Set(options.evidence.missingDates ?? []);
    const checked = new Set(candidates.map(s=>s.code));
    options.evidence.study = {
      version:1, topN, factors:active, pool:kept.filter(s=>!excluded.has(s.code)),
      checked:[...checked], sessions:previousTradingDays(tradeDate,Math.max(5,p.limit_up_days),history?.calendars),
      excluded:[...rejected.filter(r=>checked.has(r.code)),...[...excluded].map(code=>({code,reasons:["未确认股票行情日期"]}))],
      calendars:Object.fromEntries(Object.entries(history?.calendars??{}).map(([year,set])=>[year,[...set]])),
    };
  }
  const top = rankedTop(kept,topN);
  const quoteTime = rows.reduce((t, s) => String(s.quote_time ?? s.quoteTime ?? "") > t ? String(s.quote_time ?? s.quoteTime) : t, "");
  if (quoteTime && normDate(quoteTime) !== normDate(tradeDate)) warnings.push(`行情日期 ${normDate(quoteTime)} 与请求交易日 ${tradeDate} 不一致`);
  const market = {
    board_name: BOARD_CONFIG[p.board].name, total: rows.length,
    up: rows.filter((s) => number(s.pct ?? s.pctChange) > 0).length,
    down: rows.filter((s) => number(s.pct ?? s.pctChange) < 0).length,
    quote_time: quoteTime,
  };
  market.regime = assessMarketRegime(market, options.indexData, p.board);
  if (p.regime_control && market.regime.level === "avoid") warnings.push(`市场情绪预警：${market.regime.label}（${market.regime.reason}），建仓计划将建议空仓`);
  else if (p.regime_control && market.regime.level === "weak") warnings.push(`市场情绪偏弱：${market.regime.reason}，建仓预算将按 ${Math.round(market.regime.budgetScale * 100)}% 缩减`);
  return { tradeDate, generatedAt: new Date().toISOString(), engine: `overnight-hold/0.8.13-${p.scoring_version}`, scoringVersion: p.scoring_version, board: p.board, board_name: BOARD_CONFIG[p.board].name,
    total: rows.length, accepted: kept.length, evaluated: candidates.length, rejected, top, watchlist, dataGaps, warnings,
    market, stats: { snapshot: rows.length, stage1, deep_checked: candidates.length, kept: kept.length, limitUp: coverage, ...(toi ? { toi } : {}), ...(ifind ? { ifind } : {}) }, paramsSnapshot: { params: p, topN, factors: active },
    nextStep: top.length ? "用 overnight_plan 生成建仓计划" : "无标的通过筛选，当日空仓" };
}
