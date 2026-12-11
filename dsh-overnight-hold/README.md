# dsh-overnight-hold

DeepSeek Harness 隔夜持股插件，v0.2.2。按用户提供的 `strategy.py` / `market.py` 实现尾盘八步法：**腾讯行情 → 快照初筛 → 日K与分时深度校验 → 100分排名 → 整手建仓 → 成交复盘**。Node 原生实现，无需 Python、requests 或行情 API Key。

## 安装与更新

在 Harness **Plugins → Add plugin** 中选择本目录的绝对路径。安装器将包链接到当前 profile 的 `node_modules`，包内 `cordis.patch.yml` 按包名插入 `overnight-hold` 行。它不改变 loader 的解析目录；未安装时直接用 `--patch` 加载源码，需要在覆盖层中写 `index.js` 的绝对路径。

已链接安装的插件修改源码后，在 Plugins 面板重启该插件或重启 Harness，让宿主和客户端都加载新代码。资金与策略参数通过 **侧边栏 → 隔夜持股** 或 **Plugins → 隔夜持股 → Configure** 修改，保存由 ui-settings 的 `configForms` 写入当前 profile 的行配置，带 revision 校验。不要改包内安装 patch 来覆盖用户参数。

```sh
npm run check
npm test
```

测试使用 Harness 运行时替身，无需 `npm install`；生产依赖由 Harness 提供。

## 策略工作台

界面采用浅色/深色主题自适应的策略工作台：上方是资金与持股概览，左侧依次编辑尾盘筛选、深度校验、资金仓位与交易纪律，右侧展示次日退出时间线与100分评分构成。涨幅、换手、市值与振幅以区间成对编辑，第⑤–⑧步用开关切换「仅参与评分 / 必须满足」。费用默认折叠，底部保存栏持续可见，并显示待保存项数和保存反馈。窄窗口自动改为纵向布局。

v0.2.2 修正了 Volatile 配置解包：按宿主共享 Symbol 协议识别引用，不依赖不存在的 `watch()`；否则有效资金会被误读为 NaN 并触发“capital 必须是正数”。

Host 配置字段标记为 `.volatile()`，才能被当前 Harness 的 settings 服务投影到 `configForms`。资金、仓位、params、plan、fees 均支持热编辑；工具每次调用都解包最新值，保存后无需重挂工具。状态目录与提示排序保持普通配置。首次加载这次代码变更仍需重启插件。

`preview/index.html` 是同份组件生成的本地交互预览，使用默认参数和模拟保存，不连接或修改真实profile。

## 默认策略参数

以下字段保存在插件配置的 `params` 下，采用用户给定默认值：

| 字段 | 默认值 | 含义 |
|---|---:|---|
| `board` | `cyb` | `cyb` 创业板、`main` 沪深主板、`all` 两者 |
| `pct_min` / `pct_max` | 2.5 / 6.0 | 涨幅区间（%） |
| `vr_min` | 1.5 | 量比下限 |
| `turnover_min` / `turnover_max` | 3.0 / 10.0 | 换手区间（%） |
| `mv_min` / `mv_max` | 50 / 200 | 流通市值区间（亿元） |
| `amp_min` / `amp_max` | 3 / 9 | 振幅区间（%） |
| `buy_ratio_min` | 1.1 | 外盘 / 内盘下限 |
| `exclude_st` | true | 排除 ST 与名称含“退”的股票 |
| `s5_required` / `s6_required` / `s7_required` / `s8_required` | false | 第5–8步默认只打分；打开后必须通过，缺数据也排除 |
| `s7_ratio` | 80 | 强于大盘 / 站上均价线时间占比阈值（%） |
| `top_n` | 10 | 候选榜数量，1–80 |

`params.top_n` 是候选榜数量；顶层 `topN` 是实际持股数量，默认 **3**。资金默认 **100000 元**、单票上限 **35%**、现金缓冲 **20%**。默认尾盘 `14:30–14:55` 买入、次日 `09:30–10:00` 卖出，`10:00` 强平；止盈 +3%、止损 -2%。仓位计算预算含买入费用。

v0.1 的 `filters` 与 `weights` 已由 `params` 和固定八步评分替代，旧字段不再参与计算。原有资金、仓位、交易纪律与费用配置保留；首次更新请在面板核对新策略参数。

## 八步与评分

