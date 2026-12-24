"""Lagged daily features and isolated daily-only pretraining for opening-gap V3."""
import argparse
from collections import Counter, defaultdict
from contextlib import closing
from datetime import date
import hashlib
import json
from pathlib import Path
import sqlite3
from tempfile import TemporaryDirectory

import numpy as np

from samples import DAILY, ROOT, BOARDS, require, digest, read_csv
from expand_samples import reference, key
from expand_train import load_samples, validate
from models import probabilities, L2
from run import save, table

V2 = ROOT/'outputs/gap-risk/klineapi-v2'
SPLIT = '2026-07-01'
AUX = '腾讯不复权日线'
EXTRA = ['日波动20','缺口波动20','动量5']
DAILY_NAMES = EXTRA + ['动量20','日均真实振幅20','下行波动20','低开率60','大幅低开率60',
    '平均开盘缺口20','近20日大涨频率','对数均换手20','昨日相对量','沪市主板','创业板','周五']
# Compact temporary design, with signal dates indexed to the exchange calendar.
DT = np.dtype([('t','<u2'),('y','u1'),('x','<f4',len(DAILY_NAMES))])
BATCH = 65536


def lag(a):
    return np.r_[np.nan, a[:-1]]


def prior_sum(values, width):
    """At signal i use [i-width,i). Invalid terms have zero weight, never bridge a halt."""
    acc = np.r_[0., np.cumsum(np.nan_to_num(values, nan=0.), dtype=float)]
    return acc[:-1]-acc[np.maximum(0,np.arange(len(values))-width)]


def momentum(ret, width):
    valid = prior_sum(np.isfinite(ret),width)==width
    return np.where(valid,np.expm1(prior_sum(np.log1p(ret),width)),np.nan)


def daily_features(bars, board, friday):
    """No signal-day inputs except the publicly known weekday. Prices are integer cents."""
    o,h,l,c,volume,turn,ex = bars.T
    good = (volume>0)&(c>0)&(o>0)&(ex==0)
    clean = np.where(good,c,np.nan)
    prev = lag(clean)
    ret = clean/prev-1
    gap = np.where(good,o/prev-1,np.nan)
    n20 = prior_sum(np.isfinite(ret),20)
    n60 = prior_sum(np.isfinite(ret),60)
    def avg(v):
        return prior_sum(v,20)/np.maximum(n20,1)
    def vol(v):
        variance = np.maximum(0.,avg(v*v)-avg(v)**2)
        return np.where(n20>=10,np.sqrt(variance),np.nan)
    # M1 retains raw measurements and missing values. Its medians are learned per fold.
    m1 = np.column_stack([vol(ret),vol(gap),momentum(ret,5)])
    valid = np.isfinite(ret)
    tr = np.where(valid,(np.maximum(h,prev)-np.minimum(l,prev))/prev,np.nan)
    recent_volume = np.where(good,volume,np.nan)
    mean_volume = prior_sum(recent_volume,20)/np.maximum(1,prior_sum(good,20))
    yesterday = lag(recent_volume)
    relative = np.divide(yesterday,mean_volume,out=np.zeros_like(c),where=mean_volume>0)
    # M2 fixed, a priori limits. Missing compounded momentum is neutral for broken windows.
    x = np.column_stack([
        np.minimum(m1[:,0],.20), np.minimum(m1[:,1],.15),
        np.clip(np.nan_to_num(m1[:,2]),-.60,.60),
        np.clip(np.nan_to_num(momentum(ret,20)),-.80,1.5),
        np.minimum(avg(tr),.30),np.minimum(np.sqrt(avg(np.minimum(ret,0)**2)),.20),
        prior_sum(valid&(o<prev),60)/np.maximum(n60,1),
        prior_sum(valid&(o*100<=prev*99),60)/np.maximum(n60,1),
        np.clip(avg(gap),-.10,.10),avg(valid&(ret>=.095)),
        np.log1p(np.clip(avg(np.where(valid,turn,0)),0,100)),np.minimum(relative,10),
        np.full(len(c),board=='沪市主板'),np.full(len(c),board=='创业板'),friday])
    usable = (n20>=10)&(n60>=30)&np.isfinite(yesterday)&np.isfinite(x).all(axis=1)
    return m1,x,usable


def target(bars):
    """Label at t uses only adjacent exchange days t and t+1. First-failure counts disjoint."""
    o,_,_,c,vol,_,ex = bars.T
    ok = (vol>0)&(c>0)&(o>0)
    usable = ok[:-1]&ok[1:]&(ex[:-1]==0)&(ex[1:]==0)
    y = (o[1:]<c[:-1]).astype(np.uint8)+(o[1:]*100<=c[:-1]*99)
    return y,usable


def series(db,code,calendar,ignore=()):
    b = np.full((len(calendar),7),np.nan)
    sql = ('SELECT trade_date,o,h,l,c,volume_raw,turnover,ex_json IS NOT NULL '
           'FROM bars WHERE code=? AND trade_date>=? AND trade_date<=? AND volume_raw>0')
    for d,*vals in db.execute(sql,(code,next(iter(calendar)),next(reversed(calendar)))):
        if d in calendar and d not in ignore:
            b[calendar[d]] = vals
    return b


