"""Export the two frozen research models and strictly time-split replay evidence."""
import sys, json, sqlite3
from pathlib import Path
from contextlib import closing
DIR = Path(__file__).resolve().parents[1]
sys.path.insert(0,str(DIR.parent/'dsh-overnight-hold/scripts/research/gap-risk'))
from samples import DAILY, histories, BOARDS, read_csv, P0, P1
from expand_samples import reference, REFERENCE, peer_rates
from run import save

base = DIR.parent/'outputs/gap-risk/klineapi-v2'
out = DIR/'models'
out.mkdir(exist_ok=True)
read = lambda p:json.loads(p.read_text())
ref, meta = reference()
months = read(base/'每月模型.json')
model_keys = {'group':'分组','strong':'强势'}
pack = {'final': {k:read(base/'models'/(v+'模型.json')) for k,v in model_keys.items()}}
for month, states in months.items():
    pack[month] = {k:states[v] for k,v in model_keys.items()}
for models in pack.values():
    for state in models.values():
        assert state['features']==P0+P1 and state['minuteProvider']=='klineapi'
        for k in ('params','nonTargetOffsets'):
            state.pop(k,None)
save(out/'weights.json',pack)
replay=[]
for (code, day),r in ref.items():
    if day[:7] not in months:continue
    y=r['y']
    replay.append(dict(date=day, code=code, name=r['id']['名称'], next=r['id']['下一交易日'],
        features=[r['x'][k] for k in P0+P1], gap=y.get('缺口')))
assert len(replay)==152 and sum(r['gap'] is not None for r in replay)==149
save(out/'replay.json',replay)
days=meta['calendar']
with closing(sqlite3.connect(DAILY.as_uri()+'?mode=ro',uri=True)) as db:
    _,markets=histories(db,days,set())
    priors={}
    for i,day in enumerate([*days,'2026-12-24']):
        if day<'2026-10-01':continue
        priors[day]={}
        for board in BOARDS:
            a=markets[board][:,i-60:i].sum(1)
            b=markets[board][:,i-250:i].sum(1)
            priors[day][board]=[a[2]/a[0],b[4]/b[3]]
coverage=read_csv(REFERENCE/'逐日覆盖.csv')
# The last confirmed next open already exists by the final session's 14:49 cutoff.
assert coverage[-1]['下一交易日']==days[-1]
coverage.append({'信号日':days[-1],'有效':0,'状态':'信号缺失','缺标签':0})
peers=peer_rates(ref,coverage)
save(out/'history.json',dict(peers={k:v for k,v in peers.items() if k>='2026-10'},priors=priors))
