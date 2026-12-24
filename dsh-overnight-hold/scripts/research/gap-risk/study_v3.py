"""M1 controlled feature trials and M2 transfer tests using the frozen KLineAPI cohort."""
import argparse
import json
from pathlib import Path

import numpy as np

from daily_v3 import V2, EXTRA, DAILY_NAMES, SPLIT, rank_auc, execute as build_daily
from expand_samples import reference,key,NAMES
from expand_train import load_samples,validate,fit_arm
from models import MONTHS, predict, band, L2
from samples import HERE, require, digest, read_csv
from evaluate import GROUPS, bootstrap, BLOCK, DRAWS, SEED
from run import save, table

TRIALS = {'V2':[], **{k:[k] for k in EXTRA},'M1':EXTRA}
ARMS = ['分组','强势']
LONG = 'M2长期日线'
EVENTS = ['低开','大幅低开']


def load(path):
    return json.loads(path.read_text(encoding='utf8'))


def inputs(folder):
    audit = load(folder/'数据审计.json')
    require(not audit.get('仅日线'),'仅日线输出不含主库配对特征，请完整运行 study_v3.py')
    require(audit['特征指纹']==digest((folder/'日线特征.csv').read_text()),'日线特征已更改')
    require(audit['主库样本指纹']==load(V2/'清洗统计.json')['样本指纹'],'主库样本已更改')
    daily = load(folder/'models'/(LONG+'.json'))
    require(daily['first']==SPLIT and daily['lastOpen']<SPLIT and daily['dataId']==audit['训练指纹']
            and daily['features']==DAILY_NAMES,'日线预训练模型不匹配')
    rows = load_samples(V2)
    ref,meta = reference()
    days = meta['calendar']
    prev = dict(zip(days[1:],days))
    validate(rows,ref,days)
    features = {}
    for r in read_csv(folder/'日线特征.csv'):
        k = key(r)
        require(k not in features and r['日线截止']==prev[k[1]],'日线时点不符或重复')
        features[k] = r
    for r in [*rows,*ref.values()]:
        f = features[key(r['id'])]
        r['x'].update({name:float(f[name]) if f[name] else None for name in EXTRA})
        r['daily'] = None if not int(f['M2有效']) else {'x':{k:float(f['M2_'+k]) for k in DAILY_NAMES}}
    require(all(r['daily'] for r in ref.values()),'V2候选有日线缺失，需单独对账')
    return daily,rows,ref,meta


def fit(data,arm,extra):
    model = fit_arm(data,arm,NAMES+extra)
    if extra:
        model.update(name='M1',training='klineapi-v3-m1',version='gap-v3',added=extra,
                     dailyCutoff='T-1',minuteCutoff='14:49')
    return model


def thresholds(model,eligible):
    xs = [r['daily'] if model['name']=='M2' else r for r in eligible]
    return np.quantile(predict(model,xs),[.2,.8],axis=0).tolist()


def rolling(rows,ref,days,daily):
    old = {(*key(t),t['模型']):t for t in read_csv(V2/'逐股滚动预测.csv')}
    monthly,results = {},[]
    changes = []
    for month in MONTHS:
        cutoff = next(d for d in days if d[:7]==month)
        train = [r for r in rows if r['id']['下一交易日']<cutoff]
        eligible = [r for r in train if r['id']['原V2']]
        test = [r for r in ref.values() if r['id']['信号日'][:7]==month]
        models = {trial+arm:fit(train,arm,extra) for arm in ARMS for trial,extra in TRIALS.items()}
        models[LONG] = dict(daily)
        for name,model in models.items():
            require(model['lastOpen']<cutoff,'训练标签泄漏')
            # Only risk bands (not the daily-only probabilities) refer to prior V2 candidates.
            limits = thresholds(model,eligible)
            model.update(thresholds=limits,bandDate=cutoff,mode='observe-only')
            values = predict(model,[r['daily'] if name==LONG else r for r in test])
            for r,(down,deep) in zip(test,values):
                if name.startswith('V2'):
                    check = old[(*key(r['id']),name[2:])]
                    require(abs(down-float(check['低开概率']))<1e-10 and
                            abs(deep-float(check['大幅低开概率']))<1e-10,'基准模型与原滚动预测不一致')
                prediction = {**r['id'],'模型':name,'训练数':model['n'],'训练次开截止':model['lastOpen'],
                    '分组冻结日':cutoff,'低开概率':float(down),'大幅低开概率':float(deep),
                    '低开组':band(down,limits[0][0],limits[1][0]),
                    '大幅低开组':band(deep,limits[0][1],limits[1][1]),
                    **{k:r['y'].get(k) for k in ('新版有效','低开','大幅低开')}}
                results.append(prediction)
            if name.startswith('M1'):
                for field in EXTRA:
                    changes.append({'月份':month,'模型':name,'新增项':field,
                        '训练中位数':model['median'][model['features'].index(field)],
                        '训练缺失':sum(r['x'][field] is None for r in train
                                       if model['arm']=='分组' or r['id']['强势']),
                        '训练数':model['n'],'预测缺失':sum(r['x'][field] is None for r in test),'预测数':len(test)})
        monthly[month] = models
        print('M1 逐月验证',month,len(eligible),len(test),flush=True)
    return results,monthly,changes


