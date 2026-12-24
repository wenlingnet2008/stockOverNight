import assert from "node:assert/strict";
import { ENDPOINTS, MarketDataError, fetchQuotes, fetchBoardSnapshot, fetchKline, fetchMinutes, parseQuoteText, parseKline, parseMinutes, quoteToStock, screenLive } from "../lib/market.js";
import { DEFAULT_PARAMS } from "../lib/engine.js";
import {preloadStudyHistory} from "../lib/market-tencent.js";
import { buildSignedRequest } from "../lib/tencent-signed.js";
import { quoteRecord, marketFetch, tradeDate } from "./fixtures/strategy-data.mjs";
const code = "sz300001", text = quoteRecord(code);
const fields = parseQuoteText(text, [code])[code], stock = quoteToStock(code, fields);
assert.equal(stock.float_mv, 100e8); assert.equal(stock.amount, 20000 * 1e4); assert.equal(stock.volume, 10000); assert.equal(stock.buy_ratio, 1.6);
assert.ok(Math.abs(stock.amplitude - (20.1 - 19.3) / 19.2 * 100) < 1e-8);
assert.throws(() => parseQuoteText("", [code]), /空内容/); assert.throws(() => parseQuoteText('v_sz300001="1~bad";', [code]), /字段不足/);
assert.throws(() => parseQuoteText('v_sz300001="broken;', [code]), /不完整/);
assert.deepEqual(parseQuoteText('v_pv_none_match="1";', [code]), {});
assert.deepEqual(parseQuoteText('v_sz300001="";', [code]), {});
assert.equal(Object.keys(parseQuoteText(text + '\nv_sz300002="";', [code])).length, 1);
const none = await fetchQuotes([code], { fetch: async () => ({ ok: true, arrayBuffer: async () => new TextEncoder().encode('v_pv_none_match="1";').buffer }) });
assert.equal(none.diagnostics.successful_batches, 1); assert.equal(none.diagnostics.retrieved_codes, 0);
// GBK中文名与指数代码在请求层正确解析。
const before = new TextEncoder().encode(text.split("Sample")[0]), after = new TextEncoder().encode(text.split("Sample")[1]);
const bytes = new Uint8Array([...before, 0xb2, 0xe2, 0xca, 0xd4, ...after]);
assert.equal((await fetchQuotes([code], { fetch: async () => ({ ok: true, arrayBuffer: async () => bytes.buffer }) })).quotes[code][1], "测试");
const fetch = marketFetch();
const snapshot = await fetchBoardSnapshot("cyb", { codes: [code], fetch }); assert.equal(snapshot.stocks.length, 1);
let calls = 0;
const recovered = await fetchQuotes([code], { retryDelayMs: 0, fetch: async (url) => ++calls === 1 ? { ok: false, status: 429 } : fetch(url) });
assert.equal(calls, 2); assert.equal(recovered.diagnostics.retry_count, 1);
// 501 只跳过当前批次，后续快照、日 K 和分时继续按正常间隔发出。
const starts = [], paced = { batchSize: 1, fetch: async (url) => {
  starts.push(performance.now());
  return starts.length === 1 ? { ok: false, status: 501 } : fetch(url);
} };
const [skipped] = await Promise.all([fetchQuotes([code, "sz300002"], paced), fetchKline(code, paced), fetchMinutes(code, paced)]);
assert.equal(skipped.diagnostics.retry_count, 0);
assert.equal(skipped.diagnostics.failures[0].attempts, 1);
assert.match(skipped.diagnostics.failures[0].error, /HTTP 501/);
assert.ok(skipped.quotes.sz300002);
assert.equal(starts.length, 4);
assert.ok(starts[1] - starts[0] < 1500, "501 不应触发 2 秒暂停");
for (let i = 1; i < starts.length; i++) assert.ok(starts[i] - starts[i - 1] >= 140, "并发请求应错开发出");
// 自定义间隔作用于并发调用与重试，运行中的后续请求可改用新间隔。
const customStarts = [], customOptions = { requestIntervalMs: 40, retryDelayMs: 0, fetch: async url => {
  customStarts.push(performance.now());
  return customStarts.length === 1 ? {ok:false,status:503} : fetch(url);
} };
await Promise.all([fetchQuotes([code],customOptions),fetchKline(code,customOptions),fetchMinutes(code,customOptions)]);
assert.equal(customStarts.length,4);
for(let i=1;i<customStarts.length;i++) assert.ok(customStarts[i]-customStarts[i-1]>=35,"自定义间隔含重试并共享队列");
const beforeChange=performance.now();
await fetchQuotes([code],{requestIntervalMs:300,fetch});
assert.ok(performance.now()-beforeChange>=280,"调大间隔后首条请求也应等待新间隔");
const afterChange=performance.now();
await fetchQuotes([code],{requestIntervalMs:0,fetch});
assert.ok(performance.now()-afterChange<200,"调小间隔后不保留上一条请求的旧间隔");
let invalidCalls=0;
for(const requestIntervalMs of [-1,0.5,60001,NaN,Infinity])
  await assert.rejects(()=>fetchQuotes([code],{requestIntervalMs,fetch:async()=>{invalidCalls++;}}),/请求间隔/);
