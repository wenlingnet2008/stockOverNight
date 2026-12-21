import assert from "node:assert/strict";
import {existsSync,mkdtempSync,readFileSync} from "node:fs";
import {join} from "node:path";
import {tmpdir} from "node:os";
import {batch,config,day,next,range,close,morning,mockReader} from "./v22-fixtures.mjs";
import {capture} from "../lib/archive.js";
import {collectStudy} from "../lib/study-collect.js";
import {formatStudy} from "../lib/study-export.js";
import {studyReport} from "../lib/study-report.js";
import {review} from "../lib/review.js";

const exportStudy=(dir,config,options,now)=>formatStudy(studyReport(dir,config,options,now),options.format);
// 夹具正常行不带逗号或换行，特殊字符转义另测。
function csvRows(file){
  const [head,...lines]=file.content.trimEnd().split("\r\n");
  const keys=head.split(",");
  return lines.map(line=>{
    const values=line.split(",");
    assert.equal(values.length,keys.length);
    return Object.fromEntries(keys.map((key,i)=>[key,values[i]]));
  });
}
const dir=mkdtempSync(join(tmpdir(),"overnight-m3-"));
const setup={...config,market:{...config.market,apiKey:"private-fixture"}};
capture(dir,batch({setup}),setup,true,{studyOnly:true});
await collectStudy(dir,config,range,close,mockReader(day));
await collectStudy(dir,config,range,morning,mockReader(next,{gap:"300010"}));
const opts={...range,view:"limit_up_ab",format:"csv",split:day};
const missing=csvRows(exportStudy(dir,config,opts,morning));
assert.deepEqual(missing.map(r=>r.type),["issue","daily","daily","trade"]);
assert.match(missing[0].reason,/300010.*0942/);
assert.ok(missing.every(r=>r.included==="false" && r.netCents==="" && r.deltaBps===""));
assert.ok(missing.every(r=>r.sample==="out"&&r.provider==="tencent"&&r.board==="cyb"));
assert.equal(missing.at(-1).status,"gap");
await collectStudy(dir,config,range,morning,mockReader(next));
const db=readFileSync(join(dir,"overnight.sqlite"));

const json=exportStudy(dir,config,{...range,view:"limit_up_ab",format:"json"},morning);
assert.equal(json.format,"json");
assert.match(json.filename,/limit_up_ab\.json$/);
const payload=JSON.parse(json.content);
assert.equal(payload.meta.view,"limit_up_ab");
assert.equal(payload.summary.complete,1);
assert.ok(Array.isArray(payload.trades));
assert.doesNotMatch(json.content,/simulation_orders|account_id|apiKey|private-fixture/);
assert.equal(payload.daily[0].ranking.length,11);
assert.equal(payload.daily[0].delta.netCents,3128);
assert.equal(payload.trades[0].netCents,-3128);
const snapshot={...payload,timer:{token:"private-fixture"},account:{id:"private-fixture"}};
assert.deepEqual(JSON.parse(formatStudy(snapshot,"json").content),payload);

const csv=exportStudy(dir,config,{...range,view:"limit_up_ab",format:"csv"},morning);
assert.equal(csv.mime,"text/csv;charset=utf-8");
assert.match(csv.content,/^type,date,nextDay/);
assert.match(csv.content,/daily,2026-12-10/);
assert.match(csv.content,/trade,2026-12-10/);
assert.match(csv.content,/netCents/);
const [a,b,trade]=csvRows(csv);
assert.deepEqual([a.netCents,b.netCents,trade.netCents,a.deltaBps,b.deltaBps],["0","-3128","-3128","3.128",""]);
assert.equal(+trade.tailCents + +trade.overnightCents + +trade.morningCents - trade.feesCents - trade.slippageCents,+trade.netCents);
assert.equal(a.generatedAt,payload.daily[0].generatedAt);
assert.equal(trade.rankB,"10");
const unusual=structuredClone(payload);
unusual.daily[0].books.b.outcomes[0].name=' =1,"样本"\n第二行';
assert.ok(formatStudy(unusual,"csv").content.includes('"\' =1,""样本""\n第二行"'));

const viaReview=await review(dir,config,{action:"study",view:"segments",format:"json",...range});
assert.equal(viaReview.meta.view,"segments");
assert.equal(viaReview.format,"json");
const query={...range,action:"study",view:"limit_up_ab"};
for(const scope of [{board:"main"},{provider:"klineapi"}]){
  const result=await review(dir,config,{...query,...scope});
  assert.equal(result.summary.selected,0);
  assert.equal(result.issues.length,1);
  assert.equal(csvRows(formatStudy(result,"csv"))[0].type,"issue");
}
assert.equal((await review(dir,config,query)).summary.complete,1);
assert.equal((await review(dir,config,{...query,view:"exits"})).meta.keys.length,3);
await assert.rejects(review(dir,config,{...query,provider:"unknown"}),/行情源/);
await assert.rejects(review(dir,config,{...query,board:"invalid"}),/板块/);
await assert.rejects(review(dir,config,{...query,view:"exits",split:day}),/仅适用/);
await assert.rejects(review(dir,config,{...query,view:"coverage",format:"json"}),/导出/);
assert.throws(()=>exportStudy(dir,config,{...range,view:"segments",format:"xlsx"},morning),/json 或 csv/);
assert.deepEqual(readFileSync(join(dir,"overnight.sqlite")),db);
assert.equal(existsSync(join(dir,"research.sqlite")),false);
console.log("m3.test.mjs: 归档范围、缺口排除、逐分对账、JSON/CSV 转义、脱敏与只读校验通过");
