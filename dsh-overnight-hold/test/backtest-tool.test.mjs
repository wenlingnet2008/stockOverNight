import assert from "node:assert/strict";
import { mkdtempSync, readdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { apply } from "../index.js";
import { OvernightTradingService } from "../lib/trading-service.js";
import { backtestConfig, backtestDataset } from "./fixtures/backtest-data.mjs";
const workspace = mkdtempSync(join(tmpdir(), "backtest-tool-")), other = mkdtempSync(join(tmpdir(), "backtest-tool-other-"));
writeFileSync(join(workspace, "history.json"), JSON.stringify(backtestDataset()));
const params = { ...backtestConfig, stateDir: ".overnight-hold" }, tools = new Map(), session = { header: { cwd: workspace } };
const ctx = { tools: { register: (tool) => tools.set(tool.name, tool) }, systemPrompt: { section() {} },
  invocation: { peer: { principal: { kind: "owner" } } }, sessions: { get: (id) => id === "one" ? session : id === "two" ? { header: { cwd: other } } : undefined },
  workingDirectory: { get: (s) => s.header.cwd }, get(name) { return this[name]; } };
apply(ctx, params);
assert.equal(tools.size, 7); assert.equal(tools.get("overnight_backtest").timeoutMs, 180000);
const call = (args) => tools.get("overnight_backtest").execute(args, { agent: { session } });
const originalFetch = globalThis.fetch; globalThis.fetch = async () => { throw new Error("离线回测不应联网"); };
try {
  const saved = await call({ action: "run", inputFile: "history.json", slippageBps: 0 });
  assert.equal(saved.summary.netPnl, 1596); assert.equal((await call({ action: "list" })).records.length, 1);
  assert.equal((await call({ action: "get", runId: saved.runId, section: "trades" })).rows.length, 1);
  const service = new OvernightTradingService(ctx, () => params);
  const rpc = await service.backtestRun({ sessionId: "one", inputFile: "history.json", slippageBps: 0 });
  assert.deepEqual(rpc.summary, saved.summary);
  assert.equal((await service.backtestGet({ sessionId: "one", runId: rpc.runId })).summary.netPnl, 1596);
  assert.equal((await service.backtestList({ sessionId: "two" })).records.length, 0);
  await assert.rejects(() => service.backtestGet({ sessionId: "two", runId: rpc.runId }), /不存在/);
  await assert.rejects(() => service.backtestRun({ sessionId: "missing", inputFile: "history.json" }), /会话不存在/);
  ctx.invocation.peer.principal.kind = "guest";
  for (const method of ["backtestRun", "backtestList", "backtestGet"]) await assert.rejects(() => service[method]({ sessionId: "one", inputFile: "history.json", runId: rpc.runId }), /仅允许本机用户/);
  assert.deepEqual(readdirSync(join(workspace, ".overnight-hold")), ["backtests"]);
  await assert.rejects(() => call({ action: "bad" }), /action/);
} finally { globalThis.fetch = originalFetch; }
console.log("backtest-tool.test.mjs: 七工具、工具/RPC一致、离线执行、认证和工作区隔离通过");
