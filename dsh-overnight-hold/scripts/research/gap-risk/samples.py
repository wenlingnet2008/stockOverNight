"""Reconstruct the frozen 16:28 research snapshot. All SQLite connections are read-only."""
import csv
import gzip
import hashlib
import json
import sqlite3
import subprocess
from contextlib import closing
from pathlib import Path

import numpy as np

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[3]
CACHE = ROOT / '.overnight-hold'
DAILY = CACHE / 'history/2026-12-23/daily.sqlite'
MINUTE = CACHE / 'klineapi-1m-2026H2'
SOURCE = ROOT / 'outputs/replay-1m-2026H2-settings-1628'
BOARDS = ('沪市主板', '深市主板', '创业板')
K = 20
BASE = ['量比', '换手率', '涨幅', '振幅', '日内位置', 'MA20乖离', '尾盘15分钟涨幅', '上证涨幅']
P0 = ['60日大幅低开率', '相似250日大幅低开率', '同类5日大幅低开率']
P1 = ['尾盘5分钟涨幅', '尾盘15分钟涨幅', '尾盘量占比', '均价乖离']
FACTORS = ['20日低开率', '20日大幅低开率', '60日低开率', '同类1日大幅低开率', *P0, *P1]


def require(ok, message):
    if not ok:
        raise ValueError(message)


def digest(data):
    return hashlib.sha256(json.dumps(data, sort_keys=True).encode()).hexdigest()


def read_csv(path):
    with path.open(encoding='utf-8-sig') as f:
        return list(csv.DictReader(f))


def calendar(db, batches):
    days = [r[0] for r in db.execute('SELECT trade_date FROM trading_days ORDER BY trade_date')]
    # Independent calendar check, including lookback and the last known next open.
    command = """import {previousTradingDays} from './lib/trading-calendar.js'
    console.log(JSON.stringify(previousTradingDays('2026-12-24', 372, {}).reverse()))"""
    expected = json.loads(subprocess.check_output(
        ['node', '--input-type=module', '-e', command], cwd=HERE.parents[2]))
    require(days[-372:] == expected, '日历缺口或冲突')
    require([b['d'] for b in batches] == days[-120:-1], '重复批次、日期缺失或范围不匹配')
    require([b['next'] for b in batches] == days[-119:], '下一交易日不匹配')
    return days[-372:]


def classify(c, o):
    require(c > 0 and o > 0, '开收盘价格必须为正')
    return int(o < c), int(100*o <= 99*c), int(100*o <= 98*c)


def label_issue(a, b, bar_close, bar_open):
    if not a or a[1] <= 0 or a[2] <= 0:
        return '收盘缺失或无成交'
    if not b:
        return '次日停牌或缺日线'
    if b[0] <= 0 or b[2] <= 0:
        return '次开缺失或无成交'
    if b[3]:
        return '次日公司行为'
    if bar_close != a[1]:
        return '收盘冲突'
    if bar_open != b[0]:
        return '次开冲突'
    return ''


def tail(raw, index, prev):
    # End-labelled 09:31..14:49 minutes and 09:35..14:45 five-minute bars.
    bars = raw[:229]
    require(len(bars) == 229 and len(index) >= 45, '盘中数据不足')
    price = bars[-1][3]
    volume = sum(b[4] for b in bars)
    amount = sum(b[5] for b in bars)
    require(price > 0 and volume > 0 and amount > 0 and prev > 0, '盘中价量异常')
    return {'尾盘5分钟涨幅': 100*(price/bars[-6][3]-1),
            '尾盘15分钟涨幅': 100*(price/bars[-16][3]-1),
            '尾盘量占比': sum(b[4] for b in bars[-15:])/volume,
            '均价乖离': 100*(price*volume*100/amount-1),
            '上证涨幅': 100*(index[44]/prev-1)}


def events(o, c, ex):
    """Per opening day. Keep calendar holes as zeros in numerator AND denominator."""
    prev = np.roll(c, 1)
    prev[0] = 0
    valid = (prev > 0) & (o > 0) & ~ex
    down = valid & (o < prev)
    deep = valid & (100*o <= 99*prev)
    before = np.roll(prev, 1)
    similar = (valid & (before > 0) & ~np.roll(ex, 1)
               & (prev*100 >= before*103) & (prev*100 <= before*106))
    return np.array([valid, down, deep, similar, similar & deep], dtype=np.int64)


