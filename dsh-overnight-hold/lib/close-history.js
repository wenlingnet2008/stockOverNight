/** 同源、不复权的收盘证据。行情抓取在事务外，读历史不会创建工作区或改动账本。 */
import { existsSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { fullCode, shanghaiDate } from "./strategy.js";
import { isoDay, isTradingDay } from "./trading-calendar.js";
import { withDatabase } from "./database.js";

function cents(value) {
  if (!/^\d+(?:\.\d{1,2})?$/.test(String(value))) return null;
  const n = Math.round(Number(value) * 100);
  return Number.isSafeInteger(n) && n > 0 ? n : null;
}
function calendars(db) {
  return Object.fromEntries(db.prepare("SELECT * FROM trading_calendars").all()
    .map(r => [r.year, new Set(JSON.parse(r.sessions))]));
}
function validateCalendar({ year, sessions }) {
  const valid = Array.isArray(sessions) && sessions.length >= 230 && sessions.length <= 255 &&
    sessions.every((d, i) => typeof d === "string" && d === isoDay(d) && d.slice(0, 4) === String(year)
      && ![0, 6].includes(new Date(d).getUTCDay()) && (!i || d > sessions[i-1]));
  if (!valid) throw new Error("请提供完整年度沪深交易日历，按 YYYY-MM-DD 升序且不重复");
  return sessions;
}
function add(history, code, day, row) {
  if (!history.closes.has(code)) history.closes.set(code, new Map());
  const daily = history.closes.get(code), old = daily.get(day);
  if (old && (old.closeCents !== row.closeCents || old.limitCents !== row.limitCents))
    throw new Error(code + " " + day + " 有冲突的收盘数据");
  daily.set(day, row);
}

export function parseClosingData(input, provider, known = {}, origin = "import", now = new Date()) {
  if (!["tencent", "klineapi"].includes(provider) || (input?.provider ?? input?.marketProvider) !== provider || (input?.marketProvider && input.marketProvider !== provider))
    throw new Error("JSON 必须声明与当前设置相同的 provider（tencent 或 klineapi）");
  const history = { provider, calendars: { ...known }, closes: new Map(), skipped: 0 };
  if (input.calendar) {
    const valid = validateCalendar(input.calendar);
    history.calendars[input.calendar.year] = new Set(valid);
  }
  const rows = input.records ?? input.stocks ?? (input.calendar ? [] : null);
  if (!Array.isArray(rows) || (!rows.length && !input.calendar)) throw new Error("需要非空 records 或 stocks 数组");
  const today = shanghaiDate(now);
  const clock = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Shanghai", timeStyle: "medium" }).format(now).replaceAll(":", "");
  for (const r of rows) {
    if (!r || (r.marketProvider ?? provider) !== provider || (r.provider ?? provider) !== provider)
      throw new Error("记录的行情来源不一致");
    const time = String(r.quote_time ?? "");
    const day = isoDay(r.date ?? r.tradeDate ?? input.tradeDate ?? time.slice(0, 8));
    const dated = time.length === 14 && /^\d{8}(?:1[5-9]|2[0-3])[0-5]\d[0-5]\d$/.test(time)
      && isoDay(time.slice(0, 8)) === day;
    const final = input.records && r.close != null;
    const closeCents = cents(final ? r.close : r.price), limitCents = cents(r.limit_up);
    if (!day || (input.tradeDate && day !== isoDay(input.tradeDate)) || day > today || (day === today && (clock < "150000" || time.slice(8) > clock)) ||
        isTradingDay(day, history.calendars) !== true || ((time || !final) && !dated) ||
        r.suspended || r.no_limit || r.adjusted || (r.volume != null && !(Number(r.volume) > 0)) ||
        (!final && !(Number(r.volume) > 0)) || !closeCents || !limitCents || closeCents > limitCents) {
      history.skipped++;
      continue;
    }
    const code = fullCode(r.full_code ?? r.code);
    if ((r.code && fullCode(r.code) !== code) || fullCode(code.slice(2)) !== code) throw new Error("收盘数据证券代码不一致");
    add(history, code, day, { closeCents, limitCents, quoteTime: time, origin });
  }
  return history;
}

export function storeClosingData(db, input, provider, origin = "import") {
  const data = parseClosingData(input, provider, calendars(db.db), origin);
  return db.transaction(() => {
    if (input.calendar) db.db.prepare("INSERT OR REPLACE INTO trading_calendars VALUES(?,?)")
      .run(String(input.calendar.year), JSON.stringify(input.calendar.sessions));
    const insert = db.db.prepare("INSERT OR IGNORE INTO closing_quotes VALUES(?,?,?,?,?,?,?)");
    const current = db.db.prepare("SELECT close_cents,limit_cents FROM closing_quotes WHERE provider=? AND code=? AND trade_date=?");
    let saved = 0, duplicates = 0;
    for (const [code, rows] of data.closes) for (const [day, r] of rows) {
      if (insert.run(provider, code, day, r.closeCents, r.limitCents, r.quoteTime, origin).changes) saved++;
      else {
        const old = current.get(provider, code, day);
        if (old.close_cents !== r.closeCents || old.limit_cents !== r.limitCents)
          throw new Error(code + " " + day + " 与已归档价格冲突，本批未导入");
        duplicates++;
      }
    }
    return { saved, duplicates, skipped: data.skipped, calendarYear: input.calendar?.year ?? null };
  });
}

// 仅给进入深度校验的证券读一次。停牌、数据断档不会改变交易日窗口。
export function historyLoader(stateDir, provider) {
  return (candidates, tradeDate) => {
    const path = join(stateDir, "overnight.sqlite");
    const history = { provider, calendars: {}, closes: new Map() };
    if (!existsSync(path)) return history;
    const db = new DatabaseSync(path, { readOnly: true });
    try {
      if (!db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='closing_quotes'").get()) return history;
      history.calendars = calendars(db);
      const query = db.prepare("SELECT * FROM closing_quotes WHERE provider=? AND code=? AND trade_date<? ORDER BY trade_date DESC LIMIT 120");
      for (const s of candidates) {
        const end = isoDay(s.quote_time.slice(0, 8)) || isoDay(tradeDate) || shanghaiDate();
        for (const r of query.all(provider, s.full_code, end)) add(history, r.code, r.trade_date,
          { closeCents: r.close_cents, limitCents: r.limit_cents, quoteTime: r.quote_time, origin: r.origin });
      }
      return history;
    } finally { db.close(); }
  };
}

export function archiveClosingQuotes(stateDir, result) {
  if (!result.quoteSnapshot?.some(r => /^\d{8}(1[5-9]|2[0-3])/.test(r.quote_time))) return;
  try {
    result.closingArchive = withDatabase(stateDir, db => storeClosingData(db, {
      provider: result.marketProvider, stocks: result.quoteSnapshot, tradeDate: result.tradeDate,
    }, result.marketProvider, "snapshot"));
    const { saved, duplicates, skipped } = result.closingArchive;
    if (skipped && !(saved + duplicates)) result.warnings.push("本批没有可归档的有效收盘价及涨停价，请检查行情日期、时间与交易日历。");
  } catch (error) {
    result.warnings.push("收盘归档失败：" + error.message);
  }
}
