/** 历史回放：独立账本，策略只能读取决策时点之前的数据。 */
import { buildPlan, estimateBuyFees, estimateSellFees } from "./engine.js";
import { fullCode, normalizeCandidate, screenCandidates } from "./strategy.js";

export const BACKTEST_VERSION = "0.5.0";
const cents = (value) => Math.round(value * 100);
const money = (value) => value / 100;
const rounded = (value) => Math.round(value * 10000) / 10000;
const positive = (value) => typeof value === "number" && Number.isFinite(value) && value > 0;
const object = (value) => value && typeof value === "object" && !Array.isArray(value);
export function backtestDate(value) {
  const date = new Date(String(value) + "T00:00:00Z");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value ?? "") || !Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== value) throw new Error("回测日期必须是有效 YYYY-MM-DD");
  return value;
}
export function minuteClock(value) {
  const clock = String(value ?? "").replace(":", "");
  if (!/^(?:[01]\d|2[0-3])[0-5]\d$/.test(clock)) throw new Error("回测时间必须是有效 HH:MM");
  return clock;
}
const nextMinute = (clock) => {
  const n = Number(clock.slice(0, 2)) * 60 + Number(clock.slice(2)) + 1;
  return String(Math.floor(n / 60)).padStart(2, "0") + String(n % 60).padStart(2, "0");
};
function cleanMinutes(input, day, label) {
  if (!input) return [];
  if (!object(input) || !Array.isArray(input.points) || String(input.date).replace(/-/g, "") !== day.replace(/-/g, "")) throw new Error(`${day} ${label} 分时日期或格式错误`);
  const seen = new Set();
  return input.points.map((point) => {
    if (!object(point)) throw new Error(`${day} ${label} 分时点不是对象`);
    const time = minuteClock(point.time);
    if (!positive(point.price) || seen.has(time)) throw new Error(`${day} ${label} 分时价格无效或时间重复`);
    for (const key of ["volume", "cum_vol"]) if (point[key] !== undefined && (!Number.isFinite(point[key]) || point[key] < 0)) throw new Error(`${day} ${label} 分时成交量无效`);
    seen.add(time);
    return { ...point, time };
  }).sort((a, b) => a.time.localeCompare(b.time));
}
function executionRows(day) {
  if (!object(day.executionData)) throw new Error(`${day.tradeDate} 缺少 executionData`);
  const rows = new Map();
  for (const [key, value] of Object.entries(day.executionData)) {
    const code = fullCode(key);
    if (!object(value) || rows.has(code)) throw new Error(`${day.tradeDate} 执行行情重复或无效`);
    if (value.suspended !== undefined && typeof value.suspended !== "boolean") throw new Error(`${code} suspended 必须是布尔值`);
    if (value.corporateAction !== undefined && typeof value.corporateAction !== "boolean") throw new Error(`${code} corporateAction 必须是布尔值`);
    if (!value.suspended && (!positive(value.open) || !positive(value.prev_close) || !positive(value.close) || !positive(value.limit_up) || !positive(value.limit_down) || value.limit_down >= value.limit_up)) throw new Error(`${day.tradeDate} ${code} 缺少有效开盘/昨收/收盘/涨跌停价`);
    const points = cleanMinutes(value.minutes, day.tradeDate, code);
    if (!value.suspended && !points.length) throw new Error(`${day.tradeDate} ${code} 缺少执行分时`);
    rows.set(code, { ...value, points, byTime: new Map(points.map((p) => [p.time, p])) });
  }
  return rows;
}
function snapshotRows(day, signal, execution) {
  if (!Array.isArray(day.candidates) || !object(day.indexData)) throw new Error(`${day.tradeDate} 缺少 candidates/indexData`);
  return day.candidates.map((row) => {
    if (!object(row)) throw new Error(`${day.tradeDate} 历史快照不是对象`);
    const stock = normalizeCandidate(row);
    const stamp = stock.quote_time;
    if (!/^\d{14}$/.test(stamp) || stamp.slice(0, 8) !== day.tradeDate.replace(/-/g, "") || stamp.slice(8, 12) !== signal || stamp.slice(12) !== "00") throw new Error(`${day.tradeDate} ${stock.code} 快照必须属于选股时点 ${signal.slice(0, 2)}:${signal.slice(2)}:00`);
    // 明确要求快照 price，不能把执行行情里的全天 close 当作决策价。
    stock.price = positive(row.price) ? row.price : null;
    const points = cleanMinutes(row.minutes ?? execution.get(stock.full_code)?.minutes, day.tradeDate, stock.code).filter((p) => p.time <= signal);
    const kline = (row.kline ?? []).map((bar) => ({ ...bar, date: backtestDate(String(bar.date).replace(/^(\d{4})(\d{2})(\d{2})$/, "$1-$2-$3")) })).filter((bar) => bar.date < day.tradeDate);
    return { ...stock, kline, minutes: { date: day.tradeDate.replace(/-/g, ""), points } };
  });
}
function indexRows(day, signal) {
  return Object.fromEntries(Object.entries(day.indexData).map(([code, row]) => {
    if (!object(row)) throw new Error(`${day.tradeDate} 指数数据无效`);
    return [code, { ...row, minutes: { date: day.tradeDate.replace(/-/g, ""), points: cleanMinutes(row.minutes, day.tradeDate, code).filter((p) => p.time <= signal) } }];
  }));
}
function hasVolume(row, point) {
  if (point.volume !== undefined) return point.volume > 0;
  if (point.cum_vol === undefined) return false;
  const index = row.points.indexOf(point);
  return point.cum_vol > (index ? row.points[index - 1].cum_vol ?? point.cum_vol : 0);
}
function fillPrice(price, side, slippage) {
  return cents(price * (1 + (side === "buy" ? 1 : -1) * slippage / 10000)) / 100;
}

