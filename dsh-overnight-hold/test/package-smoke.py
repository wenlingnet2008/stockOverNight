#!/usr/bin/env python3
"""Verify the installable frontend/backend bundle from independently extracted archives."""
from hashlib import sha256
from pathlib import Path, PurePosixPath
from tempfile import TemporaryDirectory
import json
import subprocess
import sys
import tarfile
import zipfile

root = Path(__file__).resolve().parents[1]
manifest = json.loads((root / 'package.json').read_text())
name, version = manifest['name'], manifest['version']
archive = Path(sys.argv[1]).resolve() if len(sys.argv) > 1 else root / 'dist' / version / f'{name}-{version}.zip'
release = archive.parent
with zipfile.ZipFile(archive) as package:
    assert package.testzip() is None, 'ZIP CRC mismatch'
    entries = package.namelist()
    assert entries and len(entries) == len(set(entries)), 'Missing or duplicate entries'
    for entry in entries:
        path = PurePosixPath(entry)
        assert not path.is_absolute() and '..' not in path.parts
        assert path.parts[0] == name
        assert not any(part in {'.env', 'mcp_config.json', '.git', '.DS_Store', 'node_modules', 'test', 'preview', '.overnight-hold'} for part in path.parts)
        assert path.suffix not in {'.sqlite', '.db', '.wal', '.tgz', '.zip'}
    files = {entry.removeprefix(name + '/'): package.read(entry) for entry in entries}
    for required in ['package.json', 'index.js', 'client.js', 'cordis.patch.yml', 'INSTALL.md', 'README.md',
                     'docs/V2.2.md', 'lib/study-attribution.js', 'lib/study-statistics.js', 'lib/study-report.js', 'lib/study-export.js',
                     'lib/study-selection.js', 'lib/study-store.js', 'lib/study-collect.js', 'lib/study-scheduler.js',
                     'lib/sizing.js', 'lib/risk.js', 'lib/execution.js', 'lib/trading-service.js', 'lib/factors.js', 'lib/factor-limit-up.js', 'lib/ifind.js', 'lib/ifind-setup.js', 'lib/factor-ifind.js', 'lib/close-history.js', 'lib/trading-calendar.js', 'lib/database.js', 'lib/config.js', 'docs/WORKBENCH.md', 'scripts/verify-install.mjs']:
        assert required in files, required
    packaged = json.loads(files['package.json'])
    assert packaged['name'] == name and packaged['version'] == version
    assert packaged['peerDependencies'] == manifest['peerDependencies'], 'Packaged SDK ranges differ from source'
    assert packaged['exports']['./client'] == './client.js'
    assert packaged['dsh']['client']['platform'] == 'web'
    client = files['client.js'].decode()
    for label in ['策略验证','涨停加分对照','三段收益','卖点对照','导出 JSON','导出 CSV','样本检查', '开启定时采集', '补采缺口', '今日工作台', '尾盘选股', '建仓计划', '持仓与订单', '复盘与历史', '策略设置', '建仓资格过滤', '套用三组过滤预设', '必须满足并加分', '同花顺 iFinD 配置检查', '验证连接', '验证并保存密钥', '启用 iFinD 基本面', '必须支持买入', '潜力候选观察池', '观察池转入', '单票仓位试算', '组合剩余风险', '数据管理', '初筛条件 · 区间表现', '较整体（百分点）']:
        assert label in client, label
    assert 'BEGIN STITCH STYLES' in client and '--light-primary:#005C55' in client
    assert '../../tailwind.config.js' not in client and '../components/' not in client
    with tarfile.open(release / f'{name}-{version}.tgz', 'r:gz') as npm_package:
        npm_files = {item.name.removeprefix('package/'): npm_package.extractfile(item).read()
                     for item in npm_package.getmembers() if item.isfile()}
    assert files == npm_files, 'ZIP and TGZ must carry identical frontend/backend files'
    with TemporaryDirectory(prefix='overnight-combined-install-') as temporary:
        target = Path(temporary)
        package.extractall(target)
        installed = target / name
        checked = subprocess.run(['node', str(installed / 'scripts/verify-install.mjs')], cwd=target,
                                 capture_output=True, text=True, check=True)
        print(checked.stdout.strip())
        smoke = target / 'installed-smoke.mjs'
        smoke.write_text(r'''
import assert from 'node:assert/strict';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
const root=new URL(process.argv[2]);
const {apply}=await import(new URL('index.js',root));
const {DEFAULT_PARAMS,buildPlan}=await import(new URL('lib/engine.js',root));
const {withDatabase}=await import(new URL('lib/database.js',root));
assert.equal(DEFAULT_PARAMS.market.provider,'tencent','组合包默认应使用腾讯财经');
const config={...structuredClone(DEFAULT_PARAMS),stateDir:join(fileURLToPath(root),'isolated-account'),capital:100000,topN:3,maxPositionPct:35,cashBufferPct:20};
let service,mount;
const methods=['dashboard','prepareOrder','reviewOrder','confirmOrder','cancelOrder','refreshPnl','generateRecommendations','stockDetails','orderDetails','evaluateOutcomes','closingData','ifindSetup'];
const child={invocation:{peer:{principal:{kind:'owner'}}},sessions:{get:id=>id==='package-test'?{header:{cwd:config.stateDir}}:undefined},workingDirectory:{get:()=>config.stateDir},get:()=>undefined,
 onRemoteServiceMount(instance,name){assert.equal(name,'overnightTrading');service=instance;assert.deepEqual(Object.getPrototypeOf(instance)['@deepseek-ai/dsh-typert-protocol/remote-methods'].methods.map(m=>m.method),methods);}};
const ctx={inject(names,callback){if(names.includes('typert'))mount=callback;},tools:{register(){}},systemPrompt:{section(){}},get:()=>undefined};
config.risk.research=true;apply(ctx,config);await mount(child);
const today=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Shanghai'}).format(new Date());
const run=withDatabase(config.stateDir,db=>{const r=db.saveRecommendation({tradeDate:today,source:'隔离安装样例',top:[{code:'300001',name:'安装验证样例',price:20,score:90}]});db.savePlan(buildPlan({picks:r.top,params:config,capital:config.capital,tradeDate:today}),r.recommendationId);return r;});
withDatabase(config.stateDir,db=>db.saveRecommendation(run),true);
service.quote=async(code)=>({code,name:'安装验证样例',price:20,tradeDate:today,quoteTime:today.replaceAll('-','')+'144000',source:'隔离样例'});
const initial=await service.dashboard({sessionId:'package-test'});assert.equal(initial.account.cash,100000);assert.equal(initial.selected.plan.recommendationId,run.recommendationId);
assert.deepEqual(await service.ifindSetup({sessionId:'package-test',action:'check'}),initial.ifindSetup);
for(const view of ['limit_up_ab','segments','exits']){
  const replay=await service.evaluateOutcomes({sessionId:'package-test',action:'study',view});
  assert.equal(replay.meta.view,view);
  assert.equal(replay.summary.complete,0);
}
const exported=await service.evaluateOutcomes({sessionId:'package-test',action:'study',view:'segments',format:'csv'});
assert.equal(exported.format,'csv');
assert.match(exported.content,/^type,date,nextDay/);
const prepared=await service.prepareOrder({sessionId:'package-test',recommendationId:run.recommendationId,code:'300001',side:'buy',shares:100});
assert.equal((await service.dashboard({sessionId:'package-test'})).account.cash,100000);
await assert.rejects(()=>service.confirmOrder({sessionId:'package-test',orderId:prepared.order.id,confirmationToken:prepared.confirmationToken}),/明确确认/);
const result=await service.confirmOrder({sessionId:'package-test',orderId:prepared.order.id,confirmationToken:prepared.confirmationToken,userConfirmed:true});assert.equal(result.order.status,'filled');
const detail=await service.orderDetails({sessionId:'package-test',orderId:prepared.order.id});assert.equal(detail.fill.shares,100);
const archived=withDatabase(config.stateDir,db=>db.saveRecommendation({tradeDate:'2000-01-01',top:[{code:'300001',name:'归档样例',price:20,score:75}]}));
assert.equal((await service.stockDetails({sessionId:'package-test',recommendationId:archived.recommendationId,code:'300001'})).historical,true);
let ui;
globalThis.window={__ModuleLoader__:{load(definition){ui=definition.factory(id=>{assert.equal(id,'react');return {createElement(){}};});}}};
await import(new URL('client.js',root));assert.ok(ui.inject.includes('connection'));assert.equal(typeof ui.apply,'function');
console.log('解压组合包验证通过：客户端加载、十二个 RPC 注册、推荐计划、逐笔确认、成交回执与历史详情');
''', encoding='utf-8')
        tested = subprocess.run(['node', '--import', str(root / 'test/stubs/loader.mjs'), str(smoke), installed.as_uri() + '/'],
                                cwd=target, capture_output=True, text=True, check=True)
        print(tested.stdout.strip())
for line in (release / 'SHA256SUMS.txt').read_text().splitlines():
    expected, filename = line.split(maxsplit=1)
    assert sha256((release / filename).read_bytes()).hexdigest() == expected
print(f'ZIP/TGZ 文件一致、CRC 与 SHA256 通过：{archive}')
