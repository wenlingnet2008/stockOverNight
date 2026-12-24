"""Independent checks for the frozen M1 and the pre-July daily-only model."""
from contextlib import closing, redirect_stdout
from io import StringIO
import os
from pathlib import Path
import sqlite3
import sys
import unittest

import numpy as np

MOD = Path(__file__).resolve().parents[1]/'scripts/research/gap-risk'
sys.path.insert(0,str(MOD))
import daily_v3 as d
import study_v3 as study
from score_daily_v3 import score
from models import predict, fit, band
from evaluate import auc

OUT = Path(os.environ.get('GAP_V3_OUTPUT',d.ROOT/'outputs/gap-risk/v3-m1-m2'))


def bars():
    values = np.tile([1000.,1020,980,1000,100,2,0],(90,1))
    values[:,3] += np.arange(90)%13
    values[:,0] -= np.arange(90)%7
    return values


def lagged(b):
    return d.daily_features(b,'创业板',np.zeros(len(b),bool))


class FeaturesTest(unittest.TestCase):
    def test_boundary_halts_ex(self):
        b = bars()
        b[0,3] = b[1,3] = 1000
        b[1,0],b[2,0] = 990,991
        b[5] = np.nan
        b[8,6] = 1
        y,ok = d.target(b)
        self.assertEqual(y[:2].tolist(),[2,1])
        self.assertTrue(ok[:2].all())
        self.assertFalse(ok[[4,5,7,8]].any())
        self.assertEqual(len(y),len(b)-1)

    def test_future_perturbation(self):
        b = bars()
        previous = lagged(b)
        b[70:] = np.nan
        after = lagged(b)
        for a,c in zip(previous,after):
            np.testing.assert_array_equal(a[:71],c[:71])
        self.assertTrue(after[2][70])
        self.assertFalse(after[2][71])
        self.assertFalse(after[2][30])
        self.assertTrue(after[2][31])

    def test_volatility_direct(self):
        b = bars()
        b[60,6] = 1
        b[68] = np.nan
        features,x,ok = lagged(b)
        q = b[49:70].copy()
        q[q[:,6]==1] = np.nan
        ret = q[1:,3]/q[:-1,3]-1
        gap = q[1:,0]/q[:-1,3]-1
        np.testing.assert_allclose(features[70,:2],[np.nanstd(ret),np.nanstd(gap)],atol=1e-12)
        self.assertTrue(np.isnan(features[70,2]))
        self.assertTrue(ok[70])
        self.assertEqual(x[70,2],0)
        self.assertAlmostEqual(features[80,2],b[79,3]/b[74,3]-1)
        b[51:68] = np.nan
        self.assertTrue(np.isnan(lagged(b)[0][70,:2]).all())

    def test_rank_auc_with_ties(self):
        p = np.array([.1,.3,.3,.4,.4,.6])
        y = np.array([0,1,0,0,1,1])
        self.assertEqual(d.rank_auc(y,p),auc(y,p))
        self.assertIsNone(d.rank_auc(np.zeros(len(p)),p))

    def test_training_purge_and_optimizer(self):
        rng = np.random.default_rng(1201)
        a = np.empty(800,d.DT)
        a['t'] = np.arange(800)
        a['x'] = rng.normal(size=a['x'].shape)
        a['y'] = rng.integers(0,3,len(a))
        days = [str(i) for i in range(801)]
        with redirect_stdout(StringIO()):
            model = d.daily_fit(a,days,600,'check')
            a['x'][599:] = 1000
            a['y'][599:] = 2
            repeat = d.daily_fit(a,days,600,'check')
        self.assertEqual(model,repeat)
        self.assertEqual(model['n'],599)
        self.assertEqual(model['lastOpen'],'599')
        x = d.design(a['x'][:599],np.array(model['mean']),np.array(model['scale']))
        np.testing.assert_allclose(model['joint'],fit(x,a['y'][:599],3),atol=1e-7)
        with self.assertRaisesRegex(ValueError,'历史不足'):
            predict(model,[{'x':dict.fromkeys(d.DAILY_NAMES,None)}])


