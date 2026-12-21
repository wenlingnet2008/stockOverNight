import {localTime} from "./risk.js";
import {isTradingDay} from "./trading-calendar.js";
import {cutMinutes} from "./archive.js";
import {readJson} from "./store.js";
import {join} from "node:path";
/** 推荐后验验证（Signal Audit）：用真实 T+1 日K 回填历史推荐表现并做分数段/步骤/市场情绪因子归因。 */
import { STEP_NAMES, normDate, round, shanghaiDate } from "./strategy.js";
import { mapLimit } from "./market-tencent.js";

const isoDate = (raw) => {
  const d = normDate(raw);
  return d.length === 8 ? `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6)}` : String(raw ?? "");
};

/** 定位推荐交易日之后紧邻的下一交易日（自动跳过周末与节假日）。 */
export function findNextBar(bars, tradeDate) {
  const target = normDate(tradeDate);
  if (!target || !Array.isArray(bars)) return null;
  const sorted = bars
    .map((b) => ({ ...b, _d: normDate(b.date) }))
    .filter((b) => b._d.length === 8 && b._d > target && Number(b.close) > 0)
    .sort((a, b) => a._d.localeCompare(b._d));
  return sorted[0] ?? null;
}

/** 按推荐快照价格与次日 OHLC 计算开盘溢价、最大冲高、最大回撤与收盘收益。 */
export function computeOutcomeMetrics(entryPrice, nextBar) {
  const entry = Number(entryPrice);
  if (!Number.isFinite(entry) || entry <= 0 || !nextBar) return null;
  const open = Number(nextBar.open), high = Number(nextBar.high), low = Number(nextBar.low), close = Number(nextBar.close);
  const pct = (v) => Number.isFinite(v) && v > 0 ? round((v / entry - 1) * 100, 2) : null;
  return {
    nextTradeDate: isoDate(nextBar.date),
    entryPrice: round(entry, 2),
    open: Number.isFinite(open) && open > 0 ? round(open, 2) : null,
    high: Number.isFinite(high) && high > 0 ? round(high, 2) : null,
    low: Number.isFinite(low) && low > 0 ? round(low, 2) : null,
    close: Number.isFinite(close) && close > 0 ? round(close, 2) : null,
    openPct: pct(open),
    highPct: pct(high),
    lowPct: pct(low),
    closePct: pct(close),
  };
}

function aggregate(rows) {
  const validOpen = rows.filter((r) => Number.isFinite(r.openPct));
  const validHigh = rows.filter((r) => Number.isFinite(r.highPct));
  const validLow = rows.filter((r) => Number.isFinite(r.lowPct));
  const validClose = rows.filter((r) => Number.isFinite(r.closePct));
  const avg = (list, key) => list.length ? round(list.reduce((s, r) => s + r[key], 0) / list.length, 2) : null;
  const win = (list, key) => list.length ? round(list.filter((r) => r[key] > 0).length / list.length * 100, 1) : null;
  return {
    count: rows.length,
    openWinRatePct: win(validOpen, "openPct"),
    closeWinRatePct: win(validClose, "closePct"),
    avgOpenPct: avg(validOpen, "openPct"),
    avgHighPct: avg(validHigh, "highPct"),
    avgLowPct: avg(validLow, "lowPct"),
    avgClosePct: avg(validClose, "closePct"),
  };
}

// 固定分界便于跨日期、参数和版本比较。两端开放，分界值归入右侧区间。
// 涨幅和换手率按百分数记录，流通市值由元换算成亿元。
const SCREEN_RANGES = {
  s1: { name: "涨幅", unit: "%", field: "pct", cuts: [2.5, 3, 4, 5, 6] },
  s2: { name: "量比", unit: "倍", field: "vol_ratio", cuts: [1.5, 2, 2.5, 3, 5] },
  s3: { name: "换手率", unit: "%", field: "turnover", cuts: [3, 4, 5, 6, 8, 10] },
  s4: { name: "流通市值", unit: "亿元", field: "float_mv", cuts: [50, 75, 100, 150, 200], divisor: 1e8 },
};

