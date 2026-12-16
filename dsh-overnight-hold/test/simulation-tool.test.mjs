import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { apply, Config } from "../index.js";
import { stock, quoteRecord } from "./fixtures/strategy-data.mjs";
import { shanghaiDate } from "../lib/strategy.js";
const dir=mkdtempSync(join(tmpdir(),"overnight-chat-tool-")),tools=new Map();
const stamp=shanghaiDate().replaceAll("-","")+"144000",signal=new AbortController();
const exec={agent:{id:"root",session:{header:{cwd:dir,origin:"chat"}}},callId:"simulation-call",signal:signal.signal};
let choice="确认模拟下单",asks=0;
const ctx={systemPrompt:{section:()=>{}},tools:{register:(tool)=>tools.set(tool.name,tool)},get:(name)=>name==="workingDirectory"?{get:()=>dir}:undefined,
  userQuestions:{async ask(request){asks++;assert.equal(request.agent,exec.agent);return{answers:[{id:request.questions[0].id,selected:[choice]}]};}}};
apply(ctx,Config({risk:{research:true},market:{provider:"tencent"}}));
const call=(name,args)=>tools.get(name).execute(args,exec),simulation=(args)=>call("overnight_simulation",args);
const saved=await call("overnight_screen",{candidates:[{...stock,quote_time:stamp},{...stock,code:"300002",full_code:"sz300002",quote_time:stamp}],tradeDate:shanghaiDate()});
const previous=globalThis.fetch;
globalThis.fetch=async(url)=>{
 const code=String(url).split("q=")[1];
 return{ok:true,arrayBuffer:async()=>new TextEncoder().encode(quoteRecord(code,{30:stamp})).buffer};
};
try{
 const prepared=await simulation({action:"prepare",recommendationId:saved.recommendationId,code:"300001",side:"buy",shares:100});
 assert.equal(prepared.order.status,"pending");assert.equal(prepared.confirmationToken,undefined);assert.equal((await simulation({action:"account"})).cash,100000);
 const reviewed=await simulation({action:"review",orderId:prepared.order.id});assert.equal(reviewed.confirmationToken,undefined);assert.equal(reviewed.order.status,"pending");
 const filled=await simulation({action:"confirm",orderId:prepared.order.id});assert.equal(filled.order.status,"filled");assert.equal(asks,1);
 assert.equal((await simulation({action:"confirm",orderId:prepared.order.id})).duplicate,true);assert.equal(asks,1);
 const rejected=await simulation({action:"prepare",recommendationId:saved.recommendationId,code:"300002",side:"buy",shares:100});
 choice="取消该订单";
 assert.equal((await simulation({action:"confirm",orderId:rejected.order.id,userConfirmed:true,confirmationToken:"forged"})).order.status,"cancelled");
 assert.equal((await simulation({action:"account"})).cash,97994.98);
}finally{globalThis.fetch=previous;}
console.log("simulation-tool.test.mjs: chat工具准备/复核/确认/拒绝全流程、防重及伪造确认不生效通过");
