/** Optional browser acceptance test against the isolated preview, never a live workspace. */
import assert from 'node:assert/strict';
import {mkdtempSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE??'playwright');
const browser=await chromium.launch({headless:true,...(process.env.BROWSER_EXECUTABLE_PATH?{executablePath:process.env.BROWSER_EXECUTABLE_PATH}:{})});
const output=process.env.UI_SCREENSHOT_DIR??mkdtempSync(join(tmpdir(),'overnight-ui-'));
const page=await browser.newPage({viewport:{width:1440,height:1100}}),errors=[];
page.on('pageerror',(e)=>errors.push(e.message));
const tab=(label)=>page.getByRole('tab',{name:label,exact:true});
const nav=async(label)=>{await page.getByRole('tab',{name:new RegExp('^'+label)}).first().click();await page.getByRole('heading',{name:label,exact:true}).first().waitFor();};
const body=()=>page.locator('body').innerText();
try{
 await page.goto('http://127.0.0.1:8767');await page.locator('.wb-pick').first().waitFor();
 assert.equal(await page.locator('.wb-pick').count(),3);
 assert.equal(await tab('次日执行').getAttribute('aria-selected'),'true');
 for(const width of [1440,1024,768]){
  await page.setViewportSize({width,height:1100});
  const layout=await page.locator('.wb-metrics').evaluate((el)=>({columns:getComputedStyle(el).gridTemplateColumns.split(' ').length,overflow:document.querySelector('.oh-page').scrollWidth>document.querySelector('.oh-page').clientWidth}));
  assert.equal(layout.columns,width===768?2:4);assert.equal(layout.overflow,false);
  await page.screenshot({path:join(output,`today-${width}.png`),fullPage:true});
 }
 await page.setViewportSize({width:1440,height:1100});await nav('尾盘选股');
 assert.equal(await page.locator('.wb-table tbody tr').count(),10);
 await page.getByRole('searchbox').fill('300010');assert.equal(await page.locator('.wb-table tbody tr').count(),1);assert.ok((await body()).includes('样例通信'));await page.getByRole('searchbox').fill('');
 for(const i of [0,1,2])await page.locator('tbody input[type=checkbox]').nth(i).check();
 assert.equal(await page.locator('tbody input[type=checkbox]').nth(3).isDisabled(),true);
 await page.getByRole('button',{name:/对比已选/}).click();await page.getByRole('dialog').waitFor();assert.ok((await page.getByRole('dialog').innerText()).includes('候选并排对比'));
 await page.screenshot({path:join(output,'candidate-compare.png')});await page.getByRole('button',{name:'关闭',exact:true}).click();
 await page.locator('tbody tr').first().click();await page.locator('#wb-stock-detail svg').waitFor();await tab('日 K · MA5/10/20').click();await page.locator('#wb-stock-detail svg rect').first().waitFor();
 await page.screenshot({path:join(output,'stock-detail.png')});await page.getByRole('button',{name:'关闭',exact:true}).click();
 await nav('建仓计划');assert.ok((await body()).includes('策略测算计划'));assert.ok((await body()).includes('实际可执行状态'));await page.screenshot({path:join(output,'build-plan.png'),fullPage:true});
 await page.getByRole('button',{name:'准备模拟买入',exact:true}).first().click();await page.locator('#oh-order-shares').fill('150');await page.getByRole('button',{name:'获取报价并复核',exact:true}).click();assert.ok((await page.getByRole('dialog').innerText()).includes('100 股整手'));
 await page.locator('#oh-order-shares').fill('100');await page.getByRole('button',{name:'获取报价并复核',exact:true}).click();await page.getByRole('button',{name:'确认模拟买入',exact:true}).waitFor();assert.ok((await page.getByRole('dialog').innerText()).includes('报价剩余'));
 await page.screenshot({path:join(output,'order-review.png')});await page.getByRole('button',{name:'确认模拟买入',exact:true}).click();await page.getByRole('heading',{name:'模拟成交回执',exact:true}).waitFor();await page.getByRole('button',{name:'完成',exact:true}).click();
 await nav('持仓与订单');assert.ok((await body()).includes('T+1 不可卖'));await page.getByRole('button',{name:'更新估值',exact:true}).click();await page.getByRole('button',{name:'更新估值',exact:true}).waitFor();await page.screenshot({path:join(output,'positions.png'),fullPage:true});
 await page.getByRole('tab',{name:/^模拟订单/}).click();await page.getByRole('button',{name:'查看回执',exact:true}).first().click();await page.locator('#wb-order-detail').waitFor();await page.getByRole('heading',{name:'订单状态记录'}).waitFor();await page.getByRole('button',{name:'关闭',exact:true}).click();
 await nav('复盘与历史');const historicalRow=page.locator('tbody tr').filter({hasText:'2026-12-10'}).first();await historicalRow.getByRole('button',{name:'查看详情',exact:true}).click();await page.getByText('正在查看历史推荐批次').waitFor();
 await page.getByRole('button',{name:'查看八步评分',exact:true}).first().click();await page.getByRole('heading',{name:'未保存当时图表数据',exact:true}).waitFor();await page.getByRole('button',{name:'关闭',exact:true}).click();await page.getByRole('button',{name:'返回最新',exact:true}).click();
 await tab('成交盈亏').click();assert.ok((await body()).includes('累计收益率'));await tab('估值历史').click();await page.locator('.wb-chart').waitFor();await page.screenshot({path:join(output,'review-history.png'),fullPage:true});
 await nav('策略设置');await page.locator('#oh-plan\\.forceExitTime').fill('99:00');await page.getByRole('button',{name:'保存设置',exact:true}).click();assert.ok((await body()).includes('参数无效'));await page.getByRole('button',{name:'放弃修改',exact:true}).click();
 await page.locator('#oh-params\\.pct_min').fill('3.1');await nav('今日工作台');await nav('策略设置');assert.equal(await page.locator('#oh-params\\.pct_min').inputValue(),'3.1');await page.getByRole('button',{name:'保存设置',exact:true}).click();await page.getByText('已保存',{exact:true}).waitFor();await page.screenshot({path:join(output,'strategy-settings.png'),fullPage:true});
 // Error states use intercepted preview RPCs, with the real workbench and SQLite backend retained.
 await nav('尾盘选股');
 let releaseScan;const scanGate=new Promise(resolve=>{releaseScan=resolve});
 const scanning=async(route)=>{const payload=route.request().postDataJSON();if(payload.method!=='generateRecommendations')return route.continue();await scanGate;await route.fulfill({json:{ok:false,error:{message:'扫描接口失败：样例额度限制'}}});};
 await page.route('**/preview-api',scanning);await page.getByRole('button',{name:'生成最新推荐',exact:true}).click();await page.getByText('操作处理中，扫描完成后会刷新推荐与计划…').waitFor();releaseScan();await page.getByText('扫描接口失败：样例额度限制',{exact:true}).waitFor();await page.unroute('**/preview-api',scanning);
 await nav('持仓与订单');await tab('当前持仓').click();
 const partial=async(route)=>{const payload=route.request().postDataJSON();if(payload.method!=='refreshPnl')return route.continue();await route.fulfill({json:{ok:true,value:{warnings:['部分股票估值失败'],failedCodes:['300002'],positionQuotes:[]}}});};
 await page.route('**/preview-api',partial);await page.getByRole('button',{name:'更新估值',exact:true}).click();await page.getByText('旧快照',{exact:true}).waitFor();await page.unroute('**/preview-api',partial);
 await nav('策略设置');await page.locator('#oh-params\\.pct_min').fill('3.3');
 const conflict=async(route)=>{const payload=route.request().postDataJSON();if(payload.method!=='configure')return route.continue();await route.fulfill({json:{ok:true,value:{accepted:false}}});};
 await page.route('**/preview-api',conflict);await page.getByRole('button',{name:'保存设置',exact:true}).click();await page.getByText('保存冲突或配置只读：请放弃修改后重新编辑。',{exact:true}).waitFor();await page.unroute('**/preview-api',conflict);await page.getByRole('button',{name:'放弃修改',exact:true}).click();
 await nav('建仓计划');const candidateRow=page.locator('tbody tr').filter({hasText:'300003'});await candidateRow.getByRole('button',{name:'准备模拟买入',exact:true}).click();await page.locator('#oh-order-shares').fill('100');
 const insufficient=async(route)=>{const payload=route.request().postDataJSON();if(payload.method!=='prepareOrder')return route.continue();await route.fulfill({json:{ok:false,error:{message:'模拟现金不足或会突破现金缓冲'}}});};
 await page.route('**/preview-api',insufficient);await page.getByRole('button',{name:'获取报价并复核',exact:true}).click();await page.getByText('模拟现金不足或会突破现金缓冲',{exact:true}).first().waitFor();await page.unroute('**/preview-api',insufficient);
 const expired=async(route)=>{const payload=route.request().postDataJSON();if(payload.method!=='prepareOrder')return route.continue();const response=await route.fetch();const value=await response.json();value.value.order.expiresAt=new Date(Date.now()-1000).toISOString();await route.fulfill({json:value});};
 await page.route('**/preview-api',expired);await page.getByRole('button',{name:'获取报价并复核',exact:true}).click();await page.getByText('报价已过期或跨日，请重新报价并复核。',{exact:true}).waitFor();assert.equal(await page.getByRole('button',{name:'确认模拟买入',exact:true}).isDisabled(),true);await page.getByRole('button',{name:'取消该订单',exact:true}).click();await page.unroute('**/preview-api',expired);
 await nav('今日工作台');await page.locator('#oh-workspace').selectOption('');await page.getByRole('heading',{name:'未选择工作区',exact:true}).waitFor();assert.equal(await page.locator('.wb-pick').count(),0);
 assert.deepEqual(errors,[]);console.log('workbench-browser.test.mjs: 1440/1024/768px、三只对比、分时/K线、整手校验、确认回执、T+1、历史归档、设置草稿与空工作区通过');console.log('Screenshots: '+output);
}catch(error){console.error((await body()).slice(-5000));console.error('page errors:',errors);await page.screenshot({path:join(output,'failure.png'),fullPage:true});throw error;}finally{await browser.close();}
