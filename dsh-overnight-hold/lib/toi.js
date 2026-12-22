import { previousTradingDays } from "./trading-calendar.js";

export const toiEnabled = p => p.scoring_version === "v2" && p.toi_enabled;
export const toiPenalty = value => Number.isFinite(value) && value < -0.5 ? 5 : 0;

// 以分比较 ON > 0 和 ON > ID，避免浮点误差把相等的收益率算成事件。
function referenceCents(close, ex, date) {
  if (ex == null) return Math.round(close * 100);
  if (!/^(增加特别派息)?10派[\d.]+元$/.test(ex.FHcontent) || ex.cqr !== date ||
      !(Number(ex.fh_sh) > 0 && Number.isFinite(Number(ex.fh_sh)))) return null;
  // fh_sh 为每十股现金，前收扣息后按分四舍五入。
  return Math.floor((Math.round(close * 1e8) - Math.round(Number(ex.fh_sh) * 1e7) + 500000) / 1e6);
}

export function evaluateToi(history, date, calendars) {
  const days = previousTradingDays(date, 21, calendars).reverse();
  const events = [];
  const result = (reason, value = null) => ({
    from: days[1], asof: days.at(-1), events, eventCount: events.length,
    value, penalty: toiPenalty(value), reason,
  });
  if (days.length !== 21) return result("交易日历不足");
  if (!history || history.error) return result(history?.error || "缺少 TOI 历史数据");
  let missing;
  for (let i = 1; i < days.length; i++) {
    const d = days[i], t = history[d], prev = history[days[i - 1]]?.c;
    if (![prev,t?.o,t?.c,t?.v].every(n => Number.isFinite(n) && n > 0))
      return result(d + " 日线或前收缺失、停牌");
    const ref = referenceCents(prev, t.ex, d);
    if (ref === null) return result(d + " 除权信息不全或不支持");
    if (ref <= 0) return result(d + " 前收异常");
    const o = Math.round(t.o * 100), c = Math.round(t.c * 100);
    if (o <= ref || o * o <= c * ref) continue;
    const valid = !t.reason && Number.isFinite(t.total) && Number.isFinite(t.auction)
      && t.auction > 0 && t.auction < t.total;
    if (!valid) missing ??= d + " " + (t.reason || "事件日成交量缺失");
    events.push({ date:d, spread:o/ref - c/o, share:valid ? 1 - t.auction/t.total : null });
  }
  if (events.length < 4) return result("事件不足 4 次");
  if (missing) return result(missing);
  // 组合相关性使用不同的样本数和零方差规则，不能复用。
  const mx = events.reduce((s,e) => s + e.spread, 0) / events.length;
  const my = events.reduce((s,e) => s + e.share, 0) / events.length;
  let xx = 0, yy = 0, xy = 0;
  for (const e of events) {
    const x = e.spread - mx, y = e.share - my;
    xx += x*x; yy += y*y; xy += x*y;
  }
  const den = Math.sqrt(xx * yy);
  return den > 1e-14 ? result("", Math.max(-1, Math.min(1, xy/den))) : result("事件方差过小");
}
