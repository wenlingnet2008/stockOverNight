"""Build a broader training set while retaining the original V2 evaluation cohort."""
from collections import Counter, defaultdict
from contextlib import closing
import csv
import gzip
import json
import math
from pathlib import Path
import re
import sqlite3
from statistics import median

from samples import (DAILY, MINUTE, ROOT, SOURCE, P0, P1, calendar, classify, digest,
                     historical, histories, peers, read_csv, require)

REFERENCE = ROOT/'outputs/gap-risk/opening-gap-v1'
COARSE = ROOT/'outputs/coarse-2024-01-01-2026-12-23/逐日入围明细.csv'
NAMES = P0+P1


def key(r):
    return (r['代码'],r['信号日'])


def reference():
    meta = json.loads((REFERENCE/'运行配置.json').read_text())
    rows = read_csv(REFERENCE/'事后标签.csv')
    features = {key(r): r for r in read_csv(REFERENCE/'盘中特征.csv')}
    require(len(rows)==len(features)==len(set(map(key, rows)))==441, '原策略样本键不唯一')
    original = {}
    for r in rows:
        k = key(r)
        x = {name:float(features[k][name]) if features[k][name] else None for name in NAMES}
        info = {name:r[name] for name in ('代码','信号日','下一交易日','名称')}
        info.update({name:int(r[name]) for name in ('回测买入','达标')})
        post = {name:int(r[name]) for name in ('新版有效','低开','大幅低开','收盘分','次开分') if r[name]}
        if post['新版有效']:
            post['缺口'] = float(r['缺口'])
        original[k] = {'x':x, 'id':info, 'y':post}
    return original, meta


def peer_rates(original, coverage):
    # Keep the reference V2 peer definition, even on days with no V2 candidates.
    by_date = defaultdict(list)
    for r in original.values():
        by_date[r['id']['信号日']].append(r['y'])
    past, result = [], {}
    for row in coverage:
        d = row['信号日']
        result[d] = peers(past)[P0[2]]
        labels = [r['大幅低开'] for r in by_date[d] if r['新版有效']]
        require(len(labels)==int(row['有效']), '原策略日期对账失败')
        past.append((len(labels), sum(labels), row['状态']=='信号缺失' or int(row['缺标签'])>0))
    return result


def anchors(signals):
    # The main downloader always requested T and T+1 for each archived coarse signal.
    # Only use this historical target list on T+1, never for admission on T.
    with COARSE.open(encoding='utf-8-sig') as f:
        next_day = {(c, signals[d]) for d,c,_,_,valid,_ in list(csv.reader(f))[1:]
                    if valid=='是' and d in signals}
    for row in json.loads((MINUTE/'extra.json').read_text()):
        if row['d'] in signals and set(row['hits']) & {'涨幅低','涨幅高','振幅','送转补充'}:
            next_day.add((row['code'],signals[row['d']]))
    return next_day


def split_ratio(ex):
    return 1+sum(float(v)/10 for v in re.findall(r'[送转](?:增)?([0-9.]+)股', ex.get('FHcontent','')))


def reference_price(today, last):
    ex = today['ex']
    return math.floor((last['c']-float(ex.get('fh_sh') or 0)*10)/split_ratio(ex)+.500000001)


def bounds(prefix, prev, prior, ex):
    """Sufficient intraday conditions for a requested main minute path. No final bars."""
    if len(prior)!=5:
        return False
    high = max(b[1] for b in prefix)
    low = min(b[2] for b in prefix)
    volume = sum(b[4] for b in prefix)
    ratio, qty, volumes = split_ratio(ex), [], []
    for row in prior[::-1]:
        v = row['v']*ratio
        volumes.append(v)
        if row['turn'] and row['turn']>0:
            qty.append(v*10000/row['turn'])
        ratio *= split_ratio(row['ex'])
    if len(qty)<3:
        return False
    shares = median(qty)
    price = prev/100
    if not (volume+10 >= 1.47*sum(volumes)/5*229/240 and
            (volume+10)*10000 >= shares*2.97 and high*shares>=49.97e8 and low*shares<=200.03e8):
        return False
    # Only combinations actually requested in baseline and expansion scripts.
    return any(high>=price*(1+(lo-.03)/100) and low<=price*(1+(hi+.03)/100)
               and high-low>=price*(amp-.03)/100 for lo,hi,amp in
               [(2.5,6,3),(2,6,3),(2.5,7,3),(2.5,6,2)])


