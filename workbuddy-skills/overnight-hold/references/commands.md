# Bash 命令接口

统一入口：`node "$SKILL_DIR/scripts/overnight.mjs" COMMAND --workspace "$WORKSPACE" [OPTIONS]`。这两个变量由执行者确定。所有命令输出 JSON；失败退出码1。无需 `npm install`。

## 公共参数

| 参数 | 用法 |
|---|---|
| `--workspace DIR` | 用户工作目录；生产调用始终显式提供 |
| `--state-dir DIR` | 状态目录，相对 workspace 或绝对路径，默认 `.overnight-hold` |
| `--config FILE` | 配置文件路径；默认 workspace 下 `.overnight-hold/config.json` |
| `--provider tencent/klineapi` | 默认腾讯财经，无需密钥；本次行情源覆盖，不修改文件 |
| `--board cyb/main/scb/all` | 本次板块覆盖，不修改文件 |

配置或输入相对路径均相对 workspace，`--input -` 从标准输入读取 JSON。未知配置字段、未知或重复参数、错误 JSON、错误日期均报错。敏感密钥仅通过环境或密钥文件提供。

## 命令表

| 命令 | 参数及行为 |
|---|---|
| `help` | 显示可用命令和参数 |
| `doctor` | 检查Node/SQLite/配置/密钥是否可用，不联网，不创建账本 |
| `strategy` | `--section all/params/plan/fees/fields`；默认all，包含资金与评分 |
| `fetch` | `--action snapshot/kline/minutes/indexes`；默认snapshot。snapshot可加`--codes 300750,300059`；kline/minutes必须`--code`；kline可`--count 20至320`，默认80 |
| `screen` | 自动取数；可`--codes`限定范围，`--top 1至80`覆盖候选数。离线用`--input`，日期来自输入tradeDate或`--trade-date`。`--no-persist`关闭归档 |
| `plan` | 默认读取今天最新快照。`--trade-date`用于历史；`--recommendation-id`读指定推荐；或`--input`传picks数组。`--capital`覆盖本次资金，`--holdings 1至10`覆盖实际持股数；`--no-persist`关闭保存 |
| `history` | `--limit 1至1000`默认20；`--recommendation-id ID`返回推荐完整详情及关联计划 |
| `simulation` | `--action account/refresh/prepare/review/confirm/cancel`；默认account，详见下文 |
| `journal` | `--action list/stats/record`默认list；`--limit 1至1000`默认20；record需`--input`成交数组 |

## 模拟交易

```bash
# 查看模拟账户、订单、持仓及盈亏
node "$SKILL_DIR/scripts/overnight.mjs" simulation --action account --workspace "$WORKSPACE"
# 更新持仓估值，不成交
node "$SKILL_DIR/scripts/overnight.mjs" simulation --action refresh --workspace "$WORKSPACE"
# 用户要求准备买单时，使用已保存的当日推荐 ID
node "$SKILL_DIR/scripts/overnight.mjs" simulation --action prepare --recommendation-id "$RECOMMENDATION_ID" --code 300750 --side buy --shares 100 --workspace "$WORKSPACE"
# 卖单不需要推荐 ID；仍须满足 T+1 可卖数量
node "$SKILL_DIR/scripts/overnight.mjs" simulation --action prepare --code 300750 --side sell --shares 100 --workspace "$WORKSPACE"
# 复核仅更新报价，不成交
node "$SKILL_DIR/scripts/overnight.mjs" simulation --action review --order-id "$ORDER_ID" --workspace "$WORKSPACE"
# 创建单笔本机确认页，向用户提供返回的 confirmationUrl
node "$SKILL_DIR/scripts/overnight.mjs" simulation --action confirm --order-id "$ORDER_ID" --workspace "$WORKSPACE"
# 按用户要求取消待确认或已过期订单
node "$SKILL_DIR/scripts/overnight.mjs" simulation --action cancel --order-id "$ORDER_ID" --workspace "$WORKSPACE"
```

`prepare/review/confirm` 输出不包含报价凭证。`confirm` 启动短期独立进程后立即返回，WorkBuddy 不需一直等待 Bash 工具；用户在脚本所在电脑打开网页。模型只生成并展示链接，不能执行网页确认动作。确认后再读 account。

如果在云端、远程容器或无法访问该电脑的环境执行，localhost 链接不能在用户电脑使用；保留待确认订单，说明环境限制并按用户需要取消。没有 WorkBuddy 原生确认接口的依赖，也没有永远授权或自动确认参数。

## 真实成交日志输入

```json
[
  {"tradeDate":"2026-12-10","code":"300750","name":"宁德时代","action":"buy","price":250,"shares":100,"note":"用户提供的真实成交回报"},
  {"tradeDate":"2026-12-11","code":"300750","name":"宁德时代","action":"sell","price":253,"shares":100}
]
```

以上只是格式示例，不能直接作为用户实际成交记账。`tradeDate`、六位字符串`code`、buy/sell、正价格、正整数shares均需真实回报；可选name/score/note。真实日志不强制100股整手，以实际回报为准。

## 状态与迁移

默认 `.overnight-hold/overnight.sqlite` 为推荐和模拟账本主库；`screens/YYYY-MM-DD.json` 为同日最新推荐，`recommendations/` 保留全部推荐镜像，`plans/` 保留计划，`quotes/` 保存在线原始快照。`journal.jsonl` 为独立真实成交日志。

支持项目原有推荐 JSON 的幂等导入。同一目录共享一套账户，不同 workspace 相互隔离。切换行情源不修改历史来源。确认页结果在 `confirmations/` 中记录；它不含报价凭证。
