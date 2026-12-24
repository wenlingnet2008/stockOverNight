"""Retrain the two opening-gap probabilities with an expanded, audited minute sample."""
from pathlib import Path
import argparse
import json

import numpy as np

from expand_samples import REFERENCE, NAMES, key, reference
from samples import HERE, require, digest, read_csv
from models import MONTHS, predict, train, band, matrix, transform, probabilities, L2, VERSION
from evaluate import bootstrap, auc, GROUPS, BLOCK, SEED, DRAWS
from run import save, table

ARMS = ['B0','G2','全池','强势','分组','宽筛分组']
PRIMARY = '分组'


def load_samples(folder):
    summary = json.loads((folder/'清洗统计.json').read_text())
    require(digest((folder/'训练样本.csv').read_text(encoding='utf-8-sig'))==summary.get('样本指纹'),
            '训练样本指纹不符')
    rows = []
    for t in read_csv(folder/'训练样本.csv'):
        x = {name:float(t[name]) if t[name] else None for name in NAMES}
        info = {name:t[name] for name in ('信号日','代码','下一交易日','来源','入池')}
        info.update({name:int(t[name]) for name in ('原V2','强势','次开分钟核对')})
        y = {name:int(t[name]) for name in ('低开','大幅低开','收盘分','次开分')}
        rows.append({'id':info,'x':x,'y':y})
    require(len(rows)==summary['KLineAPI'], '样本数不符')
    require(len(rows)==len({key(r['id']) for r in rows}), '样本键不唯一')
    return rows


def validate(rows, ref, days):
    dates = dict(zip(days[-120:-1],days[-119:]))
    common = {key(r['id']) for r in rows if r['id']['原V2']}
    require(common=={k for k,v in ref.items() if v['y']['新版有效']}, '原策略样本不匹配')
    for r in rows:
        a, y = r['id'], r['y']
        require(a['来源']=='KLineAPI' and a['次开分钟核对']==1, '只接收 KLineAPI 主库配对样本')
        require(dates[a['信号日']]==a['下一交易日'], '日期不相邻')
        require(y['低开']==int(y['次开分']<y['收盘分']) and
                y['大幅低开']==int(y['次开分']*100<=y['收盘分']*99), '标签不匹配')
        if a['原V2']:
            old = ref[key(a)]
            require(a['强势'] and all(y[k]==old['y'][k] for k in y), '原策略标签变化')
            require(np.allclose(matrix([r],NAMES),matrix([old],NAMES),equal_nan=True), '原策略特征变化')


def optimize(x, y, ridge):
    # Two logits, with class zero as reference. Block products avoid per-row Hessians.
    ridge = np.asarray(ridge, dtype=float)
    width = x.shape[1]
    beta = np.zeros((width,2))
    target = np.eye(3)[y,1:]
    regularizer = np.diag(ridge)
    def loss(b):
        z = x@b
        return (np.logaddexp(0,np.logaddexp(z[:,0],z[:,1])).sum()-(z*target).sum()
                + .5*(ridge[:,None]*b*b).sum())
    for step in range(60):
        p = probabilities(x,beta)[:,1:]
        grad = x.T@(p-target)+ridge[:,None]*beta
        if abs(grad).max() < 1e-7:
            return beta
        def prod(w):
            return (x.T*w)@x
        a, b = p.T
        cross = prod(-a*b)
        h = np.block([[prod(a*(1-a))+regularizer, cross],
                      [cross.T, prod(b*(1-b))+regularizer]])
        delta = np.linalg.solve(h,grad.T.reshape(-1)).reshape(2,width).T
        rate, current = 1., loss(beta)
        while loss(beta-rate*delta) > current+1e-8:
            rate *= .5
            require(rate>1e-7,'优化器线搜索失败')
        beta -= rate*delta
    raise ValueError('扩样模型未收敛')


