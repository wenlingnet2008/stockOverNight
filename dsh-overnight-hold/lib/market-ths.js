import { INDEX_NAMES, number, normDate } from "./strategy.js";
import { isoDay } from "./trading-calendar.js";

// 与腾讯快照的数量单位对齐。沪市科创板按股，其余样本按手。
const volumeUnit = code => /^sh68[89]/.test(code) ? 1 : 100;

export function thsRequest(code, adjustment, range = "last") {
  const symbol = ({ sh000001: "1A0001", sh000688: "1A0688" })[code] ?? code.slice(2);
  const path = adjustment ? `line/hs_${symbol}/${adjustment}/${range}` : `time/hs_${symbol}/last`;
  return {
    symbol, callback: "quotebridge_v6_" + path.replaceAll("/", "_"),
    url: `https://d.10jqka.com.cn/v6/${path}.js`,
    headers: { "User-Agent": "Mozilla/5.0", Referer: `https://stockpage.10jqka.com.cn/${code.slice(2)}/` },
  };
}

function payload(text, target, code) {
  const body = text.trim().replace(/;$/, "").trimEnd();
  const start = body.indexOf("(");
  if (start < 1 || body.slice(0, start).trim() !== target.callback || !body.endsWith(")")) {
    throw new Error(`${code} 同花顺 JSONP 回调不匹配`);
  }
  const data = JSON.parse(body.slice(start + 1, -1));
  const node = target.callback.includes("_time_") ? data?.["hs_" + target.symbol] : data;
  if (!node || typeof node.data !== "string" || !node.data.trim()) throw new Error(`${code} 同花顺缺少行情数据`);
  if (INDEX_NAMES[code] && node.name !== INDEX_NAMES[code]) throw new Error(`${code} 同花顺指数名称不符`);
  return node;
}

export function parseThsKline(text, target, code) {
  const rows = payload(text, target, code).data.split(";").filter(Boolean);
  const bars = [];
  for (const line of rows) {
    const [day, o, h, l, c, v] = line.split(",");
    const date = isoDay(day);
    const [open, high, low, close, shares] = [o, h, l, c, v].map(number);
    if (!date || date <= bars.at(-1)?.date || !(low > 0 && open >= low && close >= low && high >= open && high >= close)
        || shares === null || shares < 0) throw new Error(`${code} 同花顺日K记录无效 ${day}`);
    bars.push({ date, open, close, high, low, volume: shares / volumeUnit(code), source: "ths" });
  }
  if (!bars.length) throw new Error(`${code} 同花顺日K无有效记录`);
  return bars;
}

export function parseThsMinutes(text, target, code, regularSessionOnly) {
  const node = payload(text, target, code);
  if (!isoDay(node.date)) throw new Error(`${code} 同花顺分时日期无效`);
  const rows = node.data.split(";").filter(Boolean).map(line => line.split(","));
  const points = [];
  let regularShares = 0;
  for (const [i, row] of rows.entries()) {
    const time = row[0];
    if (!/^(?:09[3-5]\d|10[0-5]\d|11(?:[0-2]\d|30)|1[34][0-5]\d|15(?:[0-2]\d|30))$/.test(time)
        || time <= points.at(-1)?.time) throw new Error(`${code} 同花顺分时时刻无效`);
    if (regularSessionOnly && time > "1500") continue;
    const [price, amount, avg, shares] = row.slice(1, 5).map(number);
    if (!(price > 0 && avg > 0 && shares >= 0 && amount >= 0) || shares === null || amount === null) {
      throw new Error(`${code} 同花顺分时记录无效 ${time}`);
    }
    // 13:00 有时重复下一分钟，沿用午休前状态，避免提前使用 13:01 的价格。
    const next = rows[i + 1];
    if (time === "1300" && next?.[0] === "1301" && row.slice(1, 5).every((v, j) => +v === +next[j + 1])) {
      if (points.at(-1)?.time === "1130") points.push({ ...points.at(-1), time });
      continue;
    }
    // 盘后字段是整个盘后时段的累计值。
    if (time <= "1500") regularShares += shares;
    const cumulative = regularShares + (time > "1500" ? shares : 0);
    points.push({ time, price, avg, cum_vol: cumulative / volumeUnit(code) });
  }
  if (!points.length) throw new Error(`${code} 同花顺分时无有效记录`);
  return { date: normDate(node.date), points, avg_estimated: false, source: "ths" };
}
