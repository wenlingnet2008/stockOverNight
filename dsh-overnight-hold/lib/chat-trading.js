/** Chat确认使用宿主的人类问答服务，确认凭证只在本次服务端调用内存中保留。 */
import { randomUUID } from "node:crypto";
import { withAccount } from "./archive.js";
export async function confirmChatOrder({ ctx, exec, stateDir, orderId, currentParams, quote }) {
  if (!exec?.agent?.session || !exec.callId) throw new Error("聊天确认需要有效的会话工具调用，请通过chat或工作台确认");
  if (exec.agent.session.header?.origin === "subagent") throw new Error("模拟下单须在用户的主聊天中确认，子代理不能代替用户确认");
  exec.signal?.throwIfAborted();
  const scope=currentParams();
  const original = withAccount(stateDir,scope, (db) => db.getOrder(orderId));
  if (!original) throw new Error("模拟订单不存在");
  // 已成交仅返回回执；不会再取价、提问或扣款。
  if (original.status === "filled") return withAccount(stateDir,scope, (db) => ({ order: original, duplicate: true, account: db.summary(currentParams().capital) }));
  if (!["pending", "expired"].includes(original.status)) throw new Error("订单已取消，不能确认成交");
  const questions = ctx.userQuestions ?? ctx.get("userQuestions");
  if (typeof questions?.ask !== "function") throw new Error("宿主未提供userQuestions聊天确认服务，请启用该服务或在工作台确认；订单尚未成交");
  const params = currentParams(), latest = await quote(original.code, params);
  exec.signal?.throwIfAborted();
  const reviewed = withAccount(stateDir,scope, (db) => db.reviewOrder(orderId, params, latest));
  const order = reviewed.order, questionId = "overnight-order-" + randomUUID();
  const approve = "确认模拟下单", reject = "取消该订单";
  const expiry = new Intl.DateTimeFormat("zh-CN", { timeZone: "Asia/Shanghai", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" }).format(new Date(order.expiresAt));
  const detail = [
    params.risk?.research?"研究账本 · 不计入正式模拟绩效":"实时模拟 · 不会发送真实股票订单",
    ...(order.check?.stressLoss!=null?["压力损失 ¥"+order.check.stressLoss+" · 预计剩余建仓资金 ¥"+order.check.remaining]:[]),
    ...(order.check?.remainingStress!=null?["预计剩余组合风险 ¥"+order.check.remainingStress]:[]),
    `股票：${String(order.name).replace(/[\r\n]/g," ")}（${order.code}）`,
    `方向：${order.side === "buy" ? "模拟买入" : "模拟卖出"}；股数：${order.shares}股`,
    `参考价格：¥${order.price.toFixed(2)}；成交金额：¥${order.amount.toFixed(2)}`,
    `费用：¥${order.fee.toFixed(2)}；模拟现金变动：¥${order.cashChange.toFixed(2)}`,
    `报价时间：${order.quoteTime}；确认截止：${expiry}（上海时间）`,
    `订单ID：${order.id}`,
    "确认后按展示报价模拟即时成交；报价过期须重新复核，不会自动改价成交。",
  ].join("\n\n");
  // 不跨人类等待持有SQLite连接或事务；只有该确切问题的单选确认才获准执行。
  const answer = await questions.ask({ agent: exec.agent, signal: exec.signal, questions: [{
    id: questionId, header: "模拟订单确认", question: "是否确认这笔模拟订单？", detail,
    options: [{ label: approve }, { label: reject }],
    intent: { kind: "approval", approve, reject, subject: { name: "隔夜持股模拟交易" }, display: {
      question: { zh: "是否确认这笔模拟订单？", en: "Confirm this paper trade?" },
      approve: { zh: approve, en: "Confirm paper trade" },
    } },
  }] });
  exec.signal?.throwIfAborted();
  const response = answer?.answers?.length === 1 ? answer.answers[0] : null;
  if (!response || response.id !== questionId || response.custom || response.selected?.length !== 1) throw new Error("未取得该订单的明确用户确认，模拟订单尚未成交");
  if (response.selected[0] === reject) return withAccount(stateDir,scope, (db) => ({ order: db.cancelOrder(orderId), userDeclined: true, simulation: true }));
  if (response.selected[0] !== approve) throw new Error("用户未确认该模拟订单，模拟订单尚未成交");
  return withAccount(stateDir,scope, (db) => {
    const config = currentParams();
    return { ...db.confirmOrder(orderId, reviewed.confirmationToken, config, undefined, { channel: "chat", callId: exec.callId, questionId }), account: db.summary(config.capital) };
  });
}