function summarizeRanges(rows, overall) {
  return Object.entries(SCREEN_RANGES).map(([key, {name, unit, field, cuts, divisor = 1}]) => {
    const groups = Array.from({length: cuts.length + 1}, () => []);
    let missingValue = 0, missingOpen = 0;
    for (const r of rows) {
      const raw = r[field];
      if (!Number.isFinite(raw) || (key !== "s1" && raw < 0) || (key === "s4" && raw === 0)) {
        missingValue++;
        continue;
      }
      if (!Number.isFinite(r.openPct)) {
        missingOpen++;
        continue;
      }
      const i = cuts.findIndex(cut => raw < cut * divisor);
      groups[i < 0 ? cuts.length : i].push(r);
    }
    const bins = groups.flatMap((group, i) => {
      if (!group.length) return [];
      const { count, openWinRatePct, avgOpenPct } = aggregate(group);
      return [{
        min: cuts[i - 1] ?? null, max: cuts[i] ?? null, count,
        days: new Set(group.map(r => r.tradeDate).filter(Boolean)).size,
        openWinRatePct, avgOpenPct,
        worstOpenPct: group.reduce((worst, r) => Math.min(worst, r.openPct), Infinity),
        vsOverallPp: round(avgOpenPct - overall.avgOpenPct, 2),
      }];
    });
    return { key, name, unit, count: rows.length - missingValue - missingOpen, missingValue, missingOpen, bins };
  });
}

/** 对历史推荐 T+1 表现做总览、分数段、单步骤与市场情绪归因汇总。 */
export function summarizeOutcomes(outcomes = [],filters = {},batches = []) {
  const source=Array.isArray(outcomes)?outcomes:[];
  const fields=["version","setup","board","regimeLevel","provider"];
  const choices=Object.fromEntries(fields.map(k=>[k,[...new Set(source.map(r=>r[k]).filter(Boolean))]]));
  const eligible=r=>fields.every(k=>!filters[k]||r[k]===filters[k]) &&
    (!filters.from||r.tradeDate>=filters.from) && (!filters.to||r.tradeDate<=filters.to);
  let rows=source.filter(eligible);
  if(filters.mode==="fixed"||filters.mode==="unique"){
    const cutoff=filters.time||"14:50";
    if(!/^14:(3[0-9]|4[0-9]|5[0-5])$/.test(cutoff)) throw Error("请选择14:30至14:55的决策时点");
    const latest=(a,b)=>Date.parse(b.generatedAt)-Date.parse(a.generatedAt)||(b.sequence??0)-(a.sequence??0);
    const selected=new Map();
    const candidates=batches.length?batches.filter(eligible):rows.map(r=>({...r,codes:[r.code]}));
    for(const r of candidates.sort(latest)){
      if(filters.mode==="fixed"){
        if(!Number.isFinite(Date.parse(r.generatedAt)))continue;
        const t=localTime(r.generatedAt);
        if(t>=r.tradeDate+"T14:30:00" && t<=r.tradeDate+"T"+cutoff+":00" && !selected.has(r.tradeDate))
          selected.set(r.tradeDate,r.runId);
      }else for(const code of r.codes){
        const key=r.tradeDate+code;
        if(!selected.has(key))selected.set(key,r.runId);
      }
    }
    rows=rows.filter(r=>selected.get(filters.mode==="fixed"?r.tradeDate:r.tradeDate+r.code)===r.runId).sort(latest);
  }
  rows=rows.filter(r=>(!filters.planned||r.planned) && (!filters.filled||r.filled));
  const bands = [
    ["90–100", (s) => s >= 90],
    ["80–89", (s) => s >= 80 && s < 90],
    ["70–79", (s) => s >= 70 && s < 80],
    ["<70", (s) => s < 70],
  ];
  const byScoreBand = bands.map(([band, match]) => ({
    band,
    ...aggregate(rows.filter((r) => Number.isFinite(r.score) && match(r.score))),
  })).filter((b) => b.count > 0);

  const overall = aggregate(rows);
  const byRange = summarizeRanges(rows, overall);
  const byStep = Object.entries(STEP_NAMES).filter(([key]) => !Object.hasOwn(SCREEN_RANGES, key)).map(([key, name]) => {
    const passed = rows.filter((r) => r.steps?.[key]?.pass === true);
    const failed = rows.filter((r) => r.steps?.[key]?.pass === false);
    const pAgg = aggregate(passed), fAgg = aggregate(failed);
    const liftOpenPct = pAgg.avgOpenPct !== null && fAgg.avgOpenPct !== null ? round(pAgg.avgOpenPct - fAgg.avgOpenPct, 2) : null;
    return {
      key, name, unknownCount: rows.length - passed.length - failed.length,
      passCount: passed.length, passWinRatePct: pAgg.openWinRatePct, passAvgOpenPct: pAgg.avgOpenPct, passAvgClosePct: pAgg.avgClosePct,
      failCount: failed.length, failWinRatePct: fAgg.openWinRatePct, failAvgOpenPct: fAgg.avgOpenPct, failAvgClosePct: fAgg.avgClosePct,
      liftOpenPct,
    };
  }).filter((s) => s.passCount > 0 || s.failCount > 0);

  // 按快照而非当前配置归因。旧推荐和关闭因子的批次没有观测，不放入未命中组。
  const groups = new Map();
  for (const row of rows) for (const f of Object.values(row.factors ?? {})) {
    const key = JSON.stringify([f.id, f.version, f.params, f.bonus, f.required, f.provider]);
    if (!groups.has(key)) groups.set(key, { key, name: f.name, version: f.version, params: f.params,
      bonus: f.bonus, required: f.required, provider: f.provider, hit: [], miss: [], unknownCount: 0 });
    const g = groups.get(key);
    if (f.pass === true) g.hit.push(row);
    else if (f.pass === false) g.miss.push(row);
    else g.unknownCount++;
  }
  const byFactor = [...groups.values()].map(({ hit, miss, ...meta }) => {
    const a = aggregate(hit), b = aggregate(miss);
    return { ...meta, hit: a, miss: b, liftOpenPct: a.avgOpenPct !== null && b.avgOpenPct !== null
      ? round(a.avgOpenPct - b.avgOpenPct, 2) : null };
  });

  const regimeLabels = { strong: "强势可配", neutral: "震荡适度", weak: "弱势减仓", avoid: "普跌避险", unknown: "未记录情绪" };
  const byRegime = Object.entries(regimeLabels).map(([level, label]) => ({
    level, label,
    ...aggregate(rows.filter((r) => (r.regimeLevel ?? "unknown") === level)),
  })).filter((g) => g.count > 0);

  return {
    choices,filters,rawCount:source.length,total:rows.length,
    uniqueCount:new Set(rows.map(r=>r.tradeDate+r.code)).size,days:new Set(rows.map(r=>r.tradeDate)).size,
    finalCount:rows.filter(r=>r.stage==="final").length,earlyCount:rows.filter(r=>r.stage==="early").length,
    morning:["0930","0935","0940","0945","1000","max","min"].map(time=>{
      const v=rows.map(r=>r.intraday?.[time]).filter(Number.isFinite);
      return {time,count:v.length,avgPct:v.length?round(v.reduce((a,b)=>a+b,0)/v.length,3):null};
    }),
    overall, byRange,
    byScoreBand,
    byStep, byFactor,
    byRegime,
    recent: rows.slice(0, 60).map(({ steps: _s, factors: _f, ...row }) => row),
  };
}

