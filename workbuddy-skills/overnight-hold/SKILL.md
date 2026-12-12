---
name: overnight-hold
display_name: 隔夜持股尾盘八步法
display_name_en: Overnight Hold Eight-Step Strategy
description: 用于 A 股尾盘选股、隔夜持股、八步评分、仓位计划、推荐历史、用户确认模拟交易和成交盈亏复盘，支持 KLineAPI、腾讯财经及离线行情输入。
description_zh: 按尾盘八步法筛选 A 股并进行百分制排名，生成含费用的整手仓位计划，保存推荐历史、模拟账户和成交复盘记录。
description_en: Screen A-share stocks with an eight-step late-session strategy, rank candidates, build fee-aware position plans, and track user-confirmed paper trades and trade journals.
examples_zh:
  - 按创业板尾盘八步法筛选今天的候选股，展示逐步评分和数据缺口，并生成10万元仓位计划。
  - 使用腾讯财经查看300750的日K和分时，再按当前策略分析；只分析这只股票。
  - 根据最新推荐准备100股模拟买单，给我打开用户确认页，确认后查询模拟账户。
examples_en:
  - Screen ChiNext candidates with the eight-step strategy and build a CNY 100000 position plan.
  - Fetch daily bars and intraday data for 300750 using Tencent Finance.
  - Prepare a 100-share paper buy from the latest recommendation and show the user confirmation page.
version: 1.0.2
author: stockOverNight
---

# 隔夜持股尾盘八步法

以 T 日尾盘选股和 T+1 退出计划为核心，使用随包脚本完成行情获取、策略计算、推荐归档、模拟账户和成交复盘。脚本直接复用 stockOverNight 项目 v0.4.1 的算法与 SQLite 账本，无需安装 DeepSeek Harness 或 npm 依赖。

## 执行环境与入口

需要 Bash、Node.js 22.19+（22 系列）或 24+，以及 `node:sqlite`。定位已安装技能中的 `scripts/overnight.mjs`，并确定用户本次的工作目录。所有命令都显式传 `--workspace`，将状态保存在该工作目录的 `.overnight-hold/`，不要切换到技能目录后把它当成用户工作区。

以下示例的 `SKILL_DIR`、`WORKSPACE` 是需要替换的目录变量，不是 WorkBuddy 内置变量：

```bash
node "$SKILL_DIR/scripts/overnight.mjs" doctor --workspace "$WORKSPACE"
node "$SKILL_DIR/scripts/overnight.mjs" strategy --workspace "$WORKSPACE"
```

命令输出 JSON，失败退出码为 1。读取失败原因后解决相应问题；不能把失败、部分扫描或空榜改写成成功推荐。`doctor` 仅检测环境，不联网扫描。首次使用或用户调整参数时先检查环境并读取当前策略。

默认使用腾讯财经行情，无需 API 密钥，普通调用不必传 `--provider`。用户明确选择 KLineAPI 时，传 `--provider klineapi` 或设置配置文件，并通过运行环境里的 `KLINEAPI_KEY`、`KLINEAPI_KEY_FILE` 提供密钥；也兼容 `~/.config/klineapi/.env` 等项目已有路径。不要读取、展示、复制密钥到对话、参数 JSON 或分发包。

配置默认读取工作目录 `.overnight-hold/config.json`；没有文件则用技能默认值（腾讯财经及项目默认策略参数）。修改参数时按用户要求编辑该文件，可参考 `templates/config.json`，脚本自动校验。`--config` 指定其他文件，`--provider`、`--board` 仅覆盖本次操作。查看默认参数和评分规则时读取 @references/strategy.md；查命令时读取 @references/commands.md。

## 按用户任务选择操作

### 行情与选股

只查价格、日K、分时或指数时用 `fetch`，不自动执行全板筛选。用户指定股票或股票池时传 `--codes`，并明确结果仅覆盖该范围。未限定股票池的选股请求按当前板块扫描。板块支持 `cyb` 创业板、`main` 沪深主板、`scb` 科创板、`all` 创业板加沪深主板。

```bash
node "$SKILL_DIR/scripts/overnight.mjs" screen --workspace "$WORKSPACE"
node "$SKILL_DIR/scripts/overnight.mjs" fetch --action kline --code 300750 --provider tencent --workspace "$WORKSPACE"
```

筛选按快照硬过滤 → 日K及分时深度校验 → 固定 100 分排名执行。14:30 后第⑧步才适合尾盘判断。前四步通过不代表满分；第⑤–⑧步默认只评分，设置对应 `required` 后未通过或缺数据都会排除。无股票通过时保留空榜并说明空仓，不自行放宽阈值。

