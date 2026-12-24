# 沪深北 A 股不复权日 K

在项目根目录打开 `.overnight-hold/history/2026-12-23/daily.sqlite`。这是独立的 SQLite 快照，交易账户和实时行情配置未改动。日 K 来自腾讯财经 `newfqkline` 的 `day` 字段，按截至 2026-12-23 每个代码最多 2,000 根下载。上海时间 12 月 24 日盘中行情未入库。

## 先查回测视图

在项目根目录执行以下命令，查询平安银行最近五个有成交的交易日。

```sh
sqlite3 -readonly -header -column .overnight-hold/history/2026-12-23/daily.sqlite \
  "SELECT trade_date,code,name,open,high,low,close,volume_shares,amount,turnover
   FROM backtest_daily WHERE code='sz000001' ORDER BY trade_date DESC LIMIT 5"
```

下面的 SQL 取出某一日全市场有日 K 的股票。若沿用隔夜策略的板块范围，可追加 `AND board IN ('沪市主板','深市主板','创业板')`。

```sql
SELECT code,name,board,open,high,low,close,volume_shares,amount,turnover,ex_json
FROM backtest_daily
WHERE trade_date='2026-12-23'
ORDER BY code;
```

| 查询对象 | 内容 |
|---|---|
| `backtest_daily` | 2018-09-21 至 2026-12-23 共 2,000 个交易日，5,828 个代码、9,458,719 条 A 股记录 |
| `daily_2000` | 相同日期范围的全部原始证券序列，5,835 个代码、9,477,909 条 |
| `daily_kline` | 包含窗口前历史，5,933 个代码、9,881,344 条，其中 3,581 个代码取满 2,000 根 |
| `securities` | 5,954 个查询代码的简称、板块、成交量倍率、起止日、记录数和压缩缓存校验值。用 `WHERE status='empty'` 查 21 个空返回 |
| `trading_days` | 上证指数和深证成指共同验证的交易日期，两者逐日一致 |
| `code_changes` | 三组有重复价格历史的旧代码和新代码 |

价格单位为元。成交额 `amount` 从万元换算为元，保留数据源精度。换手率 `turnover` 单位为百分数，0.79 表示 0.79%。成交量 `volume_raw` 为腾讯原值，`volume_shares` 为换算股数。科创板及旧代码 sz000022、sz000043 按股计，其他按手乘 100。腾讯部分成交量本身有取整。除权事件 `ex_json` 原样保留，空值表示没有收到事件标记，不能证明一定没有公司行为，北交所尤其需要另行复核。底表 `bars` 的价格以分存储，建议使用上方视图。

## 覆盖范围和校验

- 名单来自腾讯行情代码段和巨潮资讯证券表，包含能查到的退市、风险警示及停牌证券。历史简称和 ST 状态没有逐日重建，不能据此证明覆盖每一天的完整历史上市名单。新股、停牌、退市等造成的缺口不填零，不用前收补造 K 线。单只股票有 2,000 根记录与在同一窗口内每天都有记录是两种统计口径。
- `backtest_daily` 在同日重叠时保留新代码，旧代码 sz000022、sz000043、sz300114 分别对应 sz001872、sz001914、sz302132。排除 1,879 条重叠记录、15,817 条北交所开市前记录和 1,494 条科创板存托凭证记录。原始视图仍可查询这些记录。
- 截止日有 5,574 个 A 股代码有日 K。沪深主板及创业板在整个窗口内共 4,844 个代码、8,410,414 条。股票数量按不同代码统计，跨市场转板企业可能使用多个代码。
- 数据库通过 SQLite quick_check、主键唯一性、日期顺序、行数及开高低收范围校验。结果见同目录 `summary.json`。逐代码覆盖见 `coverage.csv`，其中窗口根数对应去重前的 `daily_2000`。腾讯空返回见 `failures.json`。网络或解析错误会另外列明。
- 不复权日 K 在除权日会跳变。滚动指标应处理除权及停牌。尾盘选股时，当日完整日 K 仅可用于排除不可能入选的标的，真实信号仍需当时的分钟行情。

## 复核和断点续传

在仓库根目录用 Node.js 22.19+ 或 24+。本次快照已建好，日常查询不需要再运行这些命令。

```sh
node dsh-overnight-hold/scripts/download-daily.mjs 2026-12-23
node dsh-overnight-hold/scripts/build-daily-db.mjs 2026-12-23
```

第一步联网，沿用本地名单，跳过已有的压缩行情，重试缺项。第二步离线按校验值导入，建立交易日期索引并复核。两个脚本依次运行。换用新的已收盘交易日会另建快照并重新下载，请先检查磁盘空间。只读查询仅需要 SQLite 文件，原始缓存用于复算。
