import {DEFAULT_PARAMS} from '../../lib/engine.js';
import {compareV2,round} from '../../lib/strategy.js';
import {originalFilters} from './baseline.mjs';
export const setup={
  ...DEFAULT_PARAMS,capital:100000,topN:3,maxPositionPct:35,cashBufferPct:20,
  market:{...DEFAULT_PARAMS.market,provider:'klineapi'},
  params:{...DEFAULT_PARAMS.params,toi_enabled:false,buy_ratio_min:0}
};
export const factors={s1:'涨幅',s2:'量比',s3:'换手率',s5:'放量持续性',s6:'均线',s7:'分时强度',s8:'尾盘新高',x2:'收位与尾盘质量'};
export const maxima={s1:5,s2:10,s3:10,s5:15,s6:15,s7:15,s8:15,x2:10};
export const total=Object.values(maxima).reduce((s,x)=>s+x,0);
export const cases=[];
function add(id,group,label,change={}){
  const {params,risk,plan,topN}=change;
  const config={...setup,params:{...setup.params,...params},plan:{...setup.plan,...plan},risk:{...setup.risk,...risk},topN:topN??setup.topN};
  cases.push({id,group,label,config,...change});
}
add('base','原方案','当前筛选 · 15 分',{detail:true});
add('eight','尾盘分值对照','当前筛选 · 8 分',{legacy:true,detail:true});
add('wide15','尾盘分值对照','早期宽筛选 · 15 分',{params:originalFilters,rescreen:true,detail:true});
add('wide8','尾盘分值对照','早期宽筛选 · 8 分',{params:originalFilters,rescreen:true,legacy:true,detail:true});
for(const n of [0,60,65,68,70,74,76,78,80])add('min'+n,'基础分门槛',n?n+' 分':'无分数门槛',{params:{min_score:n}});
for(const [key,title] of Object.entries(factors)){
  for(const scale of [0,.5,.8,1.2,1.5])add(key+'-'+Math.round(scale*100),'分值分配',title+' '+(scale?(scale>1?'+':'−')+Math.round(Math.abs(1-scale)*100)+'%':'移除'),{key,scale});
}
add('equal','分值分配','八项等权',{equal:true});
add('gene0','排名加分','取消涨停加分',{params:{limit_up_bonus:0},rescreen:true});
for(const [id,group,label,params,extra] of [
  ['pct2','涨幅','2%–6%',{pct_min:2},'涨幅低'],['pct25','涨幅','2.5%–6%',{pct_min:2.5}],
  ['pct5','涨幅','3%–5%',{pct_max:5}],['pct7','涨幅','3%–7%',{pct_max:7},'涨幅高'],
  ['vr18','量比','≥ 1.8',{vr_min:1.8}],['vr22','量比','≥ 2.2',{vr_min:2.2}],
  ['to4','换手率','4%–8%',{turnover_min:4}],['to5','换手率','5%–8%',{turnover_min:5}],['to10','换手率','3%–10%',{turnover_max:10}],
  ['mv50','流通市值','50–200 亿',{mv_min:50}],['mv150','流通市值','80–150 亿',{mv_max:150}],
  ['amp2','振幅','2%–7%',{amp_min:2},'振幅'],['amp4','振幅','4%–7%',{amp_min:4}],['amp9','振幅','3%–9%',{amp_max:9}],
  ['s770','分时强度','强势占比 70%',{s7_ratio:70}],['s790','分时强度','强势占比 90%',{s7_ratio:90}],
  ['newHigh','尾盘新高','必须新高且企稳',{s8_required:true}],['ma','均线','必须多头排列',{s6_required:true}],
]) add(id,group,label,{params,extra,rescreen:true});
for(const n of [3,5,15,20])add('top'+n,'入榜数量','前 '+n+' 名',{params:{top_n:n}});
for(const n of [1,2,4,5])add('hold'+n,'持股上限',n+' 只',{topN:n});
for(const [id,label,risk] of [
  ['bias8','MA20 乖离 ≤ 8%',{maxBias20:8}],['bias15','MA20 乖离 ≤ 15%',{maxBias20:15}],
  ['tail','开启尾盘质量过滤',{tailFilter:true}],['lowRisk','单票 0.3% / 组合 0.8%',{singlePct:.3,portfolioPct:.8}],
  ['highRisk','单票 0.7% / 组合 1.6%',{singlePct:.7,portfolioPct:1.6}]
])add(id,'风控',label,{risk});
for(const n of [0,10,15,20])add('slip'+n,'单边滑点',n+' bp',{risk:{slippageBps:n}});
for(const t of ['0935','1000'])add('exit'+t,'退出时间',t==='0935'?'固定 09:35':'固定 10:00',{exit:t});
add('idx','指数频率','股票和指数均为 1 分钟',{one:true,rescreen:true});
export function reweight(top,c){
  if(!c.key&&!c.equal)return top;
  return top.map(s=>{
    const score=round(c.equal?Object.keys(factors).reduce((a,k)=>a+s.steps[k].score/maxima[k],0)*total/8:
      (s.score+(c.scale-1)*s.steps[c.key].score)*total/(total+(c.scale-1)*maxima[c.key]));
    return {...s,score,quant_score:score,rank_score:round(score+s.factor_bonus)};
  }).sort(compareV2);
}