export async function runBacktest(dataset, config, options = {}) {
  if (!object(dataset) || dataset.schemaVersion !== 1 || !Array.isArray(dataset.tradingDates) || !Array.isArray(dataset.days)) throw new Error("历史数据需要 schemaVersion=1、tradingDates 和 days");
  const calendar = dataset.tradingDates.map(backtestDate);
  if (!calendar.length || calendar.some((date, i) => i && date <= calendar[i - 1])) throw new Error("tradingDates 必须非空、升序且不能重复");
  const entries = new Map();
  for (const day of dataset.days) {
    if (!object(day)) throw new Error("days 中的交易日无效");
    backtestDate(day.tradeDate);
    if (!calendar.includes(day.tradeDate) || entries.has(day.tradeDate)) throw new Error("days 存在重复或不在交易日历中的日期");
    entries.set(day.tradeDate, day);
  }
  const startDate = backtestDate(options.startDate ?? calendar[0]), endDate = backtestDate(options.endDate ?? calendar.at(-1));
  if (startDate > endDate) throw new Error("回测开始日期不能晚于结束日期");
  const dates = calendar.filter((date) => date >= startDate && date <= endDate);
  if (!dates.length) throw new Error("回测区间内没有交易日");
  const capital = options.capital ?? config.capital, topN = options.topN ?? config.topN;
  if (!positive(capital) || !Number.isSafeInteger(cents(capital))) throw new Error("回测资金必须是有效正数");
  if (!Number.isInteger(topN) || topN < 1 || topN > 10) throw new Error("回测持股数量必须是1–10的整数");
  const signal = minuteClock(options.signalTime ?? "14:50"), fillTime = nextMinute(signal), forceTime = minuteClock(config.plan.forceExitTime);
  const [entryStart, entryEnd] = config.plan.entryWindow.split("-").map(minuteClock);
  if (signal < entryStart || fillTime > entryEnd) throw new Error("选股及下一分钟成交必须落在配置的尾盘买入窗口内");
  if (forceTime < "0930" || forceTime >= signal) throw new Error("回测清仓时间必须在09:30与选股时点之间");
  const slippageBps = options.slippageBps ?? 5;
  if (!Number.isFinite(slippageBps) || slippageBps < 0 || slippageBps > 100) throw new Error("slippageBps 必须在0–100之间");
  const params = { ...config, capital, topN };
  const initial = cents(capital), positions = new Map(), trades = [], daily = [], warnings = new Set([
    "排名仅覆盖输入股票池；历史数据完整性由数据提供方保证。",
    "采用分钟参考价格与滑点，不模拟撮合队列、市场冲击或真实成交能力。",
    "首版不计算分红送转；持仓跨越已标注公司行为时拒绝回测。",
  ]);
  let cash = initial, peak = initial, maxDrawdownPct = 0;
  const started = Date.now();
  for (const date of dates) {
    if (Date.now() - started > 150000) throw new Error("回测超过150秒，请缩小区间或拆分数据集");
    const entry = entries.get(date);
    if (!entry) throw new Error(`${date} 缺少历史日文件，不能当作空仓日`);
    const day = options.loadDay ? await options.loadDay(entry) : entry;
    if (day.tradeDate !== date) throw new Error(`${date} 日文件交易日不匹配`);
    const execution = executionRows(day);
    const snapshots = snapshotRows(day, signal, execution), indexes = indexRows(day, signal);
    const screen = screenCandidates(snapshots, params, { tradeDate: date, indexData: indexes, allowEmpty: true });
    for (const warning of screen.warnings) warnings.add(`${date} ${warning}`);
    const skipped = [], fills = [], dayWarnings = [...screen.dataGaps];
    let allocation = null, reserveCash = 0;
    const rowFor = (code) => {
      const row = execution.get(code);
      if (!row) throw new Error(`${date} ${code} 缺少持仓或候选股票的执行行情`);
      return row;
    };
    for (const [code, position] of positions) {
      const row = rowFor(code);
      if (row.corporateAction) throw new Error(`${date} ${code} 持仓跨越公司行为，首版不支持`);
      const gap = row.suspended ? null : (row.open / row.prev_close - 1) * 100;
      position.due = position.overdue || gap !== null && (gap >= params.plan.takeProfitGapPct || gap <= -params.plan.stopLossGapPct) ? "0930" : forceTime;
      position.exitReason = position.overdue ? "延期退出" : gap !== null && gap >= params.plan.takeProfitGapPct ? "开盘止盈" : gap !== null && gap <= -params.plan.stopLossGapPct ? "开盘止损" : "定时清仓";
    }
    // 延期退出可能发生在下午，必须在真实事件时点释放现金。
    const times = new Set(["0930", forceTime, signal, fillTime, "1500"]);
    for (const row of execution.values()) for (const point of row.points) if (point.time >= "0930" && point.time <= "1500") times.add(point.time);
    for (const time of [...times].sort()) {
      for (const [code, position] of positions) {
        if (position.buyDate === date || time < position.due) continue;
        const row = rowFor(code), point = row.byTime.get(time);
        if (!row.suspended && !point && time === position.due) throw new Error(`${date} ${code} 缺少退出时点 ${time} 的分钟数据`);
        const base = time === "0930" ? row.open : point?.price;
        const price = positive(base) ? fillPrice(base, "sell", slippageBps) : null;
        if (row.suspended || !point || !hasVolume(row, point) || price <= row.limit_down) {
          if (!position.overdue) dayWarnings.push(`${code} 无法按纪律退出，保留持仓并顺延`);
          position.overdue = true;
          continue;
        }
        const amount = cents(price * position.shares), fee = cents(estimateSellFees(money(amount), params.fees));
        cash += amount - fee;
        const net = amount - fee - position.costCents;
        trades.push({ code: code.slice(2), name: position.name, score: position.score, shares: position.shares,
          buyDate: position.buyDate, buyTime: position.buyTime, buyPrice: position.buyPrice, buyFee: money(position.buyFeeCents),
          sellDate: date, sellTime: time, sellPrice: price, sellFee: money(fee), exitReason: position.exitReason,
          netPnl: money(net), returnPct: rounded(net / position.costCents * 100), holdingDays: calendar.indexOf(date) - calendar.indexOf(position.buyDate) });
        fills.push({ code: code.slice(2), side: "sell", time, price, shares: position.shares, fee: money(fee) });
        positions.delete(code);
      }
      if (time === signal) {
        let retainedValue = 0;
        for (const [code, position] of positions) {
          const row = rowFor(code), point = row.points.filter((p) => p.time <= signal).at(-1);
          const mark = row.suspended ? position.markPrice : point?.price;
          if (!positive(mark)) throw new Error(`${date} ${code} 缺少决策时点持仓估值`);
          retainedValue += cents(mark * position.shares);
        }
        const equity = cash + retainedValue, slots = Math.max(0, topN - positions.size);
        reserveCash = Math.ceil(equity * params.cashBufferPct / 100);
        const budget = Math.max(0, cash - reserveCash);
        if (slots && budget && equity > 0) {
          const picks = screen.top.filter((p) => !positions.has(p.full_code));
          allocation = buildPlan({ picks, params: { ...params, topN: slots, cashBufferPct: 100 - budget / equity * 100 }, capital: money(equity), tradeDate: date });
          skipped.push(...allocation.skipped);
        }
      }
      if (time === fillTime && allocation) {
        for (const pick of allocation.allocation) {
          const code = fullCode(pick.code), row = rowFor(code), point = row.byTime.get(time);
          if (row.corporateAction) throw new Error(`${date} ${code} 公司行为日，首版不支持建仓`);
          const price = point && fillPrice(point.price, "buy", slippageBps);
          if (row.suspended || !point || !hasVolume(row, point) || price >= row.limit_up) { skipped.push({ code: pick.code, reason: "缺少买入分钟、无成交量、停牌或涨停，未成交" }); continue; }
          let shares = pick.shares, amount = 0, fee = 0;
          while (shares > 0) {
            amount = cents(shares * price); fee = cents(estimateBuyFees(money(amount), params.fees));
            if (amount + fee <= Math.min(Math.max(0, cash - reserveCash), cents(allocation.perNameBudget))) break;
            shares -= 100;
          }
          if (!shares) { skipped.push({ code: pick.code, reason: "成交价格及费用超过整手预算，未成交" }); continue; }
          cash -= amount + fee;
          positions.set(code, { name: pick.name, score: pick.score, shares, buyDate: date, buyTime: time, buyPrice: price, buyFeeCents: fee, costCents: amount + fee, markPrice: price, overdue: false });
          fills.push({ code: pick.code, side: "buy", time, price, shares, fee: money(fee) });
        }
      }
    }
    let marketValue = 0;
    const marks = [];
    for (const [code, position] of positions) {
      const row = rowFor(code);
      if (positive(row.close)) position.markPrice = row.close;
      else if (row.suspended) dayWarnings.push(`${code} 停牌，沿用上次估值`);
      else throw new Error(`${date} ${code} 缺少收盘估值`);
      const holdingDays = calendar.indexOf(date) - calendar.indexOf(position.buyDate);
      if (holdingDays >= params.plan.maxHoldDays && position.overdue) dayWarnings.push(`${code} 已超过最长持有期，等待可交易行情退出`);
      const value = cents(position.markPrice * position.shares);
      marketValue += value;
      marks.push({ code: code.slice(2), name: position.name, shares: position.shares, markPrice: position.markPrice, marketValue: money(value), unrealizedPnl: money(value - position.costCents), overdue: position.overdue });
    }
    const equity = cash + marketValue;
    peak = Math.max(peak, equity); maxDrawdownPct = Math.max(maxDrawdownPct, (peak - equity) / peak * 100);
    if (cash < 0 || !Number.isSafeInteger(equity)) throw new Error("回测账本资金越界");
    daily.push({ tradeDate: date, cash: money(cash), marketValue: money(marketValue), equity: money(equity), returnPct: rounded((equity / initial - 1) * 100),
      scanned: screen.total, accepted: screen.accepted, top: screen.top, rejected: screen.rejected, plan: allocation, fills, skipped, positions: marks, warnings: dayWarnings });
    await new Promise((resolve) => setImmediate(resolve));
  }
  const wins = trades.filter((t) => t.netPnl > 0), losses = trades.filter((t) => t.netPnl < 0);
  const realized = trades.reduce((sum, t) => sum + cents(t.netPnl), 0), finalEquity = cents(daily.at(-1).equity);
  const openPositions = [...positions.entries()].map(([code, p]) => ({ code: code.slice(2), name: p.name, shares: p.shares, buyDate: p.buyDate, buyTime: p.buyTime,
    buyPrice: p.buyPrice, buyFee: money(p.buyFeeCents), markPrice: p.markPrice, marketValue: money(cents(p.markPrice * p.shares)), unrealizedPnl: money(cents(p.markPrice * p.shares) - p.costCents), overdue: p.overdue }));
  if (openPositions.length) warnings.add("期末存在未平仓持仓，总收益包含浮动盈亏；胜率仅统计已平仓交易。");
  return { schemaVersion: 1, engine: `overnight-backtest/${BACKTEST_VERSION}`, generatedAt: new Date().toISOString(), source: dataset.source ?? "离线历史输入",
    startDate, endDate, actualStartDate: dates[0], actualEndDate: dates.at(-1),
    paramsSnapshot: { capital, topN, maxPositionPct: params.maxPositionPct, cashBufferPct: params.cashBufferPct, params: params.params, plan: params.plan, fees: params.fees, signalTime: signal.slice(0, 2) + ":" + signal.slice(2), slippageBps },
    summary: { initialCapital: money(initial), finalEquity: money(finalEquity), cash: money(cash), netPnl: money(finalEquity - initial), realizedPnl: money(realized), unrealizedPnl: money(finalEquity - initial - realized),
      totalReturnPct: rounded((finalEquity / initial - 1) * 100), maxDrawdownPct: rounded(maxDrawdownPct), tradingDays: dates.length, closedTrades: trades.length, openPositions: openPositions.length,
      winRatePct: trades.length ? rounded(wins.length / trades.length * 100) : null, avgTradePnl: trades.length ? rounded(money(realized) / trades.length) : null,
      avgTradeReturnPct: trades.length ? rounded(trades.reduce((sum, t) => sum + t.returnPct, 0) / trades.length) : null,
      profitLossRatio: wins.length && losses.length ? rounded((wins.reduce((sum, t) => sum + t.netPnl, 0) / wins.length) / -(losses.reduce((sum, t) => sum + t.netPnl, 0) / losses.length)) : null },
    daily, trades, positions: openPositions, warnings: [...warnings] };
}
