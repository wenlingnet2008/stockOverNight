"""Self-contained, offline report. Values are read from the same rows as the CSVs."""
def fmt(v, spec='.4f'):
    return '—' if v is None else format(v, spec).replace('-', '−')


def render(rows, metrics, calibration, winner):
    def find(model, group='全部候选', event='大幅低开', period='全期'):
        return next(r for r in metrics if (r['模型'], r['范围'], r['目标'], r['期间']) ==
                    (model, group, event, period))

    focus = winner or 'G2'
    a, b, baseline = find(focus), find(focus, '原策略买入'), find('B0')
    valid = sum(r['y']['新版有效'] for r in rows)
    losses = [r['y'] for r in rows if r['id']['回测买入'] and r['y']['低开至少2%']]
    title = f'{focus} 进入前瞻观察，维持原有仓位' if winner else '未通过开发验证，维持原有仓位'
    def comparison(group, target):
        body = ''
        for name in ('B0','B1','G1','G2'):
            r = find(name, group, target)
            ci = '—' if name == 'B0' else f"{fmt(r['B0下界'])} 至 {fmt(r['B0上界'])}"
            body += f"""<tr class="{'pick' if name == winner else ''}"><td>{name}</td>
            <td>{r['事件数']} / {r['可验证']}</td><td>{r['预测均值']:.1%}</td>
            <td>{r['Brier']:.4f}</td><td>{fmt(r['AUC'],'.3f')}</td><td>{ci}</td></tr>"""
        return f"""<h3>{group} · {target}</h3><div class="scroll"><table>
        <thead><tr><th>版本</th><th>事件数 / 有效</th><th>平均预测</th><th>Brier ↓</th><th>AUC ↑</th>
        <th>误差相对 B0 的 95% 区间</th></tr></thead><tbody>{body}</tbody></table></div>"""
    charts = ''
    for r in calibration:
        if (r['期间'], r['范围'], r['目标'], r['模型']) != ('全期','全部候选','大幅低开',focus):
            continue
        charts += f"<div class='bar'><b>{r['分组']}组　{r['事件数']}/{r['样本数']}</b>"
        for key, color in [('预测均值','#7d9bbb'), ('实际率','#08786b')]:
            charts += f"<div><span>{key}</span><i style='width:{r[key]:.3%};background:{color}'></i>{r[key]:.1%}</div>"
        charts += '</div>'
    months = ''
    for r in metrics:
        if (r['范围'], r['目标'], r['模型']) == ('全部候选','大幅低开',focus) and r['期间'] != '全期':
            months += f"""<tr><td>{r['期间']}</td><td>{r['可验证']}</td><td>{r['实际率']:.1%}</td>
            <td>{r['预测均值']:.1%}</td><td>{r['Brier']:.4f}</td><td>{fmt(r['差值对B0'])}</td></tr>"""
    files = ['逐日覆盖','新旧差异与缺口','事后标签','盘中特征','因子检验','逐股预测','滚动验证','概率校准']
    links = ' '.join(f'<a href="{f}.csv">{f}</a>' for f in files)
    return f"""<!DOCTYPE html><html lang=zh-CN><meta charset=utf-8>
    <meta name=viewport content="width=device-width,initial-scale=1"><title>次日低开预测 · 开发验证</title>
    <style>
    *{{box-sizing:border-box}}body{{margin:0;background:#f3f6f7;color:#173046;font:15px/1.7 system-ui,sans-serif}}
    main{{max-width:1040px;margin:auto;padding:26px 16px}}header,section{{padding:clamp(16px,3vw,32px);
    background:white;border-radius:14px;margin-bottom:18px}}header{{color:#fff;background:#11324b}}
    h1{{font-size:clamp(23px,4vw,34px);line-height:1.3}}h2,h3{{margin:8px 0}}h3{{font-size:16px;margin-top:20px}}
    small{{letter-spacing:1px;color:#94dfd0}}p{{max-width:54em}}.scroll{{overflow:auto}}table{{width:100%;
    font-variant-numeric:tabular-nums;border-collapse:collapse;white-space:nowrap;font-size:14px}}
    th,td{{padding:9px 12px;text-align:right;border-bottom:1px solid #e3eaed}}td:first-child,th:first-child{{text-align:left}}
    th{{color:#546e81;background:#f6f9fb}}.pick{{color:#056b5f;background:#ecf8f5;font-weight:600}}
    .bar{{margin:15px 0}}.bar div{{display:flex;align-items:center;gap:10px;font-size:14px}}
    .bar span{{width:60px}}i{{height:12px;border-radius:2px}}a{{display:inline-block;color:#056b5f;padding:4px}}
    aside{{padding:16px;background:#fff4de;border-left:3px solid #d89120}}@media print{{section{{break-inside:avoid}}}}
    </style><main><header><small>隔夜研究　/　2026 年 10–12 月　/　开发验证</small><h1>{title}</h1>
    <p>14:50 预测下一交易日开盘相对当日收盘下跌至少 1% 的概率。{a['总数']} 条候选有预测，
    {a['有效日期']} 个交易日的 {a['可验证']} 条有可靠标签，实际发生 {a['事件数']} 次。
    {focus} 的 Brier 误差为 {a['Brier']:.4f}，历史发生率基准为 {baseline['Brier']:.4f}。</p></header>
    <section><h2>预测能否用于建仓？</h2><aside>原策略买入的 {b['可验证']} 笔仅有 {b['事件数']} 次大幅低开。
    {focus} 误差 {b['Brier']:.4f}，历史基准 {find('B0','原策略买入')['Brier']:.4f}。
    目前不据此减仓或跳过买入。开发期已经看过，需独立前瞻样本。</aside>
    <p>B0 为历史发生率，B1 为原八因子，G1 只用个股习惯、相似情形和同类候选表现，
    G2 在 G1 上增加尾盘量价特征。Brier 越小越好。差值区间跨零表示改善尚不确定。</p>
    {comparison('全部候选','大幅低开')}{comparison('基础分达标','大幅低开')}{comparison('原策略买入','大幅低开')}</section>
    <section><h2>{focus} 预测与实际发生率</h2>
    <p>每月用训练期预测值的第 20 和 80 百分位分组。全部候选平均预测 {a['预测均值']:.1%}，
    实际 {a['实际率']:.1%}。高组与中组的实际发生率接近，暂不作为交易阈值。</p>{charts}
    <h3>逐月复核</h3><div class=scroll><table><tr><th>月份</th><th>有效</th><th>实际率</th><th>预测均值</th>
    <th>Brier</th><th>相对 B0</th></tr>{months}</table></div>
    {comparison('全部候选','低开')}</section>
    <section><h2>样本与复核</h2><p>7 月 1 日至 12 月 22 日原始候选 {len(rows)} 条，逐股有效 {valid} 条。
    旧口径有效 422 条。7–9 月开始训练，每月首个交易日开盘前冻结，仅使用此前已知标签。
    区间按连续 5 个交易日循环分块重采样 3,000 次。原回测 74 笔中低开至少 2% 的有 {len(losses)} 笔，
    合计隔夜毛损益 {sum(y['持仓隔夜元'] for y in losses):,.0f} 元。</p>
    <p>前瞻要求至少 60 个有候选的交易日、预测覆盖率至少 95%、原策略买入子集至少 30 次大幅低开。
    还须通过概率校准、配对误差和买入子集验证，才能开展仓位试验。</p>{links}</section></main></html>"""
