import { checkIfindPreflight, loadIfind } from "./ifind.js";
import {clipEvidence} from "./archive.js";
/** 行情适配层：策略只消费统一字段；一个操作始终使用一个数据源。 */
import * as tencent from "./market-tencent.js";
import * as klineapi from "./market-klineapi.js";
import { DEFAULT_PARAMS } from "./engine.js";
import { indexFor, normDate, prepareCandidates, rankedTop, screenCandidates, shanghaiDate, strategyParams } from "./strategy.js";
// 兼容既有腾讯解析工具和测试；业务取价统一调用 fetchStocks。
export { MarketDataError, mapLimit, parseQuoteText, quoteToStock, parseKline, parseMinutes, fetchQuotes, ENDPOINTS } from "./market-tencent.js";
export const MARKET_PROVIDERS = Object.freeze({ tencent: "腾讯财经", klineapi: "KLineAPI" });
export function marketOptions(config = {}) { return {
  provider: config.market?.provider ?? "tencent",
  requestIntervalMs: config.market?.requestIntervalMs ?? DEFAULT_PARAMS.market.requestIntervalMs,
}; }
function provider(options = {}) {
  const id = options.provider ?? "tencent";
  if (!Object.hasOwn(MARKET_PROVIDERS, id)) throw new Error("行情源必须是 tencent 或 klineapi");
  return { id, api: id === "klineapi" ? klineapi : tencent };
}
export async function fetchStocks(codes, options = {}) {
  const { id } = provider(options);
  if (id === "klineapi") return klineapi.fetchStocks(codes, options);
  const result = await tencent.fetchQuotes(codes, options);
  return { stocks: Object.entries(result.quotes).map(([code, fields]) => tencent.quoteToStock(code, fields)).filter(Boolean), diagnostics: result.diagnostics, source: MARKET_PROVIDERS[id] };
}
export async function fetchBoardSnapshot(board, options = {}) {
  const { id, api } = provider(options);
  return { ...await api.fetchBoardSnapshot(board, options), source: MARKET_PROVIDERS[id], marketProvider: id };
}
export async function fetchKline(code, options = {}) { return provider(options).api.fetchKline(code, options); }
export async function fetchMinutes(code, options = {}) { return provider(options).api.fetchMinutes(code, options); }
export async function fetchIndexData(options = {}) { return provider(options).api.fetchIndexData(options); }
export async function screenLive(config, options = {}) {
  const selected = { ...marketOptions(config), ...options }, { id } = provider(selected);
  // 旧源的协议、评分和失败行为全部保持不变。
  if (id === "tencent") return { ...await tencent.screenLive(config, selected), marketProvider: id };
  const p = strategyParams(config);
  checkIfindPreflight(p,options);
  const snapshot = await fetchBoardSnapshot(p.board, { ...selected, resolveDates: false }), prepared = prepareCandidates(snapshot.stocks, p);
  const needed = [...new Set(prepared.candidates.map((s) => indexFor(s.full_code)))];
  if (!needed.length && !options.codes) needed.push(p.board==="cyb"?"sz399006":p.board==="scb"?"sh000688":"sh000001");
  const { indexes, warnings } = needed.length ? await fetchIndexData({ ...selected, indexCodes: needed }) : { indexes: {}, warnings: [] };
  const deepData = {}, deepErrors = [];
  await tencent.mapLimit(prepared.candidates, options.deepWorkers ?? 3, async (s) => {
    const results = await Promise.allSettled([fetchKline(s.full_code, selected), fetchMinutes(s.full_code, selected)]);
    const bars = results[0].status === "fulfilled" ? results[0].value : [], minutes = results[1].status === "fulfilled" ? results[1].value : { date: "", points: [] };
    deepData[s.full_code] = { kline: bars, minutes };
    if (p.scoring_version === "v2" && p.toi_enabled) deepData[s.full_code].toiHistory = { error:"KLineAPI 未接入竞价历史" };
    // 日期取自该证券的数据，不以API响应时间代替行情日期。
    const raw = snapshot.stocks.find((row) => row.full_code === s.full_code);
    klineapi.resolveQuoteDate(raw, bars, minutes);
    s.quote_time = raw.quote_time;
    for (const r of results) if (r.status === "rejected") deepErrors.push(`${s.code}：${r.reason.message}`);
    if (minutes.avg_estimated) deepErrors.push(`${s.code} 分时均价由分钟成交量加权估算`);
  });
  const date = snapshot.stocks.reduce((value, s) => normDate(s.quote_time) > value ? normDate(s.quote_time) : value, "");
  if (prepared.candidates.length && !date) throw new tencent.MarketDataError("KLineAPI 未能取得候选股票的有效行情日期，请检查日K／分时接口后重试", false);
  const tradeDate = options.tradeDate ?? (date ? `${date.slice(0,4)}-${date.slice(4,6)}-${date.slice(6)}` : shanghaiDate());
  const requestedTop = options.topN ?? p.top_n;
  if (!Number.isInteger(requestedTop) || requestedTop < 1 || requestedTop > 80) throw new Error("候选数量必须是1–80的整数");
  // KLineAPI 的批量快照可能只有时分秒，等每只证券的日期得到确认后再取财报。
  const reports = await loadIfind(prepared.candidates, p, { ...options, tradeDate });
  for (const [code, report] of reports) deepData[code].ifind = report;
  const evidence=clipEvidence(snapshot.stocks,deepData,indexes,tradeDate);
  const missingDates = new Set(prepared.candidates.filter((s)=>!snapshot.stocks.find((raw)=>raw.full_code===s.full_code)?.quote_time).map((s)=>s.code));
  evidence.missingDates=[...missingDates];
  const result = screenCandidates(snapshot.stocks, config, { ...selected, evidence, topN: 80, tradeDate, indexData: indexes, deepData,loadHistory:(candidates,day)=>{
    const history=options.loadHistory?.(candidates,day);
    evidence.closes=[...(history?.closes??[])].map(([code,values])=>[code,[...values]]);
    return history;
  } });
  const kept = result.top.filter((s)=>!missingDates.has(s.code));
  for (const code of missingDates) {
    const reason = "未取得该股票的行情日期，不能用其他股票或响应日期代替";
    const rejected = result.rejected.find((s)=>s.code===code);
    if (rejected) rejected.reasons.push(reason); else result.rejected.push({code,reasons:[reason]});
    deepErrors.push(`${code}：${reason}`);
  }
  evidence.study.topN=requestedTop;
  result.top = rankedTop(kept,requestedTop);
  result.accepted = kept.length; result.stats.kept = kept.length; result.paramsSnapshot.topN = requestedTop;
  result.nextStep = result.top.length ? "用 overnight_plan 生成建仓计划" : "无标的通过筛选，当日空仓";
  if (snapshot.quote_fetch.partial) warnings.push(`行情不完整：${snapshot.quote_fetch.failed_batches}/${snapshot.quote_fetch.total_batches} 个批次失败，排名仅基于成功数据`);
  if (tradeDate !== shanghaiDate()) warnings.push(`当前行情属于 ${tradeDate}，不是今天的实时信号`);
  warnings.push("KLineAPI 日K使用接口默认复权口径；接口未声明前复权，不与腾讯前复权序列混用");
  result.warnings.push(...warnings, ...deepErrors);
  result.market.quote_fetch = snapshot.quote_fetch;
  result.market.snapshot_received_at = snapshot.receivedAt;
  result.market.indexes = Object.values(indexes).map(({ minutes: _m, ...row }) => row);
  result.market.data_warnings = [...warnings, ...deepErrors];
  return { ...result, source: MARKET_PROVIDERS[id], marketProvider: id, quoteSnapshot: snapshot.stocks, evidence };
}