| 项目 | 校验与得分 |
|---|---|
| ① 涨幅 | 先满足配置区间；3%–5% 得5分，其他通过者2分 |
| ② 量比 | ≥配置下限；1.5–2.5 得10分，>2.5–3 得5分，其余0分 |
| ③ 换手 | 满足配置区间；5%–8% 得10分，>8%–10% 得6分，其余0分 |
| ④ 流通市值 | 满足配置区间，仅过滤不计分 |
| ⑤ 持续放量 | 5日均量>10日均量且今日量>前5日均量：15分；仅一项8分。盘中按已交易分钟折算全天量，扣除午休 |
| ⑥ 均线多头 | MA5>MA10>MA20 加10分，现价≥MA5 加3分，MA20上行加2分。通过要求多头且站上MA5 |
| ⑦ 分时强势 | 强于对应指数时间占比达标加8分、站上分时均价线占比达标加7分；各项≥60%但未达阈值给4/3分 |
| ⑧ 尾盘新高 | 14:30后高点≥此前高点且最新价站稳均价线15分；仅新高8分，距离前高1%以内5分 |
| 外内比 | ≥1.5 加10分，≥1.2 加5分 |
| 现价≥今开 | 加5分 |

总分100。按总分、通过步骤数量、量比降序，同分用证券代码保持稳定。初筛过多时只取快照分最高的80只深度校验，结果中明确提示。分数用于排序，不是上涨概率。

与 Python 参考的明确差异：硬筛字段缺失时不填0；required 对未评估数据也拒绝；缺指数时第⑦步只保留均价线部分得分且通过状态为未评估；排除超出普通涨跌幅限制的新股/异常数据；分时日期不一致不参与当日校验。

## 对话工具

| 工具 | 用法 |
|---|---|
| `overnight_strategy` | 查看参数、固定评分、板块与流水线；`section` 支持 all/params/plan/fees/fields |
| `overnight_fetch` | `action` 为 snapshot（默认）、kline、minutes、indexes；快照支持 `board` 与可选 `codes`，日K/分时需要 `code` |
| `overnight_screen` | **不传 candidates 自动扫描配置板块并取日K/分时**；也可传带数据的 candidates 做离线筛选。`topN` 只覆盖本次候选榜数量 |
| `overnight_plan` | 读取指定交易日快照（默认今天），按顶层 topN 建仓。历史复盘显式给 tradeDate；空榜生成空仓计划 |
| `overnight_journal` | action=record/list/stats：追加真实成交、回看、FIFO配对净收益统计 |

日常调用：

```text
overnight_strategy {}
overnight_screen {}               # 自动扫描，建议14:30后
# 核对行情时间、完整性、拒绝原因、每步评分与缺口
overnight_plan { tradeDate: "YYYY-MM-DD" }
# 真实成交后才记账
overnight_journal { action: "record", entries: [...] }
overnight_journal { action: "stats" }
```

`overnight_fetch` 只返回行情；`overnight_screen` 默认保存原始全板快照与筛选结果。`persist:false` 不写文件。所有状态相对**调用会话工作目录**，默认 `.overnight-hold/quotes/`、`screens/`、`plans/` 与 `journal.jsonl`；浏览器面板只操作配置。

## 行情数据与离线契约

腾讯快照使用 GBK 解码，单批150代码、5并发；失败重试2次。日K为前复权，默认80根；分时获取当日数据，大盘对应创业板指 / 上证指数 / 深证成指。成功批次保留，全部失败明确报错；部分失败附批次统计与警告。缺少累计额时按分钟成交量加权估算均价，并在结果标注。

离线 `candidates` 接受 `market.py` 字段，也兼容原工具常用别名：

| 字段 | 单位 / 说明 |
|---|---|
| code / full_code / name / price | `300750` / `sz300750`；价格元 |
| pct / vol_ratio / turnover | 百分数 / 倍 / 百分数；兼容 pctChange / volumeRatio / turnoverRate |
| float_mv | **元**，如100亿传 `10000000000`；配置 mv_min/mv_max 才按亿元 |
| amplitude / buy_ratio | 振幅百分数 / 外盘÷内盘 |
| prev_close / open / high / low | 元，可由高低价与昨收计算振幅 |
| volume / amount_wan / amount | 手 / 万元 / 元 |
| quote_time / limit_up | `YYYYMMDDHHMMSS` / 涨停价（不是布尔） |
| kline | `[{date,open,close,high,low,volume}]`，前复权，量为手 |
| minutes | `{date:"YYYYMMDD",points:[{time:"HHMM",price,cum_vol,avg}]}` |

`indexData` 按 `sh000001` / `sz399001` / `sz399006` 索引，元素含 `name`、`prev_close`、`minutes`。缺日K/分时会返回未评估步骤；不开 required 时仍可按已得分排名。

## 边界与验证

休市时接口通常返回最后交易日行情；自动模式使用实际行情日期并提示，不冒充今天信号。建仓默认拒绝使用其他日期的旧快照。策略工具没有自动交易、交易日历、回测或自适应参数。

测试覆盖13组由原Python代码生成的评分基准、参数边界、未知数据、GBK解码、单位转换、重试和部分失败、配置保存revision、自动取数与离线筛选、整手预算及部分成交佣金分摊。费用是估算值，日志使用真实成交价格与股数。

主要代码：`lib/strategy.js` 八步纯函数；`lib/market.js` 腾讯接口；`lib/engine.js` 仓位费用；`index.js` 五工具路由；`client.js` 参数界面。
