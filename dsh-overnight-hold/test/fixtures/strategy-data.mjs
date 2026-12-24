export const tradeDate = "2026-12-10";
export const kline = Array.from({ length: 30 }, (_, i) => ({ date: `2026-11-${String(i + 1).padStart(2, "0")}`, open: 14 + i * 0.15, close: 14 + i * 0.15, high: 15 + i * 0.15, low: 13 + i * 0.15, volume: 1000 + i * 20 }));
export const points = [...Array.from({ length: 10 }, (_, i) => ({ time: "093" + i, price: 19.5 + i * 0.01, cum_vol: 100 + i * 100, avg: 19.4 })),
  ...Array.from({ length: 4 }, (_, i) => ({ time: "143" + i, price: 19.9 + i * 0.05, cum_vol: 8000 + i * 500, avg: 19.5 }))];
export const minutes = { date: "20261210", points };
export const indexes = { sz399006: { code: "sz399006", name: "创业板指", prev_close: 100, minutes: { date: "20261210", points: points.map((p) => ({ ...p, price: 100.5, avg: 100 })) } } };
export const stock = { full_code: "sz300001", code: "300001", name: "Sample", price: 20, prev_close: 19.2, open: 19.5, high: 20.1, low: 19.3,
  pct: 4, turnover: 6, vol_ratio: 2, volume: 10000, amount_wan: 20000, float_mv: 100e8, amplitude: 5, buy_ratio: 1.6, limit_up: 23.04, quote_time: "20261210143300", kline, minutes };
export const candidates = [stock, { ...stock, full_code: "sz300002", code: "300002", pct: 5.6 },
  { ...stock, full_code: "sz300003", code: "300003", vol_ratio: 2.8, turnover: 8 },
  { ...stock, full_code: "sz300004", code: "300004", name: "ST Test" },
  { ...stock, full_code: "sz300005", code: "300005", float_mv: 49e8 },
  { ...stock, full_code: "sz300006", code: "300006", amplitude: 10 },
  { ...stock, full_code: "sz300007", code: "300007", buy_ratio: 1 },
  { ...stock, full_code: "sz300008", code: "300008", suspended: true },
  { ...stock, full_code: "sh600001", code: "600001" },
  { ...stock, full_code: "sz300009", code: "300009", turnover: null }];
export function quoteRecord(code, overrides = {}) {
  const f = Array(55).fill("0");
  Object.assign(f, { 1: "Sample", 2: code.slice(2), 3: "20", 4: "19.2", 5: "19.5", 7: "1600", 8: "1000", 30: "20261210143300", 32: "4", 33: "20.1", 34: "19.3", 36: "10000", 37: "20000", 38: "6", 44: "100", 47: "23.04", 49: "2" }, overrides);
  return `v_${code}="${f.join("~")}";`;
}
// 在线请求样本覆盖到快照前一日，离线样本的日期保持原样。
const history = kline.map((bar, i) => ({...bar, date:new Date(Date.UTC(2026, 10, 10+i)).toISOString().slice(0,10)}));
export function marketFetch(overrides = {}) {
  return async (url) => {
    const text = String(url), parsed = new URL(text);
    if (overrides.request) return overrides.request(text);
    let value;
    if (text.includes("qt.gtimg.cn")) {
      const codes = text.split("q=")[1].split(",");
      const body = codes.map((c) => quoteRecord(c, c === "sz399006" ? { 3: "100.5", 4: "100", 32: "0.5" } : {})).join("\n");
      return { ok: true, arrayBuffer: async () => new TextEncoder().encode(body).buffer };
    }
    if (parsed.hostname === "d.10jqka.com.cn") {
      const [, , kind, symbol] = parsed.pathname.split("/");
      const callback = "quotebridge" + parsed.pathname.replaceAll("/", "_").slice(0, -3);
      const index = symbol === "hs_399006";
      const pts = index ? indexes.sz399006.minutes.points : points;
      const data = pts.map((p,i) => [p.time,p.price,0,p.avg,(p.cum_vol-(pts[i-1]?.cum_vol??0))*100].join(",")).join(";");
      const result = kind === "line"
        ? { data:history.map(b=>[b.date.replaceAll("-",""),b.open,b.high,b.low,b.close,b.volume*100,0,0].join(",")).join(";") }
        : { [symbol]:{ name:index?"创业板指":"Sample",date:"20261210",data } };
      return new Response(callback+"("+JSON.stringify(result)+")");
    }
    if (text.includes("fqkline")) {
      const param = parsed.searchParams.get("param"), code = param.split(",")[0];
      const key = param.endsWith(",qfq") ? "qfqday" : "day";
      value = { data: { [code]: { [key]: history.map((b) => [b.date, b.open, b.close, b.high, b.low, b.volume]) } } };
    } else {
      const code = parsed.searchParams.get("code"), pts = code === "sz399006" ? indexes.sz399006.minutes.points : points;
      value = parsed.pathname.includes("stockinfoquery")
        ? { code: 0, data: { stockCode: code, fs: { fsType: "d1", fsList: [{ date: "20261210", pointList: pts.map(p => ({tm:p.time,pix:p.price,vol:p.cum_vol,amt:p.avg*p.cum_vol*100})) }] } } }
        : { data: { [code]: { data: { date: "20261210", data: pts.map((p) => `${p.time} ${p.price} ${p.cum_vol} ${p.avg * p.cum_vol * 100}`) } } } };
    }
    return { ok: true, json: async () => value, text: async () => JSON.stringify(value) };
  };
}