@unittest.skipUnless((OUT/'候选验证.csv').exists(),'需先运行 study_v3.py')
class ReplayTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.daily,cls.rows,cls.ref,cls.meta = study.inputs(OUT)
        cls.models = study.load(OUT/'逐月模型.json')
        cls.results = d.read_csv(OUT/'候选滚动预测.csv')

    def test_all_monthly_predictions_and_bands(self):
        self.assertEqual(len(self.results),152*11)
        for item in self.results:
            row = self.ref[d.key(item)]
            month = item['信号日'][:7]
            state = self.models[month][item['模型']]
            self.assertLess(state['lastOpen'],state['bandDate'])
            self.assertLessEqual(state['bandDate'],item['信号日'])
            if item['模型']==study.LONG:
                self.assertEqual(state['joint'],self.daily['joint'])
                row = row['daily']
            p,q = predict(state,[row])[0]
            self.assertTrue(0<=q<=p<=1)
            self.assertAlmostEqual(q,float(item['大幅低开概率']),places=11)
            self.assertAlmostEqual(p,float(item['低开概率']),places=11)
            self.assertEqual(band(q,*np.array(state['thresholds'])[:,1]),item['大幅低开组'])

    def test_paired_outcomes(self):
        for arm in [*('V2'+v for v in study.ARMS),*('M1'+v for v in study.ARMS),study.LONG]:
            pool = [r for r in self.results if r['模型']==arm and r['新版有效']=='1']
            self.assertEqual(len(pool),149)
            self.assertEqual(len(set(d.key(r) for r in pool)),149)
            self.assertEqual(sum(int(r['大幅低开']) for r in pool),55)
            self.assertEqual(sum(int(r['回测买入']) for r in pool),21)
            for r in pool:
                self.assertEqual(int(r['大幅低开']),self.ref[d.key(r)]['y']['大幅低开'])

    def test_standalone_from_sqlite(self):
        with closing(sqlite3.connect(d.DAILY.as_uri()+'?mode=ro',uri=True)) as db:
            with self.assertRaisesRegex(ValueError,'生效'):
                score(db,self.daily,'sh600259','2026-06-30')
            for r in self.results:
                if r['模型']!=study.LONG:
                    continue
                value = score(db,self.daily,r['代码'],r['信号日'])
                self.assertLess(value['cutoff'],r['信号日'])
                self.assertAlmostEqual(value['pDeep'],float(r['大幅低开概率']),places=9)
                self.assertAlmostEqual(value['pDown'],float(r['低开概率']),places=9)

    def test_frozen_outputs(self):
        audit = study.load(OUT/'数据审计.json')
        self.assertEqual(audit['主库对齐'],41097)
        self.assertEqual(audit['训练池'],self.daily['n'])
        self.assertEqual(sum(self.daily['counts']),self.daily['n'])
        self.assertLess(self.daily['lastOpen'],d.SPLIT)
        years = study.load(OUT/'M2分期模型.json')
        for t in d.read_csv(OUT/'M2年度向前验证.csv'):
            m = years[t['验证始']]
            self.assertEqual(m['lastOpen'],t['训练次开截止'])
            self.assertLess(m['lastOpen'],t['验证始'])
            self.assertLess(t['验证次开截止'],d.SPLIT)
        for arm,n in [('分组',41097),('强势',10996)]:
            frozen = study.load(OUT/'models'/('M1'+arm+'.json'))
            self.assertEqual(frozen['features'],study.NAMES+d.EXTRA)
            self.assertEqual((frozen['n'],frozen['lastOpen']),(n,'2026-12-23'))
            self.assertEqual(frozen['mode'],'observe-only')
            p = predict(frozen,list(self.ref.values()))
            self.assertTrue(np.isfinite(p).all())


if __name__=='__main__':
    unittest.main()