assert.equal(invalidCalls,0,"无效间隔不得发起请求或破坏共享队列");
const cooldownStarts=[];
await fetchQuotes([code],{requestIntervalMs:0,retryDelayMs:0,fetch:async url=>{
  cooldownStarts.push(performance.now());
  return cooldownStarts.length===1?{ok:false,status:429}:fetch(url);
}});
assert.ok(cooldownStarts[1]-cooldownStarts[0]>=1950,"0ms 间隔仍遵守 429 冷却");
const partial = await fetchQuotes([code, "sz300002"], { batchSize: 1, retries: 0, fetch: async (url) => String(url).endsWith("sz300002") ? { ok: false, status: 503 } : fetch(url) });
assert.equal(partial.diagnostics.failed_batches, 1); assert.equal(partial.diagnostics.partial, true);
await assert.rejects(() => fetchQuotes([code], { retries: 0, fetch: async () => ({ ok: false, status: 403 }) }), /全部 1 个批次失败/);
assert.deepEqual(parseKline({ data: { [code]: { qfqday: [["2026-12-01", "19", "20", "21", "18", "1000"]] } } }, code)[0], { date: "2026-12-01", open: 19, close: 20, high: 21, low: 18, volume: 1000 });
// 腾讯新接口优先；两端返回结构归一后保持证券、条数和复权口径。
const firstSix = ["2026-12-11", "36.860", "44.150", "44.150", "36.860", "46015.000"];
const extended = ["2026-12-11", "36.86", "44.15", "44.15", "36.86", "46015.00", {}, "27.27", "19483.32", ""];
const payload = (key, rows) => ({ code: 0, data: { [code]: { [key]: rows } } });
const success = data => ({ ok: true, json: async () => data, text: async () => JSON.stringify(data) });
const proxy = (key, rows, name) => ({ ok: true, text: async () => name + "=" + JSON.stringify(payload(key, rows)) + ";" });
const endpoints = [], switches = [];
const direct = await fetchKline(code, { count: 320, klineFallbacks:switches, fetch: async url => {
  endpoints.push(url); return proxy("qfqday", [extended], "kline_dayqfq");
} });
assert.deepEqual(endpoints, [ENDPOINTS.kline + "?_var=kline_dayqfq&param=sz300001,day,,,320,qfq"]);
assert.deepEqual(direct,parseKline(payload("qfqday",[firstSix]),code));
assert.deepEqual(switches,[],"优选接口成功不应报告切换或主接口异常");
const thsBar = (adj="01") => new Response("quotebridge_v6_line_hs_300001_"+adj+"_last600("+JSON.stringify({
  data:"20261211,36.86,44.15,36.86,44.15,4601500,194833200,27.27,,0,0"
})+");");
const thsDirect = [{...direct[0],source:"ths"}];
const fallbackCalls=[];
const recoveredBars = await fetchKline(code, { count: 320, klineFallbacks:switches, fetch: async url => {
  fallbackCalls.push(url);
  return url.startsWith(ENDPOINTS.kline) ? { ok: false, status: 503 } : thsBar();
} });
assert.deepEqual(recoveredBars,thsDirect);
assert.deepEqual(fallbackCalls,[endpoints[0],"https://d.10jqka.com.cn/v6/line/hs_300001/01/last600.js"]);
assert.deepEqual(switches,[{code,adjustment:"qfq",from:"tencent",to:"ths",reason:"行情接口 HTTP 503",retries:0}]);
const rawCalls=[];
const raw = await fetchKline(code, { adjustment: "raw", count: 26, retries: 0, fetch: async url => {
  rawCalls.push(url);
  return proxy("day", [extended, ["2026-06-30",33.3,32.29,33.3,31.86,5433,{ cqr: "2026-06-30" }]], "kline_day");
} });
assert.deepEqual(rawCalls,[ENDPOINTS.kline+"?_var=kline_day&param=sz300001,day,,,26,"]);
assert.equal(raw[0].corporateAction,true);
assert.deepEqual(raw[1],direct[0]);
const attempts=[];
await assert.rejects(fetchKline(code,{retryDelayMs:0,fetch:async url=>{
  attempts.push(new URL(url).host);return {ok:false,status:503};
}}),/腾讯接口失败.*503.*同花顺接口失败.*503/);
assert.deepEqual(attempts,["proxy.finance.qq.com","d.10jqka.com.cn","d.10jqka.com.cn"]);
for(const problem of [
  async()=>{throw new DOMException("timeout","TimeoutError");},
  async()=>({ok:true,text:async()=>"<html>"}),
  async()=>success({code:1,data:{}}),
  async()=>success(payload("qfqday",[["invalid",0,0,0,0,0]])),
]){
  const sequence=[];
  const bars=await fetchKline(code,{fetch:async url=>{
    sequence.push(new URL(url).host);
    return url.startsWith(ENDPOINTS.kline)?problem():thsBar();
  }});
  assert.deepEqual(sequence,["proxy.finance.qq.com","d.10jqka.com.cn"]);
  assert.deepEqual(bars,thsDirect);
}
await assert.rejects(fetchKline(code,{retries:0,adjustment:"raw",fetch:async()=>success(payload("qfqday",[extended]))}),/腾讯接口失败.*缺少不复权.*同花顺接口失败.*回调不匹配/);
await assert.rejects(fetchKline(code,{retries:0,fetch:async url=>url.startsWith(ENDPOINTS.kline)
  ?{ok:true,text:async()=>"other_variable="+JSON.stringify(payload("qfqday",[extended]))}:{ok:false,status:503}
}),/腾讯接口失败.*非 JSON.*同花顺接口失败.*503/);
const rawFallbacks=[];
const recoveredRaw=await fetchKline(code,{adjustment:"raw",count:26,retries:0,klineFallbacks:rawFallbacks,fetch:async url=>
  url.startsWith(ENDPOINTS.kline)?{ok:false,status:501}:thsBar("00")});
