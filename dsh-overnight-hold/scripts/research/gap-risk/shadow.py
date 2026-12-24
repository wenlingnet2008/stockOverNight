"""Optional read-only forward recorder. Writes only to a separate observation directory."""
import argparse
import json
import sqlite3
import subprocess
from contextlib import closing
from datetime import datetime
from pathlib import Path
from zoneinfo import ZoneInfo
import numpy as np

from samples import HERE, CACHE, ROOT, digest, histories, historical, peers, classify, require
from models import predict, band, VERSION

TZ = ZoneInfo('Asia/Shanghai')


def once(path, data):
    payload = json.dumps(data, ensure_ascii=False, allow_nan=False, indent=2)
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open('x', encoding='utf8') as f:
        f.write(payload+'\n')


def read(path):
    return json.loads(path.read_text(encoding='utf8'))


def archive(dir_, date, provider, action):
    proc = subprocess.run(['node', str(HERE/'archive.mjs'), str(dir_), date, provider, action],
                          capture_output=True, text=True)
    if proc.returncode:
        raise ValueError(next((s for s in proc.stderr.splitlines() if s.startswith('Error:')),
                              '研究归档读取失败，检查工作区与数据版本'))
    return json.loads(proc.stdout)


def live_tail(s):
    p = s['points']
    require(not s['stale'], '报价过期')
    require(not s['estimated'], '分时均价为估算')
    require([b['time'] for b in p] == [str(1434+i) for i in range(16)], '14:34 至 14:49 分时不完整')
    require(all(b.get('price', 0) > 0 and b.get('cum_vol', -1) >= 0 for b in p)
            and all(b['cum_vol'] >= a['cum_vol'] for a, b in zip(p, p[1:])), '价量异常')
    end = p[-1]
    require(end.get('avg', 0) > 0 and end['cum_vol'] > 0, '缺分时均价或成交量')
    return {'尾盘5分钟涨幅': 100*(end['price']/p[-6]['price']-1),
            '尾盘15分钟涨幅': 100*(end['price']/p[0]['price']-1),
            '尾盘量占比': 1-p[0]['cum_vol']/end['cum_vol'],
            '均价乖离': 100*(end['price']/end['avg']-1)}


def prior_peers(db, folder, batch):
    quotes = {c:(o, pc, v) for c,o,pc,v in batch['quotes']}
    past = []
    sessions = batch['past'] + [batch['date']]
    for d, nxt in zip(sessions, sessions[1:]):
        file = folder/(d+'.json')
        if not file.exists():
            past.append((0,0,True))
            continue
        prior = read(file)
        require(prior['next'] == nxt and prior['key'] == batch['key'], '前瞻批次日历或配置变化')
        hits = n = 0
        for item in prior['rows']:
            code = item['code']
            a = db.execute('SELECT c FROM bars WHERE code=? AND trade_date=? AND volume_raw>0',
                           (code,d)).fetchone()
            if not a:
                continue
            if nxt == batch['date']:
                op, prev, vol = quotes.get(code, (None,None,None))
                if not (op and prev and vol and round(prev*100) == a[0]):
                    continue
                opening = round(op*100)
            else:
                b = db.execute('SELECT o FROM bars WHERE code=? AND trade_date=? AND volume_raw>0 AND ex_json IS NULL',
                               (code,nxt)).fetchone()
                if not b:
                    continue
                opening = b[0]
            hits += classify(a[0], opening)[1]
            n += 1
        past.append((n,hits,n != len(prior['rows'])))
    return peers(past)


def observe(batch, state, folder, daily):
    date, days = batch['date'], batch['past']
    require(state['mode']=='observe-only' and state['version']==VERSION and date>state['lastOpen'],
            '模型版本或训练边界不符')
    require(not state.get('minuteProvider') or state['minuteProvider']==batch['provider'],
            '分钟行情源与模型不匹配')
    require(batch['params']==state['params'], '策略参数变化，需单独验证')
    require(len(days)==252 and days[-1]<date, '历史交易日历不足')
    codes = {s['code'] for s in batch['pool']}
    require(len(codes)==len(batch['pool']), '重复候选')
    with closing(sqlite3.connect(daily.as_uri()+'?mode=ro', uri=True)) as db:
        available = [r[0] for r in db.execute(
            'SELECT trade_date FROM trading_days WHERE trade_date>=? ORDER BY trade_date', (days[0],))]
        require(available==days, '需要截至上一交易日的完整历史日 K 快照')
        stocks, markets = histories(db, days, codes)
        peer = prior_peers(db, folder, batch)
    observations = []
    for s in batch['pool']:
        r = {k:s[k] for k in ('code','name','score','quote')}
        try:
            require(s['code'] in stocks, '无个股历史')
            x = {**historical(stocks, markets, s['code'], len(days)), **peer}
            require(x['60日有效数'] > 0, '无有效历史开盘')
            if state['name']=='G2':
                x.update(live_tail(s))
            p, q = predict(state, [{'x':x}])[0]
            r.update(x=x, pDown=p, pDeep=q, scoreRisk=100*q,
                     band=band(q, *np.array(state['thresholds'])[:,1]),
                     imputed=[k for k in state['features'] if x[k] is None])
        except ValueError as e:
            r['missing'] = str(e)
        observations.append(r)
    record = {k:batch[k] for k in ('date','next','provider','key','stamp','id')}
    return {**record, 'modelId':digest(state), 'lastOpen':state['lastOpen'], 'rates':state['rates'],
            'featureCutoff':'14:49', 'rows':observations}


