/** V2.1 约束与成本。仓位决策、账户校验、回放使用同一套计算。 */
import { gapForTier, tierForCount } from "./sizing.js";
import { isTradingDay, isoDay } from "./trading-calendar.js";

export const riskFields = {
  research: [false, "研究模式（独立账本）"],
  quoteSeconds: [30, "报价有效秒数", 1, 120],
  singlePct: [0.5, "单票压力损失上限（净资产 %）", 0.01, 100],
  portfolioPct: [1.2, "组合压力损失上限（净资产 %）", 0.01, 100],
  tieredGap: [false, "启用压力跌幅分档"],
  fixedGap: [3, "统一压力跌幅 %", 0.1, 100],
  normalGap: [3, "常规压力跌幅 %", 0.1, 100],
  elevatedGap: [5, "偏高压力跌幅 %", 0.1, 100],
  highGap: [6, "高风险压力跌幅 %", 0.1, 100],
  slippageBps: [5, "单边滑点（基点）", 0, 500],
  redistribute: [false, "允许剩余标的使用空余名额预算"],
  tailFilter: [false, "尾盘质量过滤"],
  minPosition: [0.75, "最低日内位置（0–1）", 0, 1],
  maxPullback: [1.5, "最大高点回落（%）", 0, 100],
  highFilter: [true, "高位追涨过滤"],
  maxBias5: [0, "MA5 乖离上限（%，0 关闭）", 0, 100],
  maxBias20: [12, "MA20 乖离上限（%，0 关闭）", 0, 100],
  weakFilter: [false, "弱势市场过滤"],
  weakScore: [85, "弱市最低基础分", 0, 100],
};
export const DEFAULT_RISK = Object.freeze(Object.fromEntries(Object.entries(riskFields).map(([k,[v]])=>[k,v])));
export function riskConfig(value = {}) {
  const r = { ...DEFAULT_RISK };
  for (const [k,[v,name,min,max]] of Object.entries(riskFields)) {
    if (value[k] === undefined) continue;
    const x = value[k];
    if (typeof v === "boolean" ? typeof x !== "boolean" : !Number.isFinite(x) || x < min || x > max) throw Error(name + "设置无效");
    r[k] = x;
  }
  if (r.tieredGap && !(r.normalGap <= r.elevatedGap && r.elevatedGap <= r.highGap)) throw Error("压力跌幅应按常规、偏高、高风险递增");
  return r;
}
export const localTime = now => new Date(new Date(now).getTime()+28800000).toISOString().slice(0,19);
export const inWindow = (hhmm, window) => {
  const [from,to] = window.split("-");
  return hhmm >= from && hhmm < to;
};
export function quoteMillis(stamp) {
  if (!/^\d{14}$/.test(stamp) || !isoDay(stamp.slice(0,8)) || !/^([01]\d|2[0-3])[0-5]\d[0-5]\d$/.test(stamp.slice(8))) return NaN;
  return Date.parse(isoDay(stamp.slice(0,8))+"T"+stamp.slice(8,10)+":"+stamp.slice(10,12)+":"+stamp.slice(12)+"+08:00");
}
export function checkClock(side, day, stamp, config, now, calendars = {}) {
  const local=localTime(now), hm=local.slice(11,16);
  if (day!==local.slice(0,10) || isTradingDay(day,calendars)!==true) throw Error("当前非有效交易日，请核对交易日历");
  const open=t=>inWindow(t,"09:30-11:30") || inWindow(t,"13:00-15:00");
  if (!open(hm)) throw Error("当前不在交易时段");
  if (side==="buy" && !inWindow(hm,config.plan.entryWindow)) throw Error("已超出买入窗口 "+config.plan.entryWindow);
  const ms=quoteMillis(stamp), age=Date.parse(now)-ms;
  if (!Number.isFinite(age) || age<0 || age>riskConfig(config.risk).quoteSeconds*1000 || isoDay(stamp.slice(0,8))!==day) throw Error("行情已过期或时间无效，请重新报价");
  const qt=localTime(ms).slice(11,16);
  if (!open(qt) || (side==="buy" && !inWindow(qt,config.plan.entryWindow))) throw Error("报价不在有效交易窗口");
}
export { feeCents, pressureCents, riskLimit, totalBudget } from "./sizing.js";
export function tailMetrics(stock, points, hits = [], recent = []) {
  const tail=points.filter(p=>p.time>="1430" && p.time<="1500");
  const last=tail.at(-1);
  const at=n=>tail.find(p=> elapsed(last.time)-elapsed(p.time)===n);
  function elapsed(t){return Number(t.slice(0,2))*60+Number(t.slice(2));}
  const ret=n=>last && at(n)?.price>0 ? +((last.price/at(n).price-1)*100).toFixed(3) : null;
  const volume=n=>last ? at(n)?.cum_vol : null;
  const v=[last?.cum_vol,volume(5),volume(10)];
  const surge=v.every(Number.isFinite) && v[1]>v[2] && v[0]-v[1]>=1.5*(v[1]-v[2]);
  const confirmed=new Set(hits.map(h=>h.date));
  const pair=recent.slice(0,5).some((d,i,a)=>i>0 && confirmed.has(d) && confirmed.has(a[i-1]));
  const avg=tail.filter(p=>p.avg>0);
  const pullback=stock.high>0 ? Math.max(0,100*(stock.high-stock.price)/stock.high) : null;
  return { return5:ret(5),return15:ret(15),pullback, consecutive:pair,
    abovePct:avg.length ? +(100*avg.filter(p=>p.price>=p.avg).length/avg.length).toFixed(1) : null,
    selling:ret(5)===null || !v.every(Number.isFinite) ? null : surge && ret(5)<0 };
}
// 先比较原值，再格式化原因。靠近边界时避免显示成「1.5% > 1.5%」。
function checkPercent(reasons, label, value, limit, { minimum = false, scale = 1, tolerance = 0 } = {}) {
  const bound = Number((limit * scale).toPrecision(15));
  if (!Number.isFinite(value)) {
    reasons.push(`${label}缺失（要求 ${minimum ? "≥" : "≤"} ${bound}%）`);
  } else if (minimum ? value < limit : value > limit + tolerance) {
    const pct = value * scale;
    const display = Number(pct.toFixed(2));
    const actual = (minimum ? display < bound : display > bound) ? display : Number(pct.toPrecision(15));
    reasons.push(`${label} ${actual}% ${minimum ? "<" : ">"} ${bound}%`);
  }
}
export function assessRisk(pick, risk=DEFAULT_RISK) {
  const t=pick.tail??{}, notes=[];
  const pullback=t.pullback ?? (pick.high>0 && pick.price>0 ? (1-pick.price/pick.high)*100 : null);
  if (pick.amplitude>=7) notes.push("振幅≥7%");
  if (pick.bias20>12) notes.push("MA20 乖离超12%");
  if (t.consecutive) notes.push("近5日有连板");
  if (pullback>1.5) notes.push("高点回落超1.5%");
  if (t.selling) notes.push("尾盘放量下跌");
  const tier=risk.tieredGap ? tierForCount(notes.length) : "统一";
  const gap = gapForTier(tier,risk);
  const reasons=[];
  if (risk.tailFilter) {
    checkPercent(reasons, "日内位置", pick.close_pos, risk.minPosition, { minimum: true, scale: 100 });
    checkPercent(reasons, "高点回落", pullback, risk.maxPullback, { tolerance: 1e-9 });
  }
  if (risk.highFilter) for(const n of [5,20]){
    const cap=risk["maxBias"+n], value=pick["bias"+n];
    if (cap > 0) checkPercent(reasons, "MA" + n + " 乖离", value, cap);
  }
  return {tier,gap,notes,reasons,pullback};
}
export function snapshotIssue(p,day,snapshotAt,config){
  const ms=quoteMillis(p.quote_time);
  const age=Date.parse(snapshotAt)-ms;
  if(!Number.isFinite(age)||age<0||age>riskConfig(config.risk).quoteSeconds*1000 ||
     localTime(ms).slice(0,10)!==day || !inWindow(localTime(ms).slice(11,16),config.plan.entryWindow))
    return "选股快照时间无效或过期";
  const summary=p.minute_summary;
  const minute=quoteMillis(day.replaceAll("-","")+(summary?.last_time??"")+"00");
  if(String(summary?.date).replaceAll("-","")!==day.replaceAll("-","") || !Number.isFinite(minute) ||
    minute>ms || ms-minute>=120000) return "分时缺失、过期或超出快照时间";
  return "";
}
export function incomplete(p,sp) {
  if (!Number.isFinite(p.score)) return "基础分缺失";
  if (sp.min_amount_wan>0 && !(p.amount>=sp.min_amount_wan*1e4)) return "成交额不足或缺失";
  if (p.snapshotIssue) return p.snapshotIssue;
  if (!(p.bars_count>=Math.max(20,sp.min_list_bars??0))) return "日K不足";
  if (!(p.high>0 && p.low>0 && Number.isFinite(p.close_pos)) || !Number.isFinite(p.bias20)) return "缺少日内位置或均线";
  if (["s5","s6","s7","s8"].some(k=>p.steps?.[k]?.pass==null)) return "关键量价、指数或分时数据未评估";
  if (sp.max_corr<1 && !(p.returns_20d?.length>=8 && p.returns_20d.every(Number.isFinite))) return "相关性数据不足";
  return "";
}
// 有明确涨跌停价时优先使用。缺失时以板块常规比例作保守近似。
export function priceLimit(code,prev,side,name=""){
  if(!(prev>0) || !code) return null;
  const pct=/^(30|68)/.test(code)?20:/ST/i.test(name)?5:10;
  return Math.floor((Math.round(prev*100)*(100+(side==="buy"?pct:-pct))+50)/100)/100;
}
export function checkTradable(s,side) {
  if (!s || !(s.price>0) || s.suspended || s.volume===0 || (s.turnover===0 && s.vol_ratio===0)) throw Error("停牌或无有效成交行情");
  const upper=s.limit_up>0?s.limit_up:priceLimit(s.code,s.prev_close,"buy",s.name);
  const lower=s.limit_down>0?s.limit_down:priceLimit(s.code,s.prev_close,"sell",s.name);
  if (side==="buy" && (s.limitUp || (upper>0 && s.price>=upper))) throw Error("涨停无法确认买入成交");
  if (side==="sell" && (s.limitDown || (lower>0 && s.price<=lower))) throw Error("跌停无法确认卖出成交");
}
