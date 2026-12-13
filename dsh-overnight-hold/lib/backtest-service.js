/** 回测文件、导出和归档；与模拟 SQLite 账本完全独立。 */
import { createHash, randomUUID } from "node:crypto";
import { mkdirSync, readFileSync, readdirSync, realpathSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { dirname, isAbsolute, join, relative, resolve } from "node:path";
import { runBacktest } from "./backtest.js";

const MAX_FILE_BYTES = 64 * 1024 * 1024;
const inside = (root, target) => { const path = relative(root, target); return path === "" || !isAbsolute(path) && path !== ".." && !path.startsWith("../"); };
function workspaceFile(workspace, input, base = workspace) {
  if (typeof input !== "string" || !input.trim() || !input.toLowerCase().endsWith(".json")) throw new Error("inputFile 必须是工作区内的 JSON 文件路径");
  let root, file;
  try { root = realpathSync(workspace); file = realpathSync(resolve(base, input)); } catch { throw new Error(`无法读取历史文件：${input}`); }
  if (!inside(root, file)) throw new Error("历史文件不能越过工作区边界（包括符号链接）");
  const stat = statSync(file);
  if (!stat.isFile() || stat.size > MAX_FILE_BYTES) throw new Error("历史 JSON 单文件必须不超过64MiB；较大数据请使用每日文件清单");
  return file;
}
function parseFile(file) {
  let text;
  try { text = readFileSync(file, "utf8"); return { value: JSON.parse(text), text }; }
  catch { throw new Error(`历史 JSON 无法解析：${file}`); }
}
const runIdChecked = (id) => {
  if (typeof id !== "string" || !/^bt-[a-f0-9-]{36}$/.test(id)) throw new Error("无效的回测 runId");
  return id;
};
const fields = {
  trades: ["code", "name", "score", "shares", "buyDate", "buyTime", "buyPrice", "buyFee", "sellDate", "sellTime", "sellPrice", "sellFee", "exitReason", "netPnl", "returnPct", "holdingDays"],
  daily: ["tradeDate", "cash", "marketValue", "equity", "returnPct", "scanned", "accepted"],
};
const csvCell = (value) => {
  let text = value === null || value === undefined ? "" : String(value);
  // 数据来源中的股票名不能变成打开 CSV 时执行的公式。
  if (typeof value === "string" && /^[=+\-@\t\r]/.test(text)) text = "'" + text;
  return '"' + text.replace(/"/g, '""') + '"';
};
export function backtestCsv(result, section) {
  const columns = fields[section];
  if (!columns) throw new Error("CSV 仅支持 trades/daily");
  return "\uFEFF" + columns.join(",") + "\r\n" + result[section].map((row) => columns.map((key) => csvCell(row[key])).join(",")).join("\r\n") + "\r\n";
}
export function backtestBrief(result) {
  return { runId: result.runId, engine: result.engine, generatedAt: result.generatedAt, startDate: result.startDate, endDate: result.endDate,
    actualStartDate: result.actualStartDate, actualEndDate: result.actualEndDate, source: result.source, inputFile: result.inputFile, inputDigest: result.inputDigest,
    paramsSnapshot: result.paramsSnapshot, summary: result.summary, warnings: result.warnings, files: result.files ?? null };
}
export async function executeBacktest({ workspace, stateDir, params, request }) {
  if (request.persist !== undefined && typeof request.persist !== "boolean") throw new Error("persist 必须是布尔值");
  const file = workspaceFile(workspace, request.inputFile), input = parseFile(file), digest = createHash("sha256");
  digest.update(input.text);
  const result = await runBacktest(input.value, params, { ...request, loadDay: async (entry) => {
    if (entry.inputFile === undefined) return entry;
    if (Object.keys(entry).some((key) => !["tradeDate", "inputFile"].includes(key))) throw new Error("每日文件引用只能包含 tradeDate/inputFile");
    const dayFile = workspaceFile(workspace, entry.inputFile, dirname(file)), day = parseFile(dayFile);
    digest.update(entry.tradeDate).update(day.text);
    return day.value;
  } });
  result.inputFile = relative(realpathSync(workspace), file);
  result.inputDigest = digest.digest("hex");
  if (request.persist === false) return { ...result, runId: null, files: null };
  const runId = "bt-" + randomUUID(), parent = join(stateDir, "backtests"), target = join(parent, runId), temporary = join(parent, "." + runId + ".tmp");
  mkdirSync(parent, { recursive: true }); mkdirSync(temporary);
  result.runId = runId;
  result.files = { json: join(target, "result.json"), trades: join(target, "trades.csv"), daily: join(target, "daily.csv") };
  try {
    writeFileSync(join(temporary, "result.json"), JSON.stringify(result) + "\n");
    writeFileSync(join(temporary, "trades.csv"), backtestCsv(result, "trades"));
    writeFileSync(join(temporary, "daily.csv"), backtestCsv(result, "daily"));
    renameSync(temporary, target);
  } catch (error) { rmSync(temporary, { recursive: true, force: true }); throw error; }
  return backtestBrief(result);
}
function readResult(stateDir, runId) {
  const directory = join(stateDir, "backtests"), file = join(directory, runIdChecked(runId), "result.json");
  let root, real;
  try { root = realpathSync(directory); real = realpathSync(file); } catch { throw new Error("回测记录不存在"); }
  if (!inside(root, real)) throw new Error("回测记录路径越界");
  const result = parseFile(real).value;
  if (result.runId !== runId || result.schemaVersion !== 1) throw new Error("回测记录损坏或版本不支持");
  return result;
}
export function listBacktests(stateDir, limit = 20) {
  if (!Number.isInteger(limit) || limit < 1 || limit > 1000) throw new Error("limit 必须是1–1000的整数");
  let ids;
  try { ids = readdirSync(join(stateDir, "backtests")).filter((name) => /^bt-[a-f0-9-]{36}$/.test(name)); } catch { return { records: [], warnings: [] }; }
  const records = [], warnings = [];
  for (const id of ids) { try { records.push(backtestBrief(readResult(stateDir, id))); } catch { warnings.push(`${id} 回测记录无法读取`); } }
  records.sort((a, b) => b.generatedAt.localeCompare(a.generatedAt) || b.runId.localeCompare(a.runId));
  return { records: records.slice(0, limit), warnings };
}
export function getBacktest(stateDir, request) {
  const result = readResult(stateDir, request.runId), section = request.section ?? "summary";
  if (request.format === "json") return { filename: result.runId + ".json", mimeType: "application/json", text: JSON.stringify(result, null, 2) };
  if (request.format === "csv") return { filename: `${result.runId}-${section}.csv`, mimeType: "text/csv;charset=utf-8", text: backtestCsv(result, section) };
  if (request.format !== undefined) throw new Error("format 仅支持 json/csv");
  if (section === "summary") return { ...backtestBrief(result), positions: result.positions };
  if (!["daily", "trades", "positions"].includes(section)) throw new Error("section 仅支持 summary/daily/trades/positions");
  const offset = request.offset ?? 0, limit = request.limit ?? 100;
  if (!Number.isInteger(offset) || offset < 0 || !Number.isInteger(limit) || limit < 1 || limit > 1000) throw new Error("分页 offset 必须非负，limit 必须是1–1000");
  return { runId: result.runId, section, total: result[section].length, offset, limit, rows: result[section].slice(offset, offset + limit) };
}