def settle(record, evidence):
    require(record['id']==evidence['id'], '选中批次发生变化')
    evidence_by_code = {t['code']:t for t in evidence['outcome']}
    require(set(evidence_by_code)=={r['code'] for r in record['rows']}, '候选集合发生变化')
    labels = []
    for item in evidence_by_code.values():
        if not item['prices']:
            down, deep, extreme = classify(item['close'], item['open'])
            item.update(down=down, deep=deep, extreme=extreme)
        labels.append(item)
    return {'recordId':digest(record), 'labels':labels}


def record_time(now):
    require(now.strftime('%H:%M') == '14:50', '仅限上海时间 14:50 当分钟，不允许补造预测')


def update_labels(folder, record, evidence):
    """Append a revision on change. A missing stock never discards peers' valid outcomes."""
    result = settle(record, evidence)
    paths = sorted(folder.glob('*.json'))
    if not paths or read(paths[-1]) != result:
        once(folder/f'{len(paths)+1:06}.json', result)
    return result


def summary(base, state, now, refresh):
    count = predicted = valid = events = signals = 0
    pairs, bought, high, low, feature_values = [], [], [], [], []
    for file in sorted(base.glob('????-??-??.json')):
        record = read(file)
        require(record['modelId'] == digest(state), '模型版本不匹配')
        folder = base/'outcomes'/file.stem
        if refresh and now.isoformat() >= record['next']+'T15:05:00':
            try:
                update_labels(folder, record, refresh(record))
            except ValueError as e:
                print(file.stem, '未更新', str(e))
        signals += bool(record['rows'])
        count += len(record['rows'])
        by_code = {r['code']:r for r in record['rows'] if 'pDeep' in r}
        predicted += len(by_code)
        feature_values.extend([r['x'] for r in by_code.values()])
        paths = sorted(folder.glob('*.json'))
        if not paths:
            continue
        result = read(paths[-1])
        require(result['recordId']==digest(record), '预测与标签不匹配')
        for t in result['labels']:
            if t['prices']:
                print(file.stem, t['code'], '、'.join(t['prices']))
                continue
            valid += 1
            if t['bought'] is None:
                print(file.stem, t['code'], '缺原策略成交证据')
            if t['code'] not in by_code:
                continue
            y = t['deep']
            pred = by_code[t['code']]
            pair = (pred['pDeep'], y)
            pairs.append(pair)
            if t['bought']:
                events += y
                bought.append(pair)
            if pred['band']=='高':
                high.append(y)
            elif pred['band']=='低':
                low.append(y)
    print('前瞻有候选日', signals, '预测', predicted, '/', count, '已回填', valid,
          '原策略买入大幅低开', events, '仅观察')
    for title, group in [('全部候选',pairs),('原策略买入',bought)]:
        if group:
            p, y = np.array(group).T
            print(title, '可验证',len(group),'预测/实际',round(p.mean(),4),round(y.mean(),4),
                  'Brier/基准', round(np.mean((p-y)**2),5), round(np.mean((state['rates'][1]-y)**2),5))
    if high and low:
        print('高低组发生率',round(np.mean(high),4),round(np.mean(low),4))
    for k, mean, scale in zip(state['features'], state['mean'], state['scale']):
        values = [x[k] for x in feature_values if x[k] is not None]
        if values:
            print(k, '有效数',len(values),'均值偏移（训练标准差）',round((np.mean(values)-mean)/scale,3))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('action', choices=['record','settle','status'])
    parser.add_argument('--dir', type=Path, default=CACHE)
    parser.add_argument('--model', type=Path, required=True)
    parser.add_argument('--provider', choices=['tencent','klineapi'])
    parser.add_argument('--daily', type=Path)
    args = parser.parse_args()
    state = read(args.model)
    args.provider = args.provider or state.get('minuteProvider', 'tencent')
    require(not state.get('minuteProvider') or state['minuteProvider']==args.provider,
            '该模型仅接受 KLineAPI 分钟行情')
    base = ROOT/'outputs/gap-risk/forward'/digest(state)/args.provider/digest(str(args.dir.resolve()))[:16]
    now = datetime.now(TZ)
    day = now.date().isoformat()
    if args.action == 'record':
        record_time(now)
        batch = archive(args.dir, day, args.provider, 'record')
        daily = args.daily or CACHE/'history'/batch['past'][-1]/'daily.sqlite'
        result = observe(batch, state, base, daily.resolve())
        stamp = datetime.now(TZ)
        record_time(stamp)
        result['recordedAt'] = stamp.isoformat()
        once(base/(day+'.json'), result)
        print('已冻结', day, len(result['rows']), '只', base)
        return
    def refresh(record):
        return archive(args.dir, record['date'], args.provider, 'settle')
    summary(base, state, now, refresh if args.action=='settle' else None)


if __name__ == '__main__':
    try:
        main()
    except (FileExistsError, sqlite3.Error, ValueError) as error:
        raise SystemExit(str(error))