assert.deepEqual(recoveredRaw,thsDirect);
assert.equal(rawFallbacks[0].adjustment,"raw");
const mins = parseMinutes({ data: { [code]: { data: { date: "20261210", data: ["0930 20 100 200000", "0931 21 200 410000"] } } } }, code);
assert.equal(mins.points[0].avg, 20); assert.equal(mins.points[1].avg, 20.5); assert.equal(mins.avg_estimated, false);
const fallback = parseMinutes({ data: { [code]: { data: { date: "20261210", data: ["0930 20 100", "0931 21 200"] } } } }, code);
assert.equal(fallback.points[1].avg, 20.5); assert.equal(fallback.avg_estimated, true);
assert.throws(() => parseMinutes({}, code), /分时响应格式异常/);
// 个股和指数分时都优先腾讯新接口，首次失败切换到同花顺。
const minuteRequests = [];
const minuteNode = { date: "20261210", data: ["0930 20 100 200000", "0931 21 200 410000"] };
const primary501 = { ok: false, status: 501 };
const signedMinutes = (stockCode, date, pointList) => ({
  code: 0, data: { stockCode, fs: { fsType: "d1", fsList: [{ date, pointList }] } },
});
const signedPoints = [
  { tm: "0930", pix: "20", vol: "100", amt: "200000" },
  { tm: "0931", pix: "21", vol: "200", amt: "410000" },
];
const minuteResult = await fetchMinutes("688256", { retries: 0, fetch: async (url, init) => {
  minuteRequests.push({ url, headers: init.headers });
  return success(signedMinutes("sh688256", minuteNode.date, signedPoints));
} });
assert.deepEqual(minuteResult, mins);
assert.equal(minuteRequests.length, 1);
const signedUrl = new URL(minuteRequests[0].url);
assert.equal(signedUrl.origin + signedUrl.pathname, ENDPOINTS.minutes);
const signedTime = signedUrl.searchParams.get("t");
assert.match(signedTime, /^\d{13}$/);
const expectedRequest = buildSignedRequest({ app: "wzq", code: "sh688256", "fs.type": "d1", needDataType: "fs,qt", t: signedTime });
assert.deepEqual(minuteRequests[0], { url: expectedRequest.url, headers: expectedRequest.headers });
// 线上样本摘录。直接查询保留盘后点，选股仅取普通交易时段。
const maotai = signedMinutes("sh600519", "20261214", [
  { tm: "0930", pix: "1535.00", vol: "379", amt: "58176500.00" },
  { tm: "0931", pix: "1547.50", vol: "1672", amt: "257076516.63" },
  { tm: "1130", pix: "1548.00", vol: "17143", amt: "2646459966.46" },
  { tm: "1300", pix: "1548.00", vol: "17143", amt: "2646459966.46" },
  { tm: "1500", pix: "1539.80", vol: "27609", amt: "4262716553.57" },
  { tm: "1530", pix: "1539.80", vol: "27623", amt: "4264872273.49" },
]);
const sampleMinutes = await fetchMinutes("sh600519", { fetch: async()=>success(maotai) });
assert.equal(sampleMinutes.date, "20261214");
assert.equal(sampleMinutes.avg_estimated, false);
assert.equal(sampleMinutes.points.length, 6);
assert.deepEqual(sampleMinutes.points[0], { time: "0930", price: 1535, cum_vol: 379, avg: 1535 });
assert.ok(Math.abs(sampleMinutes.points[1].avg - 257076516.63 / 167200) < 1e-9);
assert.equal(sampleMinutes.points[3].cum_vol, 17143);
assert.equal(sampleMinutes.points.at(-1).cum_vol, 27623);
assert.equal((await fetchMinutes("sh600519",{regularSessionOnly:true,fetch:async()=>success(maotai)})).points.length,5);
const primaryOnly = [],minuteSwitches=[];
assert.deepEqual(await fetchMinutes(code, { retryDelayMs: 0,minuteFallbacks:minuteSwitches,fetch: async url => {
  primaryOnly.push(new URL(url).origin+new URL(url).pathname);
  return primaryOnly.length<3?{ok:false,status:503}:new Response('quotebridge_v6_time_hs_300001_last({"hs_300001":{"date":"20261210","data":"0930,20,200000,20,10000;0931,21,210000,20.5,10000"}})');

} }), {...mins,source:"ths"});
const thsTime = "https://d.10jqka.com.cn/v6/time/hs_300001/last.js";
assert.deepEqual(primaryOnly,[ENDPOINTS.minutes,thsTime,thsTime]);
assert.deepEqual(minuteSwitches,[{code,from:"tencent",to:"ths",reason:"行情接口 HTTP 503",retries:1}]);
const recordedTime = (code, data) => new Response("quotebridge_v6_time_hs_"+code+"_last("+JSON.stringify({
  ["hs_"+code]:{date:"20261221",data}
})+")");
const sample = "1130,67.42,1114770,63.553,16500;1300,67.39,3468930,63.567,51500;1301,67.39,3468930,63.567,51500;1500,66.55,12251860,64.052,184100;1505,66.55,66550,64.052,1000;1530,66.55,898425,64.052,13500";
const outage = async url => url.startsWith(ENDPOINTS.minutes) ? primary501 : recordedTime("301218",sample);
const replay = await fetchMinutes("301218",{fetch:outage});
assert.deepEqual(replay.points.map(p=>p.cum_vol),[165,165,680,2521,2531,2656]);
assert.equal(replay.points[1].price,67.42);
assert.equal((await fetchMinutes("301218",{fetch:outage,regularSessionOnly:true})).points.at(-1).time,"1500");
await assert.rejects(fetchMinutes("301218",{fetch:outage,tradeDate:"20261222"}),/日期.*不一致/);
await assert.rejects(fetchMinutes("301219",{fetch:outage,retries:0}),/回调不匹配/);
const star = await fetchMinutes("688256",{fetch:async url=>url.startsWith(ENDPOINTS.minutes)?primary501:
  recordedTime("688256","0930,940.00,18372300,940.000,19545")});
