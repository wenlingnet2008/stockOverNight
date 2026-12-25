"""Export the two frozen research models and strictly time-split replay evidence."""
import sys, json, sqlite3
from pathlib import Path
from contextlib import closing
DIR = Path(__file__).resolve().parents[1]
sys.path.insert(0,str(DIR.parent/'dsh-overnight-hold/scripts/research/gap-risk'))
from samples import DAILY, histories, BOARDS, read_csv, P0, P1
from expand_samples import REFERENCE, peer_rates
from run import save
from daily_v3 import EXTRA
from study_v3 import inputs, MONTHS

base = Path(sys.argv[1]) if len(sys.argv)>1 else DIR.parent/'outputs/gap-risk/v3-m1-m2'
out = DIR/'models'
out.mkdir(exist_ok=True)
read = lambda p:json.loads(p.read_text())
# inputs verifies the main cohort, T-1 cutoffs and feature fingerprint.
_, _, ref, meta = inputs(base)
config = read(base/'运行配置.json')
months = read(base/'逐月模型.json')
assert sorted(months)==list(MONTHS)==config['months']
model_keys = {'group':'M1分组','strong':'M1强势'}
features = P0+P1+EXTRA
pack = {'final': {k:read(base/'models'/(v+'.json')) for k,v in model_keys.items()}}
for month, states in months.items():
    pack[month] = {k:states[v] for k,v in model_keys.items()}
for period, models in pack.items():
    for arm, state in models.items():
        assert state['features']==features and state['minuteProvider']=='klineapi'
        assert state['name']=='M1' and state['name']+state['arm']==model_keys[arm]
        assert state['training']=='klineapi-v3-m1' and state['mode']=='observe-only'
        assert state['dailyCutoff']=='T-1' and state['minuteCutoff']=='14:49'
        if period=='final':
            assert state['inputsId']==config['inputsId'] and state['lastOpen']==meta['calendar'][-1]
        else:
            assert state['lastOpen']<state['bandDate']==next(d for d in meta['calendar'] if d.startswith(period))
        for k in ('params','nonTargetOffsets'):
            state.pop(k,None)
replay=[]
for (code, day),r in ref.items():
    if day[:7] not in months:continue
    y=r['y']
    replay.append(dict(date=day, code=code, name=r['id']['名称'], next=r['id']['下一交易日'],
        features=[r['x'][k] for k in features], gap=y.get('缺口')))
assert len(replay)==152 and sum(r['gap'] is not None for r in replay)==149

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
save(out/'weights.json',pack)
save(out/'replay.json',replay)
save(out/'history.json',dict(peers={k:v for k,v in peers.items() if k>='2026-10'},priors=priors))
