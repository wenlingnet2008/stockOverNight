# 隔夜持股插件安装说明

0.9.0 的「尾盘选股」使用红色、黄色、绿色分别标注高、中、低风险，未评估显示灰色。需要低开提醒时，请同时安装并启用「低开风险识别」1.0.3。该提醒不影响评分和计划。账户风控默认关闭压力跌幅分档，统一按 3% 测算。

自 0.8.13 起默认开启腾讯 V2 的低 TOI 扣基础分，旧配置未设置此项时也会生效。升级后重启 Harness 并重新选股。可在「策略设置 → 策略引擎」关闭。开启时按需请求同花顺历史 1 分钟行情，数据缺失不扣分。详见 [评分规则](./README.md)。

0.8.12 新增「策略设置 → 行情接口 → 腾讯行情请求间隔（毫秒）」，默认 150，支持 0–60000 的整数，保存后用于后续请求。升级保留已有配置。

本版包含 [V2.2 M1/M2/M3 样本采集、策略验证与导出](./docs/V2.2.md)。升级后请完整重启 Harness，使后端、数据库迁移和客户端同时生效。研究查询和导出只读，定时采集默认关闭。

本版包含 [V2.1 交易风控与策略验证](./docs/V2.1.md)。从 0.7 系列升级后请完整重启 Harness。首次打开工作区将增加 SQLite 表，保留历史成交和原始资金。需要保存旧版本时，请在关闭宿主后备份整个工作区的 .overnight-hold 目录。

本包是包含六页工作台前端与业务后端的 DeepSeek Harness 完整组合插件，需要先安装对应操作系统的 Harness。插件版本以 `package.json` 为准。ZIP 在 Windows、macOS、Linux 上使用同一套代码，无需编译、Python、Git 或手动安装 npm 依赖。

## DSH 0.3.0-rc.1 升级兼容

`0.9.0` 已明确支持 DSH `0.3.0-rc.1`，同时保留旧版 `0.2.2-rc.5` 及 `0.3.x` 正式版兼容。旧包 `0.5.1` 中的 `^0.3.0` 不包含 `0.3.0-rc.1`，会触发宿主版本检查。请用本包替换旧版本，并在插件面板重新启用；已有账户与成交记录保留；收盘行情、交易日历和审计表由插件自动创建，无需手工迁移。

已安装旧版时，先停用「隔夜持股」，完整解压 `0.9.0` 到长期保留的目录，再通过 **Plugins → Add plugin** 重新添加包含 `package.json` 的目录。如宿主要求卸载旧版本，可按提示卸载插件代码后再安装新版；保留工作区中的 `.overnight-hold` 数据目录。安装代码与工作区账户/推荐记录分开。

0.9.0 新安装及「恢复默认值」采用当前策略默认：沪深主板＋创业板、外内比下限 1.1、V2 满分 100、建仓线 72；单票／组合压力损失上限 0.5%／1.2%；高位追涨过滤开启，情绪动态仓位、观察池及 iFinD 关闭。升级保留已有个人配置。

## 1. 解压并安装

1. 将 `dsh-overnight-hold-0.9.0.zip` 完整解压到长期保留的目录，例如 Windows 的 `C:\HarnessPlugins`，或 macOS / Linux 的 `~/HarnessPlugins`。
2. 解压后得到 `dsh-overnight-hold` 文件夹，其中包含 `package.json`、`index.js`、`client.js`、`lib`、`locale` 和 `cordis.patch.yml`。
3. 打开 Harness → **Plugins → Add plugin**，选择或填写这个文件夹的绝对路径，例如 `C:\HarnessPlugins\dsh-overnight-hold` 或 `/Users/你的用户名/HarnessPlugins/dsh-overnight-hold`。Linux 示例为 `/home/你的用户名/HarnessPlugins/dsh-overnight-hold`。
4. 完成安装后启用「隔夜持股」。如侧边栏未出现，重启插件或 Harness。
5. 打开 **侧边栏 → 隔夜持股 → 策略设置**，核对资金、仓位、筛选条件和行情接口并保存。顶部选择工作区后即可使用。

应选择包含 `package.json` 的目录，不要选择 ZIP 文件或外层的 `HarnessPlugins`。Harness 安装会链接这个目录，安装后请保留目录；移动或删除后需要重新添加插件。

聊天模拟下单还需要宿主启用 `userQuestions` 服务，工作台需要会话及远程调用服务。插件的生产依赖由 Harness 提供，不要用普通浏览器直接打开 `client.js`。

## 2. 行情接口

默认使用 **腾讯财经**，无需配置 API Key；获取行情需要联网。需要 KLineAPI 时，在 **策略设置 → 行情接口** 切换并保存，再为该电脑配置密钥。已有用户明确保存的接口选择会继续保留。

在同一页面可设置 **腾讯行情请求间隔（毫秒）**（`market.requestIntervalMs`），默认 150，支持 0–60000 的整数；保存后用于后续腾讯请求及同花顺回退请求，包括重试。HTTP 429 仍冷却 2 秒。此项不影响 KLineAPI。