def metrics(results,names,days):
    output,calibration = [],[]
    for period in ['合计',*MONTHS]:
        dates = [d for d in days[:-1] if d[:7] in MONTHS and (period=='合计' or d.startswith(period))]
        positions = {d:i for i,d in enumerate(dates)}
        for group,flag in GROUPS.items():
            selected = [r for r in results if r['信号日'] in positions and (not flag or r[flag])]
            for event in EVENTS:
                losses = {}
                order = None
                for name in names:
                    subset = [r for r in selected if r['模型']==name]
                    valid = [r for r in subset if r['新版有效']]
                    keys = [key(r) for r in valid]
                    require(len(set(keys))==len(keys) and (order is None or order==keys),'验证样本失配')
                    order = keys
                    if not keys:
                        continue
                    y = np.array([r[event] for r in valid])
                    p = np.array([r[event+'概率'] for r in valid])
                    idx = np.array([positions[r['信号日']] for r in valid])
                    err = (p-y)**2
                    losses[name] = err
                    ref = 'V2强势' if name.endswith('强势') else 'V2分组'
                    diff = err-losses[ref]
                    head = {'期间':period,'范围':group,'目标':event,'模型':name}
                    row = {**head,'预测数':len(subset),'可验证':len(valid),'交易日':len(set(idx)),
                           '事件数':int(y.sum()),'实际率':y.mean(),'预测均值':p.mean(),
                           'AUC':rank_auc(y,p),'Brier':err.mean(),
                           '按日等权Brier':np.mean([err[idx==i].mean() for i in set(idx)]),
                           '对照':ref,'误差差值':diff.mean()}
                    if name!=ref and period=='合计':
                        row['差值下界'],row['差值上界'] = bootstrap(idx,diff,len(dates))
                    output.append(row)
                    for label in ['低','中','高']:
                        mask = np.array([r[event+'组']==label for r in valid])
                        if mask.any():
                            calibration.append({**head,'组别':label,'样本':mask.sum(),'事件数':y[mask].sum(),
                                '实际率':y[mask].mean(),'预测均值':p[mask].mean()})
    return output,calibration


def transfer(daily,rows):
    # No recalibration: retain the daily-only probabilities on all available H2 pairs.
    results = []
    for title,flag in [('主库配对',None),('强势股','强势'),('原V2候选','原V2')]:
        items = [r for r in rows if not flag or r['id'][flag]]
        keep = [r for r in items if r['daily']]
        require(all(r['id']['信号日']>=daily['first'] for r in items),'M2训练和验证重叠')
        probs = predict(daily,[r['daily'] for r in keep])
        for j,event in enumerate(EVENTS):
            y = np.array([r['y'][event] for r in keep])
            p = probs[:,j]
            results.append({'范围':title,'目标':event,'配对数':len(items),'有效预测数':len(keep),
                '历史不足':len(items)-len(keep),'事件数':y.sum(),'实际率':y.mean(),'预测均值':p.mean(),
                'AUC':rank_auc(y,p),'Brier':np.mean((p-y)**2),
                '训练历史频率Brier':np.mean((daily['rates'][j]-y)**2)})
    return results


def study(folder):
    daily,rows,ref,meta = inputs(folder)
    days = meta['calendar']
    results,monthly,missing = rolling(rows,ref,days,daily)
    compare,groups = metrics(results,list(monthly[MONTHS[0]]),days)
    require(sum(t['新版有效'] for t in results if t['模型']==LONG)==149,'可验证数量变化')
    table(folder/'候选滚动预测.csv',results)
    table(folder/'候选验证.csv',compare)
    table(folder/'分组校准.csv',groups)
    table(folder/'M1缺失统计.csv',missing)
    table(folder/'M2主库迁移.csv',transfer(daily,rows))
    save(folder/'逐月模型.json',monthly)
    eligible = [r for r in rows if r['id']['原V2']]
    inputs_id = digest([{'id':r['id'],'x':r['x'],'y':r['y']} for r in rows])
    for arm in ARMS:
        model = fit(rows,arm,EXTRA)
        model.update(thresholds=thresholds(model,eligible),mode='observe-only',params=meta['setup']['params'],
                     inputsId=inputs_id)
        path = folder/'models'/('M1'+arm+'.json')
        save(path,model)
        require(np.array_equal(predict(load(path),eligible),predict(model,eligible)),'M1模型重载不一致')
    save(folder/'运行配置.json',dict(version='gap-v3',primary='大幅低开',cutoff='14:49',lag='T-1',
         mode='observe-only',months=MONTHS,split=SPLIT,seed=SEED,block=BLOCK,draws=DRAWS,
         ridge=L2,trial=TRIALS,configId=meta['configId'],inputsId=inputs_id,numpy=np.__version__,
         codeId=digest({p.name:p.read_text() for p in sorted(HERE.glob('*.py')) if p.name!='report_v3.py'})))
    for r in compare:
        if r['期间']=='合计' and r['范围']=='全部候选' and r['目标']=='大幅低开':
            print(r['模型'],r['可验证'],r['AUC'],r['Brier'],r.get('差值下界'),r.get('差值上界'))


if __name__=='__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('folder',type=Path)
    parser.add_argument('--reuse-daily',action='store_true',help='Reuse an already built daily_v3 run.')
    args = parser.parse_args()
    if not args.reuse_daily:
        build_daily(args.folder)
    study(args.folder)
