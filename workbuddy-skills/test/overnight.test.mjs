import assert from "node:assert/strict";
import { test, after } from "node:test";
import { mkdtempSync, writeFileSync, readFileSync, existsSync, rmSync, symlinkSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { runCommand, parseArgs, checkedDate } from "../overnight-hold/scripts/overnight.mjs";
import { createConfirmationServer } from "../overnight-hold/scripts/confirm-server.mjs";
import { effectiveConfig } from "../overnight-hold/scripts/config.mjs";
import { withDatabase } from "../overnight-hold/scripts/database.js";
import { shanghaiDate } from "../overnight-hold/scripts/strategy.js";
import { screenCandidates as originalScreen } from "../../dsh-overnight-hold/lib/engine.js";
import { candidates, indexes, stock, tradeDate, quoteRecord } from "../../dsh-overnight-hold/test/fixtures/strategy-data.mjs";

const dirs = [], handles = [];
function workspace() { const dir = mkdtempSync(join(tmpdir(), "workbuddy-overnight-test-")); dirs.push(dir); return dir; }
function input(dir, name, value) { const file = join(dir, name); writeFileSync(file, JSON.stringify(value)); return file; }
after(() => { for (const handle of handles) handle.close(); for (const dir of dirs) rmSync(dir, { recursive: true, force: true }); });

test("通过符号链接目录运行CLI仍输出JSON", () => {
  const dir = workspace(), linked = join(dir, "linked-skill");
  symlinkSync(fileURLToPath(new URL("../overnight-hold/", import.meta.url)), linked, process.platform === "win32" ? "junction" : "dir");
  const result = spawnSync(process.execPath, [join(linked, "scripts/overnight.mjs"), "help"], { encoding: "utf8" });
  assert.equal(result.status, 0); assert.equal(JSON.parse(result.stdout).skill, "overnight-hold");
});

test("参数及配置校验拒绝未知字段和错误日期", async () => {
  assert.deepEqual(parseArgs(["screen", "--top", "5", "--no-persist"]), { command: "screen", opts: { top: "5", "no-persist": true } });
  assert.throws(() => parseArgs(["simulation", "--yes"]), /未知/);
  assert.throws(() => parseArgs(["screen", "--top", "2", "--top", "3"]), /重复/);
  assert.throws(() => checkedDate("2026-02-30"), /日期/);
  const dir = workspace();
  const bad = input(dir, "config.json", { capital: 100000, apiKey: "must-not-accept" });
  await assert.rejects(runCommand("strategy", { workspace: dir, config: bad }), /不支持字段 apiKey/);
  const good = input(dir, "valid.json", { market: { provider: "tencent" }, params: { board: "scb", top_n: 5 }, topN: 2 });
  const strategy = await runCommand("strategy", { workspace: dir, config: good });
  assert.equal(strategy.config.params.top_n, 5); assert.equal(strategy.config.topN, 2); assert.equal(strategy.config.params.board, "scb");
});

test("离线评分与项目原实现一致；不归档模式不创建状态目录", async () => {
  const dir = workspace(), config = effectiveConfig();
  const file = input(dir, "market.json", { tradeDate, candidates, indexData: indexes });
  const result = await runCommand("screen", { workspace: dir, input: file, "no-persist": true });
  const expected = originalScreen(candidates, config, { tradeDate, indexData: indexes });
  assert.deepEqual(result.top, expected.top); assert.deepEqual(result.rejected, expected.rejected);
  assert.equal(result.top[0].score, 100); assert.equal(result.source, "离线输入"); assert.equal(result.snapshot, null);
  assert.equal(existsSync(join(dir, ".overnight-hold")), false);
  await assert.rejects(runCommand("screen", { workspace: dir, input: file, "trade-date": "2026-12-11" }), /不一致/);
});

test("同日推荐留档、计划整手含费用、历史日期显式指定、空榜空仓", async () => {
  const dir = workspace(), file = input(dir, "market.json", { tradeDate, candidates, indexData: indexes });
  const first = await runCommand("screen", { workspace: dir, input: file, top: "2" });
  const second = await runCommand("screen", { workspace: dir, input: file });
  assert.notEqual(first.recommendationId, second.recommendationId);
  const history = await runCommand("history", { workspace: dir });
  assert.equal(history.records.length, 2);
  const plan = await runCommand("plan", { workspace: dir, "trade-date": tradeDate, "recommendation-id": first.recommendationId, holdings: "1" });
  assert.equal(plan.allocation.length, 1); assert.equal(plan.allocation[0].shares % 100, 0);
  assert.ok(plan.deployed + plan.deployedFees <= plan.budget); assert.ok(plan.cashLeft >= plan.capital * 0.2);
  const detail = await runCommand("history", { workspace: dir, "recommendation-id": first.recommendationId });
  assert.equal(detail.plan.recommendationId, first.recommendationId);
  await assert.rejects(runCommand("plan", { workspace: dir, "trade-date": "2026-12-09", "recommendation-id": first.recommendationId }), /交易日不匹配/);
  const empty = input(dir, "empty.json", { tradeDate, candidates: [] });
  await runCommand("screen", { workspace: dir, input: empty });
  const emptyPlan = await runCommand("plan", { workspace: dir, "trade-date": tradeDate });
  assert.equal(emptyPlan.allocation.length, 0); assert.equal(emptyPlan.cashLeft, emptyPlan.capital);
});

test("真实成交日志FIFO费用及模拟账户相互独立", async () => {
  const dir = workspace(), entries = input(dir, "fills.json", [
    { tradeDate, code: "300001", action: "buy", price: 20, shares: 100 },
    { tradeDate: "2026-12-11", code: "300001", action: "sell", price: 22, shares: 100 },
  ]);
  await runCommand("journal", { workspace: dir, action: "record", input: entries });
  const stats = await runCommand("journal", { workspace: dir, action: "stats" });
  assert.equal(stats.closedTrades, 1); assert.equal(stats.totalRealizedPnl, 188.86); assert.equal(stats.winRatePct, 100);
  const account = await runCommand("simulation", { workspace: dir, action: "account" });
  assert.equal(account.cash, 100000); assert.equal(account.positions.length, 0); assert.equal(account.orders.length, 0);
});

function setupOrder() {
  const dir = workspace(), stateDir = join(dir, ".overnight-hold"), config = effectiveConfig({ market: { provider: "tencent" } });
  const today = shanghaiDate(), quoteTime = today.replaceAll("-", "") + "143300";
  const quote = { code: "300001", name: '样例<&"', price: 20, quoteTime, tradeDate: today };
  const prepared = withDatabase(stateDir, (db) => {
    const run = db.saveRecommendation({ tradeDate: today, generatedAt: new Date().toISOString(), top: [{ ...stock, name: quote.name }] });
    return db.prepareOrder({ recommendationId: run.recommendationId, code: quote.code, side: "buy", shares: 100 }, config, quote);
  });
  return { dir, stateDir, config, quote, ...prepared };
}
async function post(url, decision, origin = new URL(url).origin) {
  return fetch(url + "/decision", { method: "POST", headers: { Origin: origin, "Content-Type": "application/x-www-form-urlencoded" }, body: `decision=${decision}` });
}

test("用户确认页保护来源、转义名称，单笔成交幂等并执行T+1", async () => {
  const prepared = setupOrder(), handle = await createConfirmationServer(prepared); handles.push(handle);
  assert.equal("confirmationToken" in handle.result, false);
  const page = await (await fetch(handle.result.confirmationUrl)).text();
  assert.ok(page.includes("样例&lt;&amp;&quot;"));
  assert.equal((await post(handle.result.confirmationUrl, "confirm", "https://invalid.example")).status, 403);
  assert.equal(withDatabase(prepared.stateDir, (db) => db.summary(100000)).positions.length, 0);
  assert.equal((await post(handle.result.confirmationUrl, "confirm")).status, 200);
  const account = withDatabase(prepared.stateDir, (db) => db.summary(100000));
  assert.equal(account.positions[0].shares, 100); assert.equal(account.positions[0].availableShares, 0); assert.equal(account.cash, 97994.98);
  assert.equal((await post(handle.result.confirmationUrl, "confirm")).status, 200);
  assert.equal(withDatabase(prepared.stateDir, (db) => db.summary(100000)).cash, account.cash);
  const receipt = JSON.parse(readFileSync(handle.result.receipt)); assert.equal(receipt.order.status, "filled");
  assert.equal("confirmationToken" in receipt, false);
  assert.throws(() => withDatabase(prepared.stateDir, (db) => db.prepareOrder({ code: "300001", side: "sell", shares: 100 }, prepared.config, prepared.quote)), /T\+1/);
  handle.close();
});

test("取消确认页不扣款；旧报价凭证失效时不成交", async () => {
  const cancelled = setupOrder(), page = await createConfirmationServer(cancelled); handles.push(page);
  assert.equal((await post(page.result.confirmationUrl, "cancel")).status, 200);
  assert.equal(withDatabase(cancelled.stateDir, (db) => db.getOrder(cancelled.order.id)).status, "cancelled");
  assert.equal(withDatabase(cancelled.stateDir, (db) => db.summary(100000)).cash, 100000); page.close();
  const stale = setupOrder(), handle = await createConfirmationServer(stale); handles.push(handle);
  withDatabase(stale.stateDir, (db) => db.reviewOrder(stale.order.id, stale.config, { ...stale.quote, price: 21 }));
  assert.equal((await post(handle.result.confirmationUrl, "confirm")).status, 409);
  assert.equal(withDatabase(stale.stateDir, (db) => db.summary(100000)).cash, 100000); handle.close();
});

test("WorkBuddy命令prepare/review不泄露凭证；confirm返回独立进程链接", async () => {
  const setup = setupOrder(), originalFetch = globalThis.fetch;
  // 只模拟腾讯单票报价，绝不访问外部行情或用户真实账户。
  globalThis.fetch = async (url, opts) => {
    if (String(url).startsWith("http://127.0.0.1:")) return originalFetch(url, opts);
    const body = quoteRecord("sz300001", { 30: setup.quote.quoteTime });
    return { ok: true, arrayBuffer: async () => new TextEncoder().encode(body).buffer };
  };
  try {
    const config = input(setup.dir, "config.json", { market: { provider: "tencent" } });
    const prepared = await runCommand("simulation", { workspace: setup.dir, config, action: "prepare", code: "300001", side: "buy", shares: "100", "recommendation-id": setup.order.recommendationId });
    assert.equal("confirmationToken" in prepared, false); assert.equal(prepared.order.status, "pending");
    assert.equal(withDatabase(setup.stateDir, (db) => db.summary(100000)).cash, 100000);
    const review = await runCommand("simulation", { workspace: setup.dir, config, action: "review", "order-id": setup.order.id });
    assert.equal("confirmationToken" in review, false); assert.equal(review.order.status, "pending");
    const confirmed = await runCommand("simulation", { workspace: setup.dir, config, action: "confirm", "order-id": setup.order.id });
    assert.match(confirmed.confirmationUrl, /^http:\/\/127\.0\.0\.1:\d+\/[a-f0-9]+$/);
    assert.equal(confirmed.order.status, "pending"); assert.equal("confirmationToken" in confirmed, false);
    // 测试中由固定模拟用户取消，确保子进程关闭且没有扣款。
    assert.equal((await post(confirmed.confirmationUrl, "cancel")).status, 200);
    assert.equal(withDatabase(setup.stateDir, (db) => db.summary(100000)).cash, 100000);
    await new Promise((accept) => setTimeout(accept, 3200));
  } finally { globalThis.fetch = originalFetch; }
});
