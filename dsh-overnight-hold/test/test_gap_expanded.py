"""Main-database provenance, chronology, and reload checks for the expanded models."""
import csv
import gzip
import json
from pathlib import Path
import sqlite3
import sys
import unittest
from contextlib import closing

import numpy as np

MOD = Path(__file__).resolve().parents[1]/'scripts/research/gap-risk'
sys.path.insert(0, str(MOD))
import expand_samples as s
import expand_train as train
import models
import shadow

OUT = s.ROOT/'outputs/gap-risk/klineapi-v2'


class ExpandedTest(unittest.TestCase):
    def test_interval_end(self):
        bars = [[10,10,10,10,5,5000]]*240
        x = s.minute_features(bars)
        bars[229:] = [[4,4,4,4,90,36000]]*11
        self.assertEqual(s.minute_features(bars), x)
        self.assertAlmostEqual(x['尾盘量占比'],15/229)
        self.assertEqual(x['均价乖离'],0)
        day = dict(o=1000,h=1000,l=400,c=400,v=2135,a=1541000)
        next_day = dict(o=396,v=10,ex={})
        self.assertEqual(s.quality(bars,day,next_day,397),'次开冲突')
        self.assertEqual(s.quality(bars,day,next_day,396),'')
        self.assertEqual(s.quality(bars,day,dict(next_day,ex={'dividend':True}),396),'次日公司行为')

    def test_forbid_mixed(self):
        item = {'id': {'原V2':0,'来源':'其他','次开分钟核对':1}, 'y':{}}
        with self.assertRaisesRegex(ValueError,'KLineAPI'):
            train.validate([item],{},[])
        state = dict(version=models.VERSION,mode='observe-only',lastOpen='2026-12-23',
                     minuteProvider='klineapi')
        with self.assertRaisesRegex(ValueError,'行情源'):
            shadow.observe(dict(date='2026-12-24',past=[],provider='tencent'),state,None,None)

    def test_optimizer(self):
        rng = np.random.default_rng(11)
        x = np.column_stack([np.ones(200),rng.normal(size=(200,7))])
        y = rng.integers(3,size=200)
        np.testing.assert_allclose(train.optimize(x,y,[0]+[10]*7), models.fit(x,y,3),atol=1e-8)

    @unittest.skipUnless((OUT/'验证对照.csv').exists(),'需先执行扩样训练')
    def test_forward_replay(self):
        raw = train.load_samples(OUT)
        ref,meta = s.reference()
        train.validate(raw,ref,meta['calendar'])
        monthly = json.loads((OUT/'每月模型.json').read_text())
        for item in s.read_csv(OUT/'逐股滚动预测.csv'):
            first = item['冻结日']
            model = monthly[first[:7]][item['模型']]
            self.assertLess(model['lastOpen'],first)
            self.assertGreaterEqual(item['信号日'],first)
            p,q = models.predict(model,[ref[s.key(item)]])[0]
            self.assertAlmostEqual(q,float(item['大幅低开概率']))
            self.assertAlmostEqual(p,float(item['低开概率']))
            self.assertTrue(0 <= q <= p <= 1)
        for path in (OUT/'models').glob('*.json'):
            state = json.loads(path.read_text())
            self.assertEqual(state['minuteProvider'],'klineapi')
            self.assertEqual(state['targetCount'],436)
            self.assertEqual(state['lastOpen'],'2026-12-23')
            prediction = models.predict(state,list(ref.values()))
            self.assertTrue(np.isfinite(prediction).all())

    @unittest.skipUnless((OUT/'训练样本.csv').exists() and (s.MINUTE/'minute.sqlite').exists(),'需要本地分钟数据库')
    def test_all_prices_from_main(self):
        # Independent extraction from compressed storage, no daily or secondary feed.
        with closing(sqlite3.connect((s.MINUTE/'minute.sqlite').as_uri()+'?mode=ro',uri=True)) as db:
            marks = {}
            for code,d,n,blob in db.execute('SELECT code,d,n,content FROM minutes WHERE n=240'):
                bars = json.loads(gzip.decompress(blob))
                self.assertEqual(n,len(bars))
                marks[(code,d)] = (round(bars[0][0]*100),round(bars[-1][3]*100))
        days = sorted({d for _,d in marks})
        following = dict(zip(days,days[1:]))
        seen = set()
        with (OUT/'训练样本.csv').open(encoding='utf-8-sig') as f:
            for r in csv.DictReader(f):
                c,d = s.key(r)
                self.assertNotIn((c,d),seen)
                seen.add((c,d))
                self.assertEqual(r['来源'],'KLineAPI')
                self.assertEqual(r['下一交易日'],following[d])
                self.assertEqual(int(r['收盘分']),marks[(c,d)][1])
                self.assertEqual(int(r['次开分']),marks[(c,following[d])][0])
        excluded = {s.key(r) for r in s.read_csv(OUT/'排除记录.csv')}
        self.assertFalse(seen & excluded)
        self.assertEqual(seen | excluded, set(marks))


if __name__ == '__main__':
    unittest.main()
