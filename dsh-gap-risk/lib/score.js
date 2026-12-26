import weights from '../models/weights.json?v=1.1.1' with {type:'json'};
import cases from '../models/replay.json?v=1.1.1' with {type:'json'};
import stats from '../models/history.json?v=1.1.1' with {type:'json'};
import {isoDay,previousTradingDays} from './calendar.js';

export const primaryModel='strong';
export const modelName=weights.final[primaryModel].name;
const featureOrder=['60日大幅低开率','相似250日大幅低开率','同类5日大幅低开率','尾盘5分钟涨幅','尾盘15分钟涨幅','尾盘量占比','均价乖离','日波动20','缺口波动20','动量5'];
export const dates=[...new Set(cases.map(x=>x.date))].sort().reverse();
export const grid=Array.from({length:229},(_,i)=>{
  const n=571+i+(i>=120?90:0);
  return String(Math.floor(n/60)*100+n%60).padStart(4,'0');
});
export const historyDay='2026-12-24';
const peerThrough=Object.keys(stats.peers).sort().at(-1);
export function ensure(ok,reason){if(!ok)throw new Error(reason);}
export function norm(input){
  const code=String(input).trim().toLowerCase();
  ensure(/^(?:(?:sh)?60[0135]\d{3}|(?:sz)?(?:00[0123]|30[01])\d{3})$/.test(code),
    '仅支持沪深主板及创业板六位代码，如 600519、300750');
  return code.length===8?code:(code[0]==='6'?'sh':'sz')+code;
}
export function codes(input){
  const list=[...new Set(String(input??'').trim().split(/[,，、；;\s]+/).filter(Boolean).map(norm))];
  ensure(list.length>0&&list.length<=10,'请填写 1 至 10 个不同的股票代码');
  return list;
}
export function modelsFor(date){
  ensure(isoDay(date)===date,'日期格式应为 YYYY-MM-DD');
  const models=date>weights.final.group.lastOpen?weights.final:weights[date.slice(0,7)];
  ensure(models && Object.values(models).every(m=>m.lastOpen<date&&(!m.bandDate||m.bandDate<=date)),'此日期没有可用的事前模型，请选择 2026 年 10 月 8 日起的交易日');
  ensure([models.group,models.strong].every(m=>m?.name==='M1'&&m.training==='klineapi-v3-m1'&&
    m.features.length===featureOrder.length&&featureOrder.every((f,i)=>f===m.features[i])),
    'M1 模型文件不匹配，请重新加载完整插件');
  return models;
}
export function predict(model,x){
  ensure(x.length===model.features.length&&x.every(v=>v===null||Number.isFinite(v)),'M1 输入特征缺失或格式错误');
  ensure(x.slice(3,7).every(Number.isFinite),'缺少尾盘量价特征');
  const z=x.map((v,i)=>((v??model.median[i])-model.mean[i])/model.scale[i]);
  const logits=[0,...model.joint[0]];
  z.forEach((v,i)=>{for(let j=1;j<=2;j++)logits[j]+=v*model.joint[i+1][j-1];});
  const max=Math.max(...logits),ex=logits.map(v=>Math.exp(v-max)),sum=ex.reduce((a,b)=>a+b);
  const deep=ex[2]/sum,down=Math.min(1,(ex[1]+ex[2])/sum);
  ensure(deep>=0&&deep<=down&&down<=1,'概率计算异常');
  const [low,high]=model.thresholds.map(p=>p[1]);
  return {deep,down,scoreRisk:100*deep,level:deep>=high?'高':deep<=low?'低':'中',low,high,n:model.n,lastOpen:model.lastOpen};
}
export function assess(date,features){
  const models=modelsFor(date);
  const group=predict(models.group,features),strong=predict(models.strong,features);
  return {modelName,primaryModel,features,...strong,group,strong,
    peerRate:{source:features[2]==null?'训练中位数':'内置 V2 候选统计',through:peerThrough,
      group:features[2]??models.group.median[2],strong:features[2]??models.strong.median[2]},
    imputed:models[primaryModel].features.filter((_,i)=>features[i]==null)};
}
export function replay(date=dates[0]){
  const matches=cases.filter(r=>r.date===date);
  ensure(matches.length,'该日没有验证候选');
  return matches.map(({code,name,features,gap,next})=>({code,name,date,next,gap,source:'KLineAPI · 冻结样本',
    ...assess(date,features),notes:gap==null?['开盘证据冲突，未计入验证']:[]}));
}

// Count outcomes only after inference. Unknown labels never enter the denominator.
export function validation(){
  const rows=dates.flatMap(d=>replay(d));
  const valid=rows.filter(r=>r.gap!=null);
  const summarize=arm=>['低','中','高'].map(level=>{
    const bucket=valid.filter(r=>r[arm].level===level);
    return {level,n:bucket.length,deep:bucket.filter(r=>r.gap<=-.01).length};
  });
  return {total:rows.length,n:valid.length,groups:summarize('group'),strongGroups:summarize('strong'),
    counts:Object.fromEntries(dates.map(d=>[d,rows.filter(r=>r.date===d).length]))};
}

