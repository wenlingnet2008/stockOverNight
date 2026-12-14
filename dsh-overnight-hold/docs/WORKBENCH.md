# Stitch 工作台对接

## 构建与设计来源

根目录 `tailwind.config.js` 是 Token 唯一来源，取自 Stitch 1440px 导出的内嵌配置；`design-system.md` 为原始设计说明。用户要求的无左栏结构优先于说明文档中的宿主侧栏描述。导出包未包含独立的 `components/` 贴纸和配置文件。

`components/workbench.js` 封装 Button、Card、Table、Tabs、Modal 及六页界面；`components/workbench.css` 只引用由 Token 生成的颜色、字号与圆角变量。`npm run build:ui` 将组件和样式编译进 `client.js` 标记区，兼容宿主现有单文件 ModuleLoader，无新增生产依赖。编辑标记区外的设置/RPC适配代码不会被构建覆盖。字体沿用设计稿的 Google Fonts 链接，字体不可用时使用对应 sans-serif/monospace 后备。

## RPC

沿用 owner 身份认证和服务端会话工作目录解析，客户端不传任意文件路径，不传密钥。

| 方法 | 请求 | 返回/行为 |
| --- | --- | --- |
| dashboard | sessionId、可选 recommendationId | 原推荐/账户契约；新增 linkedOrders 和不含密钥的 strategy 只读摘要 |
| stockDetails | sessionId、recommendationId、code | pick、kline、minutes、historical、source、adjustment、warnings；校验股票属于批次。历史批次仅返回归档图形，当前批次按配置源取数，部分失败分别提示 |
| orderDetails | sessionId、orderId | order、events、fill；仅返回所选目录内的订单，不返回确认凭证或凭证散列 |
| refreshPnl | sessionId | 原 account/warnings；新增 updatedCodes、failedCodes、positionQuotes（开盘涨跌幅/报价时间/来源）。仅接受上海当日日期的估值报价，失败保留旧估值 |
| evaluateOutcomes | sessionId、可选 limit | 回填历史推荐 T+1 表现，返回 evaluated/skipped/failed 和 warnings，结果写入独立审计表 |

prepareOrder、reviewOrder、confirmOrder、cancelOrder、generateRecommendations 沿用现有业务接口。准备/复核响应补充实际报价来源。逐笔确认后展示成交回执，关窗保留待确认订单；过期、跨日、资金及T+1校验仍由账本负责。历史查看不提供买入操作。

设置通过 configForms 按编辑草稿的原始 revision 保存；外部修订不会被静默覆盖。页面切换保留草稿，放弃修改读取最新配置。没有配置服务时工作台读取服务端只读策略摘要。

## 验收

`npm run check` 与 `npm test` 检查宿主客户端、策略、数据库、行情和聊天确认链路。`npm run test:ui` 是可选 Playwright 验收，先启动 `npm run preview`，并在开发环境安装 Playwright/浏览器；也可通过 `PLAYWRIGHT_MODULE` 与 `BROWSER_EXECUTABLE_PATH` 指定已有运行时。截图写入临时目录，或由 `UI_SCREENSHOT_DIR` 指定。

浏览器测试仅访问本机8767端口的隔离样例，覆盖1440/1024/768px、候选对比上限、搜索、分时/K线、整手校验、确认回执、T+1、历史缺少图形、设置草稿/保存、未选择工作区及失败状态。估值曲线按真实采样时间绘制，跨日断开；没有交易日历时不推断具体休市日期。

## 插件重载与详情接口兼容

插件入口按 `trading-service.js` 修改时间导入带版本查询的模块，避免 Loader 重启后仍复用旧 Service 的 ESM 缓存。Remote 元数据在类实例注册之前准备完毕；新增只读查询使用既有账本表，兼容仍缓存的 v0.4.1 数据库模块。

历史详情直接读取认证 dashboard 已返回的评分与归档图形，不请求实时图形接口；没有图形时显示归档缺失提示。当前批次若收到详情 RPC 的 transport HTTP 404，明确提示重启「隔夜持股」插件；行情供应商的 HTTP 404 或权限错误保持原错误。后端源码修改后需要重载插件，单独刷新界面不会重载宿主模块。

## DSH 0.3.0-rc.1 兼容（自插件 0.5.2 起，0.6.0 继续支持）

`dsh-tools` 与 `dsh-typert-protocol` 的 peer 范围更新为 `^0.2.2-rc.5 || ^0.3.0-rc.1`，明确包含新版预发布 SDK。Schemastery 3.20.0 已在现有 `^3.19.0` 范围内。版本范围通过宿主相同的 semver 预发布规则验证；用实际 rc.1 SDK检查六工具定义、配置模块与十 Remote 方法注册。此修复不改变 SQLite 表结构。

可选 `test:host` 需让 Node 能解析实际 Harness SDK 与 semver，或由开发环境提供 Node loader；普通单元测试仍使用隔离运行时替身。

## 默认行情接口

新安装与未配置行情源时统一使用腾讯财经，包含策略默认值、宿主配置、工具调用和界面恢复默认的后备值。已有用户明确选择的 KLineAPI 保留；切换接口在策略设置保存后生效，历史推荐来源保持其归档值。
