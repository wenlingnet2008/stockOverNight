// Optional development acceptance test using React 18, Playwright and an isolated host adapter.
import {run} from '../lib/service.js';
import {grid,replay} from '../lib/score.js';
import {previousTradingDays} from '../lib/calendar.js';
import {fileURLToPath} from 'node:url';
import {mkdirSync,mkdtempSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import assert from 'node:assert/strict';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE??'playwright');
const react=process.env.REACT_UMD_DIR??'node_modules';
const out=process.env.UI_SCREENSHOT_DIR??mkdtempSync(join(tmpdir(),'gap-ui-'));
mkdirSync(out,{recursive:true});
const browser=await chromium.launch({headless:true,executablePath:process.env.BROWSER_EXECUTABLE_PATH});
try{
  const page=await browser.newPage({viewport:{width:1200,height:1010},locale:'zh-CN'});
  const errors=[],calls=[];
  let stale=false,wrongFeed=false,oldModel=false,oldPrimary=false;
  page.setDefaultTimeout(8000);
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
  await page.exposeFunction('analyze',async (path,method,payload)=>{
    assert.equal(path,'/api');assert.equal(method,'gapRisk/analyze');
    const request=payload.args.request;
    assert.equal(request.online,undefined);
    try{
      const root=request.sessionId==='a'?fileURLToPath(new URL('../../.overnight-hold',import.meta.url)):null;
      const history=['score','scoreSelected'].includes(request.action)
        ?previousTradingDays(request.date,320,{}).map(date=>({date,o:1000,c:1000})):[];
      const fake=async(_code,_date,period)=>{
        calls.push('kl:'+period);
        return period==='min1'?grid.map(()=>[10,10,10,10,2,2000]):history;
      };
      const tx=async(_code,_date,period)=>{
        calls.push('tx:'+period);
        return period==='min1'
          ?{date:'20261224',avg_estimated:false,points:grid.map((time,i)=>({time,price:10,cum_vol:2*i+2,avg:10}))}
          :history.map(({date})=>({date,open:10,close:10,volume:1}));
      };
      const value=await run(root,request,new Date('2026-12-24T08:00:00Z'),fake,tx);
      if(request.action==='status'){
        value.klineConfigured=true;
        if(oldModel)delete value.modelName;
        if(oldPrimary)delete value.primaryModel;
        if(stale){delete value.manualProvider;delete value.serviceVersion;}
      }
      if(request.action==='scoreSelected'&&wrongFeed)value.rows[0].dailyProvider='tencent';
      return {ok:true,value};
    }catch(e){return {ok:false,error:{message:e.message}};}
  });
  await page.setContent('<!doctype html><html lang="zh"><style>body,html,#root{height:100%;margin:0}#root{display:flex;flex-direction:column}</style><div id="root"></div></html>');
  for(const name of ['react','react-dom'])await page.addScriptTag({path:join(react,name,'umd',name+'.development.js')});
  await page.evaluate(()=>{
    let entries={},locale={},current={key:'a'};
    const catalog={ids:['a','b','c'],byId:{a:{cwd:'stockOverNight'},b:{cwd:'Other'},c:{cwd:'Hidden',origin:'subagent'}}};
    const store=x=>({getSnapshot:()=>x,subscribe:()=>()=>{}});
    const ctx={
      sessions:{list:store(catalog)},uiSession:{adapter:{current:store(current)}},
      slots:{inject:(_,f)=>f(),register:(cfg,view)=>{entries[cfg.name]={cfg,view};}},
      effect:f=>f(),locale:{register:(ns,l)=>{locale[ns]=l;},bind:ns=>k=>locale[ns].zh[k]},
      connection:{rpc:{call:(url,method,body)=>window.analyze(url,method,body)}}};
    window.__ModuleLoader__={load:mod=>{
      mod.factory(name=>name==='react'?React:null).apply(ctx);
      const sidebar=entries['sidebar.panellist'];
      if(sidebar.cfg.id!==entries.main.cfg.key||sidebar.cfg.label()!=='低开风险识别')throw Error('sidebar');
      ReactDOM.createRoot(document.getElementById('root')).render(entries.main.view());
    }};
  });
  await page.addScriptTag({path:fileURLToPath(new URL('../client.js',import.meta.url))});
  const button=name=>page.getByRole('button',{name,exact:true});
  const workspace=page.getByLabel('工作区');
  await button('历史验证').waitFor();
  const provider=page.getByLabel('行情源');
  assert.equal(await provider.inputValue(),'auto');
  assert.equal(await provider.locator('option').count(),3);
  await page.getByText(/腾讯财经优先，分时/).waitFor();
  assert.equal(await page.getByRole('checkbox').count(),0);
  assert.doesNotMatch(await page.locator('.gr-page').innerText(),/主库|备用库|补取/);
  assert.equal(await workspace.locator('option').count(),2);
  await button('历史验证').click();
  assert.equal(await provider.count(),0);
  const rows=page.locator('.gr-item');
  await rows.first().waitFor();
  await page.getByText(/此前 5 个交易日的 V2 候选/).waitFor();
  assert.deepEqual(calls,[]);
  assert.equal(await rows.count(),9);
  assert.equal(await page.locator('.gr-detail dt').count(),10);
  await page.getByText('M1 分组模型 · 对照',{exact:true}).waitFor();
  await page.getByText('M1 强势模型 · 主模型',{exact:true}).waitFor();
  const expected=replay('2026-12-21').sort((a,b)=>b.strong.deep-a.strong.deep);
  const grouped=replay('2026-12-21').sort((a,b)=>b.group.deep-a.group.deep);
  assert.notDeepEqual(expected.map(r=>r.code),grouped.map(r=>r.code),'fixture must distinguish the two sort orders');
  for(let i=0;i<expected.length;i++){
    const cells=rows.nth(i).locator(':scope > span');
    assert.match(await cells.nth(0).innerText(),new RegExp(expected[i].code.toUpperCase()));
    assert.equal(await cells.nth(1).locator('b').innerText(),(expected[i].strong.deep*100).toFixed(1)+'%');
    assert.match(await cells.nth(1).innerText(),new RegExp(expected[i].strong.level+'风险'));
    assert.equal(await cells.nth(2).innerText(),(expected[i].strong.down*100).toFixed(1)+'%');
  }
  await page.getByText('近 5 日动量',{exact:true}).waitFor();
  assert.equal(await page.locator('.gr-stats').count(),2);
  await page.screenshot({path:join(out,'validation.png')});
  await rows.nth(2).click();
  assert.equal(await rows.nth(2).getAttribute('aria-pressed'),'true');
  await page.locator('.gr-review select').selectOption('2026-10-08');
  await page.getByText('未确认',{exact:true}).first().waitFor();
  assert.equal(await rows.count(),4);
  for(const width of [970,768,500,375,320]){
    await page.setViewportSize({width,height:960});
    const overflow=await page.locator('.gr-page').evaluate(el=>[el,...el.querySelectorAll('.gr-card')].filter(n=>n.scrollWidth>n.clientWidth+1).map(n=>n.className));
    assert.deepEqual(overflow,[],width+'px '+overflow);
  }
  await page.setViewportSize({width:1200,height:960});
  await button('风险识别').click();
  await page.getByPlaceholder('600259, 300750').fill('600259');
  await provider.selectOption('tencent');
  await button('识别风险').click();
  await rows.first().waitFor();
  assert.match(await rows.first().innerText(),/腾讯财经/);
  assert.deepEqual(calls.splice(0),['tx:min1','tx:day']);
  await page.getByText(/分组 30.06%，强势 30.03%/).waitFor();
  await page.screenshot({path:join(out,'tencent.png')});
  await provider.selectOption('klineapi');
  assert.equal(await rows.count(),0);
  await button('识别风险').click();
  await rows.first().waitFor();
  assert.deepEqual(calls.splice(0),['kl:min1','kl:day']);
  await page.getByText(/日线来自 KLineAPI/).waitFor();
  wrongFeed=true;
  await button('识别风险').click();
  await page.getByText(/已丢弃本次结果/).waitFor();
  assert.equal(await rows.count(),0);
  assert.deepEqual(calls.splice(0),['kl:min1','kl:day']);
  wrongFeed=false;
  await button('识别风险').click();
  await rows.first().waitFor();
  assert.deepEqual(calls.splice(0),['kl:min1','kl:day']);
  for(const width of [1050,861,768,500,390,375,320]){
    await page.setViewportSize({width,height:960});
    const overflow=await page.locator('.gr-page').evaluate(el=>[el,...el.querySelectorAll('.gr-card,.gr-inputs')].filter(n=>n.scrollWidth>n.clientWidth+1).map(n=>n.className));
    assert.deepEqual(overflow,[],width+'px '+overflow);
  }
  await page.setViewportSize({width:1200,height:960});
  await page.locator('input[type=date]').fill('2026-12-22');
  await provider.selectOption('tencent');
  assert.ok(await button('识别风险').isDisabled());
  await page.getByText(/腾讯财经仅支持当日分时/).waitFor();
  await provider.selectOption('auto');
  await button('识别风险').click();
  await rows.first().waitFor();
  assert.deepEqual(calls.splice(0),['kl:min1','tx:day']);
  assert.match(await rows.first().innerText(),/KLineAPI 联网/);
  await page.screenshot({path:join(out,'score.png')});
  await page.emulateMedia({colorScheme:'dark'});
  await page.setViewportSize({width:390,height:1020});
  await page.screenshot({path:join(out,'mobile.png')});
  await page.getByPlaceholder('600259, 300750').fill('123');
  await button('识别风险').click();
  await page.getByRole('alert').waitFor();
  stale=true;
  await workspace.selectOption('Other');
  await button('历史验证').waitFor();
  assert.equal(await page.getByPlaceholder('600259, 300750').inputValue(),'');
  assert.equal(await rows.count(),0);
  await page.getByPlaceholder('600259, 300750').fill('600259');
  await provider.selectOption('klineapi');
  await page.getByText(/当前后台仍是旧版/).waitFor();
  assert.ok(await button('识别风险').isDisabled());
  assert.deepEqual(calls,[]);
  stale=false;
  await button('重新检测').click();
  await page.getByText(/识别服务 1.1.1/).waitFor();
  assert.equal(await provider.inputValue(),'klineapi');
  assert.ok(await button('识别风险').isEnabled());
  oldModel=true;
  await workspace.selectOption('stockOverNight');
  await page.getByText(/当前后台仍是旧版/).waitFor();
  assert.equal(await button('识别风险').count(),0);
  oldModel=false;
  await button('重新加载').click();
  await button('风险识别').waitFor();
  oldPrimary=true;
  await workspace.selectOption('Other');
  await page.getByText(/以启用 M1 强势主模型/).waitFor();
  assert.equal(await button('识别风险').count(),0);
  oldPrimary=false;
  await button('重新加载').click();
  await button('风险识别').waitFor();
  assert.deepEqual(errors,[]);
  console.log('UI checks passed.',out);
}finally{await browser.close();}