def smooth(hits, n, prior):
    if prior is None:
        return hits/n if n else None
    return (hits + K*prior)/(n+K)


def histories(db, days, codes):
    by_day = {d: i for i, d in enumerate(days)}
    markets = {b: np.zeros((5, len(days)), dtype=np.int64) for b in BOARDS}
    stocks = {}
    changes = dict(db.execute('SELECT old_code,new_code FROM code_changes'))
    for code, board in db.execute('SELECT code,board FROM securities'):
        if board not in markets:
            continue
        o, c = np.zeros((2, len(days)), dtype=np.int64)
        ex = np.zeros(len(days), dtype=bool)
        dup = set()
        if code in changes:
            dup = {r[0] for r in db.execute('SELECT trade_date FROM bars WHERE code=?', (changes[code],))}
        query = '''SELECT trade_date,o,c,ex_json FROM bars WHERE code=? AND trade_date>=?
                   AND trade_date<=? AND volume_raw>0'''
        for d, op, cl, action in db.execute(query, (code, days[0], days[-1])):
            if d in by_day and d not in dup:
                i = by_day[d]
                o[i], c[i], ex[i] = op, cl, bool(action)
        series = events(o, c, ex)
        markets[board] += series
        if code in codes:
            stocks[code] = (board, series)
    markets['全市场'] = sum(markets.values())
    return stocks, markets


def historical(stocks, markets, code, i):
    board, series = stocks[code]
    result = {'板块': board}
    for length, start, name in [(20, 0, '20日'), (60, 0, '60日'), (250, 3, '相似250日')]:
        # Window ends at T-1 opening. Similarity uses T-2 (or earlier) close.
        window = slice(i-length, i)
        local = series[:, window].sum(1)
        prior = markets[board][:, window].sum(1)
        if not prior[start]:
            prior = markets['全市场'][:, window].sum(1)
        result[name+'有效数'] = int(local[start])
        for j, event in [(2, '大幅低开'), (1, '低开')] if not start else [(4, '大幅低开')]:
            rate = prior[j]/prior[start] if prior[start] else None
            result[name+event+'数'] = int(local[j])
            result[name+event+'率'] = smooth(int(local[j]), int(local[start]), rate)
    return result


def peers(past):
    """Only preceding batches. Results for yesterday use today's opening evidence."""
    result = {}
    for size in (1, 5):
        recent = past[-size:]
        prior = past[:-size]
        n, hits = sum(x[0] for x in recent), sum(x[1] for x in recent)
        old = sum(x[0] for x in prior)
        base = sum(x[1] for x in prior)/old if old else None
        key = f'同类{size}日'
        result[key+'有效数'] = n
        result[key+'大幅低开数'] = hits
        result[key+'大幅低开率'] = smooth(hits, n, base) if n else None
        result[key+'状态'] = ('预热' if len(recent) < size else
                          '含缺口' if any(x[2] for x in recent) else '有效' if n else '空池')
    return result


def raw_bars(db, code, d):
    record = db.execute('SELECT content FROM minutes WHERE code=? AND d=?', (code, d)).fetchone()
    return json.loads(gzip.decompress(record[0])) if record else []


def full(code):
    return ('sh' if code.startswith('6') else 'sz') + code


