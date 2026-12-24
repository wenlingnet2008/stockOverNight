"""Reconcile exported CSV files with cached market data and engine results independently."""
import csv
import gzip
import json
import math
import sqlite3
import statistics
import sys
from collections import Counter, defaultdict
from decimal import Decimal
from pathlib import Path

root = Path(__file__).resolve().parents[3]
cache = root / ".overnight-hold/klineapi-1m-2026H2"
out = cache / "test" if "--pilot" in sys.argv else root / "outputs/replay-1m-2026H2-tail15"
data = json.loads((out / "summary.json").read_text())
bars = sqlite3.connect((cache / "minute.sqlite").as_uri() + "?mode=ro", uri=True)
daily = sqlite3.connect((root / ".overnight-hold/history/2026-12-23/daily.sqlite").as_uri() + "?mode=ro", uri=True)
indexes = json.loads((cache / "indexes.json").read_text())
cap = 10000000
s = data["stages"][0]
def csvrows(stem):
    with (out / (stem+".csv")).open(encoding="utf-8-sig", newline="") as f:
        return list(csv.DictReader(f))
def close(a, b, tol=1e-8):
    assert math.isclose(a, b, abs_tol=tol), (a, b)
def cents(val):
    return int(Decimal(str(val))*100)
def tick(t):
    return int(t[:2])*60 + int(t[2:]) - 571 - (90 if t >= "1301" else 0)
def raw(code, d):
    row = bars.execute("SELECT content FROM minutes WHERE code=? AND d=? AND n=240",(code,d)).fetchone()
    assert row, (code,d)
    return json.loads(gzip.decompress(row[0]))
def fee(v, sell):
    commission = max((v+2000)//4000,500)
    transfer = (v+50000)//100000
    return commission + transfer + ((v+1000)//2000 if sell else 0)
def full(code):
    return ("sh" if code.startswith('6') else "sz")+code
ds = csvrows("逐日收益")
trades = csvrows("逐笔交易")
candidates = csvrows("候选分数明细")
tests = csvrows("参数敏感性")
assert len(trades)==s["n"] and len(ds)==data["cover"]["days"]
assert len({(t["信号日"],t["代码"]) for t in trades}) == len(trades)
assert len({(r["信号日"],r["代码"]) for r in candidates}) == len(candidates)
assert all(c["代码"].isdigit() and len(c["代码"])==6 for c in candidates)
due = defaultdict(int)
wins = losses = 0
fees = slip = 0
for t in trades:
    code, d, nd = full(t['代码']), t['信号日'],t['卖出日']
    assert nd==daily.execute("select min(trade_date) from trading_days where trade_date>?",(d,)).fetchone()[0]
    buy, sell = t['买入时间'], t['卖出时间']
    assert '1451'<=buy<='1454' and '0931'<=sell<='1130'
    q = int(t['股数'])
    assert 0<q and q%100==0 and float(t['基础分'])>=72 and int(t['排名'])<=10
    a,b=raw(code,d),raw(code,nd)
    assert a[tick(buy)][4]>0 and b[tick(sell)][4]>0
    entry, exit_price = cents(a[tick(buy)][3]),cents(b[tick(sell)][3])
    assert entry==cents(t["买入价元"]) and exit_price==cents(t["卖出价元"])
    total = (exit_price-entry)*q
    costs = fee(entry*q,False)+fee(exit_price*q,True)
    impacts = ((entry+exit_price)*q+1999)//2000
    assert costs==cents(t["税费元"]) and impacts==cents(t["滑点元"]), (t,costs,impacts)
    assert total==sum(cents(t[k]) for k in ['尾盘元','隔夜元','次晨元'])
    net = total-costs-impacts
    fees+=costs
    slip+=impacts
    assert net==cents(t["净利元"])
    due[d]+=net
    wins+=net>0
    losses+=net<0
assert wins==s["wins"] and losses==s["losses"]
assert fees==cents(s["fees"]) and slip==cents(s["slip"])
peak, dd, equity = cap, 0, cap
activity = Counter(t["信号日"] for t in trades)
returns = []
bench = dict.fromkeys(("sh000300","sh000905","sh000852"),1.)
for r in ds:
    if r['结算状态']=='未结算':
        assert not r['日收益率']
        continue
    date = r["信号日"]
    assert due[date]==cents(r["净盈亏元"])
    assert activity[date]==int(r["成交笔数"])<=3
    equity+=due[date]
    peak=max(peak,equity)
    dd=min(dd,equity/peak-1)
    returns.append(due[date]/cap)
    close(float(r["累计收益率"]),equity/cap-1)
    for k in bench:
        index = indexes[k]["daily"]
        bench[k]*=index[r['卖出日']]/index[date]
for k,v in bench.items():
    close(s["bench"][indexes[k]["name"]],v-1)
assert len(returns)==s["days"] and len(activity)==s["act"]
close(s["total"],equity/cap-1)
close(s['dd'],dd)
close(s['annual'],(equity/cap)**(242/len(returns))-1)
mu=statistics.mean(returns)
close(s['sharpe'],mu*math.sqrt(242)/statistics.stdev(returns))
close(s['sortino'],mu*math.sqrt(242/statistics.mean(min(0,x)**2 for x in returns)))
close(s['dayWin'],sum(x>0 for x in returns)/len(activity))
assert sum(cents(m['net']) for m in data['months'])==equity-cap
for c in candidates:
    ps=sum(Decimal(c[k+'得分']) for k in data['factors'].values())
    assert ps==Decimal(c['基础分'])
    assert ps+Decimal(c['涨停加分'])==Decimal(c['排名分'])
    a=raw(full(c['代码']),c['信号日'])
    assert cents(a[228][3])==cents(c['信号价元'])
    if c["参考委托状态"]=="closed":
        e,x,q=cents(c['参考买入价元']),cents(c['参考卖出价元']),int(c["参考股数"])
        pnl=(x-e)*q-fee(e*q,False)-fee(x*q,True)-((x+e)*q+1999)//2000
        close(float(c["参考净收益率"]),pnl/(e*q))
pairs=defaultdict(list)
for r in csvrows("方案逐日对照"):
    if r["可配对"]=="是":
        pairs[r["编号"]].append(cents(r["本方案净利元"])-cents(r["原方案净利元"]))
for t in tests:
    if t["区间"]=="全期" and int(t["有效日"]):
        found=pairs[t["编号"]]
        assert len(found)==int(t["有效日"])
        close(sum(found)/cap,float(t["同日收益差"]))
print(f'独立复核完成，{len(ds)} 个信号日 · {len(trades)} 笔成交 · {len(candidates)} 条候选 · {len(pairs)} 组配对。交易价格、费用、分数、风险指标、基准和参数差值一致。')
