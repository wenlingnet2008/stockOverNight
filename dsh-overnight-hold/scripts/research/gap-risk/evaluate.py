"""Paired errors on identical rows. Resample consecutive exchange dates together."""
from collections import defaultdict
import numpy as np
from samples import FACTORS, require
from models import FEATURES, MONTHS

SEED = 20261224
DRAWS = 3000
BLOCK = 5
GROUPS = {'全部候选': None, '基础分达标': '达标', '原策略买入': '回测买入'}


def auc(y, p):
    diff = p[y == 1, None]-p[y == 0]
    return float(((diff > 0)+.5*(diff == 0)).mean()) if diff.size else None


def bootstrap(index, values, length):
    rng = np.random.default_rng(SEED)
    starts = rng.integers(length, size=(DRAWS, (length+BLOCK-1)//BLOCK))
    samples = ((starts[:, :, None]+np.arange(BLOCK)) % length).reshape(DRAWS, -1)[:, :length]
    n = np.bincount(index, minlength=length)
    sums = np.bincount(index, weights=values, minlength=length)
    denominator = n[samples].sum(1)
    ok = denominator > 0
    return np.quantile(sums[samples].sum(1)[ok]/denominator[ok], [.025, .975]).tolist()


def evaluate(results, calendar):
    metrics, calibration = [], []
    for period in ['全期', *MONTHS]:
        dates = [d for d in calendar[:-1] if d[:7] in MONTHS and (period == '全期' or d[:7] == period)]
        positions = {d: i for i, d in enumerate(dates)}
        for group, flag in GROUPS.items():
            pool = [r for r in results if r['row']['id']['信号日'] in positions
                    and (flag is None or r['row']['id'][flag])]
            for event in ('大幅低开', '低开'):
                losses = {}
                for model in FEATURES:
                    all_rows = [r for r in pool if r['pred']['模型'] == model]
                    t = [r for r in all_rows if r['row']['y']['新版有效']]
                    if not t:
                        continue
                    y = np.array([r['row']['y'][event] for r in t])
                    p = np.array([r['pred'][event+'概率'] for r in t])
                    ids = [r['row']['id'] for r in t]
                    idx = np.array([positions[i['信号日']] for i in ids])
                    loss = (p-y)**2
                    losses[model] = loss
                    head = {'期间': period, '范围': group, '目标': event, '模型': model}
                    row = {**head, '总数': len(all_rows), '预测覆盖率': len(all_rows)/len(
                        [r for r in pool if r['pred']['模型'] == 'B0']),
                        '可验证': len(y), '有效日期': len(set(idx)), '事件数': int(y.sum()),
                        '实际率': float(y.mean()), '预测均值': float(p.mean()),
                        'Brier': float(loss.mean()), 'AUC': auc(y, p),
                        '按日等权Brier': float(np.mean([loss[idx == i].mean() for i in set(idx)])),
                        '最差缺口': min(r['row']['y']['缺口'] for r in t)}
                    for ref in ['B0', 'B1']:
                        if ref not in losses or ref == model:
                            continue
                        diff = loss-losses[ref]
                        row['差值对'+ref] = float(diff.mean())
                        if period == '全期':
                            lo, hi = bootstrap(idx, diff, len(dates))
                            row[ref+'下界'], row[ref+'上界'] = lo, hi
                    bands = np.array([r['pred'][event+'组'] for r in t])
                    for label in ['低', '中', '高', '同值']:
                        mask = bands == label
                        row[label+'组数'] = int(mask.sum())
                        row[label+'组率'] = float(y[mask].mean()) if mask.any() else None
                        if mask.any():
                            calibration.append({**head, '分组': label, '样本数': int(mask.sum()),
                                                '预测均值': float(p[mask].mean()), '实际率': float(y[mask].mean()),
                                                '事件数': int(y[mask].sum())})
                    metrics.append(row)
    return metrics, calibration


def diagnose(rows):
    result = []
    for factor in FACTORS:
        # Descriptive only. Keep thresholds fixed at July-September observations.
        dev = [r['x'][factor] for r in rows if r['id']['下一交易日'] < '2026-10'
               and r['x'][factor] is not None]
        lo, hi = np.quantile(dev, [1/3, 2/3])
        for month in ['全期', *sorted({r['id']['信号日'][:7] for r in rows})]:
            a = [r for r in rows if month == '全期' or r['id']['信号日'].startswith(month)]
            groups = defaultdict(list)
            for r in a:
                v = r['x'][factor]
                groups['缺失' if v is None else '低' if v <= lo else '高' if v >= hi else '中'].append(r)
            for key in ('低', '中', '高', '缺失'):
                t = [r['y'] for r in groups[key] if r['y']['新版有效']]
                result.append({'因子': factor, '月份': month, '总样本': len(a),
                               '缺失率': len(groups['缺失'])/len(a), '下界': lo, '上界': hi,
                               '组别': key, '组内数': len(groups[key]), '有效': len(t),
                               '低开率': sum(y['低开'] for y in t)/len(t) if t else None,
                               '大幅低开率': sum(y['大幅低开'] for y in t)/len(t) if t else None})
    return result


def select(metrics):
    pool = {r['模型']: r for r in metrics if r['目标'] == '大幅低开'
            and r['范围'] == '全部候选' and r['期间'] == '全期'}
    require(set(pool) == set(FEATURES), '缺少模型对照')
    cutoff = min(pool[k]['Brier'] for k in ('B0', 'B1'))
    passed = [k for k in ('G1', 'G2') if pool[k]['Brier'] < cutoff
              and pool[k]['高组数'] and pool[k]['低组数'] and pool[k]['高组率'] > pool[k]['低组率']]
    if not passed:
        return None
    if len(passed) == 2 and pool['G1']['Brier']-pool['G2']['Brier'] <= .001:
        return 'G1'
    return min(passed, key=lambda k: pool[k]['Brier'])
