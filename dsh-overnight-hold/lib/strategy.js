/** 尾盘八步法：移植用户 strategy.py，纯计算层。 */
export const DEFAULT_STRATEGY_PARAMS = Object.freeze({
  board: "cyb", pct_min: 2.5, pct_max: 6, vr_min: 1.5, turnover_min: 3, turnover_max: 10,
  mv_min: 50, mv_max: 200, amp_min: 3, amp_max: 9, buy_ratio_min: 1.1, exclude_st: true,
  s5_required: false, s6_required: false, s7_required: false, s8_required: false, s7_ratio: 80, top_n: 10,
});
export const BOARD_CONFIG = {
  cyb: { name: "创业板", prefixes: ["sz300", "sz301"], limit: 20 },
  main: { name: "沪深主板", prefixes: ["sh600", "sh601", "sh603", "sh605", "sz000", "sz001", "sz002", "sz003"], limit: 10 },
  scb: { name: "科创板", prefixes: ["sh688", "sh689"], limit: 20 },
};
BOARD_CONFIG.all = { name: "创业板+沪深主板", prefixes: [...BOARD_CONFIG.cyb.prefixes, ...BOARD_CONFIG.main.prefixes], limit: null };
export const INDEX_NAMES = { sh000001: "上证指数", sz399001: "深证成指", sz399006: "创业板指" };
export const MAX_DEEP_CHECK = 80;
export const STEP_NAMES = {
  s1: "① 涨幅区间", s2: "② 量比", s3: "③ 换手率", s4: "④ 流通市值", s5: "⑤ 成交量持续放大",
  s6: "⑥ 均线多头排列", s7: "⑦ 分时强于大盘", s8: "⑧ 尾盘创新高", x1: "外内比(主动买盘)", x2: "现价≥今开",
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
const step = (key, passed, score, max, value, desc) => ({ key, name: STEP_NAMES[key], pass: passed, score, max, value, desc });
const missing = (key, desc) => step(key, null, 0, 15, "-", desc);
const pick = (row, aliases) => aliases.map((key) => row[key]).find((v) => v !== undefined && v !== null);
export function fullCode(v) {
  const text = String(v ?? "").trim().toLowerCase();
  if (/^(sh|sz)\d{6}$/.test(text)) return text;
  const suffix = text.match(/^(\d{6})\.(sh|sz)$/);
  if (suffix) return suffix[2] + suffix[1];
  if (/^\d{6}$/.test(text)) return (/^6/.test(text) ? "sh" : "sz") + text;
  throw new Error(`无效沪深证券代码：${text}`);
}
export const indexFor = (code) => /^sz30[012]/.test(code) ? "sz399006" : code.startsWith("sh") ? "sh000001" : "sz399001";
export const limitOf = (code) => /^sz30[012]|^sh68[89]/.test(code) ? 20 : 10;
export function strategyParams(config = {}) {
  const p = { ...DEFAULT_STRATEGY_PARAMS, ...(config.params ?? config) };
  if (!Object.hasOwn(BOARD_CONFIG, p.board)) throw new Error("board 必须是 cyb、main、scb 或 all");
  for (const key of Object.keys(DEFAULT_STRATEGY_PARAMS)) {
    if (key === "board") continue;
    if (typeof DEFAULT_STRATEGY_PARAMS[key] === "boolean") {
      if (typeof p[key] !== "boolean") throw new Error(`${key} 必须是布尔值`);
    } else {
      p[key] = number(p[key]);
      if (p[key] === null || p[key] < 0) throw new Error(`${key} 必须是非负数字`);
    }
  }
  for (const key of ["pct", "turnover", "mv", "amp"]) if (p[`${key}_min`] > p[`${key}_max`]) throw new Error(`${key}_min 不得大于 ${key}_max`);
  if (p.s7_ratio > 100) throw new Error("s7_ratio 不得超过 100");
  if (!Number.isInteger(p.top_n) || p.top_n < 1 || p.top_n > 80) throw new Error("top_n 必须是 1–80 的整数");
  return p;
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
  for (const [key, label, low, high, divisor] of [
    ["pct", "涨幅", p.pct_min, p.pct_max, 1], ["vol_ratio", "量比", p.vr_min, Infinity, 1],
    ["turnover", "换手率", p.turnover_min, p.turnover_max, 1], ["float_mv", "流通市值（亿）", p.mv_min, p.mv_max, 1e8],
    ["amplitude", "振幅", p.amp_min, p.amp_max, 1], ["buy_ratio", "外内比", p.buy_ratio_min, Infinity, 1],
  ]) {
    if (s[key] === null) reasons.push(`缺少${label}，无法校验硬性条件`);
    else if (s[key] / divisor < low || s[key] / divisor > high) reasons.push(`${label} ${round(s[key] / divisor)} 不满足 ${low}${Number.isFinite(high) ? `~${high}` : " 以上"}`);
  }
  return reasons;
}
export function snapshotSteps(s, p) {
  const pct = s.pct, vr = s.vol_ratio, to = s.turnover, mv = s.float_mv / 1e8, br = s.buy_ratio;
  const up = s.open !== null && s.price >= s.open;
  return {
    s1: step("s1", true, pct >= 3 && pct <= 5 ? 5 : 2, 5, `${pct.toFixed(2)}%`, `涨幅区间 ${p.pct_min}%~${p.pct_max}%；3%~5% 为最佳`),
    s2: step("s2", true, vr >= 1.5 && vr <= 2.5 ? 10 : vr > 2.5 && vr <= 3 ? 5 : 0, 10, vr.toFixed(2), "量比 1.5~2.5 满分，2.5~3.0 半分"),
    s3: step("s3", true, to >= 5 && to <= 8 ? 10 : to > 8 && to <= 10 ? 6 : 0, 10, `${to.toFixed(2)}%`, "换手率 5%~8% 满分，8%~10% 次之"),
    s4: step("s4", true, 0, 0, `${mv.toFixed(1)}亿`, `流通市值 ${p.mv_min}~${p.mv_max} 亿，仅过滤不计分`),
    x1: step("x1", br >= 1.2, br >= 1.5 ? 10 : br >= 1.2 ? 5 : 0, 10, br.toFixed(2), "外盘/内盘 ≥1.5 满分，≥1.2 半分"),
    x2: step("x2", s.open === null ? null : up, up ? 5 : 0, 5, `${s.price} / ${s.open ?? "-"}`, "现价≥今开加 5 分"),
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
export function step5Volume(bars, minutes) {
  const vols = bars.map((b) => b.volume);
  if (vols.length < 11) return missing("s5", `K线不足（${vols.length} 根），无法判断`);
  let today = vols.at(-1), note = ""; const pts = minutes.points ?? [];
  if (pts.length) {
    const elapsed = elapsedTradeMinutes(pts.at(-1).time);
    if (elapsed >= 30 && elapsed < 240) { today *= 240 / elapsed; note = `；盘中按已交易 ${elapsed} 分钟折算全天量`; }
  }
  const projected = [...vols.slice(0, -1), today], prev5 = mean(projected.slice(-6, -1)), ma5 = mean(projected.slice(-5)), ma10 = mean(projected.slice(-10));
  const c1 = ma5 > ma10, c2 = today > prev5;
  return step("s5", c1 && c2, c1 && c2 ? 15 : c1 || c2 ? 8 : 0, 15, prev5 ? `${(today / prev5).toFixed(2)}倍` : "-",
    `5日均量 ${c1 ? ">" : "≤"} 10日均量（${round(ma5)} / ${round(ma10)} 手）；今日量 ${c2 ? ">" : "≤"} 前5日均量${note}`);
}
export function step6MA(bars, price) {
  const closes = bars.map((b) => b.close);
  if (closes.length < 20) return missing("s6", `K线不足（${closes.length} 根），无法计算 MA20`);
  const ma5 = mean(closes.slice(-5)), ma10 = mean(closes.slice(-10)), ma20 = mean(closes.slice(-20));
  const align = ma5 > ma10 && ma10 > ma20, above = price >= ma5, rising = closes.length >= 25 && ma20 > mean(closes.slice(-25, -5));
  return step("s6", align && above, (align ? 10 : 0) + (above ? 3 : 0) + (rising ? 2 : 0), 15, align ? "多头" : "非多头",
    `MA5 ${ma5.toFixed(2)} / MA10 ${ma10.toFixed(2)} / MA20 ${ma20.toFixed(2)}；股价${above ? "站上" : "跌破"}MA5；MA20${rising ? "向上" : "走平或向下"}`);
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
export function step8TailHigh(s, minutes) {
  const pts = minutes.points ?? [], before = pts.filter((p) => p.time < "1430"), after = pts.filter((p) => p.time >= "1430");
  if (!before.length || !after.length) return missing("s8", "未到 14:30 或缺少尾盘前后分时，第8步暂不评估");
  const hb = Math.max(...before.map((p) => p.price)), ha = Math.max(...after.map((p) => p.price)), last = pts.at(-1);
  const newHigh = ha >= hb, hold = last.avg > 0 && last.price >= last.avg * 0.998;
  return step("s8", newHigh && hold, newHigh && hold ? 15 : newHigh ? 8 : ha >= hb * 0.99 ? 5 : 0, 15,
    newHigh ? "创新高" : "未创新高", `14:30 前最高 ${hb.toFixed(2)}，之后 ${ha.toFixed(2)}；最新价${hold ? "站稳" : "跌破或缺少"}均价线`);
}
export function evaluateStock(s, p, indexData = {}, tradeDate = "") {
  const date = normDate(s.quote_time) || normDate(tradeDate) || normDate(s.minutes.date);
  const minutes = cleanMinutes(s.minutes, date), bars = barsWithToday(s, s.kline, minutes, date), idx = indexData[indexFor(s.full_code)];
  const indexInfo = idx ? { ...idx, minutes: cleanMinutes(idx.minutes, date) } : undefined, snapshot = snapshotSteps(s, p);
  const steps = { s1: snapshot.s1, s2: snapshot.s2, s3: snapshot.s3, s4: snapshot.s4,
    s5: s.volume === null ? missing("s5", "缺少今日成交量，无法判断") : step5Volume(bars, minutes), s6: step6MA(bars, s.price), s7: step7Intraday(s, minutes, indexInfo, p.s7_ratio / 100),
    s8: step8TailHigh(s, minutes), x1: snapshot.x1, x2: snapshot.x2 };
  const score = Object.values(steps).reduce((sum, st) => sum + st.score, 0), { kline: _k, minutes: _m, ...stock } = s;
  return { ...stock, score, quant_score: score, steps,
    passed_count: Object.entries(steps).filter(([k, st]) => k.startsWith("s") && st.pass === true).length,
    missingFactors: Object.keys(steps).filter((k) => steps[k].pass === null),
    kline_tail: bars.slice(-10).map((b) => ({ date: b.date, close: round(b.close, 3), volume: round(b.volume, 0) })),
    minute_summary: { date: minutes.date, points: minutes.points.length, last_time: minutes.points.at(-1)?.time ?? null,
      high_time: minutes.points.reduce((best, point) => !best || point.price > best.price ? point : best, null)?.time ?? null },
    index_code: indexFor(s.full_code),
  };
}
export function prepareCandidates(rows, p) {
  const accepted = [], rejected = [], seen = new Set();
  rows.forEach((row, i) => {
    const s = normalizeCandidate(row, i), reasons = evaluateFilters(s, p);
    if (seen.has(s.full_code) && s.full_code) reasons.push("重复证券代码");
    if (s.full_code) seen.add(s.full_code);
    if (reasons.length) rejected.push({ code: s.code, name: s.name, reasons }); else accepted.push(s);
  });
  const prescore = (s) => Object.values(snapshotSteps(s, p)).reduce((sum, st) => sum + st.score, 0);
  if (accepted.length > MAX_DEEP_CHECK) accepted.sort((a, b) => prescore(b) - prescore(a) || b.vol_ratio - a.vol_ratio || a.code.localeCompare(b.code));
  return { candidates: accepted.slice(0, MAX_DEEP_CHECK), stage1: accepted.length, rejected };
}
export function screenCandidates(rows, config, options = {}) {
  if (!Array.isArray(rows)) throw new Error("candidates 必须是数组");
  if (!rows.length && !options.allowEmpty) throw new Error("candidates 为空，先获取尾盘行情再筛选");
  const p = strategyParams(config), topN = options.topN ?? p.top_n;
  if (!Number.isInteger(topN) || topN < 1 || topN > 80) throw new Error("候选数量必须是 1–80 的整数");
  const tradeDate = options.tradeDate ?? shanghaiDate(), { candidates, stage1, rejected } = prepareCandidates(rows, p);
  const warnings = [], dataGaps = [], kept = [];
  if (stage1 > MAX_DEEP_CHECK) warnings.push(`初筛 ${stage1} 只，按快照分仅深度校验前 ${MAX_DEEP_CHECK} 只`);
  for (const candidate of candidates) {
    const deep = options.deepData?.[candidate.full_code];
    const st = evaluateStock(deep ? { ...candidate, ...deep } : candidate, p, options.indexData, tradeDate);
    for (const k of st.missingFactors) dataGaps.push(`${st.code} ${STEP_NAMES[k]}：${st.steps[k].desc}`);
    const bad = ["s5", "s6", "s7", "s8"].filter((k) => p[`${k}_required`] && st.steps[k].pass !== true);
    if (bad.length) rejected.push({ code: st.code, name: st.name, reasons: bad.map((k) => `${STEP_NAMES[k]}为必须满足：${st.steps[k].desc}`) }); else kept.push(st);
  }
  kept.sort((a, b) => b.score - a.score || b.passed_count - a.passed_count || b.vol_ratio - a.vol_ratio || a.code.localeCompare(b.code));
  const top = kept.slice(0, topN).map((s, i) => ({ ...s, rank: i + 1 }));
  const quoteTime = rows.reduce((t, s) => String(s.quote_time ?? s.quoteTime ?? "") > t ? String(s.quote_time ?? s.quoteTime) : t, "");
  if (quoteTime && normDate(quoteTime) !== normDate(tradeDate)) warnings.push(`行情日期 ${normDate(quoteTime)} 与请求交易日 ${tradeDate} 不一致`);
  return { tradeDate, generatedAt: new Date().toISOString(), engine: "overnight-hold/0.5.0", board: p.board, board_name: BOARD_CONFIG[p.board].name,
    total: rows.length, accepted: kept.length, evaluated: candidates.length, rejected, top, dataGaps, warnings,
    market: { board_name: BOARD_CONFIG[p.board].name, total: rows.length, up: rows.filter((s) => number(s.pct ?? s.pctChange) > 0).length,
      down: rows.filter((s) => number(s.pct ?? s.pctChange) < 0).length, quote_time: quoteTime },
    stats: { snapshot: rows.length, stage1, deep_checked: candidates.length, kept: kept.length }, paramsSnapshot: { params: p, topN },
    nextStep: top.length ? "用 overnight_plan 生成建仓计划" : "无标的通过筛选，当日空仓" };
}
