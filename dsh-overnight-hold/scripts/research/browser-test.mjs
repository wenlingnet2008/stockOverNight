// Render an already-generated offline dashboard only. No remote requests.
import {fileURLToPath,pathToFileURL} from 'node:url';
import {join} from 'node:path';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const root=fileURLToPath(new URL('../../../',import.meta.url));
const dest=join(root,process.argv.includes('--pilot')?'.overnight-hold/klineapi-1m-2026H2/test':'outputs/replay-1m-2026H2-tail15');
const summary=JSON.parse(readFileSync(join(dest,'summary.json')));
const {chromium}=await import('playwright').catch(()=>import(process.env.HOME+'/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright/index.mjs'));
const browser=await chromium.launch({headless:true,executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',args:['--disable-background-networking']});
try{
 const page=await browser.newPage({viewport:{width:1440,height:1000}}),errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/*',r=>r.request().url().startsWith('file:')?r.continue():r.abort());
 await page.goto(pathToFileURL(join(dest,'回测图表.html')).href);
 assert.deepEqual(errors,[]);
 const text=sel=>page.locator(sel).innerText();
 const count=sel=>page.locator(sel).count();
 assert.ok((await text('#metrics')).includes((100*summary.stages[0].total).toFixed(2)+'%'));
 assert.equal(await count('#matrix tbody tr'),8);
 assert.equal(await count('#bins tbody tr'),8);
 assert.equal(await count('#date option'),summary.cover.days);
 assert.equal(await count('#orders tbody tr'),summary.stages[0].n);
 assert.ok(await count('#curve svg path')>=2);
 for(const [i,v] of summary.stages.entries()){
   if(!v.days)continue;
   await page.locator('#period button').nth(i).click();
   assert.ok((await text('#range')).startsWith(v.days+' 个'));
   assert.equal(await count('#orders tbody tr'),v.n);
   for(const name of Object.keys(v.bench))await page.locator('#index').selectOption(name);
   assert.doesNotMatch(await text('body'),/NaN|undefined|Infinity/);
 }
 await page.locator('#period button').first().click();
 await page.locator('#index').selectOption('沪深300');
 await page.locator('#status').selectOption('flat');
 assert.equal(await count('#date option'),summary.stages[0].flat);
 await page.locator('#status').selectOption('missing');
 assert.equal(await count('#date option'),summary.cover.days-summary.cover.matched);
 await page.locator('#status').selectOption('all');
 await page.locator('#search').fill('无匹配记录');
 assert.equal(await count('#orders tbody tr'),0);
 await page.locator('#search').fill('');
 for(const k of Object.keys(summary.factors))await page.locator('#factor').selectOption(k);
 for(const name of await page.locator('#param option').allTextContents()){
   await page.locator('#param').selectOption(name);
   assert.ok(await count('#grid tbody tr'));
 }
 await page.reload();
 for(const [w,h,kind] of [[1440,1100,'桌面'],[390,900,'手机'],[360,820,'']]){
   await page.setViewportSize({width:w,height:h});
   await page.waitForFunction(()=>document.querySelector('#curve svg').viewBox.baseVal.width===document.querySelector('#curve').clientWidth);
   const widths=await page.locator('body').evaluate(el=>[el.scrollWidth,innerWidth]);
   assert.ok(widths[0]<=widths[1],widths.join(' / '));
   assert.doesNotMatch(await page.locator('main').innerHTML(),/NaN|undefined|Infinity/);
   if(kind)await page.screenshot({path:join(dest,'回测图表-'+kind+'.png'),fullPage:true});
 }
 assert.deepEqual(errors,[]);
 console.log('报告验收通过，日期范围、基准、调权、参数、盈亏筛选、股票检索、1440 / 390 / 360 像素布局');
}finally{await browser.close()}
