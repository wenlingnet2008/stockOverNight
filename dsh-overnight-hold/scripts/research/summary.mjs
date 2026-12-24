import {num,pct,benchmarks} from './metrics.mjs';
const diff=x=>Number.isFinite(x)?(x>0?'+':'')+(100*x).toFixed(2)+' 个百分点':'—';
const ci=x=>x?x.map(v=>num(v*100)).join(' 至 ')+' 个百分点':'可用日期不足';
const table=(head,rows)=>['| '+head.join(' | ')+' |','|'+head.map(()=>'---').join('|')+'|',...rows.map(r=>'| '+r.join(' | ')+' |')].join('\n');
export function brief(data){
 const {pilot,cover:q,stages,tests,months,segments:a,factors,maxima,source}=data;
 const s=stages[0],z=s.score,ic=z.profiles.score,find=id=>tests.find(x=>x.id===id),idx=find('idx').stats[0];
 const t72=find('base'),threshold=['min0','min60','min65','min68','min70','base','min74','min76','min78','min80'].map(find);
 const sensitivity=tests.filter(t=>!['分值分配','基础分门槛','原方案','指数频率'].includes(t.group));
 const line=(...v)=>v.join('  ');
 const benefit=tests.filter(t=>t.id!=='base'&&t.id!=='idx'&&t.group!=='单边滑点'&&t.stats.slice(1).every(x=>x.days&&x.delta>0));
 const robust=benefit.filter(t=>t.stats[0].ci?.[0]>0);
 const {old,now,ci:pairCI}=s.pair;
 const swap=find('gene0').stats[0],slip=find('slip10').stats[0];
 return [
 '# '+(pilot?'试跑 · ':'')+'尾盘创新高调至 15 分 · 隔夜选股回测',
 line(q.from+' 至 '+q.to+' 发出信号，结算至 '+q.end+'。',q.days+' 个计划交易日中 '+s.days+' 天可核算，空仓 '+s.flat+' 天。'),
 '## 尾盘创新高 8 分与 15 分同日比较',
 '当前筛选为涨幅 3%–6%、量比 ≥2、换手 3%–8%、流通市值 80–200 亿、振幅 3%–7%。第⑧步由 0、2.67、3.2、8 分恢复为 0、5、6、15 分。其余分项原值不变，基础分门槛保持 72 分。下文原方案指本次的 15 分版。',
 table(['尾盘满分','达标数','笔数','尾盘元','隔夜元','次晨元','税费及滑点元','净利润元','胜率','回撤'],[old,now].map((v,i)=>[i?15:8,v.above,v.n,num(v.tail),num(v.overnight),num(v.morning),num(v.fees+v.slip),num(v.net),pct(v.win),pct(v.dd)])),
 '15 分版相对 8 分版毛利变化 '+num(now.gross-old.gross)+' 元，税费及滑点变化 '+num(now.fees+now.slip-old.fees-old.slip)+' 元，净差 '+num(now.net-old.net)+' 元。'+(pairCI?'净差的分块抽样 95% 区间为 '+pairCI.map(n=>num(n)).join(' 至 ')+' 元。':'')+'逐笔差异见「持仓变化.csv」。',
 '早期宽筛选按双方都能结算的 '+s.wide.now.days+' 天单独比较，8 分和 15 分的隔夜毛额分别为 '+num(s.wide.old.overnight)+' 元和 '+num(s.wide.now.overnight)+' 元。'+(s.wide.excluded.length?'额外剔除 '+s.wide.excluded.join('、')+'。':''),
 '## 如何判断 72 分和各项分值',
 '以相同交易日比较，基础分 ≥72 的候选与低分组的平均净收益差为 '+diff(z.gap)+'，有 '+z.paired+' 天同时存在两组。按交易日分块重抽样的 95% 区间为 '+ci(z.ci)+'。'+(z.ci?.[0]>0?'这个样本支持高分组更强，仍须单独验证门槛位置。':z.ci?.[1]<0?'本段样本中高分组偏弱。':'目前无法确认高分组有稳定优势。'),
 '基础分与次晨净收益的平均日内秩相关为 '+num(ic.avg,3)+'，覆盖 '+ic.n+' 天。单日需至少 3 个有效候选且两边均有变动。'+
 '原方案 72 分对应可用 95 分中的 75.8%。外内比 5 分没有可用买卖方向，计 0 分且不设门槛。TOI 关闭。涨停加分只改变排名。',
 '取消涨停排名加分改变 '+swap.swaps+' 日持股，收益差 '+diff(swap.delta)+'。单边滑点从 5 提至 10 bp，收益差 '+diff(slip.delta)+'。',
 '剔除滑点假设后，有 '+benefit.length+' 个调整在三个时段均超过同日原方案，其中 '+robust.length+' 个全期差值区间下界大于零。'+(robust.length?'可优先在未来新样本验证 '+robust.map(t=>t.group+' '+t.label).join('、')+'。':'保留原参数作为研究对照，暂不据此调整实盘。')+' 同时测试多个方案会提高偶然胜出的概率，区间未做多重比较校正。',
 '### 门槛提高后，资金使用有何变化',
 table(['条件','净收益','平均资金使用率','净利 / 累计买入金额','7–9 月收益差','10 月收益差','11–12 月收益差'],['base','min76','min78','min80'].map(id=>{const t=find(id),b=t.stats[0];return [(id==='base'?'':t.group+' ')+t.label,pct(b.total),pct(b.util),pct(b.avgExposureReturn),...t.stats.slice(1).map(x=>diff(x.delta))]})),
 '净利除以累计买入金额，表示每笔按买入金额加权后的平均收益。提高门槛会改变持股数量和资金使用率，需同时观察这个比率。分阶段的差值只在相同日期上计算。',
 '## 原方案与基准',
 table(['策略收益','年化','夏普','索提诺','最大回撤','平均资金使用率'],[[pct(s.total),pct(s.annual),num(s.sharpe),num(s.sortino),pct(s.dd),pct(s.util)]]),
 table(['交易笔数','盈利','亏损','平手','笔胜率','有交易日胜率','盈亏比','盈利因子'],[[s.n,s.wins,s.losses,s.even,pct(s.win),pct(s.dayWin),num(s.payoff),num(s.profitFactor)]]),
 table(benchmarks,[benchmarks.map(k=>pct(s.bench[k]))]),
 '尾盘 '+num(a.tail)+' 元，隔夜 '+num(a.overnight)+' 元，次晨 '+num(a.morning)+' 元。毛利 '+num(a.gross)+' 元，税费 '+num(a.fees)+' 元，滑点 '+num(a.slippage)+' 元，净利 '+num(a.net)+' 元。',
 table(['区间','有效日','笔数','净收益','沪深300','最大回撤','笔胜率','有交易日胜率'],[...stages.slice(1),...months].map(x=>[x.label,x.days,x.n??'—',pct(x.total),pct(x.bench['沪深300']),pct(x.dd),pct(x.win),pct(x.dayWin)])),
 '## 分数与收益',
 '所有通过硬条件、进入深度评估且能结算的候选按约 1 万元、至少 1 手单独模拟，不设最低分或组合风控。均值按股日等权。与上面按可配对日期等权的差值口径不同。',
 table(['分数','候选','可结算','单笔平均净收益','笔胜率'],z.groups.map(g=>[g.label,g.n,g.settled,pct(g.avg),pct(g.win)])),
 '## 门槛测试',
 table(['门槛','成交','收益','最大回撤','对照收益差','7–9 月差','10 月差','11–12 月差'],threshold.map(t=>[t===t72?'72 分':t.label,t.stats[0].n??'—',pct(t.stats[0].total),pct(t.stats[0].dd),...t.stats.map(v=>diff(v.delta))])),
 '## 分值测试',
 '每次只调整一个分项的相对权重，再将全部可观察项目按比例折算到 95 分，重新排名、过门槛、分配仓位和结算。移除只取消该项分值，保留硬筛选与同分规则。表中为相对于同日原方案的收益差，单位为百分点。',
 table(['项目','分值','日均秩相关','移除','−50%','−20%','+20%','+50%'],Object.keys(factors).map(k=>[factors[k],maxima[k],num(z.profiles[k].avg,3),...[0,50,80,120,150].map(n=>num(find(k+'-'+n).stats[0].delta*100))])),
 '## 其他参数',
 table(['项目','调整','配对日','成交','收益','同日收益差','回撤'],sensitivity.map(t=>{const b=t.stats[0];return [t.group,t.label,b.days,b.n??'—',pct(b.total),diff(b.delta),pct(b.dd)]})),
 '## 数据范围与限制',
 '本次未纳入业绩的信号日为 '+data.daily.filter(d=>d.issues).map(d=>d.d).join('、')+'。具体原因见「逐日收益.csv」和「缺失与核验.csv」。',
 ...(data.daily.some(d=>d.d==='2026-10-09'&&d.issues)?['10 月 9 日首分钟大量零成交，部分开高低收或成交量额与日 K 不符，影响前一交易日的退出与当日的信号。为与上一轮对齐，统一排除 8 月 25 日，该日早期宽筛选的 002274 缺少下一交易日开盘依据。收益按可核验日期计算，不能代表缺口日期的实际持仓结果。']:[]),
 '- 沪深主板及创业板共 '+q.baseline+' 个粗筛股日，其中送转口径补入 '+q.corrected+' 个，另加 '+q.extra+' 个股日用于涨幅和振幅放宽测试。信号日 '+q.checked+' 个通过分时核对，'+q.excluded+' 个由同花顺存档确认无法入选。'+q.daysOver80+' 天日内条件通过数超过 80，沿用当前策略的深度校验上限。完整性明细见「缺失与核验.csv」。',
 '- 依据 2026-12-23 的证券快照过滤 ST 和退市简称，可能有幸存者和历史简称偏差。成交量、换手推算的流通股本与盘中真实股本可能不同。腾讯不复权日 K 仅做历史指标、候选边界和价量核验。送转、特殊限价和停牌仍有不确定性。',
 '- 股票用 KLineAPI 1 分钟。14:49 截止，14:50 决策，14:51 至 14:54 依次寻找可成交分钟。次日 09:30 使用日 K 开盘价判定跳空，最早 09:31 成交，09:40 起观察均价线下新低，默认 10:00 强制退出。未模拟盘口深度和排队。次日除权或价格证据冲突不做无依据结算。',
 '- 分时强度的指数部分采用腾讯 5 分钟 45 个共同时间点，股票自身指标保留 229 个分钟点。'+q.idxDays+' 天另有同花顺 1 分钟指数，替换后 '+q.idxN+' 个候选中 '+q.idxDiff+' 个分数发生变化，持股改变 '+(idx.swaps??0)+' 天，收益差 '+diff(idx.delta)+'。',
 '- 固定本金 10 万元，取榜单前 10，最多持 3 只，单票和组合压力上限 0.5% 与 1.2%，预留 20% 现金。佣金万 2.5、最低 5 元，双边过户费万 0.1，卖出印花税万 5，单边滑点 5 bp。按分对账。策略按固定本金累加收益，年化按 242 天折算，夏普和索提诺按零无风险利率、零目标收益计算，含空仓。日胜率分母为有成交的信号日，回撤按结算后净值计算。',
 '- 三个指数按相同信号日收盘至次日收盘连乘，不扣成本。候选等权为逐日可结算候选的平均净收益连乘，无候选时空仓，未限制资金。两类基准的持仓时长或风险敞口与策略不同。',
 '- 分期按信号日划分。历史区间已有部分用于研究，最后两个月仅作时间复核。95% 区间按连续 5 个信号日循环抽样 3,000 次。各参数只比较双方都可结算的日期。CSV 中收益率等以小数存储，列名标有 % 或 bp 的按所示单位。',
 '- 本次只读本地缓存。历史下载日志计 '+source.attempts.reduce((a,b)=>a+b.n,0)+' 次请求尝试，含重试。缓存共 '+source.cache.bars.toLocaleString('zh-CN')+' 根股票分钟 K，含合并请求覆盖的中间日期。研究没有改动交易账户或线上参数。'
 ].join('\n\n')+'\n';
}