def quality(bars, today, tomorrow, opening):
    if not today or not tomorrow or not tomorrow['v']:
        return '次日停牌或日线缺失'
    if tomorrow['ex']:
        return '次日公司行为'
    if tomorrow['o'] <= 0 or today['c'] <= 0:
        return '缺开收盘'
    if opening != tomorrow['o']:
        return '次开冲突'
    if len(bars)!=240 or not all(b and len(b)==6 and 0<b[2]<=min(b[:2]+[b[3]])
                                and max(b[0],b[3])<=b[1] and b[4]>=0 and b[5]>=0 for b in bars):
        return '分钟缺失或价量异常'
    prices = [bars[0][0],max(b[1] for b in bars),min(b[2] for b in bars),bars[-1][3]]
    if [round(p*100) for p in prices] != [today[k] for k in ('o','h','l','c')]:
        return '日线与分钟价格冲突'
    if (not today['v'] or not today['a'] or abs(sum(b[4] for b in bars)/today['v']-1)>.02
            or abs(sum(b[5] for b in bars)/today['a']-1)>.02):
        return '量额偏差超2%'
    return ''


def load_bars(db, code, days):
    query = '''SELECT trade_date,o,h,l,c,volume_raw,amount_wan,turnover,ex_json FROM bars
               WHERE code=? AND trade_date>=? AND trade_date<=? ORDER BY trade_date'''
    return {d:dict(o=o,h=h,l=l,c=c,v=v,a=a*10000,turn=t,ex=json.loads(e) if e else {})
            for d,o,h,l,c,v,a,t,e in db.execute(query,(code,days[-150],days[-1]))}


def minute_features(bars):
    # No external index. 09:31..14:49 only, vol in lots and amount in yuan.
    prefix = bars[:229]
    require(len(prefix)==229, '缺少盘中分钟')
    price = prefix[-1][3]
    volume = sum(b[4] for b in prefix)
    amount = sum(b[5] for b in prefix)
    return {P1[0]:100*(price/prefix[-6][3]-1),P1[1]:100*(price/prefix[-16][3]-1),
            P1[2]:sum(b[4] for b in prefix[-15:])/volume,P1[3]:100*(price*volume*100/amount-1)}