export function nextSession(day,calendars) {
  for(let i=1;i<=30;i++){
    const d=new Date(Date.parse(day)+86400000*i).toISOString().slice(0,10);
    const valid=isTradingDay(d,calendars);
    if(valid===null) return null;
    if(valid) return d;
  }
  return null;
}
export function morningMetrics(points,entry){
  const ret=price=>round((price/entry-1)*100,3);
  const valid=points.filter(p=>/^(09[345]\d|1000)$/.test(p.time) && p.price>0);
  const data=[...new Map(valid.map(p=>[p.time,p])).values()];
  const out={};
  for(const time of ["0930","0935","0940","0945","1000"]){
    const p=data.find(p=>p.time===time);
    if(p)out[time]=ret(p.price);
  }
  if(data.length===31) {
    const values=data.map(p=>p.price);
    out.max=ret(Math.max(...values));out.min=ret(Math.min(...values));
  }
  return out;
}
/** 日K仅收盘后结算，实时分时和最终日K分开保存。旧版提前结算记录仍可重算。 */
export async function evaluatePendingOutcomes({ db, readTargets, writeOutcomes, fetchKline, fetchMinutes, source="未知来源",
  provider, calendars=db?.calendars()??{}, today=shanghaiDate(), now=new Date().toISOString(), limit=80, workers=4 }) {
  const targets=readTargets?readTargets(today,limit,provider):db.pendingOutcomeTargets(today,limit,provider);
  const byCode=new Map(),warnings=[],rows=[],archives=[];
  const local=localTime(now), hour=local.slice(11,16);
  for(const t of targets) {
    const expected=nextSession(t.tradeDate,calendars);
    if(!expected || expected>local.slice(0,10) || expected>today || (expected===today && hour<"09:30")) continue;
    const list=byCode.get(t.code)??[];
    list.push({...t,expected});byCode.set(t.code,list);
  }
  let failed=0;
  await mapLimit([...byCode],workers,async ([code,list])=>{
    // 日 K 可能尚未更新，先保留只能当日采集的分钟路径。
    let minutes;
    if(fetchMinutes && list.some(i=>i.expected===today)) {
      try {
        minutes=cutMinutes(await fetchMinutes(code),today,hour.replace(":",""));
        if(minutes.points.length) archives.push({code,minutes});
      }catch(e){warnings.push(code+" 分时缺失 "+e.message);}
    }
    let bars;
    try {bars=await fetchKline(code,{count:320,adjustment:"raw"});}
    catch(e){failed+=list.length;warnings.push(code+" 日K失败 "+e.message);return;}
    for(const t of list) {
      const bar=bars.find(b=>isoDate(b.date)===t.expected);
      if(!(bar?.open>0) || bar.volume===0) continue;
      const metrics=computeOutcomeMetrics(t.entryPrice,bar);
      const current=t.expected===local.slice(0,10);
      const final=(!current || hour>="15:05") && bar.high>0 && bar.low>0 && bar.close>0 && bar.low<=Math.min(bar.open,bar.close) && bar.high>=Math.max(bar.open,bar.close);
      const intraday=current && minutes ? morningMetrics(minutes.points,t.entryPrice):{};
      const stage=final?"final":intraday["1000"]!=null?"morning":intraday["0935"]!=null?"partial":"open";
      rows.push({...t,...metrics,source,stage,intraday,evaluatedAt:now});
    }
  });
  const finalize=database=>{
    database.transaction(()=>{
      for(const a of archives) database.storeMinutes(provider??source,a.code,today,a.minutes,now);
      for(const row of rows) {
        const stored=database.minutes(provider??source,row.code,row.nextTradeDate);
        if(stored) row.intraday=morningMetrics(stored.points,row.entryPrice);
        database.saveOutcome(row);
      }
    });
    return {evaluated:rows.length,skipped:targets.length-rows.length-failed,failed,warnings,
      pendingCount:database.pendingOutcomeTargets(today,-1).length,summary:summarizeOutcomes(database.listOutcomes(-1))};
  };
  return writeOutcomes?writeOutcomes(rows,finalize):finalize(db);
}

