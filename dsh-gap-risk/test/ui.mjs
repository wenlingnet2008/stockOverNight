// Optional development acceptance test using React 18, Playwright and an isolated host adapter.
import {run} from '../lib/service.js';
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
  const errors=[];
  page.setDefaultTimeout(8000);
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
  await page.exposeFunction('analyze',async (path,method,payload)=>{
    assert.equal(path,'/api');assert.equal(method,'gapRisk/analyze');
    const request=payload.args.request;
    assert.equal(request.online,undefined);
    try{
      const root=request.sessionId==='a'?fileURLToPath(new URL('../../.overnight-hold',import.meta.url)):null;
      const fake=async(_code,_date,period)=>period==='min1'
        ?Array.from({length:229},()=>[10,10,10,10,2,2000])
        :Array.from({length:380},(_,i)=>({date:new Date(Date.parse('2026-12-21')-86400000*i).toISOString().slice(0,10),o:1000,c:1000}));
      return {ok:true,value:await run(root,request,new Date('2026-12-25T08:00:00Z'),fake)};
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
  await page.getByText(/自动联网 · 腾讯财经优先/).waitFor();
  assert.equal(await page.getByRole('checkbox').count(),0);
  assert.doesNotMatch(await page.locator('.gr-page').innerText(),/主库|备用库|补取/);
  assert.equal(await workspace.locator('option').count(),2);
  await button('历史验证').click();
  const rows=page.locator('.gr-item');
  await rows.first().waitFor();
  assert.equal(await rows.count(),9);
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
  await page.locator('input[type=date]').fill('2026-12-22');
  await button('识别风险').click();
  await rows.first().waitFor();
  assert.match(await rows.first().innerText(),/KLineAPI 联网/);
  await page.screenshot({path:join(out,'score.png')});
  await page.emulateMedia({colorScheme:'dark'});
  await page.setViewportSize({width:390,height:1020});
  await page.screenshot({path:join(out,'mobile.png')});
  await page.getByPlaceholder('600259, 300750').fill('123');
  await button('识别风险').click();
  await page.getByRole('alert').waitFor();
  await workspace.selectOption('Other');
  await button('历史验证').waitFor();
  assert.equal(await page.getByPlaceholder('600259, 300750').inputValue(),'');
  assert.equal(await rows.count(),0);
  assert.deepEqual(errors,[]);
  console.log('UI checks passed.',out);
}finally{await browser.close();}