assert.equal(star.points[0].cum_vol,19545);
const legacyRequests = [];
assert.deepEqual(await fetchMinutes(code, { backup: true, fetch: async url => {
  legacyRequests.push(new URL(url).origin+new URL(url).pathname);
  return success(signedMinutes(code,minuteNode.date,signedPoints));
} }), mins);
assert.deepEqual(legacyRequests,[ENDPOINTS.minutes]);
for(const [response,reason] of [
  [primary501,/腾讯接口失败.*501.*同花顺接口失败.*501/],
  [success({code:17}),/腾讯接口失败.*code=17.*同花顺接口失败.*501/],
  [success(maotai),/腾讯接口失败.*证券代码不匹配.*同花顺接口失败/],
  [success({data:{fs:{fsList:[]}}}),/腾讯接口失败.*分时响应格式异常.*同花顺接口失败/],
  [success(signedMinutes(code,minuteNode.date,[{}])),/腾讯接口失败.*无有效记录.*同花顺接口失败/],
  [{ok:true,json:async()=>{throw new SyntaxError();}},/腾讯接口失败.*非 JSON.*同花顺接口失败/],
]){
  let count=0;
  await assert.rejects(fetchMinutes(code,{retries:0,fetch:async()=>++count===1?response:primary501}),reason);
  assert.equal(count,2);
}
const params = { ...DEFAULT_PARAMS, market: { provider: "tencent" }, topN: 3, capital: 100000, cashBufferPct: 20, maxPositionPct: 35 };
const live = await screenLive(params, { fetch, codes: [code], tradeDate, retries: 0 });
assert.equal(live.top[0].score, 100); assert.equal(live.market.indexes[0].code, "sz399006"); assert.equal(live.quoteSnapshot.length, 1);
{
  const NativeDate=Date;
  let clock=tradeDate+"T06:33:02.000Z";
  globalThis.Date=class extends NativeDate { constructor(...args){super(...(args.length?args:[clock]));} };
  try {
    const delayed=await screenLive(params,{codes:[code],tradeDate,retries:0,fetch:url=>{
      if(!url.startsWith(ENDPOINTS.quotes)) clock=tradeDate+"T06:33:33.955Z";
      return fetch(url);
    }});
    assert.equal(delayed.market.snapshot_received_at,tradeDate+"T06:33:02.000Z");
    assert.equal(delayed.generatedAt,tradeDate+"T06:33:33.955Z");
    assert.equal(delayed.market.quote_time,"20261210143300","接收时间不得替换源行情时间");
    assert.deepEqual(delayed.top,live.top,"记录取数时点不得改变评分和原始快照");
  } finally { globalThis.Date=NativeDate; }
}
assert.equal(live.market.kline_fallbacks.length, 0);
const studyHistory=await preloadStudyHistory(params,tradeDate,{codes:[code],fetch,retries:0});
assert.ok(studyHistory.byCode.get(code).raw.length>0);
const refresh=[];
const cached=await screenLive(params,{studyHistory,codes:[code],tradeDate,retries:0,fetch:url=>{refresh.push(url);return fetch(url);}});
assert.deepEqual(cached.top,live.top);
assert.ok(refresh.some(u=>u.endsWith("q="+code))&&refresh.some(u=>u.startsWith(ENDPOINTS.minutes))&&!refresh.some(u=>u.includes("fqkline")));
assert.equal(cached.evidence.study.pool[0].score,cached.top[0].score);
assert.deepEqual(live.market.minute_fallbacks, []);
const minuteLive=await screenLive(params,{codes:[code],tradeDate,retries:0,fetch:async url=>{
  if(!url.startsWith(ENDPOINTS.minutes))return fetch(url);
  const value=await (await fetch(url)).json();
  value.data.fs.fsList[0].pointList.push({tm:"1530",pix:"20.05",vol:"10000",amt:"19500000"});
  return success(value);
}});
assert.deepEqual(minuteLive.top,live.top);
assert.deepEqual(minuteLive.market.minute_fallbacks,[]);
assert.deepEqual(minuteLive.market.kline_fallbacks,[]);
assert.ok(!minuteLive.warnings.some(w=>w.includes("备用接口")||w.includes("主接口")));
const primaryLive=await screenLive(params,{codes:[code],tradeDate,retries:0,fetch:async url=>
  url.startsWith(ENDPOINTS.kline)||url.startsWith(ENDPOINTS.minutes)?{ok:false,status:503}:fetch(url)});
