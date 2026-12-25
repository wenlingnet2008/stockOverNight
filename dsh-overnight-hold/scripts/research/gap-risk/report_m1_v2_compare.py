"""Build an offline HTML comparison of the frozen V2 and M1 models."""
import json
from html import escape
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[3]
OUT = ROOT / "outputs/gap-risk/v3-m1-m2"
V2 = ROOT / "outputs/gap-risk/klineapi-v2/models"


def read_csv(path):
    import csv
    with path.open(encoding="utf-8-sig", newline="") as f:
        return list(csv.DictReader(f))


def load(path):
    return json.loads(path.read_text(encoding="utf-8-sig"))


def model_summary():
    current = {"group": load(V2 / "分组模型.json"), "strong": load(V2 / "强势模型.json")}
    m1 = {
        "group": load(OUT / "models/M1分组.json"),
        "strong": load(OUT / "models/M1强势.json"),
    }
    return {
        "V2分组": current["group"],
        "M1分组": m1["group"],
        "V2强势": current["strong"],
        "M1强势": m1["strong"],
    }


def build_data():
    metrics = read_csv(OUT / "候选验证.csv")
    calibration = read_csv(OUT / "分组校准.csv")
    predictions = read_csv(OUT / "候选滚动预测.csv")
    names = ["V2分组", "M1分组", "V2强势", "M1强势"]
    keep = [r for r in metrics if r["模型"] in names]
    # The report keeps the same 152 predictions and 149 confirmed outcomes for
    # every model, so the paired comparison can be reproduced from this file.
    return {
        "metrics": keep,
        "calibration": [
            r for r in calibration if r["模型"] in names
        ],
        "predictions": [
            r for r in predictions if r["模型"] in names
        ],
        "models": model_summary(),
        "meta": {
            "valid": 149,
            "total": 152,
            "days": 43,
            "deepEvents": 55,
            "source": "KLineAPI 主数据库分钟标签 + 腾讯不复权日线特征",
            "snapshot": "2026-12-23",
        },
    }


