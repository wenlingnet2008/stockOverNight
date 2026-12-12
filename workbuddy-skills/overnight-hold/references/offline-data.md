# 离线行情格式

输入可以是带交易日的对象：

```json
{
  "tradeDate": "2026-12-10",
  "candidates": [],
  "indexData": {}
}
```

也可输入候选数组，但必须通过 `--trade-date` 给定真实行情日期。命令日期与输入日期矛盾时报错。样例 `templates/offline-example.json` 是虚构历史数据，仅用于验证环境和学习输入格式；运行时会明确标注离线来源。

```bash
node "$SKILL_DIR/scripts/overnight.mjs" screen --input "$SKILL_DIR/templates/offline-example.json" --no-persist --workspace "$WORKSPACE"
```

## 候选字段

| 字段 | 单位及说明 |
|---|---|
| `code / full_code / name / price` | 六位字符串/带市场前缀/名称/价格元 |
| `pct / vol_ratio / turnover` | 涨幅百分数/量比倍数/换手率百分数 |
| `float_mv` | **元**；100亿元是10000000000，参数阈值才用亿元 |
| `amplitude / buy_ratio` | 振幅百分数/外盘除以内盘 |
| `prev_close / open / high / low` | 元 |
| `volume / amount_wan / amount` | 手/万元/元 |
| `quote_time` | 原始行情时间YYYYMMDDHHMMSS |
| `limit_up` | 涨停价，价格数值；不是布尔 |
| `kline` | 日K数组：`date,open,close,high,low,volume`；date为YYYY-MM-DD，volume为手 |
| `minutes` | `{date:"YYYYMMDD",points:[{time:"HHMM",price,cum_vol,avg}]}` |
| `isST / suspended / limitUp` | 风险或不可交易布尔标记 |

别名包括 `pctChange / volumeRatio / turnoverRate / floatMv` 及项目支持的中文字段。运行 `strategy --section fields` 查看全部别名。

`indexData` 按 `sh000001 / sz399001 / sz399006` 为键，元素含name、prev_close、minutes。个股与指数分时应属于同一真实交易日。缺日K、分时或指数会产生未评估步骤；required开启时不得据此通过。缺硬筛字段会直接拒绝。

## 计划单独输入

`plan --input` 接受picks数组，元素至少含code、name、price，可选score。它仅做费用和手数计算，不代表这些股票已通过八步筛选，也不保存为推荐批次。历史计划显式给 `--trade-date`。
