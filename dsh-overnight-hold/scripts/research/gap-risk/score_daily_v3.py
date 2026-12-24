"""Run the independent frozen M2 model using an unadjusted daily snapshot only."""
import argparse
from contextlib import closing
from datetime import date
import json
from pathlib import Path
import sqlite3

import numpy as np
from daily_v3 import DAILY_NAMES, daily_features, series
from samples import DAILY, BOARDS, require
from models import predict


def score(db,model,code,signal):
    require(model['training']=='daily-only' and model['features']==DAILY_NAMES,
            '需要 M2 长期日线模型')
    require(model['lastOpen']<signal and model['first']<=signal,'信号日早于模型生效日期')
    days = [r[0] for r in db.execute(
        'SELECT trade_date FROM trading_days WHERE trade_date<=? ORDER BY trade_date DESC LIMIT 62',
        (signal,))][::-1]
    require(len(days)==62 and days[-1]==signal,'信号日不在快照日历或历史日历不足')
    found = db.execute('SELECT board FROM securities WHERE code=?',(code,)).fetchone()
    require(found and found[0] in BOARDS,'未收录此代码或板块')
    change = db.execute('SELECT new_code FROM code_changes WHERE old_code=?',(code,)).fetchone()
    ignore = set()
    if change:
        ignore = {r[0] for r in db.execute('SELECT trade_date FROM bars WHERE code=? AND trade_date<?',
                                          (change[0],signal))}
    b = series(db,code,{d:i for i,d in enumerate(days[:-1])},ignore)
    # Do not even read the signal-day candle for inference.
    _,x,ok = daily_features(np.vstack([b,np.full(7,np.nan)]),found[0],
                            np.array([date.fromisoformat(d).weekday()==4 for d in days]))
    require(ok[-1],'历史记录不足或前一交易日停牌')
    features = dict(zip(DAILY_NAMES,x[-1].tolist()))
    p,q = predict(model,[{'x':features}])[0]
    return dict(code=code,signal=signal,cutoff=days[-2],lastOpen=model['lastOpen'],mode='observe-only',
                provider=model['provider'],pDown=float(p),pDeep=float(q),features=features,
                note='仅为日线基础概率，未针对 V2 尾盘候选校准。')


if __name__=='__main__':
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument('model',type=Path)
    cli.add_argument('code',help='例如 sh600259')
    cli.add_argument('signal',help='交易日 YYYY-MM-DD')
    cli.add_argument('--daily',type=Path,default=DAILY)
    args = cli.parse_args()
    with closing(sqlite3.connect(args.daily.resolve().as_uri()+'?mode=ro',uri=True)) as db:
        print(json.dumps(score(db,json.loads(args.model.read_text()),args.code,args.signal),
                         ensure_ascii=False,indent=2,allow_nan=False))
