"""Offline KLineAPI research comparison. Requires only generated tables and model JSON."""
import csv
import json
from pathlib import Path
import sys


def render(root):
    def data(filename):
        with (root/filename).open(encoding='utf-8-sig') as f:
            return list(csv.DictReader(f))
    def load(filename):
        return json.loads((root/filename).read_text())
    metrics = data('验证对照.csv')
    cal = data('分组校准.csv')
    stats = load('清洗统计.json')
    sample = data('训练样本.csv')
    arms = ['B0','G2','全池','强势','分组','宽筛分组']
    described = ['历史频率','旧版 G2','全部样本','强势股','分组模型','宽筛分组']
    size = {arm:load('models/'+arm+'模型.json')['n'] for arm in arms[2:]}
    size.update(B0=436, G2=436)
    def metric(arm,period='合计',scope='全部候选',event='大幅低开'):
        row = next(r for r in metrics if (r['模型'],r['期间'],r['范围'],r['目标'])==(arm,period,scope,event))
        return {k:float(v) for k,v in list(row.items())[4:] if v}
    def table(headers, body):
        title = ''.join(f'<th>{h}</th>' for h in headers)
        return f'<div class="wrap"><table><thead><tr>{title}</tr></thead><tbody>{body}</tbody></table></div>'
    def compare(event):
        body = ''
        for arm, name in zip(arms, described):
            a = metric(arm,event=event)
            b = metric(arm,scope='原策略买入',event=event)
            c = metric(arm,scope='基础分达标',event=event)
            highlight = 'chosen' if arm=='分组' else ''
            body += f"""<tr class="{highlight}"><td>{name}</td><td>{size[arm]:,}</td>
            <td>{a['Brier']:.4f}</td><td>{a['AUC']:.3f}</td><td>{c['Brier']:.4f}</td>
            <td>{b['Brier']:.4f}</td><td>{b['AUC']:.3f}</td></tr>"""
        return table(['模型','最终样本','候选误差 ↓','候选 AUC ↑','达标误差 ↓','买入误差 ↓','买入 AUC ↑'],body)
    monthly = ''
    models = load('每月模型.json')
    for month, versions in models.items():
        m = metric('分组',month)
        monthly += f"""<tr><td>{month}</td><td>{versions['分组']['n']:,}</td><td>{m['可验证']:.0f}</td>
        <td>{m['预测均值']:.1%}</td><td>{m['实际率']:.1%}</td><td>{metric('G2',month)['Brier']:.4f}</td>
        <td>{m['Brier']:.4f}</td><td>{metric('强势',month)['Brier']:.4f}</td></tr>"""
    chart=''
    for r in cal:
        if (r['期间'],r['范围'],r['目标'],r['模型']) != ('合计','全部候选','大幅低开','分组'):
            continue
        chart+=f"""<div class="bin"><strong>{r['组别']}风险组</strong>　{r['事件数']} / {r['样本']}"""
        for field,color in [('预测均值','#577aab'),('实际率','#037565')]:
            value = float(r[field])
            chart+=f'<div class="bar">{field}<i style="background:{color};width:{value:.3%}"></i>{value:.1%}</div>'
        chart+='</div>'
    links = ' '.join(f'<a href="{s}.csv">{s}</a>' for s in ['验证对照','分组校准','逐股滚动预测','训练样本','排除记录'])
    files = ' '.join(f'<a href="models/{s}模型.json">{s}模型</a>' for s in arms[2:])
    a = metric('分组')
    b = metric('强势')
    return f"""<!doctype html><html lang="zh-CN"><meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>次日低开预测 · KLineAPI 扩样验证</title>
    <style>
    *{{box-sizing:border-box}}body{{margin:0;background:#f2f5f7;color:#203649;font:15px/1.75 system-ui,sans-serif}}
    main{{max-width:1040px;margin:auto;padding:24px 14px}}section,header{{padding:clamp(16px,3vw,32px);
    margin-bottom:18px;border-radius:14px;background:white}}header{{background:#112e43;color:#fff}}
    small{{letter-spacing:1px;color:#97e4d5}}h1{{font-size:clamp(24px,4vw,36px);line-height:1.35}}
    h2{{margin:0 0 10px;font-size:21px}}h3{{font-size:16px}}p{{max-width:54em}}
    .wrap{{overflow:auto}}table{{width:100%;border-collapse:collapse;white-space:nowrap;font-size:14px}}
    td,th{{text-align:right;border-bottom:1px solid #dae3e9;padding:10px 8px;font-variant-numeric:tabular-nums}}
    th{{color:#4a6479}}td:first-child,th:first-child{{text-align:left}}.chosen{{background:#e5f7f2;color:#035e54;font-weight:650}}
    .bin{{margin:16px 0}}.bar{{display:flex;align-items:center;gap:8px;font-size:13px}}.bar i{{height:13px;border-radius:3px}}
    aside{{background:#fff5dc;padding:14px 18px;border-left:3px solid #d59d32}}a{{color:#05685d;padding:4px;display:inline-block}}
    </style><main><header><small>KLINEAPI　/　1 分钟　/　2026 年 7 月至 12 月</small>
    <h1>用 {len(sample):,} 条样本重训次日低开模型</h1>
    <p>覆盖 {len(set(r['代码'] for r in sample)):,} 只股票、{len(set(r['信号日'] for r in sample))} 个信号日。
    在原策略的 149 条验证候选中，强势股模型的大幅低开概率误差最低。分组模型在原策略买入子集的误差下降，但仅有 3 次大幅低开，继续观察。</p></header>
    <section><h2>低开至少 1% 的预测结果</h2>
    <p>2026 年 10–12 月按月向前验证。149 条有效候选中有 55 次大幅低开，基础分达标 29 条，原策略买入 21 笔。
    Brier 误差越低越好，AUC 越大代表风险排序越准。各行的最终样本量仅用于全期重训。</p>
    {compare('大幅低开')}
    <p>分组模型与旧版的候选误差差值为 {a['差值对G2']:+.4f}，95% 区间为 [{a['G2下界']:+.4f}, {a['G2上界']:+.4f}]。
    强势股模型的差值为 {b['差值对G2']:+.4f}，区间为 [{b['G2下界']:+.4f}, {b['G2上界']:+.4f}]。两者均跨零。区间按连续 5 个交易日分块重采样 3,000 次，未对多方案比较校正。</p>
    <aside>验证月份已用于开发研究。样本数扩大没有增加新的市场周期。保留旧模型，未修改仓位和选股规则。</aside></section>
    <section><h2>分组模型的预测与实际发生率</h2>
    <p>每月用训练期内原 V2 候选预测的第 20、80 百分位划组。平均预测 {a['预测均值']:.1%}，实际发生 {a['实际率']:.1%}。
    高风险组明显低估，不能直接拿概率决定仓位。</p>{chart}
    <h3>按月比较大幅低开误差</h3>
    {table(['月份','分组训练数','验证数','分组预测','实际发生','旧版误差','分组误差','强势误差'],monthly)}
    <h3>辅助目标 · 任何幅度的低开</h3>{compare('低开')}</section>
    <section><h2>训练数据与适用范围</h2>
    <p>KLineAPI 主库有 {stats['主库完整股票日']:,} 个完整股票日，{stats['连续交易日配对']:,} 组具备相邻次日数据。
    剔除 {stats['连续交易日配对']-len(sample):,} 组异常或缺失数据。信号仅用 14:49 及以前行情。以 T 日 15:00 的收盘价和下一交易日首根分钟线的开盘价计算跳空。腾讯日线用于历史特征、交易日历和异常核对。没有使用其他分钟源补齐。</p>
    <p>强势股按 14:49 涨幅 2% 至 8% 筛选。分组模型共享七个特征的系数，分别估计 V2、非 V2 强势股及其他样本的基础概率。模型文件默认预测 V2 候选。主库由历史粗筛和区间下载形成，可能偏向后来出现异动的股票。宽筛分组只使用原 V2 或当日盘中满足宽筛条件的记录，检验这种影响。</p>
    <p>月初开盘前冻结，训练标签的开盘日期必须早于冻结日。最终模型用截至 12 月 23 日已确认的全部相应样本重训，只用于后续观察。</p>
    <h3>文件</h3>{files}<br>{links}</section></main></html>"""


if __name__=='__main__':
    folder = Path(sys.argv[1])
    with (folder/'扩样验证报告.html').open('x',encoding='utf8') as f:
        f.write(render(folder))
