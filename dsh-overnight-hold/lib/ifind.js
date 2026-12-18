/** iFinD 股票 MCP。财报取数与工具权限验证共用限速队列。 */
import { createHash } from "node:crypto";
import { IfindSetupError, requireIfindKey } from "./ifind-setup.js";
import { setTimeout as sleep } from "node:timers/promises";
import { isoDay } from "./trading-calendar.js";
import { reportDateIssue } from "./factor-ifind.js";
import { normDate, shanghaiDate } from "./strategy.js";

const endpoint = "https://api-mcp.51ifind.com:8643/ds-mcp-servers/hexin-ifind-ds-stock-mcp";
const batchSize = 5;
const minIntervalMs = 510; // 两次间隔合计超过 1 秒，给定时器留出余量。
const maxConcurrent = 2;

export function checkIfindPreflight(p, options = {}) {
  if (!p.ifind_enabled || p.scoring_version !== "v2" || options.ifind) return;
  if (options.tradeDate && isoDay(options.tradeDate) !== shanghaiDate()) return;
  requireIfindKey();
}

// 同一宿主内所有选股批次共用。包括握手、初始化通知和重试；慢响应占用并发名额直至读完。
let queue = Promise.resolve(), nextStart = 0;
const running = new Set();
function schedule(signal, action) {
  let result;
  const started = queue.then(async () => {
    signal.throwIfAborted();
    while (running.size >= maxConcurrent) await Promise.race(running);
    while (performance.now() < nextStart) await sleep(Math.ceil(nextStart - performance.now()), undefined, {signal});
    signal.throwIfAborted();
    result = action().catch(error => {
      if (errorCode(error) === "limit") nextStart = Math.max(nextStart, performance.now() + 1500);
      throw error;
    });
    nextStart = performance.now() + minIntervalMs;
    const done = result.then(() => running.delete(done), () => running.delete(done));
    running.add(done);
  });
  queue = started.catch(() => {});
  return started.then(() => result);
}

class IfindError extends Error {}
const errorCode = e => e instanceof IfindError ? e.message :
  ["TimeoutError","AbortError"].includes(e?.name) ? "timeout" : "network";
function checkError(value) {
  const message = String(value);
  if (/429|限流|频率|额度|并发/.test(message)) throw new IfindError("limit");
  if (/401|403|权限|鉴权|密钥|授权/.test(message)) throw new IfindError("auth");
  throw new IfindError("format");
}

async function connect(token, fetcher, signal, verifyOnly = false) {
  let session, id = 0;
  async function send(method, params, retry = true) {
    const notification = method.startsWith("notifications/");
    const request = { jsonrpc: "2.0", ...(!notification && { id: ++id }), method, params };
    try {
      return await schedule(signal, async () => {
        const res = await fetcher(endpoint, {
          method: "POST", redirect: "error", signal: AbortSignal.any([signal, AbortSignal.timeout(12000)]),
          headers: { "Content-Type": "application/json", Accept: "application/json, text/event-stream",
            "User-Agent": "dsh-overnight-hold", Authorization: token, ...(session && { "Mcp-Session-Id": session }) },
          body: JSON.stringify(request),
        });
        if (!res.ok || notification) {
          await res.body?.cancel();
          if (!res.ok) checkError(res.status);
          return;
        }
        const payload = await res.json();
        if (payload?.error || payload?.result?.isError)
          checkError([payload.error?.code, payload.error?.message, payload.result?.content?.[0]?.text]);
        if (!payload?.result || payload.id !== request.id) throw new IfindError("format");
        if (method === "initialize") {
          session = res.headers.get("mcp-session-id");
          if (!session) throw new IfindError("format");
          return;
        }
        if (method === "tools/list") {
          if (!Array.isArray(payload.result.tools)) throw new IfindError("format");
          if (!payload.result.tools.some(tool => tool?.name === "get_stock_financials")) throw new IfindError("permission");
          return;
        }
        let data;
        try { data = JSON.parse(payload.result.content[0].text); }
        catch { throw new IfindError("format"); }
        if (data?.code !== 1 || !data.data?.answer) checkError([data?.code,data?.msg,data?.subMsg]);
        return data.data.answer;
      });
    } catch (e) {
      if (errorCode(e) !== "limit" || !retry) throw e;
      return send(method, params, false);
    }
  }
  await send("initialize", { protocolVersion: "2025-03-26", capabilities: {},
    clientInfo: { name: "dsh-overnight-hold", version: "1.0.0" } });
  await send("notifications/initialized");
  if (verifyOnly) return send("tools/list", {});
  return codes => {
    const symbols = codes.map(code => code.slice(2) + "." + code.slice(0,2).toUpperCase());
    const query = symbols.join("、") + " 最近一期财报的报告期、实际披露日期、营业收入同比增长率、归母净利润、归母净利润同比增长率、经营活动产生的现金流量净额";
    return send("tools/call", { name: "get_stock_financials", arguments: { query } });
  };
}

