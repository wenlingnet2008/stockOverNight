import { previousTradingDays } from "./trading-calendar.js";

export const limitUpGene = {
  id: "limit_up_gene", prefix: "limit_up", version: 1, name: "涨停基因",
  description: "选股日前 N 个交易日内至少一次收盘封板。腾讯自动读取不复权日 K，按分核对涨停价，多次命中只加一次。",
  bonus: 5, needs: ["closes"],
  params: { days: { label: "回看交易日", default: 20, min: 1, max: 120 } },
  historyDays: ({ days }) => days + 6,
  evaluate({ date, closes, calendars, provider }, { days }) {
    const window = previousTradingDays(date, days, calendars);
    const covered = window.filter(day => closes.has(day));
    const hits = covered.filter(day => {
      const row = closes.get(day);
      return row.closeCents === row.limitCents;
    });
    const pass = hits.length ? true : covered.length === days ? false : null;
    const count = hits.length, lastDate = hits[0] ?? null;
    const coverage = '覆盖 ' + covered.length + '/' + days + ' 日';
    const value = pass ? (covered.length < days ? "至少 " : "") + count + " 次" : pass === false ? "未命中" : "未评估";
    const reason = window.length < days ? "交易日历不足" : "缺少确切收盘价或涨停价";
    const desc = coverage + " · " + (pass ? "最近确认封板 " + lastDate : pass === false ? "无收盘封板" : reason);
    return { pass, value, desc, count, lastDate, checkedDays: covered.length, provider,
      evidenceTitle: "查看封板记录",
      evidence: hits.map(day => ({ date: day, ...closes.get(day) })) };
  },
};