export function tail(raw){
  ensure(Array.isArray(raw)&&raw.length>=229,'缺少截至 14:49 的 229 根分钟线');
  const bars=raw.slice(0,229);
  let vol=0,amount=0,recent=0;
  for(let i=0;i<229;i++){
    const b=bars[i];
    ensure(Array.isArray(b)&&b.length===6&&b.every(Number.isFinite)&&b[2]>0&&b[2]<=Math.min(b[0],b[3])
      &&b[1]>=Math.max(b[0],b[3])&&b[4]>=0&&b[5]>=0&&(!b[4]||b[5]>0),grid[i]+' 分钟价量缺失或有误');
    vol+=b[4];amount+=b[5];if(i>=214)recent+=b[4];
  }
  ensure(vol>0&&amount>0,'盘中无成交，无法评估');
  const price=bars[228][3],avg=amount/(vol*100);
  ensure(avg>=Math.min(...bars.map(b=>b[2]))-.05&&avg<=Math.max(...bars.map(b=>b[1]))+.05,'价量单位不符，无法估计均价');
  return [100*(price/bars[223][3]-1),100*(price/bars[213][3]-1),recent/vol,100*(price/avg-1)];
}

// parseDaily has already dropped sessions without volume. Keep their slots in
// the exchange calendar so neither returns nor momentum can bridge a halt.
function dailyFeatures(days,byDay){
  const closes=[],gaps=[];
  let consecutive=0;
  const valid=b=>b?.o>0&&b.c>0&&!b.ex;
  for(let i=days.length-20;i<days.length;i++){
    const prev=byDay.get(days[i-1]),bar=byDay.get(days[i]);
    if(!valid(prev)||!valid(bar)){consecutive=0;continue;}
    closes.push(bar.c/prev.c-1);
    gaps.push(bar.o/prev.c-1);
    consecutive++;
  }
  function volatility(xs){
    if(xs.length<10)return null;
    const mean=xs.reduce((a,b)=>a+b,0)/xs.length;
    return Math.sqrt(xs.reduce((a,b)=>a+(b-mean)**2,0)/xs.length);
  }
  const momentum=consecutive>=5?byDay.get(days.at(-1)).c/byDay.get(days.at(-6)).c-1:null;
  return [volatility(closes),volatility(gaps),momentum];
}

// Session offsets matter for halts. Never substitute the next available bar for a missing session.
export function history(code,date,series,calendar={}){
  const days=previousTradingDays(date,252,calendar).reverse();
  ensure(days.length===252,'交易日历不足 252 日');
  const board=code.startsWith('sh')?'沪市主板':code.startsWith('sz30')?'创业板':'深市主板';
  const base=stats.priors[date]??(date>historyDay?stats.priors[historyDay]:null);
  ensure(base,'缺该日事前板块基准');
  const priors=base[board];
  const n=[0,0],hits=[0,0],byDay=new Map(series.filter(b=>b.date<date).map(b=>[b.date,b]));
  const prev=byDay.get(days.at(-1));
  ensure(prev?.c>0,'缺前一交易日的有效日线，无法评估');
  for(let i=2;i<252;i++){
    const a=byDay.get(days[i-2]),b=byDay.get(days[i-1]),c=byDay.get(days[i]);
    if(!(b?.c>0&&c?.o>0)||c.ex)continue;
    const deep=Number(c.o*100<=b.c*99);
    if(i>=192){n[0]++;hits[0]+=deep;}
    if(a?.c>0&&!b.ex&&b.c*100>=a.c*103&&b.c*100<=a.c*106){n[1]++;hits[1]+=deep;}
  }
  ensure(n[0]>0,'近 60 日没有可用的开盘记录');
  const rates=hits.map((v,i)=>(v+20*priors[i])/(n[i]+20));
  return {rates,daily:dailyFeatures(days,byDay),counts:n,previous:prev.c,peer:stats.peers[date]??null,frozenPrior:!stats.priors[date]};
}
// 腾讯分时给出累计手数和成交均价，直接计算四项特征，避免反推分钟 OHLC。
export function tencentTail(minutes,date){
  ensure(minutes?.date===date.replaceAll('-','') && Array.isArray(minutes.points),'腾讯分时日期不符');
  ensure(!minutes.source || minutes.source==='tencent','分时并非腾讯行情');
  ensure(minutes.avg_estimated===false,'腾讯分时缺真实成交均价');
  const points=new Map();
  for(const p of minutes.points){
    if(p.time<'0931'||p.time>'1449')continue;
    ensure(!points.has(p.time),'腾讯分时存在重复时点');
    points.set(p.time,p);
  }
  let volume=0;
  for(const time of grid){
    const p=points.get(time);
    ensure(Number.isFinite(p?.price)&&p.price>0&&Number.isFinite(p.cum_vol)&&p.cum_vol>=volume,
      '腾讯分时 '+time+' 缺失或价量异常');
    volume=p.cum_vol;
  }
  const {price,avg}=points.get('1449'),start=points.get('1434');
  ensure(volume>0 && Number.isFinite(avg) && avg>0 && avg>price*0.5 && avg<price*1.5,'腾讯分时成交均价异常');
  return {price,features:[100*(price/points.get('1444').price-1),100*(price/start.price-1),
    (volume-start.cum_vol)/volume,100*(price/avg-1)]};
}
export function scoreBars({code,name,date,raw,tencent,series,calendar,source,notes=[]}){
  const t=tencent?.features??tail(raw),h=history(code,date,series,calendar);
  const price=tencent?.price??raw[228][3],pct=100*(Math.round(price*100)/h.previous-1);
  if(h.frozenPrior)notes.push('板块平滑基准冻结至 2026-12-23');
  if(pct<2-1e-8||pct>8+1e-8)notes.push('涨幅超出 M1 强势主模型的 2%–8% 范围，主模型结果仅供参考');
  if(!h.counts[1])notes.push('无相似日，使用板块基准');
  return {code,name,date,source,price,pct,counts:h.counts,notes,
    ...assess(date,[...h.rates,h.peer,...t,...h.daily])};
}