def fit_arm(data,arm,features=None):
    target = [r for r in data if r['id']['原V2']]
    if arm in ['B0','G2']:
        return train(target,arm)
    require(arm in ARMS,'模型名称无效')
    pool = [r for r in data if r['id']['强势']] if arm=='强势' else data
    if arm=='宽筛分组':
        pool = [r for r in data if r['id']['入池'] in ('原V2','盘中宽筛')]
    names = NAMES if features is None else features
    x = matrix(pool, names)
    require(np.isfinite(x).any(axis=0).all(),'训练特征列完全缺失')
    med = np.nanmedian(x,axis=0)
    x = np.where(np.isnan(x),med,x)
    rates = np.array([[r['y']['低开'],r['y']['大幅低开']] for r in target]).mean(0)
    state = dict(name='G2', features=names, n=len(pool), version=VERSION, training='klineapi-v2', minuteProvider='klineapi',
                 arm=arm, targetCount=len(target), rates=rates.tolist(),
                 lastOpen=max(r['id']['下一交易日'] for r in pool),
                 median=med.tolist(), mean=x.mean(0).tolist(), scale=np.where(x.std(0)>0,x.std(0),1).tolist())
    x = transform(x,state)
    width = x.shape[1]
    penalty = [0.] + [L2]*(width-1)
    if arm in ('分组','宽筛分组'):
        # V2 is the reference group. Extra intercepts absorb different class
        # frequencies, with shared slopes for all specified features.
        group = np.array([2 if r['id']['原V2'] else r['id']['强势'] for r in pool])
        x = np.column_stack([x,group==0,group==1])
        penalty += [0.,0.]
        state['groups'] = dict(zip(['其他','强势非V2','原V2'],np.bincount(group).tolist()))
    y = np.array([r['y']['低开']+r['y']['大幅低开'] for r in pool])
    fitted = optimize(x,y,np.array(penalty))
    state['joint'] = fitted[:width].tolist()
    if arm in ('分组','宽筛分组'):
        state['nonTargetOffsets'] = dict(zip(['其他','强势非V2'], fitted[width:].tolist()))
        require(np.allclose(predict(state,target).mean(0),rates,atol=1e-7), 'V2 训练概率均值未对齐')
    return state


def fit_all(rows, cutoff):
    fitting = [r for r in rows if r['id']['下一交易日'] < cutoff]
    original = [r for r in fitting if r['id']['原V2']]
    models = {}
    for arm in ARMS:
        model = fit_arm(fitting,arm)
        limits = np.quantile(predict(model,original), [.2,.8],axis=0)
        model.update(thresholds=limits.tolist(), first=cutoff)
        models[arm] = model
    return models


def rolling(rows,ref,calendar):
    out, models = [], {}
    old = {(r['代码'],r['信号日'],r['模型']):r for r in read_csv(REFERENCE/'逐股预测.csv')}
    for month in MONTHS:
        first = next(d for d in calendar if d.startswith(month))
        test = [r for r in ref.values() if r['id']['信号日'].startswith(month)]
        states = fit_all(rows,first)
        models[month] = states
        print(month, {name:st['n'] for name,st in states.items()},flush=True)
        for arm,st in states.items():
            require(st['lastOpen'] < first, '训练跨月泄漏')
            limits = np.array(st['thresholds'])
            for r, (p,q) in zip(test,predict(st,test)):
                if arm in ('B0','G2'):
                    check = old[(*key(r['id']),arm)]
                    require(abs(q-float(check['大幅低开概率']))<1e-9 and abs(p-float(check['低开概率']))<1e-9,
                            '原版预测复算不一致')
                out.append({**r['id'],'模型':arm,'训练数':st['n'],'训练次开截止':st['lastOpen'],
                            '冻结日':first,'低开概率':p,'大幅低开概率':q,
                            '大幅低开组':band(q,*limits[:,1]),'低开组':band(p,*limits[:,0]),
                            **{k:r['y'].get(k) for k in ('新版有效','低开','大幅低开')}})
    return out, models


