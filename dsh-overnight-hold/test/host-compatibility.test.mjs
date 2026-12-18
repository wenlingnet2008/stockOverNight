/** Run with the real Harness SDK resolved by the Host or a development Node loader. */
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import semver from 'semver';
import {Context} from '@deepseek-ai/cordis';
import {remoteMethods} from '@deepseek-ai/dsh-typert-protocol';
import toolsPackage from '@deepseek-ai/dsh-tools/package.json' with {type:'json'};
import protocolPackage from '@deepseek-ai/dsh-typert-protocol/package.json' with {type:'json'};
import {apply,Config} from '../index.js';
import {OvernightTradingService} from '../lib/trading-service.js';
const pkg=JSON.parse(readFileSync(new URL('../package.json',import.meta.url)));
const peers=Object.entries(pkg.peerDependencies).filter(([name])=>name.startsWith('@deepseek-ai/dsh-'));
for(const [name,range] of peers){
 for(const version of ['0.2.2-rc.5','0.3.0-rc.1','0.3.0-rc.2','0.3.0','0.3.1'])assert.ok(semver.satisfies(version,range,{includePrerelease:true}),`${name} excludes ${version}`);
 for(const version of ['0.3.0-rc.0','0.4.0'])assert.equal(semver.satisfies(version,range,{includePrerelease:true}),false,`${name} unexpectedly permits ${version}`);
}
for(const dependency of [toolsPackage,protocolPackage])assert.ok(semver.satisfies(dependency.version,pkg.peerDependencies[dependency.name],{includePrerelease:true}));
assert.equal(semver.satisfies('0.3.0-rc.1','^0.2.2-rc.5 || ^0.3.0',{includePrerelease:true}),false,'旧声明应复现新版宿主的拒绝');
const definitions=[];apply({tools:{register(definition){definitions.push(definition);}},systemPrompt:{section(){}},inject(){}},{});
assert.equal(definitions.length,6);assert.ok(Config);
const ctx=new Context(),service=new OvernightTradingService(ctx,()=>({}));
assert.deepEqual(remoteMethods(service).map(m=>m.method),['dashboard','prepareOrder','reviewOrder','confirmOrder','cancelOrder','refreshPnl','generateRecommendations','stockDetails','orderDetails','evaluateOutcomes','closingData','ifindSetup']);
assert.equal(service.typertRemote.namespace,'overnightTrading');
console.log(`host-compatibility.test.mjs: DSH SDK ${toolsPackage.version} / ${protocolPackage.version}、预发布版本范围、六工具与十二 RPC 注册通过`);