PAGE = r"""<!doctype html>
<html lang="zh-CN">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>低开风险 · M1 与 V2 历史验证及参数</title>
<style>
:root{color-scheme:light;--ink:#17313c;--muted:#5a737c;--line:#dce7e8;--paper:#fff;--bg:#f3f8f8;--teal:#087d71;--blue:#3d6ea8;--orange:#d87325;--red:#b94848;--soft:#e8f5f2}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:14px/1.6 -apple-system,BlinkMacSystemFont,"PingFang SC","Microsoft YaHei",sans-serif;font-variant-numeric:tabular-nums}
main{max-width:1240px;margin:auto;padding:24px 18px 40px}header,section{background:var(--paper);border:1px solid var(--line);border-radius:15px;margin-bottom:16px;padding:22px 25px}
header{background:#103744;color:white;border:0}h1{font-size:clamp(22px,3vw,31px);margin:4px 0 8px}h2{font-size:19px;margin:0 0 12px}h3{font-size:16px;margin:18px 0 8px}p{margin:7px 0}header p{color:#d5e9eb}header small{color:#9af0dc;letter-spacing:.6px}
.controls{display:flex;gap:13px;flex-wrap:wrap;align-items:center}.controls label{color:var(--muted);font-size:13px}.controls select{font:inherit;color:var(--ink);background:white;border:1px solid #bcd2d2;border-radius:7px;padding:7px 10px;margin-left:5px}
.summary{display:grid;grid-template-columns:repeat(4,1fr);gap:12px;margin:16px 0}.stat{border:1px solid var(--line);border-radius:10px;padding:13px;background:#fbfdfd}.stat b{display:block;color:var(--muted);font-size:12px}.stat strong{font-size:23px;color:var(--teal)}
.scroll{overflow:auto}.grid{display:grid;grid-template-columns:minmax(0,1.25fr) minmax(360px,.9fr);gap:16px}.card{border:1px solid var(--line);border-radius:10px;padding:14px}
table{width:100%;border-collapse:collapse;white-space:nowrap;text-align:right}th,td{padding:8px 9px;border-bottom:1px solid #e4eded}th{background:#f6faf9;color:var(--muted);font-weight:550}th:first-child,td:first-child{text-align:left}tr.focus{background:var(--soft);font-weight:600}td.good{color:var(--teal);font-weight:650}td.warn{color:var(--orange);font-weight:650}
.hint{color:var(--muted);font-size:12px}.notice{padding:11px 14px;border-radius:8px;background:#fff5e6;color:#754316;margin-top:12px}
svg{width:100%;height:auto;display:block;background:#fbfdfd;border:1px solid var(--line);border-radius:9px}.chart{padding:8px 0}.legend{display:flex;gap:14px;flex-wrap:wrap;color:var(--muted);font-size:12px;margin:7px 0}.dot{display:inline-block;width:10px;height:10px;border-radius:50%;margin-right:4px}
.params{display:grid;grid-template-columns:minmax(0,1fr) 280px;gap:15px}.param-side{border:1px solid var(--line);border-radius:10px;padding:14px}.param-side b{display:block;margin-bottom:5px}.param-side ul{margin:8px 0;padding-left:19px;color:var(--muted);font-size:13px}
footer{color:var(--muted);font-size:12px;padding:0 5px}.pair{color:var(--muted);font-size:12px}.pill{display:inline-block;border-radius:6px;padding:1px 7px;background:var(--soft);color:var(--teal);font-size:12px}
@media(max-width:850px){.grid,.params{grid-template-columns:1fr}.summary{grid-template-columns:repeat(2,1fr)}}@media(max-width:560px){main{padding:11px 8px}.summary{grid-template-columns:1fr 1fr}header,section{padding:16px}.controls label{width:100%}.controls select{width:calc(100% - 72px)}}
</style>
<main>
<header><small>次日低开风险 / 历史验证与参数对比 / 研究快照 __SNAPSHOT__</small>
<h1>M1 与原 V2 模型对比</h1>
<p>同一批 2026 年 10–12 月 KLineAPI 候选上，对照原插件 V2 分组、V2 强势和加入三项日线特征后的 M1 两个模型。历史回放使用当月事前冻结的权重。</p></header>
<section>
<div class="controls">
<label>预测目标<select id="event"><option value="大幅低开">大幅低开（≥1%）</option><option value="低开">全部低开</option></select></label>
<label>样本范围<select id="scope"><option value="全部候选">全部候选</option><option value="基础分达标">基础分达标</option><option value="原策略买入">原策略买入</option></select></label>
<label>参数模型<select id="arm"><option value="group">分组模型</option><option value="strong">强势模型</option></select></label>
<label>参数目标<select id="paramTarget"><option value="deep">大幅低开 logit</option><option value="minor">低开不足 1% logit</option></select></label>
</div>
<div id="summary" class="summary"></div>
</section>
<section><h2>1. 历史验证准确性</h2><p class="hint">AUC 越高，风险排序越好。Brier 越低，概率误差越小。所有模型共用 152 条预测，其中 149 条有可靠次日开盘标签。</p>
<div class="grid"><div class="card"><h3>AUC</h3><div id="aucChart" class="chart"></div></div><div class="card"><h3>Brier 误差</h3><div id="brierChart" class="chart"></div></div></div>
<div id="metricTable" class="scroll"></div>
</section>
<section><h2>2. 按月验证与校准</h2><div class="grid"><div class="card"><h3>月度 Brier</h3><div id="monthChart" class="chart"></div></div><div class="card"><h3>风险组预测与实际</h3><div id="calChart" class="chart"></div></div></div>
<div id="monthTable" class="scroll"></div>
</section>
<section><h2>3. 模型参数图表</h2><p class="hint">柱形是标准化输入后的多项逻辑回归系数。正值表示该特征提高对应类别的 logit，负值表示降低。M1 额外加入日波动20、缺口波动20、动量5。系数不是单独的概率变化，最终概率还受截距、其他特征和 softmax 共同影响。</p>
<div class="params"><div class="card"><div id="paramChart" class="chart"></div></div><div id="paramSide" class="param-side"></div></div>
<div id="paramTable" class="scroll" style="margin-top:14px"></div>
</section>
<section><h2>4. 结论与边界</h2><div class="notice">M1 强势模型在本次开发验证期的 AUC 为 0.7240、Brier 为 0.21431，优于原 V2 强势模型的 0.6696 和 0.22008。M1 分组模型的 AUC 为 0.7002、Brier 为 0.22150，优于原 V2 分组模型的 0.6524 和 0.22916。两组 Brier 差值的 95% 区间都仍包含零，因此这是一项研究优势，尚不能视为已经通过前瞻验证。</div><p class="hint">原策略买入子集只有 21 笔、3 次大幅低开。10–12 月数据已用于开发观察，不能当作完全盲测。插件 1.1.0 起使用 M1，历史对照保留 V2 冻结参数。</p></section>
<footer>标签与分钟特征来自 KLineAPI 主数据库，日线特征来自腾讯不复权日线。大幅低开按整数分比较，次日开盘价恰好低于等于信号日收盘价的 99% 计入。数据快照 __SNAPSHOT__。</footer>
</main>
<script>
const data=__DATA__;
const names=['V2分组','M1分组','V2强势','M1强势'];
const colors={'V2分组':'#3d6ea8','M1分组':'#087d71','V2强势':'#d87325','M1强势':'#b94848'};
const labels={'V2分组':'原 V2 分组','M1分组':'M1 分组','V2强势':'原 V2 强势','M1强势':'M1 强势'};
const featureNames={'日波动20':'日波动20','缺口波动20':'缺口波动20','动量5':'动量5'};
const $=id=>document.getElementById(id),pct=x=>(100*Number(x)).toFixed(2)+'%',num=(x,n=4)=>x==null||x===''?'—':Number(x).toFixed(n),count=x=>Number(x).toLocaleString('zh-CN');
const metric=(model,event,scope,period='合计')=>data.metrics.find(r=>r.模型===model&&r.目标===event&&r.范围===scope&&r.期间===period);
const all=(event,scope)=>names.map(n=>metric(n,event,scope)).filter(Boolean);
function bars(items,key,max,format){
 const w=620,h=Math.max(168,items.length*44+42),left=145,right=70,top=20,bottom=24,iw=w-left-right,ih=h-top-bottom;
 let s='<svg viewBox="0 0 '+w+' '+h+'" role="img">';
 s+='<line x1="'+left+'" y1="'+top+'" x2="'+left+'" y2="'+(h-bottom)+'" stroke="#dce7e8"/>';
 items.forEach((r,i)=>{const y=top+i*44+9,v=Number(r[key]),ww=Math.max(0,Math.min(1,v/max))*iw;
  s+='<text x="'+(left-8)+'" y="'+(y+13)+'" text-anchor="end" fill="#536d75" font-size="12">'+labels[r.模型]+'</text>';
  s+='<rect x="'+left+'" y="'+y+'" width="'+ww.toFixed(1)+'" height="22" rx="4" fill="'+colors[r.模型]+'"/>';
  s+='<text x="'+(left+ww+7).toFixed(1)+'" y="'+(y+15)+'" fill="#17313c" font-size="12">'+format(v)+'</text>';
 });
 s+='<text x="'+left+'" y="'+(h-6)+'" fill="#8aa0a5" font-size="11">0</text><text x="'+(w-right)+'" y="'+(h-6)+'" text-anchor="end" fill="#8aa0a5" font-size="11">'+format(max)+'</text></svg>';
 return s;
}
function render(){
 const event=$('event').value,scope=$('scope').value,items=all(event,scope),deep=event==='大幅低开';
 const base=items.find(r=>r.模型==='V2分组'),best=items.slice().sort((a,b)=>Number(a.Brier)-Number(b.Brier))[0];
 $('summary').innerHTML=[
  ['有效样本',base?count(base.可验证)+' / '+count(base.预测数):'—'],
  ['实际发生率',base?pct(base.实际率):'—'],
  ['最佳 AUC',items.length?labels[items.slice().sort((a,b)=>Number(b.AUC)-Number(a.AUC))[0].模型]:'—'],
  ['最佳 Brier',best?labels[best.模型]:'—']
 ].map(a=>'<div class="stat"><b>'+a[0]+'</b><strong>'+a[1]+'</strong></div>').join('');
 $('aucChart').innerHTML=bars(items,'AUC',1,x=>num(x,3));
 $('brierChart').innerHTML=bars(items,'Brier',.30,x=>num(x,4));
 $('metricTable').innerHTML='<table><thead><tr><th>模型</th><th>样本</th><th>事件数</th><th>实际率</th><th>预测均值</th><th>AUC</th><th>Brier</th><th>按日等权 Brier</th><th>相对对应 V2</th></tr></thead><tbody>'+
 items.map(r=>{const v=Number(r.误差差值),cls=r.模型.startsWith('M1')&&v<0?'good':r.模型.startsWith('M1')&&v>0?'warn':'';
 return '<tr class="'+(r.模型==='M1强势'?'focus':'')+'"><td>'+labels[r.模型]+'</td><td>'+count(r.可验证)+'</td><td>'+count(r.事件数)+'</td><td>'+pct(r.实际率)+'</td><td>'+pct(r.预测均值)+'</td><td>'+num(r.AUC,4)+'</td><td>'+num(r.Brier,5)+'</td><td>'+num(r.按日等权Brier,5)+'</td><td class="'+cls+'">'+(r.模型.startsWith('V2')?'基线':num(v,5)+' ['+num(r.差值下界,5)+', '+num(r.差值上界,5)+']')+'</td></tr>'}).join('')+'</tbody></table>';
 const monthly=data.metrics.filter(r=>names.includes(r.模型)&&r.目标===event&&r.范围===scope&&r.期间!=='合计');
 $('monthTable').innerHTML='<table><thead><tr><th>月份</th>'+names.map(n=>'<th>'+labels[n]+' Brier</th>').join('')+'</tr></thead><tbody>'+['2026-10','2026-11','2026-12'].map(m=>'<tr><td>'+m+'</td>'+names.map(n=>{const r=monthly.find(x=>x.期间===m&&x.模型===n);return '<td>'+num(r?.Brier,5)+'</td>'}).join('')+'</tr>').join('')+'</tbody></table>';
 const maxMonth=.30,w=620,h=210,left=46,right=20,top=18,bottom=42,iw=w-left-right,ih=h-top-bottom;
 let ms='<svg viewBox="0 0 '+w+' '+h+'">';
 [0,.1,.2,.3].forEach(v=>{const y=top+ih*(1-v/maxMonth);ms+='<line x1="'+left+'" y1="'+y+'" x2="'+(w-right)+'" y2="'+y+'" stroke="#e5eeee"/><text x="'+(left-7)+'" y="'+(y+4)+'" text-anchor="end" fill="#80969b" font-size="10">'+v.toFixed(2)+'</text>'});
 ['2026-10','2026-11','2026-12'].forEach((m,i)=>{const x=left+(i+.5)*iw/3;names.forEach((n,j)=>{const r=monthly.find(z=>z.期间===m&&z.模型===n),v=Number(r?.Brier||0),bh=ih*v/maxMonth;ms+='<rect x="'+(x-35+j*18)+'" y="'+(top+ih-bh)+'" width="14" height="'+bh+'" rx="2" fill="'+colors[n]+'"/>'});ms+='<text x="'+x+'" y="'+(h-17)+'" text-anchor="middle" fill="#536d75" font-size="11">'+m.slice(5)+'</text>'});ms+='</svg>';$('monthChart').innerHTML=ms;
 const cal=data.calibration.filter(r=>r.期间==='合计'&&r.模型===($('arm').value==='group'?'M1分组':'M1强势')&&r.目标===event&&r.范围===scope);
 const calV=data.calibration.filter(r=>r.期间==='合计'&&r.模型===($('arm').value==='group'?'V2分组':'V2强势')&&r.目标===event&&r.范围===scope);
 let cs='<svg viewBox="0 0 620 220">';['低','中','高'].forEach((g,i)=>{const x=95+i*180,v=cal.find(r=>r.组别===g),b=calV.find(r=>r.组别===g);if(!v)return;cs+='<text x="'+x+'" y="20" text-anchor="middle" fill="#536d75" font-size="12">'+g+'风险</text>';[['V2',b,'#3d6ea8'],['M1',v,'#087d71']].forEach((a,j)=>{const pred=Number(a[1]?.预测均值||0),actual=Number(a[1]?.实际率||0);cs+='<text x="'+(x-55+j*94)+'" y="48" text-anchor="middle" fill="'+a[2]+'" font-size="11">'+a[0]+'</text><rect x="'+(x-82+j*94)+'" y="61" width="66" height="'+(actual*120)+'" fill="'+a[2]+'" opacity=".22"/><line x1="'+(x-49+j*94)+'" y1="181" x2="'+(x-49+j*94)+'" y2="'+(181-pred*120)+'" stroke="'+a[2]+'" stroke-width="8"/><text x="'+(x-49+j*94)+'" y="205" text-anchor="middle" fill="#536d75" font-size="10">预 '+pct(pred)+' / 实 '+pct(actual)+'</text>'})});cs+='</svg>';$('calChart').innerHTML=cs;
 renderParams();
}
function renderParams(){
 const deepIndex=$('event').value==='大幅低开'?1:0;
 const arm=$('arm').value,target=$('paramTarget').value==='deep'?1:0;
 const v2=data.models[arm==='group'?'V2分组':'V2强势'],m1=data.models[arm==='group'?'M1分组':'M1强势'];
 const namesAll=[...new Set([...v2.features,...m1.features])];
 const rows=namesAll.map((f,i)=>{const iv=v2.features.indexOf(f),im=m1.features.indexOf(f);return {f,v:iv<0?null:v2.joint[iv+1][target],m:im<0?null:m1.joint[im+1][target],vm:iv<0?null:v2.mean[iv],mm:im<0?null:m1.mean[im],vs:iv<0?null:v2.scale[iv],ms:im<0?null:m1.scale[im]};});
 const max=Math.max(...rows.flatMap(r=>[Math.abs(r.v||0),Math.abs(r.m||0)]),.1),w=760,h=Math.max(260,rows.length*31+60),left=185,right=45,mid=left+(w-left-right)/2;
 let s='<svg viewBox="0 0 '+w+' '+h+'"><line x1="'+mid+'" y1="18" x2="'+mid+'" y2="'+(h-30)+'" stroke="#9db5b8"/>';
 rows.forEach((r,i)=>{const y=27+i*31,va=Number(r.v||0),ma=Number(r.m||0),bw=(w-left-right)/2-10;s+='<text x="'+(left-8)+'" y="'+(y+11)+'" text-anchor="end" fill="#536d75" font-size="12">'+r.f+'</text>';if(r.v!=null){const ww=(Math.abs(va)/max*bw).toFixed(1),x=va<0?(mid-ww):mid+3;s+='<rect x="'+x+'" y="'+y+'" width="'+ww+'" height="12" fill="#3d6ea8" opacity=".8"/>';}if(r.m!=null){const ww=(Math.abs(ma)/max*bw).toFixed(1),x=ma<0?(mid-ww):mid+3;s+='<rect x="'+x+'" y="'+(y+14)+'" width="'+ww+'" height="12" fill="#087d71" opacity=".86"/>';}s+='';});s+='<text x="'+(mid-4)+'" y="'+(h-8)+'" text-anchor="end" fill="#3d6ea8" font-size="11">V2</text><text x="'+(mid+4)+'" y="'+(h-8)+'" fill="#087d71" font-size="11">M1</text><text x="'+(left+4)+'" y="14" fill="#80969b" font-size="10">负系数</text><text x="'+(w-right-4)+'" y="14" text-anchor="end" fill="#80969b" font-size="10">正系数</text></svg>';$('paramChart').innerHTML=s;
 $('paramSide').innerHTML='<b>'+labels[arm==='group'?'V2分组':'V2强势']+' vs '+labels[arm==='group'?'M1分组':'M1强势']+'</b><span class="pill">目标：'+(target?'大幅低开':'低开不足1%')+'</span><ul><li>V2 训练 '+count(v2.n)+' 条，标签截至 '+v2.lastOpen+'</li><li>M1 训练 '+count(m1.n)+' 条，标签截至 '+m1.lastOpen+'</li><li>V2 '+$('event').value+'低/高分界 '+pct(v2.thresholds[0][deepIndex])+' / '+pct(v2.thresholds[1][deepIndex])+'</li><li>M1 '+$('event').value+'低/高分界 '+pct(m1.thresholds[0][deepIndex])+' / '+pct(m1.thresholds[1][deepIndex])+'</li></ul><span class="hint">图中系数按输入标准化后的 logit 参数绘制。日线特征只在 M1 中存在。</span>';
 $('paramTable').innerHTML='<table><thead><tr><th>特征</th><th>V2 系数</th><th>M1 系数</th><th>系数变化</th><th>V2 均值 / 尺度</th><th>M1 均值 / 尺度</th></tr></thead><tbody>'+rows.map(r=>'<tr><td>'+r.f+'</td><td>'+num(r.v,5)+'</td><td>'+num(r.m,5)+'</td><td>'+num(r.v==null||r.m==null?null:r.m-r.v,5)+'</td><td>'+(r.vm==null?'—':num(r.vm,4)+' / '+num(r.vs,4))+'</td><td>'+(r.mm==null?'—':num(r.mm,4)+' / '+num(r.ms,4))+'</td></tr>').join('')+'</tbody></table>';
}
['event','scope','arm','paramTarget'].forEach(id=>$(id).addEventListener('change',render));render();
</script></html>
"""


def main():
    data = build_data()
    page = (
        PAGE.replace("__SNAPSHOT__", data["meta"]["snapshot"])
        .replace("__DATA__", json.dumps(data, ensure_ascii=False, separators=(",", ":")))
    )
    path = OUT / "M1-V2历史验证与参数.html"
    path.write_text(page, encoding="utf-8")
    print(path)


if __name__ == "__main__":
    main()
