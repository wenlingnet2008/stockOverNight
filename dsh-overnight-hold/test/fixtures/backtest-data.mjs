import { DEFAULT_PARAMS } from "../../lib/engine.js";
export const backtestConfig = { ...DEFAULT_PARAMS, capital: 100000, topN: 3, maxPositionPct: 35, cashBufferPct: 20 };
export function backtestDataset() {
  const dates = ["2026-12-10", "2026-12-11", "2026-12-14"];
  const kline = [];
  for (let date = new Date("2026-10-29T00:00:00Z"); date < new Date("2026-12-10T00:00:00Z"); date.setUTCDate(date.getUTCDate() + 1)) {
    if ([0, 6].includes(date.getUTCDay())) continue;
    const i = kline.length, price = 14 + i * 0.15;
    kline.push({ date: date.toISOString().slice(0, 10), open: price, close: price, high: price + 0.5, low: price - 0.5, volume: 1000 + i * 20 });
  }
  const days = dates.map((tradeDate, i) => {
    const open = i ? 21.01 : 19.5, prev_close = i ? 20.2 : 19.2;
    const points = [
      ...Array.from({ length: 10 }, (_, j) => ({ time: "093" + j, price: j ? 19.5 + j * 0.01 : open, cum_vol: 1000 + j * 100, avg: 19.4 })),
      { time: "1000", price: 20.5, cum_vol: 3000, avg: 19.5 }, { time: "1430", price: 19.9, cum_vol: 8000, avg: 19.5 },
      { time: "1450", price: 20, cum_vol: 10000, avg: 19.5 }, { time: "1451", price: 20.05, cum_vol: 10500, avg: 19.5 }, { time: "1500", price: 20.2, cum_vol: 11000, avg: 19.5 },
    ];
    const minutes = { date: tradeDate.replace(/-/g, ""), points };
    const candidate = { code: "300001", name: "虚构回测样例", price: 20, pct: 4, vol_ratio: 2, turnover: 6, float_mv: 100e8, amplitude: 5,
      buy_ratio: 1.6, prev_close, open, high: 20.2, low: 19.3, volume: 10000, amount: 20000000, quote_time: minutes.date + "145000", kline: structuredClone(kline), minutes: structuredClone(minutes) };
    return { tradeDate, candidates: i ? [] : [candidate], indexData: { sz399006: { name: "虚构指数", prev_close: 100,
      minutes: { date: minutes.date, points: points.map((p) => ({ time: p.time, price: 100.5, avg: 100, cum_vol: p.cum_vol })) } } },
      executionData: { sz300001: { open, prev_close, close: 20.2, limit_up: 24, limit_down: 18, minutes: structuredClone(minutes) } } };
  });
  return { schemaVersion: 1, source: { name: "虚构历史样例，仅用于功能演示", universe: "provided-pool" }, tradingDates: dates, days };
}