def collect():
    replay = json.loads((SOURCE/'replay.json').read_text())
    batches, setup = replay['all'], replay['setup']
    config = digest(setup)
    index = json.loads((MINUTE/'indexes.json').read_text())['sh000001']
    trades = read_csv(SOURCE/'逐笔交易.csv')
    fills = {(r['信号日'], full(r['代码'])): r for r in trades}
    require(len(fills) == len(trades) == 74, '交易文件与冻结版本不符')
    codes = {full(s['code']) for b in batches for s in b['candidates']}
    rows, coverage, past, seen = [], [], [], set()
    with closing(sqlite3.connect(DAILY.as_uri()+'?mode=ro', uri=True)) as db, closing(
            sqlite3.connect((MINUTE/'minute.sqlite').as_uri()+'?mode=ro', uri=True)) as minute:
        days = calendar(db, batches)
        stocks, markets = histories(db, days, codes)
        for b in batches:
            d, nxt = b['d'], b['next']
            i = days.index(d)
            book = b['books']['base']
            missing = 'passed' not in b
            settled = 'issues' not in book
            require(not missing or not b['candidates'], '不完整信号批次含候选')
            plans = {t['code'] for t in book.get('trades', []) if t['plannedShares'] > 0}
            # Incomplete books omit the trade array. Attribute only explicit failed orders.
            failed = {msg.split()[0] for msg in book.get('issues', [])}
            peer = peers(past)
            valid = deep = 0
            for s in b['candidates']:
                code = full(s['code'])
                key = (d, code)
                require(key not in seen, f'重复候选 {key}')
                seen.add(key)
                today = raw_bars(minute, code, d)
                tomorrow = raw_bars(minute, code, nxt)
                require(today[228][3] == s['price'], f'14:49 价格不符 {key}')
                x = dict(zip(BASE[:6], [s[k] for k in ('vr','turnover','pct','amplitude','position','bias20')]))
                x.update(tail(today, index['intraday'][d]['qq5'], index['daily'][days[i-1]]))
                x.update(historical(stocks, markets, code, i))
                x.update(peer)
                query = 'SELECT o,c,volume_raw,ex_json FROM bars WHERE code=? AND trade_date=?'
                a, z = (db.execute(query, (code, date)).fetchone() for date in (d, nxt))
                close = round(today[-1][3]*100) if len(today) == 240 else None
                opening = round(tomorrow[0][0]*100) if tomorrow else None
                issue = label_issue(a, z, close, opening)
                label = {}
                if not issue:
                    down, severe, extreme = classify(a[1], z[0])
                    label = {'低开': down, '大幅低开': severe, '低开至少2%': extreme,
                             '缺口': z[0]/a[1]-1}
                    valid += 1
                    deep += severe
                t = fills.get(key)
                if t:
                    require(not issue and a[1] == round(float(t['当日收盘元'])*100)
                            and z[0] == round(float(t['次日开盘元'])*100)
                            and (z[0]-a[1])*int(t['股数']) == round(float(t['隔夜元'])*100),
                            f'交易对账不符 {key}')
                plan = s['code'] in plans | failed
                info = {'信号日': d, '代码': code, '名称': s['name'], '下一交易日': nxt,
                        '基础分': s['score'], '达标': int(s['score'] >= setup['params']['min_score']),
                        '计划买入': int(plan) if settled or plan or s['score'] < setup['params']['min_score'] else None,
                        '回测买入': int(bool(t)), '配置指纹': config, '来源': 'KLineAPI分钟/腾讯日线与指数',
                        '快照时间': '14:49', '特征截止': '14:49', '决策时间': '14:50'}
                post = {'收盘分': a[1] if a else None, '次开分': z[0] if z else None,
                        '分钟次开分': opening, '标签缺口': issue, '旧版有效': int(settled and s['status'] != 'gap'),
                        '新版有效': int(not issue), '持仓隔夜元': float(t['隔夜元']) if t else None, **label}
                rows.append({'id': info, 'x': x, 'y': post})
            n = len(b['candidates'])
            past.append((valid, deep, missing or valid < n))
            coverage.append({'信号日': d, '下一交易日': nxt, '候选': n, '有效': valid, '缺标签': n-valid,
                             '状态': '信号缺失' if missing else '空池' if not n else '有候选',
                             '原组合结算': int(settled), '组合缺口': '、'.join(book.get('issues', []))})
    bought = [r['y'] for r in rows if r['id']['回测买入']]
    require((len(rows), len(bought), sum(y['低开'] for y in bought), sum(y['大幅低开'] for y in bought))
            == (441, 74, 48, 18), '冻结候选或交易标签未通过复核')
    require(sum(r['y']['旧版有效'] for r in rows) == 422, '旧版样本口径不符')
    return rows, coverage, {'setup': setup, 'configTime': replay['configTime'], 'configId': config,
                            'calendar': days, 'replayId': digest(replay), 'inputsId': digest(rows)}
