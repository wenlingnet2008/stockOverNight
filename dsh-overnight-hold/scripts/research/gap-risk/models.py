"""Regularized logistic models and chronological monthly refits. No test-based tuning."""
import numpy as np
from samples import BASE, P0, P1, require

FEATURES = {'B0': [], 'B1': BASE, 'G1': P0, 'G2': P0+P1}
MONTHS = ('2026-10', '2026-11', '2026-12')
L2 = 10.0
VERSION = 'gap-v1'


def matrix(rows, names):
    return np.array([[r['x'][k] for k in names] for r in rows], dtype=float)


def transform(x, state):
    if state.get('training')=='daily-only':
        require(np.isfinite(x).all(), 'M2历史不足，禁止填补或打分')
        filled = x
    else:
        filled = np.where(np.isnan(x), state['median'], x)
    return np.column_stack([np.ones(len(x)), (filled-state['mean'])/state['scale']])


def probabilities(x, beta):
    logits = np.column_stack((np.zeros(len(x)), x @ beta))
    weights = np.exp(logits-logits.max(axis=1, keepdims=True))
    return weights/weights.sum(axis=1, keepdims=True)


def fit(x, y, classes):
    """Newton iteration with class zero as reference and unpenalized intercepts."""
    require(len(set(y)) == classes, '训练期标签类别不足')
    target = np.eye(classes)[y, 1:]
    beta = np.zeros((x.shape[1], classes-1))
    penalty = np.full_like(beta, L2)
    penalty[0] = 0
    for _ in range(60):
        p = probabilities(x, beta)[:, 1:]
        grad = x.T @ (p-target) + penalty*beta
        if np.max(abs(grad)) < 1e-8:
            return beta.tolist()
        cov = p[:, :, None]*(np.eye(classes-1)-p[:, None, :])
        h = np.einsum('ia,ib,ijk->ajbk', x, x, cov).reshape(beta.size, beta.size)
        h += np.diag(penalty.ravel())
        beta -= np.linalg.solve(h, grad.ravel()).reshape(beta.shape)
    raise ValueError('模型未收敛')


def train(rows, name):
    down, deep = np.array([[r['y']['低开'], r['y']['大幅低开']] for r in rows]).T
    state = {'name': name, 'features': FEATURES[name], 'n': len(rows), 'version': VERSION,
             'rates': [float(down.mean()), float(deep.mean())],
             'lastOpen': max(r['id']['下一交易日'] for r in rows)}
    if name == 'B0':
        return state
    x = matrix(rows, FEATURES[name])
    require(np.all(np.isfinite(x).any(axis=0)), '训练列全部缺失')
    med = np.nanmedian(x, axis=0)
    x = np.where(np.isnan(x), med, x)
    state.update(median=med.tolist(), mean=x.mean(0).tolist(),
                 scale=np.where(x.std(0) > 0, x.std(0), 1).tolist())
    x = transform(x, state)
    if name == 'B1':
        state.update(down=fit(x, down, 2), deep=fit(x, deep, 2))
    else:
        state['joint'] = fit(x, down+deep, 3)
    return state


def predict(state, rows):
    if state['name'] == 'B0':
        return np.tile(state['rates'], (len(rows), 1))
    x = transform(matrix(rows, state['features']), state)
    if 'joint' in state:
        p = probabilities(x, state['joint'])
        out = np.column_stack((p[:, 1:].sum(1), p[:, 2]))
    else:
        out = np.column_stack([probabilities(x, state[k])[:, 1] for k in ('down', 'deep')])
        # Project impossible pairs in the historical two-binary reference only.
        mask = out[:, 1] > out[:, 0]
        out[mask] = out[mask].mean(axis=1, keepdims=True)
    require(np.isfinite(out).all() and (out[:, 1] <= out[:, 0]).all()
            and out.min() >= 0 and out.max() <= 1+1e-12, '概率约束失败')
    return np.minimum(out, 1)


def split(rows, first):
    return ([r for r in rows if r['id']['下一交易日'] < first and r['y']['新版有效']],
            [r for r in rows if r['id']['信号日'][:7] == first[:7]])


def band(p, lo, hi):
    if lo == hi:
        return '同值'
    return '高' if p >= hi else '低' if p <= lo else '中'


def rolling(rows, calendar):
    results, models = [], {}
    for month in MONTHS:
        first = next(d for d in calendar if d.startswith(month))
        training, test = split(rows, first)
        for name in FEATURES:
            state = train(training, name)
            train_prob = predict(state, training)
            limits = np.quantile(train_prob, [.2, .8], axis=0)
            state.update(first=first, thresholds=limits.tolist())
            models[month+'-'+name] = state
            for row, (p, q) in zip(test, predict(state, test)):
                results.append({'row': row, 'pred': {
                    '月份': month, '模型': name, '版本': VERSION, '训练数': len(training),
                    '冻结日': first, '训练次开截止': state['lastOpen'], '低开概率': float(p),
                    '大幅低开概率': float(q), '风险分': float(q*100),
                    '低开基准': state['rates'][0], '大幅低开基准': state['rates'][1],
                    '低开组': band(p, *limits[:, 0]), '大幅低开组': band(q, *limits[:, 1]),
                    '训练中位数填补': '、'.join(k for k in FEATURES[name] if row['x'][k] is None)}})
    return results, models