def overlap():
    rows = load_samples(V2)
    ref,meta = reference()
    validate(rows,ref,meta['calendar'])
    by_code = defaultdict(dict)
    for row in rows:
        code,d = key(row['id'])
        by_code[code][d] = row['y']
    for code,d in ref:
        by_code[code].setdefault(d,None)
    return by_code,meta['calendar'],len(rows)


def build(folder,cache,daily_only=False):
    by_code,expected,n_pairs = ({},[],0) if daily_only else overlap()
    features,counts,stocks = [],Counter(),set()
    digest_x = hashlib.sha256()
    with closing(sqlite3.connect(DAILY.as_uri()+'?mode=ro',uri=True)) as db, cache.open('xb') as dest:
        days = [r[0] for r in db.execute('SELECT trade_date FROM trading_days ORDER BY trade_date')]
        require(len(days)==2000 and days[0]=='2018-09-21' and days[-1]=='2026-12-23','日线快照或日历变化')
        require(not expected or days[-len(expected):]==expected,'日历与主库研究快照不符')
        cal = {d:i for i,d in enumerate(days)}
        split = cal[SPLIT]
        friday = np.array([date.fromisoformat(d).weekday()==4 for d in days])
        changes = dict(db.execute('SELECT old_code,new_code FROM code_changes'))
        universe = [(c,b) for c,b in db.execute('SELECT code,board FROM securities ORDER BY code') if b in BOARDS]
        for number,(code,board) in enumerate(universe):
            if number%1000==0:
                print('日线构建',number,'/',len(universe),counts['训练池'],flush=True)
            ignore = set()
            if code in changes:
                ignore = {r[0] for r in db.execute('SELECT trade_date FROM bars WHERE code=?',(changes[code],))}
            b = series(db,code,cal,ignore)
            if not np.any(b[:,4]>0):
                continue
            m1,x,usable = daily_features(b,board,friday)
            # No H2 labels enter the daily-only design, not even the June/July boundary.
            past = b[:split]
            y,valid = target(past)
            signal = past[:-1,4]>0
            paired = signal & (past[1:,4]>0)
            chosen = valid & usable[:split-1]
            counts.update({'历史信号有成交':int(signal.sum()),'次日停牌或无记录':int((signal&~paired).sum()),
                           '公司行为或价量无效':int((paired&~valid).sum()),'历史不足':int((valid&~chosen).sum()),
                           '训练池':int(chosen.sum())})
            t = np.flatnonzero(chosen)
            if len(t):
                stocks.add(code)
                a = np.empty(len(t),DT)
                a['t'],a['x'],a['y'] = t,x[t],y[t]
                dest.write(a.tobytes())
                digest_x.update(code.encode()+a.tobytes())
            for d,truth in by_code.get(code,{}).items():
                i = cal[d]
                require(i>=split,'跨源窗口重叠')
                if truth:
                    require(b[i,3]==truth['收盘分'] and b[i+1,0]==truth['次开分'],'日线与主库标签冲突 '+code+d)
                    counts['主库对齐'] += 1
                fields = {'代码':code,'信号日':d,'日线截止':days[i-1],'M2有效':int(usable[i])}
                fields.update({k:float(v) if np.isfinite(v) else None for k,v in zip(EXTRA,m1[i])})
                fields.update({'M2_'+k:float(v) if usable[i] else None for k,v in zip(DAILY_NAMES,x[i])})
                features.append(fields)
    require(len(features)==sum(len(group) for group in by_code.values()),'主库有未对齐证券')
    require(counts['主库对齐']==n_pairs,'未逐条对齐')
    require(counts['历史信号有成交']==sum(counts[k] for k in ['次日停牌或无记录','公司行为或价量无效','历史不足','训练池']),'样本数不平')
    features.sort(key=lambda t:(t['信号日'],t['代码']))
    info = dict(counts,证券数=len(stocks),日历起点=days[0],日历终点=days[-1],日历长度=len(days),
        次开截止=days[split-1],训练指纹=digest_x.hexdigest(),日历指纹=digest(days),
        日线来源=AUX,仅日线=daily_only)
    if not daily_only:
        table(folder/'日线特征.csv',features)
        info.update(特征指纹=digest((folder/'日线特征.csv').read_text()),
                    主库样本指纹=json.loads((V2/'清洗统计.json').read_text())['样本指纹'])
    save(folder/'数据审计.json',info)
    print(info,flush=True)
    return days,info


def batches(a,end):
    for i in range(0,len(a),BATCH):
        block = a[i:i+BATCH]
        yield block[block['t']+1<end]


def design(x,mean,scale):
    return np.column_stack((np.ones(len(x)),(x-mean)/scale))