assert.equal(primaryLive.top[0].score,live.top[0].score);
assert.deepEqual(primaryLive.top[0].kline_tail,live.top[0].kline_tail);
assert.deepEqual(primaryLive.top[0].minute_summary,live.top[0].minute_summary);
assert.equal(primaryLive.top[0].factors.limit_up_gene.checkedDays,0);
assert.ok(primaryLive.warnings.some(w=>w.includes("除权事件")));
assert.equal(primaryLive.source,"腾讯财经 + 同花顺");
assert.equal(primaryLive.market.kline_fallbacks.length,2);
assert.deepEqual(primaryLive.market.minute_fallbacks.map(item=>item.code),["sz399006",code]);
assert.ok(primaryLive.market.kline_fallbacks.every(item=>item.from==="tencent"&&item.to==="ths"));
assert.ok(primaryLive.warnings.some(w=>w.includes("切换同花顺补齐 2 个请求")));
const preferredCalls=[];
await screenLive(params,{codes:[code],tradeDate,retries:0,fetch:url=>{preferredCalls.push(url);return fetch(url);}});
assert.ok(preferredCalls.some(u=>u.startsWith(ENDPOINTS.kline)));
assert.ok(preferredCalls.some(u=>u.startsWith(ENDPOINTS.minutes)));
assert.ok(preferredCalls.every(u=>new URL(u).hostname!=="d.10jqka.com.cn"),"腾讯成功时不请求同花顺");
const noKline = await screenLive({ ...params, params: { ...params.params, s6_required: true } }, { codes: [code], tradeDate, retries: 0,
  fetch: async (url) => (String(url).includes("fqkline") || String(url).includes("/v6/line/")) ? { ok: false, status: 503 } : fetch(url) });
assert.equal(noKline.top.length, 0); assert.ok(noKline.warnings.some((w) => w.includes("HTTP 503"))); assert.ok(noKline.rejected[0].reasons.some((r) => r.includes("⑥")));
const livePartial = await screenLive(params, { codes: [code, "sz300002"], tradeDate, retries: 0, batchSize: 1,
  fetch: async (url) => String(url).endsWith("q=sz300002") ? { ok: false, status: 503 } : fetch(url) });
assert.ok(livePartial.warnings.some((w) => w.includes("行情不完整")));
const autoDate = await screenLive(params, { fetch, codes: [code], retries: 0 }); assert.equal(autoDate.tradeDate, tradeDate);
console.log("market.test.mjs: GBK/单位、腾讯响应、重试、部分失败与自动八步筛选通过");
