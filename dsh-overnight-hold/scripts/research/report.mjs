import {readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {output,cache} from './base.mjs';
import {factors,maxima,total} from './cases.mjs';
import {analyze,benchmarks,labels,num,pct,phase,valid,classify} from './metrics.mjs';
import {brief} from './summary.mjs';
const dest=process.argv.includes('--pilot')?join(cache,'test'):output;
const input=JSON.parse(readFileSync(join(dest,'replay.json')));
const {all,pilot,source,setup}=input;
const report=analyze(input);
const {stages,months,tests,trades,cover,segments,changes}=report;
const save=(name,s)=>writeFileSync(join(dest,name),s);
const cell=v=>{
  if(v==null)return '""';
  const text=Number.isFinite(v)?String(+v.toFixed(9)):String(v);
  return '"'+text.replaceAll('"','""')+'"';
};
const csv=(file,titles,rows)=>{
  if(new Set(titles).size!==titles.length||rows.some(r=>r.length!==titles.length))throw Error(file+' 列数不一致');
  save(file+'.csv','\uFEFF'+[titles,...rows].map(r=>r.map(cell).join(',')).join('\r\n')+'\r\n');
};
const simple=({trend,...s})=>s;
const daily=all.map(r=>{
  const b=r.books.base;
  return {d:r.d,next:r.next,pool:r.coarse,eligible:r.candidates.length,above:r.above,
    count:b.count,net:b.net==null?null:b.net/100,codes:b.codes,issues:b.issues,skipped:b.skipped};
});
const included=all.filter(r=>valid(r));
const data={pilot,source,setup,cover,segments,factors,maxima,stages,tests,trades,changes,months:months.map(simple),daily};
const text=JSON.stringify(data).replaceAll('<','\\u003c');
const html=readFileSync(new URL('dashboard.html',import.meta.url),'utf8');
save('回测图表.html',html.replace('/*PAYLOAD*/',()=>text));
save('summary.json',JSON.stringify({...data,stages:stages.map(simple),daily:undefined,trades:undefined},null,2));
save('研究摘要.md',brief(data));
const metricNames=['有效日','交易笔数','交易日有持仓','空仓日','策略收益率','年化收益率','夏普','索提诺','最大回撤','笔胜率','有交易日胜率','全日胜率','盈亏比','盈利笔数','亏损笔数','平手笔数','盈利因子','日均资金使用率','净利润元','税费元','滑点元'];
const fields=['days','n','act','flat','total','annual','sharpe','sortino','dd','win','dayWin','allWin','payoff','wins','losses','even','profitFactor','util','net','fees','slip'];
const values=x=>fields.map(k=>x[k]);
csv('尾盘分值对照',['区间','筛选条件','尾盘满分',...metricNames,'基础分达标','尾盘元','隔夜元','次晨元','毛利元','同组额外排除日'],
  [...stages,...months].flatMap(s=>['pair','wide'].flatMap(k=>['old','now'].map(side=>{
    const p=s[k],v=p[side];
    return [s.label,k==='pair'?'当前':'早期宽筛选',side==='old'?8:15,...values(v),v.above,v.tail,v.overnight,v.morning,v.gross,p.excluded.join('、')];
  }))));
csv('持仓变化',['信号日','代码','简称','旧尾盘分','新尾盘分','旧基础分','新基础分','原股数','新股数','原净利元','新净利元','净差元'],
  changes.map(v=>[v.d,v.code,v.name,v.oldTail,v.tail,v.oldScore,v.score,v.before,v.after,v.oldNet,v.net,v.delta]));
csv('分期业绩',['区间',...metricNames,...benchmarks],[...stages,...months].map(x=>[x.label,...values(x),...benchmarks.map(k=>x.bench[k])]));
csv('逐日收益',['信号日','卖出日','阶段','原池粗筛含送转补充','扩围新增','日内条件通过','评估数','基础分达标','结算状态','成交笔数','投入元','净盈亏元','日收益率','累计收益率','回撤率','税费元','滑点元',...benchmarks,'持股代码','未结算原因'],
 all.map(r=>{
  const b=r.books.base,t=stages[0].trend.find(t=>t.d===r.d),v=valid(r);
  return [r.d,r.next,phase(r.d),r.coarse,r.extra,r.passed,r.above==null?null:r.candidates.length,r.above,v?(b.count?'交易':'空仓'):'未结算',
    b.count,v?b.invest/100:null,v?b.net/100:null,b.ret,t?.ret,t?.dd,v?b.fees/100:null,v?b.slip/100:null,
    ...benchmarks.map(k=>k==='候选等权'&&r.above==null?null:r.bench[k]),b.codes,b.issues?.join('，')];
 }));
csv('逐笔交易',['信号日','卖出日','代码','简称','排名','基础分','加分','排名分','买入时间','买入价元','股数','买入金额元','当日收盘元','次日开盘元','卖出信号','卖出时间','卖出价元','原因','尾盘元','隔夜元','次晨元','毛利元','税费元','滑点元','净利元','单笔净收益率','本金贡献bp','压力损失元'],
 trades.map(t=>[t.d,t.next,t.code,t.name,t.rank,t.score,t.bonus,t.rankScore,t.buyTime,t.entryCents/100,t.shares,t.amountCents/100,t.closeCents/100,t.openCents/100,t.signalTime,t.sellTime,t.exitCents/100,t.reason,t.tailCents/100,t.overnightCents/100,t.morningCents/100,t.grossCents/100,t.feesCents/100,t.slippageCents/100,t.netCents/100,t.returnPct/100,t.contributionBps,t.stressCents/100]));
csv('候选分数明细',['信号日','代码','简称','组合已结算','排名','基础分','分组','涨停加分','涨停覆盖天数','排名分',...Object.values(factors).map(k=>k+'得分'),'信号价元','涨幅%','量比','换手%','振幅%','流通市值亿','日内位置','MA20乖离%','参考委托状态','参考股数','参考买入价元','参考卖出价元','参考净收益率','原因','原方案买入'],
 all.flatMap(r=>r.candidates.map(x=>[r.d,x.code,x.name,valid(r)?'是':'否',x.rank,x.score,classify(x.score),x.bonus,x.checkedDays,x.rankScore,...Object.values(x.parts),x.price,x.pct,x.vr,x.turnover,x.amplitude,x.mv,x.position,x.bias20,x.status,x.shares,x.entry?x.entry/100:null,x.sell?x.sell/100:null,x.ret,x.reason,valid(r)?(r.books.base.trades.some(t=>t.code===x.code)?'是':'否'):null])));
csv('分数分组',['区间','基础分','候选数','可结算数','平均净收益率','胜率'],stages.flatMap(s=>s.score.groups.map(g=>[s.label,g.label,g.n,g.settled,g.avg,g.win])));
csv('因子诊断',['区间','因子','满分','均分','秩相关可用天数','平均秩相关','95%下界','95%上界','正相关日占比'],
 stages.flatMap(s=>Object.entries(s.score.profiles).map(([k,v])=>[s.label,factors[k]??'基础分',maxima[k]??total,v.value,v.n,v.avg,v.ci?.[0],v.ci?.[1],v.positive])));
csv('参数敏感性',['区间','编号','类型','调整项',...metricNames,'同日原方案收益率','同日收益差','收益差95%下界','收益差95%上界','回撤改善','换股日','净利变化日'],
 tests.flatMap(t=>t.stats.map((s,i)=>[labels[i],t.id,t.group,t.label,...values(s),s.baseline,s.delta,s.ci?.[0],s.ci?.[1],s.ddDiff,s.swaps,s.altered])));
csv('方案逐日对照',['信号日','编号','调整项','原方案净利元','本方案净利元','可配对','持股代码','问题'],
 all.flatMap(r=>tests.map(t=>{const b=r.books[t.id];return [r.d,t.id,t.label,valid(r)?r.books.base.net/100:null,valid(r,t.id)?b.net/100:null,valid(r)&&valid(r,t.id)?'是':'否',b?.codes,b?b.issues?.join('，'):'无同期 1 分钟指数'];})));
csv('未买入原因',['信号日','股票代码','原因'],included.flatMap(r=>r.books.base.skipped.map(x=>[r.d,x.code,x.reason])));
csv('缺失与核验',['信号日','代码','环节或方案','粗筛范围','情况','处理'],all.flatMap(r=>r.issues.map(q=>[q.d,q.code,q.stage,q.scope,q.reason,q.impact])));
const extraPath=JSON.parse(readFileSync(join(cache,'extra.json')));
csv('补充粗筛清单',['信号日','代码','简称','补充原因'],extraPath.filter(x=>x.hits.some(k=>['涨幅低','涨幅高','振幅','送转补充'].includes(k))).map(x=>[x.d,x.code,x.name,x.hits.filter(k=>['涨幅低','涨幅高','振幅','送转补充'].includes(k)).join('、')]));
csv('数据覆盖',['信号日','原池含送转补充','其中送转补充','额外','信号日通过核验','存档排除','次日通过核验','均价越界记录数','最大成交量相对差','最大成交额相对差','一分钟指数改分数','原方案可结算'],
 all.map(r=>[r.d,r.coarse,r.corrected,r.extra,r.checks,r.excluded,r.okNext,r.warnings,r.maxVolDiff,r.maxAmountDiff,r.scoreChanges,valid(r)?'是':'否']));
console.log(dest,stages[0].days,stages[0].n,pct(stages[0].total),'净利润',num(stages[0].net));