def daily_fit(a,days,end,hash_id):
    """Exact full-pool Newton steps in bounded batches. The intercept is not penalized."""
    w = len(DAILY_NAMES)
    sums,sq = np.zeros(w),np.zeros(w)
    counts = np.zeros(3,dtype=np.int64)
    last,first = -1,len(days)
    for b in batches(a,end):
        if not len(b):
            continue
        x = b['x'].astype(float)
        counts += np.bincount(b['y'],minlength=3)
        first,last = min(first,int(b['t'].min())),max(last,int(b['t'].max()))
        sums += x.sum(0)
        sq += (x*x).sum(0)
    n = int(counts.sum())
    require(counts.min()>0 and last+1<end,'日线训练窗口错误')
    mean = sums/n
    scale = np.sqrt(np.maximum(0,sq/n-mean*mean))
    scale[scale<1e-10] = 1
    beta = np.zeros((w+1,2))
    beta[0] = np.log(counts[1:]/counts[0])
    penalty = np.diag([0]+[L2]*w)
    labels = np.eye(3)[:,1:]
    for iteration in range(24):
        grad = penalty@beta
        h1,h2,cross = penalty.copy(),penalty.copy(),np.zeros_like(penalty)
        for b in batches(a,end):
            if not len(b):
                continue
            x = design(b['x'],mean,scale)
            p = probabilities(x,beta)[:,1:]
            grad += x.T@(p-labels[b['y']])
            u,v = p.T
            h1 += (x.T*(u*(1-u)))@x
            h2 += (x.T*(v*(1-v)))@x
            cross -= (x.T*(u*v))@x
        norm = float(abs(grad).max()/n)
        print('M2',days[end],'n',n,'步骤',iteration,'梯度',f'{norm:.3g}',flush=True)
        if norm<1e-8:
            break
        h = np.block([[h1,cross],[cross.T,h2]])
        delta = np.linalg.solve(h,grad.T.ravel()).reshape(2,-1).T
        beta -= delta
    require(norm<1e-8 and np.isfinite(beta).all(),'日线模型未收敛')
    return dict(name='M2',version='gap-v3',training='daily-only',mode='observe-only',provider=AUX,
                features=DAILY_NAMES,n=n,counts=counts.tolist(),start=days[first],lastSignal=days[last],
                lastOpen=days[last+1],first=days[end],cutoff='T-1',regularization=L2,
                mean=mean.tolist(),scale=scale.tolist(),joint=beta.tolist(),iterations=iteration,
                rates=[float(counts[1:].sum()/n),float(counts[2]/n)],dataId=hash_id)


def rank_auc(y,p):
    """Mann–Whitney AUC with half credit for ties and O(n) memory."""
    pos = int(y.sum())
    neg = len(y)-pos
    if pos==0 or neg==0:
        return None
    order = np.argsort(p)
    ranks = p[order]
    starts = np.r_[0,np.flatnonzero(np.diff(ranks))+1]
    avg = (starts+1+np.r_[starts[1:],len(y)])*.5
    score = avg@np.add.reduceat(y[order].astype(float),starts)
    return float((score-pos*(pos+1)/2)/(pos*neg))


def check_year(a,model,days,end):
    start = days.index(model['first'])
    # The last signal whose opening falls in the next fold is not evaluated here.
    mask = (a['t']>=start)&(a['t']+1<end)
    sample = a[mask]
    x = design(sample['x'],np.array(model['mean']),np.array(model['scale']))
    prob = probabilities(x,np.array(model['joint']))
    output = []
    for j,label in enumerate(['低开','大幅低开']):
        y = (sample['y']>j).astype(int)
        p = prob[:,j+1:].sum(1)
        baseline = model['rates'][j]
        output.append({'训练次开截止':model['lastOpen'],'训练数':model['n'],
            '验证始':days[int(sample['t'].min())],'验证次开截止':days[int(sample['t'].max())+1],
            '目标':label,'样本':len(y),'事件':int(y.sum()),'实际率':float(y.mean()),
            '预测均值':float(p.mean()),'AUC':rank_auc(y,p),'Brier':float(np.mean((p-y)**2)),
            '训练历史频率':baseline,'历史频率Brier':float(np.mean((baseline-y)**2))})
    return output


def execute(folder,daily_only=False):
    folder.mkdir(parents=True,exist_ok=False)
    (folder/'models').mkdir()
    with TemporaryDirectory(dir=folder) as temp:
        path = Path(temp)/'daily.bin'
        days,info = build(folder,path,daily_only)
        a = np.memmap(path,dtype=DT,mode='r')
        require(len(a)==info['训练池'],'临时训练矩阵长度异常')
        bounds = [next(i for i,d in enumerate(days) if d>=s) for s in ('2024','2025','2026',SPLIT)]
        yearly,models = [],{}
        for j,end in enumerate(bounds):
            model = daily_fit(a,days,end,info['训练指纹'])
            models[days[end]] = model
            if j+1<len(bounds):
                yearly.extend(check_year(a,model,days,bounds[j+1]))
                table(folder/'M2年度向前验证.csv',yearly)
            else:
                save(folder/'models'/'M2长期日线.json',model)
            save(folder/'M2分期模型.json',models)
        del a


if __name__=='__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('folder',type=Path)
    parser.add_argument('--daily-only',action='store_true',help='Do not require KLineAPI research files')
    args = parser.parse_args()
    execute(args.folder,args.daily_only)