export async function verifyIfindKey(token = requireIfindKey()) {
  try {
    await connect(token,globalThis.fetch,AbortSignal.timeout(20000),true);
  } catch (error) {
    const messages = {
      auth:"iFinD 鉴权失败，请检查 API 密钥和账户权限。",
      permission:"当前 iFinD 账户未提供 A 股财报工具，请检查数据权限。",
      limit:"iFinD 请求受限，请稍后再试。",
      timeout:"iFinD 连接超时，请稍后重试。",
      format:"iFinD 未返回可核对的工具清单。",
    };
    throw new IfindSetupError(messages[errorCode(error)] ?? "无法连接 iFinD，请检查宿主网络。");
  }
}

function metric(header, raw) {
  const name = header.replace(/[（]/g, "(").replace(/[）]/g, ")").replace(/\s/g, "");
  if (/^(定期报告最新报告期|报告期|日期)$/.test(name)) return ["period", isoDay(raw)];
  if (/^(定期报告)?实际披露日期$/.test(name)) return ["disclosed", isoDay(raw)];
  const value = raw.replace(/[,，]/g,"").replace(/%$/, "");
  if (!/^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(value)) return null;
  const field = name.replace(/\(单位[:：].*\)$/, "");
  if (/^营业收入\(?同比增长率\)?$/.test(field)) return ["revenueYoY", Number(value)];
  const profit = /^(归属于母公司所有者的净利润|归属母公司股东的净利润|归母净利润)(\(?同比增长率\)?)?$/.exec(field);
  if (profit?.[2]) return ["profitYoY", Number(value)];
  const unit = name.match(/\(单位[:：](亿元|万元|元)\)$/)?.[1];
  if (!unit || raw.endsWith("%")) return null;
  const amount = Number(value) * ({元:1,万元:1e4,亿元:1e8})[unit];
  if (profit) return ["profit", amount];
  if (field === "经营活动产生的现金流量净额") return ["cashFlow", amount];
  return null;
}

// MRQ 实际披露日期与累计指标可能分表、乱序，严格按代码和交易所合并。不同报告期不可拼接。
export function parseIfindReports(answer, codes) {
  const records = new Map(codes.map(code => [code, {}]));
  let headers;
  for (const line of String(answer).split(/\r?\n/)) {
    if (!line.trim().startsWith("|")) { headers = undefined; continue; }
    const cells = line.trim().replace(/^\||\|$/g,"").split("|").map(s => s.trim());
    if (cells.includes("证券代码")) { headers = cells; continue; }
    if (headers?.length !== cells.length) continue;
    const symbol = /^(\d{6})\.(SH|SZ)$/i.exec(cells[headers.indexOf("证券代码")]);
    const report = symbol && records.get(symbol[2].toLowerCase() + symbol[1]);
    if (!report) continue;
    for (const [i, label] of headers.entries()) {
      const item = metric(label, cells[i]);
      if (!item) continue;
      const [key, value] = item;
      if (Object.hasOwn(report,key) && report[key] !== value) report.error = "format";
      report[key] = value;
    }
  }
  for (const [code, r] of records) {
    if (r.error || !r.period || !r.disclosed || ![r.profit, r.cashFlow, r.profitYoY, r.revenueYoY].every(Number.isFinite))
      records.set(code, {error:"format"});
  }
  return records;
}

let cacheDay, cacheAccount;
const cache = new Map();
export async function loadIfind(candidates, p, options = {}) {
  const result = new Map();
  if (!p.ifind_enabled || p.scoring_version !== "v2" || !candidates.length) return result;
  const today = shanghaiDate();
  const codes = [];
  for (const { full_code: code, quote_time } of candidates) {
    if ((options.tradeDate && isoDay(options.tradeDate) !== today) || isoDay(normDate(quote_time)) !== today)
      result.set(code, {error:"history"});
    else codes.push(code);
  }
  if (!codes.length) return result;
  let token;
  // 扫描开始后本机配置仍可能发生变化，按数据缺失处理，不将异常或密钥写入快照。
  try { token = options.ifind ? options.ifind.token : requireIfindKey(); } catch { token = ""; }
  if (!token) return new Map([...result, ...codes.map(code => [code,{error:"config"}])]);
  const account = createHash("sha256").update(token).digest("hex");
  if (today !== cacheDay || account !== cacheAccount) {
    cache.clear();
    cacheDay = today;
    cacheAccount = account;
  }
  const pending = codes.filter(code => {
    if (!cache.has(code)) return true;
    result.set(code, { ...cache.get(code) });
    return false;
  });
  if (!pending.length) return result;
  // 财报单独限时，行情有效期仍由原有风控校验。
  const signal = AbortSignal.timeout(25000);
  try {
    const query = await connect(token, options.ifind?.fetch ?? globalThis.fetch, signal);
    let stop;
    async function worker() {
      while (pending.length && !stop) {
        const batch = pending.splice(0, batchSize);
        try {
          const records = parseIfindReports(await query(batch), batch);
          for (const [code, report] of records) {
            result.set(code, report);
            if (!report.error && cacheDay === today && cacheAccount === account && !reportDateIssue(report, today))
              cache.set(code, { ...report });
          }
        } catch (e) {
          const error = errorCode(e);
          for (const code of batch) result.set(code,{ error });
          if (signal.aborted || error === "auth" || error === "limit") stop = error;
        }
      }
    }
    await Promise.all([worker(), worker()]);
    for (const code of pending) result.set(code,{error:stop});
  } catch (e) {
    for (const code of pending) result.set(code,{error:errorCode(e)});
  }
  return result;
}
