"""Generate an offline report and a portable, allowlisted research bundle."""
import argparse
import json
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED
from samples import read_csv, HERE

PAGE = """<!doctype html>
<html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>低开风险预测 · M1 与 M2 验证</title>
<style>
*{box-sizing:border-box}body{margin:0;background:#f3f7f7;color:#152f3c;font:15px/1.65 system-ui,sans-serif;font-variant-numeric:tabular-nums}
main{max-width:1090px;padding:28px 18px;margin:auto}header,section{border-radius:14px;padding:24px 28px;margin-bottom:18px}
header{background:#103744;color:#fff}h1{font-size:clamp(22px,3vw,31px);margin:9px 0}h2{font-size:19px;margin:0 0 12px}
p{margin:8px 0}header p{color:#d1e5eb}header small{color:#96ead8;letter-spacing:.8px}
section{background:white;border:1px solid #dfe8e9}small,.hint{font-size:13px;color:#526c76}
nav,.head{display:flex;align-items:center;gap:12px;flex-wrap:wrap}.head{justify-content:space-between}
label{color:#47616b;font-size:13px}select{font:inherit;font-size:14px;padding:7px 10px;margin-left:6px;color:#075950;border:1px solid #bbd0cf;border-radius:6px;background:white}
#stats{margin:14px 0;color:#007368;font-weight:600}.scroll{overflow-x:auto;margin:10px 0 14px}
table{border-collapse:collapse;text-align:right;font-size:14px;width:100%;white-space:nowrap}
td,th{padding:9px 11px;border-bottom:1px solid #e0e8e8}th{font-weight:500;color:#54717c;background:#f6f9fa}
tr td:first-child,tr th:first-child{text-align:left}tr.focus{background:#e6f7f2;color:#065d50;font-weight:600}
aside{padding:12px 16px;background:#fff7e6;color:#704018;border-radius:8px;font-size:14px}
.grid{display:grid;grid-template-columns:repeat(3,1fr);gap:16px;margin:16px 0}
.card{padding:14px;border:1px solid #dce9e8;border-radius:10px}.bar{display:flex;gap:10px;align-items:center;font-size:13px;margin-top:8px}
.track{flex:1;background:#ecf1f2;border-radius:3px;overflow:hidden}i{height:9px;display:block}strong{color:#016e60}
details{padding-top:12px}summary{color:#00675e;cursor:pointer;font-weight:600}footer{color:#526c76;font-size:13px;padding:0 10px 20px}
@media(max-width:740px){.grid{grid-template-columns:1fr}main{padding:12px 8px}section,header{padding:16px}td,th{padding:8px}}
</style>
<main><header><small>次日低开风险　/　V3 研究　/　2026.12.23 快照</small>
<h1>加入三项日线特征，候选股风险排序改善</h1>
<p>M1 强势模型在 149 条候选中表现最好。M2 单独使用时低估了尾盘候选的风险。两个模型均保留在研究目录，当前插件和交易规则未变。</p></header>
<section><h2>01　同一批 KLineAPI 候选</h2>
<nav>
<label>目标<select id="event"><option>大幅低开</option><option>低开</option></select></label>
<label>期间<select id="period"><option>合计</option><option>2026-10</option><option>2026-11</option><option>2026-12</option></select></label>
<label>范围<select id="scope"><option>全部候选</option><option>基础分达标</option><option>原策略买入</option></select></label>
</nav>
<div id="stats"></div><div class="scroll" id="compare"></div>
<p class="hint">AUC 越高，排序越好。Brier 越低，概率误差越小。按日等权会让候选多的交易日和候选少的交易日权重相同。差值相对同类 V2 基线，M2 对比分组基线。区间按 5 个交易日分块重采样 3,000 次，仅在合计行展示。缺少正例或负例时不计算 AUC。</p>
<details><summary>分别加入一项特征，效果如何</summary><div class="scroll" id="single"></div>
<p class="hint">三项特征均使用截至前一交易日的日线。单项结果用于分析，区间未校正多重比较。</p></details></section>
<section><div class="head"><h2>02　风险分组与实际发生率</h2>
<select id="arm" aria-label="选择分组模型"><option>M1强势</option><option>M1分组</option><option>M2长期日线</option><option>V2强势</option><option>V2分组</option></select></div>
<div id="cards" class="grid"></div>
<p class="hint">以上两部分共用目标、期间和范围。低、中、高组按每月冻结前已知的 V2 候选预测分布第 20、80 百分位划分。M2 仅借用这个分组方法，概率未经候选池校准。</p>
<aside>10–12 月属于已查看过的开发验证期。M1 的组合特征在三个月均降低了大幅低开 Brier，但总体差值的 95% 区间仍跨零。原策略买入只有 21 笔，发生 3 次大幅低开，不能据此判断减仓收益。</aside>
</section>
<section><h2>03　长期日线模型的独立验证</h2>
<p>M2 的最终训练集覆盖 4,809 个代码、7,613,924 个股票日。标签截至 2026-06-30。下方各期分别重训，未让验证期的开盘结果参与当期拟合。</p>
<div id="annual" class="scroll"></div>
<p class="hint">年度验证覆盖沪深主板和创业板。历史频率基准对每只股票使用训练期相同的事件率。以下两张表只跟随目标切换。</p>
<h2>04　迁移到 2026 年下半年 KLineAPI 主库</h2>
<div id="transfer" class="scroll"></div>
<aside>下半年三个范围相互重叠。主库受历史下载规则限制，强势股与 V2 候选均经盘中筛选。M2 只看到截至昨日的行情，基础概率不宜直接替代尾盘模型。</aside>
</section>
<footer>大幅低开指次日正式开盘价较信号日收盘价下跌至少 1%。全部低开包含大幅低开。分钟特征截至 14:49。日线为腾讯不复权快照，分钟与下半年验证标签来自 KLineAPI 主数据库。研究观察用途。</footer></main>
<script>
const data=__DATA__;
const el=id=>document.getElementById(id);
const rows=(a)=>a.filter(r=>r.目标===el('event').value);
const filtered=a=>rows(a).filter(r=>r.期间===el('period').value&&r.范围===el('scope').value);
const pct=v=>(100*Number(v)).toFixed(1)+'%';
const num=(v,k=4)=>v==null||v===''?'—':Number(v).toFixed(k);
const count=v=>Number(v).toLocaleString('en-US');
const table=(id,headers,values)=>{el(id).innerHTML='<table><thead><tr>'+headers.map(s=>'<th>'+s+'</th>').join('')+'</tr></thead><tbody>'+
 values.map(a=>'<tr class="'+(a[0]==='M1强势'?'focus':'')+'">'+a.map(s=>'<td>'+s+'</td>').join('')+'</tr>').join('')+'</tbody></table>'};
const line=(title,value,color)=>'<div class="bar">'+title+'<div class="track"><i style="background:'+color+';width:'+pct(value)+'"></i></div>'+pct(value)+'</div>';
function show(){
 const a=filtered(data.metrics),base=a[0],names=['V2分组','M1分组','V2强势','M1强势','M2长期日线'];
 el('stats').textContent=base?base.交易日+' 个有效交易日　'+base.可验证+' / '+base.预测数+' 条可验证　'+base.事件数+' 次事件　实际发生率 '+pct(base.实际率):'无有效样本';
 const render=(id,b)=>table(id,['模型','预测均值','AUC ↑','Brier ↓','按日等权 ↓','误差差值','差值 95% 区间'],b.map(r=>[
 r.模型,pct(r.预测均值),num(r.AUC,3),num(r.Brier),num(r.按日等权Brier),r.模型===r.对照?'基线':num(r.误差差值,5),
 r.差值下界?'['+num(r.差值下界)+', '+num(r.差值上界)+']':'—']));
 render('compare',a.filter(r=>names.includes(r.模型)));
 render('single',a.filter(r=>r.模型!=='M2长期日线'));
 const bins=filtered(data.groups).filter(r=>r.模型===el('arm').value);
 el('cards').innerHTML=['低','中','高'].map(level=>{
  const r=bins.find(v=>v.组别===level);
  return '<div class="card"><b>'+level+'风险组</b>　'+(r?'<small>'+r.事件数+' / '+r.样本+' 次</small>'+line('预测',r.预测均值,'#5077a4')+line('实际',r.实际率,'#008273'):'无样本')+'</div>';
 }).join('');
 table('annual',['验证期','训练数','验证数','预测均值','实际率','AUC ↑','Brier ↓','历史频率 Brier'],rows(data.annual).map(r=>[
 r.验证始.slice(0,4)+(r.验证始.startsWith('2026')?' 上半年':''),count(r.训练数),count(r.样本),pct(r.预测均值),pct(r.实际率),num(r.AUC,3),num(r.Brier),num(r.历史频率Brier)]));
 table('transfer',['范围','有预测 / 配对数','预测均值','实际率','AUC ↑','Brier ↓','历史频率 Brier'],rows(data.transfer).map(r=>[
 r.范围,count(r.有效预测数)+' / '+count(r.配对数),pct(r.预测均值),pct(r.实际率),num(r.AUC,3),num(r.Brier),num(r.训练历史频率Brier)]));
}
document.querySelectorAll('select').forEach(s=>s.addEventListener('change',show));show();
</script></html>"""


def write(folder):
    files = dict(metrics='候选验证',groups='分组校准',annual='M2年度向前验证',transfer='M2主库迁移')
    data = {k:read_csv(folder/(v+'.csv')) for k,v in files.items()}
    report = folder/'低开风险验证.html'
    report.write_text(PAGE.replace('__DATA__',json.dumps(data,ensure_ascii=False)),encoding='utf8')
    names = [*(name+'.csv' for name in files.values()),'候选滚动预测.csv','M1缺失统计.csv','数据审计.json',
             '逐月模型.json','M2分期模型.json','运行配置.json','models/M1强势.json','models/M1分组.json',
             'models/M2长期日线.json',report.name]
    bundle = folder.parent/(folder.name+'-研究结果.zip')
    with ZipFile(bundle,'w',compression=ZIP_DEFLATED) as z:
        for n in names:
            z.write(folder/n,n)
        z.write(HERE.parents[2]/'docs'/'低开预测-V3日线.md','说明.md')
    print(report,bundle)


if __name__=='__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('folder',type=Path)
    write(parser.parse_args().folder)