单次操作固定同一行情源。KLineAPI 全板扫描每批最多 50 个代码，会消耗套餐额度；不使用涨幅榜代替全板扫描。缺密钥或权限时说明原因并按用户选择切换，不能静默混用两家数据。KLineAPI 日K复权口径由接口决定，未声明前复权时明确说明。更多数据约束见 @references/strategy.md。

离线复盘或用户提供行情文件时读取 @references/offline-data.md，使用 `screen --input`。必须提供真实交易日，不把样例或历史数据标为今天实时行情。可以加 `--no-persist` 只计算不归档；示例文件 `templates/offline-example.json` 为虚构历史数据。

### 建仓计划与推荐历史

`screen` 默认保存每次推荐及同日最新快照，包含空榜。用 `history` 列出推荐批次或查看指定 ID。

```bash
node "$SKILL_DIR/scripts/overnight.mjs" plan --workspace "$WORKSPACE"
node "$SKILL_DIR/scripts/overnight.mjs" history --limit 20 --workspace "$WORKSPACE"
```

`plan` 默认只使用今天的快照；休市日或历史复盘须显式传筛选结果的 `--trade-date YYYY-MM-DD`。候选榜 `params.top_n` / `screen --top` 和实际持股数 `topN` / `plan --holdings` 是两个不同参数。仓位按 100 股整手、单票上限、现金缓冲及买入费用计算。计划只给出退出纪律，不创建交易订单，不定时卖出。

### 用户确认的模拟交易

先用 `simulation --action account` 查询当前模拟账户。准备订单须按用户给定的股票、方向及整手股数；买入还须传对应当日推荐 ID。`prepare`、`review` 只记录或复核待确认订单，尚未扣款或增加持仓。

```bash
node "$SKILL_DIR/scripts/overnight.mjs" simulation --action prepare --code 300750 --side buy --shares 100 --recommendation-id "$RECOMMENDATION_ID" --workspace "$WORKSPACE"
node "$SKILL_DIR/scripts/overnight.mjs" simulation --action confirm --order-id "$ORDER_ID" --workspace "$WORKSPACE"
```

`confirm` 重新取价，返回短时有效的 `confirmationUrl` 和待确认订单 JSON。向用户展示股票、方向、股数、参考价、金额、费用、现金变动、行情时间和截止时间，并提供该链接，由用户在脚本所在电脑的浏览器打开、核对和亲自点击“确认模拟下单”。这是本地确认页，不是 WorkBuddy 原生聊天卡片。模型不得点击确认按钮、提交确认表单、请求其 POST 端点，或代用户制造确认凭证。

报价凭证仅留在确认进程内，2 分钟后失效。用户拒绝、报价过期、页面无法访问或环境没有本机浏览器时，说明尚未成交；可按用户要求 `review` 或 `cancel`，不自动换价成交。用户返回后用 `account` 查询数据库实际状态，再报告成交；仅创建确认页不能声称已成交。

模拟交易遵循 T+1 可卖股数、不补仓、持股数和仓位限制。`refresh` 更新持仓估值及权益历史，失败保留上次估值并提示。它按当日参考报价即时模拟，不验证盘中报价年龄、不限制交易时段，也不模拟滑点或撮合队列。不会连接券商或发送真实订单；止盈、止损、10:00 退出和最长持有期均是计划提示。

### 真实成交日志与复盘

用户提供真实成交回报后，用 `journal --action record --input` 追加日志；照录交易日、代码、方向、价格、股数，不把推荐、计划或模拟成交录为真实成交。`journal --action stats` 按 FIFO 配对买卖并估算费用，报告已平仓净收益、胜率、平均收益和盈亏比；缺对应买入的卖出记录要说明。模拟 SQLite 账本和真实 `journal.jsonl` 保持独立。

## 返回结果

选股结果说明交易日、报价时间、来源、扫描范围、完整性、候选代码和名称、现价、总分、逐步得分、拒绝原因及数据缺口。分数只用于排序，不是上涨概率。缺指数不能声称强于大盘，缺行情字段不能填 0，当日分时日期不符不能参与当日判断。

计划给出资金、整手股数、预计费用、剩余现金和退出条件；空榜如实报告。账户结果区分待确认订单、已成交持仓、浮动盈亏与已实现盈亏。数据保存在所选工作目录；需要备份时待确认进程结束后复制整个 `.overnight-hold/`，包含 SQLite 可能存在的 WAL 文件。