使用 KLineAPI 时，优先在**启动 Harness 的环境**中设置 `KLINEAPI_KEY`。也可以设置 `KLINEAPI_KEY_FILE`，指向一个内容为 `KLINEAPI_KEY=你的密钥` 的本地文件，再重启 Harness。macOS / Linux 还可以使用 `~/.config/klineapi/.env`。实际路径请使用新电脑上的路径。

### 同花顺 iFinD · Ifind Finance Data

[iFinD 基本面](./README.md#ifind-基本面) 是可选的 V2 策略因子，默认关闭。先在「隔夜持股」选择工作区，进入 **策略设置 → iFinD 基本面**。

1. 查看技能和 API 密钥两项状态。若技能未安装或不完整，按[同花顺官方指南](https://mcp.51ifind.com/gwstatic/static/ds_web/ifind-mcp-web/skills/SKILL_INSTALL_GUIDE.md)安装 `ifind-finance-data`，再点「重新检查」。这一步只读取本地文件。
2. 已配置密钥时可直接点「验证连接」。首次使用时，从 [iFinD 个人中心](https://mcp.51ifind.com/#/profile) 获取 MCP API 密钥，在本机安全工作台或 HTTPS 页面点「配置 API 密钥」，粘贴后点「验证并保存密钥」。更换密钥也会先联网确认 A 股财报工具权限，验证失败会保留旧配置。
3. 打开「启用 iFinD 基本面」，点「保存设置」，回到尾盘选股生成最新推荐。更换密钥和保存策略是两个独立操作。请勿将密钥发到聊天或写入项目文件。

插件依次查找 `~/.agents/skills`、`~/.codex/skills`、`~/.dsh/skills` 下的 `ifind-finance-data`。多处安装时优先选取首个含有效格式密钥的完整技能。可用 `IFIND_SKILL_DIR` 指定技能根目录。工作台仅写入选中技能的 `config/mcp_config.json` 的 `auth_token`，同一宿主的工作区共用，保留文件中的其他字段。

宿主环境变量 `IFIND_MCP_KEY` 优先于 `IFIND_MCP_CONFIG` 指定的配置文件，两者均优先于技能自带配置。启用覆盖后，工作台仅提供检查和验证，请在原配置中更改密钥。调整宿主环境变量后需要重启 Harness。

安装包不携带任何人的密钥、资金记录、模拟账户或历史推荐。参数属于当前 Harness profile，新电脑安装后请重新配置。

## 3. 运行环境与自检（可选）

宿主运行时需要支持 `node:sqlite`：Node.js **22.19+（22 系列）或 24+**。系统终端中的 Node.js 与 Harness 内部运行时可能不同；系统自检通过不能保证旧版 Harness 的内部运行时兼容。

如果电脑已安装兼容的 Node.js，在解压目录打开终端执行：

```sh
node scripts/verify-install.mjs
```

该命令检查必要文件、JavaScript 语法，并创建内存 SQLite 数据库验证运行时；不会读取 API Key、联网或修改交易记录。自检通过后，仍需在 Harness 中启用插件并确认侧边栏正常显示。

如提示找不到 `@deepseek-ai/*` 模块，应通过 Harness 的 **Add plugin** 安装并加载，不要直接执行 `node index.js`。如提示 `node:sqlite` 不存在或运行时版本过低，请升级到带兼容运行时的 Harness。

## 4. 更新和数据迁移

更新前停用「隔夜持股」，完整解压新版组合包后通过原插件目录更新，随后重新启用或重启 Harness。前端与后端必须来自同一版本；仅刷新工作台不会重新加载后端接口。插件参数通过设置面板保存，不要修改安装补丁覆盖参数。

安装代码不会迁移历史记录。需要迁移时，先停用旧电脑插件，将所选工作区下完整的 `.overnight-hold` 状态目录复制到新电脑对应工作区；保留其中可能存在的 SQLite WAL 等文件。若曾设置绝对 `stateDir`，请在新电脑参数中调整路径。新电脑选择该工作区后读取迁移记录。

## 5. 标准 npm 包与校验

同目录下的 `dsh-overnight-hold-0.9.0.tgz` 是标准 npm 包，适合归档或命令行使用。需要目录安装时可执行 `tar -xzf dsh-overnight-hold-0.9.0.tgz`，得到 `package` 目录，再通过 Harness 添加该目录。一般用户直接使用 ZIP，前端与后端在同一插件目录中安装。

`SHA256SUMS.txt` 记录 ZIP 与 TGZ 的 SHA-256。需要校验时，可使用 macOS 的 `shasum -a 256 文件名`、Linux 的 `sha256sum 文件名`，或 Windows PowerShell 的 `Get-FileHash 文件名 -Algorithm SHA256`，将结果与校验文件比较。

这是模拟交易插件，不连接券商。使用方式、策略边界和确认流程见 [README.md](./README.md)。
