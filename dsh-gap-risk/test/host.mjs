// From this directory run the Harness Electron Node runtime with --import ./test/sdk.mjs.
import assert from 'node:assert/strict';
import {Context} from '@deepseek-ai/cordis';
import {remoteMethods} from '@deepseek-ai/dsh-typert-protocol';
import tools from '@deepseek-ai/dsh-tools/package.json' with {type:'json'};
import {fileURLToPath} from 'node:url';
const plugin=await import(process.argv[2]??'../index.js');
const {apply,GapRisk,Config}=plugin;
const definitions=[],prompts=[],root=fileURLToPath(new URL('../../',import.meta.url));
const ctx=new Context();
const service=new GapRisk(ctx,{});
const testContext={
  tools:{register:d=>definitions.push(d)},inject(){},systemPrompt:{section:s=>prompts.push(s)},
  get:key=>key==='workingDirectory'?{get:()=>root}:undefined
};
apply(testContext,{});
assert.equal(definitions.length,1);
assert.equal(definitions[0].name,'gap_risk');
assert.ok(Config&&prompts[0].text.includes('gap_risk'));
assert.equal(service.typertRemote.namespace,'gapRisk');
assert.deepEqual(remoteMethods(service).map(m=>m.method),['analyze']);
const req={action:'replay',date:'2026-12-22'};
const toolResult=await definitions[0].execute(req,{agent:{session:{header:{cwd:root}}}});
assert.equal(toolResult.modelName,'M1');
assert.equal(toolResult.primaryModel,'strong');
assert.match(prompts[0].text,/默认按 strong.deep 降序/);
assert.match(definitions[0].description,/M1 强势模型为主/);
assert.equal(toolResult.rows[0].scoreRisk,toolResult.rows[0].strong.scoreRisk);
assert.equal(toolResult.features.length,10);
assert.equal(toolResult.rows[0].features.length,10);
assert.equal(toolResult.rows[0].code,'sh600259');
const analyze=(principal,request)=>GapRisk.prototype.analyze.call({
  config:{},ctx:{invocation:{peer:{principal:{kind:principal}}},sessions:{get:id=>id==='test'?{header:{cwd:root}}:undefined},
   workingDirectory:{get:()=>root},get:()=>undefined}
},request);
await assert.rejects(analyze('guest',req),/本机用户/);
await assert.rejects(analyze('owner',{...req,action:'score'}),/工作会话/);
assert.deepEqual((await analyze('owner',req)).rows,toolResult.rows);
console.log('DSH SDK',tools.version,'gap_risk, gapRisk/analyze, owner scope, offline inference OK');
