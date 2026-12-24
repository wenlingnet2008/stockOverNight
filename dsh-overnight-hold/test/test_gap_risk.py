import copy
from datetime import datetime
import json
from pathlib import Path
import sqlite3
import subprocess
import sys
import tempfile
import unittest

import numpy as np

MOD = Path(__file__).resolve().parents[1]/'scripts/research/gap-risk'
sys.path.insert(0, str(MOD))
import samples as s
import models as m
import evaluate as ev
import shadow


def fixture():
    return [{'id': {'信号日': '2026-09-01', '下一交易日': '2026-09-02'},
             'x': {key: (i+j)%7 for j, key in enumerate(dict.fromkeys(s.BASE+s.P0+s.P1))},
             'y': {'低开': int(i%3 > 0), '大幅低开': int(i%3 == 2), '新版有效': 1}}
            for i in range(45)]


class GapTest(unittest.TestCase):
    def test_label(self):
        self.assertEqual(s.classify(1000, 990), (1,1,0))
        self.assertEqual(s.classify(1000, 991), (1,0,0))
        self.assertEqual(s.classify(1000, 980), (1,1,1))
        self.assertEqual(s.classify(1000, 1000), (0,0,0))
        a = (1000,1000,50,None)
        self.assertEqual(s.label_issue(a,a,1000,1000), '')
        for bad in [None, (0,1000,50,None), (1000,1000,50,'ex'), (1000,1000,0,None)]:
            self.assertTrue(s.label_issue(a,bad,1000,1000))
        self.assertTrue(s.label_issue(a,a,1000,999))

    def test_missing_sessions(self):
        bars = np.array([1000,1040,0,1050,1030,1000])
        flags = np.array([False]*5+[True])
        out = s.events(bars, bars, flags)
        self.assertEqual(out[0].tolist(), [0,1,0,0,1,0])
        self.assertEqual(out[2].sum(), 1)
        self.assertEqual(out[3].sum(), 0)
        self.assertEqual(s.smooth(1, 5, .2), .2)
        self.assertIsNone(s.peers([])[s.P0[-1]])

    def test_no_future_inputs(self):
        bars = [[10,10,10,10,1,1000] for _ in range(240)]
        index = [100]*48
        x = s.tail(bars, index, 100)
        bars[229:] = [[1,2,3,4,10000,999999]]*11
        index[45:] = [1,2,3]
        self.assertEqual(s.tail(bars,index,100), x)
        self.assertAlmostEqual(x['尾盘量占比'], 15/229)
        points = [{'time':str(i+1434),'price':10,'cum_vol':214+i,'avg':10} for i in range(16)]
        live = shadow.live_tail(dict(points=points, stale=False, estimated=False))
        for k in s.P1:
            self.assertAlmostEqual(x[k], live[k])
        z = np.ones(260,dtype=np.int64)*100
        def history():
            series = s.events(z,z,np.zeros(260,bool))
            return s.historical({'a':('b',series)},{'b':series, '全市场':series},'a',252)
        before = history()
        z[252:] = 10
        self.assertEqual(before, history())
        training = fixture()
        state = m.train(training,'G2')
        test = copy.deepcopy(training[:1])
        test[0]['x'].update(x)
        p = m.predict(state,test)
        test[0]['y'] = {'大幅低开':1,'次开分':300}
        test[0]['id']['回测买入'] = 1
        np.testing.assert_array_equal(m.predict(state,test), p)

    def test_purge(self):
        row = fixture()[0]
        row['id'].update(信号日='2026-09-30',下一交易日='2026-10-08')
        self.assertEqual(m.split([row], '2026-10-08'), ([], []))
        self.assertEqual(m.split([row], '2026-11-02')[0], [row])

    def test_fit(self):
        rows = fixture()
        for name in m.FEATURES:
            state = m.train(rows,name)
            p = m.predict(json.loads(json.dumps(state)),rows)
            self.assertTrue((p[:,1] <= p[:,0]).all())
            np.testing.assert_allclose(p.mean(0), [2/3,1/3], atol=1e-8)
        self.assertIsNone(ev.auc(np.zeros(3),np.ones(3)))
        self.assertEqual(ev.auc(np.array([0,1]),np.ones(2)), .5)
        self.assertEqual(ev.bootstrap([0,0,4],np.zeros(3),5), [0,0])

    def test_forward(self):
        with tempfile.TemporaryDirectory() as tmp:
            folder = Path(tmp)
            once = folder/'day.json'
            shadow.once(once, {'a':1})
            with self.assertRaises(FileExistsError):
                shadow.once(once, {'a':2})
            self.assertEqual(shadow.read(once), {'a':1})
            with self.assertRaises(ValueError):
                shadow.record_time(datetime(2026,12,24,15))
            state = m.train(fixture(), 'G2')
            state.update(mode='observe-only',params={},thresholds=[[.2,.1],[.6,.4]])
            dbpath = folder/'test.sqlite'
            days = [f'2025-{i:03}' for i in range(252)]
            db = sqlite3.connect(dbpath)
            db.executescript('''CREATE TABLE trading_days(trade_date);
                CREATE TABLE securities(code,board);
                CREATE TABLE bars(code,trade_date,o,c,volume_raw,ex_json);
                CREATE TABLE code_changes(old_code,new_code);
                INSERT INTO securities VALUES('sz300001','创业板');''')
            db.executemany('INSERT INTO trading_days VALUES(?)',[(d,) for d in days])
            db.executemany('INSERT INTO bars VALUES(?,?,100,100,1,NULL)',[('sz300001',d) for d in days])
            db.commit()
            db.close()
            pick = dict(code='sz300001',name='test',score=75,quote='144950',stale=False,
                        estimated=False, points=[dict(time=str(i+1434),price=10,cum_vol=i+200,avg=10)
                                                 for i in range(16)])
            batch = dict(pool=[pick],date='2026-12-10',next='2026-12-11',past=days,
                         id='a',key='b',params={},provider='tencent',stamp='test',quotes=[])
            result = shadow.observe(batch,state,folder,dbpath)
            self.assertTrue(result['rows'][0]['pDeep'] <= result['rows'][0]['pDown'])
            outcome = dict(id='a', outcome=[dict(code=pick['code'],close=100,open=99,prices=[])])
            self.assertEqual(shadow.settle(result,outcome)['labels'][0]['deep'],1)
            batch['pool'].append(pick)
            with self.assertRaises(ValueError):
                shadow.observe(batch,state,folder,dbpath)

    def test_partial_revisions(self):
        with tempfile.TemporaryDirectory() as tmp:
            folder = Path(tmp)
            record = dict(id='r',rows=[dict(code='a'),dict(code='b')])
            evidence = dict(id='r',outcome=[dict(code='a',prices=[],open=99,close=100),
                                            dict(code='b',prices=['缺次开'])])
            for _ in range(2):
                result = shadow.update_labels(folder,record,evidence)
                self.assertEqual(result['labels'][0]['deep'],1)
                self.assertNotIn('deep',result['labels'][1])
            evidence['outcome'][1].update(open=100,close=100,prices=[])
            shadow.update_labels(folder,record,evidence)
            self.assertEqual(len(list(folder.glob('*.json'))),2)
            self.assertNotIn('deep',shadow.read(folder/'000001.json')['labels'][1])

    def test_readonly_archive(self):
        with tempfile.TemporaryDirectory() as tmp:
            script = """
            import {batch,config,day,next,close,morning,mockReader} from '../../../test/v22-fixtures.mjs'
            import {capture} from '../../../lib/archive.js'
            import {collectStudy} from '../../../lib/study-collect.js'
            const dir=process.argv[1]
            config.params.board="all"
            capture(dir,batch(),config,true,{studyOnly:true})
            for(const [d,t] of [[day,close],[next,morning]])
              await collectStudy(dir,config,{from:day,to:day},t,mockReader(d))
            """
            subprocess.run(['node','--input-type=module','-e',script,tmp],check=True,cwd=MOD)
            def read(action):
                return shadow.archive(tmp,'2026-12-10','tencent',action)
            batch = read('record')
            self.assertEqual(len(batch['pool']),11)
            self.assertFalse(batch['pool'][0]['stale'])
            self.assertEqual(len(batch['past']),252)
            evidence = read('settle')
            self.assertEqual(evidence['id'],batch['id'])
            self.assertEqual(len(evidence['outcome']),11)
            self.assertEqual(evidence['outcome'][0]['open'],1990)

    @unittest.skipUnless(s.DAILY.exists() and (s.SOURCE/'replay.json').exists(), '需要 16:28 快照')
    def test_frozen_dataset(self):
        rows, days, meta = s.collect()
        self.assertEqual(len(days),119)
        self.assertEqual(sum(r['y']['新版有效'] for r in rows),436)
        self.assertEqual(next(r['下一交易日'] for r in days if r['信号日']=='2026-09-30'),'2026-10-08')
        self.assertEqual(sum(r['状态']=='信号缺失' for r in days),1)
        results, states = m.rolling(rows, meta['calendar'])
        self.assertTrue(all(st['lastOpen']<st['first'] for st in states.values()))
        report, _ = ev.evaluate(results, meta['calendar'])
        self.assertEqual(ev.select(report),'G2')
        self.assertEqual(len(results),152*4)
        for row in report:
            if row['期间']=='全期' and row['范围']=='全部候选' and row['目标']=='大幅低开' and row['模型']=='G2':
                self.assertEqual(row['可验证'],149)
                self.assertAlmostEqual(row['Brier'],.22944725588)


if __name__ == '__main__':
    unittest.main()
