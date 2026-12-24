import {factors,setup} from './cases.mjs';
export const sum=xs=>xs.reduce((a,b)=>a+b,0);
export const mean=xs=>xs.length?sum(xs)/xs.length:null;
const ratio=(a,b)=>b?a/b:null;
const cap=setup.capital*100;
export const pct=(n,d=2)=>Number.isFinite(n)?(100*n).toFixed(d)+'%':'—';
export const num=(n,d=2)=>Number.isFinite(n)?n.toFixed(d):'—';
export const phase=d=>d<'2026-10-01'?'7–9 月探索':d<'2026-11-01'?'10 月验证':'11–12 月复核';
export const labels=['全期','7–9 月探索','10 月验证','11–12 月复核'];
export const valid=(r,k='base')=>Number.isFinite(r.books[k]?.net);
export const benchmarks=['沪深300','中证500','中证1000','候选等权'];
export function classify(s){
  return s<60?'<60':s<65?'60–<65':s<70?'65–<70':s<72?'70–<72':s<75?'72–<75':s<80?'75–<80':s<85?'80–<85':'≥85';
}
const bins=[0,60,65,70,72,75,80,85].map(classify);
export function rank(xs){
  const order=xs.map((x,i)=>({x,i})).sort((a,b)=>a.x-b.x);
  const res=[];
  for(let i=0;i<xs.length;){
    let j=i;
    while(j<xs.length&&order[i].x===order[j].x)j++;
    const r=(i+j+1)/2;
    for(;i<j;i++)res[order[i].i]=r;
  }
  return res;
}
export function ic(xs,ys){
  if(xs.length<3)return null;
  const a=rank(xs),b=rank(ys),m=mean(a),n=mean(b);
  const cov=sum(a.map((x,i)=>(x-m)*(b[i]-n)));
  return ratio(cov,Math.sqrt(sum(a.map(x=>(x-m)**2))*sum(b.map(x=>(x-n)**2))));
}
// Resample calendar days together instead of treating stocks on one day as
// independent evidence. Fixed seed, circular blocks of five signal dates.
export function interval(xs,scale=1){
  if(xs.filter(Number.isFinite).length<10)return null;
  let seed=73311;
  function rand(){seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296}
  const estimates=[],n=xs.length;
  for(let rep=0;rep<3000;rep++){
    let s=0,count=0;
    for(let i=0;i<n;i+=5){
      const p=Math.floor(rand()*n);
      for(let off=0;off<5&&i+off<n;off++){
        const v=xs[(p+off)%n];
        if(Number.isFinite(v)){s+=v;count++}
      }
    }
    if(count)estimates.push(s/count*scale);
  }
  estimates.sort((a,b)=>a-b);
  return [.025,.975].map(p=>estimates[Math.floor((estimates.length-1)*p)]);
}
export function compareScores(rows){
  const observations=rows.flatMap(r=>r.candidates);
  const closed=observations.filter(s=>Number.isFinite(s.ret));
  const groups=bins.map(label=>{
    const a=observations.filter(s=>classify(s.score)===label);
    const r=a.map(s=>s.ret).filter(Number.isFinite);
    return {label,n:a.length,settled:r.length,avg:mean(r),win:ratio(r.filter(x=>x>0).length,r.length)};
  });
  const byDay=rows.map(r=>r.candidates.filter(s=>Number.isFinite(s.ret)));
  const sep=byDay.map(a=>{
    const hi=a.filter(s=>s.score>=72),lo=a.filter(s=>s.score<72);
    return hi.length&&lo.length?mean(hi.map(s=>s.ret))-mean(lo.map(s=>s.ret)):null;
  });
  const profiles=Object.fromEntries(['score',...Object.keys(factors)].map(key=>{
    const v=s=>key==='score'?s.score:s.parts[key];
    const stats=byDay.map(a=>ic(a.map(v),a.map(s=>s.ret)));
    const good=stats.filter(Number.isFinite);
    return [key,{n:good.length,avg:mean(good),positive:ratio(good.filter(x=>x>0).length,good.length),
      ci:interval(stats),value:mean(closed.map(v))}];
  }));
  return {n:observations.length,settled:closed.length,groups,profiles,
    above:closed.filter(s=>s.score>=72).length,hi:mean(closed.filter(s=>s.score>=72).map(s=>s.ret)),
    lo:mean(closed.filter(s=>s.score<72).map(s=>s.ret)),gap:mean(sep.filter(Number.isFinite)),
    paired:sep.filter(Number.isFinite).length,ci:interval(sep)};
}
export function curve(rows,key='base'){
  let net=0,peak=1;
  const state=Object.fromEntries(benchmarks.map(k=>[k,1]));
  return rows.map(r=>{
    net+=r.books[key].net;
    const equity=1+net/cap;
    peak=Math.max(peak,equity);
    for(const k of benchmarks)state[k]=state[k]===null||r.bench[k]===null?null:state[k]*(1+r.bench[k]);
    return {d:r.d,next:r.next,ret:net/cap,dd:equity/peak-1,net:r.books[key].net/100,
      ...Object.fromEntries(benchmarks.map(k=>[k,state[k]===null?null:state[k]-1]))};
  });
}
export function stats(rows,k='base'){
  const books=rows.map(r=>r.books[k]),days=rows.length;
  if(!days)return {days:0};
  const profits=books.flatMap(b=>b.profits),n=profits.length,act=books.filter(b=>b.count).length;
  const win=profits.filter(x=>x>0),loss=profits.filter(x=>x<0);
  const daily=books.map(b=>b.net/cap),m=mean(daily);
  const sd=days>1?Math.sqrt(sum(daily.map(r=>(r-m)**2))/(days-1)):null;
  const down=Math.sqrt(mean(daily.map(r=>Math.min(r,0)**2)));
  let peak=1,peakDay=null,start=null,end=null,dd=0,net=0;
  for(const [i,b] of books.entries()){
    net+=b.net;
    const v=1+net/cap;
    if(v>peak){peak=v;peakDay=rows[i].d}
    if(v/peak-1<dd){dd=v/peak-1;start=peakDay;end=rows[i].d}
  }
  const total=net/cap,invest=sum(books.map(b=>b.invest));
  const profitDays=daily.filter(x=>x>0).length;
  return {days,n,act,flat:days-act,profitDays,total,net:net/100,annual:(1+total)**(242/days)-1,
    sharpe:ratio(Math.sqrt(242)*m,sd),sortino:ratio(Math.sqrt(242)*m,down),vol:sd?sd*Math.sqrt(242):null,
    dd,start,end,win:ratio(win.length,n),wins:win.length,losses:loss.length,even:n-win.length-loss.length,
    dayWin:ratio(profitDays,act),allWin:profitDays/days,
    payoff:win.length&&loss.length?mean(win)/-mean(loss):null,profitFactor:ratio(sum(win),-sum(loss)),
    avgTrade:n?mean(profits)/100:null,util:invest/cap/days,activeUtil:ratio(invest/cap,act),
    fees:sum(books.map(b=>b.fees))/100,slip:sum(books.map(b=>b.slip))/100,
    avgExposureReturn:ratio(net,invest),avgDay:m};
}
export function comparison(rows,id,boot=false){
  const dates=rows.filter(r=>valid(r)&&valid(r,id));
  if(!dates.length)return {days:0};
  const a=stats(dates),b=stats(dates,id);
  const diff=dates.map(r=>(r.books[id].net-r.books.base.net)/cap);
  return {...b,baseline:a.total,delta:(b.net-a.net)/setup.capital,ddDiff:b.dd-a.dd,
    swaps:dates.filter(r=>r.books[id].codes!==r.books.base.codes).length,
    altered:diff.filter(x=>x!==0).length,ci:boot?interval(diff,dates.length):undefined};
}
function tailPair(rows,before,after){
  const paired=rows.filter(r=>valid(r,before)&&valid(r,after));
  const side=key=>{
    const trades=paired.flatMap(r=>r.books[key].trades);
    const split=Object.fromEntries(['tail','overnight','morning','gross','fees','slippage'].map(f=>[f,sum(trades.map(t=>t[f+'Cents']))/100]));
    return {...stats(paired,key),...split,above:sum(paired.map(r=>r.books[key].above))};
  };
  const diffs=paired.map(r=>(r.books[after].net-r.books[before].net)/100);
  return {old:side(before),now:side(after),changed:diffs.filter(v=>v!==0).length,
    excluded:rows.filter(r=>!paired.includes(r)).map(r=>r.d),ci:interval(diffs,paired.length)};
}
export function analyze(data){
  const {all,cases}=data;
  for(const r of all){
    const rets=r.candidates.map(s=>s.ret).filter(Number.isFinite);
    r.bench['候选等权']=mean(rets)??(r.candidates.length?null:0);
  }
  const clean=all.filter(r=>valid(r));
  const periods=labels.map(label=>({label,subset:label==='全期'?clean:clean.filter(r=>phase(r.d)===label)}));
  const summarize=({label,subset})=>{
    const trend=curve(subset);
    const old=curve(subset,'eight');
    trend.forEach((t,i)=>Object.assign(t,{old:old[i].ret,oldDD:old[i].dd}));
    const bench=Object.fromEntries(benchmarks.map(k=>[k,subset.every(r=>r.bench[k]!==null)?trend.at(-1)?.[k]:null]));
    return {label,...stats(subset),bench,trend,pair:tailPair(subset,'eight','base'),wide:tailPair(subset,'wide8','wide15')};
  };
  const stages=periods.map(p=>({...summarize(p),score:compareScores(p.subset)}));
  const months=Object.entries(Object.groupBy(clean,r=>r.d.slice(0,7))).map(([label,subset])=>summarize({label,subset}));
  const tests=cases.map(c=>({...c,stats:periods.map((p,i)=>comparison(p.subset,c.id,i===0))}));
  const trades=clean.flatMap(r=>r.books.base.trades.map(t=>({...t,d:r.d,next:r.next})));
  const changes=clean.flatMap(r=>{
    const old=r.books.eight.trades,now=r.books.base.trades;
    return [...new Set([...old,...now].map(t=>t.code))].flatMap(code=>{
      const a=old.find(t=>t.code===code),b=now.find(t=>t.code===code);
      if(a?.shares===b?.shares)return [];
      const s=r.candidates.find(x=>x.code===code),tail=s.parts.s8;
      const oldTail=Math.round(tail*8/15*100)/100;
      const oldScore=Math.round((s.score-tail+oldTail)*100)/100;
      if(a&&a.score!==oldScore||b&&b.score!==s.score)throw Error('新旧分值核验失败 '+code);
      return [{d:r.d,code,name:s.name,oldScore,score:s.score,oldTail,tail,
        before:a?.shares??0,after:b?.shares??0,oldNet:(a?.netCents??0)/100,
        net:(b?.netCents??0)/100,delta:((b?.netCents??0)-(a?.netCents??0))/100}];
    });
  });
  if(Math.round(sum(changes.map(x=>x.delta))*100)!==sum(clean.map(r=>r.books.base.net-r.books.eight.net)))throw Error('持仓变化与净利差不符');
  const segments=Object.fromEntries(['tail','overnight','morning','gross','net','fees','slippage'].map(k=>[k,sum(trades.map(t=>t[k+'Cents']))/100]));
  const idx=clean.filter(r=>valid(r,'idx'));
  return {stages,months,tests,segments,trades,changes,cover:{days:all.length,matched:clean.length,
    from:all[0].d,to:all.at(-1).d,end:all.at(-1).next,
    baseline:sum(all.map(r=>r.coarse)),corrected:sum(all.map(r=>r.corrected||0)),extra:sum(all.map(r=>r.extra)),checked:sum(all.map(r=>r.checks)),
    excluded:sum(all.map(r=>r.excluded)),next:sum(all.map(r=>r.okNext)),warnings:sum(all.map(r=>r.warnings)),
    daysOver80:all.filter(r=>r.passed>80).length,idxDays:idx.length,idxStart:idx[0]?.d,
    idxN:sum(idx.map(r=>r.candidates.length)),idxDiff:sum(idx.map(r=>r.scoreChanges)),
    maxVol:Math.max(...all.map(r=>r.maxVolDiff)),maxAmount:Math.max(...all.map(r=>r.maxAmountDiff))}};
}
