/** SQLite：推荐、模拟账户、订单、成交、持仓与盈亏。所有金额使用整数分。 */
import { DatabaseSync } from "node:sqlite";
import { randomUUID, randomBytes, createHash } from "node:crypto";
import { join } from "node:path";
import { mkdirSync } from "node:fs";
const cents = (value) => Math.round(Number(value) * 100);
const money = (value) => value / 100;
const hash = (value) => createHash("sha256").update(String(value)).digest("hex");
const decode = (value) => JSON.parse(value);
const timeNow = () => new Date().toISOString();
const dateNow = (now = new Date()) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Shanghai" }).format(new Date(now));
// 更新时间不属于估值内容；重复获取同一报价不能生成新的历史快照。
const valuationKey = (v) => JSON.stringify([v.equity, v.realizedPnl, v.unrealizedPnl, v.totalPnl,
  v.positions.map((p) => [p.code, p.shares, p.availableShares, p.cost, p.price, p.quoteTime, p.unrealizedPnl]).sort((a,b) => a[0].localeCompare(b[0]))]);
export class TradingDatabase {
  constructor(stateDir) {
    mkdirSync(stateDir, { recursive: true });
    this.path = join(stateDir, "overnight.sqlite");
    this.db = new DatabaseSync(this.path);
    this.db.exec(`PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000; PRAGMA journal_mode=WAL;
      CREATE TABLE IF NOT EXISTS closing_quotes(
        provider TEXT NOT NULL, code TEXT NOT NULL, trade_date TEXT NOT NULL,
        close_cents INTEGER NOT NULL, limit_cents INTEGER NOT NULL, quote_time TEXT NOT NULL, origin TEXT NOT NULL,
        PRIMARY KEY(provider,code,trade_date));
      CREATE TABLE IF NOT EXISTS trading_calendars(year TEXT PRIMARY KEY, sessions TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS recommendation_runs(id TEXT PRIMARY KEY,trade_date TEXT NOT NULL,generated_at TEXT NOT NULL,saved_at TEXT NOT NULL,payload TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS recommendation_stocks(run_id TEXT NOT NULL REFERENCES recommendation_runs(id),code TEXT NOT NULL,name TEXT NOT NULL,rank INTEGER,price_cents INTEGER,score REAL,payload TEXT NOT NULL,PRIMARY KEY(run_id,code));
      CREATE TABLE IF NOT EXISTS recommendation_plans(id INTEGER PRIMARY KEY AUTOINCREMENT,run_id TEXT NOT NULL REFERENCES recommendation_runs(id),saved_at TEXT NOT NULL,payload TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS simulation_accounts(id INTEGER PRIMARY KEY CHECK(id=1),initial_cents INTEGER NOT NULL,cash_cents INTEGER NOT NULL CHECK(cash_cents>=0),created_at TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS simulation_orders(id TEXT PRIMARY KEY,run_id TEXT REFERENCES recommendation_runs(id),code TEXT NOT NULL,name TEXT NOT NULL,side TEXT NOT NULL CHECK(side IN('buy','sell')),shares INTEGER NOT NULL CHECK(shares>0),price_cents INTEGER NOT NULL CHECK(price_cents>0),fee_cents INTEGER NOT NULL,trade_date TEXT NOT NULL,quote_time TEXT NOT NULL,status TEXT NOT NULL CHECK(status IN('pending','filled','cancelled','expired')),confirmation_hash TEXT,expires_at TEXT NOT NULL,created_at TEXT NOT NULL,confirmed_at TEXT,fees_json TEXT NOT NULL,fill_id TEXT);
      CREATE TABLE IF NOT EXISTS simulation_order_events(id INTEGER PRIMARY KEY AUTOINCREMENT,order_id TEXT NOT NULL REFERENCES simulation_orders(id),event TEXT NOT NULL,created_at TEXT NOT NULL,payload TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS simulation_fills(id TEXT PRIMARY KEY,order_id TEXT NOT NULL UNIQUE REFERENCES simulation_orders(id),code TEXT NOT NULL,name TEXT NOT NULL,side TEXT NOT NULL,shares INTEGER NOT NULL,price_cents INTEGER NOT NULL,fee_cents INTEGER NOT NULL,trade_date TEXT NOT NULL,filled_at TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS simulation_lots(id TEXT PRIMARY KEY,buy_fill_id TEXT NOT NULL REFERENCES simulation_fills(id),code TEXT NOT NULL,name TEXT NOT NULL,shares_initial INTEGER NOT NULL,shares_remaining INTEGER NOT NULL CHECK(shares_remaining>=0),price_cents INTEGER NOT NULL,cost_remaining_cents INTEGER NOT NULL,trade_date TEXT NOT NULL,created_at TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS simulation_realized_pnl(id INTEGER PRIMARY KEY AUTOINCREMENT,sell_fill_id TEXT NOT NULL REFERENCES simulation_fills(id),lot_id TEXT NOT NULL REFERENCES simulation_lots(id),code TEXT NOT NULL,shares INTEGER NOT NULL,proceeds_cents INTEGER NOT NULL,cost_cents INTEGER NOT NULL,sell_fee_cents INTEGER NOT NULL,pnl_cents INTEGER NOT NULL,created_at TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS simulation_marks(code TEXT PRIMARY KEY,price_cents INTEGER NOT NULL,quote_time TEXT NOT NULL,marked_at TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS simulation_valuations(id INTEGER PRIMARY KEY AUTOINCREMENT,valued_at TEXT NOT NULL,payload TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS recommendation_outcomes(run_id TEXT NOT NULL REFERENCES recommendation_runs(id),code TEXT NOT NULL,trade_date TEXT NOT NULL,next_trade_date TEXT NOT NULL,entry_price_cents INTEGER NOT NULL,open_cents INTEGER,high_cents INTEGER,low_cents INTEGER,close_cents INTEGER,open_pct REAL,high_pct REAL,low_pct REAL,close_pct REAL,source TEXT NOT NULL,evaluated_at TEXT NOT NULL,PRIMARY KEY(run_id,code));
      CREATE INDEX IF NOT EXISTS recommendation_time ON recommendation_runs(trade_date DESC,generated_at DESC);
      CREATE INDEX IF NOT EXISTS lots_open ON simulation_lots(code,shares_remaining);
      CREATE INDEX IF NOT EXISTS outcomes_date ON recommendation_outcomes(trade_date DESC,next_trade_date DESC);
      PRAGMA user_version=1;`);
  }
  close() { this.db.close(); }
  expireOrders(now = timeNow()) {
    this.db.prepare("UPDATE simulation_orders SET status='expired',confirmation_hash=NULL WHERE status='pending' AND expires_at<?").run(now);
  }
  transaction(fn) { this.db.exec("BEGIN IMMEDIATE"); try { const value = fn(); this.db.exec("COMMIT"); return value; } catch (error) { this.db.exec("ROLLBACK"); throw error; } }
  hasRecommendation(id) { return Boolean(this.db.prepare("SELECT id FROM recommendation_runs WHERE id=?").get(id)); }
  saveRecommendation(screen) {
    if (!screen || !/^\d{4}-\d{2}-\d{2}$/.test(screen.tradeDate) || !Array.isArray(screen.top)) throw new Error("推荐快照格式无效");
    const run = { ...screen, recommendationId: screen.recommendationId ?? randomUUID() };
    this.transaction(() => {
      const result = this.db.prepare("INSERT OR IGNORE INTO recommendation_runs VALUES(?,?,?,?,?)").run(run.recommendationId, run.tradeDate, run.generatedAt ?? "", timeNow(), JSON.stringify(run));
      if (!result.changes) return;
      const add = this.db.prepare("INSERT INTO recommendation_stocks VALUES(?,?,?,?,?,?,?)");
      for (const pick of run.top) add.run(run.recommendationId, String(pick.code), String(pick.name ?? ""), pick.rank ?? null, Number.isFinite(pick.price) ? cents(pick.price) : null, pick.score ?? pick.quant_score ?? null, JSON.stringify(pick));
    });
    return this.getRecommendation(run.recommendationId);
  }
  getRecommendation(id) { const row = this.db.prepare("SELECT payload FROM recommendation_runs WHERE id=?").get(id); return row ? decode(row.payload) : null; }
  listRecommendations(limit = 100) {
    return this.db.prepare("SELECT rowid,payload FROM recommendation_runs ORDER BY trade_date DESC,generated_at DESC,rowid DESC LIMIT ?").all(limit).map((r) => ({ ...decode(r.payload), sequence: r.rowid }));
  }
  savePlan(plan, runId) { if (!runId || !this.hasRecommendation(runId)) return false; this.db.prepare("INSERT INTO recommendation_plans(run_id,saved_at,payload) VALUES(?,?,?)").run(runId, timeNow(), JSON.stringify({ ...plan, recommendationId: runId })); return true; }
  getPlan(runId) { const row = this.db.prepare("SELECT payload FROM recommendation_plans WHERE run_id=? ORDER BY id DESC LIMIT 1").get(runId); return row ? decode(row.payload) : null; }
  account(capital) {
    const initial = cents(capital);
    if (!Number.isSafeInteger(initial) || initial <= 0) throw new Error("模拟初始资金必须是正数");
    this.db.prepare("INSERT OR IGNORE INTO simulation_accounts VALUES(1,?,?,?)").run(initial, initial, timeNow());
    return this.db.prepare("SELECT * FROM simulation_accounts WHERE id=1").get();
  }
  fee(side, gross, fees) {
    const commission = Math.max(Math.round(gross * fees.commissionRate), cents(fees.minCommission));
    const transfer = Math.round(gross * fees.transferFeeRate), stamp = side === "sell" ? Math.round(gross * fees.stampDutyRate) : 0;
    return commission + transfer + stamp;
  }
  orderView(row) {
    if (!row) return null;
    return { id: row.id, recommendationId: row.run_id, code: row.code, name: row.name, side: row.side, shares: row.shares, price: money(row.price_cents),
      amount: money(row.price_cents * row.shares), fee: money(row.fee_cents), cashChange: money((row.side === "buy" ? -1 : 1) * row.price_cents * row.shares - row.fee_cents),
      tradeDate: row.trade_date, quoteTime: row.quote_time, status: row.status, createdAt: row.created_at, expiresAt: row.expires_at, confirmedAt: row.confirmed_at, fillId: row.fill_id, simulation: true };
  }
  getOrder(id) { return this.orderView(this.db.prepare("SELECT * FROM simulation_orders WHERE id=?").get(id)); }
  listOrders(limit = 100) { return this.db.prepare("SELECT * FROM simulation_orders ORDER BY created_at DESC,rowid DESC LIMIT ?").all(limit).map((r) => this.orderView(r)); }
  ordersForRecommendation(runId) {
    return this.db.prepare("SELECT * FROM simulation_orders WHERE run_id=? ORDER BY created_at DESC,rowid DESC").all(runId).map((r)=>this.orderView(r));
  }
  orderDetails(id) {
    const order=this.getOrder(id);
    if(!order)throw new Error("模拟订单不存在");
    const events=this.db.prepare("SELECT event,created_at,payload FROM simulation_order_events WHERE order_id=? ORDER BY id").all(id)
      .map((r)=>({event:r.event,createdAt:r.created_at,payload:decode(r.payload)}));
    const fill=order.fillId?this.db.prepare("SELECT * FROM simulation_fills WHERE id=?").get(order.fillId):null;
    return {order,events,fill:fill?{id:fill.id,code:fill.code,name:fill.name,side:fill.side,shares:fill.shares,price:money(fill.price_cents),fee:money(fill.fee_cents),filledAt:fill.filled_at}:null};
  }
  positions(tradeDate = dateNow()) {
    const lots = this.db.prepare("SELECT * FROM simulation_lots WHERE shares_remaining>0 ORDER BY created_at,id").all();
    const grouped = new Map();
    for (const lot of lots) {
      const mark = this.db.prepare("SELECT * FROM simulation_marks WHERE code=?").get(lot.code);
      const p = grouped.get(lot.code) ?? { code: lot.code, name: lot.name, shares: 0, availableShares: 0, costCents: 0, priceCents: mark?.price_cents ?? lot.price_cents, quoteTime: mark?.quote_time ?? "", valuedAt: mark?.marked_at ?? "", priceSource: mark ? "market" : "fill" };
      p.shares += lot.shares_remaining; p.costCents += lot.cost_remaining_cents;
      if (lot.trade_date < tradeDate) p.availableShares += lot.shares_remaining;
      grouped.set(lot.code, p);
    }
    return [...grouped.values()].map((p) => ({ code: p.code, name: p.name, shares: p.shares, availableShares: p.availableShares, averageCost: money(p.costCents) / p.shares,
      price: money(p.priceCents), marketValue: money(p.priceCents * p.shares), cost: money(p.costCents), unrealizedPnl: money(p.priceCents * p.shares - p.costCents),
      quoteTime: p.quoteTime, valuedAt: p.valuedAt, priceSource: p.priceSource }));
  }
  summary(capital, tradeDate = dateNow()) {
    const a = this.account(capital), positions = this.positions(tradeDate);
    const realizedCents = this.db.prepare("SELECT COALESCE(SUM(pnl_cents),0) AS pnl FROM simulation_realized_pnl").get().pnl;
    const marketCents = positions.reduce((sum, p) => sum + cents(p.marketValue), 0);
    const unrealizedCents = positions.reduce((sum, p) => sum + cents(p.unrealizedPnl), 0);
    return { simulation: true, initialCapital: money(a.initial_cents), cash: money(a.cash_cents), marketValue: money(marketCents), equity: money(a.cash_cents + marketCents),
      realizedPnl: money(realizedCents), unrealizedPnl: money(unrealizedCents), totalPnl: money(a.cash_cents + marketCents - a.initial_cents),
      returnPct: (a.cash_cents + marketCents - a.initial_cents) / a.initial_cents * 100, positions, orders: this.listOrders(),
      pnlRecords: this.db.prepare("SELECT p.*,f.name,f.trade_date FROM simulation_realized_pnl p JOIN simulation_fills f ON f.id=p.sell_fill_id ORDER BY p.id DESC LIMIT 100").all().map((r) => ({ id: r.id, orderFillId: r.sell_fill_id, code: r.code, name: r.name, shares: r.shares, tradeDate: r.trade_date, pnl: money(r.pnl_cents), cost: money(r.cost_cents), proceeds: money(r.proceeds_cents), sellFee: money(r.sell_fee_cents), createdAt: r.created_at })),
      valuations: this.valuationHistory() };
  }
  valuationHistory(limit = 30) {
    const seen = new Set(), values = [];
    for (const row of this.db.prepare("SELECT payload FROM simulation_valuations ORDER BY id DESC").iterate()) {
      const value = decode(row.payload), key = valuationKey(value);
      if (seen.has(key)) continue;
      seen.add(key); values.push(value);
      if (values.length >= limit) break;
    }
    return values;
  }
  validateRisk(row, config) {
    const a = this.account(config.capital), positions = this.positions(row.trade_date), gross = row.price_cents * row.shares;
    if (!Number.isSafeInteger(gross) || gross <= 0) throw new Error("模拟订单金额无效");
    if (row.side === "buy") {
      if (positions.some((p) => p.code === row.code)) throw new Error("隔夜策略不补仓：当前已经持有该股票");
      if (positions.length >= config.topN) throw new Error("已达到模拟持股数量上限");
      const equity = a.cash_cents + positions.reduce((sum, p) => sum + cents(p.marketValue), 0);
      if (gross > Math.floor(equity * config.maxPositionPct / 100)) throw new Error("超过单票仓位上限");
      if (a.cash_cents - gross - row.fee_cents < Math.ceil(equity * config.cashBufferPct / 100)) throw new Error("模拟现金不足或会突破现金缓冲");
    } else {
      const p = positions.find((p) => p.code === row.code);
      if (!p || p.availableShares < row.shares) throw new Error("可卖股数不足，模拟账户执行 A 股 T+1 规则");
    }
  }
  prepareOrder(input, config, quote, now = timeNow()) {
    if (!/^(buy|sell)$/.test(input.side) || !Number.isSafeInteger(input.shares) || input.shares <= 0 || input.shares % 100 !== 0) throw new Error("模拟订单须为买入/卖出及100股整手");
    if (!/^\d{6}$/.test(input.code) || !(quote.price > 0)) throw new Error("模拟订单股票或价格无效");
    if (input.side === "buy") {
      const run = this.getRecommendation(input.recommendationId);
      if (!run?.top.some((p) => p.code === input.code)) throw new Error("买入股票不在所选推荐记录中");
      if (run.tradeDate !== quote.tradeDate) throw new Error("不能根据历史推荐准备今天的模拟买单，请重新筛选");
    }
    const tradeDate = quote.tradeDate ?? dateNow(), price = cents(quote.price), gross = price * input.shares;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(tradeDate) || !Number.isSafeInteger(price) || price <= 0) throw new Error("模拟报价无效");
    const row = { id: randomUUID(), run_id: input.recommendationId ?? null, code: input.code, name: String(quote.name ?? input.name ?? ""), side: input.side,
      shares: input.shares, price_cents: price, fee_cents: this.fee(input.side, gross, config.fees), trade_date: tradeDate, quote_time: String(quote.quoteTime ?? ""),
      status: "pending", created_at: now, expires_at: new Date(Date.parse(now) + 120000).toISOString(), fees_json: JSON.stringify(config.fees) };
    this.validateRisk(row, config);
    const token = randomBytes(24).toString("hex");
    this.transaction(() => {
      this.db.prepare(`INSERT INTO simulation_orders(id,run_id,code,name,side,shares,price_cents,fee_cents,trade_date,quote_time,status,confirmation_hash,expires_at,created_at,fees_json) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(row.id,row.run_id,row.code,row.name,row.side,row.shares,row.price_cents,row.fee_cents,row.trade_date,row.quote_time,row.status,hash(token),row.expires_at,row.created_at,row.fees_json);
      this.event(row.id, "prepared", this.orderView(row));
    });
    return { order: this.getOrder(row.id), confirmationToken: token };
  }
  event(id, type, payload) { this.db.prepare("INSERT INTO simulation_order_events(order_id,event,created_at,payload) VALUES(?,?,?,?)").run(id,type,timeNow(),JSON.stringify(payload)); }
  reviewOrder(id, config, quote, now = timeNow()) {
    return this.transaction(() => {
    const row = this.db.prepare("SELECT * FROM simulation_orders WHERE id=?").get(id);
    if (!row || !["pending", "expired"].includes(row.status)) throw new Error("订单不是待确认或已过期状态");
    const token = randomBytes(24).toString("hex"), price = cents(quote.price), fees = this.fee(row.side, price * row.shares, config.fees);
    if (row.side === "buy") {
      const run = this.getRecommendation(row.run_id);
      if (run?.tradeDate !== quote.tradeDate) throw new Error("原推荐已过期，请重新筛选后创建订单");
    }
    if (!(quote.price > 0) || !Number.isSafeInteger(price) || !/^\d{4}-\d{2}-\d{2}$/.test(quote.tradeDate)) throw new Error("模拟报价无效");
    const next = { ...row, price_cents: price, fee_cents: fees, trade_date: quote.tradeDate, quote_time: quote.quoteTime, expires_at: new Date(Date.parse(now) + 120000).toISOString() };
    this.validateRisk(next, config);
    this.db.prepare("UPDATE simulation_orders SET price_cents=?,fee_cents=?,trade_date=?,quote_time=?,confirmation_hash=?,expires_at=?,fees_json=?,status='pending' WHERE id=? AND status IN('pending','expired')").run(price,fees,quote.tradeDate,quote.quoteTime,hash(token),next.expires_at,JSON.stringify(config.fees),id);
    this.event(id,"reviewed",this.getOrder(id)); return { order: this.getOrder(id), confirmationToken: token };
    });
  }
  cancelOrder(id) {
    return this.transaction(() => {
    const order = this.getOrder(id); if (!order) throw new Error("订单不存在");
    if (order.status === "filled") throw new Error("模拟成交已完成，不能撤销成交");
    if (["pending", "expired"].includes(order.status)) { this.db.prepare("UPDATE simulation_orders SET status='cancelled',confirmation_hash=NULL WHERE id=?").run(id); this.event(id,"cancelled",{}); }
    return this.getOrder(id);
    });
  }
  confirmOrder(id, token, config, now = timeNow(), confirmation = { channel: "workbench" }) {
    return this.transaction(() => {
      const row = this.db.prepare("SELECT * FROM simulation_orders WHERE id=?").get(id);
      if (!row || row.confirmation_hash !== hash(token)) throw new Error("确认凭证无效，请重新查看订单");
      if (row.status === "filled") return { order: this.orderView(row), duplicate: true };
      if (row.status !== "pending") throw new Error("订单已取消或过期");
      if (Date.parse(now) > Date.parse(row.expires_at)) throw new Error("确认报价已过期，请重新查看订单");
      if (row.trade_date !== dateNow(now)) throw new Error("模拟报价已跨交易日，请重新查看订单");
      this.validateRisk(row, config);
      const fillId = randomUUID(), gross = row.price_cents * row.shares;
      this.db.prepare("INSERT INTO simulation_fills VALUES(?,?,?,?,?,?,?,?,?,?)").run(fillId,row.id,row.code,row.name,row.side,row.shares,row.price_cents,row.fee_cents,row.trade_date,now);
      if (row.side === "buy") {
        this.db.prepare("UPDATE simulation_accounts SET cash_cents=cash_cents-? WHERE id=1").run(gross + row.fee_cents);
        this.db.prepare("INSERT INTO simulation_lots VALUES(?,?,?,?,?,?,?,?,?,?)").run(randomUUID(),fillId,row.code,row.name,row.shares,row.shares,row.price_cents,gross+row.fee_cents,row.trade_date,now);
      } else {
        this.db.prepare("UPDATE simulation_accounts SET cash_cents=cash_cents+? WHERE id=1").run(gross-row.fee_cents);
        const lots = this.db.prepare("SELECT * FROM simulation_lots WHERE code=? AND shares_remaining>0 AND trade_date<? ORDER BY created_at,id").all(row.code,row.trade_date);
        let remaining = row.shares, feeRemaining = row.fee_cents;
        for (const lot of lots) {
          if (!remaining) break;
          const matched = Math.min(lot.shares_remaining,remaining);
          const cost = matched === lot.shares_remaining ? lot.cost_remaining_cents : Math.round(lot.cost_remaining_cents * matched / lot.shares_remaining);
          const sellFee = matched === remaining ? feeRemaining : Math.round(row.fee_cents * matched / row.shares);
          const proceeds = matched * row.price_cents;
          this.db.prepare("UPDATE simulation_lots SET shares_remaining=shares_remaining-?,cost_remaining_cents=cost_remaining_cents-? WHERE id=?").run(matched,cost,lot.id);
          this.db.prepare("INSERT INTO simulation_realized_pnl(sell_fill_id,lot_id,code,shares,proceeds_cents,cost_cents,sell_fee_cents,pnl_cents,created_at) VALUES(?,?,?,?,?,?,?,?,?)").run(fillId,lot.id,row.code,matched,proceeds,cost,sellFee,proceeds-cost-sellFee,now);
          remaining -= matched; feeRemaining -= sellFee;
        }
        if (remaining) throw new Error("可卖持仓在确认时发生变化");
      }
      this.db.prepare("UPDATE simulation_orders SET status='filled',confirmed_at=?,fill_id=? WHERE id=?").run(now,fillId,id);
      this.db.prepare("INSERT INTO simulation_marks VALUES(?,?,?,?) ON CONFLICT(code) DO UPDATE SET price_cents=excluded.price_cents,quote_time=excluded.quote_time,marked_at=excluded.marked_at").run(row.code,row.price_cents,row.quote_time,now);
      this.event(id,"user_confirmed",{ fillId, simulated: true, ...confirmation });
      return { order: this.getOrder(id), duplicate: false };
    });
  }
  saveOutcome(row) {
    this.db.prepare(`INSERT OR REPLACE INTO recommendation_outcomes
      (run_id,code,trade_date,next_trade_date,entry_price_cents,open_cents,high_cents,low_cents,close_cents,open_pct,high_pct,low_pct,close_pct,source,evaluated_at)
      VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(
      row.runId, String(row.code), row.tradeDate, row.nextTradeDate, cents(row.entryPrice),
      row.open == null ? null : cents(row.open), row.high == null ? null : cents(row.high),
      row.low == null ? null : cents(row.low), row.close == null ? null : cents(row.close),
      row.openPct ?? null, row.highPct ?? null, row.lowPct ?? null, row.closePct ?? null,
      String(row.source ?? ""), row.evaluatedAt ?? timeNow(),
    );
  }
  pendingOutcomeTargets(today = dateNow(), limit = 80) {
    return this.db.prepare(`SELECT s.run_id,s.code,s.name,r.trade_date,s.price_cents
      FROM recommendation_stocks s
      JOIN recommendation_runs r ON r.id=s.run_id
      LEFT JOIN recommendation_outcomes o ON o.run_id=s.run_id AND o.code=s.code
      WHERE o.run_id IS NULL AND r.trade_date<? AND s.price_cents>0
      ORDER BY r.trade_date DESC,s.rank ASC LIMIT ?`).all(today, limit)
      .map((r) => ({ runId: r.run_id, code: r.code, name: r.name, tradeDate: r.trade_date, entryPrice: money(r.price_cents) }));
  }
  listOutcomes(limit = 500) {
    return this.db.prepare(`SELECT o.*,s.name,s.rank,s.score,s.payload AS stock_payload,r.payload AS run_payload
      FROM recommendation_outcomes o
      LEFT JOIN recommendation_stocks s ON s.run_id=o.run_id AND s.code=o.code
      LEFT JOIN recommendation_runs r ON r.id=o.run_id
      ORDER BY o.trade_date DESC,o.next_trade_date DESC,s.rank ASC LIMIT ?`).all(limit)
      .map((row) => {
        const stock = row.stock_payload ? decode(row.stock_payload) : {};
        const run = row.run_payload ? decode(row.run_payload) : {};
        return {
          runId: row.run_id, code: row.code, name: row.name ?? stock.name ?? row.code,
          rank: row.rank ?? stock.rank ?? null, score: row.score ?? stock.score ?? null,
          tradeDate: row.trade_date, nextTradeDate: row.next_trade_date,
          entryPrice: money(row.entry_price_cents),
          open: row.open_cents == null ? null : money(row.open_cents),
          high: row.high_cents == null ? null : money(row.high_cents),
          low: row.low_cents == null ? null : money(row.low_cents),
          close: row.close_cents == null ? null : money(row.close_cents),
          openPct: row.open_pct, highPct: row.high_pct, lowPct: row.low_pct, closePct: row.close_pct,
          source: row.source, evaluatedAt: row.evaluated_at,
          steps: stock.steps ?? {}, factors: stock.factors ?? {}, regimeLevel: run.market?.regime?.level ?? "unknown",
        };
      });
  }
  markToMarket(quotes, capital, tradeDate = dateNow()) {
    return this.transaction(() => {
      const put = this.db.prepare("INSERT INTO simulation_marks VALUES(?,?,?,?) ON CONFLICT(code) DO UPDATE SET price_cents=excluded.price_cents,quote_time=excluded.quote_time,marked_at=excluded.marked_at");
      for (const quote of quotes) if (quote.price > 0) put.run(quote.code,cents(quote.price),quote.quoteTime ?? "",timeNow());
    const summary = this.summary(capital,tradeDate), valuation = { valuedAt: timeNow(), equity: summary.equity, realizedPnl: summary.realizedPnl, unrealizedPnl: summary.unrealizedPnl, totalPnl: summary.totalPnl, positions: summary.positions };
    const previous = this.db.prepare("SELECT payload FROM simulation_valuations ORDER BY id DESC LIMIT 1").get();
    if (valuation.positions.length && (!previous || valuationKey(decode(previous.payload)) !== valuationKey(valuation))) {
      this.db.prepare("INSERT INTO simulation_valuations(valued_at,payload) VALUES(?,?)").run(valuation.valuedAt,JSON.stringify(valuation));
    }
    return this.summary(capital,tradeDate);
    });
  }
}
export function withDatabase(stateDir, action) { const db = new TradingDatabase(stateDir); try { return action(db); } finally { db.close(); } }
