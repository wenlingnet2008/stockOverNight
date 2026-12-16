import {freezeClock,setupRun} from "./fixtures/live.mjs";
freezeClock();
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { confirmChatOrder } from "../lib/chat-trading.js";
import { withDatabase } from "../lib/database.js";
import { DEFAULT_PARAMS } from "../lib/engine.js";
import { shanghaiDate } from "../lib/strategy.js";
const day=shanghaiDate(),quote={code:"300001",name:"Sample",price:20,prev_close:19.2,volume:10000,tradeDate:day,quoteTime:day.replaceAll("-","")+"144000"};
function setup(ask){
  const stateDir=mkdtempSync(join(tmpdir(),"overnight-chat-")),params={...DEFAULT_PARAMS,capital:100000,topN:3,maxPositionPct:35,cashBufferPct:20};
  const order=withDatabase(stateDir,(db)=>{
    const run=setupRun(db,params);
    return db.prepareOrder({recommendationId:run.recommendationId,code:"300001",side:"buy",shares:100},params,quote).order;
  });
  const signal=new AbortController();
  return {ctx:{userQuestions:{ask},get:()=>undefined},exec:{agent:{id:"root",session:{header:{origin:"chat"}}},callId:"call-chat",signal:signal.signal},signal,stateDir,orderId:order.id,currentParams:()=>params,params,quote:async()=>quote};
}
const summary=(s)=>withDatabase(s.stateDir,(db)=>db.summary(s.params.capital));
const order=(s)=>withDatabase(s.stateDir,(db)=>db.getOrder(s.orderId));
const answer=(request,label)=>({answers:[{id:request.questions[0].id,selected:[label]}]});
let finish,asked;
const approved=setup(async(request)=>{asked=request;return new Promise(resolve=>{finish=resolve});});
const running=confirmChatOrder(approved);
// 推进到人类等待点，期间资金和持仓都必须不变。
await new Promise(resolve=>setImmediate(resolve));
assert.ok(asked);assert.equal(summary(approved).cash,100000);assert.equal(summary(approved).positions.length,0);
assert.equal(asked.agent,approved.exec.agent);assert.equal(asked.signal,approved.exec.signal);
const question=asked.questions[0];
assert.equal(question.intent.kind,"approval");assert.equal(question.intent.always,undefined);
for(const text of ["300001","100股","¥20.00","¥2000.00","¥5.02",quote.quoteTime,approved.orderId])assert.ok(question.detail.includes(text),text);
finish(answer(asked,"确认模拟下单"));const filled=await running;
assert.equal(filled.order.status,"filled");assert.equal(summary(approved).cash,97994.98);
assert.equal(filled.confirmationToken,undefined);
const audit=withDatabase(approved.stateDir,(db)=>JSON.parse(db.db.prepare("SELECT payload FROM simulation_order_events WHERE event='user_confirmed'").get().payload));
assert.equal(audit.channel,"chat");assert.equal(audit.callId,"call-chat");assert.ok(audit.questionId);
approved.ctx.userQuestions.ask=()=>{throw Error("不应重复询问")};
assert.equal((await confirmChatOrder(approved)).duplicate,true);assert.equal(summary(approved).cash,97994.98);
// 已持有股票的模拟卖出也必须经过同一张人类确认卡片。
withDatabase(approved.stateDir,(db)=>db.db.prepare("UPDATE simulation_lots SET trade_date='2000-01-01'").run());
approved.orderId=withDatabase(approved.stateDir,(db)=>db.prepareOrder({code:"300001",side:"sell",shares:100},approved.params,quote).order.id);
approved.ctx.userQuestions.ask=async(req)=>{assert.ok(req.questions[0].detail.includes("模拟卖出"));return answer(req,"确认模拟下单")};
assert.equal((await confirmChatOrder(approved)).order.side,"sell");assert.equal(summary(approved).positions.length,0);assert.equal(summary(approved).pnlRecords.length,1);
const rejected=setup(async(req)=>answer(req,"取消该订单"));assert.equal((await confirmChatOrder(rejected)).userDeclined,true);assert.equal(order(rejected).status,"cancelled");assert.equal(summary(rejected).cash,100000);
for(const response of [req=>({answers:[{id:"wrong-id",selected:["确认模拟下单"]}]}),req=>({answers:[{id:req.questions[0].id,selected:[],custom:"确认"}]}),req=>({answers:[{id:req.questions[0].id,selected:["确认模拟下单","取消该订单"]}]}),()=>({})]){
  const invalid=setup(async(req)=>response(req));await assert.rejects(()=>confirmChatOrder(invalid),/明确用户确认/);assert.equal(summary(invalid).cash,100000);assert.equal(order(invalid).status,"pending");
}
const unavailable=setup(async()=>{throw Error("聊天客户端离线")});await assert.rejects(()=>confirmChatOrder(unavailable),/离线/);assert.equal(summary(unavailable).cash,100000);
const missing=setup(()=>{});delete missing.ctx.userQuestions;await assert.rejects(()=>confirmChatOrder(missing),/未提供userQuestions/);assert.equal(summary(missing).cash,100000);
const expired=setup(async(req)=>{withDatabase(expired.stateDir,db=>db.db.prepare("UPDATE simulation_orders SET expires_at=? WHERE id=?").run("2000-01-01T00:00:00.000Z",expired.orderId));return answer(req,"确认模拟下单");});
await assert.rejects(()=>confirmChatOrder(expired),/过期/);assert.equal(summary(expired).cash,100000);
const requoted=setup(async(req)=>{withDatabase(requoted.stateDir,db=>db.reviewOrder(requoted.orderId,requoted.params,{...quote,price:21}));return answer(req,"确认模拟下单");});
await assert.rejects(()=>confirmChatOrder(requoted),/凭证无效/);assert.equal(summary(requoted).cash,100000);
const aborted=setup(async(req)=>{aborted.signal.abort();return answer(req,"确认模拟下单");});await assert.rejects(()=>confirmChatOrder(aborted));assert.equal(summary(aborted).cash,100000);
const child=setup(()=>{throw Error("不应询问")});child.exec.agent.session.header.origin="subagent";await assert.rejects(()=>confirmChatOrder(child),/子代理/);
const risk=setup(async(req)=>{risk.params.maxPositionPct=1;return answer(req,"确认模拟下单")});await assert.rejects(()=>confirmChatOrder(risk),/单票仓位上限/);assert.equal(summary(risk).cash,100000);
const noAgent=setup(()=>{});delete noAgent.exec.agent;await assert.rejects(()=>confirmChatOrder(noAgent),/会话工具调用/);
console.log("chat-trading.test.mjs: chat人类确认、拒绝/失联/取消不扣款、报价过期及改价防误确认、防重与审计通过");
