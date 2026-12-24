"""Build the M1-M3 research artifacts, never reading or writing account data."""
import argparse
import csv
import json
from datetime import datetime
from zoneinfo import ZoneInfo

import numpy as np
from samples import HERE, ROOT, K, collect, digest
from models import L2, VERSION, train, predict, rolling
from evaluate import evaluate, diagnose, select, SEED, BLOCK, DRAWS


def save(path, data):
    path.write_text(json.dumps(data, ensure_ascii=False, indent=2, allow_nan=False)+'\n', encoding='utf8')


def table(path, rows):
    with path.open('w', encoding='utf-8-sig', newline='') as f:
        writer = csv.DictWriter(f, fieldnames=dict.fromkeys(k for r in rows for k in r))
        writer.writeheader()
        writer.writerows(rows)


def identity(row):
    return {k: row['id'][k] for k in ('信号日', '代码', '名称', '下一交易日')}


def build(out, rows, coverage, meta):
    from report import render
    results, models = rolling(rows, meta['calendar'])
    metrics, calibration = evaluate(results, meta['calendar'])
    winner = select(metrics)
    meta.update(version=VERSION, seed=SEED, block=BLOCK, draws=DRAWS, L2=L2, smoothing=K,
                selected=winner, sourceId=digest({p.name: p.read_text() for p in HERE.iterdir() if p.suffix in ('.py', '.mjs')}))
    out.mkdir(parents=True, exist_ok=False)
    save(out/'运行配置.json', meta)
    save(out/'滚动模型.json', models)
    table(out/'逐日覆盖.csv', coverage)
    table(out/'盘中特征.csv', [{**identity(r), **r['x']} for r in rows])
    table(out/'事后标签.csv', [{**r['id'], **r['y']} for r in rows])
    table(out/'新旧差异与缺口.csv', [{**identity(r), **r['y']} for r in rows
                              if not r['y']['旧版有效'] or not r['y']['新版有效']])
    table(out/'逐股预测.csv', [{**identity(r['row']), **{k: r['row']['id'][k] for k in
        ['配置指纹','来源','快照时间','特征截止','决策时间']}, **r['pred']} for r in results])
    table(out/'因子检验.csv', diagnose(rows))
    table(out/'滚动验证.csv', metrics)
    table(out/'概率校准.csv', calibration)
    if winner:
        eligible = [r for r in rows if r['y']['新版有效']]
        frozen = train(eligible, winner)
        frozen.update(thresholds=np.quantile(predict(frozen, eligible), [.2, .8], axis=0).tolist(),
                      params=meta['setup']['params'], inputsId=meta['inputsId'], mode='observe-only')
        save(out/'前瞻模型.json', frozen)
    (out/'低开预测报告.html').write_text(render(rows, metrics, calibration, winner), encoding='utf8')
    print(out, '观察模型', winner or '无')


if __name__ == '__main__':
    args = argparse.ArgumentParser(description=__doc__)
    args.add_argument('--id', default=datetime.now(ZoneInfo('Asia/Shanghai')).strftime('%Y%m%d-%H%M%S'))
    run_id = args.parse_args().id
    if not run_id or not run_id.replace('-', '').replace('_', '').isalnum():
        args.error('运行编号仅支持字母、数字、-、_')
    build(ROOT/'outputs/gap-risk'/run_id, *collect())