def generate():
    original, meta = reference()
    batches = json.loads((SOURCE/'replay.json').read_text())
    require(digest(batches)==meta['replayId'], '旧版回放文件有变动')
    peer = peer_rates(original, read_csv(REFERENCE/'逐日覆盖.csv'))
    rows, issues, stats = [], [], Counter()
    with closing(sqlite3.connect(DAILY.as_uri()+'?mode=ro', uri=True)) as db, closing(
            sqlite3.connect((MINUTE/'minute.sqlite').as_uri()+'?mode=ro', uri=True)) as minute:
        days = calendar(db, batches['all'])
        require(meta['calendar']==days, '日历变化')
        signals = dict(zip(days[-120:-1],days[-119:]))
        prior_watch = anchors(signals)
        codes = {r[0] for r in minute.execute('SELECT DISTINCT code FROM minutes')}
        stocks, markets = histories(db,days,codes)
        positions = {d:i for i,d in enumerate(days)}
        print('核验分钟与日线',len(codes),'只股票',flush=True)
        for num,code in enumerate(sorted(codes)):
            if num and num%500==0:
                print('已检查',num,'有效样本',len(rows),flush=True)
            main = {d:json.loads(gzip.decompress(blob)) for d,blob in minute.execute(
                'SELECT d,content FROM minutes WHERE code=? AND n=240 ORDER BY d',(code,))}
            daily = load_bars(db, code, days)
            trading = sorted(daily)
            for d in sorted(main):
                stats['主库完整股票日'] += 1
                if d not in signals:
                    stats['无后续交易日'] += 1
                    issues.append({'代码':code,'信号日':d,'原因':'无后续交易日'})
                    continue
                k = (code,d)
                i, nxt = positions[d], signals[d]
                stats['核验股票日'] += 1
                def exclude(reason):
                    stats[reason] += 1
                    issues.append({'代码':code,'信号日':d,'原因':reason})
                if nxt not in main or len(main[nxt])!=240 or not main[nxt][0]:
                    exclude('主库缺紧邻次日分钟')
                    continue
                stats['连续交易日配对'] += 1
                if not daily.get(d) or not daily.get(days[i-1]) or code not in stocks:
                    exclude('缺当日或前日行情')
                    continue
                today, tomorrow = daily[d],daily.get(nxt)
                prior = [daily[t] for t in trading if t<d][-5:]
                prev = reference_price(today,prior[-1])
                if prev<=0:
                    exclude('前收异常')
                    continue
                bars = main[d]
                opening = round(main[nxt][0][0]*100)
                issue = quality(bars,today,tomorrow,opening)
                if issue:
                    exclude(issue)
                    continue
                close_cents = round(bars[-1][3]*100)
                source = 'KLineAPI'
                if k in original:
                    route = '原V2'
                elif bounds(bars[:229],prev,prior,today['ex']):
                    route = '盘中宽筛'
                elif k in prior_watch:
                    route = '前日粗筛'
                else:
                    route = '区间附带'
                if k in original and not original[k]['y']['新版有效']:
                    exclude('原策略证据异常')
                    continue
                if not sum(b[4] for b in bars[:229]) or not sum(b[5] for b in bars[:229]):
                    exclude('盘中无成交')
                    continue
                tail_x = minute_features(bars)
                hist = historical(stocks,markets,code,i)
                if not hist['60日有效数']:
                    exclude('无历史开盘')
                    continue
                x = {P0[0]:hist[P0[0]],P0[1]:hist[P0[1]],P0[2]:peer[d],
                     **{k:tail_x[k] for k in P1}}
                down, deep, _ = classify(close_cents,opening)
                cents = round(bars[228][3]*100)
                strong = 102*prev <= 100*cents <= 108*prev
                if k in original:
                    ref = original[k]
                    require(all((x[f] is None and ref['x'][f] is None) or
                                math.isclose(x[f],ref['x'][f],abs_tol=1e-11) for f in NAMES),f'特征冲突 {k}')
                    require((down,deep)==(ref['y']['低开'],ref['y']['大幅低开']) and strong,f'标签冲突 {k}')
                info = {'代码':code,'信号日':d,'下一交易日':nxt,'来源':source,'入池':route,
                        '原V2':int(k in original),'强势':int(strong),'14时49分涨幅%':100*(cents/prev-1),
                        '次开分钟核对':1}
                y = {'新版有效':1,'低开':down,'大幅低开':deep,'收盘分':close_cents,'次开分':opening}
                rows.append({'id':info,'x':x,'y':y})
                stats[source] += 1
    rows.sort(key=lambda r:(r['id']['信号日'], r['id']['代码']))
    require(len(rows)==len(set(key(r['id']) for r in rows)), '训练样本重复')
    require(len(rows)+len(issues)==stats['主库完整股票日'], '训练样本对账失败')
    require(sum(r['id']['原V2'] for r in rows)==436, '原始策略样本缺失，请核对排除原因')
    return rows, issues, dict(stats)


if __name__=='__main__':
    import sys
    from run import save, table
    path=Path(sys.argv[1])
    require(not path.exists() or not any(path.iterdir()), "不得覆盖已有样本")
    path.mkdir(parents=True,exist_ok=True)
    rows, issues, stats = generate()
    table(path/'训练样本.csv', [{**r['id'],**r['x'],**r['y']} for r in rows])
    table(path/'排除记录.csv', issues)
    save(path/'清洗统计.json', {**stats, '样本指纹':digest((path/'训练样本.csv').read_text(encoding='utf-8-sig'))})
    print(stats,'合计',len(rows),'强势',sum(r['id']['强势'] for r in rows))