/** 仅用相同来源、相同日期、收盘后且完整的行情修正早结记录。 */
export function repairEarly(db,dir,now=new Date().toISOString()){
  const early=db.listOutcomes(-1).filter(r=>r.stage==="early");
  const calendars=db.calendars();
  const files=new Map(),replacements=[];
  for(const r of early) {
    const day=r.nextTradeDate;
    if(nextSession(r.tradeDate,calendars)!==day || !r.provider || !/^\d{4}-\d\d-\d\d$/.test(day) || day+"T15:05:00">localTime(now)) continue;
    for(const board of ["main","cyb","scb","all"]){
      const file=join(dir,"quotes",board+"-"+day+".json");
      if(!files.has(file)){
        const snap=readJson(file);
        const rows=Array.isArray(snap?.stocks)?snap.stocks:[];
        files.set(file,new Map(rows.map(s=>[s.code,{...s,provider:snap.provider??snap.marketProvider}])));
      }
      const q=files.get(file).get(r.code);
      if(!q || q.provider!==r.provider || isoDate(q.quote_time)!==day || q.quote_time.slice(8,12)<"1500" ||
        !(q.open>0 && q.low>0 && q.volume>0 && q.price>0 && q.high>=Math.max(q.price,q.open) && q.low<=Math.min(q.price,q.open))) continue;
      replacements.push({runId:r.runId,tradeDate:r.tradeDate,code:r.code,source:r.source,stage:"final",reason:"同源盘后快照校正",
        evaluatedAt:now,...computeOutcomeMetrics(r.entryPrice,{...q,close:q.price,date:day})});
      break;
    }
  }
  db.transaction(()=>{for(const r of replacements)db.saveOutcome(r);});
  return {repaired:replacements.length,unresolved:early.length-replacements.length};
}
