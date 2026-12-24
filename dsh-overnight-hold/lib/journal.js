/**
 * 交易日志与复盘统计：写入、读取、按先进先出配对已平仓交易。
 * 日志是 JSONL，一行一笔成交，追加写入不重排历史。
 */
import manifest from "../package.json" with {type:"json"};
import { join } from "node:path";
import { appendJsonl, ensureDir, readJsonl } from "./store.js";
import { estimateBuyFees, estimateSellFees } from "./engine.js";

const round = (value, digits = 2) => {
  if (!Number.isFinite(value)) return null;
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
};

function shanghaiDate(date = new Date()) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Shanghai" }).format(date);
}

/**
 * 校验一条成交记录。仅接受 buy / sell，价格与股数必须为正数。
 * @param {Record<string, unknown>} row 原始记录
 * @param {number} index 位置，用于报错定位
 */
export function normalizeEntry(row, index = 0) {
  if (!row || typeof row !== "object" || Array.isArray(row)) {
    throw new Error(`第 ${index + 1} 条记录不是对象`);
  }
  const action = String(row.action ?? row.side ?? "").toLowerCase();
  if (action !== "buy" && action !== "sell") {
    throw new Error(`第 ${index + 1} 条记录的 action 必须是 buy 或 sell`);
  }
  const price = Number(row.price);
  const shares = Number(row.shares ?? row.quantity ?? row.qty);
  if (!Number.isFinite(price) || price <= 0) throw new Error(`第 ${index + 1} 条记录缺少有效价格`);
  if (!Number.isFinite(shares) || shares <= 0) throw new Error(`第 ${index + 1} 条记录缺少有效股数`);
  const code = String(row.code ?? "").trim();
  if (!code) throw new Error(`第 ${index + 1} 条记录缺少证券代码`);
  return {
    tradeDate: String(row.tradeDate ?? shanghaiDate()).slice(0, 10),
    code,
    name: String(row.name ?? "").trim(),
    action,
    price,
    shares,
    score: row.score === undefined || row.score === null ? null : Number(row.score),
    note: String(row.note ?? ""),
    recordedAt: new Date().toISOString(),
  };
}

/** 追加成交记录并返回落盘路径。 */
export function recordEntries(stateDir, entries) {
  if (!Array.isArray(entries) || entries.length === 0) throw new Error("entries 必须是非空数组");
  const normalized = entries.map(normalizeEntry);
  const file = join(ensureDir(stateDir), "journal.jsonl");
  appendJsonl(file, normalized);
  return { file, recorded: normalized.length, entries: normalized };
}

/** 读取最近若干条记录（新记录在前）。 */
export function listEntries(stateDir, limit = 20) {
  const { rows, skipped } = readJsonl(join(stateDir, "journal.jsonl"));
  const sorted = rows
    .map((row, index) => ({ row, index }))
    .sort((a, b) => String(b.row.tradeDate ?? "").localeCompare(String(a.row.tradeDate ?? "")) || b.index - a.index)
    .map((item) => item.row);
  return { total: rows.length, skipped, entries: sorted.slice(0, Math.max(1, limit)) };
}

/**
 * 先进先出配对买卖，计算已平仓盈亏与汇总指标。
 * 未平仓的买入保留在 openPositions，不计入胜率。
 */
export function summarizeJournal(stateDir, params) {
  const { rows, skipped } = readJsonl(join(stateDir, "journal.jsonl"));
  const ordered = rows
    .map((row, index) => ({ row, index, entry: normalizeEntrySafe(row) }))
    .filter((item) => item.entry)
    .sort((a, b) => a.entry.tradeDate.localeCompare(b.entry.tradeDate) || a.index - b.index);

  const open = new Map();
  const trades = [];
  for (const { entry } of ordered) {
    const queue = open.get(entry.code) ?? [];
    if (entry.action === "buy") {
      queue.push({ ...entry, remaining: entry.shares });
      open.set(entry.code, queue);
      continue;
    }
    let sharesLeft = entry.shares;
    while (sharesLeft > 0 && queue.length > 0) {
      const lot = queue[0];
      const matched = Math.min(sharesLeft, lot.remaining);
      const buyCost = matched * lot.price;
      const sellAmount = matched * entry.price;
      const buyFee = estimateBuyFees(lot.price * lot.shares, params.fees) * (matched / lot.shares);
      const sellFee = estimateSellFees(entry.price * entry.shares, params.fees) * (matched / entry.shares);
      const pnl = round(sellAmount - buyCost - buyFee - sellFee, 2);
      trades.push({
        code: entry.code,
        name: entry.name || lot.name,
        entryDate: lot.tradeDate,
        exitDate: entry.tradeDate,
        buyPrice: lot.price,
        sellPrice: entry.price,
        shares: matched,
        pnl,
        returnPct: buyCost > 0 ? round((pnl / buyCost) * 100, 2) : null,
        score: lot.score,
      });
      sharesLeft -= matched;
      lot.remaining -= matched;
      if (lot.remaining <= 0) queue.shift();
    }
    if (sharesLeft > 0) {
      trades.push({
        code: entry.code,
        name: entry.name,
        entryDate: null,
        exitDate: entry.tradeDate,
        sellPrice: entry.price,
        shares: sharesLeft,
        pnl: null,
        returnPct: null,
        note: "卖出多于买入，缺少对应建仓记录",
      });
    }
    if (queue.length === 0) open.delete(entry.code);
  }

  const openPositions = [...open.entries()].flatMap(([code, queue]) =>
    queue.map((lot) => ({ code, name: lot.name, tradeDate: lot.tradeDate, price: lot.price, shares: lot.remaining })),
  );

  const closed = trades.filter((trade) => trade.pnl !== null);
  const wins = closed.filter((trade) => trade.pnl > 0);
  const losses = closed.filter((trade) => trade.pnl < 0);
  const grossProfit = round(wins.reduce((sum, trade) => sum + trade.pnl, 0), 2);
  const grossLoss = round(Math.abs(losses.reduce((sum, trade) => sum + trade.pnl, 0)), 2);
  const totalPnl = round(closed.reduce((sum, trade) => sum + trade.pnl, 0), 2);
  const avgReturnPct = closed.length > 0
    ? round(closed.reduce((sum, trade) => sum + (trade.returnPct ?? 0), 0) / closed.length, 2)
    : null;

  return {
    engine: `overnight-hold/${manifest.version}`,
    entries: rows.length,
    skippedLines: skipped,
    closedTrades: closed.length,
    openPositions,
    winRatePct: closed.length > 0 ? round((wins.length / closed.length) * 100, 1) : null,
    avgReturnPct,
    totalRealizedPnl: totalPnl,
    grossProfit,
    grossLoss,
    profitFactor: grossLoss > 0 ? round(grossProfit / grossLoss, 2) : null,
    bestTrade: closed.slice().sort((a, b) => b.pnl - a.pnl)[0] ?? null,
    worstTrade: closed.slice().sort((a, b) => a.pnl - b.pnl)[0] ?? null,
    recentTrades: closed.slice(-20).reverse(),
    note: closed.length === 0 ? "没有已平仓交易，胜率与盈亏比暂不可计算" : "按先进先出配对，费用按插件配置估算",
  };
}

function normalizeEntrySafe(row) {
  try {
    return normalizeEntry(row);
  } catch {
    return null;
  }
}