def evaluate(results,calendar):
    metrics, groups = [], []
    for period in ['合计',*MONTHS]:
        dates = [d for d in calendar[:-1] if d[:7] in MONTHS and (period=='合计' or d.startswith(period))]
        idx = {d:i for i,d in enumerate(dates)}
        for label, flag in GROUPS.items():
            pool = [r for r in results if r['信号日'] in idx and (not flag or r[flag])]
            for event in ['大幅低开','低开']:
                losses = {}
                for arm in ARMS:
                    predicted = [r for r in pool if r['模型']==arm]
                    t = [r for r in predicted if r['新版有效']]
                    if arm=='B0':
                        order = [key(r) for r in t]
                    require([key(r) for r in t]==order, '逐股对照顺序不一致')
                    y = np.array([r[event] for r in t])
                    p = np.array([r[event+'概率'] for r in t])
                    indices = np.array([idx[r['信号日']] for r in t])
                    loss = (p-y)**2
                    losses[arm] = loss
                    head = {'期间':period,'范围':label,'目标':event,'模型':arm}
                    row = {**head,'预测数':len(predicted),'可验证':len(t),'交易日':len(set(indices)),
                           '事件数':int(y.sum()),'实际率':float(y.mean()),'预测均值':float(p.mean()),
                           'Brier':float(loss.mean()),'AUC':auc(y,p),
                           '按日等权Brier':float(np.mean([loss[indices==i].mean() for i in set(indices)]))}
                    for other in ['B0','G2']:
                        if arm==other or other not in losses:
                            continue
                        diff = loss-losses[other]
                        row['差值对'+other] = float(diff.mean())
                        if period=='合计':
                            row[other+'下界'],row[other+'上界'] = bootstrap(indices,diff,len(dates))
                    for part in ('低','中','高','同值'):
                        mask = np.array([r[event+'组']==part for r in t])
                        if mask.any():
                            groups.append({**head,'组别':part,'样本':int(mask.sum()),'事件数':int(y[mask].sum()),
                                           '实际率':float(y[mask].mean()),'预测均值':float(p[mask].mean())})
                    metrics.append(row)
    return metrics,groups


def execute(folder):
    rows = load_samples(folder)
    ref,meta = reference()
    days = meta['calendar']
    validate(rows,ref,days)
    predictions, models = rolling(rows,ref,days)
    metrics,groups = evaluate(predictions,days)
    out = folder/'models'
    out.mkdir(exist_ok=False)
    table(folder/'逐股滚动预测.csv',predictions)
    table(folder/'验证对照.csv',metrics)
    table(folder/'分组校准.csv',groups)
    save(folder/'每月模型.json', models)
    data_id = digest(rows)
    for arm in ARMS[2:]:
        st = fit_arm(rows,arm)
        target = [r for r in rows if r['id']['原V2']]
        st.update(mode='observe-only',params=meta['setup']['params'],inputsId=data_id,
                  thresholds=np.quantile(predict(st,target),[.2,.8],axis=0).tolist())
        save(out/(arm+'模型.json'),st)
        loaded = json.loads((out/(arm+'模型.json')).read_text())
        require(np.array_equal(predict(loaded,target),predict(st,target)), '模型重载失败')
    save(folder/'配置.json',dict(primary=PRIMARY,minuteSource='KLineAPI minute.sqlite',
                             auxiliary='腾讯日线历史特征、日历及价量一致性，旧版 V2 冻结候选',
                             configId=meta['configId'],inputsId=data_id,
                             dateStart=days[-120],lastSignal=days[-2],lastOpen=days[-1],
                             groupBy='V2 / 涨幅2%至8%且非V2 / 其他',seed=SEED,block=BLOCK,draws=DRAWS,
                             scores='opening-gap-v1',regularization=L2,features=NAMES,
                             packages={'numpy':np.__version__},
                             sourceId=digest({p.name:p.read_text() for p in HERE.glob('*.py')})))
    for r in metrics:
        if r['期间']=='合计' and r['目标']=='大幅低开':
            print(r['范围'],r['模型'],r['可验证'],r['Brier'],r['AUC'],r.get('G2下界'),r.get('G2上界'))


if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('folder',type=Path)
    execute(parser.parse_args().folder)
