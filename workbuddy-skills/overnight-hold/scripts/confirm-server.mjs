/** 单笔模拟订单的本机确认页；报价凭证只通过 IPC 传入并留在进程内。 */
import { createServer } from "node:http";
import { realpathSync } from "node:fs";
import { randomBytes } from "node:crypto";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { withDatabase } from "./database.js";
import { ensureDir, writeJsonAtomic } from "./store.js";
import { effectiveConfig } from "./config.mjs";

const escapeHtml = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const money = (v) => `¥${Number(v).toFixed(2)}`;
function page(order, actionPath, result) {
  const rows = [["股票", `${order.name}（${order.code}）`], ["方向", order.side === "buy" ? "模拟买入" : "模拟卖出"],
    ["股数", `${order.shares} 股`], ["参考价格", money(order.price)], ["成交金额", money(order.amount)],
    ["估算费用", money(order.fee)], ["现金变动", money(order.cashChange)], ["行情时间", order.quoteTime],
    ["确认截止", `${new Date(order.expiresAt).toLocaleString("zh-CN", { timeZone: "Asia/Shanghai", hour12: false })}（上海时间）`], ["订单 ID", order.id]];
  const status = result ? `<p role="status">${escapeHtml(result.error ?? (result.order?.status === "filled" ? "模拟成交已完成。返回 WorkBuddy 查询模拟账户。" : result.order?.status === "cancelled" ? "该订单已取消。" : "确认已过期，订单尚未成交。"))}</p>`
    : `<form action="${actionPath}" method="post"><button name="decision" value="confirm">确认模拟下单</button><button name="decision" value="cancel">取消该订单</button></form>`;
  return `<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>隔夜持股 · 模拟订单确认</title><style>body{font:16px/1.6 system-ui,sans-serif;background:#f3f6f8;color:#18232d;margin:0;padding:24px}main{max-width:620px;margin:32px auto;background:white;padding:28px;border-radius:16px}h1{font-size:24px}dl{display:grid;grid-template-columns:120px 1fr;gap:10px}dt{color:#52616e}dd{margin:0;overflow-wrap:anywhere}button{font:inherit;padding:12px 18px;border:0;border-radius:8px;background:#17644d;color:white;cursor:pointer;margin:8px 12px 8px 0}button:last-child{background:#e8edf1;color:#18232d}small{display:block;color:#52616e}</style><main><h1>请核对这笔模拟订单</h1><p>按展示的参考报价模拟即时成交，费用与资金将在确认后更新。不会向券商发送真实订单。</p><dl>${rows.map(([k, v]) => `<dt>${escapeHtml(k)}</dt><dd>${escapeHtml(v)}</dd>`).join("")}</dl>${status}<small>报价有效期为复核后 2 分钟；价格过期或订单被重新复核时，本页不能成交。请由用户亲自点击。</small></main></html>`;
}
export async function createConfirmationServer({ stateDir, config, order, confirmationToken }) {
  if (!/^[-a-zA-Z0-9]+$/.test(order?.id ?? "") || !confirmationToken) throw new Error("确认订单或凭证无效");
  config = effectiveConfig(config);
  const nonce = randomBytes(24).toString("hex"), path = `/${nonce}`;
  const receipt = join(ensureDir(join(stateDir, "confirmations")), `${order.id}.json`);
  let origin, expiryTimer, closeTimer, result = null;
  const server = createServer(async (req, res) => {
    const send = (status, body, type = "text/html; charset=utf-8") => {
      res.writeHead(status, { "Content-Type": type, "Cache-Control": "no-store", "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'",
        "X-Content-Type-Options": "nosniff", "Referrer-Policy": "no-referrer" }); res.end(body);
    };
    if (req.headers.host !== new URL(origin).host) return send(403, "访问来源无效");
    if (req.method === "GET" && req.url === path) return send(200, page(order, `${path}/decision`, result));
    if (req.method !== "POST" || req.url !== `${path}/decision`) return send(404, "确认链接不存在");
    if (req.headers.origin !== origin || !req.headers["content-type"]?.startsWith("application/x-www-form-urlencoded")) return send(403, "请在本机确认页提交表单");
    let body = "";
    try {
      for await (const chunk of req) {
        body += chunk.toString("utf8");
        if (Buffer.byteLength(body) > 256) return send(413, "表单过长");
      }
      const fields = new URLSearchParams(body);
      if ([...fields.keys()].length !== 1 || !["confirm", "cancel"].includes(fields.get("decision"))) return send(400, "确认选择无效");
      // 单进程事件循环里同步完成 SQLite 事务，重复提交返回同一个结果。
      if (!result) {
        if (Date.now() > Date.parse(order.expiresAt)) throw new Error("确认报价已过期，尚未成交，请重新复核");
        result = withDatabase(stateDir, (db) => fields.get("decision") === "cancel" ? { order: db.cancelOrder(order.id), simulation: true, userDeclined: true }
          : { ...db.confirmOrder(order.id, confirmationToken, config, undefined, { channel: "workbuddy-local-page" }), account: db.summary(config.capital), simulation: true });
        writeJsonAtomic(receipt, result);
        clearTimeout(expiryTimer); closeTimer = setTimeout(close, 3000);
      }
      send(200, page(order, `${path}/decision`, result));
    } catch (error) {
      result = { error: error.message, order: withDatabase(stateDir, (db) => db.getOrder(order.id)), simulation: true };
      writeJsonAtomic(receipt, result); clearTimeout(expiryTimer); closeTimer = setTimeout(close, 3000);
      send(409, page(order, `${path}/decision`, result));
    }
  });
  function close() { clearTimeout(expiryTimer); clearTimeout(closeTimer); server.close(); server.closeAllConnections(); }
  await new Promise((accept, reject) => { server.once("error", reject); server.listen(0, "127.0.0.1", accept); });
  origin = `http://127.0.0.1:${server.address().port}`;
  expiryTimer = setTimeout(() => {
    if (!result) {
      result = withDatabase(stateDir, (db) => { db.expireOrders(); return { order: db.getOrder(order.id), simulation: true, error: "用户未在报价有效期内确认，尚未成交" }; });
      writeJsonAtomic(receipt, result);
    }
    close();
  }, Math.max(1, Date.parse(order.expiresAt) - Date.now() + 20));
  return { result: { order, confirmationUrl: `${origin}${path}`, receipt, expiresAt: order.expiresAt, simulation: true }, close };
}
if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href && process.send) {
  process.once("message", async (payload) => {
    try {
      const handle = await createConfirmationServer(payload);
      process.send({ ready: true, result: handle.result });
    } catch (error) { process.send({ error: `本地确认页启动失败：${error.message}；订单尚未成交` }); process.exitCode = 1; }
  });
}
