/**
 * dsh-overnight-hold 浏览器半边：左侧栏「隔夜持股」入口、主面板与插件配置页。
 *
 * 配置读写走 ui-settings 的 configForms（Host 侧同一份 Config 文档），
 * 因此界面与 cordis.patch.yml 里的行配置始终一致；没有该服务时降级为只读提示。
 * 面板本身不读文件、不碰进程，所有策略状态仍由 Host 工具写入会话工作目录。
 */
window.__ModuleLoader__.load({
  id: "dsh-overnight-hold",
  factory(require) {
    const React = require("react");
    const h = React.createElement;

    const NS = "overnightHold";
    const PANEL_ID = "overnight-hold";
    const ROW_KEY = "dsh-overnight-hold#overnight-hold";
    const ENTRY_NS = "overnight-hold";
    const ALT_NS = "dsh-overnight-hold";

    const zh = {
  "panel": "隔夜持股",
  "title": "隔夜持股策略",
  "subtitle": "尾盘筛选 · 八步评分 · 整手建仓 · 次日复盘",
  "statusReady": "配置已同步",
  "statusReadonly": "配置只读",
  "statusLoading": "读取配置…",
  "unavailableHint": "Host 没有供出这个插件的配置命名空间，参数暂时不可编辑；下面列出当前已供出的命名空间。",
  "servedHint": "已供出的命名空间：",
  "noServiceHint": "ui-settings 的 configForms 服务未加载，无法读写插件配置；请确认 ui-settings 已启用后刷新页面。",
  "capital": "单日资金",
  "positions": "持股数量",
  "cap": "单票上限",
  "cash": "现金缓冲",
  "save": "保存",
  "reset": "撤销修改",
  "saved": "已保存",
  "noChanges": "没有修改",
  "refused": "保存被拒绝：配置只读，或 revision 已变化，刷新后重试",
  "saving": "保存中…",
  "pipeline": "流水线",
  "stage1": "取数",
  "stage2": "尾盘筛选",
  "stage3": "因子打分",
  "stage4": "建仓计划",
  "stage5": "次日复盘",
  "rev": "revision",
  "groupSizing": "资金与仓位",
  "groupFilters": "快照筛选 · 第①–④步",
  "groupPlan": "交易纪律",
  "summaryPrefix": "隔夜持股：",
  "configIntro": "修改后点保存，写入当前 profile 的插件行配置；工具下一次调用即使用新参数。",
  "configureHint": "完整参数与筛选阈值在这里调整。",
  "fieldCapital": "单日可用资金（元）",
  "fieldTopN": "实际持股数量",
  "fieldMaxPositionPct": "单票市值上限（%）",
  "fieldCashBufferPct": "现金缓冲（%）",
  "fieldTakeProfit": "次日开盘止盈（%）",
  "fieldStopLoss": "次日开盘止损（%）",
  "fieldMaxHoldDays": "最长持有交易日",
  "board": "市场范围",
  "candidateTop": "候选榜数量",
  "pctMin": "① 涨幅下限（%）",
  "pctMax": "① 涨幅上限（%）",
  "vrMin": "② 量比下限",
  "turnMin": "③ 换手率下限（%）",
  "turnMax": "③ 换手率上限（%）",
  "mvMin": "④ 流通市值下限（亿）",
  "mvMax": "④ 流通市值上限（亿）",
  "ampMin": "振幅下限（%）",
  "ampMax": "振幅上限（%）",
  "buyRatio": "外盘/内盘下限",
  "excludeSt": "剔除 ST / 退市风险",
  "watchEnabled": "启用潜力候选观察池",
  "watchTurnover": "观察池换手率下限",
  "watchChange": "观察池涨幅上限",
  "s5Required": "⑤ 成交量持续放大必须满足",
  "s6Required": "⑥ 均线多头排列必须满足",
  "s7Required": "⑦ 分时强于大盘必须满足",
  "s8Required": "⑧ 尾盘创新高必须满足",
  "s7Ratio": "⑦ 时间占比阈值（%）",
  "entryWindow": "尾盘买入窗口",
  "exitWindow": "次日卖出窗口",
  "forceExitTime": "无条件清仓时间",
  "commission": "双边佣金费率",
  "minCommission": "最低佣金（元）",
  "stampDuty": "卖出印花税率",
  "transferFee": "双边过户费率",
  "groupDeep": "深度校验 · 第⑤–⑧步",
  "groupFees": "交易费用",
  "boardCyb": "创业板",
  "boardMain": "沪深主板",
  "boardAll": "创业板+沪深主板",
  "boardScb": "科创板",
  "scoreHint": "V2 基础分满分 100 分。①5分 · ②10分 · ③10分 · ④仅过滤 · ⑤–⑧各15分 · 外内比5分 · 收盘强度与尾盘质量10分。V1 保留百分制。",
  "sourceHint": "当前行情源：板块快照 → 日K与分时 → 八步评分。候选榜数量与实际持股数量独立设置。",
  "invalid": "参数无效：请检查数值范围及上下限。",
  "workspace": "策略工作台",
  "heroSubtitle": "尾盘筛选，次日执行。把持仓纪律写进参数。",
  "sourceBadge": "行情数据源",
  "marketProvider": "行情接口",
  "marketRequestInterval": "腾讯行情请求间隔（毫秒）",
  "marketRequestIntervalHint": "默认 150，支持 0–60000 的整数。控制腾讯及同花顺回退请求的发起间隔（含重试），保存后供后续调用使用。HTTP 429 仍冷却 2 秒；KLineAPI 不使用此间隔。",
  "providerTencent": "腾讯财经",
  "providerKlineapi": "KLineAPI",
  "marketKeyHint": "KLineAPI 密钥由宿主环境读取；切换并保存后，后续取数立即生效，历史推荐保留原行情来源。",
  "marketSwitchFailed": "切换行情接口失败，请刷新后重试。",
  "pending": "有未保存修改",
  "synced": "参数已同步",
  "savedHint": "参数已保存，下一次策略调用使用新配置。",
  "unchangedHint": "修改参数后，在这里保存。",
  "readonlyHint": "当前参数只读。",
  "changesUnit": "项修改待保存",
  "scopeDesc": "先划定候选范围，再做八步筛选。",
  "filtersTitle": "尾盘筛选",
  "filterTag": "快照 · ①–④",
  "deepTitle": "深度校验",
  "deepDesc": "V2 第⑤至⑧步各 15 分。",
  "deepTag": "评分 · ⑤–⑧",
  "sizingDesc": "候选榜数量与实际持股数量独立设置。",
  "planDesc": "按时间执行，不因浮亏延长持有。",
  "planTag": "T → T+1",
  "rangePct": "涨幅区间",
  "rangeVolume": "量比下限",
  "rangeTurnover": "换手率",
  "rangeMarketCap": "流通市值",
  "rangeAmplitude": "振幅区间",
  "rangeBuyRatio": "外盘 / 内盘",
  "requiredLabel": "必须满足",
  "scoringOnly": "仅参与评分",
  "s5Title": "成交量持续放大",
  "s5Desc": "5 日均量高于 10 日均量，且今日放量。",
  "s6Title": "均线多头排列",
  "s6Desc": "MA5 > MA10 > MA20，现价站上 MA5。",
  "s7Title": "分时强于大盘",
  "s7Desc": "强于对应指数，并站稳分时均价线。",
  "s8Title": "尾盘创出新高",
  "s8Desc": "14:30 后创新高，最新价站稳均价线。",
  "deepFoot": "开启「必须满足」后，条件未通过或缺少数据都将排除。",
  "thresholdTitle": "强势时间占比",
  "thresholdDesc": "第⑦步：强于指数与站上均价线的时间比例。",
  "budgetTitle": "计划投入上限",
  "budgetDeploy": "可投入",
  "budgetCash": "预留现金",
  "budgetFoot": "按资金、持股数量及单票上限估算；实际手数由建仓计划计算。",
  "capitalFoot": "单日可用资金",
  "positionsFoot": "实际持股上限",
  "capFoot": "每只股票市值上限",
  "cashFoot": "现金缓冲",
  "feesTitle": "费用假设",
  "feesHint": "用于估算净收益",
  "executionTitle": "次日退出纪律",
  "forceExitCaption": "无条件清仓时点",
  "timelineEntry": "尾盘分批建仓",
  "timelineExit": "按窗口与开盘盈亏退出",
  "timelineForce": "清仓，不留第二个晚上",
  "profitShort": "开盘止盈",
  "lossShort": "开盘止损",
  "scoreTitle": "评分构成",
  "pointsUnit": "分",
  "scoreSnapshot": "快照条件 ①–③",
  "scoreDeep": "深度校验 ⑤–⑧",
  "scoreExtra": "外内比与现价",
  "scoreFoot": "④流通市值仅过滤。分数用于排序，不代表上涨概率。",
  "sourceTitle": "行情与策略",
  "sourceBody": "可切换 KLineAPI／腾讯，统一日 K、快照与分时字段。在工作台查看推荐、建仓计划与历史记录。",
  "navFilters": "筛选范围",
  "navDeep": "八步条件",
  "navSizing": "资金仓位",
  "navPlan": "交易纪律",
  "unitBillion": "亿",
  "unitYuan": "元",
  "dashboardTitle": "隔夜持股工作台",
  "dashboardSubtitle": "查看最新推荐与历史记录，跟踪每一次尾盘决策。",
  "settingsTitle": "参数设置",
  "recommendTitle": "推荐持股",
  "recommendHint": "推荐按八步评分排序，仓位以建仓计划为准。",
  "recommendCount": "推荐数量",
  "highestScore": "最高评分",
  "planAmount": "计划投入",
  "historyTitle": "历史推荐",
  "refreshRecords": "刷新记录",
  "holdingsHistory": "持股盈亏历史",
  "valuationHistory": "持仓估值历史",
  "valuationTime": "估值时间",
  "noValuations": "暂无估值记录，点击「更新估值」后留档。",
  "historyNavigation": "历史记录",
  "workspaceLabel": "工作区",
  "noWorkspace": "暂无工作区",
  "noSession": "暂无工作会话",
  "readingRecords": "读取推荐记录…",
  "waitingForScreen": "等待筛选结果",
  "latestRecord": "最新记录",
  "historicalRecord": "历史记录",
  "backToLatest": "返回最新",
  "historicalNotice": "正在查看历史推荐，交易日：",
  "screenedLabel": "扫描股票 ",
  "noRecommendations": "还没有推荐记录",
  "noRecommendationsHint": "先在对话中运行尾盘筛选。结果保存后，工作台会自动读取推荐与历史记录。",
  "emptyPosition": "本次空仓",
  "emptyPositionHint": "没有股票通过当前筛选条件。空仓也是策略结果，历史记录会保留这次筛选。",
  "noHistory": "暂无历史推荐",
  "volumeShort": "量比",
  "turnoverShort": "换手率",
  "passedSteps": "通过步骤",
  "plannedShares": "计划股数",
  "noAllocation": "尚未生成对应建仓计划",
  "stepDetails": "查看八步评分与推荐理由",
  "noStepData": "这份历史记录没有逐步评分数据",
  "historyDate": "交易日 / 时间",
  "historyPicks": "推荐股票",
  "historyCount": "候选数",
  "historyBoard": "市场",
  "historyAction": "详情",
  "recordsUnit": "条记录",
  "viewDetails": "查看详情",
  "viewing": "正在查看",
  "previousPage": "上一页",
  "nextPage": "下一页",
  "allCandidates": "全部推荐候选",
  "stockName": "股票",
  "stockPrice": "参考价",
  "stockChange": "涨幅",
  "stockScore": "评分",
  "dataGapsLabel": "数据缺口",
  "planSummary": "对应建仓计划",
  "cashRemaining": "剩余现金",
  "readFailed": "读取失败：",
  "dashboardFoot": "推荐价格为筛选时的行情快照；历史推荐不代表实际成交，盈亏以成交记录为准。",
  "backDashboard": "← 返回工作台",
  "simAccount": "模拟账户",
  "simulationOnly": "模拟交易 · 不会发送真实股票订单",
  "buySimulation": "模拟买入",
  "sellSimulation": "模拟卖出",
  "prepareSimOrder": "准备模拟订单",
  "confirmSimOrder": "确认模拟下单",
  "orderShares": "股数（100股整手）",
  "orderAmount": "成交金额",
  "orderFees": "预计费用",
  "cashImpact": "模拟现金变动",
  "quoteTime": "报价时间",
  "quoteExpires": "确认截止",
  "preparePriceNotice": "下一步从所选接口获取行情并生成待确认订单，账户资金暂不变动。",
  "confirmPriceNotice": "按这里展示的参考报价模拟即时成交，不保证真实市场成交。有效期以订单倒计时为准，只有确认后才改变模拟账户。",
  "cancelOrder": "取消该订单",
  "cancelAction": "取消",
  "reviewLiveQuote": "获取报价并复核",
  "processingOrder": "处理中…",
  "requote": "更新报价，重新复核",
  "closeDialog": "关闭确认窗口",
  "simCash": "可用现金",
  "simEquity": "账户权益",
  "unrealizedPnl": "浮动盈亏（元）",
  "realizedPnl": "已实现盈亏（元）",
  "accountNotice": "买卖须手动确认，退出时间仅作提示。模拟账户执行T+1可卖规则，费用计入盈亏。初始资金固定，修改策略资金不会重置账户。",
  "initialCapital": "初始资金：",
  "refreshPnl": "更新估值",
  "positionShares": "持仓股数",
  "availableShares": "可卖股数",
  "costPrice": "含费成本",
  "markPrice": "估值价格 / 时间",
  "fillPriceFallback": "尚无行情估值，按模拟成交价",
  "noPositions": "当前没有模拟持仓",
  "orderRecords": "模拟订单记录",
  "orderSide": "方向",
  "orderStatus": "状态",
  "order_pending": "待用户确认",
  "order_filled": "模拟已成交",
  "order_cancelled": "已取消",
  "order_expired": "报价已过期",
  "reviewOrder": "复核订单",
  "noOrders": "暂无模拟订单",
  "pnlRecords": "已实现盈亏记录",
  "noRealizedPnl": "尚无已平仓模拟交易",
  "generatePicks": "生成最新推荐",
  "modeLive": "尾盘决策工作台",
  "modeReplay": "历史复盘模式",
  "stepMatrixLabel": "八步状态",
  "weightPctLabel": "目标仓位",
  "planDeployed": "计划投入",
  "planFeesLabel": "预估买入费",
  "exitTriggers": "次日退出触发",
  "orderStep1": "01 设定手数",
  "orderStep2": "02 锁价复核",
  "quickLots": "快捷手数",
  "pendingOrdersBadge": "笔待复核",
  "closePanel": "收起面板",
  "candidatePoolSub": "候选池",
  "candidateUnit": "只",
  "scoreMaxSub": "V2 和 V1 基础分满分均为 100 分",
  "archiveSub": "SQLite 留档",
  "deployPctSub": "计划仓位",
  "scoringVersion": "评分引擎版本",
  "versionV2": "v2 · 增强风控（推荐）",
  "versionV1": "v1 · 原 Python 基准",
  "minScore": "常规最低基础分",
  "minAmountWan": "最小日成交额（万）",
  "minListBars": "次新门槛（最少日K）",
  "maxBiasMa5": "评分用 · MA5 最大乖离",
  "maxBiasMa20": "评分用 · MA20 最大乖离",
  "maxTailPullback": "评分用 · 尾盘最大回落",
  "minClosePos": "评分用 · 最低日内位置",
  "maxVolExpand": "天量放量上限（倍）",
  "maxCorr": "20日相关性上限",
  "toiEnabled": "低 TOI 扣基础分",
  "toiDesc": "仅腾讯 V2。前 20 个交易日至少 4 次事件，TOI 低于 −0.5 扣 5 分。使用同花顺历史 1 分钟数据，缺失不扣分。保存后重新选股。",
  "regimeControl": "大盘情绪动态仓位风控",
  "regimeControlDesc": "普跌避险自动建议空仓，弱势自动按情绪系数缩减建仓预算。",
};

    const en = {
  "panel": "Overnight hold",
  "title": "Overnight hold strategy",
  "subtitle": "Late-session screen · factor score · lot sizing · next-morning review",
  "statusReady": "Configuration synced",
  "statusReadonly": "Configuration read-only",
  "statusLoading": "Reading configuration…",
  "unavailableHint": "The host does not serve this plugin's configuration namespace, so parameters are read-only for now. Served namespaces are listed below.",
  "servedHint": "Served namespaces: ",
  "noServiceHint": "The ui-settings configForms service is not loaded, so plugin configuration cannot be read or written. Enable ui-settings and reload.",
  "capital": "Capital",
  "positions": "Positions",
  "cap": "Per-name cap",
  "cash": "Cash buffer",
  "save": "Save",
  "reset": "Discard",
  "saved": "Saved",
  "noChanges": "No changes",
  "refused": "Save refused: read-only configuration or a stale revision. Reload and retry.",
  "saving": "Saving…",
  "pipeline": "Pipeline",
  "stage1": "Data",
  "stage2": "Screen",
  "stage3": "Score",
  "stage4": "Plan",
  "stage5": "Review",
  "rev": "revision",
  "groupSizing": "Capital and sizing",
  "groupFilters": "Snapshot filters · Steps ①–④",
  "groupPlan": "Trade discipline",
  "summaryPrefix": "Overnight hold: ",
  "configIntro": "Save writes the profile row configuration; the next tool call uses the new values.",
  "configureHint": "Adjust every parameter and filter threshold here.",
  "fieldCapital": "Daily capital (CNY)",
  "fieldTopN": "Positions per day",
  "fieldMaxPositionPct": "Per-name cap (%)",
  "fieldCashBufferPct": "Cash buffer (%)",
  "fieldTakeProfit": "Open take profit (%)",
  "fieldStopLoss": "Open stop loss (%)",
  "fieldMaxHoldDays": "Maximum hold days",
  "board": "Market scope",
  "candidateTop": "Candidate count",
  "pctMin": "① Minimum change (%)",
  "pctMax": "① Maximum change (%)",
  "vrMin": "② Minimum volume ratio",
  "turnMin": "③ Minimum turnover (%)",
  "turnMax": "③ Maximum turnover (%)",
  "mvMin": "④ Minimum float cap (CNY 100M)",
  "mvMax": "④ Maximum float cap (CNY 100M)",
  "ampMin": "Minimum amplitude (%)",
  "ampMax": "Maximum amplitude (%)",
  "buyRatio": "Minimum outer/inner ratio",
  "excludeSt": "Exclude ST / delisting risk",
  "watchEnabled": "Enable candidate watchlist",
  "watchTurnover": "Minimum watchlist turnover",
  "watchChange": "Maximum watchlist gain",
  "s5Required": "⑤ Require volume expansion",
  "s6Required": "⑥ Require bullish MAs",
  "s7Required": "⑦ Require intraday strength",
  "s8Required": "⑧ Require new tail high",
  "s7Ratio": "⑦ Time ratio threshold (%)",
  "entryWindow": "Entry window",
  "exitWindow": "Exit window",
  "forceExitTime": "Forced exit time",
  "commission": "Commission rate",
  "minCommission": "Minimum commission (CNY)",
  "stampDuty": "Sell stamp duty rate",
  "transferFee": "Transfer fee rate",
  "groupDeep": "Deep checks · Steps ⑤–⑧",
  "groupFees": "Trading fees",
  "boardCyb": "ChiNext",
  "boardMain": "Main boards",
  "boardAll": "ChiNext + main boards",
  "boardScb": "STAR Market",
  "scoreHint": "V2 has 100 base points, including 15 for the late-session high. V1 retains 100 points. Optional deep checks affect scores; required checks reject failures and missing data.",
  "sourceHint": "Selected provider: quotes → daily bars and intraday → eight-step scoring. Candidates and positions have separate counts.",
  "invalid": "Invalid parameters: check bounds and lower/upper ranges.",
  "workspace": "STRATEGY WORKSPACE",
  "heroSubtitle": "Screen at the close. Execute your discipline the next morning.",
  "sourceBadge": "Market data source",
  "marketProvider": "Market data provider",
  "marketRequestInterval": "Tencent request interval (ms)",
  "marketRequestIntervalHint": "Default: 150; integer from 0 to 60000. Controls Tencent and THS fallback request starts, including retries. Saved changes apply to subsequent calls. HTTP 429 still triggers a 2-second cooldown; KLineAPI does not use this interval.",
  "providerTencent": "Tencent Finance",
  "providerKlineapi": "KLineAPI",
  "marketKeyHint": "KLineAPI reads its key on the host. Saved changes apply to subsequent requests; historical picks retain their original source.",
  "marketSwitchFailed": "Could not switch market data provider. Refresh and try again.",
  "pending": "Unsaved changes",
  "synced": "Parameters synced",
  "savedHint": "Saved. The next strategy call uses the updated configuration.",
  "unchangedHint": "Edit parameters, then save your changes here.",
  "readonlyHint": "These parameters are read-only.",
  "changesUnit": "changes to save",
  "scopeDesc": "Set your universe before running the eight-step screen.",
  "filtersTitle": "Late-session screen",
  "filterTag": "Snapshot · ①–④",
  "deepTitle": "Deep checks",
  "deepDesc": "V2 awards 15 points each for steps 5–8.",
  "deepTag": "Scoring · ⑤–⑧",
  "sizingDesc": "Candidate count and position count are independent.",
  "planDesc": "Follow the exit schedule regardless of unrealized losses.",
  "planTag": "T → T+1",
  "rangePct": "Daily change",
  "rangeVolume": "Volume ratio",
  "rangeTurnover": "Turnover",
  "rangeMarketCap": "Float market cap",
  "rangeAmplitude": "Amplitude",
  "rangeBuyRatio": "Outer / inner volume",
  "requiredLabel": "Required",
  "scoringOnly": "Score only",
  "s5Title": "Volume expansion",
  "s5Desc": "5-day volume exceeds 10-day volume; today expands.",
  "s6Title": "Bullish moving averages",
  "s6Desc": "MA5 > MA10 > MA20, with price above MA5.",
  "s7Title": "Intraday strength",
  "s7Desc": "Outperform the index and hold above VWAP.",
  "s8Title": "New late-session high",
  "s8Desc": "A new high after 14:30, holding above VWAP.",
  "deepFoot": "Required checks reject failures and missing data.",
  "thresholdTitle": "Strength time ratio",
  "thresholdDesc": "Step ⑦: time above the index and intraday average.",
  "budgetTitle": "Maximum planned investment",
  "budgetDeploy": "Investable",
  "budgetCash": "Cash reserve",
  "budgetFoot": "Based on capital, position count and per-name cap. The plan calculates lots.",
  "capitalFoot": "Daily available capital",
  "positionsFoot": "Actual position limit",
  "capFoot": "Per-name market value cap",
  "cashFoot": "Cash buffer",
  "feesTitle": "Fee assumptions",
  "feesHint": "Used for net-return estimates",
  "executionTitle": "Next-morning exit",
  "forceExitCaption": "Unconditional exit deadline",
  "timelineEntry": "Build positions near the close",
  "timelineExit": "Exit by schedule and opening gap",
  "timelineForce": "Close all positions before another overnight",
  "profitShort": "Opening take profit",
  "lossShort": "Opening stop loss",
  "scoreTitle": "Scoring breakdown",
  "pointsUnit": "pts",
  "scoreSnapshot": "Snapshot checks ①–③",
  "scoreDeep": "Deep checks ⑤–⑧",
  "scoreExtra": "Buy ratio and price",
  "scoreFoot": "Step ④ is a filter only. Scores rank candidates; they are not probabilities.",
  "sourceTitle": "Market and strategy",
  "sourceBody": "Switch between KLineAPI and Tencent with normalized quotes, daily bars and intraday data. View recommendations, plans and history on the dashboard.",
  "navFilters": "Screening",
  "navDeep": "Eight-step checks",
  "navSizing": "Capital & sizing",
  "navPlan": "Trade discipline",
  "unitBillion": "100M",
  "unitYuan": "CNY",
  "dashboardTitle": "Overnight holdings desk",
  "dashboardSubtitle": "Review the latest picks and every recorded late-session decision.",
  "settingsTitle": "Settings",
  "recommendTitle": "Recommended holdings",
  "recommendHint": "Ranked by eight-step scores. Position sizes come from the plan.",
  "recommendCount": "Recommended",
  "highestScore": "Highest score",
  "planAmount": "Planned investment",
  "historyTitle": "Recommendation history",
  "refreshRecords": "Refresh records",
  "holdingsHistory": "Holdings P&L history",
  "valuationHistory": "Position valuation history",
  "valuationTime": "Valued at",
  "noValuations": "No valuation snapshots yet. Update valuation to save one.",
  "historyNavigation": "History navigation",
  "workspaceLabel": "Workspace",
  "noWorkspace": "No workspaces available",
  "noSession": "No sessions available",
  "readingRecords": "Reading recommendations…",
  "waitingForScreen": "Waiting for a screen",
  "latestRecord": "Latest record",
  "historicalRecord": "Historical record",
  "backToLatest": "Back to latest",
  "historicalNotice": "Viewing historical recommendations for ",
  "screenedLabel": "Scanned: ",
  "noRecommendations": "No recommendations yet",
  "noRecommendationsHint": "Run the late-session screen in the conversation. Saved picks and history appear here automatically.",
  "emptyPosition": "Stay in cash",
  "emptyPositionHint": "No stocks passed this screen. A cash-only result is also recorded in history.",
  "noHistory": "No history yet",
  "volumeShort": "Volume ratio",
  "turnoverShort": "Turnover",
  "passedSteps": "Passed steps",
  "plannedShares": "Planned shares",
  "noAllocation": "No matching position plan yet",
  "stepDetails": "Eight-step scores and rationale",
  "noStepData": "This historical record has no step details",
  "historyDate": "Trade date / time",
  "historyPicks": "Picks",
  "historyCount": "Candidates",
  "historyBoard": "Market",
  "historyAction": "Details",
  "recordsUnit": "records",
  "viewDetails": "View details",
  "viewing": "Selected",
  "previousPage": "Previous",
  "nextPage": "Next",
  "allCandidates": "All candidates",
  "stockName": "Stock",
  "stockPrice": "Reference price",
  "stockChange": "Change",
  "stockScore": "Score",
  "dataGapsLabel": "Data gaps",
  "planSummary": "Matching position plan",
  "cashRemaining": "Cash remaining",
  "readFailed": "Read failed: ",
  "dashboardFoot": "Prices are snapshots from the screen. Recommendations are not fills; realized returns come from trade records.",
  "backDashboard": "← Back to dashboard",
  "simAccount": "Paper account",
  "simulationOnly": "Paper trading · No real stock orders are sent",
  "buySimulation": "Paper buy",
  "sellSimulation": "Paper sell",
  "prepareSimOrder": "Prepare paper order",
  "confirmSimOrder": "Confirm paper order",
  "orderShares": "Shares (lots of 100)",
  "orderAmount": "Trade value",
  "orderFees": "Estimated fees",
  "cashImpact": "Paper cash change",
  "quoteTime": "Quote time",
  "quoteExpires": "Confirm before",
  "preparePriceNotice": "The next step fetches a quote and prepares an order. Account cash is unchanged.",
  "confirmPriceNotice": "Simulated instant fill at the reviewed reference quote; this does not guarantee an actual market fill. Check the quote countdown.",
  "cancelOrder": "Cancel this order",
  "cancelAction": "Cancel",
  "reviewLiveQuote": "Get quote and review",
  "processingOrder": "Processing…",
  "requote": "Refresh quote and review again",
  "closeDialog": "Close order dialog",
  "simCash": "Available cash",
  "simEquity": "Account equity",
  "unrealizedPnl": "Unrealized P&L (CNY)",
  "realizedPnl": "Realized P&L (CNY)",
  "accountNotice": "Paper trades require your confirmation; exit times are reminders. T+1 availability and fees apply. Initial funding is fixed; strategy capital changes do not reset it.",
  "initialCapital": "Initial capital: ",
  "refreshPnl": "Update valuation",
  "positionShares": "Held shares",
  "availableShares": "Sellable shares",
  "costPrice": "Cost incl. fees",
  "markPrice": "Mark price / time",
  "fillPriceFallback": "No market mark yet; using fill price",
  "noPositions": "No paper positions",
  "orderRecords": "Paper order history",
  "orderSide": "Side",
  "orderStatus": "Status",
  "order_pending": "Awaiting user confirmation",
  "order_filled": "Paper fill completed",
  "order_cancelled": "Cancelled",
  "order_expired": "Quote expired",
  "reviewOrder": "Review order",
  "noOrders": "No paper orders yet",
  "pnlRecords": "Realized P&L records",
  "noRealizedPnl": "No closed paper trades yet",
  "generatePicks": "Generate latest picks",
  "modeLive": "Live Decision Desk",
  "modeReplay": "Historical Replay",
  "stepMatrixLabel": "8-Step Matrix",
  "weightPctLabel": "Target Weight",
  "planDeployed": "Planned Deploy",
  "planFeesLabel": "Est. Buy Fee",
  "exitTriggers": "Next-Day Triggers",
  "orderStep1": "01 Lot Size",
  "orderStep2": "02 Quote & Confirm",
  "quickLots": "Quick lots",
  "pendingOrdersBadge": "pending",
  "closePanel": "Close panel",
  "candidatePoolSub": "Pool",
  "candidateUnit": "names",
  "scoreMaxSub": "V2 / 100 · V1 / 100",
  "archiveSub": "SQLite archive",
  "deployPctSub": "Deployed",
  "scoringVersion": "Scoring engine",
  "versionV2": "v2 · Enhanced risk controls",
  "versionV1": "v1 · Legacy Python baseline",
  "minScore": "Regular minimum base score",
  "minAmountWan": "Min daily turnover value (10k)",
  "minListBars": "Min K-line bars",
  "maxBiasMa5": "Scoring · Max MA5 bias",
  "maxBiasMa20": "Scoring · Max MA20 bias",
  "maxTailPullback": "Scoring · Max tail pullback",
  "minClosePos": "Scoring · Min intraday position",
  "maxVolExpand": "Max volume climax (x)",
  "maxCorr": "Max 20d correlation",
  "toiEnabled": "Low TOI base score penalty",
  "toiDesc": "Tencent V2 only. Deduct 5 points if TOI is below −0.5 with at least 4 events in the previous 20 sessions. Uses THS minute history. Missing data incurs no penalty. Save and rescan.",
  "regimeControl": "Market regime sizing",
  "regimeControlDesc": "Automatically scales planned budget in weak markets and suggests cash in broad sell-offs.",
};

    const FIELD_META = {
  "market.provider": { "kind": "select", "options": ["tencent", "klineapi"] },
  "market.requestIntervalMs": { "kind": "number", "min": 0, "max": 60000, "step": 1, "integer": true },
  "capital": {
    "kind": "number",
    "min": 1,
    "step": 1000
  },
  "topN": {
    "kind": "number",
    "min": 1,
    "max": 10,
    "step": 1,
    "integer": true
  },
  "maxPositionPct": {
    "kind": "number",
    "min": 5,
    "max": 100,
    "step": 1
  },
  "cashBufferPct": {
    "kind": "number",
    "min": 0,
    "max": 90,
    "step": 1
  },
  "params.board": {
    "kind": "select",
    "options": [
      "cyb",
      "main",
      "scb",
      "all"
    ]
  },
  "params.top_n": {
    "kind": "number",
    "min": 1,
    "max": 80,
    "step": 1,
    "integer": true
  },
  "params.pct_min": {
    "kind": "number",
    "min": 0,
    "step": 0.1
  },
  "params.pct_max": {
    "kind": "number",
    "min": 0,
    "step": 0.1
  },
  "params.vr_min": {
    "kind": "number",
    "min": 0,
    "step": 0.1
  },
  "params.turnover_min": {
    "kind": "number",
    "min": 0,
    "step": 0.1
  },
  "params.turnover_max": {
    "kind": "number",
    "min": 0,
    "step": 0.1
  },
  "params.mv_min": {
    "kind": "number",
    "min": 0,
    "step": 1
  },
  "params.mv_max": {
    "kind": "number",
    "min": 0,
    "step": 1
  },
  "params.amp_min": {
    "kind": "number",
    "min": 0,
    "step": 0.1
  },
  "params.amp_max": {
    "kind": "number",
    "min": 0,
    "step": 0.1
  },
  "params.buy_ratio_min": {
    "kind": "number",
    "min": 0,
    "step": 0.1
  },
  "params.exclude_st": {
    "kind": "boolean"
  },
  "params.watch_enabled": { "kind": "boolean" },
  "params.watch_turnover_min": { "kind": "number", "min": 0, "max": 100, "step": 0.1 },
  "params.watch_pct_max": { "kind": "number", "min": 0, "max": 100, "step": 0.1 },
  "params.s5_required": {
    "kind": "boolean"
  },
  "params.s6_required": {
    "kind": "boolean"
  },
  "params.s7_required": {
    "kind": "boolean"
  },
  "params.s8_required": {
    "kind": "boolean"
  },
  "params.s7_ratio": {
    "kind": "number",
    "min": 0,
    "max": 100,
    "step": 1
  },
  "params.scoring_version": { "kind": "select", "options": ["v2", "v1"] },
  "params.min_score": { "kind": "number", "min": 0, "max": 100, "step": 1 },
  "params.min_amount_wan": { "kind": "number", "min": 0, "step": 500 },
  "params.min_list_bars": { "kind": "number", "min": 0, "max": 120, "step": 1, "integer": true },
  "params.max_bias_ma5": { "kind": "number", "min": 0, "step": 0.5 },
  "params.max_bias_ma20": { "kind": "number", "min": 0, "step": 1 },
  "params.max_tail_pullback": { "kind": "number", "min": 0, "step": 0.1 },
  "params.min_close_pos": { "kind": "number", "min": 0, "max": 1, "step": 0.02 },
  "params.max_vol_expand": { "kind": "number", "min": 0, "step": 0.5 },
  "params.max_corr": { "kind": "number", "min": 0.1, "max": 1, "step": 0.05 },
  "params.toi_enabled": { "kind": "boolean" },
  "params.regime_control": { "kind": "boolean" },
  "plan.entryWindow": {
    "kind": "text"
  },
  "plan.exitWindow": {
    "kind": "text"
  },
  "plan.forceExitTime": {
    "kind": "text"
  },
  "plan.takeProfitGapPct": {
    "kind": "number",
    "min": 0,
    "step": 0.1
  },
  "plan.stopLossGapPct": {
    "kind": "number",
    "min": 0,
    "step": 0.1
  },
  "plan.maxHoldDays": {
    "kind": "number",
    "min": 1,
    "step": 1,
    "integer": true
  },
  "fees.commissionRate": {
    "kind": "number",
    "min": 0,
    "step": 1e-05
  },
  "fees.minCommission": {
    "kind": "number",
    "min": 0,
    "step": 1
  },
  "fees.stampDutyRate": {
    "kind": "number",
    "min": 0,
    "step": 1e-05
  },
  "fees.transferFeeRate": {
    "kind": "number",
    "min": 0,
    "step": 1e-06
  }
};
    const GROUPS = [
  {
    "title": "groupSizing",
    "fields": [
      "capital",
      "topN",
      "maxPositionPct",
      "cashBufferPct"
    ]
  },
  {
    "title": "groupFilters",
    "fields": [
      "params.board",
      "params.top_n",
      "params.pct_min",
      "params.pct_max",
      "params.vr_min",
      "params.turnover_min",
      "params.turnover_max",
      "params.mv_min",
      "params.mv_max",
      "params.amp_min",
      "params.amp_max",
      "params.buy_ratio_min",
      "params.exclude_st"
    ]
  },
  {
    "title": "groupDeep",
    "fields": [
      "params.s5_required",
      "params.s6_required",
      "params.s7_required",
      "params.s8_required",
      "params.s7_ratio"
    ]
  },
  {
    "title": "groupPlan",
    "fields": [
      "plan.entryWindow",
      "plan.exitWindow",
      "plan.forceExitTime",
      "plan.takeProfitGapPct",
      "plan.stopLossGapPct",
      "plan.maxHoldDays"
    ]
  },
  {
    "title": "groupFees",
    "fields": [
      "fees.commissionRate",
      "fees.minCommission",
      "fees.stampDutyRate",
      "fees.transferFeeRate"
    ]
  }
];
    const LABELS = {
  "market.provider": "marketProvider",
  "market.requestIntervalMs": "marketRequestInterval",
  "capital": "fieldCapital",
  "topN": "fieldTopN",
  "maxPositionPct": "fieldMaxPositionPct",
  "cashBufferPct": "fieldCashBufferPct",
  "params.board": "board",
  "params.top_n": "candidateTop",
  "params.pct_min": "pctMin",
  "params.pct_max": "pctMax",
  "params.vr_min": "vrMin",
  "params.turnover_min": "turnMin",
  "params.turnover_max": "turnMax",
  "params.mv_min": "mvMin",
  "params.mv_max": "mvMax",
  "params.amp_min": "ampMin",
  "params.amp_max": "ampMax",
  "params.buy_ratio_min": "buyRatio",
  "params.exclude_st": "excludeSt",
  "params.watch_enabled": "watchEnabled",
  "params.watch_turnover_min": "watchTurnover",
  "params.watch_pct_max": "watchChange",
  "params.s5_required": "s5Required",
  "params.s6_required": "s6Required",
  "params.s7_required": "s7Required",
  "params.s8_required": "s8Required",
  "params.s7_ratio": "s7Ratio",
  "params.scoring_version": "scoringVersion",
  "params.min_score": "minScore",
  "params.min_amount_wan": "minAmountWan",
  "params.min_list_bars": "minListBars",
  "params.max_bias_ma5": "maxBiasMa5",
  "params.max_bias_ma20": "maxBiasMa20",
  "params.max_tail_pullback": "maxTailPullback",
  "params.min_close_pos": "minClosePos",
  "params.max_vol_expand": "maxVolExpand",
  "params.max_corr": "maxCorr",
  "params.toi_enabled": "toiEnabled",
  "params.regime_control": "regimeControl",
  "plan.entryWindow": "entryWindow",
  "plan.exitWindow": "exitWindow",
  "plan.forceExitTime": "forceExitTime",
  "plan.takeProfitGapPct": "fieldTakeProfit",
  "plan.stopLossGapPct": "fieldStopLoss",
  "plan.maxHoldDays": "fieldMaxHoldDays",
  "fees.commissionRate": "commission",
  "fees.minCommission": "minCommission",
  "fees.stampDutyRate": "stampDuty",
  "fees.transferFeeRate": "transferFee"
};

    // BEGIN STITCH FACTORS
    const DEFAULT_CONFIG = {"risk":{"research":false,"quoteSeconds":30,"singlePct":0.5,"portfolioPct":1.2,"tieredGap":false,"fixedGap":3,"normalGap":3,"elevatedGap":5,"highGap":6,"slippageBps":5,"redistribute":false,"tailFilter":false,"minPosition":0.75,"maxPullback":1.5,"highFilter":true,"maxBias5":0,"maxBias20":12,"weakFilter":false,"weakScore":85},"market":{"provider":"tencent","requestIntervalMs":150},"params":{"limit_up_enabled":true,"limit_up_days":20,"limit_up_bonus":5,"limit_up_required":false,"ifind_enabled":false,"ifind_bonus":5,"ifind_required":false,"watch_enabled":false,"watch_turnover_min":2.5,"watch_pct_max":7,"board":"all","pct_min":3,"pct_max":6,"vr_min":2,"turnover_min":3,"turnover_max":8,"mv_min":80,"mv_max":200,"amp_min":3,"amp_max":7,"buy_ratio_min":1.1,"exclude_st":true,"s5_required":false,"s6_required":false,"s7_required":false,"s8_required":false,"s7_ratio":80,"top_n":10,"scoring_version":"v2","toi_enabled":true,"min_score":72,"min_amount_wan":5000,"min_list_bars":20,"max_bias_ma5":10,"max_bias_ma20":22,"max_tail_pullback":1,"min_close_pos":0.72,"max_vol_expand":8,"max_corr":0.75,"regime_control":false},"plan":{"entryWindow":"14:30-14:55","exitWindow":"09:30-10:00","forceExitTime":"10:00","takeProfitGapPct":3,"stopLossGapPct":2,"maxHoldDays":1},"fees":{"commissionRate":0.00025,"minCommission":5,"stampDutyRate":0.0005,"transferFeeRate":0.00001},"capital":100000,"topN":3,"maxPositionPct":35,"cashBufferPct":20};
    const RISK_FIELDS = {"research":[false,"研究模式（独立账本）"],"quoteSeconds":[30,"报价有效秒数",1,120],"singlePct":[0.5,"单票压力损失上限（净资产 %）",0.01,100],"portfolioPct":[1.2,"组合压力损失上限（净资产 %）",0.01,100],"tieredGap":[false,"启用压力跌幅分档"],"fixedGap":[3,"统一压力跌幅 %",0.1,100],"normalGap":[3,"常规压力跌幅 %",0.1,100],"elevatedGap":[5,"偏高压力跌幅 %",0.1,100],"highGap":[6,"高风险压力跌幅 %",0.1,100],"slippageBps":[5,"单边滑点（基点）",0,500],"redistribute":[false,"允许剩余标的使用空余名额预算"],"tailFilter":[false,"尾盘质量过滤"],"minPosition":[0.75,"最低日内位置（0–1）",0,1],"maxPullback":[1.5,"最大高点回落（%）",0,100],"highFilter":[true,"高位追涨过滤"],"maxBias5":[0,"MA5 乖离上限（%，0 关闭）",0,100],"maxBias20":[12,"MA20 乖离上限（%，0 关闭）",0,100],"weakFilter":[false,"弱势市场过滤"],"weakScore":[85,"弱市最低基础分",0,100]};
    const FACTORS = [
  {
    "id": "limit_up_gene",
    "version": 1,
    "name": "涨停基因",
    "description": "选股日前 N 个交易日内至少一次收盘封板。多次命中只加一次。连板风控独立检查前 5 个交易日。",
    "needs": [
      "closes"
    ],
    "fields": [
      {
        "label": "启用",
        "default": true,
        "key": "enabled",
        "param": "limit_up_enabled"
      },
      {
        "label": "回看交易日",
        "default": 20,
        "min": 1,
        "max": 120,
        "key": "days",
        "param": "limit_up_days"
      },
      {
        "label": "排名加分",
        "default": 5,
        "min": 0,
        "max": 100,
        "key": "bonus",
        "param": "limit_up_bonus"
      },
      {
        "label": "必须满足",
        "default": false,
        "key": "required",
        "param": "limit_up_required"
      }
    ]
  },
  {
    "id": "ifind_fundamentals",
    "version": 1,
    "name": "iFinD 基本面",
    "description": "取最新定期报告的年初至报告期末数据。归母净利润和经营现金流净额均为正，且营收和归母净利润同比均不下降时，基本面支持买入。",
    "needs": [
      "ifind"
    ],
    "fields": [
      {
        "label": "启用",
        "default": false,
        "key": "enabled",
        "param": "ifind_enabled"
      },
      {
        "label": "排名加分",
        "default": 5,
        "min": 0,
        "max": 100,
        "key": "bonus",
        "param": "ifind_bonus"
      },
      {
        "label": "必须满足",
        "default": false,
        "key": "required",
        "param": "ifind_required"
      }
    ]
  }
];
    // END STITCH FACTORS
    for (const f of FACTORS) for (const item of f.fields) {
      const field = "params." + item.param;
      FIELD_META[field] = typeof item.default === "boolean" ? { kind: "boolean" }
        : { kind: "number", min: item.min, max: item.max, integer: true, step: 1 };
      const label = LABELS[field] = "factor_" + item.param;
      zh[label] = f.name + " · " + item.label;
      en[label] = f.id + " · " + item.key;
    }
    const ENTRY_GROUPS = [
      {
        id: "risk.tailFilter", fields: ["risk.minPosition", "risk.maxPullback"],
        intro: "排除冲高回落、现价偏低的股票。",
        help: ["日内位置 = (现价 − 最低价) ÷ (最高价 − 最低价) × 100%", "高点回落 = (最高价 − 现价) ÷ 最高价 × 100%"],
        rule: ([pos, drop]) => "位置 ≥ " + pos + "% 且回落 ≤ " + drop + "%",
      },
      {
        id: "risk.highFilter", fields: ["risk.maxBias5", "risk.maxBias20"],
        intro: "限制现价高出均线的幅度。",
        help: ["乖离 = (现价 ÷ 对应均线 − 1) × 100%", "填 0 关闭对应均线的限制。低于均线时不拦截。"],
        rule: ([five, twenty]) => {
          if (!five && !twenty) return "两项均为 0，本组不限制";
          const cap = (ma, limit) => ma + (limit ? " 乖离 ≤ " + limit + "%" : " 不限");
          return cap("MA5", five) + (five && twenty ? " 且 " : " · ") + cap("MA20", twenty);
        },
      },
      {
        id: "risk.weakFilter", fields: ["risk.weakScore"],
        intro: "仅在市场判定为弱势时提高分数线。",
        help: ["弱市门槛取常规和弱市最低基础分中的较高值。", "只看基础分，扩展因子加分不计入。"],
        rule: ([score], base) => "弱市基础分 ≥ " + Math.max(score, base) + " 分",
      },
    ];
    const ENTRY_FIELDS = new Set(ENTRY_GROUPS.flatMap(g => [g.id, ...g.fields]));
    for (const [key,[value,label,min,max]] of Object.entries(RISK_FIELDS)) {
      const id="risk."+key;
      FIELD_META[id]=typeof value==="boolean"?{kind:"boolean"}:{kind:"number",min,max,step:0.01};
      LABELS[id]="risk_"+key;
      zh[LABELS[id]]=ENTRY_FIELDS.has(id) ? label.split("（")[0] : label;
      en[LABELS[id]]=key;
    }
    Object.assign(en, {
      risk_tailFilter: "Late-session quality", risk_minPosition: "Min intraday position", risk_maxPullback: "Max pullback from high",
      risk_highFilter: "Price extension", risk_maxBias5: "Max MA5 bias", risk_maxBias20: "Max MA20 bias",
      risk_weakFilter: "Weak market", risk_weakScore: "Min base score in weak markets",
    });
    // Two independent thresholds share a 0–1 storage format. Both editors show percentages.
    for (const id of ["risk.minPosition", "params.min_close_pos"]) {
      Object.assign(FIELD_META[id], { max: 100, step: 0.01, scale: 100 });
    }
    Object.assign(FIELD_META["risk.slippageBps"], {max:5, step:0.0001, scale:0.01});
    zh.risk_slippageBps = "单边滑点（%）";
    en.risk_slippageBps = "Slippage per side (%)";
    const ALL_FIELDS = Object.keys(FIELD_META);

    const getPath = (value, path) => {
      let current = value;
      for (const key of path) {
        if (current === null || current === undefined) return undefined;
        current = current[key];
      }
      return current;
    };

    const DEFAULT_FIELD_VALUES = Object.fromEntries(ALL_FIELDS.map(field =>
      [field, getPath(DEFAULT_CONFIG, field.split("."))]));

    const toDraft = (value) => {
      const draft = {};
      for (const field of ALL_FIELDS) {
        let raw = getPath(value, field.split("."));
        if (raw === undefined || raw === null) raw = DEFAULT_FIELD_VALUES[field];
        const { kind, scale } = FIELD_META[field];
        const boolean = kind === "boolean";
        if (scale && raw != null) raw = Number((raw * scale).toPrecision(15));
        draft[field] = raw === undefined || raw === null ? "" : boolean ? Boolean(raw) : String(raw);
      }
      return draft;
    };

    const sameValue = (a, b) => JSON.stringify(a) === JSON.stringify(b);

    const fmtMoney = (value) => {
      const number = Number(value);
      if (!Number.isFinite(number)) return "—";
      if (number >= 1e8) return "¥" + (number / 1e8).toFixed(2) + " 亿";
      if (number >= 1e4) return "¥" + (number / 1e4).toFixed(1) + " 万";
      return "¥" + number.toLocaleString("zh-CN", { minimumFractionDigits:2, maximumFractionDigits:2 });
    };

    // BEGIN STITCH STYLES
    const CSS = "@import url('https://fonts.googleapis.com/css2?family=Noto+Sans+SC:wght@400;500;600;700&family=Red+Hat+Mono:wght@400;500;600;700&display=swap');\n.oh-page{--rise:#C62828;--on-rise:#FFFFFF;--rise-container:#FDECEC;--on-rise-container:#8E1111;--fall:#157A3D;--on-fall:#FFFFFF;--fall-container:#E8F5EE;--on-fall-container:#0B4F25;--warning:#A15C07;--on-warning:#FFFFFF;--warning-container:#FEF3C7;--on-warning-container:#6B3B04;--light-primary:#005C55;--light-on-primary:#FFFFFF;--light-primary-container:#0F766E;--light-on-primary-container:#A3FAEF;--light-secondary:#466460;--light-on-secondary:#FFFFFF;--light-secondary-container:#C5E6E1;--light-on-secondary-container:#4A6864;--light-tertiary:#7F4025;--light-on-tertiary:#FFFFFF;--light-tertiary-container:#9C573A;--light-on-tertiary-container:#FFE5DB;--light-error:#BA1A1A;--light-on-error:#FFFFFF;--light-error-container:#FFDAD6;--light-on-error-container:#93000A;--light-background:#F7FAF8;--light-on-background:#181C1C;--light-surface:#F7FAF8;--light-surface-dim:#D7DBD9;--light-surface-bright:#F7FAF8;--light-surface-container-lowest:#FFFFFF;--light-surface-container-low:#F1F4F3;--light-surface-container:#EBEFED;--light-surface-container-high:#E5E9E7;--light-surface-container-highest:#E0E3E1;--light-on-surface:#181C1C;--light-surface-variant:#D9E5E2;--light-on-surface-variant:#3E4947;--light-outline:#6E7977;--light-outline-variant:#BDC9C6;--light-inverse-surface:#2D3130;--light-inverse-on-surface:#EEF1F0;--light-inverse-primary:#80D5CB;--dark-primary:#80D5CB;--dark-on-primary:#003733;--dark-primary-container:#0F766E;--dark-on-primary-container:#A3FAEF;--dark-secondary:#ACCDC8;--dark-on-secondary:#173532;--dark-secondary-container:#304E4B;--dark-on-secondary-container:#9EBFBA;--dark-tertiary:#FFB598;--dark-on-tertiary:#552007;--dark-tertiary-container:#9C573A;--dark-on-tertiary-container:#FFE5DB;--dark-error:#FFB4AB;--dark-on-error:#690005;--dark-error-container:#93000A;--dark-on-error-container:#FFDAD6;--dark-background:#101414;--dark-on-background:#E0E3E1;--dark-surface:#101414;--dark-surface-dim:#101414;--dark-surface-bright:#363A39;--dark-surface-container-lowest:#0B0F0E;--dark-surface-container-low:#181C1C;--dark-surface-container:#1C2020;--dark-surface-container-high:#262B2A;--dark-surface-container-highest:#313635;--dark-on-surface:#E0E3E1;--dark-surface-variant:#3E4947;--dark-on-surface-variant:#BDC9C6;--dark-outline:#889391;--dark-outline-variant:#3E4947;--dark-inverse-surface:#E0E3E1;--dark-inverse-on-surface:#2D3130;--dark-inverse-primary:#006A63;--gutter-xs:4px;--gutter-sm:8px;--gutter-md:16px;--gutter-lg:24px;--gutter-xl:32px;--section:24px;--page-margin:24px;--radius-sm:4px;--radius-default:6px;--radius-md:8px;--radius-lg:12px;--radius-full:9999px;--font-display:\"Noto Sans SC\",sans-serif;--font-headline:\"Noto Sans SC\",sans-serif;--font-title:\"Noto Sans SC\",sans-serif;--font-body:\"Noto Sans SC\",sans-serif;--font-label:\"Noto Sans SC\",sans-serif;--font-mono:\"Red Hat Mono\",monospace;--display-md-size:28px;--display-md-line:36px;--display-md-tracking:-0.25px;--display-md-mobile-size:24px;--display-md-mobile-line:32px;--display-md-mobile-tracking:-0.2px;--headline-lg-size:22px;--headline-lg-line:30px;--headline-lg-tracking:0px;--headline-md-size:18px;--headline-md-line:26px;--headline-md-tracking:0px;--title-md-size:15px;--title-md-line:22px;--title-md-tracking:0px;--body-md-size:14px;--body-md-line:22px;--body-md-tracking:0px;--body-sm-size:12px;--body-sm-line:18px;--body-sm-tracking:0px;--label-lg-size:14px;--label-lg-line:20px;--label-lg-tracking:0px;--label-sm-size:12px;--label-sm-line:16px;--label-sm-tracking:0px;--mono-lg-size:22px;--mono-lg-line:28px;--mono-lg-tracking:-0.25px;--mono-md-size:14px;--mono-md-line:20px;--mono-md-tracking:0px;--mono-sm-size:12px;--mono-sm-line:16px;--mono-sm-tracking:0px;--duration-state-change:100ms;--duration-surface-enter:200ms;--duration-surface-exit:150ms;--easing-state-change:ease-out;--easing-surface-enter:cubic-bezier(0.2, 0, 0, 1);--easing-surface-exit:cubic-bezier(0.3, 0, 1, 1);}\n.oh-page{\n  --t-bg:var(--light-surface);\n  --t-card:var(--light-surface-container-lowest);\n  --t-card-subtle:var(--light-surface-container-low);\n  --t-control-bg:var(--light-surface-container-lowest);\n  --t-header-bg:var(--light-surface-container-lowest);\n  --t-track:var(--light-surface-container);\n  --t-track-hi:var(--light-surface-container-highest);\n  --t-surface-variant:var(--light-surface-variant);\n  --t-on-surface:var(--light-on-surface);\n  --t-on-surface-variant:var(--light-on-surface-variant);\n  --t-outline:var(--light-outline);\n  --t-outline-variant:var(--light-outline-variant);\n  --t-inverse-surface:var(--light-inverse-surface);\n  --t-inverse-on-surface:var(--light-inverse-on-surface);\n  --t-primary:var(--light-primary);\n  --t-on-primary:var(--light-on-primary);\n  --t-primary-container:var(--light-primary-container);\n  --t-secondary:var(--light-secondary);\n  --t-on-secondary:var(--light-on-secondary);\n  --t-secondary-container:var(--light-secondary-container);\n  --t-tertiary:var(--light-tertiary);\n  --t-on-tertiary:var(--light-on-tertiary);\n  --t-error:var(--light-error);\n  --t-error-container:var(--light-error-container);\n  --t-on-error-container:var(--light-on-error-container);\n  --t-rise:var(--rise);\n  --t-on-rise:var(--on-rise);\n  --t-rise-container:var(--rise-container);\n  --t-on-rise-container:var(--on-rise-container);\n  --t-fall:var(--fall);\n  --t-on-fall:var(--on-fall);\n  --t-fall-container:var(--fall-container);\n  --t-on-fall-container:var(--on-fall-container);\n  --t-warning:var(--warning);\n  --t-warning-container:var(--warning-container);\n  --t-on-warning-container:var(--on-warning-container);\n  --wb-border:color-mix(in srgb,var(--t-outline-variant) 58%,transparent);\n  --wb-border-strong:var(--t-outline-variant);\n  --wb-mint-soft:color-mix(in srgb,var(--t-primary) 9%,var(--t-card));\n  --wb-mint-border:color-mix(in srgb,var(--t-primary) 24%,transparent);\n  --wb-card-shadow:0 1px 2px color-mix(in srgb,var(--t-on-surface) 4%,transparent);\n  --wb-header-shadow:0 1px 4px color-mix(in srgb,var(--t-on-surface) 5%,transparent);\n  height:100%;min-height:0;overflow:auto;container-type:inline-size;\n  background:var(--t-bg);color:var(--t-on-surface);\n  font-family:var(--font-body);font-size:var(--body-md-size);line-height:var(--body-md-line);\n  box-sizing:border-box;color-scheme:light;position:relative;\n}\n.oh-page[data-theme=\"dark\"],\n.dark .oh-page[data-theme=\"auto\"],\n[data-theme=\"dark\"] .oh-page[data-theme=\"auto\"]{\n  --t-bg:var(--dark-surface);\n  --t-card:var(--dark-surface-container-low);\n  --t-card-subtle:var(--dark-surface-container);\n  --t-control-bg:var(--dark-surface-container-lowest);\n  --t-header-bg:var(--dark-surface-container-low);\n  --t-track:var(--dark-surface-container-high);\n  --t-track-hi:var(--dark-surface-container-highest);\n  --t-surface-variant:var(--dark-surface-variant);\n  --t-on-surface:var(--dark-on-surface);\n  --t-on-surface-variant:var(--dark-on-surface-variant);\n  --t-outline:var(--dark-outline);\n  --t-outline-variant:var(--dark-outline-variant);\n  --t-inverse-surface:var(--dark-inverse-surface);\n  --t-inverse-on-surface:var(--dark-inverse-on-surface);\n  --t-primary:var(--dark-primary);\n  --t-on-primary:var(--dark-on-primary);\n  --t-primary-container:var(--dark-primary-container);\n  --t-secondary:var(--dark-secondary);\n  --t-on-secondary:var(--dark-on-secondary);\n  --t-secondary-container:var(--dark-secondary-container);\n  --t-tertiary:var(--dark-tertiary);\n  --t-on-tertiary:var(--dark-on-tertiary);\n  --t-error:var(--dark-error);\n  --t-error-container:var(--dark-error-container);\n  --t-on-error-container:var(--dark-on-error-container);\n  --t-rise:color-mix(in srgb,var(--dark-error) 56%,var(--rise));\n  --t-on-rise:var(--on-rise);\n  --t-rise-container:color-mix(in srgb,var(--rise) 24%,var(--dark-surface-container-low));\n  --t-on-rise-container:var(--dark-error);\n  --t-fall:color-mix(in srgb,var(--dark-primary) 52%,var(--fall));\n  --t-on-fall:var(--on-fall);\n  --t-fall-container:color-mix(in srgb,var(--fall) 24%,var(--dark-surface-container-low));\n  --t-on-fall-container:color-mix(in srgb,var(--dark-on-primary-container) 74%,var(--fall));\n  --t-warning:color-mix(in srgb,var(--warning-container) 72%,var(--warning));\n  --t-warning-container:color-mix(in srgb,var(--warning) 28%,var(--dark-surface-container-low));\n  --t-on-warning-container:var(--warning-container);\n  --wb-border:color-mix(in srgb,var(--dark-outline-variant) 78%,transparent);\n  --wb-border-strong:var(--dark-outline);\n  --wb-mint-soft:color-mix(in srgb,var(--dark-primary) 13%,var(--dark-surface-container-low));\n  --wb-mint-border:color-mix(in srgb,var(--dark-primary) 34%,transparent);\n  --wb-card-shadow:0 1px 3px color-mix(in srgb,var(--dark-surface-container-lowest) 65%,transparent);\n  --wb-header-shadow:0 1px 6px color-mix(in srgb,var(--dark-surface-container-lowest) 70%,transparent);\n  color-scheme:dark;\n}\n@media(prefers-color-scheme:dark){\n  .oh-page[data-theme=\"auto\"]{\n    --t-bg:var(--dark-surface);\n    --t-card:var(--dark-surface-container-low);\n    --t-card-subtle:var(--dark-surface-container);\n    --t-control-bg:var(--dark-surface-container-lowest);\n    --t-header-bg:var(--dark-surface-container-low);\n    --t-track:var(--dark-surface-container-high);\n    --t-track-hi:var(--dark-surface-container-highest);\n    --t-surface-variant:var(--dark-surface-variant);\n    --t-on-surface:var(--dark-on-surface);\n    --t-on-surface-variant:var(--dark-on-surface-variant);\n    --t-outline:var(--dark-outline);\n    --t-outline-variant:var(--dark-outline-variant);\n    --t-inverse-surface:var(--dark-inverse-surface);\n    --t-inverse-on-surface:var(--dark-inverse-on-surface);\n    --t-primary:var(--dark-primary);\n    --t-on-primary:var(--dark-on-primary);\n    --t-primary-container:var(--dark-primary-container);\n    --t-secondary:var(--dark-secondary);\n    --t-on-secondary:var(--dark-on-secondary);\n    --t-secondary-container:var(--dark-secondary-container);\n    --t-tertiary:var(--dark-tertiary);\n    --t-on-tertiary:var(--dark-on-tertiary);\n    --t-error:var(--dark-error);\n    --t-error-container:var(--dark-error-container);\n    --t-on-error-container:var(--dark-on-error-container);\n    --t-rise:color-mix(in srgb,var(--dark-error) 56%,var(--rise));\n    --t-on-rise:var(--on-rise);\n    --t-rise-container:color-mix(in srgb,var(--rise) 24%,var(--dark-surface-container-low));\n    --t-on-rise-container:var(--dark-error);\n    --t-fall:color-mix(in srgb,var(--dark-primary) 52%,var(--fall));\n    --t-on-fall:var(--on-fall);\n    --t-fall-container:color-mix(in srgb,var(--fall) 24%,var(--dark-surface-container-low));\n    --t-on-fall-container:color-mix(in srgb,var(--dark-on-primary-container) 74%,var(--fall));\n    --t-warning:color-mix(in srgb,var(--warning-container) 72%,var(--warning));\n    --t-warning-container:color-mix(in srgb,var(--warning) 28%,var(--dark-surface-container-low));\n    --t-on-warning-container:var(--warning-container);\n    --wb-border:color-mix(in srgb,var(--dark-outline-variant) 78%,transparent);\n    --wb-border-strong:var(--dark-outline);\n    --wb-mint-soft:color-mix(in srgb,var(--dark-primary) 13%,var(--dark-surface-container-low));\n    --wb-mint-border:color-mix(in srgb,var(--dark-primary) 34%,transparent);\n    --wb-card-shadow:0 1px 3px color-mix(in srgb,var(--dark-surface-container-lowest) 65%,transparent);\n    --wb-header-shadow:0 1px 6px color-mix(in srgb,var(--dark-surface-container-lowest) 70%,transparent);\n    color-scheme:dark;\n  }\n}\n\n.oh-page *{box-sizing:border-box}\n.oh-page button,.oh-page input,.oh-page select{font:inherit}\n.oh-page button{cursor:pointer}\n.oh-page button:disabled{opacity:.46;cursor:not-allowed}\n.oh-page button:focus-visible,.oh-page input:focus-visible,.oh-page select:focus-visible,.wb-table tr:focus-visible,.wb-collapsible summary:focus-visible{outline:2px solid var(--t-primary);outline-offset:2px}\n.oh-page h1,.oh-page h2,.oh-page h3,.oh-page h4,.oh-page p{margin:0}\n.oh-page h1,.oh-page .oh-title{font-size:var(--headline-lg-size);line-height:var(--headline-lg-line);font-weight:700;letter-spacing:var(--display-md-tracking)}\n.oh-page h2{font-size:var(--headline-md-size);line-height:var(--headline-md-line);font-weight:600}\n.oh-page h3{font-size:var(--title-md-size);line-height:var(--title-md-line);font-weight:600}\n.wb-mono,.oh-page input[type=number],.oh-page input[type=date],.oh-page time,.oh-unit{font-family:var(--font-mono);font-variant-numeric:tabular-nums;font-feature-settings:'tnum';font-size:var(--mono-md-size);line-height:var(--mono-md-line)}\n.wb-small{font-size:var(--body-sm-size);line-height:var(--body-sm-line)}\n.wb-muted,.oh-sub,.oh-inline-note,.oh-field label{color:var(--t-on-surface-variant)}\n.wb-stack{display:flex;flex-direction:column;gap:var(--gutter-md);min-width:0}\n.wb-row{display:flex;align-items:center;gap:var(--gutter-sm);flex-wrap:wrap}\n.wb-between{display:flex;align-items:center;justify-content:space-between;gap:var(--gutter-md);flex-wrap:wrap}\n\n/* Sticky compact global bar + primary nav */\n/* The Host owns the macOS title strip and its collapsed-sidebar opener. */\n.wb-workbench{height:calc(100% - var(--dsh-frame-top-clearance,0px));margin-top:var(--dsh-frame-top-clearance,0px)}\n.wb-header-sticky{position:sticky;top:0;z-index:40;background:var(--t-header-bg);box-shadow:var(--wb-header-shadow)}\n.wb-sidebar-toggle{-webkit-app-region:no-drag;flex:none}\n.wb-global{background:var(--t-header-bg);border-bottom:1px solid var(--wb-border);padding:8px var(--page-margin)}\n.wb-global-inner{max-width:1220px;margin:auto;display:flex;align-items:center;justify-content:space-between;gap:var(--gutter-md);flex-wrap:wrap}\n.wb-workspace{max-width:300px;min-width:140px}\n.wb-global-status{padding:3px 10px;background:var(--t-card-subtle);border:1px solid var(--wb-border);border-radius:var(--radius-full)}\n.wb-global-status .wb-mono{font-size:var(--mono-sm-size)}\n.wb-global select{max-width:280px;min-height:32px;padding:4px 10px;font-size:var(--body-sm-size)}\n.wb-dot{display:inline-block;width:7px;height:7px;border-radius:var(--radius-full);background:var(--t-primary);flex-shrink:0}\n.wb-dot.warn{background:var(--t-warning)}\n.wb-dot.muted{background:var(--t-outline)}\n.wb-main-nav{background:var(--t-header-bg);border-bottom:1px solid var(--wb-border)}\n.wb-tabs{display:flex;gap:var(--gutter-lg);overflow-x:auto;scrollbar-width:thin;align-items:center}\n.wb-main-nav .wb-tabs{max-width:1220px;margin:auto;padding:0 var(--page-margin)}\n.wb-subtabs-bar{border-bottom:1px solid var(--wb-border);padding-bottom:0}\n.wb-tab{white-space:nowrap;flex-shrink:0;display:inline-flex;align-items:center;gap:6px;border:0;border-bottom:2px solid transparent;background:transparent;padding:10px 2px;color:var(--t-on-surface-variant);font-size:var(--label-lg-size)!important;font-weight:500;transition:color var(--duration-state-change) ease-out,border-color var(--duration-state-change) ease-out}\n.wb-tab[aria-selected=true]{color:var(--t-primary);border-bottom-color:var(--t-primary);font-weight:600}\n.wb-tab:hover{color:var(--t-primary)}\n\n/* Main content */\n.wb-main{max-width:1220px;width:100%;margin:auto;padding:20px var(--page-margin) 28px;display:flex;flex-direction:column;gap:20px}\n.wb-page-head{padding-bottom:2px}\n.wb-page-head p{margin-top:4px;font-size:var(--body-sm-size);line-height:var(--body-sm-line)}\n\n/* Cards & metrics */\n.wb-card{background:var(--t-card);border:1px solid var(--wb-border);border-radius:var(--radius-md);box-shadow:var(--wb-card-shadow);min-width:0;overflow:hidden}\n.wb-card-head{padding:14px var(--gutter-lg);border-bottom:1px solid var(--wb-border)}\n.wb-card-body{padding:18px var(--gutter-lg)}\n.wb-card-body:empty{display:none}\n.wb-metrics{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:var(--gutter-md)}\n.wb-metric{padding:16px 20px}\n.wb-metrics.compact .wb-metric{padding:12px 16px}\n.wb-metric-value{display:flex;align-items:baseline;gap:8px;flex-wrap:wrap;font-family:var(--font-mono);font-variant-numeric:tabular-nums;font-size:var(--mono-lg-size);line-height:var(--mono-lg-line);font-weight:600;margin:6px 0;letter-spacing:var(--mono-lg-tracking)}\n.wb-metric-subpct{font-size:var(--mono-sm-size);font-weight:500}\n.wb-rise{color:var(--t-rise)}\n.wb-fall{color:var(--t-fall)}\n\n/* Analytics stats strip (P&L / Valuations) */\n.wb-stats-strip{display:grid;grid-template-columns:repeat(auto-fit,minmax(145px,1fr));gap:10px;padding:12px 16px;background:var(--t-card);border:1px solid var(--wb-border);border-radius:var(--radius-md);box-shadow:var(--wb-card-shadow)}\n.wb-stat-cell{display:flex;flex-direction:column;gap:2px;min-width:0}\n.wb-stat-cell strong{font-family:var(--font-mono);font-size:15px;font-weight:600}\n\n/* Master-detail split for History */\n.wb-master-detail{display:grid;grid-template-columns:minmax(360px,43%) minmax(0,1fr);gap:var(--gutter-md);align-items:start}\n.wb-master-pane{position:sticky;top:104px}\n\n/* Buttons */\n.wb-button,.oh-btn{display:inline-flex;align-items:center;justify-content:center;gap:6px;padding:7px 14px;min-height:34px;border:1px solid var(--wb-border-strong);border-radius:var(--radius-default);background:var(--t-card);color:var(--t-on-surface);font-size:var(--label-lg-size)!important;line-height:var(--label-lg-line)!important;font-weight:500;white-space:nowrap;transition:background var(--duration-state-change) ease-out,border-color var(--duration-state-change) ease-out,color var(--duration-state-change) ease-out}\n.wb-button:hover:not(:disabled),.oh-btn:hover:not(:disabled){background:var(--t-card-subtle)}\n.wb-button.primary,.oh-btn.primary{background:var(--t-primary);border-color:var(--t-primary);color:var(--t-on-primary)}\n.wb-button.primary:hover:not(:disabled),.oh-btn.primary:hover:not(:disabled){background:color-mix(in srgb,var(--t-primary) 86%,var(--t-on-primary));border-color:color-mix(in srgb,var(--t-primary) 86%,var(--t-on-primary))}\n.wb-button.buy-confirm{background:var(--rise);border-color:var(--rise);color:var(--on-rise)}\n.wb-button.buy-confirm:hover:not(:disabled){background:var(--on-rise-container);border-color:var(--on-rise-container)}\n.wb-button.sell-confirm{background:var(--fall);border-color:var(--fall);color:var(--on-fall)}\n.wb-button.sell-confirm:hover:not(:disabled){background:var(--on-fall-container);border-color:var(--on-fall-container)}\n.wb-button.danger-quiet{border-color:color-mix(in srgb,var(--t-error) 40%,transparent);background:transparent;color:var(--t-error)}\n.wb-button.danger-quiet:hover:not(:disabled){background:var(--t-error-container);border-color:var(--t-error)}\n.wb-button.quiet{border-color:transparent;background:transparent;color:var(--t-primary);padding:4px 8px;min-height:30px}\n.wb-button.quiet:hover:not(:disabled){background:var(--wb-mint-soft)}\n.wb-button.sm{padding:4px 10px;min-height:28px;font-size:var(--label-sm-size)!important;line-height:var(--label-sm-line)!important}\n.wb-button.icon{padding:6px;min-width:32px;min-height:32px}\n.wb-button.active-pill{background:var(--wb-mint-soft);border-color:var(--wb-mint-border);color:var(--t-primary)}\n\n/* Semantic badges */\n.wb-badge{display:inline-flex;align-items:center;gap:5px;padding:3px 8px;border-radius:var(--radius-sm);background:var(--t-card-subtle);color:var(--t-on-surface-variant);font-size:var(--label-sm-size);line-height:var(--label-sm-line);font-weight:500;white-space:nowrap}\n.wb-badge.primary{background:var(--wb-mint-soft);color:var(--t-primary);border:1px solid var(--wb-mint-border)}\n.wb-badge.warning{background:var(--t-warning-container);color:var(--t-on-warning-container)}\n.wb-badge.danger{background:var(--t-error-container);color:var(--t-on-error-container)}\n.wb-badge.buy{background:var(--t-rise-container);color:var(--t-on-rise-container)}\n.wb-badge.sell{background:var(--t-fall-container);color:var(--t-on-fall-container)}\n.wb-badge.account{border-radius:var(--radius-full);background:var(--t-card-subtle);border:1px solid var(--wb-border-strong);color:var(--t-on-surface-variant);padding:3px 10px}\n.wb-badge.plan{padding:1px 6px;font-size:11px;line-height:16px;background:var(--wb-mint-soft);color:var(--t-primary);border:1px solid var(--wb-mint-border)}\n.wb-badge.neutral{background:var(--t-track);color:var(--t-on-surface-variant)}\n.wb-badge.gap-high{--gap-dot:light-dark(#dc2626,#ff7474);background:light-dark(#fee2e2,#501d24);color:light-dark(#a41515,#ffb4b4)}\n.wb-badge.gap-medium{--gap-dot:light-dark(#eab308,#facc15);background:light-dark(#fef3af,#443807);color:light-dark(#725400,#ffe568)}\n.wb-badge.gap-low{--gap-dot:light-dark(#16a34a,#4ade80);background:light-dark(#dcfce7,#123b26);color:light-dark(#106534,#86efac)}\n.wb-badge:is(.gap-high,.gap-medium,.gap-low)::before{content:\"\";width:7px;height:7px;border-radius:50%;background:var(--gap-dot)}\n\n/* Notices */\n.wb-notice{padding:10px 14px;border:1px solid var(--wb-border);border-radius:var(--radius-md);background:var(--t-warning-container);color:var(--t-on-warning-container);font-size:var(--body-sm-size);line-height:var(--body-sm-line)}\n.wb-notice.error{background:var(--t-error-container);color:var(--t-on-error-container);border-color:color-mix(in srgb,var(--t-error) 32%,transparent)}\n.wb-notice.info{background:var(--t-card-subtle);color:var(--t-on-surface-variant)}\n.wb-notice.ok{background:var(--wb-mint-soft);color:var(--t-primary);border-color:var(--wb-mint-border)}\n\n/* Grids & Stage */\n.wb-two-column{display:grid;grid-template-columns:minmax(0,2fr) minmax(290px,1fr);gap:20px;align-items:start}\n.wb-two-equal{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:var(--gutter-md)}\n.wb-stage{display:flex;gap:4px;padding:3px;background:var(--t-track);border-radius:var(--radius-full);max-width:max-content;overflow:auto;border:1px solid var(--wb-border)}\n.wb-stage button{padding:6px 14px;border:0;background:transparent;color:var(--t-on-surface-variant);border-radius:var(--radius-full);white-space:nowrap;font-size:var(--label-sm-size);font-weight:500;transition:background var(--duration-state-change) ease-out,color var(--duration-state-change) ease-out}\n.wb-stage button[aria-selected=true]{background:var(--t-primary);color:var(--t-on-primary)}\n\n/* Today tasks & Quick positions strip */\n.wb-task{padding:12px 0;border-bottom:1px solid var(--wb-border);display:flex;justify-content:space-between;gap:var(--gutter-md);align-items:center}\n.wb-task:first-child{padding-top:0}\n.wb-task:last-child{border-bottom:0;padding-bottom:0}\n.wb-task-copy{display:flex;gap:12px;align-items:start}\n.wb-task-number{width:28px;height:28px;border-radius:var(--radius-default);background:var(--t-card-subtle);color:var(--t-primary);display:grid;place-items:center;flex-shrink:0;font-family:var(--font-mono);font-size:var(--mono-sm-size);font-weight:600}\n.wb-task.top-priority .wb-task-number{background:var(--wb-mint-soft);border:1px solid var(--wb-mint-border)}\n.wb-task p{margin-top:2px}\n.wb-quick-pos{display:flex;align-items:center;justify-content:space-between;gap:var(--gutter-md);flex-wrap:wrap;padding:10px 14px;background:var(--t-card-subtle);border:1px solid var(--wb-border);border-radius:var(--radius-default)}\n\n/* Risk rail & cash buffer meter */\n.wb-risk-item{padding:12px 0;border-bottom:1px solid var(--wb-border)}\n.wb-risk-item:first-child{padding-top:0}\n.wb-risk-item:last-child{border-bottom:0;padding-bottom:0}\n.wb-risk-item p{margin-top:4px}\n.wb-meter{position:relative;height:8px;border-radius:var(--radius-full);background:var(--t-track);margin-top:8px;overflow:visible}\n.wb-meter-fill{height:100%;border-radius:var(--radius-full);background:var(--t-primary);transition:width var(--duration-surface-enter) ease-out}\n.wb-meter-fill.warn{background:var(--t-warning)}\n.wb-meter-mark{position:absolute;top:-3px;bottom:-3px;width:2px;background:var(--t-on-surface-variant);border-radius:1px}\n.wb-gaps-details summary{cursor:pointer;color:var(--t-primary);font-size:var(--body-sm-size);font-weight:500;margin-top:4px}\n.wb-gaps-details p{margin-top:4px}\n\n/* Top 3 Picks & 8-Step Dot Matrix */\n.wb-picks{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:var(--gutter-md)}\n.wb-pick{padding:16px;border:1px solid var(--wb-border);border-radius:var(--radius-default);background:var(--t-card);display:flex;flex-direction:column;transition:border-color var(--duration-state-change) ease-out,box-shadow var(--duration-state-change) ease-out}\n.wb-pick:hover{border-color:var(--wb-mint-border);box-shadow:0 2px 8px color-mix(in srgb,var(--t-primary) 10%,transparent)}\n.wb-pick .wb-price{font-size:20px;line-height:26px;font-weight:600}\n.wb-pick-score{color:var(--t-primary);font-size:20px;line-height:24px;font-weight:700}\n.wb-pick-score small{font-size:11px;font-weight:500;color:var(--t-on-surface-variant);margin-left:2px}\n.wb-pick .wb-row{margin-top:8px}\n.wb-pick-actions{display:grid;grid-template-columns:auto 1fr;gap:8px;margin-top:auto;padding-top:14px}\n.wb-pick-actions .wb-button{width:100%}\n.wb-rank-tag{display:inline-flex;align-items:center;justify-content:center;min-width:22px;height:20px;padding:0 5px;border-radius:var(--radius-sm);background:var(--wb-mint-soft);color:var(--t-primary);font-family:var(--font-mono);font-size:11px;font-weight:600}\n\n.wb-step-dots{display:inline-flex;align-items:center;gap:3px;vertical-align:middle}\n.wb-step-dot{width:7px;height:7px;border-radius:2px;background:var(--t-track-hi);display:inline-block}\n.wb-pick .wb-step-dot{width:6px;height:6px}\n.wb-step-dot.pass{background:var(--t-primary)}\n.wb-step-dot.fail{background:var(--t-error)}\n.wb-step-dot.na{background:color-mix(in srgb,var(--t-warning) 62%,var(--t-card))}\n\n/* Empty states */\n.wb-empty{padding:var(--gutter-xl);text-align:center;display:flex;flex-direction:column;align-items:center;gap:var(--gutter-md);color:var(--t-on-surface-variant)}\n.wb-empty h2{color:var(--t-on-surface)}\n.wb-empty-symbol{display:grid;place-items:center;width:44px;height:44px;border-radius:var(--radius-full);background:var(--t-surface-variant);color:var(--t-primary);font-size:var(--headline-lg-size)}\n\n/* Tables */\n.wb-table-wrap{overflow:auto}\n.wb-table{width:100%;border-collapse:collapse;white-space:nowrap;text-align:left}\n.wb-table th{background:var(--t-card-subtle);font-size:var(--label-sm-size);line-height:var(--label-sm-line);font-weight:500;color:var(--t-on-surface-variant)}\n.wb-table th,.wb-table td{padding:11px 14px;border-bottom:1px solid var(--wb-border)}\n.wb-table.dense th,.wb-table.dense td{padding:10px 10px}\n.wb-table tbody tr:last-child td{border-bottom:0}\n.wb-table tbody tr:hover{background:color-mix(in srgb,var(--t-card-subtle) 70%,var(--t-card))}\n.wb-factor-text{max-width:280px;white-space:normal;overflow-wrap:anywhere}\n.wb-ifind-list .wb-table.dense :is(th,td){padding-inline:5px}\n.wb-ifind-list .wb-table td:last-child .wb-button{display:flex;margin:auto;padding-inline:3px}\n.wb-ifind-list summary{cursor:pointer;padding-top:6px}\n.wb-table td.numeric,.wb-table th.numeric{text-align:right}\n.wb-table .numeric{font-family:var(--font-mono);font-size:var(--mono-md-size);font-variant-numeric:tabular-nums}\n.wb-table td small{display:block;font-size:var(--body-sm-size);line-height:var(--body-sm-line);color:var(--t-on-surface-variant);margin-top:2px}\n.wb-table .clickable{cursor:pointer}\n.wb-table tbody tr.selected{background:var(--wb-mint-soft);box-shadow:inset 3px 0 0 var(--t-primary)}\n.wb-table input[type=checkbox]{accent-color:var(--t-primary);width:15px;height:15px}\n.wb-range-controls,.wb-range-note{padding:0 var(--gutter-lg)}\n.wb-range-controls{border-bottom:1px solid var(--wb-border);gap:6px}\n.wb-range-baseline,.wb-range-samples{display:flex;align-items:center;justify-content:flex-end;gap:10px}\n.wb-range-baseline .wb-mono{font-size:var(--headline-md-size);font-weight:600}\n.wb-range-audit .wb-table :is(th,td):first-child{padding-left:var(--gutter-lg)}\n.wb-range-audit .wb-table :is(th,td):last-child{padding-right:var(--gutter-lg)}\n.wb-range-track{display:block;height:6px;width:clamp(50px,9cqi,116px);background:var(--t-track);border-radius:var(--radius-full)}\n.wb-range-count{min-width:3ch}\n.wb-range-track span{display:block;height:100%;border-radius:inherit;background:var(--t-primary);min-width:2px}\n.wb-range-note{display:grid;gap:3px;padding-block:12px;border-top:1px solid var(--wb-border)}\n.wb-range-mobile-label{display:none}\n@container(max-width:840px){\n  .wb-range-controls,.wb-range-note{padding-inline:var(--gutter-md)}\n  .wb-range-controls{padding-block:3px 9px}\n  .wb-range-track{display:none}\n  .wb-range-audit .wb-table.dense :is(th,td){padding-inline:7px}\n}\n@container(max-width:700px){\n  .wb-range-controls .wb-tabs{width:100%;justify-content:space-between;gap:6px;flex-wrap:wrap}\n  .wb-range-audit .wb-table,.wb-range-audit tbody{display:block}\n  .wb-range-audit thead{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}\n  .wb-range-audit tbody tr{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));padding:12px var(--gutter-md);gap:9px;border-top:1px solid var(--wb-border)}\n  .wb-range-audit tbody tr:first-child{border:0}\n  .wb-range-audit .wb-table.dense td{padding:0;text-align:left;white-space:normal;border:0}\n  .wb-range-audit .wb-table.dense td:first-child{grid-column:1/-1}\n  .wb-range-mobile-label{display:block;font-family:var(--font-body);margin-bottom:2px;letter-spacing:-.03em}\n  .wb-range-audit .wb-range-samples{justify-content:flex-start}\n  .wb-range-track{display:block;width:48%;margin:0}\n  .wb-range-count{min-width:0}\n}\n.wb-sort-btn{display:inline-flex;align-items:center;gap:4px;border:0;background:transparent;padding:0;color:inherit;font:inherit;cursor:pointer}\n.wb-sort-btn:hover{color:var(--t-primary)}\n.wb-sort-btn.active{color:var(--t-primary);font-weight:600}\n\n/* Inputs & controls */\n.wb-input,.oh-control input,.oh-control select,.wb-global select{min-height:34px;min-width:0;border:1px solid var(--wb-border-strong);border-radius:var(--radius-sm);padding:6px 10px;background:var(--t-control-bg);color:var(--t-on-surface);transition:border-color var(--duration-state-change) ease-out}\n.wb-input:hover,.oh-control input:hover,.oh-control select:hover{border-color:var(--t-outline)}\n.wb-input[type=search]{width:240px;max-width:100%}\n.wb-input[type=date]{max-width:150px}\n.wb-controls{padding:12px var(--gutter-lg);border-bottom:1px solid var(--wb-border)}\n.wb-watch-tabs{padding-inline:var(--gutter-lg)}\n.wb-watch-info{background:var(--t-card-subtle);line-height:1.7}\n.wb-watch-info strong{color:var(--t-primary)}\n.wb-watch-list{list-style:none;padding:0;margin:0}\n.wb-watch-list li{display:grid;grid-template-columns:minmax(155px,1fr) 3fr minmax(215px,1.2fr);gap:18px;align-items:center;padding:16px var(--gutter-lg)}\n.wb-watch-list li+li{border-top:1px solid var(--wb-border)}\n.wb-watch-name,.wb-watch-list dl>div,.wb-watch-gaps{display:grid;gap:4px;min-width:0}\n.wb-watch-list dl{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:8px;margin:0}\n.wb-watch-list dd{margin:0;font-size:var(--mono-md-size)}\n.wb-watch-list dt,.wb-watch-gap,.wb-watch-name small{font-size:var(--body-sm-size)}\n.wb-watch-gaps{border-left:2px solid var(--t-warning);padding-left:14px}\n.wb-watch-gap strong{color:var(--t-warning)}\n@container(max-width:920px){\n  .wb-watch-list li{grid-template-columns:1fr auto;gap:12px}\n  .wb-watch-list dl{grid-row:2;grid-column:1/-1}\n}\n@container(max-width:620px){\n  .wb-watch-tabs,.wb-watch .wb-controls,.wb-watch-list li{padding-inline:var(--gutter-md)}\n  .wb-watch-tabs .wb-tabs{gap:12px}\n  .wb-watch-list li{grid-template-columns:minmax(0,1fr)}\n  .wb-watch-name{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap}\n  .wb-watch-list dl{grid-template-columns:repeat(3,minmax(0,1fr))}\n  .wb-watch .wb-controls>.wb-row{width:100%}\n  .wb-watch .wb-input[type=search]{width:100%}\n}\n\n/* Allocation bar & legend */\n.wb-allocation{display:flex;width:100%;height:30px;overflow:hidden;border-radius:var(--radius-default);background:var(--t-track);gap:1px}\n.wb-allocation span{display:flex;align-items:center;justify-content:center;overflow:hidden;white-space:nowrap;font-family:var(--font-mono);font-size:var(--mono-sm-size);padding:0 6px}\n.wb-allocation .slot-0{background:var(--t-primary);color:var(--t-on-primary)}\n.wb-allocation .slot-1{background:var(--t-primary-container);color:var(--light-on-primary)}\n.wb-allocation .slot-2{background:var(--t-secondary);color:var(--t-on-secondary)}\n.wb-allocation .slot-3{background:var(--t-tertiary);color:var(--t-on-tertiary)}\n.wb-allocation .slot-4{background:var(--t-secondary-container);color:var(--t-primary)}\n.wb-alloc-dot{display:inline-block;width:9px;height:9px;border-radius:2px;vertical-align:middle}\n.wb-alloc-dot.slot-0{background:var(--t-primary)}\n.wb-alloc-dot.slot-1{background:var(--t-primary-container)}\n.wb-alloc-dot.slot-2{background:var(--t-secondary)}\n.wb-alloc-dot.slot-3{background:var(--t-tertiary)}\n.wb-alloc-dot.slot-4{background:var(--t-secondary-container)}\n.wb-alloc-dot.cash{background:var(--t-track-hi);border:1px solid var(--wb-border-strong)}\n\n/* 建仓计划首屏保留批次决策和阻断信息，明细按工作区宽度重排。 */\n.oh-page .wb-plan-page,.wb-plan{gap:12px}\n.wb-plan-picker{display:flex;align-items:center;gap:10px;max-width:100%;min-width:0}\n.wb-plan-picker .wb-input{font-size:var(--body-sm-size);font-variant-numeric:tabular-nums;max-width:100%}\n.wb-plan-page details summary{cursor:pointer}\n.wb-plan-page .wb-notice.info{padding-block:7px}\n.wb-plan{--plan-pad:20px}\n.wb-plan .wb-plan-overview .wb-card-head{border:0;padding:16px var(--plan-pad) 10px;gap:4px 16px}\n.wb-plan-totals,.wb-plan-facts{margin:0;display:grid;gap:12px 16px;grid-template-columns:repeat(4,minmax(0,1fr))}\n.wb-plan-totals{padding:4px var(--plan-pad) 18px}\n.wb-plan-facts{grid-template-columns:repeat(auto-fit,minmax(min(145px,100%),1fr))}\n.wb-plan :is(dd,dt){overflow-wrap:anywhere}\n.wb-plan dd{margin:4px 0 0}\n.wb-plan-totals dd{font-size:clamp(16px,2.2cqw,21px);font-weight:600;line-height:1.4;letter-spacing:var(--mono-lg-tracking)}\n.wb-plan-totals>div:first-child dd,.wb-plan-shares{color:var(--t-primary)}\n.wb-plan-shares{font-size:16px}\n.wb-plan-table{border-top:1px solid var(--wb-border)}\n.wb-plan-table .wb-table{table-layout:fixed;white-space:normal;overflow-wrap:anywhere}\n.wb-plan-table .wb-table.dense :is(th,td){padding:11px 8px}\n.wb-plan-table .wb-table.dense th{font:500 var(--label-sm-size)/var(--label-sm-line) var(--font-body);padding-block:9px}\n.wb-plan-table .wb-table.dense :is(th,td):first-child{padding-left:var(--plan-pad);width:17%}\n.wb-plan-table .wb-table.dense :is(th,td):nth-child(2){width:13%}\n.wb-plan-table .wb-table.dense :is(th,td):last-child{text-align:right;width:20%;padding-right:var(--plan-pad)}\n.wb-plan-table .wb-badge{white-space:normal;text-align:left}\n.wb-plan-table small,.wb-plan-skips small{display:block;color:var(--t-on-surface-variant);font-size:var(--body-sm-size);line-height:var(--body-sm-line)}\n.wb-plan-note{border-top:1px solid var(--wb-border);display:flex;justify-content:space-between;flex-wrap:wrap;gap:6px 16px;padding:10px var(--plan-pad)}\n.wb-plan-counts,.wb-plan-skips{list-style:none;margin:0;padding:0}\n.wb-plan-counts{padding:0 var(--plan-pad) 12px}\n.wb-plan-counts li{display:grid;grid-template-columns:minmax(148px,23%) 1fr 56px;align-items:center;gap:12px;padding:7px 0}\n.wb-plan-counts strong{text-align:right;font-weight:500;font-variant-numeric:tabular-nums}\n.wb-plan-track,.wb-plan-track span{display:block;height:7px;border-radius:var(--radius-sm);background:var(--t-track)}\n.wb-plan-track span{background:var(--t-primary)}\n.wb-plan-fold+.wb-plan-fold{border-top:1px solid var(--wb-border)}\n.wb-plan-fold summary{display:grid;grid-template-columns:minmax(max-content,1fr) auto auto;align-items:center;gap:12px;padding:12px var(--plan-pad)}\n.wb-plan-fold summary:focus-visible{outline-offset:-3px}\n.wb-plan-fold summary:hover,.wb-plan-fold[open] summary{background:var(--t-card-subtle)}\n.wb-plan-fold summary strong{font-weight:600}\n.wb-plan-fold summary .wb-small{text-align:right;overflow-wrap:anywhere}\n.wb-plan-fold .wb-collapsible-caret{font-size:18px;transform:rotate(90deg)}\n.wb-plan-fold[open] .wb-collapsible-caret{transform:rotate(-90deg)}\n.wb-plan-content,.wb-plan-section,.wb-plan-allocation{display:flex;flex-direction:column;gap:12px}\n.wb-plan-content{padding:14px var(--plan-pad) 16px}\n.wb-plan-section,.wb-plan-allocation{border-top:1px solid var(--wb-border);padding-top:12px}\n.wb-plan-allocation .wb-allocation{height:10px;gap:0}\n.wb-plan-allocation .wb-allocation span{padding:0}\n.wb-plan-allocation .wb-row{column-gap:20px}\n.wb-plan-skips li{display:grid;grid-template-columns:128px 1fr;align-items:center;gap:12px;padding:8px 0;overflow-wrap:anywhere}\n.wb-plan-skips li+li{border-top:1px solid var(--wb-border)}\n@container(max-width:840px){\n  .wb-plan{--plan-pad:14px}\n  .wb-plan-table .wb-table.dense :is(th,td){padding-inline:5px}\n  .wb-plan-table .wb-table.dense :is(th,td):last-child{width:19%}\n}\n@container(max-width:720px){\n  .wb-plan-totals,.wb-plan-facts{grid-template-columns:repeat(2,minmax(0,1fr))}\n  .wb-plan-picker{flex-wrap:wrap;gap:4px 10px}\n  .wb-plan-picker .wb-input{min-height:40px}\n  .wb-plan-table :is(.wb-table,tbody){display:block}\n  .wb-plan-table thead{display:none}\n  .wb-plan-table tr{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));align-items:center;gap:12px;padding:14px var(--plan-pad)}\n  .wb-plan-table tr+tr{border-top:1px solid var(--wb-border)}\n  .wb-plan-table .wb-table.dense tr td:nth-child(n){padding:0;text-align:left;width:auto;border:0}\n  .wb-plan-table tr td:nth-child(3){grid-area:1/2}\n  .wb-plan-table td:not(:first-child)::before{display:block;content:attr(data-label);font:400 var(--body-sm-size)/var(--body-sm-line) var(--font-body);color:var(--t-on-surface-variant);margin-bottom:2px}\n  .wb-plan-table .wb-button{min-height:40px;white-space:normal}\n  .wb-plan-skips li{grid-template-columns:88px minmax(0,1fr);font-size:var(--body-sm-size)}\n  .wb-plan-counts li{grid-template-columns:minmax(118px,44%) 1fr 38px;gap:8px;font-size:var(--body-sm-size)}\n}\n\n/* Timeline */\n.wb-timeline{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:var(--gutter-md)}\n.wb-timeline li{padding:14px var(--gutter-md);border-left:3px solid var(--t-primary);border-radius:0 var(--radius-default) var(--radius-default) 0;background:var(--t-card-subtle)}\n.wb-timeline p{margin-top:6px}\n\n/* Modals & Drawers */\n.wb-overlay{position:fixed;inset:0;z-index:1000;background:color-mix(in srgb,var(--light-inverse-surface) 52%,transparent);display:flex;align-items:center;justify-content:center;padding:var(--gutter-lg)}\n.wb-modal{width:min(640px,100%);max-height:calc(100dvh - 48px);display:flex;flex-direction:column;overflow:hidden;background:var(--t-card);border:1px solid var(--wb-border-strong);border-radius:var(--radius-lg);box-shadow:0 12px 36px color-mix(in srgb,var(--light-inverse-surface) 28%,transparent);animation:wb-enter var(--duration-surface-enter) var(--easing-surface-enter)}\n.wb-modal.wide{width:min(1040px,100%)}\n.wb-modal.drawer{width:min(640px,100%);height:100dvh;max-height:100dvh;margin-left:auto;border-radius:var(--radius-lg) 0 0 var(--radius-lg);animation:wb-drawer-enter var(--duration-surface-enter) var(--easing-surface-enter)}\n.wb-overlay:has(.drawer){padding:0}\n.wb-modal-head{padding:14px var(--gutter-lg);border-bottom:1px solid var(--wb-border);background:var(--t-card);flex-shrink:0}\n.wb-modal-body{padding:18px var(--gutter-lg);display:flex;flex-direction:column;gap:var(--gutter-md);overflow:auto;flex:1;min-height:0}\n.wb-modal-foot{padding:12px var(--gutter-lg);border-top:1px solid var(--wb-border);background:var(--t-card);flex-shrink:0}\n\n/* Order dialog */\n.wb-order-stage{display:flex;gap:12px;flex-wrap:wrap;padding-bottom:12px;border-bottom:1px solid var(--wb-border);font-size:var(--body-sm-size)}\n.wb-order-stage span{display:inline-flex;align-items:center;gap:4px;color:var(--t-on-surface-variant)}\n.wb-order-stage span.done{color:var(--t-primary)}\n.wb-order-stage span.active{color:var(--t-primary);font-weight:600}\n.wb-review-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}\n.wb-review-grid dt{color:var(--t-on-surface-variant);font-size:var(--body-sm-size)}\n.wb-review-grid dd{margin:3px 0 0;overflow-wrap:anywhere}\n.wb-review-grid dl{margin:0;padding:10px 12px;background:var(--t-card-subtle);border:1px solid var(--wb-border);border-radius:var(--radius-default)}\n.wb-lot-bar{display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin-top:6px}\n.wb-estimate{padding:10px 12px;border-radius:var(--radius-default);background:var(--t-card-subtle);border:1px solid var(--wb-border);display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap}\n\n/* Eight-step breakdown */\n.wb-step{border:1px solid var(--wb-border);border-radius:var(--radius-default);padding:10px 14px}\n.wb-step p{margin-top:6px}\n.wb-score-track{height:4px;border-radius:var(--radius-full);background:var(--t-track);margin-top:6px;overflow:hidden}\n.wb-score-track span{display:block;height:100%;background:var(--t-primary);border-radius:var(--radius-full)}\n.wb-score-track.fail span{background:var(--t-error)}\n\n/* Interactive Charts & Volume sub-panel */\n.wb-chart-box{display:flex;flex-direction:column;gap:8px}\n.wb-chart-legend{display:flex;align-items:center;gap:14px;flex-wrap:wrap;font-size:var(--body-sm-size);color:var(--t-on-surface-variant)}\n.wb-legend-item{display:inline-flex;align-items:center;gap:5px}\n.wb-swatch{display:inline-block;width:12px;height:2px;border-radius:1px}\n.wb-swatch.box{width:8px;height:8px;border-radius:2px}\n.wb-swatch.up{background:var(--t-rise-container);border:1.5px solid var(--t-rise)}\n.wb-swatch.down{background:var(--t-fall)}\n.wb-swatch.primary{background:var(--t-primary)}\n.wb-swatch.ma5{background:var(--t-warning)}\n.wb-swatch.ma10{background:var(--t-primary)}\n.wb-swatch.ma20{background:var(--t-tertiary)}\n.wb-chart-readout{display:flex;align-items:center;gap:10px;flex-wrap:wrap;padding:6px 10px;border-radius:var(--radius-sm);background:var(--t-card-subtle);border:1px solid var(--wb-border);font-family:var(--font-mono);font-size:var(--mono-sm-size);line-height:18px;color:var(--t-on-surface)}\n.wb-chart-readout span{white-space:nowrap}\n.wb-chart{width:100%;height:auto;display:block;background:var(--t-card);cursor:crosshair;user-select:none}\n.wb-chart text{font-family:var(--font-mono);font-size:11px;fill:var(--t-on-surface-variant)}\n.wb-chart-grid{stroke:var(--wb-border);stroke-width:1}\n.wb-chart-line{fill:none;stroke:var(--t-primary);stroke-width:2;stroke-linejoin:round;stroke-linecap:round}\n.wb-chart-area{fill:color-mix(in srgb,var(--t-primary) 9%,transparent);stroke:none}\n.wb-chart-average{fill:none;stroke:var(--t-warning);stroke-width:1.5}\n.wb-chart-ma10{fill:none;stroke:var(--t-primary);stroke-width:1.4}\n.wb-chart-ma20{fill:none;stroke:var(--t-tertiary);stroke-width:1.4}\n.wb-chart-up{stroke:var(--t-rise);fill:var(--t-rise-container);stroke-width:1.2}\n.wb-chart-down{stroke:var(--t-fall);fill:var(--t-fall);stroke-width:1.2}\n.wb-vol-up{fill:color-mix(in srgb,var(--t-rise) 65%,transparent)}\n.wb-vol-down{fill:color-mix(in srgb,var(--t-fall) 65%,transparent)}\n.wb-vol-neutral{fill:color-mix(in srgb,var(--t-primary) 45%,transparent)}\n.wb-chart-gap{stroke:var(--t-outline);stroke-dasharray:4 4;stroke-width:1}\n.wb-chart-ref{stroke:var(--t-outline);stroke-dasharray:3 3;stroke-width:1;opacity:.65}\n.wb-chart-cross{stroke:var(--t-primary);stroke-dasharray:3 3;stroke-width:1;opacity:.75;pointer-events:none}\n.wb-chart-active{fill:var(--t-card);stroke:var(--t-primary);stroke-width:2;pointer-events:none}\n\n.wb-pagination{padding:12px var(--gutter-md);display:flex;justify-content:flex-end;align-items:center;gap:var(--gutter-md);border-top:1px solid var(--wb-border)}\n\n/* Settings categories, form and shared save bar. */\n.wb-settings{display:flex;flex-direction:column;gap:var(--gutter-md);padding-bottom:var(--gutter-xl)}\n.oh-settings-layout{display:grid;grid-template-columns:220px minmax(0,1fr);align-items:start;gap:var(--gutter-lg);min-width:0}\n.oh-settings-nav{position:sticky;top:112px;min-width:0;padding:8px;background:var(--t-card);border:1px solid var(--wb-border);border-radius:var(--radius-md);box-shadow:var(--wb-card-shadow)}\n.oh-settings-nav-title{padding:8px 12px 10px;font-weight:600}\n.oh-settings-tabs{display:flex;flex-direction:column;gap:3px;min-width:0}\n.oh-settings-tabs .oh-settings-tab{width:100%;justify-content:flex-start;gap:10px;padding:10px 12px;min-height:40px;color:var(--t-on-surface-variant);text-align:left}\n.oh-settings-tabs .oh-settings-tab[aria-selected=true]{background:var(--wb-mint-soft);color:var(--t-primary);font-weight:600}\n.oh-settings-tab-number{font-size:var(--mono-sm-size);opacity:.65}\n.oh-settings-tab-label{flex:1;min-width:0}\n.oh-settings-tab-state{display:inline-flex;align-items:center;justify-content:center;min-width:20px;height:20px;padding:0 5px;border-radius:var(--radius-full);background:var(--t-warning-container);color:var(--t-on-warning-container);font-size:var(--label-sm-size);font-variant-numeric:tabular-nums}\n.oh-settings-tab.invalid .oh-settings-tab-state{background:var(--t-error-container);color:var(--t-on-error-container)}\n.oh-settings-nav-help{margin:10px 12px 4px;padding-top:12px;border-top:1px solid var(--wb-border);line-height:var(--body-sm-line)}\n.oh-settings-content{display:flex;flex-direction:column;gap:var(--gutter-md);min-width:0;container-type:inline-size}\n.oh-settings-panel{min-width:0;scroll-margin-top:112px}\n.oh-settings-content .wb-savebar{padding:12px 16px}\n@container(max-width:960px){\n  .oh-settings-layout{grid-template-columns:minmax(0,1fr);gap:var(--gutter-md)}\n  .oh-settings-nav{position:static;overflow:hidden}\n  .oh-settings-nav-title,.oh-settings-nav-help{display:none}\n  .oh-settings-tabs{flex-direction:row;overflow-x:auto;scrollbar-width:thin;padding:2px;scroll-padding-inline:2px}\n  .oh-settings-tabs .oh-settings-tab{width:auto;flex:none}\n}\n@container(max-width:620px){\n  .oh-settings-content .wb-savebar{align-items:stretch;gap:10px}\n  .oh-settings-content .wb-savebar>.wb-row{width:100%;display:grid;grid-template-columns:repeat(3,minmax(0,1fr))}\n  .oh-settings-content .wb-savebar .wb-button{padding:7px 4px;font-size:var(--label-sm-size)!important}\n}\n.wb-collapsible summary{list-style:none;cursor:pointer;user-select:none}\n.wb-collapsible summary::-webkit-details-marker{display:none}\n.wb-collapsible-caret{display:inline-block;transition:transform var(--duration-state-change) ease-out;color:var(--t-on-surface-variant);font-family:var(--font-mono)}\n.wb-collapsible[open] .wb-collapsible-caret{transform:rotate(90deg)}\n.wb-fields,.oh-fields{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px var(--gutter-md)}\n.oh-field{display:flex;flex-direction:column;gap:6px;min-width:0}\n.oh-field label{font-size:var(--label-sm-size);font-weight:500}\n.oh-control{display:flex;align-items:center;gap:var(--gutter-sm);position:relative}\n.oh-control input,.oh-control select{width:100%}\n.oh-unit{position:absolute;right:10px;pointer-events:none;font-size:var(--mono-sm-size);color:var(--t-on-surface-variant)}\n.oh-control:has(.oh-unit) input{padding-right:36px}\n.oh-range-group{display:flex;flex-direction:column;gap:6px;min-width:0}\n.oh-range-label{font-size:var(--label-sm-size);font-weight:500;color:var(--t-on-surface-variant)}\n.oh-range-row{display:grid;grid-template-columns:minmax(0,1fr) auto minmax(0,1fr);align-items:center;gap:8px}\n.oh-range-sep{color:var(--t-outline);font-family:var(--font-mono);font-size:var(--mono-sm-size)}\n.oh-switch{display:flex;align-items:center;gap:var(--gutter-sm);color:var(--t-on-surface-variant)}\n.oh-switch input{accent-color:var(--t-primary)}\n.oh-switch-track{display:none}\n.oh-control [aria-invalid=true]{border-color:var(--t-error);background:color-mix(in srgb,var(--t-error-container) 38%,var(--t-control-bg))}\n.oh-toggle{display:flex;align-items:center;justify-content:space-between;gap:var(--gutter-md);border:1px solid var(--wb-border);border-radius:var(--radius-default);padding:12px 14px;background:var(--t-card);font-size:var(--body-sm-size);line-height:var(--body-sm-line);transition:border-color var(--duration-state-change) ease-out,background var(--duration-state-change) ease-out}\n.oh-toggle.active{border-color:var(--wb-mint-border);background:var(--wb-mint-soft)}\n.oh-toggle-copy{display:flex;flex-direction:column;gap:2px;min-width:0}\n.oh-toggle-title{font-weight:600;color:var(--t-on-surface);font-size:var(--body-md-size)}\n.oh-toggle-meta{display:flex;align-items:center;gap:8px;flex-shrink:0}\n.oh-toggle-input{accent-color:var(--t-primary);width:16px;height:16px;cursor:pointer}\n.oh-control input[type=text]{font-family:var(--font-mono);font-variant-numeric:tabular-nums}\n/* Each entry switch governs only the inputs immediately below it. */\n.oh-entry-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:var(--gutter-md)}\n.oh-entry{min-width:0;display:flex;flex-direction:column;gap:6px;padding:16px;border:1px solid var(--wb-border);border-radius:var(--radius-md)}\n.oh-entry.active{border-color:var(--wb-mint-border)}\n.oh-entry-head,.oh-entry-fields .oh-field,.oh-entry-base{display:flex;flex-direction:row;align-items:center;justify-content:space-between;gap:8px}\n.oh-entry-head label{cursor:pointer}\n.oh-entry-switch{appearance:none;position:relative;flex:none;margin:0;width:34px;height:20px;border:0;border-radius:var(--radius-full);background:var(--t-outline);cursor:pointer}\n.oh-entry-switch::before{content:\"\";position:absolute;top:3px;left:3px;width:14px;height:14px;border-radius:50%;background:var(--light-on-primary);transition:transform var(--duration-state-change) ease-out}\n.oh-entry-switch:checked{background:var(--t-primary)}\n.oh-entry-switch:checked::before{transform:translateX(14px);background:var(--t-on-primary)}\n.oh-entry-switch:disabled{cursor:not-allowed;opacity:.6}\n.oh-entry-fields{display:grid;gap:10px;margin:10px 0 8px}\n.oh-entry-fields .oh-control{width:40%;min-width:92px;max-width:126px}\n.oh-entry-fields .oh-control input{text-align:right}\n.oh-entry-fields input:disabled{background:var(--t-track);border-color:var(--wb-border);color:var(--t-outline);cursor:not-allowed}\n.oh-entry-base{min-height:34px}\n.oh-entry-base .wb-mono{padding-right:10px;white-space:nowrap}\n.oh-entry-rule{padding:8px 10px;border-radius:var(--radius-sm);font-weight:600;color:var(--t-on-surface-variant);background:var(--t-card-subtle);font-variant-numeric:tabular-nums}\n.oh-entry.active .oh-entry-rule{color:var(--t-primary);background:var(--wb-mint-soft)}\n.oh-entry-help{display:grid;gap:4px;padding-top:4px;text-wrap:pretty}\n@container(max-width:960px){\n  .oh-entry-grid{grid-template-columns:1fr;gap:12px}\n  .oh-entry-fields{grid-template-columns:repeat(2,minmax(0,1fr));gap:20px}\n}\n@container(max-width:620px){\n  .oh-entry-fields{grid-template-columns:1fr;gap:8px}\n  .oh-entry{padding:12px}\n}\n.oh-budget-wrap{display:flex;flex-direction:column;gap:10px;padding:12px;border-radius:var(--radius-default);background:var(--t-card-subtle);border:1px solid var(--wb-border)}\n.oh-budget-preview{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px}\n.oh-budget-preview div{display:flex;flex-direction:column;gap:2px}\n.oh-budget-preview strong{font-family:var(--font-mono);font-size:16px;font-weight:600;color:var(--t-on-surface)}\n.oh-budget-bar{display:flex;height:8px;border-radius:var(--radius-full);overflow:hidden;background:var(--t-track-hi);gap:1px}\n.oh-budget-bar .deploy{background:var(--t-primary)}\n.oh-budget-bar .buffer{background:var(--t-outline)}\n.wb-savebar{position:sticky;bottom:0;padding:12px var(--gutter-lg);background:var(--t-card);border:1px solid var(--wb-border-strong);border-radius:var(--radius-md);box-shadow:0 -2px 10px color-mix(in srgb,var(--t-on-surface) 8%,transparent);z-index:20}\n\n/* Misc & Toast */\n.wb-footer{text-align:center;color:var(--t-on-surface-variant);font-size:var(--body-sm-size);line-height:var(--body-sm-line);padding:12px 0}\n.wb-loading{padding:10px 14px;color:var(--t-primary);background:var(--wb-mint-soft);border:1px solid var(--wb-mint-border);border-radius:var(--radius-default);font-size:var(--body-sm-size);font-weight:500}\n.wb-toast{position:fixed;right:24px;bottom:24px;z-index:1100;padding:10px 16px;border-radius:var(--radius-md);background:var(--t-inverse-surface);color:var(--t-inverse-on-surface);font-size:var(--body-sm-size);box-shadow:0 6px 20px color-mix(in srgb,var(--light-inverse-surface) 30%,transparent);animation:wb-enter var(--duration-surface-enter) var(--easing-surface-enter)}\n.oh-shell{max-width:1220px;margin:auto;padding:var(--page-margin)}\n.oh-head{display:flex;justify-content:space-between;gap:var(--gutter-md);align-items:center;margin-bottom:var(--gutter-lg)}\n.oh-heading{display:flex;gap:var(--gutter-md);align-items:center}\n.oh-mark{width:48px;height:48px;color:var(--t-primary)}\n.oh-mark svg{width:100%;height:100%}\n.oh-empty,.oh-note{padding:var(--gutter-xl);color:var(--t-on-surface-variant)}\n.oh-eyebrow{font-family:var(--font-mono);font-size:var(--mono-sm-size);color:var(--t-primary)}\n.oh-page [hidden]{display:none!important}\n\n@keyframes wb-enter{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:translateY(0)}}\n@keyframes wb-drawer-enter{from{opacity:0;transform:translateX(24px)}to{opacity:1;transform:translateX(0)}}\n\n@container(max-width:1024px){\n  .wb-two-column,.wb-master-detail{grid-template-columns:1fr}\n  .wb-master-pane{position:static}\n  .wb-picks{grid-template-columns:repeat(3,minmax(0,1fr))}\n  .wb-global-status{max-width:100%;overflow-wrap:anywhere}\n  .wb-main{gap:var(--gutter-md)}\n  .wb-metric{padding:14px}\n}\n@container(max-width:768px){\n  .wb-metrics{grid-template-columns:repeat(2,minmax(0,1fr))}\n  .wb-main{padding:var(--gutter-md)}\n  .wb-global{padding:8px var(--gutter-md)}\n  .wb-main-nav .wb-tabs{padding:0 var(--gutter-md)}\n  .wb-picks,.wb-timeline,.wb-two-equal,.oh-budget-preview{grid-template-columns:1fr}\n  .wb-task{align-items:start;flex-wrap:wrap}\n  .wb-task>.wb-button{margin-left:40px}\n  .wb-page-head h1,.oh-title{font-size:var(--display-md-mobile-size);line-height:var(--display-md-mobile-line)}\n  .wb-card-body,.wb-card-head{padding:var(--gutter-md)}\n  .wb-global-inner{align-items:start}\n  .wb-fields,.oh-fields{grid-template-columns:1fr}\n  .wb-modal-body,.wb-modal-foot{padding:var(--gutter-md)}\n  .wb-workspace,.wb-global select{max-width:220px}\n  .wb-table th,.wb-table td{padding:10px}\n  .wb-savebar{padding:12px var(--gutter-md)}\n  .wb-metric-value{font-size:20px}\n  .wb-page-head .wb-button{max-width:100%}\n  .wb-today .wb-two-column>.wb-stack{display:contents}\n  .wb-today .wb-two-column>.wb-stack>.wb-card:first-child{order:0}\n  .wb-today .wb-two-column>.wb-stack>.wb-card:last-child{order:1}\n  .wb-today .wb-two-column>.wb-card{order:2}\n}\n@media(prefers-reduced-motion:reduce){.oh-page *{animation:none!important;transition:none!important;scroll-behavior:auto!important}}\n\n.oh-page .wb-closing { border-top: 1px solid var(--t-border); padding-top: 14px; display: grid; gap: 10px; min-width: 0; }\n.oh-page .wb-closing p { margin: 4px 0 0; }\n.oh-page .wb-closing code { overflow-wrap: anywhere; }\n.oh-page .wb-closing summary { cursor: pointer; }\n.oh-page .wb-file { position: relative; overflow: hidden; color: var(--t-primary); font-size: 13px; font-weight: 600; padding: 6px 8px; border-radius: 6px; }\n.oh-page .wb-file:focus-within { outline: 2px solid var(--t-primary); }\n.oh-page .wb-file input { position: absolute; inset: 0; width: 100%; opacity: 0; cursor: pointer; }\n\n/* Settings and plan review use the same narrow-pane layout. */\n.oh-risk-grid,.oh-risk-stack,.oh-risk-inputs,.oh-setting-stats,.oh-evidence{display:grid;min-width:0;gap:12px}\n.oh-risk-stack{align-content:start}\n.oh-risk-grid{grid-template-columns:repeat(2,minmax(0,1fr));gap:var(--gutter-md)}\n.oh-risk-grid .oh-entry,.oh-trial{gap:10px}\n.oh-risk-grid .oh-toggle{min-height:0}\n.oh-risk-inputs{grid-auto-columns:minmax(0,1fr);grid-auto-flow:column;align-items:end}\n.oh-risk-inputs .oh-field,.oh-risk-inputs .oh-control,.oh-setting-stats>*{min-width:0}\n.oh-risk-inputs :is(input,select):disabled{background:var(--t-track);border-color:var(--wb-border);color:var(--t-outline);cursor:not-allowed}\n.oh-evidence{padding:14px;background:var(--t-card-subtle);border-radius:var(--radius-md)}\n.wb-ifind-setup{overflow-wrap:anywhere}\n.wb-ifind-setup a{color:var(--t-primary);text-decoration:underline;text-underline-offset:3px}\n.wb-ifind-edit,.wb-ifind-edit label{display:grid;gap:8px;min-width:0}\n.wb-ifind-edit .wb-input{width:100%}\n.oh-setting-stats{grid-template-columns:repeat(4,minmax(0,1fr));gap:10px}\n.oh-setting-stats strong{display:block;font-size:var(--body-md-size);font-variant-numeric:tabular-nums;overflow-wrap:anywhere}\n.oh-risk-grid .oh-setting-stats{grid-template-columns:repeat(2,minmax(0,1fr))}\n.oh-trial .oh-setting-stats{padding:10px 0;border-top:1px solid var(--wb-border)}\n.oh-trial .oh-setting-stats>div:nth-child(2n) strong,.oh-risk-grid .oh-setting-stats>div:last-child strong{color:var(--t-primary)}\n@container(max-width:840px){\n  .oh-risk-grid{grid-template-columns:1fr}\n}\n@container(max-width:620px){\n  .oh-setting-stats{grid-template-columns:repeat(2,minmax(0,1fr))}\n  .oh-risk-stack>.oh-risk-inputs,.oh-trial>.oh-risk-inputs,.oh-risk-grid .oh-risk-inputs{grid-auto-flow:row;grid-template-columns:minmax(0,1fr)}\n}\n\n/* 双榜样本采集 */\n.oh-page .wb-study-banner,.oh-page .wb-study-controls{background:var(--wb-mint-soft);border:1px solid var(--wb-mint-border);border-radius:12px;padding:10px 14px;gap:10px;flex-wrap:wrap}\n.oh-page .wb-study-controls p{margin:4px 0 0}\n.oh-page .wb-study-text{white-space:normal;overflow-wrap:anywhere;max-width:36em;min-width:10em}\n\n/* 策略验证与逐日查账 */\n.wb-study-comparison{display:grid;grid-template-columns:minmax(0,3fr) minmax(300px,2fr);gap:var(--gutter-lg);align-items:center}\n.wb-contributions{display:grid;gap:6px;border:1px solid var(--wb-border);border-radius:var(--radius-md);background:var(--t-card-subtle);padding:12px 16px}\n.wb-contribution{display:grid;grid-template-columns:5em minmax(36px,1fr) minmax(7em,auto);gap:10px;align-items:center}\n.wb-contribution>div{position:relative;border-radius:3px;background:var(--t-track);height:7px}\n.wb-contribution>div:after{content:\"\";position:absolute;left:50%;top:-3px;height:13px;width:1px;background:var(--t-outline)}\n.wb-contribution i{position:absolute;height:100%;border-radius:3px;background:currentColor}\n.wb-contribution>span{text-align:right}\n.wb-study-extra>summary{cursor:pointer;color:var(--t-primary);padding:12px var(--gutter-lg);font-size:var(--body-sm-size)}\n.wb-study-filters{display:flex;flex-wrap:wrap;gap:10px;background:var(--t-card-subtle)}\n.wb-study-filters .wb-input{max-width:100%;min-width:0;flex:1 1 130px}\n.wb-validation .wb-table-wrap{max-height:435px}\n.wb-validation .wb-table thead{position:sticky;top:0;z-index:1;background:var(--t-card)}\n.wb-validation .wb-card-head>div{min-width:0;overflow-wrap:anywhere}\n.wb-validation .wb-metric-value{overflow-wrap:anywhere}\n@container(max-width:840px){\n  .wb-study-comparison{grid-template-columns:minmax(0,1fr)}\n  .wb-contributions{padding:12px}\n}\n.wb-study-trades .wb-table.dense :is(th,td){padding-inline:6px}\n.wb-study-trades .wb-study-text{max-width:16em}\n@container(max-width:1100px){\n  .wb-validation .wb-table,.wb-validation .wb-table tbody{display:block;white-space:normal}\n  .wb-validation .wb-table thead{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}\n  .wb-validation .wb-table tr{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));padding:8px 14px;border-bottom:1px solid var(--wb-border);gap:4px 20px}\n  .wb-validation .wb-table.dense td{display:flex;gap:8px;align-items:center;justify-content:space-between;padding:3px 0;border:0;overflow-wrap:anywhere;min-width:0;text-align:right}\n  .wb-validation .wb-table td:first-child{grid-column:1/-1;font-weight:600;background:var(--t-card-subtle);border-radius:4px;padding:6px 8px}\n  .wb-validation .wb-table td[data-label]:before{content:attr(data-label);text-align:left;max-width:45%;font:400 var(--body-sm-size)/1.45 var(--font-body);color:var(--t-on-surface-variant);flex-shrink:0}\n  .wb-validation .wb-table td>*{min-width:0;overflow-wrap:anywhere;white-space:normal}\n  .wb-validation .wb-study-text{min-width:0}\n  .wb-validation .wb-table-wrap{max-height:540px}\n}\n@container(max-width:620px){\n  .wb-validation .wb-table tr{grid-template-columns:minmax(0,1fr)}\n  .wb-validation .wb-table td[data-label]:before{max-width:40%}\n  .wb-validation .wb-card .wb-table-wrap{max-height:600px}\n}\n";
    // END STITCH STYLES

    const StyleTag = () => h("style", { "data-oh": "styles", dangerouslySetInnerHTML: { __html: CSS } });

    const PanelIcon = () =>
      h(
        "svg",
        { viewBox: "0 0 20 20", width: 18, height: 18, "aria-hidden": true, style: { display: "block" } },
        h("path", {
          d: "M12.4 2.6a6.6 6.6 0 1 0 4.2 10.9 7.8 7.8 0 0 1-4.2-10.9z",
          fill: "var(--dsw-alias-brand-primary, var(--t-primary, currentColor))",
        }),
        h("path", {
          d: "M4.2 15.4v-2.8M7.4 15.4V10M10.6 15.4v-1.9",
          stroke: "var(--dsw-alias-state-success-primary, var(--t-primary, currentColor))",
          strokeWidth: 1.4,
          strokeLinecap: "round",
          fill: "none",
        }),
      );

    function useSnapshot(form) {
      const [snapshot, setSnapshot] = React.useState(() => form.getSnapshot());
      React.useEffect(() => form.subscribe(() => setSnapshot(form.getSnapshot())), [form]);
      return snapshot;
    }

    const UNITS = {
      "params.watch_turnover_min":"%", "params.watch_pct_max":"%",
      "risk.singlePct":"%", "risk.portfolioPct":"%", "risk.fixedGap":"%", "risk.normalGap":"%", "risk.elevatedGap":"%", "risk.highGap":"%",
      "risk.quoteSeconds":"秒", "risk.slippageBps":"%", "params.limit_up_days":"日", "params.limit_up_bonus":"分", "params.ifind_bonus":"分",
      "capital": "元", "maxPositionPct": "%", "cashBufferPct": "%", "params.pct_min": "%", "params.pct_max": "%",
      "params.turnover_min": "%", "params.turnover_max": "%", "params.mv_min": "亿", "params.mv_max": "亿",
      "params.amp_min": "%", "params.amp_max": "%", "params.s7_ratio": "%", "plan.takeProfitGapPct": "%", "plan.stopLossGapPct": "%",
      "params.min_score": "分", "params.min_amount_wan": "万", "params.min_list_bars": "根", "params.min_close_pos": "%",
      "risk.minPosition": "%", "risk.maxPullback": "%", "risk.maxBias5": "%", "risk.maxBias20": "%", "risk.weakScore": "分",
      "params.max_bias_ma5": "%", "params.max_bias_ma20": "%", "params.max_tail_pullback": "%", "params.max_vol_expand": "倍",
    };
    function Control({ id, meta, value, disabled, onChange, t, invalid }) {
      const controlId = "oh-" + id;
      const props = { id: controlId, value, disabled, "aria-label": t(LABELS[id]), "aria-invalid": invalid || undefined,
        onChange: (event) => onChange(event.target.value) };
      const names = { cyb: "boardCyb", main: "boardMain", scb: "boardScb", all: "boardAll", tencent: "providerTencent", klineapi: "providerKlineapi", v2: "versionV2", v1: "versionV1" };
      const unit = UNITS[id];
      return h("div", { className: "oh-control" + (unit ? " has-unit" : "") },
        meta.kind === "select" ? h("select", props, meta.options.map((option) => h("option", { key: option, value: option }, t(names[option]))))
          : h("input", { ...props, type: meta.kind === "text" ? "text" : "number", min: meta.min, max: meta.max, step: meta.step,
              inputMode: meta.kind === "number" ? "decimal" : undefined, autoComplete: "off" }),
        unit ? h("span", { className: "oh-unit", "aria-hidden": true }, unit === "亿" ? t("unitBillion") : unit === "元" ? t("unitYuan") : unit) : null);
    }
    const TOGGLE_META = {
      "params.s5_required": { title: "s5Title", desc: "s5Desc", mode: true },
      "params.s6_required": { title: "s6Title", desc: "s6Desc", mode: true },
      "params.s7_required": { title: "s7Title", desc: "s7Desc", mode: true },
      "params.s8_required": { title: "s8Title", desc: "s8Desc", mode: true },
      "params.toi_enabled": { title: "toiEnabled", desc: "toiDesc", simple: true },
      "params.regime_control": { title: "regimeControl", desc: "regimeControlDesc", simple: true },
    };
    const RANGE_LABELS = { pct: "① 涨幅区间", turnover: "③ 换手率区间", mv: "④ 流通市值区间", amp: "振幅区间" };
    function Field({ id, meta, value, disabled, onChange, t, label, invalid, switchStyle }) {
      if (meta.kind === "boolean") {
        const rich = TOGGLE_META[id];
        const checked = Boolean(value);
        return h("div", { className: "oh-toggle" + (checked ? " active" : "") },
          h("div", { className: "oh-toggle-copy" },
            h("label", { htmlFor: "oh-" + id, className: rich ? "oh-toggle-title" : "" }, rich ? t(rich.title) : (label ?? t(LABELS[id]))),
            rich ? h("span", { className: "wb-small wb-muted" }, t(rich.desc)) : null),
          h("div", { className: "oh-toggle-meta" },
            rich ? h("span", { className: "wb-badge " + (checked ? "primary" : "neutral") }, rich.simple ? (checked ? "已开启" : "已关闭") : (checked ? t("requiredLabel") : t("scoringOnly"))) : null,
            h("input", { id: "oh-" + id, className: switchStyle ? "oh-entry-switch" : "oh-toggle-input", type: "checkbox", role: "switch", checked, disabled,
              "aria-label": label ?? t(LABELS[id]), onChange: (event) => onChange(event.target.checked) })));
      }
      return h("div", { className: "oh-field" }, h("label", { htmlFor: "oh-" + id }, label ?? t(LABELS[id])),
        h(Control, { id, meta, value, disabled, onChange, t, invalid }));
    }
    function RangeField({ label, minId, maxId, draft, disabled, update, t, isInvalid }) {
      return h("div", { className: "oh-range-group" },
        h("span", { className: "oh-range-label" }, label),
        h("div", { className: "oh-range-row" },
          h(Control, { id: minId, meta: FIELD_META[minId], value: draft[minId], disabled, onChange: update(minId), t, invalid: isInvalid(minId) }),
          h("span", { className: "oh-range-sep", "aria-hidden": true }, "—"),
          h(Control, { id: maxId, meta: FIELD_META[maxId], value: draft[maxId], disabled, onChange: update(maxId), t, invalid: isInvalid(maxId) })));
    }
    function validNumber(id, raw) {
      const { min, max, integer } = FIELD_META[id];
      const value = Number(raw);
      return raw !== "" && Number.isFinite(value) && (min === undefined || value >= min)
        && (max === undefined || value <= max) && (!integer || Number.isInteger(value));
    }

    // Use only the archived plan here. Edits in the settings page are for future scans.
    function entrySummary(plan) {
      if (!plan?.risk || plan.baseline) return "";
      const draft = toDraft(plan);
      const rules = ENTRY_GROUPS.filter(g => g.id !== "risk.weakFilter" && draft[g.id])
        .map(g => g.rule(g.fields.map(k => Number(draft[k]))));
      if (plan.minScore > 0) {
        const weak = plan.risk.weakFilter && plan.regime?.level === "weak";
        rules.push((weak ? "弱市" : "") + "基础分 ≥ " + plan.minScore + " 分");
      }
      return rules.length ? "本批次门槛 · " + rules.join(" ｜ ") : "";
    }

    function EntryFilters({ draft, disabled, update, t, isInvalid }) {
      const v1 = draft["params.scoring_version"] === "v1";
      const base = v1 ? 0 : validNumber("params.min_score", draft["params.min_score"]) ? Number(draft["params.min_score"]) : null;
      return h("div", { className: "oh-entry-grid" }, ENTRY_GROUPS.map(group => {
        const { id, fields } = group;
        const enabled = draft[id], weak = id === "risk.weakFilter";
        const valid = fields.every(k => validNumber(k, draft[k])) && (!weak || base !== null);
        const rule = !enabled ? "已关闭，保留参数" : valid ? group.rule(fields.map(k => Number(draft[k])), base)
          : weak && base === null ? "请检查策略引擎中的常规最低基础分" : "请填写 0 到 100 之间的数值";
        return h("section", { key: id, className: "oh-entry" + (enabled ? " active" : ""), "aria-labelledby": "title-" + id },
          h("div", { className: "oh-entry-head" },
            h("h3", { id: "title-" + id }, h("label", { htmlFor: "oh-" + id }, t(LABELS[id]))),
            h("input", { id: "oh-" + id, className: "oh-entry-switch", type: "checkbox", role: "switch",
              "aria-label": t(LABELS[id]), checked: enabled, disabled, onChange: e => update(id)(e.target.checked) })),
          h("p", { className: "wb-small wb-muted" }, group.intro),
          h("div", { className: "oh-entry-fields" },
            fields.map(k => h(Field, { key: k, id: k, meta: FIELD_META[k], value: draft[k], t,
              disabled: disabled || !enabled, onChange: update(k), invalid: isInvalid(k) || (enabled && !validNumber(k, draft[k])) })),
            weak ? h("div", { className: "oh-entry-base wb-small wb-muted" },
              h("span", null, v1 ? "常规最低基础分（V1）" : "常规最低基础分（见策略引擎）"),
              h("span", { className: "wb-mono" }, (base ?? "—") + " 分")) : null),
          h("div", { className: "oh-entry-rule wb-small", "aria-live": "polite" }, rule),
          h("div", { className: "oh-entry-help wb-small wb-muted" }, group.help.map(line => h("p", { key: line }, line))));
      }));
    }

    function ConfigEditor({ form, t, compact, served, embedded, closingTools, state, ifindTools, requestedSection }) {
      const snapshot = useSnapshot(form);
      // 首次渲染就用已就绪的快照建草稿，避免先闪一帧“读取配置”
      const [draft, setDraft] = React.useState(() =>
        snapshot.status === "ready" && snapshot.value !== undefined ? toDraft(snapshot.value) : null,
      );
      const [dirty, setDirty] = React.useState(false);
      const [busy, setBusy] = React.useState(false);
      const [note, setNote] = React.useState(null);
      const [baseRevision, setBaseRevision] = React.useState(snapshot.revision);
      const [activeSection, setActiveSection] = React.useState("oh-sec-1");

      React.useEffect(() => {
        if (requestedSection?.id) setActiveSection(requestedSection.id);
      }, [requestedSection]);

      React.useEffect(() => {
        if (snapshot.status !== "ready" || snapshot.value === undefined) return;
        if (dirty) return;
        setDraft(toDraft(snapshot.value));
        setBaseRevision(snapshot.revision);
      }, [snapshot.status, snapshot.value, snapshot.revision, dirty]);

      React.useEffect(() => {
        if (!note?.fields?.length || typeof document === "undefined") return;
        const input = document.getElementById("oh-" + note.fields[0]);
        input?.focus();
        input?.scrollIntoView?.({block:"nearest"});
      }, [note]);

      if (snapshot.status === "unavailable") {
        return h(
          "div",
          { className: "oh-page" },
          h(StyleTag),
          h("div", { className: "oh-empty" }, t("unavailableHint")),
          served && served.size > 0
            ? h("div", { className: "oh-note" }, t("servedHint") + Array.from(served).sort().join(", "))
            : null,
        );
      }
      if (snapshot.status !== "ready" || draft === null) {
        return h("div", { className: "oh-page" }, h(StyleTag), h("div", { className: "oh-empty" }, t("statusLoading")));
      }

      const writable = snapshot.writable !== false;
      const savedDraft = toDraft(snapshot.value);
      const update = (field) => (next) => {
        setDraft((current) => {
          const result = { ...current, [field]: next };
          if (field === "geneMode") {
            delete result.geneMode;
            result["params.limit_up_enabled"] = next !== "off";
            result["params.limit_up_required"] = next === "required";
          }
          if (!result["params.limit_up_enabled"] || result["params.scoring_version"] === "v1") {
            for (const k of ["params.limit_up_days", "params.limit_up_bonus"]) {
              if (!validNumber(k, result[k])) result[k] = savedDraft[k];
            }
          }
          if ((!result["params.ifind_enabled"] || result["params.scoring_version"] === "v1") &&
              !validNumber("params.ifind_bonus", result["params.ifind_bonus"])) {
            result["params.ifind_bonus"] = savedDraft["params.ifind_bonus"];
          }
          if (!result["params.watch_enabled"]) {
            for (const k of ["params.watch_turnover_min", "params.watch_pct_max"])
              if (!validNumber(k, result[k])) result[k] = savedDraft[k];
          }
          // Invalid unfinished inputs must not block saving a disabled filter.
          if (next === false) {
            const group = ENTRY_GROUPS.find(g => g.id === field);
            for (const k of group?.fields ?? []) if (!validNumber(k, result[k])) result[k] = savedDraft[k];
          }
          return result;
        });
        setDirty(true);
        setNote(null);
      };

      const collectOps = () => {
        const ops = [];
        const inactive = draft["risk.tieredGap"] ? ["risk.fixedGap"] : ["risk.normalGap","risk.elevatedGap","risk.highGap"];
        for (const field of ALL_FIELDS) {
          if (inactive.includes(field)) continue;
          const meta = FIELD_META[field];
          const raw = draft[field];
          let current = getPath(snapshot.value, field.split("."));
          if (current === undefined) current = DEFAULT_FIELD_VALUES[field];
          let next;
          if (meta.kind === "boolean") {
            next = Boolean(raw);
          } else if (meta.kind === "select" || meta.kind === "text") {
            next = String(raw).trim();
            if (!next || (meta.options && !meta.options.includes(next))) return { error: field };
          } else {
            if (!validNumber(field, raw)) return { error: field };
            next = Number(raw);
            if (meta.scale) {
              if (next === Number(savedDraft[field])) continue;
              next = Number((next / meta.scale).toPrecision(15));
            }
          }
          if (!sameValue(next, current)) ops.push({ op: "set", path: field.split("."), value: next });
        }
        for (const prefix of ["pct", "turnover", "mv", "amp"]) {
          if (Number(draft["params." + prefix + "_min"]) > Number(draft["params." + prefix + "_max"])) {
            return { error: prefix, fields: ["params." + prefix + "_min", "params." + prefix + "_max"], label: RANGE_LABELS[prefix] };
          }
        }
        if(draft["risk.tieredGap"] && (+draft["risk.normalGap"]>+draft["risk.elevatedGap"] || +draft["risk.elevatedGap"]>+draft["risk.highGap"]))
          return {error:"risk.highGap",label:"压力跌幅需按常规、偏高、高风险依次递增"};
        const validTime=(v)=>/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(v);
        for(const id of ["plan.entryWindow","plan.exitWindow"]){const pair=String(draft[id]).split("-");if(pair.length!==2||!pair.every(validTime)||pair[0]>=pair[1])return {error:id};}
        if(!validTime(draft["plan.forceExitTime"]))return {error:"plan.forceExitTime"};
        return { ops };
      };

      const save = async () => {
        if (snapshot.revision !== baseRevision) { setNote({ text: "保存冲突：参数已在其他窗口修改，请放弃修改后重新编辑。", kind: "err" }); return; }
        const collected = collectOps();
        if (collected.error) {
          const section = groups.find(group => group.fields.includes((collected.fields ?? [collected.error])[0]));
          if (section) setActiveSection(section.id);
          setNote({ text: t("invalid") + "（" + (collected.label || t(LABELS[collected.error]) || collected.error) + "）", kind: "err", fields: collected.fields ?? [collected.error] });
          return;
        }
        if (collected.ops.length === 0) {
          setDirty(false);
          setNote({ text: t("noChanges"), kind: null });
          return;
        }
        setBusy(true);
        setNote({ text: t("saving"), kind: null });
        try {
          const accepted = await form.mutate(collected.ops, baseRevision);
          if (accepted) {
            setDirty(false);
            setNote({ text: t("saved"), kind: "ok" });
          } else {
            setNote({ text: "保存冲突或配置只读：请放弃修改后重新编辑。", kind: "err" });
          }
        } catch (error) {
          setNote({ text: String(error && error.message ? error.message : error), kind: "err" });
        } finally {
          setBusy(false);
        }
      };

      const discard = () => {
        setDraft(toDraft(snapshot.value));
        setDirty(false);
        setBaseRevision(snapshot.revision);
        setNote(null);
      };

      const resetDefaults = () => {
        const defaults = toDraft({ ...DEFAULT_CONFIG,
          market: { provider: draft["market.provider"] || DEFAULT_CONFIG.market.provider },
        });
        setDraft(defaults);
        setDirty(true);
        setNote({ text: "已填入默认策略参数（保留当前行情接口），点击「保存设置」后生效。", kind: null });
      };
      const applyEntryPreset = () => {
        const preset = toDraft({ risk: {} });
        const patch = {};
        for (const group of ENTRY_GROUPS) {
          patch[group.id] = true;
          for (const id of group.fields) patch[id] = preset[id];
        }
        setDraft(current => ({ ...current, ...patch }));
        setDirty(true);
        setNote({ text: "已填入三组过滤预设。保存后重新选股生效。", kind: null });
      };
      const applyBoardPreset = (kind) => {
        const presets = {
          cyb: { "params.board": "cyb", "params.pct_min": "2.5", "params.pct_max": "6.5", "params.turnover_min": "3", "params.turnover_max": "12", "params.amp_min": "3", "params.amp_max": "10", "plan.takeProfitGapPct": "4", "plan.stopLossGapPct": "2.5" },
          main: { "params.board": "main", "params.pct_min": "2", "params.pct_max": "5", "params.turnover_min": "2.5", "params.turnover_max": "8", "params.amp_min": "2.5", "params.amp_max": "7", "plan.takeProfitGapPct": "2.5", "plan.stopLossGapPct": "1.8" },
        };
        setDraft((cur) => ({ ...cur, ...presets[kind] }));
        setDirty(true);
        setNote({ text: `已套用${kind === "cyb" ? "创业板/20%板" : "沪深主板/10%板"}差异化预设，点击「保存设置」生效。`, kind: null });
      };

      const isInvalid = (id) => Boolean(note?.fields?.includes(id));
      const toiInactive = draft["params.scoring_version"] === "v1" || draft["market.provider"] === "klineapi";
      const field = (id) => h(Field, {key:id,id,meta:FIELD_META[id],value:draft[id],disabled:!writable||busy||(id==="params.toi_enabled" && toiInactive),onChange:update(id),t,invalid:isInvalid(id)});
      const range = (key, label, minId, maxId) => h(RangeField, {key,label,minId,maxId,draft,disabled:!writable||busy,update,t,isInvalid});
      const capNum = Number(draft.capital), topNum = Number(draft.topN), capPct = Number(draft.maxPositionPct), bufPct = Number(draft.cashBufferPct);
      const validBudget = Number.isFinite(capNum) && capNum > 0 && Number.isFinite(topNum) && topNum >= 1 && Number.isFinite(capPct) && capPct > 0 && Number.isFinite(bufPct) && bufPct >= 0;
      const reserveCash = validBudget ? capNum * bufPct / 100 : null;
      const perStockCap = validBudget ? capNum * capPct / 100 : null;
      const maxDeploy = validBudget ? Math.max(0, Math.min(capNum - reserveCash, perStockCap * topNum)) : null;
      const deployPct = validBudget && capNum > 0 ? Math.min(100, Math.max(0, maxDeploy / capNum * 100)) : 0;
      const bufferBarPct = validBudget ? Math.min(100 - deployPct, Math.max(0, bufPct)) : 0;
      const feeSummary = `佣金 ${((Number(draft["fees.commissionRate"]) || 0) * 100).toFixed(3).replace(/0+$/, "").replace(/\.$/, "")}% · 最低 ¥${draft["fees.minCommission"] || "0"} · 印花税 ${((Number(draft["fees.stampDutyRate"]) || 0) * 100).toFixed(3).replace(/0+$/, "").replace(/\.$/, "")}%`;
      const groups = [
        {
          id: "oh-sec-1",
          short: "选股条件",
          title: "选股条件",
          subtitle: "快照初筛 · 成对区间阈值",
          items: [
            field("params.board"),
            field("params.top_n"),
            range("pct", "① 涨幅区间（下限 — 上限 %）", "params.pct_min", "params.pct_max"),
            range("turnover", "③ 换手率区间（下限 — 上限 %）", "params.turnover_min", "params.turnover_max"),
            range("mv", "④ 流通市值区间（下限 — 上限 亿）", "params.mv_min", "params.mv_max"),
            range("amp", "振幅区间（下限 — 上限 %）", "params.amp_min", "params.amp_max"),
            field("params.vr_min"),
            field("params.buy_ratio_min"),
            field("params.exclude_st"),
          ],
        },
        {
          id: "oh-watch", short:"观察池", title:"潜力候选观察池",
          fields:["params.watch_enabled","params.watch_turnover_min","params.watch_pct_max"],
          subtitle:"提前查看接近正式初筛门槛的股票。只用行情快照，不额外请求 iFinD。",
          content:h(WatchSettings,{draft, disabled: !writable || busy, update, t, isInvalid}),
        },
        {
          id: "oh-sec-2",
          short: "深度校验",
          title: "深度校验",
          subtitle: draft["params.scoring_version"] === "v1" ? "V1 满分 100 分 · ⑤–⑧各 15 分" : "V2 满分 100 分 · ⑤–⑧各 15 分",
          items: ["params.s5_required","params.s6_required","params.s7_required","params.s8_required","params.s7_ratio"].map(field),
          hint: "开启「必须满足」后，未通过或缺少数据的候选将被排除。关闭时仍参与评分。",
        },
        {
          id: "oh-sec-2b",
          short: "策略引擎",
          title: "策略引擎与风控（V2）",
          subtitle: "v1/v2 双轨评分 · 防上影/防追高/相关性分散/大盘择时",
          extra: h("div", { className: "wb-row" },
            h("span", { className: "wb-small wb-muted" }, "板块预设："),
            h(WorkbenchUI.Button, { sm: true, disabled: !writable || busy, onClick: () => applyBoardPreset("cyb") }, "套用 20% 创业板预设"),
            h(WorkbenchUI.Button, { sm: true, disabled: !writable || busy, onClick: () => applyBoardPreset("main") }, "套用 10% 主板预设")),
          items: [
            field("params.scoring_version"),
            field("params.min_score"),
            field("params.toi_enabled"),
            field("params.max_bias_ma5"),
            field("params.max_bias_ma20"),
            field("params.max_tail_pullback"),
            field("params.min_close_pos"),
            field("params.min_amount_wan"),
            field("params.min_list_bars"),
            field("params.max_vol_expand"),
            field("params.max_corr"),
            field("params.regime_control"),
          ],
          hint: "「评分用」参数参与 V2 评分和深度校验。要直接排除不达标的候选，请切换到「建仓过滤」。",
        },
        {
          id:"oh-risk",short:"账户风控",title:"V2.1 · 账户风控",
          fields:ALL_FIELDS.filter(id=>id.startsWith("risk.")&&!ENTRY_FIELDS.has(id)),
          subtitle:"按当前草稿试算。保存后重新选股，历史计划保留原参数。",
          content:h(RiskSettings, { draft, disabled: !writable || busy, update, t, isInvalid, state })
        },
        {
          id: "oh-experiments", short: "建仓过滤", title: "建仓资格过滤",
          fields:[...ENTRY_FIELDS],
          subtitle: "已开启 " + ENTRY_GROUPS.filter(g => draft[g.id]).length + " / 3 组 · 候选须通过所有已启用的条件，原始评分保持不变。",
          action: h(WorkbenchUI.Button, { sm: true, disabled: !writable || busy, onClick: applyEntryPreset }, "套用三组过滤预设"),
          content: h(EntryFilters, { draft, disabled: !writable || busy, update, t, isInvalid }),
          hint: "缺少已启用条件所需的数据时，该股不入计划。保存后重新选股生效，可在「建仓计划」查看未通过原因。过滤阈值不改变压力跌幅。"
        },
        ...FACTORS.map(factor => ({
          id: "oh-factor-" + factor.id,
          short: factor.name,
          title: "扩展策略因子 · " + factor.name,
          subtitle: draft["params.scoring_version"] === "v1" ? "v1 不使用扩展因子" : factor.description,
          content: factor.id === "limit_up_gene" ? h(GeneSettings, {draft, disabled: !writable || busy, update, t, isInvalid, state})
            : factor.id === "ifind_fundamentals" ? h(IfindSettings, {draft, disabled: !writable || busy, update, t, isInvalid, state, ifindTools}) : null,
          items: factor.fields.map(item => field("params." + item.param)),
        })),
        ...(closingTools ? [{ id:"oh-data", short:"数据管理", title:"数据管理",
          subtitle:"采集与导入使用已保存的行情源。补充数据后，请重新选股。", content:closingTools }] : []),
        {
          id: "oh-sec-3",
          short: "资金仓位",
          title: "资金与仓位",
          subtitle: "候选榜数量与实际持股上限独立设置",
          items: ["capital","topN","maxPositionPct","cashBufferPct"].map(field),
          extra: validBudget ? h("div", { className: "oh-budget-wrap" },
            h("div", { className: "oh-budget-preview" },
              h("div", null, h("span", { className: "wb-small wb-muted" }, t("budgetDeploy") + "上限"), h("strong", null, fmtMoney(maxDeploy)), h("span", { className: "wb-small wb-muted" }, `最多 ${topNum} 只 (${deployPct.toFixed(0)}%)`)),
              h("div", null, h("span", { className: "wb-small wb-muted" }, "单票上限估算"), h("strong", null, fmtMoney(perStockCap)), h("span", { className: "wb-small wb-muted" }, capPct + "% 市值上限")),
              h("div", null, h("span", { className: "wb-small wb-muted" }, t("budgetCash")), h("strong", null, fmtMoney(reserveCash)), h("span", { className: "wb-small wb-muted" }, bufPct + "% 现金缓冲"))),
            h("div", { className: "oh-budget-bar", title: `计划可投入 ${deployPct.toFixed(1)}% · 预留现金缓冲 ${bufPct}%` },
              h("span", { className: "deploy", style: { width: deployPct + "%" } }),
              h("span", { className: "buffer", style: { width: bufferBarPct + "%" } }))) : null,
          hint: "修改策略资金不会重置已有模拟账户；实际可执行金额以账户现金、权益和持仓复核为准。",
        },
        {
          id: "oh-sec-4",
          short: "交易纪律",
          title: "交易纪律",
          subtitle: "T 日尾盘买入 · T+1 次日退出",
          items: ["plan.entryWindow","plan.exitWindow","plan.forceExitTime","plan.maxHoldDays","plan.takeProfitGapPct","plan.stopLossGapPct"].map(field),
          hint: "清仓和止盈止损仅作为纪律提示，所有卖出逐笔确认。",
        },
        {
          id: "oh-sec-5",
          short: "交易费用",
          title: "交易费用",
          subtitle: feeSummary,
          items: ["fees.commissionRate","fees.minCommission","fees.stampDutyRate","fees.transferFeeRate"].map(field),
          hint: "用于模拟账本的买入费用预估与 FIFO 净收益核算，默认按当前 A 股常规费率设置。",
        },
        {
          id: "oh-sec-6",
          short: "行情接口",
          title: "行情接口",
          items: [field("market.provider"), field("market.requestIntervalMs")],
          hint: t("marketKeyHint") + " " + t("marketRequestIntervalHint"),
        },
      ];
      for (const group of groups) group.fields ??= (group.items ?? []).flatMap(item=>[item.props.id,item.props.minId,item.props.maxId].filter(Boolean));
      const order = ["oh-sec-1","oh-watch","oh-sec-2","oh-sec-2b","oh-experiments",
        ...FACTORS.map(factor=>"oh-factor-"+factor.id),"oh-sec-3","oh-risk","oh-sec-4","oh-sec-5","oh-sec-6","oh-data"];
      groups.sort((a,b)=>order.indexOf(a.id)-order.indexOf(b.id));
      const changedIds = ALL_FIELDS.filter(id=>!sameValue(draft[id],savedDraft[id]));
      const {Button}=WorkbenchUI;
      const footer = h("footer",{className:"wb-savebar wb-between"},
        h("div",{role:"status","aria-live":"polite",className:note?.kind==="err"?"wb-notice error":note?.kind==="ok"?"wb-badge primary":"wb-small wb-muted"},
          note?.text??(!writable?t("readonlyHint"):dirty?"有未保存修改 · "+changedIds.length+" 项；切换分类和页面保留草稿":"参数已同步")),
        h("div",{className:"wb-row"},h(Button,{quiet:true,sm:true,disabled:!writable||busy,onClick:resetDefaults},"恢复默认值"),
          h(Button,{disabled:!dirty||busy,onClick:discard},"放弃修改"),
          h(Button,{primary:true,disabled:!writable||busy||!dirty,onClick:save},busy?"保存中…":"保存设置")));
      const content = h(SettingsLayout,{groups,activeId:activeSection,onSelect:setActiveSection,changedIds,invalidIds:note?.fields??[],footer});
      return embedded?content:h("div",{className:"oh-page","data-theme":"auto"},h(StyleTag),h("div",{className:"oh-shell"},h("header",{className:"oh-head"},h("h1",null,"策略设置")),content));
    }
    /** ui-settings 的 configForms 服务；声明 inject 后 apply 时必定可用。 */
    const configService = (ctx) => ctx.configForms ?? ctx.get("configForms");

    /** Host 当前供出的 settings 命名空间；用于诊断与备用 id。 */
    const servedNamespaces = (service) => {
      try {
        const view = service.describe().getSnapshot().view;
        const list = view && Array.isArray(view.namespaces) ? view.namespaces : [];
        return new Set(list.map((item) => item.ns));
      } catch (error) {
        return new Set();
      }
    };

    /** 取本插件行的表单：默认用 Loader 行 id，只在 Host 只供出包名时回退。 */
    function pickForm(service) {
      const served = servedNamespaces(service);
      const id = served.size > 0 && !served.has(ENTRY_NS) && served.has(ALT_NS) ? ALT_NS : ENTRY_NS;
      return { form: service?.get(id) ?? null, id, served };
    }

    /** Page registered into the root main keyed slot, selected by the sidebar entry. */
    /** 通过宿主既有 Connection RPC 访问插件服务，兼容桌面IPC和Web认证。 */
    function createDashboardData(ctx) {
      let snapshot = { status: "idle", records: [], selected: null, latestId: null, error: null, warnings: [], account: null, busy: false };
      let generation = 0, controller = null, lastInput = null, mutation = false, filters = {};
      const listeners = new Set();
      const publish = (next) => { snapshot = { ...snapshot, ...next }; for (const fn of listeners) fn(); };
      const call = async (method, request, signal) => {
        const connection = ctx.connection ?? ctx.get("connection");
        if (!connection?.rpc?.call) throw new Error("宿主连接不可用，请重载插件");
        let result;
        try {
          result = await connection.rpc.call("/api", "overnightTrading/" + method, { args: { request } }, signal);
        } catch (error) {
          if (/transport failure.*\/api\/overnightTrading\/.*HTTP 404/.test(error?.message ?? "")) {
            const unavailable = new Error(`隔夜持股后端接口 ${method} 尚未加载。请在「插件」面板重启「隔夜持股」，然后重新打开工作台。`);
            unavailable.code = "overnight/backend-outdated";
            throw unavailable;
          }
          throw error;
        }
        if (!result.ok) { const error = new Error(result.error?.message ?? "模拟交易服务调用失败"); error.code = result.error?.code; throw error; }
        return result.value;
      };
      const load = async (input, recommendationId, internal = false) => {
        if (mutation && !internal && input?.sessionId===lastInput?.sessionId && input?.research===lastInput?.research && input?.stateDir===lastInput?.stateDir) return;
        const seq = ++generation; controller?.abort(); controller = new AbortController();
        const signal = controller.signal, changed = input?.sessionId !== lastInput?.sessionId || input?.research !== lastInput?.research || input?.stateDir!==lastInput?.stateDir;
        if(changed) { filters={}; publish({ifindSetup:null,studyTimer:null}); }
        lastInput = input;
        if (!input?.sessionId) { publish({ status: "empty", records: [], selected: null, account: null, exposure: null, error: null, latestId: null, linkedOrders: [], warnings: [], failedCodes: [], positionQuotes: [] }); return; }
        publish({ status: "loading", error: null, ...(changed ? { selected: null, records: [], account: null, exposure: null, linkedOrders: [], failedCodes: [], positionQuotes: [], warnings: [] } : {}) });
        try {
          const value = await call("dashboard", { sessionId: input.sessionId,filters, ...(recommendationId ? { recommendationId } : {}) }, signal);
          if (seq === generation) publish({ ...value, status: "ready", error: null });
        } catch (error) { if (!signal.aborted && seq === generation) publish({ status: "failed", error: error.message }); }
      };
      const mutate = async (method, args) => {
        if (mutation) throw new Error("操作正在处理中，请勿重复提交");
        if (!lastInput?.sessionId) throw new Error("请先选择工作会话");
        mutation = true; generation++; controller?.abort(); publish({ busy: true, error: null, action: method });
        const scope=lastInput, scopeId = scope.sessionId;
        try {
          const value = await call(method, { ...args, sessionId: scopeId });
          if (lastInput===scope) {
            // 研究采集与开关不触发账户刷新或订单过期处理。
            if(method==="evaluateOutcomes" && ["studyCollect","studyTimer"].includes(args.action)){
              publish({warnings:value.warnings??[],...(args.action==="studyTimer"?{studyTimer:value}:{})});
              return value;
            }
            await load(lastInput, value.recommendationId ?? snapshot.selected?.record.id, true);
            if(lastInput!==scope)return value;
            if (method === "refreshPnl") publish({ failedCodes: value.failedCodes ?? [], positionQuotes: value.positionQuotes ?? [] });
            if (value.warnings?.length) publish({ warnings: value.warnings });
          }
          return value;
        } catch (error) { if(lastInput===scope)publish({ error: error.message }); throw error; }
        finally { mutation = false; publish({ busy: false, action: null }); }
      };
      return { getSnapshot: () => snapshot, subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); }, load,
        refresh() { return load(lastInput, snapshot.selected?.record.id); }, select(id) { return load(lastInput, id); }, latest() { return load(lastInput); },
        prepare(args) { return mutate("prepareOrder", args); }, review(orderId) { return mutate("reviewOrder", { orderId }); },
        confirm(orderId, confirmationToken) { return mutate("confirmOrder", { orderId, confirmationToken, userConfirmed: true }); },
        cancel(orderId) { return mutate("cancelOrder", { orderId }); }, refreshPnl() { return mutate("refreshPnl", {}); },
        generate() { return mutate("generateRecommendations", {}); },
        async gapRisk(date, codes, signal) {
          const sessionId = lastInput?.sessionId;
          if (!sessionId) throw new Error("请先选择工作区");
          const rpc = (ctx.connection ?? ctx.get("connection"))?.rpc;
          const request = { sessionId, action: "score", date, codes: codes.join(",") };
          const result = await rpc.call("/api", "gapRisk/analyze", { args: { request } }, signal);
          if (!result.ok || result.value?.date !== date || !Array.isArray(result.value.rows)) {
            throw new Error(result.error?.message || "未收到当前交易日的低开风险");
          }
          return result.value.rows;
        },
        async ifindSetup(action, apiKey) {
          const sessionId = lastInput?.sessionId;
          if (!sessionId) throw new Error("请先选择工作区");
          const request = {sessionId,action,...(action==="save" && {confirmed:true,apiKey})};
          try {
            const status = await call("ifindSetup",request);
            if (lastInput?.sessionId === sessionId) publish({ifindSetup:status});
            return status;
          } catch (error) {
            // 不直接展示可能含请求正文的传输异常。
            if (error?.code === "overnight/backend-outdated") throw new Error("请重启「隔夜持股」插件后再检查 iFinD。");
            throw new Error("iFinD 检查未完成，请检查工作区和宿主连接。");
          }
        },
        closingData(action, input) { return mutate("closingData", { action, input }); },
        filterAudit(next){filters=next;return load(lastInput,snapshot.selected?.record.id);},
        research(args) {return mutate("evaluateOutcomes",args);},
        studyReport(args) {
          if (!lastInput?.sessionId) return Promise.reject(new Error("请先选择工作区"));
          return call("evaluateOutcomes", {...args,sessionId:lastInput.sessionId,action:"study",view:args.view??"coverage"});
        },
        evaluateOutcomes(limit = 80) { return mutate("evaluateOutcomes", { limit, action:"audit", includeStudy:true }); },
        stockDetails(args) {
          if (!lastInput?.sessionId) return Promise.reject(new Error("请先选择工作区"));
          const selected = snapshot.selected, screen = selected?.screen;
          const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Shanghai" }).format(new Date());
          if (screen && !screen.archive && args.recommendationId === selected.record.id && (selected.record.id !== snapshot.latestId || screen.tradeDate !== today)) {
            const pick = screen.top.find((p) => p.code === args.code);
            if (!pick) return Promise.reject(new Error("股票不在所选推荐批次中"));
            // 历史详情已由认证 dashboard 返回；只读取当时归档，不依赖新增行情 RPC。
            return Promise.resolve({ pick, historical: true, kline: pick.kline ?? [], minutes: pick.minutes ?? null, source: screen.source, warnings: [] });
          }
          return call("stockDetails", { ...args, sessionId: lastInput.sessionId });
        },
        orderDetails(orderId) { if (!lastInput?.sessionId) return Promise.reject(new Error("请先选择工作区")); return call("orderDetails", { orderId, sessionId: lastInput.sessionId }); },
        dispose() { generation++; controller?.abort(); listeners.clear(); } };
    }

    // BEGIN STITCH COMPONENTS
    const Sizing = (() => {
/** 金额按分计算。计划、订单和工作台试算共享这些纯函数。 */
function feeCents(side, gross, fees) {
  return Math.max(Math.round(gross*fees.commissionRate),Math.round(fees.minCommission*100))
    + Math.round(gross*fees.transferFeeRate) + (side==="sell" ? Math.round(gross*fees.stampDutyRate) : 0);
}
function pressureCents(priceCents, shares, gap, fees, bps=0) {
  if (!shares) return 0;
  const gross=priceCents*shares, exit=Math.floor(gross*(100-gap)/100);
  return gross-exit+feeCents("buy",gross,fees)+feeCents("sell",exit,fees)+Math.ceil((gross+exit)*bps/10000);
}
const riskLimit = (equityCents,pct)=>Math.floor(equityCents*pct/100);
const totalBudget = (capital,buffer,scale)=>Math.floor(capital*(100-buffer)*scale/100);

function tierForCount(count) {
  return count >= 2 ? "高" : count ? "偏高" : "常规";
}
function gapForTier(tier, risk) {
  if (!risk.tieredGap) return risk.fixedGap;
  return tier === "常规" ? risk.normalGap : tier === "偏高" ? risk.elevatedGap : risk.highGap;
}

// equity、capital 为元，账本占用及所有返回额度为分。
function budgetLimits(params, capital, account, scale, risk, planCap = Infinity) {
  const equity = Math.round((account?.equity ?? capital) * 100);
  const funds = Math.min(equity, Math.round(capital * 100));
  const single = riskLimit(equity, risk.singlePct), portfolio = riskLimit(equity, risk.portfolioPct);
  const budget = Math.min(planCap, totalBudget(funds, params.cashBufferPct, scale));
  const freeCash = (account?.cashCents ?? funds) - (account?.pendingCents ?? 0) - Math.ceil(equity * params.cashBufferPct / 100);
  return {
    single, portfolio, budget, baseBudget:totalBudget(funds,params.cashBufferPct,1),
    available:Math.max(0,Math.min(budget-(account?.occupiedCents??0),freeCash)),
    perNameCap:riskLimit(funds,params.maxPositionPct),
    remainingRisk:Math.max(0,portfolio-(account?.riskCents??0)),
  };
}

function sizeLots(price, targetBudget, gap, fees, bps, lossLimit) {
  const cents = Math.round(price * 100);
  if (!(cents > 0) || !Number.isSafeInteger(cents) || !Number.isSafeInteger(Math.round(targetBudget * 100))) {
    return { originalShares:0, shares:0, loss:0 };
  }
  // 以整手为单位二分搜索，避免低股价或大额输入造成逐手减仓卡顿。
  function lastFit(max, fits) {
    let lo = 0, hi = max;
    while (lo < hi) {
      const mid = Math.ceil((lo + hi) / 2);
      if (fits(mid * 100)) lo = mid;
      else hi = mid - 1;
    }
    return lo * 100;
  }
  const stress = n => pressureCents(cents,n,gap,fees,bps);
  const originalShares = lastFit(Math.max(0, Math.floor(targetBudget / price / 100)),
    n => n * price + feeCents("buy",Math.round(n * price * 100),fees)/100 <= targetBudget);
  const shares = lastFit(originalShares / 100, n => stress(n) <= lossLimit);
  return { originalShares, shares, loss:stress(shares) };
}

return { budgetLimits, sizeLots, pressureCents, gapForTier, tierForCount }; })();
    const formatStudy = (() => {
/** 纯序列化函数，由工作台与对话工具共用。只接受研究报告，不重新读取归档。 */
const fields = [
  "type","date","nextDay","group","arm","code","name","status","included","reason",
  "plannedShares","shares","buyTime","signalTime","sellTime","signalReason","delayed","estimatedAvg",
  "entryCents","closeCents","openCents","exitCents","amountCents","tailCents","overnightCents","morningCents",
  "grossCents","feesCents","slippageCents","netCents","tailPct","overnightPct","morningPct","returnPct","contributionBps",
  "deltaBps","rankA","rankB","score","rankScoreA","rankScoreB","award","gene","checkedDays",
  "markTime","markCents","marketValueCents","floatingCents","stressLossCents","capitalCents","regime",
  "mature","coverage","sample","runId","generatedAt","engine","setupKey","topN","studyOnly",
  "view","experiment","provider","board","decision","from","to","split","asOf","schemaVersion","pluginVersion","unit","demo"
];

function csvCell(value){
  if(value==null)return "";
  if(typeof value==="number")return Number.isFinite(value)?String(value):"";
  // 防止来源中的证券名或原因被表格软件解释为公式。数值型负盈亏保持数值。
  let text=String(value);
  if(/^[\s\u0000-\u001f]*[=+@\-＝＋－＠]/u.test(text))text="'"+text;
  return /[",\n\r]/.test(text)?'"'+text.replaceAll('"','""')+'"':text;
}

function csv({meta,daily,coverage}){
  const lines=[fields.join(",")],byDate=new Map(daily.map(d=>[d.date,d]));
  const append=row=>lines.push(fields.map(k=>csvCell(row[k])).join(","));
  for(const c of coverage){
    const d=byDate.get(c.date);
    const common={...meta,...c,included:!!d?.complete,engine:d?.engine,regime:d?.regime,capitalCents:d?.capitalCents,
      sample:meta.split?(c.date<meta.split?"in":"out"):null};
    if(!d?.complete)append({...common,type:"issue",status:c.state,reason:c.reason});
    if(!d)continue;
    const ranks=new Map(d.ranking.map(t=>[t.code,t]));
    for(const arm of meta.keys){
      const book=d.books[arm];
      // 每日差额只在 A 汇总行出现一次。排除日的组合收益留空，单笔保留可核实信息。
      append({...common,arm,type:"daily",status:c.state,reason:c.reason||
        (!book.outcomes.length?[...new Set(book.skipped.map(t=>t.reason))].join("，")||"无合格候选":""),
        ...(d.complete?book.amounts:{}),deltaBps:arm==="a"?d.delta?.bps:null});
      for(const t of book.outcomes){
        append({...common,...ranks.get(t.code),...t,arm,type:"trade"});
      }
    }
  }
  return lines.join("\r\n")+"\r\n";
}

function formatStudy(report,format){
  if(!["json","csv"].includes(format))throw Error("导出格式可选 json 或 csv");
  const {meta,summary,groups,coverage,daily,trades,issues}=report;
  if(!["segments","limit_up_ab","exits"].includes(meta?.view)||!meta.schemaVersion)
    throw Error("请升级插件并重新运行三段收益、涨停加分或卖点对照");
  // 仅允许研究字段进入文件，丢弃宿主附加的定时任务、工作区等状态。
  const payload={meta,summary,groups,coverage,daily,trades,issues};
  const filename=(meta.demo?"demo-":"")+"overnight-study-"+meta.from+"-"+meta.to+"-"+meta.view+"."+format;
  const mime=(format==="csv"?"text/csv":"application/json")+";charset=utf-8";
  return {filename,mime,format,meta,content:format==="csv"?csv(payload):JSON.stringify(payload,null,2)+"\n"};
}

return formatStudy; })();
// Bundled alongside ConfigEditor. Trial inputs are local and never become settings or orders.
function SettingsLayout({groups, activeId, onSelect, changedIds, invalidIds, footer}) {
  const {Card, Button} = WorkbenchUI;
  const active = groups.find(group => group.id === activeId) ?? groups[0];
  const select = (id, focus = false) => {
    onSelect(id);
    if (focus && typeof document !== "undefined") document.getElementById(id + "-tab")?.focus();
  };
  const navigate = (event, index) => {
    const offsets = {ArrowDown:1, ArrowRight:1, ArrowUp:-1, ArrowLeft:-1};
    let next;
    if (event.key === "Home") next = 0;
    else if (event.key === "End") next = groups.length - 1;
    else if (offsets[event.key]) next = (index + offsets[event.key] + groups.length) % groups.length;
    else return;
    event.preventDefault();
    select(groups[next].id, true);
  };
  return h("div", {className:"wb-settings"},
    h("div", {className:"oh-settings-layout"},
      h("nav", {className:"oh-settings-nav", "aria-label":"策略设置分类"},
        h("p", {className:"oh-settings-nav-title wb-small wb-muted"}, "设置分类"),
        h("div", {className:"oh-settings-tabs", role:"tablist", "aria-label":"策略设置分类"},
          groups.map((group, index) => {
            const changes = group.fields.filter(id => changedIds.includes(id)).length;
            const invalid = group.fields.some(id => invalidIds.includes(id));
            return h(Button, {key:group.id, quiet:true, className:"oh-settings-tab" + (invalid ? " invalid" : ""),
              id:group.id + "-tab", role:"tab", "aria-selected":active.id === group.id, "aria-controls":group.id,
              tabIndex:active.id === group.id ? 0 : -1, onClick:()=>select(group.id), onKeyDown:event=>navigate(event,index)},
              h("span", {className:"oh-settings-tab-number wb-mono", "aria-hidden":true}, String(index + 1).padStart(2,"0")),
              h("span", {className:"oh-settings-tab-label"}, group.short),
              invalid ? h("span", {className:"oh-settings-tab-state", "aria-label":"参数无效", title:"参数无效"}, "!")
                : changes ? h("span", {className:"oh-settings-tab-state", "aria-label":changes + " 项未保存", title:changes + " 项未保存"}, changes) : null);
          })),
        h("p", {className:"oh-settings-nav-help wb-small wb-muted"}, "切换分类保留草稿，保存后统一生效。")),
      h("div", {className:"oh-settings-content"},
        groups.map(group => h("div", {key:group.id, id:group.id, role:"tabpanel", "aria-labelledby":group.id + "-tab",
          hidden:active.id !== group.id, tabIndex:0, className:"oh-settings-panel"},
          h(Card, {title:group.title, subtitle:group.subtitle, action:group.action},
            h("div", {className:"wb-stack"}, group.extra ?? null,
              group.content ?? h("div", {className:"wb-fields"}, group.items),
              group.hint ? h("p", {className:"wb-small wb-muted"}, group.hint) : null, group.tools ?? null)))),
        footer)));
}

function settingInput(props, id, label, inactive = false) {
  const {draft, disabled, update, t, isInvalid} = props;
  return h(Field, {key:id, id, label, meta:FIELD_META[id], value:draft[id], disabled:disabled || inactive,
    onChange:update(id), t, invalid:isInvalid(id), switchStyle:props.switchStyle});
}
function localSelect(id, label, value, options, onChange, disabled = false) {
  return h("div", {className:"oh-field"}, h("label", {htmlFor:id}, label),
    h("div", {className:"oh-control"}, h("select", {id, value, disabled, onChange:e=>onChange(e.target.value)},
      options.map(([key,name])=>h("option", {key,value:key}, name)))));
}
const settingHelp = text => h("p", {className:"wb-small wb-muted"}, text);
const settingRule = text => h("p", {className:"oh-entry-rule wb-small"}, text);
const exactMoney = cents => Number.isFinite(cents)
  ? "¥" + (cents/100).toLocaleString("zh-CN", {minimumFractionDigits:2,maximumFractionDigits:2}) : "—";
function settingStats(items) {
  return h("div", {className:"oh-setting-stats"}, items.map(([label,value]) =>
    h("div", {key:label}, h("span", {className:"wb-small wb-muted"}, label), h("strong", {className:"wb-mono"}, value))));
}

function WatchSettings(props) {
  const { draft, t } = props;
  const enabled = draft["params.watch_enabled"];
  const limits = ["turnover_min","pct_max","watch_turnover_min","watch_pct_max"].map(k=>"params."+k);
  const [turn, gain, low, high] = limits.map(k=>Number(draft[k]));
  const ranges = [];
  if (low < turn) ranges.push("换手率 " + low + "% 至不足 " + turn + "%");
  if (high > gain) ranges.push("涨幅超过 " + gain + "% 至 " + high + "%");
  const rule = !enabled ? "已关闭，保留观察阈值。" : !limits.every(k=>validNumber(k,draft[k])) ? "请检查选股和观察池阈值。"
    : ranges.length ? ranges.join("，或") + "。其余初筛条件须满足。"
    : "观察范围没有超出正式初筛范围，观察池将为空。";
  return h("div", {className:"oh-risk-stack"},
    h("div",{className:"oh-risk-inputs"},
      settingInput({...props,switchStyle:true},"params.watch_enabled",t("watchEnabled")),
      settingInput(props,"params.watch_turnover_min",t("watchTurnover"),!enabled),
      settingInput(props,"params.watch_pct_max",t("watchChange"),!enabled)),
    settingRule(rule),
    settingHelp("保存后重新选股生效。观察股不参与评分和建仓。达到正式门槛后，仍需通过深度校验和排名。"));
}

function GeneSettings(props) {
  const {draft, disabled, update, state} = props;
  const v1 = draft["params.scoring_version"] === "v1";
  const mode = !draft["params.limit_up_enabled"] ? "off" : draft["params.limit_up_required"] ? "required" : "bonus";
  const inactive = v1 || mode === "off";
  const days = draft["params.limit_up_days"], bonus = draft["params.limit_up_bonus"];
  const rule = v1 ? "V1 不使用涨停因子。切回 V2 后恢复设置。" : inactive ? "已关闭排名加分与必选，保留回看天数和分值。"
    : !validNumber("params.limit_up_days", days) || !validNumber("params.limit_up_bonus", bonus)
    ? "回看天数填 1–120 的整数，加分填 0–100 的整数。"
    : "前 " + days + " 个交易日有收盘封板，排名加 " + bonus + " 分。" +
      (mode === "required" ? "未命中或未评估均剔除。" : "未命中或未评估不加分，仍可入选。");
  const screen = state?.selected?.screen;
  const old = (screen?.top ?? []).map(p=>p.factors?.limit_up_gene).filter(Boolean);
  const oldDays = old[0]?.params?.days;
  const stats = screen?.stats?.limitUp ?? (old.length && oldDays ? {
    days:oldDays, total:old.length, hits:old.filter(x=>x.pass===true).length,
    complete:old.filter(x=>x.checkedDays===oldDays).length, unknown:old.filter(x=>x.pass==null).length
  } : null);
  return h("div", {className:"oh-risk-stack"},
    h("div", {className:"oh-risk-inputs"},
      localSelect("oh-gene-mode","参与方式",mode,[["off","关闭"],["bonus","排名加分"],["required","必须满足并加分"]],update("geneMode"),disabled || v1),
      settingInput(props,"params.limit_up_days","回看交易日",inactive),
      settingInput(props,"params.limit_up_bonus","命中加分",inactive)),
    settingRule(rule),
    settingHelp("同一只股票多次封板只加一次。排名加分不计入建仓基础分或仓位权重。连板风险始终独立检查前 5 个交易日。"),
    stats ? h("section", {className:"oh-evidence"},
      h("h3",null, "已选批次 · ", screen.tradeDate, " · ", screen.stats?.limitUp ? "深度校验" : "候选榜已记录样本", " · 回看 ", stats.days, " 日"),
      settingStats([["完整覆盖", stats.complete + " / " + stats.total + " 只"], ["命中", stats.hits + " 只"],
        ["未命中", (stats.total-stats.hits-stats.unknown) + " 只"], ["未评估", stats.unknown + " 只"]]),
      settingHelp("有确切封板记录即可命中。未发现封板且覆盖不足记为未评估。此处保留原批次结果，修改草稿不会重扫。"))
      : settingHelp(screen ? "该批次未记录涨停评估结果，保存后重新选股可查看覆盖情况。" : "选股后可查看所选批次的覆盖和命中情况。"));
}

function IfindSettings(props) {
  const {draft, state} = props;
  const v1 = draft["params.scoring_version"] === "v1";
  const inactive = v1 || !draft["params.ifind_enabled"];
  const required = draft["params.ifind_required"], bonus = draft["params.ifind_bonus"];
  const switches = {...props, switchStyle:true};
  const screen = state?.selected?.screen, stats = screen?.stats?.ifind;
  const rule = v1 ? "切回 V2 后恢复基本面设置。" : inactive ? "已关闭。选股不查询 iFinD，保留加分和必选设置。"
    : !validNumber("params.ifind_bonus", bonus) ? "加分请填 0–100 的整数。"
    : "支持买入时排名加 " + bonus + " 分。" + (required ? "不支持买入或未评估均剔除。" : "不支持买入或未评估不加分，仍可入选。");
  return h("div", {className:"oh-risk-stack"},
    props.ifindTools ?? settingHelp("请在「隔夜持股 → 策略设置」中选择工作区，检查同花顺 iFinD 技能和 API 密钥。"),
    h("div", {className:"oh-risk-inputs"},
      settingInput(switches, "params.ifind_enabled", "启用 iFinD 基本面", v1),
      settingInput(switches, "params.ifind_required", "必须支持买入", inactive),
      settingInput(props, "params.ifind_bonus", "支持买入时的排名加分", inactive)),
    settingRule(rule),
    settingHelp("保存后重新选股生效。只使用选股日前已披露的财报，结论由本策略计算。加分不改变八步基础分和仓位权重。"),
    settingHelp("启用后，实时选股前先检查技能和 API 密钥。每批最多 5 只，每秒最多 2 次请求。查询超时或数据不全时标为未评估。"),
    stats ? h("section", {className:"oh-evidence"},
      h("h3",null,"已选批次 · ",screen.tradeDate," · ",stats.required ? "必须支持买入" : "排名加分"),
      settingStats([["深度校验",stats.total+" 只"],["支持买入",stats.hits+" 只"],
        ["不支持买入",stats.misses+" 只"],["未评估",stats.unknown+" 只"]])) : null);
}

function riskScenario(draft, state) {
  const number = id => Number(draft[id]);
  const tieredGap = draft["risk.tieredGap"];
  const gaps = tieredGap ? ["normalGap","elevatedGap","highGap"] : ["fixedGap"];
  const fields = ["capital","topN","maxPositionPct","cashBufferPct","risk.singlePct","risk.portfolioPct",
    ...gaps.map(k=>"risk."+k),"risk.slippageBps",
    "fees.commissionRate","fees.minCommission","fees.stampDutyRate","fees.transferFeeRate"];
  if (!fields.every(id=>validNumber(id,draft[id]))) return null;
  const risk = {tieredGap,...Object.fromEntries(["singlePct","portfolioPct",...gaps].map(k=>[k,number("risk."+k)]))};
  if (tieredGap && (risk.normalGap > risk.elevatedGap || risk.elevatedGap > risk.highGap)) return null;
  const fees = Object.fromEntries(fields.filter(k=>k.startsWith("fees.")).map(k=>[k.slice(5),number(k)]));
  const bps = Number((number("risk.slippageBps") / FIELD_META["risk.slippageBps"].scale).toPrecision(15));
  const params = {cashBufferPct:number("cashBufferPct"),maxPositionPct:number("maxPositionPct")};
  const capital = number("capital");
  const regime = state?.selected?.screen?.market?.regime ?? state?.selected?.plan?.regime;
  const control = draft["params.scoring_version"] === "v2" && draft["params.regime_control"];
  const scale = control && Number.isFinite(regime?.budgetScale) ? Math.max(0,Math.min(1,regime.budgetScale)) : 1;
  const exp = state?.exposure;
  const sameMode = ["ready","loading"].includes(state?.status) && state.account && !!state.account.research === draft["risk.research"];
  const usable = sameMode && Number.isFinite(exp?.equity) && exp.exposures?.every(x=>x.tier && x.priceCents>0 && x.shares>0);
  // Revalue existing holdings and pending buys with the edited gaps, fees and slippage.
  const account = usable ? {...exp, riskCents:exp.exposures.reduce((sum,x)=>{
    const tier = tieredGap && x.noteCount != null ? Sizing.tierForCount(x.noteCount) : x.tier;
    return sum + Sizing.pressureCents(x.priceCents,x.shares,Sizing.gapForTier(tier,risk),fees,bps);
  },0)} : null;
  const limits = Sizing.budgetLimits(params,capital,account,scale,risk);
  return {risk, fees, bps, account, limits, equity:account?.equity ?? capital, scale, regime:control ? regime : null};
}

function LotTrial({draft, scenario, screen}) {
  const picks = (screen?.top ?? []).filter(p=>p.price>0);
  const [source, setSource] = React.useState(picks[0]?.code ?? "");
  const [manual, setManual] = React.useState("20");
  const [override, setOverride] = React.useState("");
  const pick = picks.find(p=>p.code===source);
  const price = pick ? pick.price : Number(manual);
  const tiered = draft["risk.tieredGap"];
  const tier = override || (pick?.risk?.tier === "统一" ? Sizing.tierForCount(pick.risk.notes.length) : pick?.risk?.tier) || "常规";
  const changeSource = value => { setSource(value); setOverride(""); };
  let result = null;
  if (scenario && price>0 && Number.isSafeInteger(Math.round(price*100)) && Math.abs(price*100-Math.round(price*100))<1e-6) {
    const {risk,fees,bps,account,limits,regime,scale} = scenario;
    const gap = Sizing.gapForTier(tier,risk);
    const held = account?.exposures ?? [];
    const blocked = held.length >= Number(draft.topN) ? "持仓及待确认名额已满" :
      pick && held.some(x=>x.code===pick.code) ? "已持有或待确认，不重复建仓" : "";
    const target = blocked ? 0 : Math.min(limits.available,limits.perNameCap,limits.budget/(draft["risk.redistribute"] ? 1 : Number(draft.topN)));
    const cap = Math.min(limits.single,limits.remainingRisk);
    const lots = Sizing.sizeLots(price,target/100,gap,fees,bps,cap);
    const one = Sizing.pressureCents(Math.round(price*100),100,gap,fees,bps);
    const reason = blocked || (!lots.originalShares ? "资金不足一手（含买入费用）" :
      lots.shares < lots.originalShares ? (cap===limits.remainingRisk ? "受组合剩余风险限制" : "受单票压力上限限制") : "受资金和整手限制");
    result = h("div",{className:"oh-risk-stack","aria-live":"polite"},
      settingHelp((regime?.label ?? "未应用市场缩放") + " × " + scale + " · 单票资金上限 " + exactMoney(Math.floor(target)) +
        " · 可承担压力 " + exactMoney(cap) + " · 跌幅 " + gap + "%"),
      settingStats([["仅按资金", lots.originalShares + " 股"], ["压力约束后",lots.shares + " 股"],
        ["单买一手的压力损失",exactMoney(one)], ["本次压力损失",exactMoney(lots.loss)]]),
      settingRule(reason + "。按单只入选、100 股一手试算，含买卖费用和双边滑点。"));
  }
  return h("section",{className:"oh-entry active oh-trial",id:"oh-trial"},
    h("div",{className:"wb-between"},h("h3",null,"单票仓位试算"),h("span",{className:"wb-badge neutral"},"仅试算 · 不下单")),
    h("div",{className:"oh-risk-inputs"},
      localSelect("oh-trial-source",screen ? "价格来源 · " + screen.tradeDate : "价格来源",pick?.code ?? "",
        [["","自定义价格"],...picks.map(p=>[p.code,p.name+" · "+p.code])],changeSource),
      h("div",{className:"oh-field"},h("label",{htmlFor:"oh-trial-price"}, "每股价格（元）"),
        h("div",{className:"oh-control"},h("input",{id:"oh-trial-price",type:"number",min:0.01,step:0.01,value:pick ? price : manual,disabled:!!pick,onChange:e=>setManual(e.target.value)}))),
      tiered ? localSelect("oh-trial-tier","压力档位",tier,[["常规","常规"],["偏高","偏高"],["高","高风险"]],setOverride) : null),
    pick && tiered ? settingHelp("批次档位 · " + (pick.risk?.tier ?? "未记录，默认试算常规") + "　" +
      (pick.risk?.notes?.join("、") || "已评估项未触发预警") +
      (pick.tail?.limitUpCoverage == null ? " · 旧批次未记录独立连板覆盖" : pick.tail.consecutive === null ? " · 连板未评估" : "")) : null,
    result ?? settingHelp("请检查价格（精确到分）、资金、压力跌幅与费用设置。"),
    settingHelp((pick ? "采用批次快照价格。" : "") + "实际计划还会检查建仓资格、相关性、多票权重和过滤前预算。"));
}

function RiskSettings(props) {
  const {draft,state} = props;
  const research = draft["risk.research"];
  const tiered = draft["risk.tieredGap"];
  const scenario = riskScenario(draft,state);
  const limits = scenario?.limits, occupied = scenario?.account?.riskCents ?? 0;
  const screen = state?.selected?.screen;
  const input = (key,label) => settingInput(props,"risk."+key,label);
  const row = (...children) => h("div",{className:"oh-risk-inputs"},...children);
  const section = (title,...children) => h("section",{className:"oh-entry"},h("h3",null,title),...children);
  return h("div",{className:"oh-risk-stack"},
    h("div",{className:"oh-risk-grid"},
      section("账户与执行模式",
        input("research","独立研究模式"),
        h("p",{className:research ? "wb-notice" : "wb-notice ok"}, research
          ? "独立研究 · 资金与持仓独立，共享推荐。允许盘后或计划外模拟，压力预算仅供参考。仍校验交易日、T+1、现金和仓位。"
          : "实时模拟 · 只按有效计划在买入窗口内建仓。下单和确认时复核账户与行情。"),
        input("quoteSeconds","实时报价有效期"),
        settingHelp("实时模式从行情时间起计，限制选股快照和交易报价。研究订单从创建或重新报价起 120 秒内确认。")),
      section("隔夜风险预算",
        scenario ? settingRule((scenario.account ? (research ? "研究账户" : "实时模拟账户") + "净资产 " : "示例 · 未读取同模式账户，按策略本金 ") + exactMoney(scenario.equity*100))
          : settingHelp("请检查资金、费用与压力跌幅。" + (tiered ? "常规 ≤ 偏高 ≤ 高风险。" : "")),
        row(input("singlePct","单票上限 · 净资产占比"),input("portfolioPct","组合上限 · 净资产占比")),
        limits ? settingStats([["单票上限",exactMoney(limits.single)],["组合上限",exactMoney(limits.portfolio)],
          ["已占用压力",exactMoney(occupied)], ["组合剩余风险",exactMoney(limits.remainingRisk)]]) : null,
        limits && occupied > limits.portfolio ? h("p",{className:"wb-notice error"},"组合压力已超额 ",exactMoney(occupied-limits.portfolio)) : null,
        settingHelp("占用含持仓和待确认买入，按草稿重估。单票还受组合剩余风险限制。")),
      section("压力跌幅",
        input("tieredGap","启用压力跌幅分档"),
        tiered ? row(input("normalGap","常规 · 0 项"),input("elevatedGap","偏高 · 1 项"),input("highGap","高风险 · ≥2 项"))
          : input("fixedGap","统一压力跌幅"),
        settingHelp(tiered ? "每满足一条计一项。振幅 ≥ 7%、MA20 正乖离 > 12%、选股日前 5 个交易日中相邻两日收盘封板、高点回落 > 1.5%、最近 5 分钟下跌且成交量 ≥ 前 5 分钟的 1.5 倍。"
          : "所有股票采用同一跌幅估算压力损失，风险提示不调整跌幅。"),
        settingHelp("保存后重新选股生效。实际亏损可能超过估算值。")),
      section("仓位分配与成本",
        input("redistribute","允许使用空余名额预算"),
        settingHelp(draft["risk.redistribute"] ? "可重分配空余名额预算，仍受单票市值、现金和压力上限约束。"
          : "每只最多使用市场调整后预算的 1 / " + (draft.topN || "持股上限") + "，过滤后不追加分配。"),
        input("slippageBps","单边滑点"),
        settingHelp((validNumber("risk.slippageBps",draft["risk.slippageBps"]) ? Number((+draft["risk.slippageBps"]*100).toPrecision(15))+" 基点。" : "") +
          "买卖两端各计一次，用于压力估算与研究回测。模拟成交按确认报价记账。"))),
    h(LotTrial,{key:state?.selected?.record?.id ?? "custom",draft,scenario,screen}));
}

/** Stitch component structures and live workbench. Bundled into the host's single-file client. */
function createWorkbench(React, services) {
  const h = React.createElement;
  const { useSnapshot, pickForm, configService, ConfigEditor, StyleTag, PanelIcon, entrySummary, Sizing, formatStudy } = services;
  const STEP_KEYS = ['s1', 's2', 's3', 's4', 's5', 's6', 's7', 's8'];
  const date = (value = new Date()) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Shanghai' }).format(new Date(value));
  const shiftDate = (days) => date(Date.now() + days * 86400000);
  const time = (value, full = true) => {
    if (!value) return '—';
    const raw = String(value);
    if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw + ' CST · 仅行情日期';
    if (/^\d{14}$/.test(raw)) return `${raw.slice(0,4)}-${raw.slice(4,6)}-${raw.slice(6,8)} ${raw.slice(8,10)}:${raw.slice(10,12)}:${raw.slice(12,14)} CST`;
    const instant = new Date(value);
    if (!Number.isFinite(instant.getTime())) return raw;
    return new Intl.DateTimeFormat('zh-CN', { timeZone: 'Asia/Shanghai', ...(full ? { year:'numeric',month:'2-digit',day:'2-digit' } : {}), hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23' }).format(instant) + ' CST';
  };
  const shortTime = (value) => {
    if (!value) return '—';
    const raw = String(value);
    if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw.slice(5);
    if (/^\d{14}$/.test(raw)) return `${raw.slice(4,6)}-${raw.slice(6,8)} ${raw.slice(8,10)}:${raw.slice(10,12)}`;
    const instant = new Date(value);
    if (!Number.isFinite(instant.getTime())) return raw;
    return new Intl.DateTimeFormat('zh-CN', { timeZone: 'Asia/Shanghai', month:'2-digit', day:'2-digit', hour:'2-digit', minute:'2-digit', hourCycle:'h23' }).format(instant).replace('/', '-');
  };
  const number = (v, digits = 2) => v == null || !Number.isFinite(Number(v)) ? '—' : Number(v).toLocaleString('zh-CN', { minimumFractionDigits:digits, maximumFractionDigits:digits });
  const money = (v) => {
    if (v == null || !Number.isFinite(Number(v))) return '—';
    const n = Number(v);
    return (n < 0 ? '-¥' : '¥') + number(Math.abs(n));
  };
  const signedMoney = (v) => {
    if (v == null || !Number.isFinite(Number(v))) return '—';
    const n = Number(v);
    return (n > 0 ? '+¥' : n < 0 ? '-¥' : '¥') + number(Math.abs(n));
  };
  const pct = (v) => v == null || !Number.isFinite(Number(v)) ? '—' : (Number(v) > 0 ? '+' : '') + number(v) + '%';
  const score = (p) => p.score ?? p.quant_score;
  const scoreText = v => number(v, Number.isInteger(v) ? 0 : 2);
  // 既有批次未保存 score_max，沿用原来的百分制。
  const baseScoreText = p => scoreText(score(p)) + ' / ' + (p.score_max ?? 100);
  const toiText = t => t.value == null ? '未评估' : number(t.value, 4) + (t.penalty ? ' · −' + t.penalty + ' 分' : ' · 不扣分');
  const toiBadge = p => p.toi ? h('div', { className:'wb-small', title:p.toi.reason || p.toi.eventCount + ' 次事件' },
    h(Badge, {tone:p.toi.penalty ? 'warning' : 'neutral'}, 'TOI ', toiText(p.toi))) : null;
  const rankCell = p => h('div', { className: 'wb-mono' },
    h('strong', { style: { color: 'var(--t-primary)' } }, scoreText(p.rank_score ?? score(p))),
    p.rank_score != null ? h('div', { className: 'wb-small wb-muted' }, '基础 ', scoreText(score(p)), ' + ', p.factor_bonus) : null, toiBadge(p));
  const ifindBadge = f => f ? h('div', {className:'wb-small',title:f.desc},
    h(Badge, {tone:f.pass ? 'primary' : 'warning'}, '基本面 · ', f.value)) : null;
  const factorCell = p => Object.values(p.factors ?? {}).map(f =>
    h('div', { key: f.id, className: 'wb-small', title: f.desc }, h(Badge, {
      tone: f.pass ? 'primary' : f.pass === null ? 'warning' : 'neutral',
    }, f.name, ' · ', f.value, f.awarded ? ' +' + f.awarded : ''), h('div', { className: 'wb-muted wb-factor-text' }, f.desc)));
  const streakEvidence = p => {
    const t=p.tail;
    if (!Number.isInteger(t?.limitUpCoverage)) return '旧批次未记录独立连板覆盖';
    const status=t.consecutive === null ? '连板未评估' : t.consecutive ? '确认连板' : '未发现连板';
    return status + ' · 已覆盖 ' + t.limitUpCoverage + '/5 日' + (t.limitUpDays?.length ? ' · 封板日 ' + t.limitUpDays.join('、') : '');
  };
  const change = (p) => p.pct ?? p.pctChange;
  const mono = (v, props = {}) => h('span', { className: 'wb-mono', ...props }, v);
  const pnl = (v, percent = false, withYuan = false) => h('span', { className: 'wb-mono ' + (v > 0 ? 'wb-rise' : v < 0 ? 'wb-fall' : '') }, percent ? pct(v) : withYuan ? signedMoney(v) : (v > 0 ? '+' : '') + number(v));
  const statusNames = { pending:'待确认', filled:'已成交', cancelled:'已取消', expired:'已过期' };
  const actionable = (o) => ['pending', 'expired'].includes(o.status);
  const sourceName = (id) => id === 'tencent' ? '腾讯财经' : id === 'klineapi' ? 'KLineAPI' : id === 'ifind' ? 'iFinD' : id || '尚无行情';
  const REGIME_TONES = { strong: 'primary', neutral: 'neutral', weak: 'warning', avoid: 'danger' };
  const REGIME_LABELS = { strong: '强势可配', neutral: '震荡适度', weak: '弱势减仓', avoid: '普跌避险', unknown: '未记录情绪' };
  const scoringLabel = (v) => v === 'v1' ? 'v1 基准' : 'v2 增强';
  const regimeBadge = (regime) => {
    if (!regime || !regime.level) return null;
    const text = (regime.label ?? REGIME_LABELS[regime.level] ?? regime.level) + (Number.isFinite(regime.budgetScale) ? ` · ${Math.round(regime.budgetScale * 100)}%预算` : '');
    return h(Badge, { tone: REGIME_TONES[regime.level] ?? 'neutral' }, text);
  };

  function Button({ children, primary, quiet, icon, sm, className = '', ...props }) {
    return h('button', {
      type: 'button',
      className: 'wb-button ' + (primary ? 'primary ' : '') + (quiet ? 'quiet ' : '') + (icon ? 'icon ' : '') + (sm ? 'sm ' : '') + className,
      ...props,
    }, children);
  }
  function Badge({ children, tone = '' }) { return h('span', { className: 'wb-badge ' + tone }, children); }
  function Notice({ children, tone = '', ...props }) { return h('div', { className: 'wb-notice ' + tone, role: tone === 'error' ? 'alert' : 'status', ...props }, children); }
  function Card({ title, subtitle, action, children, className = '', body = true }) {
    return h('section', { className: 'wb-card ' + className },
      title || action ? h('header', { className: 'wb-card-head wb-between' }, h('div', null, h('h2', null, title), subtitle ? h('p', { className: 'wb-small wb-muted' }, subtitle) : null), action) : null,
      body ? h('div', { className: 'wb-card-body' }, children) : children);
  }
  function Tabs({ items, value, onChange, label = '页面导航' }) {
    return h('div', { className: 'wb-tabs', role: 'tablist', 'aria-label': label }, items.map((item) =>
      h('button', { type: 'button', key: item.id, className: 'wb-tab', role: 'tab', 'aria-selected': value === item.id, onClick: () => onChange(item.id) },
        item.label, item.count ? h(Badge, { tone: 'warning' }, mono(item.count)) : null)));
  }
  function Table({ columns, rows, rowKey = (r) => r.id ?? r.code, onRow, selected, empty = '暂无记录', dense = false }) {
    return h('div', { className: 'wb-table-wrap' }, h('table', { className: 'wb-table' + (dense ? ' dense' : '') },
      h('thead', null, h('tr', null, columns.map((c) => h('th', { key: c.key, scope: 'col', className: c.numeric ? 'numeric' : '' }, c.header ?? c.label)))),
      h('tbody', null, rows.length ? rows.map((r, i) =>
        h('tr', {
          key: rowKey(r),
          className: (onRow ? 'clickable ' : '') + (selected === rowKey(r) ? 'selected' : ''),
          tabIndex: onRow ? 0 : undefined,
          'aria-label': onRow ? '查看 ' + (r.name || r.code || r.tradeDate) : undefined,
          onClick: onRow ? (event) => { if (event.target.closest('button,input,a,select')) return; onRow(r); } : undefined,
          onKeyDown: onRow ? (event) => { if (event.target !== event.currentTarget) return; if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); onRow(r); } } : undefined,
        }, columns.map((c) => h('td', { key: c.key, 'data-label':c.mobileLabel, className: c.numeric ? 'numeric' : '' }, c.render ? c.render(r, i) : r[c.key])))) :
        h('tr', null, h('td', { colSpan: columns.length }, h('div', { className: 'wb-empty' }, empty))))));
  }
  function Modal({ id, title, headAction, footer, children, onClose, wide, drawer, locked, backdropClose = false }) {
    React.useEffect(() => {
      const previous = document.activeElement, dialog = document.getElementById(id);
      dialog?.focus();
      const keydown = (event) => {
        if (event.key === 'Escape' && !locked) { event.stopPropagation(); onClose(); }
        if (event.key !== 'Tab') return;
        const targets = [...(dialog?.querySelectorAll('button:not(:disabled),input:not(:disabled),select:not(:disabled),[tabindex="0"]') ?? [])];
        const first = targets[0], last = targets.at(-1);
        if (event.shiftKey && (document.activeElement === first || document.activeElement === dialog)) { event.preventDefault(); last?.focus(); }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
      };
      dialog?.addEventListener('keydown', keydown);
      return () => { dialog?.removeEventListener('keydown', keydown); previous?.isConnected && previous.focus(); };
    }, [id, locked]);
    return h('div', {
      className: 'wb-overlay',
      onClick: (event) => { if (backdropClose && !locked && event.target === event.currentTarget) onClose(); },
    }, h('section', { id, role: 'dialog', 'aria-modal': true, 'aria-labelledby': id + '-title', tabIndex: -1, className: 'wb-modal ' + (wide ? 'wide ' : '') + (drawer ? 'drawer' : '') },
      h('header', { className: 'wb-modal-head wb-between' },
        h('h2', { id: id + '-title' }, title),
        h('div', { className: 'wb-row' }, headAction, h(Button, { icon: true, 'aria-label': '关闭', disabled: locked, onClick: onClose }, '×'))),
      h('div', { className: 'wb-modal-body' }, children),
      footer ? h('footer', { className: 'wb-modal-foot' }, footer) : null));
  }
  function Empty({ title, description, action }) {
    return h('div', { className: 'wb-empty' }, h('span', { className: 'wb-empty-symbol', 'aria-hidden': true }, '◇'), h('h2', null, title), h('p', null, description), action);
  }
  function StepDots({ steps }) {
    return h('span', { className: 'wb-step-dots', 'aria-label': '八步状态' }, STEP_KEYS.map((k) => {
      const s = steps?.[k];
      const cls = s?.pass === true ? 'pass' : s?.pass === false ? 'fail' : 'na';
      const tip = s ? `${s.name}：${s.pass === true ? '通过' : s.pass === false ? '未通过' : '未评估'} (${s.score}/${s.max})` : `${k.toUpperCase()} 未保存`;
      return h('span', { key: k, className: 'wb-step-dot ' + cls, title: tip });
    }));
  }
  function Metrics({ account }) {
    const posCost = (account?.positions ?? []).reduce((sum, p) => sum + (Number(p.cost) || (Number(p.averageCost) || 0) * (Number(p.shares) || 0)), 0);
    const unrealPct = posCost > 0 && account?.unrealizedPnl != null ? account.unrealizedPnl / posCost * 100 : null;
    const realPct = account?.initialCapital > 0 && account?.realizedPnl != null ? account.realizedPnl / account.initialCapital * 100 : null;
    const cards = [
      ['总权益', money(account?.equity), '含当前持仓估值', null, null],
      ['账面现金', money(account?.cash), account?.research?'独立研究资金':'待确认买单已预留额度', null, null],
      ['当前浮动盈亏', signedMoney(account?.unrealizedPnl), '按最近一次有效估值', account?.unrealizedPnl, unrealPct],
      ['累计已实现盈亏', signedMoney(account?.realizedPnl), '已扣除买卖费用', account?.realizedPnl, realPct],
    ];
    return h('div', { className: 'wb-metrics' }, cards.map(([label, value, foot, amount, subPct]) =>
      h(Card, { key: label, className: 'wb-metric', body: false },
        h('span', { className: 'wb-small wb-muted' }, label),
        h('strong', { className: 'wb-metric-value ' + (amount > 0 ? 'wb-rise' : amount < 0 ? 'wb-fall' : '') },
          value,
          subPct != null ? h('span', { className: 'wb-metric-subpct' }, pct(subPct)) : null),
        h('span', { className: 'wb-small wb-muted' }, foot))));
  }
  function Steps({ pick }) {
    const entries = Object.entries(pick.steps ?? {});
    const render = ([key, s]) => h('section', { key, className: 'wb-step' },
      h('div', { className: 'wb-between' }, h('h3', null, s.name),
        h('div', { className: 'wb-row' },
          h(Badge, { tone: s.pass === true ? 'primary' : s.pass === false ? 'danger' : 'warning' }, s.pass === true ? '通过' : s.pass === false ? '未通过' : '未评估'),
          mono(`${scoreText(s.score)} / ${number(s.max, 0)}`))),
      h('div', { className: 'wb-score-track' + (s.pass === false ? ' fail' : '') }, h('span', { style: { width: Math.min(100, Math.max(0, s.max > 0 ? s.score / s.max * 100 : 0)) + '%' } })),
      h('p', { className: 'wb-small wb-muted' }, '实际值：', mono(s.value ?? '—'), ' · ', s.desc));
    return h('div', { className: 'wb-stack' }, entries.length ? h('div', { className: 'wb-stack' },
      h('h3', null, '八步校验'), entries.filter(([key]) => key.startsWith('s')).map(render),
      h('h3', null, '基础分附加项'), entries.filter(([key]) => !key.startsWith('s')).map(render)) :
      h(Notice, { tone: 'info' }, '这份记录没有逐步评分数据'),
      h('p', { className: 'wb-small wb-muted' }, '总分用于策略排序，不表示上涨概率。'));
  }
  const fmtVol = (v) => {
    if (v == null || !Number.isFinite(Number(v))) return '—';
    const n = Number(v);
    if (n >= 1e4) return number(n / 1e4, 1) + '万手';
    return number(n, 0) + '手';
  };
  function Chart({ points, candles, label, gap = false, wide = false, refPrice, tailIndex = -1, kind, baseCapital }) {
    const [hover, setHover] = React.useState(null);
    const valid = (points ?? []).filter((p) => Number.isFinite(p.y));
    React.useEffect(() => { setHover(null); }, [label, valid.length]);
    if (!valid.length) return h(Empty, { title: '暂无图表数据', description: '等待有效行情或估值快照。' });
    const hasVol = valid.some((p) => Number.isFinite(p.vol) && p.vol > 0);
    const width = wide ? 1040 : 560, right = 24, top = 16;
    const priceBottom = hasVol ? 178 : (wide ? 206 : 186);
    const volTop = 194, volBottom = 246;
    const height = hasVol ? 274 : (wide ? 240 : 220);
    const ys = valid.flatMap((p) => [p.y, p.avg, ...(p.ma ?? []), ...(candles ? [p.open, p.high, p.low] : [])].filter(Number.isFinite));
    if (Number.isFinite(refPrice)) ys.push(refPrice);
    let min = Math.min(...ys), max = Math.max(...ys);
    if (min === max) { const delta = Math.max(1, Math.abs(min) * 0.005); min -= delta; max += delta; }
    const pad = (max - min) * 0.1; min -= pad; max += pad;
    const ticks = [0, 1, 2, 3].map((i) => min + (max - min) * i / 3);
    const maxTickChars = Math.max(...ticks.map((v) => number(v).length));
    const left = Math.max(66, Math.round(maxTickChars * 7.6 + 18));
    const xmin = Math.min(...valid.map((p) => p.x)), xmax = Math.max(...valid.map((p) => p.x));
    const x = (p) => valid.length === 1 ? left + (width - left - right) / 2 : left + (p.x - xmin) / Math.max(1, xmax - xmin) * (width - left - right);
    const y = (v) => top + (max - v) / (max - min) * (priceBottom - top);
    const maxVol = hasVol ? Math.max(...valid.map((p) => Number.isFinite(p.vol) ? p.vol : 0), 1) : 1;
    const vy = (v) => volBottom - Math.max(0, v) / maxVol * (volBottom - volTop);
    const segments = []; let segment = [];
    for (const p of valid) {
      if (gap && segment.length && (date(p.x) !== date(segment.at(-1).x) || p.x - segment.at(-1).x > 6 * 3600000)) { segments.push(segment); segment = []; }
      segment.push(p);
    }
    if (segment.length) segments.push(segment);
    const path = (items, key) => items.filter((p) => Number.isFinite(key(p))).map((p, i) => (i ? 'L' : 'M') + x(p).toFixed(2) + ',' + y(key(p)).toFixed(2)).join(' ');
    const area = (items) => items.length < 2 ? '' : path(items, (p) => p.y) + ` L${x(items.at(-1)).toFixed(2)},${priceBottom.toFixed(2)} L${x(items[0]).toFixed(2)},${priceBottom.toFixed(2)} Z`;
    const xLabels = valid.length === 1 ? [[valid[0], 'middle']] : [[valid[0], 'start'], [valid[Math.floor(valid.length / 2)], 'middle'], [valid.at(-1), 'end']];
    const tailPoint = !candles && tailIndex >= 0 && tailIndex < valid.length ? valid[tailIndex] : null;
    const onMove = (event) => {
      const rect = event.currentTarget?.getBoundingClientRect?.();
      if (!rect || !rect.width) return;
      const sx = (event.clientX - rect.left) / rect.width * width;
      let best = 0, dist = Infinity;
      for (let i = 0; i < valid.length; i++) {
        const d = Math.abs(x(valid[i]) - sx);
        if (d < dist) { dist = d; best = i; }
      }
      setHover((prev) => prev === best ? prev : best);
    };
    const activeIdx = hover != null && hover >= 0 && hover < valid.length ? hover : valid.length - 1;
    const ap = valid[activeIdx];
    const apDeltaPct = candles && ap.open > 0 ? (ap.y - ap.open) / ap.open * 100 :
      Number.isFinite(refPrice) && refPrice > 0 ? (ap.y - refPrice) / refPrice * 100 :
      kind === 'valuation' && Number.isFinite(baseCapital) && baseCapital > 0 ? (ap.y - baseCapital) / baseCapital * 100 : null;
    const readout = candles ? h('div', { className: 'wb-chart-readout' },
      h('span', { className: 'wb-muted' }, ap.label),
      h('span', null, '开 ', number(ap.open)),
      h('span', null, '高 ', number(ap.high)),
      h('span', null, '低 ', number(ap.low)),
      h('span', { className: ap.y >= ap.open ? 'wb-rise' : 'wb-fall' }, '收 ', number(ap.y), apDeltaPct != null ? ` (${pct(apDeltaPct)})` : ''),
      Number.isFinite(ap.vol) ? h('span', { className: 'wb-muted' }, '量 ', fmtVol(ap.vol)) : null,
      Number.isFinite(ap.ma?.[0]) ? h('span', { style: { color: 'var(--t-warning)' } }, 'MA5 ', number(ap.ma[0])) : null,
      Number.isFinite(ap.ma?.[1]) ? h('span', { style: { color: 'var(--t-primary)' } }, 'MA10 ', number(ap.ma[1])) : null,
      Number.isFinite(ap.ma?.[2]) ? h('span', { style: { color: 'var(--t-tertiary)' } }, 'MA20 ', number(ap.ma[2])) : null) :
      kind === 'valuation' ? h('div', { className: 'wb-chart-readout' },
        h('span', { className: 'wb-muted' }, hover != null ? '采样 ' : '最新 ', ap.fullLabel ?? ap.label),
        h('span', null, '账户权益 ', money(ap.y)),
        apDeltaPct != null ? h('span', { className: apDeltaPct > 0 ? 'wb-rise' : apDeltaPct < 0 ? 'wb-fall' : '' }, '较初始 ', pct(apDeltaPct)) : null) :
      h('div', { className: 'wb-chart-readout' },
        h('span', { className: 'wb-muted' }, ap.label),
        h('span', { className: apDeltaPct > 0 ? 'wb-rise' : apDeltaPct < 0 ? 'wb-fall' : '' }, '现价 ', money(ap.y), apDeltaPct != null ? ` (${pct(apDeltaPct)})` : ''),
        Number.isFinite(ap.avg) ? h('span', { style: { color: 'var(--t-warning)' } }, '均价 ', money(ap.avg)) : null,
        Number.isFinite(ap.vol) && ap.vol > 0 ? h('span', { className: 'wb-muted' }, '量 ', fmtVol(ap.vol)) : null);
    const barW = Math.max(2, Math.min(8, (width - left - right) / Math.max(1, valid.length) * 0.62));
    return h('div', { className: 'wb-chart-box' },
      readout,
      h('svg', { viewBox: `0 0 ${width} ${height}`, className: 'wb-chart', role: 'img', 'aria-label': label, onMouseMove: onMove, onMouseLeave: () => setHover(null) },
        ticks.map((v, i) => h('g', { key: 'grid' + i },
          h('line', { x1: left, x2: width - right, y1: y(v), y2: y(v), className: 'wb-chart-grid' }),
          h('text', { x: left - 10, y: y(v) + 4, textAnchor: 'end' }, number(v)))),
        Number.isFinite(refPrice) && refPrice >= min && refPrice <= max ? h('g', { key: 'ref' },
          h('line', { x1: left, x2: width - right, y1: y(refPrice), y2: y(refPrice), className: 'wb-chart-ref' }),
          h('text', { x: width - right - 2, y: y(refPrice) - 4, textAnchor: 'end' }, '昨收 ' + number(refPrice))) : null,
        tailPoint ? h('g', { key: 'tail' },
          h('line', { x1: x(tailPoint), x2: x(tailPoint), y1: top, y2: hasVol ? volBottom : priceBottom, className: 'wb-chart-ref' }),
          h('text', { x: Math.min(x(tailPoint) + 4, width - right - 34), y: top + 12, textAnchor: 'start' }, '14:30')) : null,
        candles ? valid.map((p, i) => h('g', { key: 'candle' + i, className: p.y >= p.open ? 'wb-chart-up' : 'wb-chart-down' },
          h('line', { x1: x(p), x2: x(p), y1: y(p.high), y2: y(p.low) }),
          h('rect', { x: x(p) - barW / 2, y: Math.min(y(p.open), y(p.y)), width: barW, height: Math.max(1.5, Math.abs(y(p.open) - y(p.y))) }))) :
          segments.map((items, i) => h('g', { key: 'seg' + i },
            items.length > 1 ? h('path', { d: area(items), className: 'wb-chart-area' }) : null,
            items.length > 1 ? h('path', { d: path(items, (p) => p.y), className: 'wb-chart-line' }) : null,
            kind === 'valuation' || items.length === 1 ? items.map((pt, j) => h('circle', { key: 'pt' + j, cx: x(pt), cy: y(pt.y), r: items.length === 1 ? 3.5 : 2.8, fill: 'var(--t-primary)' })) : null)),
        [0, 1, 2].map((i) => h('path', { key: 'ma' + i, d: path(valid, (p) => candles ? p.ma?.[i] : i === 0 ? p.avg : undefined), className: i === 0 ? 'wb-chart-average' : i === 1 ? 'wb-chart-ma10' : 'wb-chart-ma20' })),
        hasVol ? h('g', { key: 'vol-panel' },
          h('line', { x1: left, x2: width - right, y1: volTop - 4, y2: volTop - 4, className: 'wb-chart-grid' }),
          h('line', { x1: left, x2: width - right, y1: volBottom, y2: volBottom, className: 'wb-chart-grid' }),
          h('text', { x: left - 10, y: volTop + 8, textAnchor: 'end' }, fmtVol(maxVol)),
          h('text', { x: left - 10, y: volBottom, textAnchor: 'end' }, '成交量'),
          valid.map((p, i) => {
            if (!Number.isFinite(p.vol) || p.vol <= 0) return null;
            const prev = i > 0 ? valid[i - 1].y : refPrice;
            const cls = candles ? (p.y >= p.open ? 'wb-vol-up' : 'wb-vol-down') :
              Number.isFinite(prev) ? (p.y >= prev ? 'wb-vol-up' : 'wb-vol-down') : 'wb-vol-neutral';
            return h('rect', { key: 'v' + i, x: x(p) - barW / 2, y: vy(p.vol), width: barW, height: Math.max(1, volBottom - vy(p.vol)), className: cls });
          })) : null,
        gap ? (() => {
          let lastLblX = -999;
          return segments.slice(1).map((s, i) => {
            const gx = x(s[0]);
            const nearRight = gx > width - right - 95;
            const showLbl = gx - lastLblX > 96;
            if (showLbl) lastLblX = gx;
            return h('g', { key: 'gap' + i },
              h('line', { x1: gx, x2: gx, y1: top, y2: priceBottom, className: 'wb-chart-gap' }),
              showLbl ? h('text', { x: nearRight ? gx - 5 : gx + 5, y: top + 12, textAnchor: nearRight ? 'end' : 'start' }, '跨日缺口') : null);
          });
        })() : null,
        hover != null && ap ? h('g', { key: 'cross' },
          h('line', { x1: x(ap), x2: x(ap), y1: top, y2: hasVol ? volBottom : priceBottom, className: 'wb-chart-cross' }),
          h('line', { x1: left, x2: width - right, y1: y(ap.y), y2: y(ap.y), className: 'wb-chart-cross' }),
          h('circle', { cx: x(ap), cy: y(ap.y), r: 4, className: 'wb-chart-active' })) : null,
        xLabels.map(([p, anchor], i) => h('text', { key: 'label' + i, x: x(p), y: height - 10, textAnchor: anchor }, p.label)),
        valid.length === 1 ? h('g', { key: 'single' },
          h('line', { x1: left, x2: width - right, y1: y(valid[0].y), y2: y(valid[0].y), className: 'wb-chart-ref' }),
          h('circle', { cx: x(valid[0]), cy: y(valid[0].y), r: 8, fill: 'var(--wb-mint-soft)' }),
          h('circle', { cx: x(valid[0]), cy: y(valid[0].y), r: 4, fill: 'var(--t-primary)' }),
          h('text', { x: x(valid[0]), y: y(valid[0].y) - 12, textAnchor: 'middle' }, money(valid[0].y))) : null));
  }
  function Scenario({pick,data,busy}) {
    const [expanded,setExpanded]=React.useState(false);
    const [values,setValues]=React.useState({entryPrice:String(pick.price),exitPrice:'',shares:'100'});
    const [result,setResult]=React.useState(null),[error,setError]=React.useState('');
    const run=async()=>{
      try{
        const args=Object.fromEntries(Object.entries(values).map(([k,v])=>[k,Number(v)]));
        setResult(await data.research({action:'scenario',...args}));
      }catch(e){setError(e.message);}
    };
    return h('div',{className:'wb-notice'},
      h(Button,{quiet:true,sm:true,'aria-expanded':expanded,onClick:()=>setExpanded(!expanded)},'研究 · 指定价测算（不记账）'),
      expanded?h('div',{className:'wb-row',style:{flexWrap:'wrap',marginTop:'8px'}},
        ...Object.entries({entryPrice:'假设买价',exitPrice:'假设卖价',shares:'股数'}).map(([key,label])=>
          h('label',{key,className:'wb-small'},label+' ',h('input',{className:'wb-input',style:{width:'92px'},type:'number',
            step:key==='shares'?100:0.01,value:values[key],disabled:busy,onChange:e=>{setError('');setResult(null);setValues({...values,[key]:e.target.value});}}))),
        h(Button,{sm:true,disabled:busy||!values.exitPrice,onClick:run},'测算净盈亏')):null,
      expanded && error?h('p',{role:'alert'},error):null,
      expanded && result?h('p',{className:'wb-small'},'假设净盈亏 ',signedMoney(result.net),' · 费用 ',money(result.fees),' · 滑点 ',money(result.slippage),' · ',pct(result.returnPct)):null);
  }
  function StockDrawer({ research, pick, picks = [], plan, canTrade, busy, recommendationId, data, onSelect, onOrder, onClose }) {
    const [detail, setDetail] = React.useState(null), [error, setError] = React.useState(null), [chartTab, setChartTab] = React.useState('minutes');
    React.useEffect(() => {
      let cancelled = false; setDetail(null); setError(null);
      data.stockDetails({ code: pick.code, recommendationId }).then((value) => { if (!cancelled) setDetail(value); }).catch((e) => { if (!cancelled) setError(e.message); });
      return () => { cancelled = true; };
    }, [pick.code, recommendationId, data]);
    const idx = picks.findIndex((p) => p.code === pick.code);
    const hasNav = picks.length > 1 && idx >= 0 && typeof onSelect === 'function';
    React.useEffect(() => {
      if (!hasNav) return;
      const onKey = (event) => {
        if (event.target?.closest?.('input,select,textarea')) return;
        if (event.key === 'ArrowLeft' && idx > 0) { event.preventDefault(); onSelect(picks[idx - 1]); }
        if (event.key === 'ArrowRight' && idx < picks.length - 1) { event.preventDefault(); onSelect(picks[idx + 1]); }
      };
      window.addEventListener('keydown', onKey);
      return () => window.removeEventListener('keydown', onKey);
    }, [hasNav, idx, picks, onSelect]);
    const bars = (detail?.kline ?? []).slice(-80);
    const candles = bars.map((b, i) => ({ x: i, label: b.date, y: Number(b.close), open: Number(b.open), high: Number(b.high), low: Number(b.low), vol: b.volume != null ? Number(b.volume) : undefined, ma: [5, 10, 20].map((n) => i + 1 < n ? undefined : bars.slice(i + 1 - n, i + 1).reduce((sum, v) => sum + Number(v.close), 0) / n) }));
    const rawPts = detail?.minutes?.points ?? [];
    const points = rawPts.map((p, i) => {
      const cum = p.cum_vol != null ? Number(p.cum_vol) : undefined;
      const prevCum = i > 0 && rawPts[i - 1].cum_vol != null ? Number(rawPts[i - 1].cum_vol) : 0;
      const vol = p.volume != null ? Number(p.volume) : (Number.isFinite(cum) ? Math.max(0, cum - prevCum) : undefined);
      return { x: i, label: p.time.length === 4 ? p.time.slice(0,2) + ':' + p.time.slice(2) : p.time, rawTime: String(p.time).replace(':', ''), y: Number(p.price), avg: p.avg == null ? undefined : Number(p.avg), vol };
    });
    const tailIndex = points.findIndex((p) => p.rawTime >= '1430');
    const allocation = (plan?.allocation ?? []).find((a) => a.code === pick.code);
    const skipped = plan?.skipped?.find(a => a.code === pick.code);
    const entryRules = entrySummary(plan);
    const navControls = hasNav ? h('div', { className: 'wb-row' },
      mono(`${idx + 1}/${picks.length}`, { className: 'wb-mono wb-small wb-muted', title: '支持键盘 ← / → 切换候选' }),
      h(Button, { sm: true, icon: true, 'aria-label': '上一只', title: '上一只 (←)', disabled: idx <= 0, onClick: () => onSelect(picks[idx - 1]) }, '‹'),
      h(Button, { sm: true, icon: true, 'aria-label': '下一只', title: '下一只 (→)', disabled: idx >= picks.length - 1, onClick: () => onSelect(picks[idx + 1]) }, '›')) : null;
    const footer = h('div', { className: 'wb-between' },
      h('div', { className: 'wb-small wb-muted' },
        !canTrade ? '当前批次无法买入' :
        allocation ? h('span', null, '计划建仓 ', mono(number(allocation.shares, 0) + ' 股'), ' · 约 ', mono(money(allocation.cost))) :
        research?'独立研究账本 · 可做计划外测算':'未进入建仓计划'),
      onOrder ? h(Button, {
        primary: true,
        disabled: busy || !canTrade || (!research && !allocation),
        onClick: () => { onClose(); onOrder({ code: pick.code, name: pick.name, side: 'buy', shares: allocation?.shares ?? 100, price: pick.price }); },
      }, '准备模拟买入') : null);
    return h(Modal, { id: 'wb-stock-detail', title: pick.name + ' · ' + pick.code, headAction: navControls, footer, drawer: true, backdropClose: true, onClose },
      h('div', { className: 'wb-between' },
        h('div', { className: 'wb-row' }, mono(money(pick.price), { className: 'wb-mono wb-pick-score', style: { color: 'var(--t-on-surface)' } }), pnl(change(pick), true)),
        h('div', { className: 'wb-row' }, h(StepDots, { steps: pick.steps }), h(Badge, { tone: 'primary' }, mono(baseScoreText(pick))))),
      skipped ? h(Notice, null, h('strong', null, '本批次未入计划'), h('p', null, skipped.reason)) : null,
      entryRules ? h('p', { className: 'wb-small wb-muted' }, entryRules) : null,
      research?h(Scenario,{key:pick.code,busy,data,pick}):null,
      pick.risk ? h('div',{className:'wb-estimate wb-small'},
        h(Badge,{tone:pick.risk.tier==='高'?'danger':'neutral'},(pick.risk.tier==='统一'?'统一':pick.risk.tier+'风险 · ')+'压力跌幅 '+pick.risk.gap+'%'),
        h('span',null,pick.risk.notes.join(' · ') || '已评估项未触发预警'),
        h('span',null,streakEvidence(pick)),
        h('span',null,'距高点回落 ',pct(pick.risk.pullback),' · 尾盘5分钟 ',pct(pick.tail?.return5),' · 15分钟 ',pct(pick.tail?.return15),' · 均价线上 ',pct(pick.tail?.abovePct))) : null,
      (pick.close_pos != null || pick.bias5 != null || pick.bias20 != null || pick.scoring_version) ? h('div', { className: 'wb-estimate wb-small' },
        h(Badge, { tone: pick.scoring_version === 'v1' ? 'neutral' : 'primary' }, scoringLabel(pick.scoring_version)),
        pick.close_pos != null ? h('span', { className: 'wb-muted' }, '日内位置 ', mono(number(pick.close_pos * 100, 1) + '%')) : null,
        pick.bias5 != null ? h('span', { className: 'wb-muted' }, 'MA5乖离 ', pnl(pick.bias5, true)) : null,
        pick.bias20 != null ? h('span', { className: 'wb-muted' }, 'MA20乖离 ', pnl(pick.bias20, true)) : null,
        pick.bars_count != null ? h('span', { className: 'wb-muted' }, '日K ', mono(number(pick.bars_count, 0) + ' 根')) : null,
        pick.rank_score != null ? h('span', null, '排名分 ', mono(pick.rank_score), ' · 加分 +', mono(pick.factor_bonus)) : null) : null,
      pick.toi ? h('div', {className:'wb-estimate wb-small'},
        toiBadge(pick),
        h('span', null, '原分 ', scoreText(pick.raw_score), ' − ', pick.toi.penalty, ' = 基础分 ', scoreText(score(pick))),
        h('span', null, pick.toi.from && pick.toi.asof ? pick.toi.from + ' 至 ' + pick.toi.asof + ' · ' : '', '事件 ', pick.toi.eventCount, ' 次'),
        pick.toi.reason ? h('span', null, pick.toi.reason, '，不扣分') : null,
        pick.toi.events?.length ? h('details', null, h('summary', null, '查看事件与日内成交量占比'),
          pick.toi.events.map(e => h('p', {key:e.date}, e.date, ' · 隔夜减日内 ', number(e.spread*100,3), '% · 占比 ',
            e.share == null ? '缺失' : number(e.share*100,3) + '%'))) : null) : null,
      Object.values(pick.factors ?? {}).map(f => h('div', { key: f.id, className: 'wb-estimate wb-small' },
        h(Badge, { tone: f.pass ? 'primary' : f.pass === null ? 'warning' : 'neutral' }, f.name, ' · ', f.value, ' +', f.awarded),
        h('span', null, f.desc), f.required ? h('span', null, '必选') : null,
        f.evidence?.length ? h('details', null, h('summary', null, f.evidenceTitle ?? '查看记录'),
          f.evidence.map(r => h('p', { key: r.date }, r.text ?? [r.date, ' · 收盘 ', money(r.closeCents / 100), ' · 涨停价 ', money(r.limitCents / 100), ' · ', sourceName(f.provider),
            r.origin === 'tencent-day' ? '不复权日 K（前收 ' + money(r.prevCents / 100) + '，限幅 ' + r.limitPct + '%）' : '收盘记录']))) : null)),
      h('p', { className: 'wb-small wb-muted' }, '评分对应推荐快照；图表来源：' + sourceName(detail?.source) + ' · ' + (detail?.adjustment ?? '归档口径')),
      error ? h(Notice, { tone: 'error' }, error) : null,
      !detail && !error ? h('div', { className: 'wb-loading', role: 'status' }, '正在读取个股图表…') : null,
      detail ? h(React.Fragment ?? 'div', null,
        h('div', { className: 'wb-subtabs-bar' }, h(Tabs, { items: [{ id: 'minutes', label: '分时与均价线' }, { id: 'kline', label: '日 K · MA5/10/20' }], value: chartTab, onChange: setChartTab, label: '个股图表' })),
        detail.historical && !points.length && !candles.length ? h(Empty, { title: '未保存当时图表数据', description: '八步评分与建仓计划仍可查看。' }) :
          h('div', { className: 'wb-chart-box' },
            chartTab === 'kline' ?
              h('div', { className: 'wb-chart-legend' },
                h('span', { className: 'wb-legend-item' }, h('span', { className: 'wb-swatch box up' }), '阳线(涨)'),
                h('span', { className: 'wb-legend-item' }, h('span', { className: 'wb-swatch box down' }), '阴线(跌)'),
                h('span', { className: 'wb-legend-item' }, h('span', { className: 'wb-swatch ma5' }), 'MA5'),
                h('span', { className: 'wb-legend-item' }, h('span', { className: 'wb-swatch ma10' }), 'MA10'),
                h('span', { className: 'wb-legend-item' }, h('span', { className: 'wb-swatch ma20' }), 'MA20')) :
              h('div', { className: 'wb-chart-legend' },
                h('span', { className: 'wb-legend-item' }, h('span', { className: 'wb-swatch primary' }), '分时价格'),
                h('span', { className: 'wb-legend-item' }, h('span', { className: 'wb-swatch ma5' }), '均价线 VWAP'),
                tailIndex >= 0 ? h('span', { className: 'wb-legend-item' }, h('span', { className: 'wb-swatch', style: { borderTop: '1.5px dashed var(--t-outline)', background: 'transparent' } }), '14:30 尾盘线') : null),
            h(Chart, {
              points: chartTab === 'kline' ? candles : points,
              candles: chartTab === 'kline',
              refPrice: chartTab === 'minutes' ? Number(pick.prev_close) : undefined,
              tailIndex: chartTab === 'minutes' ? tailIndex : -1,
              label: chartTab === 'kline' ? '日 K 与 MA5/10/20' : '分时价格与均价线',
            })),
        (detail.warnings ?? []).map((w, i) => h(Notice, { key: i }, w))) : null,
      h('h2', null, '八步评分与加分项'), h(Steps, { pick }),
      h(Notice, { tone: 'info' }, Object.values(pick.steps ?? {}).some((s) => s.pass == null) ? '存在未评估步骤，请核对数据缺口。' : '当前批次各步骤评估状态如上。'));
  }
  function Compare({ picks, onClose }) {
    const fields = [
      ['排名分', rankCell],
      ['基础分', (p) => mono(baseScoreText(p))],
      ...(picks.some(p => p.toi) ? [['TOI 基础分调整', p => toiBadge(p)]] : []),
      ['价格', (p) => mono(money(p.price))],
      ['涨幅', (p) => pnl(change(p), true)],
      ['量比', (p) => mono(number(p.vol_ratio ?? p.volumeRatio))],
      ['换手率', (p) => mono(number(p.turnover ?? p.turnoverRate) + '%')],
      ['流通市值', (p) => mono(number(p.float_mv / 1e8) + ' 亿')],
      ['日内位置', (p) => p.close_pos != null ? mono(number(p.close_pos * 100, 1) + '%') : '—'],
      ['MA5 / MA20 乖离', (p) => p.bias5 != null || p.bias20 != null ? h('span', { className: 'wb-mono' }, (p.bias5 != null ? pct(p.bias5) : '—') + ' / ' + (p.bias20 != null ? pct(p.bias20) : '—')) : '—'],
      ...[...new Set(picks.flatMap(p => Object.keys(p.factors ?? {})))].map(id => [
        picks.find(p => p.factors?.[id]).factors[id].name, p => {
          const f = p.factors?.[id];
          return f ? f.value + ' · +' + f.awarded + ' · ' + f.desc : '—';
        }]),
      ['通过步骤', (p) => h('span', { className: 'wb-row' }, h(StepDots, { steps: p.steps }), mono((p.passed_count ?? '—') + ' / 8'))],
      ['数据完整性', (p) => [...Object.values(p.steps ?? {}), ...Object.values(p.factors ?? {})].some((s) => s.pass == null) ? h(Badge, { tone: 'warning' }, '存在未评估') : h(Badge, { tone: 'primary' }, '已评估')],
    ];
    const keys = [...new Set(picks.flatMap((p) => Object.keys(p.steps ?? {})))];
    keys.forEach((key) => fields.push([picks.find((p) => p.steps?.[key])?.steps[key].name, (p) => {
      const s = p.steps?.[key];
      return s ? `${s.pass === true ? '通过' : s.pass === false ? '未通过' : '未评估'} · ${s.score} / ${s.max}` : '未保存';
    }]));
    return h(Modal, { id: 'wb-compare', title: '候选并排对比 · 同一推荐批次', wide: true, backdropClose: true, onClose },
      h(Table, { columns: [{ key: 'label', label: '比较项目' }, ...picks.map((p) => ({ key: p.code, label: h('div', null, p.name, ' ', mono(p.code)), render: (row) => row.render(p) }))], rows: fields.map(([label, render]) => ({ id: label, label, render })) }));
  }
  function OrderDialog({ draft, data, account, config, provider, onClose, onToast }) {
    const [shares, setShares] = React.useState(String(draft.shares ?? 100)), [review, setReview] = React.useState(null), [error, setError] = React.useState(null), [busy, setBusy] = React.useState(false), [receipt, setReceipt] = React.useState(null), [now, setNow] = React.useState(Date.now());
    React.useEffect(() => { const timer = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(timer); }, []);
    const order = review?.order, side = order?.side ?? draft.side;
    const seconds = order ? Math.max(0, Math.ceil((Date.parse(order.expiresAt) - now) / 1000)) : 0;
    const expired = Boolean(order) && (seconds === 0 || order.tradeDate !== date());
    const run = async (fn) => { if (busy) return; setBusy(true); setError(null); try { await fn(); } catch (e) { setError(e.message); } finally { setBusy(false); } };
    const prepare = () => run(async () => {
      const count = Number(shares);
      if (!draft.orderId && (!Number.isSafeInteger(count) || count <= 0 || count % 100 !== 0)) throw Error('股数须为 100 股整手，请输入正整数手数。');
      const value = draft.orderId || order ? await data.review(draft.orderId ?? order.id) : await data.prepare({ code: draft.code, side, shares: count, ...(side === 'buy' ? { recommendationId: draft.recommendationId } : {}) });
      setReview(value); setNow(Date.now());
    });
    const confirm = () => run(async () => {
      if (expired) throw Error('报价已过期，请重新报价并复核。');
      const value = await data.confirm(order.id, review.confirmationToken);
      setReceipt(value.order ?? order);
      onToast?.(side === 'buy' ? '模拟买入已成交并同步账户' : '模拟卖出已成交并同步账户');
    });
    const cancel = () => run(async () => {
      const id = order?.id ?? draft.orderId;
      if (id) { await data.cancel(id); onToast?.('已取消该模拟订单'); }
      onClose();
    });
    const stock = order ?? draft;
    const activeStep = receipt ? 3 : order ? 2 : busy ? 1 : 0;
    const refPrice = Number(draft.price) || 0;
    const numShares = Number(shares);
    const estCost = refPrice > 0 && Number.isFinite(numShares) && numShares > 0 ? refPrice * numShares : null;
    const estWeight = estCost != null && account?.equity > 0 ? estCost / account.equity * 100 : null;
    const bufferPct = config?.cashBufferPct ?? 20, maxPosPct = config?.maxPositionPct ?? 35;
    const maxDeployCash = Math.max(0, (account?.cash ?? 0) - (account?.equity ?? 0) * bufferPct / 100);
    const maxCapAmt = (account?.equity ?? 0) * maxPosPct / 100;
    const maxBuyShares = side === 'buy' && refPrice > 0 ? Math.floor(Math.min(maxDeployCash, maxCapAmt) / (refPrice * 1.001) / 100) * 100 : 0;
    const maxSellShares = side === 'sell' ? Math.floor((draft.availableShares ?? draft.shares ?? 100) / 100) * 100 : 0;
    const quickOptions = [];
    if (!draft.orderId) {
      if (side === 'buy') {
        quickOptions.push(['1手', 100]);
        if (draft.shares >= 100 && draft.shares !== 100) quickOptions.push(['按计划', draft.shares]);
        const half = Math.floor(maxBuyShares / 200) * 100;
        if (half >= 100 && !quickOptions.some(([, v]) => v === half)) quickOptions.push(['半仓', half]);
        if (maxBuyShares >= 100 && !quickOptions.some(([, v]) => v === maxBuyShares)) quickOptions.push(['最大可买', maxBuyShares]);
      } else {
        if (maxSellShares > 100) quickOptions.push(['1手', 100]);
        const half = Math.floor(maxSellShares / 200) * 100;
        if (half >= 100 && half !== maxSellShares && !quickOptions.some(([, v]) => v === half)) quickOptions.push(['卖一半', half]);
        if (maxSellShares >= 100) quickOptions.push(['全部可卖', maxSellShares]);
      }
    }
    const preWarn = side === 'buy' && estCost != null && Number.isSafeInteger(numShares) && numShares > 0 && numShares % 100 === 0 ? (
      estCost > maxDeployCash ? `预估金额超过现金缓冲余额（可用约 ${money(maxDeployCash)}）` :
      estWeight != null && estWeight > maxPosPct ? `预估仓位 ${number(estWeight)}% 超过单票上限 ${maxPosPct}%` : null
    ) : null;
    const rows = order ? [
      ['账本',account.research?'研究 · 独立资金':'实时模拟'],
      ...(order.check?.stressLoss!=null?[['压力损失',money(order.check.stressLoss)],['预计剩余建仓资金',money(order.check.remaining)]]:[]),
      ...(order.check?.remainingStress!=null?[['预计剩余组合风险',money(order.check.remainingStress)]]:[]),
      ['参考价格', money(order.price)],
      ['股数', number(order.shares, 0) + ' 股'],
      ['订单金额', money(order.amount)],
      ['预计费用', money(order.fee)],
      ['现金变化', signedMoney(order.cashChange)],
      ['确认后现金', money(account.cash + order.cashChange)],
      ['报价时间', time(order.quoteTime)],
      ['报价截止', time(order.expiresAt)],
    ] : [];
    const adjustShares = (delta) => {
      const base = Number.isFinite(numShares) ? Math.floor(numShares / 100) * 100 : 100;
      setShares(String(Math.max(100, base + delta)));
    };
    return h(Modal, { id: 'oh-sim-dialog', title: receipt ? '模拟成交回执' : order ? '确认模拟' + (side === 'buy' ? '买入' : '卖出') : '准备模拟' + (side === 'buy' ? '买入' : '卖出'), onClose, locked: busy },
      h('div', { className: 'wb-order-stage' }, ['输入股数', '获取报价并复核', '用户确认', '成交回执'].map((label, i) =>
        h('span', { key: label, className: i === activeStep ? 'active' : i < activeStep ? 'done' : '' },
          mono(i < activeStep ? '✓' : String(i + 1).padStart(2, '0')), ' ', label))),
      h('div', { className: 'wb-between' },
        h('div', { className: 'wb-row' }, h('h2', null, stock.name), mono(stock.code, { className: 'wb-mono wb-muted' })),
        h('div', { className: 'wb-row' }, h(Badge, { tone: side === 'buy' ? 'buy' : 'sell' }, side === 'buy' ? '模拟买入' : '模拟卖出'), h(Badge, { tone: 'account' }, '逐笔确认'))),
      receipt ? h('div', { className: 'wb-stack' },
        h(Notice, { tone: 'ok' }, '已完成模拟成交，账户与持仓已同步。'),
        h('div', { className: 'wb-review-grid' }, [
          ['成交编号', receipt.fillId ?? receipt.id],
          ['成交时间', time(receipt.confirmedAt)],
          ['成交价格', money(receipt.price)],
          ['成交股数', number(receipt.shares, 0) + ' 股'],
          ['费用', money(receipt.fee)],
          ['现金变化', signedMoney(receipt.cashChange)],
        ].map(([label, value]) => h('dl', { key: label }, h('dt', null, label), h('dd', { className: 'wb-mono' }, value)))),
        h('div', { className: 'wb-between' }, h('span', null), h(Button, { primary: true, onClick: onClose }, '完成'))) :
        h('div', { className: 'wb-stack' },
          !order ? h('div', { className: 'oh-field' },
            h('label', { htmlFor: 'oh-order-shares' }, '模拟股数 · 100 股整手'),
            h('div', { className: 'wb-row' },
              !draft.orderId ? h(Button, { sm: true, disabled: busy || numShares <= 100, 'aria-label': '减少100股', onClick: () => adjustShares(-100) }, '-100') : null,
              h('input', { id: 'oh-order-shares', className: 'wb-input wb-mono', style: { flex: 1 }, type: 'number', min: 100, step: 100, value: shares, disabled: busy || Boolean(draft.orderId), onChange: (e) => setShares(e.target.value) }),
              !draft.orderId ? h(Button, { sm: true, disabled: busy, 'aria-label': '增加100股', onClick: () => adjustShares(100) }, '+100') : null),
            quickOptions.length ? h('div', { className: 'wb-lot-bar' },
              h('span', { className: 'wb-small wb-muted' }, '快捷手数：'),
              quickOptions.map(([lbl, qty]) => h(Button, { key: lbl, sm: true, className: numShares === qty ? 'active-pill' : '', disabled: busy, onClick: () => setShares(String(qty)) }, `${lbl} (${qty})`))) : null,
            estCost != null ? h('div', { className: 'wb-estimate wb-small' },
              h('span', { className: 'wb-muted' }, '按快照参考价估算 ', mono(money(estCost))),
              estWeight != null ? h('span', { className: 'wb-muted' }, '占总权益 ', mono(number(estWeight) + '%')) : null) : null,
            preWarn ? h(Notice, null, preWarn) : null,
            h('p', { className: 'wb-small wb-muted' }, draft.orderId ? '原订单股数固定，重新报价后复核。' : '准备订单不会扣款或增加持仓。')) : null,
          order ? h('div', { className: 'wb-review-grid' }, rows.map(([label, value]) => h('dl', { key: label }, h('dt', null, label), h('dd', { className: 'wb-mono' }, value)))) : null,
          order ? h(Notice, { tone: expired || seconds <= 30 ? '' : 'info' }, expired ? '报价已过期或跨日，请重新报价并复核。' : h('span', null, '报价剩余 ', mono(`${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`), ' · 来源：', sourceName(review.source ?? provider))) : null,
          h('p', { className: 'wb-small wb-muted' }, order ? '按参考报价即时模拟成交；直接关闭窗口将保留待确认订单，稍后可在「模拟订单」继续复核。' : '按参考报价即时模拟成交；费用和现金以本次复核为准。止盈、止损与清仓时间仅作纪律提示。'),
          error ? h(Notice, { tone: 'error' }, error) : null,
          h('div', { className: 'wb-between' },
            h(Button, { className: order || draft.orderId ? 'danger-quiet' : '', disabled: busy, onClick: cancel }, order || draft.orderId ? '取消该订单' : '取消'),
            h('div', { className: 'wb-row' },
              order ? h(Button, { disabled: busy, onClick: prepare }, '重新报价并复核') : null,
              h(Button, {
                primary: !order,
                className: order ? (side === 'buy' ? 'buy-confirm' : 'sell-confirm') : '',
                disabled: busy || Boolean(order && expired),
                onClick: order ? confirm : prepare,
              }, busy ? '处理中…' : order ? '确认模拟' + (side === 'buy' ? '买入' : '卖出') : '获取报价并复核')))));
  }
  function ReceiptDrawer({ order, data, onClose }) {
    const [detail, setDetail] = React.useState(null), [error, setError] = React.useState(null);
    React.useEffect(() => {
      let cancelled = false;
      data.orderDetails(order.id).then((v) => { if (!cancelled) setDetail(v); }).catch((e) => { if (!cancelled) setError(e.message); });
      return () => { cancelled = true; };
    }, [order.id, data]);
    const names = { prepared: '准备订单', reviewed: '重新报价', cancelled: '用户取消', user_confirmed: '用户确认成交' };
    return h(Modal, { id: 'wb-order-detail', title: '模拟订单详情 · ' + order.name, drawer: true, backdropClose: true, onClose },
      h('div', { className: 'wb-row' },
        h(Badge, { tone: order.side === 'buy' ? 'buy' : 'sell' }, order.side === 'buy' ? '模拟买入' : '模拟卖出'),
        h(Badge, { tone: actionable(order) ? 'warning' : order.status === 'filled' ? 'primary' : 'neutral' }, statusNames[order.status])),
      h('div', { className: 'wb-review-grid' }, [
        ['股票', order.code],
        ['方向', order.side === 'buy' ? '模拟买入' : '模拟卖出'],
        ['股数', number(order.shares, 0) + ' 股'],
        ['账本',order.check?.mode??'历史模拟'],
      ...(order.check?.stressLoss!=null?[['压力损失',money(order.check.stressLoss)],['预计剩余建仓资金',money(order.check.remaining)]]:[]),
      ...(order.check?.remainingStress!=null?[['预计剩余组合风险',money(order.check.remainingStress)]]:[]),
      ['参考价格', money(order.price)],
        ['费用', money(order.fee)],
        ['现金变化', signedMoney(order.cashChange)],
        ['报价时间', time(order.quoteTime)],
        ['订单编号', order.id],
      ].map(([label, value]) => h('dl', { key: label }, h('dt', null, label), h('dd', { className: 'wb-mono' }, value)))),
      error ? h(Notice, { tone: 'error' }, error) : null,
      !detail && !error ? h('div', { className: 'wb-loading' }, '读取成交回执…') : null,
      detail?.fill ? h(Notice, { tone: 'ok' }, '成交编号：' + detail.fill.id + ' · ' + time(detail.fill.filledAt)) : null,
      h('h2', null, '订单状态记录'),
      (detail?.events ?? []).map((e, i) => h('div', { key: i, className: 'wb-step' }, h('h3', null, names[e.event] ?? e.event), h('p', { className: 'wb-small wb-mono wb-muted' }, time(e.createdAt)))));
  }
  const stockCellWith = (p, extra) => h('div', null,
    h('div', { className: 'wb-row', style: { gap: '6px' } }, h('strong', null, p.name || p.code), extra ?? null),
    h('small', { className: 'wb-mono' }, p.code));
  const stockCell = (p) => stockCellWith(p, null);

  function Picks({ picks, plan, account, canTrade, onOrder, onDetail, busy }) {
    const allocations = new Map((plan?.allocation ?? []).map((a) => [a.code, a]));
    const heldCodes = new Set((account?.positions ?? []).map((p) => p.code));
    if (!picks.length) return h(Empty, { title: '本轮保持空仓', description: '没有股票通过当前筛选条件，空仓也是策略结果。' });
    return h('div', { className: 'wb-picks' }, picks.map((p, i) => {
      const allocation = allocations.get(p.code);
      const isHeld = heldCodes.has(p.code);
      return h('article', { key: p.code, className: 'wb-pick' },
        h('div', { className: 'wb-between' },
          h('div', null,
            h('div', { className: 'wb-row', style: { gap: '6px', marginTop: 0 } }, h('span', { className: 'wb-rank-tag' }, '#' + (p.rank ?? i + 1)), h('h3', null, p.name)),
            h('span', { className: 'wb-mono wb-small wb-muted' }, p.code)),
          h('div', { className: 'wb-mono wb-pick-score' }, scoreText(p.rank_score ?? score(p)), h('small', null, '分'))),
        p.rank_score != null ? h('div', { className: 'wb-small wb-muted' }, '基础 ', score(p), ' · 排名加分 +', p.factor_bonus) : null,
        toiBadge(p),
        ifindBadge(p.factors?.ifind_fundamentals),
        h('div', { className: 'wb-row' }, mono(money(p.price), { className: 'wb-mono wb-price' }), pnl(change(p), true)),
        h('div', { className: 'wb-between wb-small wb-muted', style: { marginTop: '8px', gap: '6px' } },
          h('span', { className: 'wb-row', style: { gap: '5px', marginTop: 0 } }, h(StepDots, { steps: p.steps }), mono((p.passed_count ?? '—') + '/8')),
          h('span', null, '量比 ', mono(number(p.vol_ratio ?? p.volumeRatio)))),
        h('div', { className: 'wb-between wb-small', style: { marginTop: '8px' } },
          h('span', { className: 'wb-muted' }, '计划 ', mono(allocation ? number(allocation.shares, 0) + ' 股' : '未分配')),
          isHeld ? h(Badge, { tone: 'neutral' }, '已持有') : allocation ? h(Badge, { tone: 'plan' }, number(allocation.weightPct, 0) + '% 仓位') : null),
        h('div', { className: 'wb-pick-actions' },
          h(Button, { quiet: true, sm: true, onClick: () => onDetail(p, picks) }, '查看八步评分'),
          h(Button, {
            primary: true, sm: true,
            disabled: busy || !canTrade || isHeld || (!allocation && !account.research),
            title: isHeld ? '已持有，遵循不补仓纪律' : undefined,
            onClick: () => onOrder({ code: p.code, name: p.name, side: 'buy', shares: allocation?.shares ?? 100, price: p.price }),
          }, '准备模拟买入')));
    }));
  }
  function RiskRail({ screen, plan, account, config, failedCodes }) {
    const buffer = account?.equity > 0 ? account.cash / account.equity * 100 : null;
    const minBuffer = config.cashBufferPct ?? 20;
    const belowBuffer = buffer != null && buffer < minBuffer;
    const warningList = [...(screen?.warnings ?? []), ...(screen?.dataGaps ?? [])];
    const rules = config.plan ?? {};
    const regime = screen?.market?.regime ?? plan?.regime ?? null;
    const activeVersion = screen?.scoringVersion ?? screen?.params?.scoring_version ?? config.params?.scoring_version ?? 'v2';
    return h(Card, { title: '风险与纪律提示' }, h('div', { className: 'wb-stack' },
      h('div', null, h(Badge, { tone: 'neutral' }, '纪律提示 · 手动确认执行'), h('p', { className: 'wb-small wb-muted', style: { marginTop: '6px' } }, '清仓与止盈止损不会自动下单。')),
      h('div', { className: 'wb-risk-item' },
        h('div', { className: 'wb-between' }, h('h3', null, '大盘情绪与引擎'), h(Badge, { tone: activeVersion === 'v1' ? 'neutral' : 'primary' }, scoringLabel(activeVersion))),
        regime ? h('div', { className: 'wb-row', style: { marginTop: '6px' } }, regimeBadge(regime)) : null,
        h('p', { className: 'wb-small wb-muted', style: { marginTop: '4px' } }, regime?.reason ?? '生成推荐后将自动评估大盘情绪与建议预算比例。'),
        plan?.regimeScale != null && plan.regimeScale < 1 ? h('p', { className: 'wb-small wb-muted', style: { marginTop: '2px' } }, plan.regimeScale === 0 ? '当前已触发普跌空仓保护。' : `本轮可投入预算已按情绪缩放至 ${Math.round(plan.regimeScale * 100)}%。`) : null),
      h('div', { className: 'wb-risk-item' },
        h('div', { className: 'wb-between' }, h('h3', null, '现金缓冲'), belowBuffer ? h(Badge, { tone: 'warning' }, '低于要求') : h(Badge, { tone: 'primary' }, '达标')),
        h('p', { className: 'wb-small wb-muted' }, '实际 ', mono(buffer == null ? '—' : number(buffer) + '%'), ' · 底线 ', mono(number(minBuffer, 0) + '%')),
        h('div', { className: 'wb-meter', 'aria-hidden': true },
          h('div', { className: 'wb-meter-fill' + (belowBuffer ? ' warn' : ''), style: { width: Math.min(100, Math.max(0, buffer ?? 0)) + '%' } }),
          h('div', { className: 'wb-meter-mark', style: { left: Math.min(98, Math.max(2, minBuffer)) + '%' }, title: `最低现金缓冲 ${minBuffer}%` }))),
      h('div', { className: 'wb-risk-item' }, h('h3', null, '仓位纪律'), h('p', { className: 'wb-small wb-muted' }, '单票上限 ', mono(number(config.maxPositionPct ?? 35, 0) + '%'), ' · 最多 ', mono(config.topN ?? 3), ' 只 · 不补仓')),
      h('div', { className: 'wb-risk-item' }, h('h3', null, '次日退出'),
        h('p', { className: 'wb-small wb-muted' }, '卖出窗口 ', mono(rules.exitWindow ?? '09:30-10:00'), '；', mono(rules.forceExitTime ?? '10:00'), ' 前清仓。'),
        h('p', { className: 'wb-small wb-muted' }, '开盘涨幅 ≥ ', mono((rules.takeProfitGapPct ?? 3) + '%'), ' 止盈；≤ ', mono('-' + (rules.stopLossGapPct ?? 2) + '%'), ' 止损。')),
      failedCodes?.length ? h(Notice, null, '估值更新失败：' + failedCodes.join('、') + '，保留上次快照。') : null,
      warningList.length ? h('div', { className: 'wb-risk-item' },
        h('div', { className: 'wb-between' }, h('h3', null, '行情与数据缺口'), h(Badge, { tone: 'warning' }, mono(warningList.length), ' 项')),
        warningList.slice(0, 2).map((w, i) => h('p', { className: 'wb-small wb-muted', key: i }, typeof w === 'string' ? w : JSON.stringify(w))),
        warningList.length > 2 ? h('details', { className: 'wb-gaps-details' },
          h('summary', null, '展开其余 ' + (warningList.length - 2) + ' 项缺口'),
          warningList.slice(2).map((w, i) => h('p', { className: 'wb-small wb-muted', key: i }, typeof w === 'string' ? w : JSON.stringify(w)))) : null) :
        h('div', { className: 'wb-risk-item' }, h('h3', null, '行情状态'), h('p', { className: 'wb-small wb-muted' }, screen ? '请按实际行情日期核对本轮推荐。' : '尚未生成本轮推荐。'))));
  }
  function StudyBanner({state,data}) {
    const [report,setReport]=React.useState(null);
    const timer=state.studyTimer;
    React.useEffect(()=>{
      let active=true;
      setReport(null);
      if(data.studyReport && timer && !timer.preview){
        data.studyReport({decision:'14:50'}).then(r=>{if(active)setReport(r);}).catch(()=>{});
      }
      return ()=>{active=false;};
    },[timer?.enabled,timer?.message,state.latestId,state.strategy?.market?.provider,state.strategy?.params?.board]);
    const today=report?.days.find(d=>d.date===report.meta.today);
    return h('span',{className:'wb-small'},h('strong',null,'隔夜样本 · '),
      report?sourceName(report.meta.provider)+' · 近 14 天可补 '+report.summary.pending+' 项 · ':'',
      timer?.enabled?timer.message:today?.reason??'14:50 前完成扫描，收盘后和次日 10:05 补采分时');
  }
  function Today({ state, data, config, stage, onStage, navigate, generate, onOrder, onDetail, canTrade }) {
    const account = state.account, screen = state.selected?.screen, plan = state.selected?.plan;
    const positions = account?.positions ?? [];
    const sells = positions.filter((p) => p.availableShares >= 100), pending = (account?.orders ?? []).filter(actionable);
    const tasks = [
      { id: 'sell', title: sells.length ? `${sells.length} 只持仓可卖` : '核对次日持仓', description: sells.length ? '检查开盘表现与清仓纪律，逐只确认模拟卖出。' : '当前没有可卖持仓，买入当日遵循 T+1。', label: '查看持仓', action: () => navigate('positions') },
      { id: 'order', title: `${pending.length} 笔订单待复核`, description: '核对价格与费用后确认，过期订单需重新报价。', label: '复核订单', action: () => navigate('positions', 'orders') },
      { id: 'scan', title: '生成本轮尾盘推荐', description: screen ? `最近批次：${screen.tradeDate}，共 ${screen.top.length} 只候选。` : '扫描配置板块，核对八步评分与数据完整性。', label: '前往选股', action: () => navigate('screen') },
      { id: 'review', title: '回看交易与盈亏', description: '查看推荐批次、成交费用和持仓估值快照。', label: '查看复盘', action: () => navigate('history') },
    ];
    const sequence = stage === 'execute' ? ['sell', 'order', 'scan', 'review'] : stage === 'review' ? ['review', 'order', 'sell', 'scan'] : ['scan', 'order', 'sell', 'review'];
    return h('div', { className: 'wb-stack wb-today' },
      h(Metrics, { account }),
      h('div',{className:'wb-between wb-study-banner'},
        h(StudyBanner,{state,data}),
        h(Button,{quiet:true,sm:true,onClick:()=>navigate('history','study')},'检查样本')),
      state.busy ? h('div', { className: 'wb-loading', role: 'status' }, '操作处理中，完成后将自动同步最新推荐与账户…') : null,
      h('div', { className: 'wb-between' },
        h('div', null, h('h2', null, '交易阶段焦点'), h('p', { className: 'wb-small wb-muted' }, '根据当前任务安排操作，所有交易逐笔确认。')),
        h('div', { className: 'wb-stage', role: 'tablist', 'aria-label': '交易阶段' }, [['prepare', '尾盘准备'], ['execute', '次日执行'], ['review', '盘后复盘']].map(([id, label]) =>
          h('button', { key: id, type: 'button', role: 'tab', 'aria-selected': stage === id, onClick: () => onStage(id) }, label)))),
      h('div', { className: 'wb-two-column' },
        h('div', { className: 'wb-stack' },
          h(Card, { title: '今日任务', action: h(Badge, { tone: 'primary' }, stage === 'execute' ? '次日执行优先' : stage === 'review' ? '盘后复盘优先' : '尾盘准备优先') },
            stage === 'execute' && sells.length ? h('div', { className: 'wb-stack', style: { marginBottom: '14px' } },
              sells.map((p) => h('div', { key: p.code, className: 'wb-quick-pos' },
                h('div', { className: 'wb-row' },
                  h('strong', null, p.name), mono(p.code, { className: 'wb-mono wb-small wb-muted' }),
                  h(Badge, { tone: 'neutral' }, '可卖 ' + number(p.availableShares, 0) + ' 股'),
                  pnl(p.unrealizedPnl, false, true)),
                state.positionQuotes?.find(q=>q.code===p.code)?.signal?h(Badge,{tone:'warning'},state.positionQuotes.find(q=>q.code===p.code).signal):null,
                h(Button, { sm: true, primary: true, disabled: state.busy, onClick: () => onOrder({ code: p.code, name: p.name, side: 'sell', shares: Math.floor(p.availableShares / 100) * 100, availableShares: p.availableShares, price: p.price }) }, '准备模拟卖出')))) : null,
            sequence.map((id, i) => {
              const task = tasks.find((t) => t.id === id);
              return h('article', { className: 'wb-task' + (i === 0 ? ' top-priority' : ''), key: id },
                h('div', { className: 'wb-task-copy' },
                  h('span', { className: 'wb-task-number' }, String(i + 1).padStart(2, '0')),
                  h('div', null, h('h3', null, task.title), h('p', { className: 'wb-small wb-muted' }, task.description))),
                h(Button, { primary: i === 0, sm: true, disabled: state.busy, onClick: task.action }, task.label));
            })),
          h(Card, { title: 'Top 3 推荐摘要', subtitle: '按排名分排序 · 价格为筛选时的快照', action: h(Button, { quiet: true, sm: true, onClick: () => navigate('screen') }, '全部候选 →') },
            screen ? h(Picks, { picks: screen.top.slice(0, 3), plan, account, canTrade, onOrder, onDetail, busy: state.busy }) :
              h(Empty, { title: '尚无推荐记录', description: '生成最新推荐后，查看评分与建仓计划。', action: h(Button, { primary: true, disabled: state.busy, onClick: generate }, '生成最新推荐') }))),
        h(RiskRail, { screen, plan, account, config, failedCodes: state.failedCodes })));
  }
  function IfindSummary({screen}) {
    const stats = screen?.stats?.ifind;
    if (!stats) return null;
    const skipped = stats.required ? (screen.rejected ?? []).filter(p => p.ifind) : [];
    return h('div', { className:'wb-controls wb-small' },
      h('div',{className:'wb-row'},
        h('strong',null,'iFinD 基本面'), stats.required ? '必须支持买入' : '仅排名加分',
        h('span',{className:'wb-muted'},'深度校验 ',stats.total,' 只'),
        h(Badge,{tone:'primary'},'支持买入 ',stats.hits),
        h(Badge,{tone:'neutral'},'不支持买入 ',stats.misses),
        h(Badge,{tone:stats.unknown ? 'warning' : 'neutral'},'未评估 ',stats.unknown)),
      skipped.length ? h('details',null,h('summary',null,'查看基本面剔除原因（',skipped.length,' 只）'),
        h('ul',{className:'wb-plan-skips'},skipped.map(p=>h('li',{key:p.code},stockCell(p),
          h('span',null,p.ifind.value,' · ',p.ifind.desc))))) : null);
  }
  function Watchlist({screen,query,onQuery}) {
    const [filter,setFilter] = React.useState('all');
    const p = screen.paramsSnapshot.params, entries = screen.watchlist;
    const matches = entries.filter(s => (!query || s.code.includes(query) || s.name.includes(query)) &&
      (filter === 'all' || (filter === 'turnover' ? s.turnoverShortfall > 0 : s.pctExcess > 0)));
    const gap = (label, value) => value > 0 ? h('div', {className:'wb-watch-gap'},
      label, h('strong',{className:'wb-mono'}, value < 0.01 ? '<0.01' : number(value)), ' 个百分点') : null;
    const quote = s => /^\d{14}$/.test(s.quote_time) ? time(s.quote_time).slice(11,19)
      : s.quote_time ? shortTime(s.quote_time) : '日期待核';
    return h('div',{className:'wb-watch'},
      h('div',{className:'wb-controls wb-between'},
        h('div',{className:'wb-row'},
          h('input',{type:'search',className:'wb-input',placeholder:'搜索观察股名称 / 代码','aria-label':'搜索观察股名称或代码',
            value:query,onChange:e=>onQuery(e.target.value)}),
          h('select',{className:'wb-input','aria-label':'未达标条件',value:filter,onChange:e=>setFilter(e.target.value)},
            h('option',{value:'all'},'全部未达标条件'),h('option',{value:'turnover'},'换手率不足'),h('option',{value:'gain'},'涨幅超限')),
          h('span',{className:'wb-small wb-muted'},'显示 ',matches.length,' / ',entries.length,' 只')),
        h(Badge,{tone:'warning'},'仅观察 · 不参与建仓')),
      h('div',{className:'wb-controls wb-small wb-watch-info'},
        h('strong',null,'正式初筛要求换手率 ≥ ',p.turnover_min,'%，涨幅 ≤ ',p.pct_max,'%。'),
        '观察池将这两项分别放宽至 ',Math.min(p.turnover_min,p.watch_turnover_min),'% 和 ',Math.max(p.pct_max,p.watch_pct_max),'%，其余条件不变。',
        h('p',{className:'wb-muted'},'先看只差一项的股票，再按差距从小到大排列。仅使用本批次快照，重新生成推荐后更新。')),
      matches.length ? h('ul',{className:'wb-watch-list'},matches.map(s=>h('li',{key:s.full_code},
        h('div',{className:'wb-watch-name'},h('strong',null,s.name || s.code),
          h('small',{className:'wb-muted wb-mono'},s.code,' · ',quote(s))),
        h('dl',null,...[['快照价',money(s.price)],['涨幅',pnl(s.pct,true)],['换手率',number(s.turnover)+'%'],
          ['量比',number(s.vol_ratio)],['外内比',number(s.buy_ratio)]].map(([key,value])=>
          h('div',{key},h('dt',{className:'wb-muted'},key),h('dd',{className:'wb-mono'},value)))),
        h('div',{className:'wb-watch-gaps'},gap('换手率还差 ',s.turnoverShortfall),gap('涨幅超出 ',s.pctExcess))))) :
        h('div',{className:'wb-empty'},entries.length ? '没有匹配的观察股' : '本轮没有接近初筛门槛的观察股'));
  }
  // 低开提醒只存在于当前候选榜，按代码匹配，保持原始推荐和计划不变。
  const gapCode = code => String(code).replace(/^(sh|sz)/i, '');
  const gapTone = { 高: 'gap-high', 中: 'gap-medium', 低: 'gap-low' };
  function useGapRisk(data, tradeDate, top) {
    const [result, setResult] = React.useState(null);
    const [revision, refresh] = React.useState(0);
    const codes = top.map(p => gapCode(p.code)).join(',');
    React.useEffect(() => {
      if (!tradeDate || !codes) return;
      const controller = new AbortController();
      const { signal } = controller;
      const load = async () => {
        setResult(null);
        const rows = new Map(), missing = new Map();
        const supported = codes.split(',').filter(c => /^(60[0135]|00[0123]|30[01])\d{3}$/.test(c));
        try {
          for (let i = 0; i < supported.length; i += 10) {
            const batch = await data.gapRisk(tradeDate, supported.slice(i, i + 10), signal);
            if (signal.aborted) return;
            for (const row of batch) {
              const model = row.strong;
              if (row.date !== tradeDate) continue;
              if (row.error) missing.set(gapCode(row.code), row.error.split(/[，。]/)[0]);
              else if (['高','中','低'].includes(model?.level)
                  && Number.isFinite(model.deep) && model.deep >= 0 && model.deep <= 1) {
                rows.set(gapCode(row.code), row);
              }
            }
          }
          setResult({ rows, missing });
        } catch (error) {
          if (signal.aborted) return;
          const reason = /交易日历|休市日|事前模型|请等待上海时间/.test(error.message)
            ? error.message : '请检查「低开风险识别」插件是否已启用';
          setResult({ rows, reason });
        }
      };
      const wait = tradeDate === date() ? Date.parse(tradeDate + 'T14:50:00+08:00') - Date.now() : 0;
      let timer;
      if (wait > 0) {
        setResult({ waiting: true });
        timer = setTimeout(load, wait + 1000);
      } else void load();
      return () => { clearTimeout(timer); controller.abort(); };
    }, [data, tradeDate, codes, revision]);
    const rows = result?.rows;
    const high = rows && [...rows.values()].filter(row => row.strong.level === '高').length;
    const reasons = new Set(result?.missing?.values());
    const sources = [...new Set(Array.from(rows?.values() ?? [], r => r.source).filter(Boolean))];
    const summary = top.length && tradeDate ? h('div', { className:'wb-notice wb-between info' },
      h('div', { className:'wb-row', role:'status' },
        h('strong', null, '次日低开风险'),
        !rows ? (result?.waiting ? '上海时间 14:50 自动评估' : '正在联网获取行情…') :
          rows.size ? h('span', null, '已评估 ', rows.size, ' 只') : null,
        rows?.size ? h(Badge, {tone: high ? gapTone.高 : 'neutral'}, '高风险 ', high, ' 只') : null,
        rows && rows.size < top.length ? h('span', null, '未评估 ', top.length - rows.size, ' 只 · ',
          result.reason || (reasons.size === 1 ? [...reasons][0] : '请检查网络、数据权限和代码支持范围')) : null,
        sources.length ? h('span', null, '分时来源 · ', sources.join(' / ')) : null,
        h('span', { className:'wb-small' }, rows?.size ? 'M1 强势主模型 · 次日开盘较当日收盘下跌至少 1% 的概率 · ' : '', '仅提醒，不影响评分和计划')),
      rows ? h(Button, {quiet:true, sm:true, onClick:() => refresh(v => v + 1)}, '刷新低开提醒') : null) : null;
    const badge = p => {
      const row = rows?.get(gapCode(p.code));
      if (!row) return h('div', {title:result?.reason || result?.missing?.get(gapCode(p.code))},
        h(Badge, {tone:'neutral'}, rows ? '低开风险 · 未评估' : result?.waiting ? '低开风险 · 14:50 评估' : '低开风险 · 读取中'));
      const {level, deep} = row.strong;
      return h('div', {title: [row.source, row.dailySource, '截至 ' + tradeDate + ' 14:49', 'M1 强势主模型', ...(row.notes ?? [])].filter(Boolean).join(' · ')},
        h(Badge, {tone: gapTone[level]}, '大幅低开 ', number(deep * 100, 1), '% · ', level, '风险'),
        row.imputed?.length ? h('span', {className:'wb-small wb-muted', title:row.imputed.join('、')}, ' 含填补值') : null);
    };
    return {summary, badge};
  }
  function Screener({ state, data, generate, canTrade, onOrder, onDetail }) {
    const [query, setQuery] = React.useState(''), [onlyPlan, setOnlyPlan] = React.useState(false), [selected, setSelected] = React.useState([]), [compare, setCompare] = React.useState(false), [sort, setSort] = React.useState('rank'), [sortDir, setSortDir] = React.useState('asc');
    const screen = state.selected?.screen, plan = state.selected?.plan, top = screen?.top ?? [];
    const [view,setView] = React.useState('official');
    const hasWatch = screen?.paramsSnapshot?.params?.watch_enabled && Array.isArray(screen.watchlist);
    const observing = hasWatch && view === 'watch';
    const gap = useGapRisk(data, screen?.tradeDate, observing ? [] : top);
    const promoted = state.selected?.fromWatchlist ?? [];
    const allocMap = new Map((plan?.allocation ?? []).map((a) => [a.code, a]));
    const planCodes = new Set(allocMap.keys());
    React.useEffect(() => { setSelected([]); setCompare(false); }, [state.selected?.record.id]);
    const sortVal = (p, key) => {
      if (key === 'rank') return p.rank ?? 0;
      if (key === 'price') return Number(p.price) || 0;
      if (key === 'pct') return Number(change(p)) || 0;
      if (key === 'score') return Number(p.rank_score ?? score(p)) || 0;
      if (key === 'passed') return Number(p.passed_count) || 0;
      if (key === 'vr') return Number(p.vol_ratio ?? p.volumeRatio) || 0;
      if (key === 'turn') return Number(p.turnover ?? p.turnoverRate) || 0;
      if (key === 'mv') return Number(p.float_mv) || 0;
      return p.rank ?? 0;
    };
    const clickSort = (key) => {
      if (sort === key) setSortDir((d) => d === 'desc' ? 'asc' : 'desc');
      else { setSort(key); setSortDir(key === 'rank' ? 'asc' : 'desc'); }
    };
    const sortHeader = (key, label) => h('button', { type: 'button', className: 'wb-sort-btn' + (sort === key ? ' active' : ''), onClick: () => clickSort(key) },
      label, sort === key ? (sortDir === 'asc' ? ' ↑' : ' ↓') : '');
    const picks = top
      .filter((p) => (!onlyPlan || planCodes.has(p.code)) && (!query || p.code.includes(query) || p.name?.includes(query)))
      .sort((a, b) => {
        const diff = sortVal(a, sort) - sortVal(b, sort);
        return sortDir === 'asc' ? diff : -diff;
      });
    const checked = top.filter((p) => selected.includes(p.code));
    const toggle = (code) => setSelected((old) => old.includes(code) ? old.filter((c) => c !== code) : old.length < 3 ? [...old, code] : old);
    const total = screen?.total, kept = screen?.accepted ?? screen?.stats?.kept;
    const passRate = total > 0 && kept != null ? '占扫描股票的 ' + number(kept / total * 100, 1) + '%' : '等待扫描';
    const columns = [
      { key: 'select', label: '对比', render: (p) => h('input', { type: 'checkbox', 'aria-label': '对比 ' + p.name, checked: selected.includes(p.code), disabled: !selected.includes(p.code) && selected.length >= 3, title: !selected.includes(p.code) && selected.length >= 3 ? '最多同时对比 3 只候选' : undefined, onChange: () => toggle(p.code) }) },
      { key: 'rank', label: '排名', header: sortHeader('rank', '排名'), numeric: true },
      { key: 'name', label: '股票', render: p => h('div',null,
        stockCellWith(p,allocMap.has(p.code) ? h(Badge,{tone:'plan'},'计划') : null),
        gap.badge(p),
        promoted.includes(p.code) ? h(Badge,{tone:'primary'},'观察池转入') : null) },
      { key: 'price', label: '快照价格', header: sortHeader('price', '快照价格'), numeric: true, render: (p) => money(p.price) },
      { key: 'pct', label: '涨幅', header: sortHeader('pct', '涨幅'), numeric: true, render: (p) => pnl(change(p), true) },
      { key: 'score', label: '排名分', header: sortHeader('score', '排名分'), numeric: true, render: rankCell },
      ...(top.some(p => Object.keys(p.factors ?? {}).length) ? [{ key: 'factors', label: '扩展因子', render: factorCell }] : []),
      { key: 'passed', label: '通过步骤', header: sortHeader('passed', '通过步骤'), numeric: true, render: (p) => h('span', { className: 'wb-row', style: { justifyContent: 'flex-end', gap: '6px' } }, h(StepDots, { steps: p.steps }), mono((p.passed_count ?? '—') + '/8')) },
      { key: 'vr', label: '量比', header: sortHeader('vr', '量比'), numeric: true, render: (p) => number(p.vol_ratio ?? p.volumeRatio) },
      { key: 'turn', label: '换手率', header: sortHeader('turn', '换手率'), numeric: true, render: (p) => number(p.turnover ?? p.turnoverRate) + '%' },
      { key: 'mv', label: '流通市值', header: sortHeader('mv', '流通市值'), numeric: true, render: (p) => number(p.float_mv / 1e8) + ' 亿' },
      { key: 'data', label: '数据状态', render: (p) => { const missing = [...Object.values(p.steps ?? {}), ...Object.values(p.factors ?? {})].some((s) => s.pass == null); return h(Badge, { tone: missing ? 'warning' : 'primary' }, missing ? '存在未评估' : '已评估'); } },
      { key:'risk',label:'压力跌幅',render:p=>p.risk?h('div',{title:[...p.risk.notes,streakEvidence(p)].join(' · ')},p.risk.tier,' · ',p.risk.gap,'%',
        p.tail?.consecutive === null || p.tail?.limitUpCoverage == null ? h('div',{className:'wb-small wb-muted'},p.tail?.limitUpCoverage == null ? '旧批次' : '连板未评估') : null):'—'},
      { key: 'action', label: '操作', render: (p) => {
        const skipped = plan?.skipped?.find(a => a.code === p.code);
        const reason = skipped ? h(Button, { quiet: true, sm: true, title: skipped.reason, onClick: () => onDetail(p, picks) }, '未入计划 · 查看原因') : null;
        if (!allocMap.has(p.code) && !state.account.research) return reason ?? h('small', { className:'wb-muted' }, plan ? '未入计划' : '未生成计划');
        return h('div', null, reason, h(Button, { quiet: true, sm: true, disabled: state.busy || !canTrade, onClick: () => onOrder({ code: p.code, name: p.name, side: 'buy', shares: allocMap.get(p.code)?.shares ?? 100, price: p.price }) }, '准备模拟买入'));
      } },
    ];
    return h('div', { className: 'wb-stack' },
      h('div', { className: 'wb-metrics compact' }, [
        ['扫描股票', total, '当前配置板块'],
        ['筛选通过', kept, passRate],
        ['候选榜', top.length, '基础分 + 因子加分'],
        ['计划标的', plan?.allocation?.length, '满足整手与仓位上限'],
      ].map(([label, value, sub]) => h(Card, { key: label, className: 'wb-metric', body: false },
        h('span', { className: 'wb-small wb-muted' }, label),
        h('strong', { className: 'wb-metric-value' }, number(value, 0)),
        h('span', { className: 'wb-small wb-muted' }, sub)))),
      state.busy ? h('div', { className: 'wb-loading', role: 'status' }, '操作处理中，扫描完成后会刷新推荐与计划…') : null,
      h(Card, {
        title: '候选榜',
        className: screen?.stats?.ifind ? 'wb-ifind-list' : '',
        subtitle: screen ? `${screen.tradeDate} · ${sourceName(screen.source)} · ${time(screen.generatedAt)}` : '默认候选数量 10 只，按策略配置生成。',
        action: h('div', { className: 'wb-row' },
          screen ? h(Badge, { tone: (screen.scoringVersion ?? screen.params?.scoring_version) === 'v1' ? 'neutral' : 'primary' }, scoringLabel(screen.scoringVersion ?? screen.params?.scoring_version)) : null,
          regimeBadge(screen?.market?.regime),
          h(Button, { primary: true, disabled: state.busy, onClick: generate }, state.busy ? '处理中…' : '生成最新推荐')),
        body: false,
      },
        screen?.stats?.toi ? h('div',{className:'wb-estimate wb-small'},
          '深检 TOI · 已评估 ',screen.stats.toi.evaluated,' / ',screen.stats.toi.total,' 只 · 扣分 ',screen.stats.toi.penalized,
          ' 只 · 未评估 ',screen.stats.toi.unknown,' 只', screen.market?.toi_source ? ' · ' + screen.market.toi_source : '') : null,
        hasWatch ? h('div',{className:'wb-subtabs-bar wb-watch-tabs'},h(Tabs,{label:'候选分组',value:view,onChange:setView,
          items:[{id:'official',label:'正式候选',count:top.length},{id:'watch',label:'潜力候选观察池',count:screen.watchlist.length}]})) : null,
        observing ? h(Watchlist,{screen,query,onQuery:setQuery}) : h(React.Fragment ?? 'div',null,
        gap.summary,
        h('div', { className: 'wb-controls wb-between' },
          h('div', { className: 'wb-row' },
            h('input', { id: 'wb-candidate-search', type: 'search', className: 'wb-input', placeholder: '搜索股票名称 / 代码', 'aria-label': '搜索股票名称或代码', value: query, onChange: (e) => setQuery(e.target.value) }),
            query ? h(Button, { quiet: true, sm: true, onClick: () => setQuery('') }, '清除') : null,
            h('label', { className: 'wb-row wb-small', style: { cursor: 'pointer' } }, h('input', { type: 'checkbox', checked: onlyPlan, onChange: (e) => setOnlyPlan(e.target.checked) }), '仅计划标的'),
            h('select', { className: 'wb-input', 'aria-label': '候选排序', value: ['rank', 'score', 'pct'].includes(sort) ? sort : 'rank', onChange: (e) => { setSort(e.target.value); setSortDir(e.target.value === 'rank' ? 'asc' : 'desc'); } },
              h('option', { value: 'rank' }, '排名排序'), h('option', { value: 'score' }, '排名分降序'), h('option', { value: 'pct' }, '涨幅降序')),
            top.length ? h('span', { className: 'wb-small wb-muted' }, `显示 ${picks.length} / ${top.length} 只`) : null),
          h('div', { className: 'wb-row' },
            checked.map((p) => h(Badge, { key: p.code, tone: 'primary' }, p.name, h('button', { type: 'button', style: { border: 0, background: 'transparent', color: 'inherit', padding: '0 2px', lineHeight: 1 }, 'aria-label': '取消对比 ' + p.name, onClick: () => toggle(p.code) }, '×'))),
            h(Button, { sm: true, primary: checked.length >= 2, disabled: checked.length < 2, onClick: () => setCompare(true) }, '对比已选 ', mono(checked.length + '/3')))),
        h(IfindSummary, {screen}),
        h(Table, { columns, rows: picks, dense: true, onRow: (p) => onDetail(p, picks), empty: !screen ? '尚未生成推荐' : top.length ? '没有匹配的候选' : '本轮保持空仓' }))),
      !observing && screen?.dataGaps?.length ? h(Card, { title: '数据完整性', action: h(Badge, { tone: 'warning' }, mono(screen.dataGaps.length), ' 项缺口') }, screen.dataGaps.map((w, i) => h('p', { key: i, className: 'wb-small wb-muted' }, typeof w === 'string' ? w : JSON.stringify(w)))) : null,
      compare ? h(Compare, { picks: checked, onClose: () => setCompare(false) }) : null);
  }
  function PlanPicker({state, data}) {
    const selected = state.selected?.record;
    const records = state.records ?? [];
    if (!selected || !records.length) return null;
    const choices = records.some(r => r.id === selected.id) ? records : [selected, ...records];
    return h('label', {className:'wb-plan-picker wb-small wb-muted'}, '选股批次',
      h('select', {id:'wb-plan-run', className:'wb-input', value:selected.id, disabled:state.busy || state.status === 'loading',
        onChange:e => data.select(e.target.value)}, choices.map(r => {
        const count = r.id === selected.id ? state.selected.plan?.allocation?.length ?? null : r.planCount;
        const stamp = r.generatedAt ? time(r.generatedAt,false).replace(' CST','') : '#' + (r.sequence ?? r.id.slice(0,6));
        const hint = count === null ? ' · 未归档计划' : count == null ? '' : ' · 入选 ' + count + ' 只';
        return h('option', {key:r.id, value:r.id}, r.tradeDate + ' ' + stamp + hint + (r.id === state.latestId ? ' · 最新' : ''));
      })));
  }

  function PlanFold({title, summary, children}) {
    return h('details', {className:'wb-collapsible wb-plan-fold'},
      h('summary', null, h('strong', null, title), h('span',{className:'wb-small wb-muted'},summary),
        h('span',{className:'wb-collapsible-caret','aria-hidden':true},'›')),
      h('div',{className:'wb-plan-content'},children));
  }

  function PlanFacts({rows, primary = false}) {
    return h('dl',{className:primary ? 'wb-plan-totals' : 'wb-plan-facts'},
      rows.map(([label,value]) => h('div',{key:label},h('dt',{className:'wb-small wb-muted'},label),h('dd',{className:'wb-mono'},value))));
  }

  // 只按已归档的原因汇总。逐项保留当时阈值，缺失数据单列，同一标的同一项只计一次。
  function skipCounts(skipped) {
    const counts = new Map();
    for (const {reason = ''} of skipped) {
      const labels = new Set();
      for (const part of String(reason).replace('关键量价、指数或分时数据未评估','关键数据未评估').split('、')) {
        const bound = /^(日内位置|高点回落|MA(?:5|20) 乖离) [\d.]+% ([<>]) ([\d.]+%)/.exec(part);
        const score = /基础分 [\d.]+ 分低于(弱市)?建仓最低门槛 ([\d.]+ 分)/.exec(part);
        if (bound) labels.add(bound[1] + (bound[2] === '<' ? '低于 ' : '超过 ') + bound[3]);
        else if (score) labels.add((score[1] ?? '') + '基础分低于 ' + score[2]);
        else if (/空仓/.test(part)) labels.add('市场空仓保护');
        else if (/缺失|缺少|过期|无效|未评估|快照|日K不足|相关性.*不足/.test(part)) labels.add('数据缺失或无效');
        else if (/相关性/.test(part)) labels.add('相关性超限');
        else if (/压力损失/.test(part)) labels.add('压力预算不足');
        else if (/一手/.test(part)) labels.add('资金不足一手');
        else if (/名额|已持有/.test(part)) labels.add('持仓限制');
        else labels.add('其他未入选原因');
      }
      for (const label of labels) counts.set(label,(counts.get(label) ?? 0) + 1);
    }
    return [...counts].sort((a,b) => b[1]-a[1]);
  }

  function EmptyPlan({plan, skipped}) {
    const protect = plan.regimeScale === 0;
    const title = protect ? '市场普跌避险 · 自动建议空仓' :
      skipped.length ? skipped.length + ' 只候选均未入选' : '本轮没有满足建仓条件的标的';
    const items = protect ? [] : skipCounts(skipped);
    return h(Card, {title, className:'wb-plan-overview', body:false,
      action:items.length>1 ? h('span',{className:'wb-small wb-muted'},'同一只股票可能触发多项条件') : null},
      items.length ? h('ul',{className:'wb-plan-counts'},items.map(([label,count]) =>
        h('li',{key:label},h('span',null,label),
          h('span',{className:'wb-plan-track','aria-hidden':true},h('span',{style:{width:count/skipped.length*100+'%'}})),
          h('strong',null,count+' 只')))) : null,
      h('div',{className:'wb-plan-note wb-small wb-muted'},protect ? plan.regime?.reason : entrySummary(plan),
        h('span',null,'本批计划投入 ',money(0),'，未占用账户额度。')));
  }

  function PlanPositions({plan, rows, canTrade, busy, onOrder, riskLeft, required}) {
    // 沿用计划的分配顺序，区分当时生效的单票和组合上限，不使用今天的账户余额。
    let remaining = Math.round((plan.portfolioLimit - (plan.accountAtPlan?.risk ?? 0))*100);
    const single = Math.round(plan.singleLimit * 100);
    const reductions = new Map();
    for (const a of rows) {
      if (a.originalShares > a.shares) {
        const bound = remaining > single ? '单票压力上限' : remaining < single ? '组合剩余额度' : '压力损失上限';
        reductions.set(bound,(reductions.get(bound) ?? 0)+1);
      }
      remaining -= Math.round(a.stressLoss*100);
    }
    const share = plan.capital > 0 ? number(plan.deployed/plan.capital*100)+'%' : '—';
    const actionableCount = rows.filter(a => !a.status.blocked).length;
    const status = !canTrade ? '仅供查看' : actionableCount ? actionableCount + ' 只可准备模拟买入' : '暂无可执行标的';
    const columns = [
      {key:'name',label:'股票',render:a=>h('div',null,stockCell(a),ifindBadge(a.ifind))},
      {key:'price',label:'参考价',numeric:true,render:a=>money(a.price)},
      {key:'shares',label:'计划股数',numeric:true,render:a=>h('div',null,
        h('strong',{className:'wb-plan-shares'},number(a.shares,0),' 股'),
        a.originalShares>a.shares ? h('small',null,'风控前 ',number(a.originalShares,0),' 股') : null)},
      {key:'cost',label:'买入金额',numeric:true,render:a=>h('div',null,money(a.cost),
        h('small',null,'另计费用 ',money(a.estimatedBuyFee)))},
      {key:'stress',label:'压力损失',numeric:true,render:a=>a.stressLoss==null?'—':h('div',null,money(a.stressLoss),
        a.stressGap!=null ? h('small',null,'假设下跌 ',a.stressGap,'%') : null)},
      {key:'execution',label:'状态与操作',render:a=>a.status.blocked ? h(Badge,{tone:a.status.tone},a.status.text) :
        h(Button,{primary:true,sm:true,disabled:busy || !canTrade,
          onClick:()=>onOrder({code:a.code,name:a.name,side:'buy',shares:a.shares,price:a.price})},'准备模拟买入')},
    ].map(c=>({...c,mobileLabel:c.label}));
    return h(Card,{title:'计划买入 '+rows.length+' 只',body:false,className:'wb-plan-overview',
      action:h('span',{className:'wb-small wb-muted'},status)},
      h(PlanFacts,{primary:true,rows:[['计划投入（含费）',money(required)],['买入金额占策略本金',share],
        ['计划压力损失',money(plan.stressLoss)],['计划后剩余风险额度',money(riskLeft)]]}),
      h('div',{className:'wb-plan-table','aria-label':'建仓明细',role:'group'},h(Table,{dense:true,columns,rows})),
      h('div',{className:'wb-plan-note wb-small wb-muted'},
        h('span',null,reductions.size ? [...reductions].map(([bound,n])=>n+' 只股票因'+bound+'调减股数').join('，') : '按 100 股整手测算，买入金额未含费用。'),
        plan.singleLimit != null ? h('span',null,'当时单票压力上限 ',money(plan.singleLimit)) : null));
  }

  function PlanAllocation({plan}) {
    if (!plan.allocation?.length || !(plan.capital>0)) return null;
    const pct = amount => Math.max(0,amount/plan.capital*100);
    const rest = Math.max(0,100-pct(plan.deployed));
    return h('div',{className:'wb-plan-allocation'},
      h('h3',null,'资金分配'),h('div',{className:'wb-allocation','aria-label':'计划资金分配'},
        plan.allocation.map((a,i)=>h('span',{key:a.code,className:'slot-'+(i%5),style:{width:pct(a.cost)+'%'},title:a.name+' '+number(pct(a.cost))+'%'}))),
      h('div',{className:'wb-row wb-small'},plan.allocation.map((a,i)=>h('span',{key:a.code},
        h('span',{className:'wb-alloc-dot slot-'+(i%5)}),' ',a.name,' ',number(pct(a.cost))+'%')),
        h('span',null,h('span',{className:'wb-alloc-dot cash'}),' 其余本金 ',number(rest)+'%')),
      h('p',{className:'wb-small wb-muted'},'按买入金额占策略本金的比例展示，不含费用。其余本金不代表可用现金。'));
  }

  function BuildPlan({ state, config, canTrade, onOrder }) {
    const plan = state.selected?.plan, account = state.account;
    if (!plan) return h(Card, null, h(Empty, { title: '暂无对应建仓计划', description: '生成最新推荐会同时创建本轮建仓计划；历史批次可能未归档计划。' }));
    const allocation = plan.allocation ?? [], planRules = state.selected?.screen?.paramsForPlan?.plan ?? config.plan;
    const minBuffer = config.cashBufferPct ?? 20, maxPosPct = config.maxPositionPct ?? 35, maxNames = config.topN ?? 3;
    const risk = state.strategy?.risk ?? config.risk;
    const exp = state.exposure;
    const limits = plan.risk && exp && risk && Boolean(risk.research) === Boolean(account.research) && Number.isFinite(risk.portfolioPct)
      ? Sizing.budgetLimits({cashBufferPct:minBuffer,maxPositionPct:maxPosPct},config.capital ?? plan.capital,exp,plan.regimeScale ?? 1,risk,Math.round(plan.budget*100)) : null;
    const checkAccount = (a) => {
      if(!canTrade) return {text:'仅供查看',blocked:true,tone:'neutral'};
      if(account.orders?.some(o=>o.code===a.code && o.side==='buy' && o.status==='pending')) return {text:'待确认',blocked:true,tone:'warning'};
      if (account.positions.some((p) => p.code === a.code)) return { text: '已持有，不补仓', blocked: true, tone: 'neutral' };
      if(!account.research && state.exposure){
        if(state.exposure.exposures.length>=maxNames)return {text:'持仓和待确认名额已满',blocked:true,tone:'warning'};
        if(!limits)return {text:'账户额度待复核',blocked:true,tone:'warning'};
        if(a.cost+a.estimatedBuyFee>limits.available/100+1e-6)return {text:'剩余市场预算不足',blocked:true,tone:'warning'};
        if(a.stressLoss>limits.single/100+1e-6)return {text:'单票压力损失超限',blocked:true,tone:'warning'};
        if(a.stressLoss>limits.remainingRisk/100+1e-6)return {text:'组合压力损失超限',blocked:true,tone:'warning'};
      }
      if (account.positions.length >= maxNames) return { text: '已达持股数量上限', blocked: true, tone: 'warning' };
      if (a.cost + a.estimatedBuyFee > account.cash - account.equity * minBuffer / 100) return { text: '现金不足或突破缓冲', blocked: true, tone: 'warning' };
      if (a.cost > account.equity * maxPosPct / 100) return { text: '超过实际单票上限', blocked: true, tone: 'warning' };
      return { text: '可执行 · 下单复核', blocked: false, tone: 'primary' };
    };
    const rows = allocation.map(a=>({...a,status:checkAccount(a),
      ifind:state.selected.screen?.top?.find(p=>p.code===a.code)?.factors?.ifind_fundamentals}));
    const actionableItems = rows.filter(a=>!a.status.blocked);
    const actionableNeed = actionableItems.reduce((sum, a) => sum + (Number(a.cost) || 0) + (Number(a.estimatedBuyFee) || 0), 0);
    const projectedCash = account.cash - actionableNeed - (account.research?0:(state.exposure?.pendingCents??0)/100);
    const projectedBuf = account.equity > 0 ? projectedCash / account.equity * 100 : null;
    const required = plan.deployed + (plan.deployedFees ?? 0);
    const riskLeft = plan.remainingStress ?? Math.max(0,plan.portfolioLimit-(plan.accountAtPlan?.risk??0)-plan.stressLoss);
    const fundsLeft = plan.remainingFunds ?? Math.max(0,plan.available-required);
    const skipped = plan.skipped ?? [];
    const market = plan.regime?.label ?? REGIME_LABELS[plan.regime?.level];
    const activeRisk = limits && exp.riskCents > limits.portfolio;
    const ruleText = entrySummary(plan);
    const budgetLabel = [market, '预算 '+money(plan.budget ?? plan.capital)].filter(Boolean).join(' · ');
    const accountLabel = '持仓 '+account.positions.length+' / '+maxNames+' 只' +
      (limits ? ' · 剩余建仓资金 '+money(limits.available/100) : '');
    return h('div', {className:'wb-stack wb-plan'},
      activeRisk ? h(Notice,{tone:'error'},'当前组合压力超额 ',money((exp.riskCents-limits.portfolio)/100)) : null,
      allocation.length ? h(PlanPositions,{plan,rows,canTrade,busy:state.busy,onOrder,riskLeft,required}) :
        h(EmptyPlan,{plan,skipped}),
      h('div',{className:'wb-card wb-plan-groups'},
        skipped.length ? h(PlanFold,{title:'未入选原因',summary:skipped.length+' 只'},
          allocation.length && ruleText ? h('p',{className:'wb-small wb-muted'},ruleText) : null,
          h('ul',{className:'wb-plan-skips'},skipped.map((item,i) =>
            h('li',{key:i},stockCell(item),h('span',{className:'wb-muted'},item.reason || '未记录原因'))))) : null,
        h(PlanFold,{title:'批次资金与风控',summary:budgetLabel},
          h('div',{className:'wb-between'},
            h('h3',null,'策略测算计划 · ',plan.tradeDate),
            h('div',{className:'wb-row'},plan.scoringVersion ? h(Badge,{tone:'primary'},scoringLabel(plan.scoringVersion)) : null,regimeBadge(plan.regime))),
          h(PlanFacts,{rows:[['策略资金',money(plan.capital)],['基准预算',money(plan.baseBudget)],
            ['有效预算',money(plan.budget ?? plan.capital)],['批次可用资金',money(plan.available)],
            ['计划投入（含费）',money(required)],['预计买入费用',money(plan.deployedFees)],
            ['计划后剩余资金',money(fundsLeft)],['计划剩余现金',money(plan.cashLeft)]]}),
          plan.regime?.reason ? h('p',{className:'wb-small wb-muted'},plan.regime.reason) : null,
          h(PlanAllocation,{plan}),
          plan.risk ? h('div',{className:'wb-plan-section'},
            h('h3',null,'隔夜压力损失'),
            h(PlanFacts,{rows:[['当时单票上限',money(plan.singleLimit)],['当时组合上限',money(plan.portfolioLimit)],
              ['原有压力占用',money(plan.accountAtPlan?.risk)],['本计划压力损失',money(plan.stressLoss)],
              ['计划后剩余风险',money(riskLeft)]]}),
            h('p',{className:'wb-small wb-muted'},
              plan.accountAtPlan ? '已计入生成时的持仓和待确认买入。' : '按策略本金测算，未计入账户持仓。',
              '压力损失包含双边费用和滑点，实际损失可能更高。')) : null,
          plan.effectiveParams ? h('p',{className:'wb-small wb-muted'},plan.presetApplied?'匹配板块预设':'使用自定义参数',
            ' · 涨幅 ',plan.effectiveParams.pct_min,'–',plan.effectiveParams.pct_max,'% · 振幅 ',
            plan.effectiveParams.amp_min,'–',plan.effectiveParams.amp_max,'% · 入围 ',plan.minScore,' 分') : null,
          ruleText ? h('p',{className:'wb-small wb-muted'},ruleText) : null),
        h(PlanFold,{title:account.research?'当前研究账户':'当前模拟账户',summary:accountLabel},
          h('h3',null,account.research?'研究账户 · 仅供参考':'实际可执行状态'),
          h(PlanFacts,{rows:[['实际现金',money(account.cash)],['当前权益',money(account.equity)],
            ['已有持仓',account.positions.length+' / '+maxNames+' 只'],['现金缓冲要求',number(minBuffer,0)+'%'],
            ...(limits ? [['持仓及待确认压力',money(exp.riskCents/100)],['当前组合上限',money(limits.portfolio/100)],
              ['组合剩余风险',money(limits.remainingRisk/100)],['待确认预留资金',money(exp.pendingCents/100)],
              ['剩余建仓资金',money(limits.available/100)]] : [])]}),
          actionableItems.length ? h('div',{className:'wb-estimate wb-small'},
            h('span',null,'执行其余 ',actionableItems.length,' 只后预计现金 ',mono(money(projectedCash))),
            projectedBuf != null ? h(Badge,{tone:projectedBuf<minBuffer?'warning':'primary'},'预计缓冲 '+number(projectedBuf)+'%') : null) : null,
          h('p',{className:'wb-small wb-muted'},limits ? '使用当前账户占用和所选批次的市场系数及预算上限。未下单计划不占用额度。' : '暂未读取同模式账户额度。')),
        h(PlanFold,{title:'交易纪律',summary:'尾盘买入 · 次日 '+planRules.forceExitTime+' 前清仓'},
          h('ol',{className:'wb-timeline'},[
            ['T 日尾盘',planRules.entryWindow,'分批买入，保留现金缓冲，按市场情绪调整预算。买入后不补仓。'],
            ['T+1 开盘',planRules.exitWindow,'相对昨收止盈 +'+planRules.takeProfitGapPct+'%，止损 -'+planRules.stopLossGapPct+'%。强承接留仓跟踪均价线和高点回撤 2%。'],
            ['盘中与清仓','09:40 / '+planRules.forceExitTime,'09:40 起低于均价线且创新低时提前止损，'+planRules.forceExitTime+' 前市价清仓，最多持有 '+planRules.maxHoldDays+' 个交易日。'],
          ].map(([label,when,description])=>h('li',{key:label},h('h3',null,label),mono(when),h('p',{className:'wb-small wb-muted'},description)))))));
  }
  function Positions({ state, config, data, tab, setTab, onOrder, onReceipt, onToast }) {
    const [filter, setFilter] = React.useState('all');
    const account = state.account, positions = account.positions ?? [], orders = account.orders ?? [];
    const market = new Map((state.positionQuotes ?? []).map((p) => [p.code, p]));
    const failed = new Set(state.failedCodes ?? []);
    const act = async (fn, msg) => { try { await fn(); if (msg) onToast?.(msg); } catch { /* data adapter publishes actionable errors */ } };
    const opening = (p) => market.get(p.code)?.quoteTime === p.quoteTime ? market.get(p.code)?.openPct : null;
    const discipline = (p) => {
      const open = opening(p);
      if (p.availableShares < 100) return { text: 'T+1 不可卖', tone: 'neutral' };
      if(market.get(p.code)?.stale)return {text:'旧报价 · 暂停提醒',tone:'neutral'};
      if(open!=null && market.get(p.code)?.signal)return {text:market.get(p.code).signal,tone:'warning'};
      if (open != null && open >= config.plan.takeProfitGapPct) return { text: '开盘止盈条件达标', tone: 'buy' };
      if (open != null && open <= -config.plan.stopLossGapPct) return { text: '开盘止损条件达标', tone: 'danger' };
      return { text: config.plan.forceExitTime + ' 清仓纪律', tone: 'neutral' };
    };
    return h('div', { className: 'wb-stack' },
      h(Metrics, { account }),
      h('div', { className: 'wb-between wb-subtabs-bar' },
        h(Tabs, { items: [{ id: 'holdings', label: '当前持仓' }, { id: 'orders', label: '模拟订单', count: orders.filter(actionable).length }], value: tab, onChange: setTab, label: '持仓与订单' }),
        h(Button, { sm: true, disabled: state.busy, onClick: () => act(() => data.refreshPnl(), '持仓估值已更新') }, state.busy ? '更新中…' : '更新估值')),
      h(Notice, { tone: 'info' }, '开盘涨跌幅按昨收计算，持仓浮盈亏按含费用成本计算。10:00 清仓和止盈止损仅作纪律提示，卖出需要用户逐笔确认。'),
      failed.size ? h(Notice, null, '部分估值更新失败：' + [...failed].join('、') + '，对应股票保留上次快照。') : null,
      tab === 'holdings' ? h(Card, { title: '当前模拟持仓', body: false }, h(Table, {
        dense: true,
        rows: positions,
        columns: [
          { key: 'name', label: '股票', render: stockCell },
          { key: 'shares', label: '持仓 / 可卖', numeric: true, render: (p) => h('div', null, mono(number(p.shares, 0) + ' / ' + number(p.availableShares, 0)), p.availableShares < p.shares ? h('small', null, '买入当日 T+1 不可卖') : null) },
          { key: 'cost', label: '含费成本', numeric: true, render: (p) => money(p.averageCost) },
          { key: 'price', label: '估值价格', numeric: true, render: (p) => h('div', { title: time(p.quoteTime) }, money(p.price), h('small', null, p.priceSource === 'fill' ? '成交价参考' : shortTime(p.quoteTime)), failed.has(p.code) ? h(Badge, { tone: 'warning' }, '旧快照') : null) },
          { key: 'opening', label: '开盘涨跌幅', numeric: true, render: (p) => opening(p) == null ? h(Button, { quiet: true, sm: true, disabled: state.busy, onClick: () => act(() => data.refreshPnl(), '持仓估值已更新') }, '刷新获取') : pnl(opening(p), true) },
          {key:'net',label:'预计卖出净盈亏',numeric:true,render:p=>market.get(p.code)?.netPnl==null?'—':h('div',null,signedMoney(market.get(p.code).netPnl),h('small',null,pct(market.get(p.code).netPnl/p.cost*100)))},
          { key: 'pnl', label: '持仓浮盈亏', numeric: true, render: (p) => { const basis = (Number(p.averageCost) || 0) * (Number(p.shares) || 0); const r = basis > 0 && p.unrealizedPnl != null ? p.unrealizedPnl / basis * 100 : null; return h('div', null, pnl(p.unrealizedPnl, false, true), r != null ? h('small', null, pnl(r, true)) : null); } },
          { key: 'weight', label: '仓位', numeric: true, render: (p) => number(account.equity > 0 ? p.marketValue / account.equity * 100 : null) + '%' },
          { key: 'discipline', label: '纪律提示', render: (p) => { const d = discipline(p); return h(Badge, { tone: d.tone }, d.text); } },
          { key: 'action', label: '操作', render: (p) => h(Button, { primary: true, sm: true, disabled: state.busy || p.availableShares < 100, onClick: () => onOrder({ code: p.code, name: p.name, side: 'sell', shares: Math.floor(p.availableShares / 100) * 100, availableShares: p.availableShares, price: p.price }) }, '准备模拟卖出') },
        ],
        empty: '当前没有模拟持仓',
      })) :
        h(Card, { title: '模拟订单记录', subtitle: '实时买单预留额度，过期后须重新报价', action: h('select', { className: 'wb-input', 'aria-label': '订单状态筛选', value: filter, onChange: (e) => setFilter(e.target.value) }, h('option', { value: 'all' }, '全部状态'), Object.entries(statusNames).map(([id, label]) => h('option', { key: id, value: id }, label))), body: false },
          h(Table, {
            dense: true,
            rows: orders.filter((o) => filter === 'all' || o.status === filter),
            rowKey: (o) => o.id,
            onRow: onReceipt,
            columns: [
              { key: 'time', label: '时间', render: (o) => mono(shortTime(o.createdAt), { title: time(o.createdAt) }) },
              { key: 'name', label: '股票', render: stockCell },
              { key: 'side', label: '方向', render: (o) => h(Badge, { tone: o.side === 'buy' ? 'buy' : 'sell' }, o.side === 'buy' ? '模拟买入' : '模拟卖出') },
              { key: 'shares', label: '股数', numeric: true, render: (o) => number(o.shares, 0) },
              { key: 'price', label: '参考价格', numeric: true, render: (o) => money(o.price) },
              { key: 'fee', label: '费用', numeric: true, render: (o) => money(o.fee) },
              { key: 'status', label: '状态', render: (o) => h(Badge, { tone: actionable(o) ? 'warning' : o.status === 'filled' ? 'primary' : 'neutral' }, statusNames[o.status]) },
              { key: 'action', label: '操作', render: (o) => actionable(o) ? h('div', { className: 'wb-row' },
                h(Button, { quiet: true, sm: true, disabled: state.busy, onClick: () => onOrder({ orderId: o.id, code: o.code, name: o.name, side: o.side, shares: o.shares, price: o.price }) }, '重新报价 / 复核'),
                h(Button, { className: 'danger-quiet', sm: true, disabled: state.busy, onClick: () => act(() => data.cancel(o.id), '订单已取消') }, '取消订单')) :
                h(Button, { quiet: true, sm: true, onClick: () => onReceipt(o) }, '查看回执') },
            ],
          })));
  }
  const studyBoards={cyb:'创业板',main:'沪深主板',all:'主板及创业板',scb:'科创板'};
  function StudyFilters({scope,onChange,custom}) {
    const update=key=>e=>onChange({...scope,[key]:e.target.value});
    return h('div',{className:'wb-row'},
      h('label',{className:'wb-small'},'归档行情源 ',h('select',{className:'wb-input',value:scope.provider,onChange:update('provider')},
        ['tencent','klineapi'].map(id=>h('option',{key:id,value:id},sourceName(id))))),
      h('label',{className:'wb-small'},'归档板块 ',h('select',{className:'wb-input',value:scope.board,onChange:update('board')},
        Object.entries(studyBoards).map(([id,name])=>h('option',{key:id,value:id},name)))),
      h('label',{className:'wb-small'},'决策时间 ',h('input',{type:'time',min:'14:30',max:'14:54',className:'wb-input',value:scope.decision,onChange:update('decision')})),
      custom?h(Button,{sm:true,quiet:true,onClick:()=>onChange(null)},'恢复采集范围'):null);
  }
  function StudyPanel({state,data,from,to,onToast,scope,custom,onChange}) {
    const [report,setReport]=React.useState(null), [error,setError]=React.useState('');
    const [refresh,setRefresh]=React.useState(0), [selected,setSelected]=React.useState('');
    const {decision,provider,board}=scope, reload=()=>setRefresh(n=>n+1);
    React.useEffect(()=>{
      let active=true;
      setReport(null);setError('');
      if(from && to && from>to)return;
      if(!data.studyReport||!state.studyTimer){setError('请更新插件后重新打开工作台');return;}
      data.studyReport({from,to,decision,provider,board}).then(r=>{if(active)setReport(r);})
        .catch(e=>{if(active)setError(e.message);});
      return ()=>{active=false;};
    },[from,to,decision,provider,board,refresh,state.studyTimer?.message,state.studyTimer?.enabled,state.latestId]);
    const timer=state.studyTimer??report?.timer??{}, s=report?.summary, meta=report?.meta;
    const toggle=async()=>{
      try {
        const result=await data.research({action:'studyTimer',confirmed:true,enabled:!timer.enabled});
        onToast?.(result.enabled?'已开启本工作区定时采集':'已关闭定时采集');
        reload();
      }catch{ /* adapter reports errors */ }
    };
    const collect=async()=>{
      try{
        const r=await data.research({action:'studyCollect',decision,from,to});
        onToast?.('已请求 '+r.requested+' 只，保存分时 '+r.archived+' 只，仍可补采 '+r.summary.pending+' 项');
        reload();
      }catch{ /* adapter reports errors */ }
    };
    const labels={ready:'齐备',missing:'缺批次',invalid:'批次无效',calendar:'缺日历',gap:'缺行情',waiting:'等待',stale:'过期'};
    const day=report?.days.find(d=>d.date===selected)??report?.days.find(d=>d.targets.length);
    const count=(d,k)=>d[k]==null?'—':d[k]+' / '+d.targets.length;
    const status=t=>t.ready?(t.extension?'可补至 11:30':t.needPrice?'待复核日价':'完整'):t.needMinutes?'今天可补分时':t.needPrice?'可核对日价':t.pastGap?'分时已跨日':t.issues.length?'待核对':'等待';
    return h('div',{className:'wb-stack'},
      h(Card,{title:'双榜样本采集',subtitle:meta?sourceName(meta.provider)+' · '+studyBoards[meta.board]+' · '+meta.from+' 至 '+meta.to+' · 上海时间':'默认检查近 14 个自然日',
        action:h('div',{className:'wb-row'},
          h(Button,{sm:true,quiet:true,disabled:state.busy,onClick:reload},'刷新检查'),
          h(Button,{sm:true,primary:true,disabled:custom||state.busy||!s?.pending||timer.preview,onClick:collect},'补采缺口'))},
        h(StudyFilters,{scope,custom,onChange}),
        custom?h(Notice,null,'正在只读查看其他归档范围。恢复采集范围后可补采和管理定时任务。'):h('div',{className:'wb-study-controls wb-between'},
          h('div',null,h('strong',null,'本工作区定时采集 '),
            h(Badge,{tone:timer.paused?'warning':timer.enabled?'primary':''},timer.preview?'预览已禁用':timer.paused?'暂停':timer.running?'采集中':timer.enabled?'已开启':'已关闭'),
            h('p',{className:'wb-small wb-muted'},'交易日 14:47 预取腾讯历史日 K，14:49:33 重新扫描，15:05 补尾盘，次日 10:05 补早盘。会使用当前行情源及已启用的 iFinD 额度。'),
            h('p',{className:'wb-small wb-muted'},'仅在宿主运行且电脑唤醒时执行。重启后需重新开启。研究扫描不替换正式推荐，不下单。'),
            timer.message?h('p',{className:'wb-small'},timer.last?timer.last.replace('T',' ')+' · ':'',timer.message):null),
          h(Button,{sm:true,disabled:state.busy||!state.studyTimer||timer.preview,onClick:toggle},timer.enabled?'关闭定时采集':'开启定时采集'))),
      error?h(Notice,{tone:'error'},error):null,
      !s && !error && !(from&&to&&from>to)?h(Notice,null,'正在读取本地样本…'):null,
      s?h('div',{className:'wb-metrics compact'},[
        ['行情齐备 / 已到次晨',s.ready+' / '+s.mature,'按选股日计，含有效空榜'],
        ['选中批次 / 应观察日',s.selected+' / '+s.expected,decision+':00 前最后一批，含截止时刻'],
        ['两榜合计跟踪',s.tracked+' 只次','仅 B 榜新增 '+s.bOnly+' 只次'],
        ['当前可补采',s.pending+' 项','缺批次或行情等共 '+s.missing+' 天']
      ].map(([label,value,note])=>h(Card,{key:label,className:'wb-metric',body:false},
        h('span',{className:'wb-small wb-muted'},label),h('strong',{className:'wb-metric-value'},value),h('span',{className:'wb-small wb-muted'},note)))):null,
      s?h(Card,{title:'逐日覆盖',body:false,subtitle:'按选股日查看尾盘和次日早盘。跨日分时无法通过当天接口追补。'},
        h(Table,{dense:true,rows:report.days,rowKey:d=>d.date,selected:day?.date,empty:'区间内没有交易日',columns:[
          {key:'date',label:'选股日',render:d=>d.targets.length?h(Button,{sm:true,quiet:true,onClick:()=>setSelected(d.date)},d.date):mono(d.date)},
          {key:'state',label:'状态',render:d=>h(Badge,{tone:d.state==='ready'?'primary':d.state==='waiting'?'':'warning'},labels[d.state])},
          {key:'batch',label:'生成时间 / 最旧报价',render:d=>d.runId?h('div',{title:d.runId},time(d.generatedAt,false),h('small',null,d.studyOnly?'研究':'正式',d.maxAge!=null?' · '+d.maxAge+' 秒前':'')):'—'},
          {key:'tail',label:'尾盘',render:d=>count(d,'tailCount')},{key:'morning',label:'次晨',render:d=>count(d,'morningCount')},
          {key:'reason',label:'原因 / 下一步',render:d=>h('div',{className:'wb-study-text'},d.reason)}
        ]})):null,
      day?h(Card,{title:day.date+' · '+day.poolSize+' 只合格候选，跟踪 '+day.targets.length+' 只',body:false,
        subtitle:'A 保留涨停加分，B 去除该项实际加分。次日 '+(day.nextDay??'待确认')+' · 批次 '+day.runId.slice(0,8)+' · 配置 '+day.setupKey.slice(0,8)},
        h(Table,{dense:true,rows:day.targets,columns:[
          {key:'stock',label:'股票',render:stockCell},
          {key:'rank',label:'A / B 名次',render:t=>mono((t.rankA??'—')+' / '+(t.rankB??'—'))},
          {key:'gene',label:'封板证据',render:t=>(t.gene===true?'命中':t.gene===false?'未命中':'未评估')+' · '+t.checkedDays+'/20'},
          {key:'time',label:'快照 / 分时',render:t=>h('div',null,time(t.quoteTime,false),h('small',null,t.lastMinute))},
          {key:'status',label:'采集状态',render:t=>h('div',null,status(t),t.estimated?h('small',null,'均价估算'):null)},
          {key:'issues',label:'缺失或冲突',render:t=>h('div',{className:'wb-study-text',title:time(t.attemptedAt)},[...t.issues,t.error,t.pastGap?'过往分时无法在线补采':''].filter(Boolean).join(' · ')||'—')}
        ]})):null);
  }
  const validationViews=[
    {id:'limit_up_ab',label:'涨停加分对照',note:'A 保留近 20 日涨停加 5 分，B 在截榜前去掉该项实得分。日均差为 A 减 B，正数表示 A 占优。'},
    {id:'segments',label:'三段收益',note:'按原策略回放成交。尾盘、纯隔夜、次晨三段毛盈亏相加，再减双边费用和滑点。'},
    {id:'exits',label:'卖点对照',note:'固定原策略买入价和股数，比较原有纪律、09:35 和 10:00 定时卖出。只统计三种退出都能结算的日期。'}
  ];
  const yuan=n=>n==null?'—':number(n/100);
  const bps=n=>n==null?'—':(n>0?'+':'')+number(n,3)+' 基点';
  const rate=n=>n==null?'—':number(n,1)+'%';
  const amountColumns=['tailCents','overnightCents','morningCents','feesCents','slippageCents','netCents'].map((key,i)=>({
    key,label:['尾盘','纯隔夜','次晨','费用','滑点','净盈亏'][i],numeric:true,
    render:r=>key==='netCents'?pnl(r[key]==null?null:r[key]/100):mono(yuan(r[key]))
  }));
  function contributionParts(amounts) {
    return [['尾盘',amounts.tailCents],['纯隔夜',amounts.overnightCents],['次晨',amounts.morningCents],
      ['费用影响',-amounts.feesCents],['滑点影响',-amounts.slippageCents]];
  }
  function ContributionBars({amounts,delta}) {
    if(!amounts)return null;
    const values=contributionParts(amounts);
    const max=Math.max(1,...values.map(([,v])=>Math.abs(v)));
    return h('div',{className:'wb-contributions'},
      h('div',{className:'wb-between'},h('strong',null,delta?'A − B 净额拆分':'净盈亏拆分'),pnl(amounts.netCents/100,false,true)),
      values.map(([label,v])=>h('div',{className:'wb-contribution wb-small',key:label},
        label,h('div',{'aria-hidden':true},h('i',{className:v<0?'wb-fall':'wb-rise',
          style:{left:(50+Math.min(0,v)*50/max)+'%',width:(Math.abs(v)*50/max)+'%'}})),pnl(v/100))));
  }
  function StudyTable({columns,...rest}) {
    return h(Table,{...rest,columns:columns.map(c=>({...c,mobileLabel:c.label}))});
  }
  function ValidationGroup({group:g,meta}) {
    const {delta:d,stability:s}=g,out=g.samples?.outOfSample;
    const rows=meta.keys.map(id=>({id,...g.books[id],...g.books[id].amounts,risk:g.risk[id]}));
    const title=(g.firstDate===g.lastDate?g.firstDate:g.firstDate+' 至 '+g.lastDate)+' · '+g.days+' 个可结算日';
    const desc=g.engine+' · 配置 '+g.setupKey.slice(0,8)+' · 前 '+g.topN+' 名 · 固定本金 '+money(g.capitalCents/100);
    const label={key:'id',label:'方案',render:r=>meta.arms[r.id]};
    const slices=[...Object.entries(g.months),...Object.entries(g.regimes).map(([k,v])=>[REGIME_LABELS[k]??k,v]),
      ['准时退出',g.onTime],...(d?[['封板证据均已知',g.knownFactors]]:[]),
      ...(out?[['样本内',g.samples.inSample],['样本外',out]]:[])];
    return h(Card,{title,subtitle:desc,body:false,action:s?h(Badge,{tone:s.verdict==='样本不足'?'warning':'neutral'},s.verdict):null},
      d?h('div',{className:'wb-card-body wb-study-comparison'},
        h('div',{className:'wb-stack'},
          h('div',{className:'wb-between'},
            h('strong',null,'A − B 日均差 ',mono(bps(d.meanBps))),
            h('span',{className:'wb-small'},'成熟日配对率 '+rate(g.pairedPct)+' · 已选批次配对率 '+rate(g.pairedSelectedPct))),
          h('div',{className:'wb-small'},'排名变化 '+d.rankDays+' 天 · 计划变化 '+d.planDays+' 天 · 实际换股 '+d.swapDays+' 天（'+rate(d.swapPct)+'） · 仅股数变化 '+d.sharesOnlyDays+' 天'),
          h('div',{className:'wb-small'},'换股日均差 '+bps(d.swapMeanBps)+' · 单边空仓 '+d.oneEmptyDays+' 天 · 双空仓 '+d.bothEmptyDays+' 天'),
          out?h('div',{className:'wb-small'},'样本外自 '+meta.split+' 起 · '+out.days+' 天 · 换股 '+out.delta.swapDays+' 天 · 日均差 '+bps(out.delta.meanBps)+' · 95% 区间 '+
            (s.interval.lowBps==null?'暂不可估计':bps(s.interval.lowBps)+' 至 '+bps(s.interval.highBps)),
            h('p',null,'剔除最大贡献日 '+bps(s.withoutLargestBps)+' · 提高滑点后 '+bps(s.stressedBps))):null,
          s.reasons.length||s.warnings.length?h(Notice,null,[...s.reasons,...s.warnings].join(' · ')):null),
        h(ContributionBars,{amounts:d.amounts,delta:true})):null,
      meta.view==='segments'&&g.days?h('div',{className:'wb-card-body'},h(ContributionBars,{amounts:g.books.a.amounts})):null,
      h(StudyTable,{dense:true,rows,columns:[label,{key:'trades',label:'成交笔数',numeric:true},...amountColumns,
        {key:'mean',label:'日均贡献',numeric:true,render:r=>bps(r.meanDailyBps)}]}),
      h(StudyTable,{dense:true,rows,columns:[label,
        {key:'win',label:'成交胜率',render:r=>rate(r.tradeWinPct)},{key:'use',label:'资金利用',render:r=>rate(r.utilizationPct)},
        {key:'dd',label:'最大回撤',render:r=>r.maxDrawdownPct==null?'—':number(r.maxDrawdownPct,3)+'%'},
        {key:'worst',label:'最差日',render:r=>yuan(r.worstDayCents)},
        {key:'tail',label:'最差 5% 日均',render:r=>yuan(r.worst5MeanCents)+' / '+r.worst5Count+' 天'},
        {key:'late',label:'延迟 / 未结算',render:r=>r.risk.delayedDays+' / '+r.risk.days+' 天'},
        {key:'risk',label:'未结算市值 / 浮盈亏',render:r=>r.risk.positions?yuan(r.risk.markedValueCents)+' / '+yuan(r.risk.floatingCents)+(r.risk.unknownMarks?' · '+r.risk.unknownMarks+' 笔未知':''):'—'}
      ]}),
      h('details',{className:'wb-study-extra'},
        h('summary',null,'按月份、市场状态和子样本查看日均贡献'),
        h(StudyTable,{dense:true,rows:slices,rowKey:r=>r[0],columns:[
          {key:'slice',label:'统计范围',render:r=>r[0]},
          {key:'n',label:'可结算日',render:r=>r[1].days},
          ...meta.keys.map(k=>({key:k,label:meta.arms[k],numeric:true,render:r=>bps(r[1].books[k].meanDailyBps)})),
          ...(d?[{key:'diff',label:'A − B',numeric:true,render:r=>bps(r[1].delta.meanBps)}]:[])
        ]})));
  }
  const clockLabel=t=>t?t.slice(0,2)+':'+t.slice(2):'—';
  const tradeState={closed:'已平仓',gap:'缺证据',noFill:'未买入',unresolved:'未退出'};
  const matchesStock=(item,word)=>!word||(item.code+' '+item.name).toLowerCase().includes(word);
  function ReplayRanking({day,word}) {
    const rows=day.ranking.filter(t=>matchesStock(t,word));
    const changes=new Map(day.differences?.map(t=>[t.code,t]));
    const armColumn=key=>{
      const {skipped,outcomes}=day.books[key.toLowerCase()];
      const orders=new Map(outcomes.map(t=>[t.code,t])),blocked=new Map(skipped.map(t=>[t.code,t.reason]));
      return {key,label:key+' 组 · 名次 / 排名分 / 持仓',render:r=>{
        const rank=r['rank'+key],t=orders.get(r.code);
        if(!rank)return '榜外';
        return h('div',{className:'wb-study-text'},
          '第 '+rank+' 名 · '+scoreText(r['rankScore'+key])+' 分',
          h('small',null,t?(t.status==='gap'&&!t.shares?'成交未知':t.shares+' 股')+' · '+(tradeState[t.status]??t.status):blocked.get(r.code)??'未入计划'));
      }};
    };
    return h(Card,{className:'wb-study-ranks',title:'双榜排名与持仓',subtitle:'按选股日核对两榜入选和未入计划原因。股票净差按 A 减 B 计算。',body:false},
      h(StudyTable,{dense:true,rows,empty:'所选日期没有匹配的候选',columns:[
        {key:'stock',label:'股票',render:stockCell},
        {key:'score',label:'基础分 / 涨停加分',render:r=>scoreText(r.score)+' / '+(r.gene==null?'未评估':'+'+r.award)},
        armColumn('A'),armColumn('B'),
        {key:'diff',label:'股票净差',numeric:true,render:r=>changes.has(r.code)?pnl(changes.get(r.code).netCents/100):'—'}
      ]}));
  }
  function ReplayDetail({day,meta,word,arm,status}) {
    const keys=meta.keys.filter(k=>!arm||k===arm);
    const rows=keys.flatMap(k=>{
      const book=day.books[k];
      if(!book.outcomes.length&&!word&&!status)
        return [{arm:k,code:'',reason:[...new Set(book.skipped.map(t=>t.reason))].join('，')||'无合格候选'}];
      return book.outcomes.filter(t=>matchesStock(t,word)&&(!status||t.status===status)).map(t=>({...t,arm:k}));
    });
    return h('div',{className:'wb-stack'},
      h(Card,{className:'wb-study-trades',title:day.date+' · 回放成交明细',
        subtitle:'次日 '+day.nextDay+' · '+(day.studyOnly?'研究':'正式')+'批次 '+day.runId.slice(0,8)+' · 生成于 '+time(day.generatedAt,false)+' · 配置 '+day.setupKey.slice(0,8)+' · '+(day.complete?'已计入统计':'所需证据不全，整日不计入收益'),body:false},
        day.delta?h('div',{className:'wb-card-body wb-row wb-small'},
          h('strong',null,'当日 A − B 净差 ',pnl(day.delta.netCents/100,false,true)),
          contributionParts(day.delta).map(([label,value])=>h('span',{key:label},label,' ',pnl(value/100)))):null,
        h(StudyTable,{dense:true,rows,rowKey:t=>t.arm+t.code,empty:'本日没有匹配的成交或计划',columns:[
          {key:'arm',label:'方案 / 股票',render:t=>h('div',null,meta.arms[t.arm],h('small',null,t.name?t.name+' '+t.code:'空仓'))},
          {key:'shares',label:'计划 / 买入股数',render:t=>t.code?t.plannedShares+' / '+(t.status==='gap'&&!t.shares?'未知':t.shares):'—'},
          {key:'time',label:'买入 / 卖出',render:t=>mono(clockLabel(t.buyTime)+' / '+clockLabel(t.sellTime))},
          {key:'price',label:'买 / 收 / 开 / 卖',render:t=>[t.entryCents,t.closeCents,t.openCents,t.exitCents].map(yuan).join(' / ')},
          {key:'reason',label:'信号或未成交原因',render:t=>h('div',{className:'wb-study-text'},t.signalTime?clockLabel(t.signalTime)+' ':'',t.reason,t.delayed?' · 延迟':'',t.estimatedAvg?' · 均价估算':'',
            t.shares>0&&t.status!=='closed'?h('small',null,'标记价 '+yuan(t.markCents)+'（'+clockLabel(t.markTime)+'） · 压力损失 '+yuan(t.stressLossCents)):null)},
          ...amountColumns,
          {key:'contribution',label:'本金贡献',render:t=>bps(t.contributionBps)}
        ]})),
      day.books.b?h(ReplayRanking,{day,word}):null);
  }

  function ValidationDetails({report}) {
    const {meta,daily,groups}=report,ab=meta.view==='limit_up_ab';
    const [selected,setSelected]=React.useState(''),[filters,setFilters]=React.useState({});
    const {group,month,regime,arm,status,filter}=filters;
    const word=filters.search?.trim().toLowerCase()??'';
    const change=(k,v)=>{setSelected('');setFilters(prev=>({...prev,[k]:v}));};
    const select=(key,label,items)=>h('select',{className:'wb-input','aria-label':label,value:filters[key]??items[0][0],onChange:e=>change(key,e.target.value)},
      items.map(([id,value])=>h('option',{key:id,value:id},value)));
    const matchesDay=d=>{
      if(group&&d.group!==group||month&&!d.date.startsWith(month)||regime&&d.regime!==regime)return false;
      if(filter==='complete'&&!d.complete||filter==='excluded'&&d.complete||filter==='oos'&&d.date<meta.split)return false;
      if(filter==='difference'&&!Object.values(d.changes??{}).some(Boolean))return false;
      if(filter==='swap'&&!d.changes?.codes)return false;
      const orders=meta.keys.filter(k=>!arm||arm===k).flatMap(k=>d.books[k].outcomes);
      if(filter==='unresolved'&&!orders.some(t=>t.shares>0&&t.status!=='closed'))return false;
      if(status||arm)return orders.some(t=>matchesStock(t,word)&&(!status||t.status===status));
      return !word||d.ranking.some(t=>matchesStock(t,word));
    };
    const days=daily.filter(matchesDay).reverse(),day=days.find(d=>d.date===selected)??days[0];
    const dates=new Set(days.map(d=>d.date));
    const issues=report.issues.filter(i=>dates.has(i.date)||
      (!group&&!regime&&!word&&!arm&&!status&&(!month||i.date.startsWith(month))&&
       (!filter||filter==='all'||filter==='excluded'||filter==='oos'&&i.date>=meta.split))).reverse();
    const months=[...new Set(report.coverage.map(d=>d.date.slice(0,7)))];
    const regimes=[...new Set(daily.map(d=>d.regime))];
    const options=[['all','全部日期'],['complete','仅可结算'],['excluded','仅缺口日'],['unresolved','仅未结算持仓'],
      ...(ab?[['difference','仅差异日'],['swap','仅换股日']]:[]),...(meta.split?[['oos','仅样本外']]:[])];
    return h('div',{className:'wb-stack'},
      daily.length?h(Card,{title:'逐日回放',subtitle:'查看 '+days.length+' / '+daily.length+' 个回放日。筛选仅影响明细，统计和导出保留完整查询范围。',body:false,
        action:h(Button,{sm:true,quiet:true,onClick:()=>{setFilters({});setSelected('');}},'重置筛选')},
        h('div',{className:'wb-card-body wb-study-filters'},
          select('filter','回放日期筛选',options),
          groups.length>1?select('group','回放配置',[['','全部配置'],...groups.map(g=>[g.id,g.engine+' · '+g.setupKey.slice(0,8)+' · 前 '+g.topN+' 名'])]):null,
          select('month','回放月份',[['','全部月份'],...months.map(m=>[m,m])]),
          select('regime','回放市场状态',[['','全部市场状态'],...regimes.map(k=>[k,REGIME_LABELS[k]??k])]),
          meta.keys.length>1?select('arm','成交方案',[['','全部方案'],...meta.keys.map(k=>[k,meta.arms[k]])]):null,
          select('status','成交状态',[['','全部成交状态'],...Object.entries(tradeState)]),
          h('input',{type:'search',className:'wb-input',placeholder:'股票代码或名称','aria-label':'查找回放股票',value:filters.search??'',onChange:e=>change('search',e.target.value)})),
        h(StudyTable,{dense:true,rows:days,rowKey:d=>d.date,selected:day?.date,empty:'没有符合筛选条件的回放日',columns:[
          {key:'date',label:'选股日',render:d=>h(Button,{sm:true,quiet:true,onClick:()=>setSelected(d.date)},d.date)},
          {key:'setup',label:'配置 / 市场',render:d=>h('div',null,mono(d.setupKey.slice(0,8)),h('small',null,REGIME_LABELS[d.regime]??d.regime))},
          ...meta.keys.map(key=>({key,label:meta.arms[key]+' 净额',numeric:true,render:d=>d.complete?yuan(d.books[key].amounts.netCents):'—'})),
          ...(ab?[{key:'diff',label:'A − B',render:d=>bps(d.delta?.bps)}]:[]),
          {key:'result',label:'状态',render:d=>!d.complete?'未纳入':d.changes?.codes?'实际换股':d.changes?.sharesOnly?'股数变化':d.changes?.plan?'计划变化':d.changes?.rank?'排名变化':'已结算'}
        ]})):null,
      day?h(ReplayDetail,{day,meta,word,arm,status}):null,
      issues.length?h(Card,{title:'未纳入日期',subtitle:'含缺批次、行情缺口和未到结算时间的日期。',body:false},
        h(StudyTable,{dense:true,rows:issues,rowKey:r=>r.date,columns:[
          {key:'date',label:'选股日'},{key:'issue',label:'原因',render:r=>h('div',{className:'wb-study-text'},r.reason)}
        ]})):null);
  }
  function ReportDownloads({report}) {
    const [error,setError]=React.useState('');
    const download=format=>{
      setError('');
      try{
        const file=formatStudy(report,format);
        const blob=new Blob([format==='csv'?'\uFEFF':'',file.content],{type:file.mime});
        const url=URL.createObjectURL(blob),anchor=document.createElement('a');
        try{
          anchor.href=url;anchor.download=file.filename;
          document.body.appendChild(anchor);anchor.click();
        }finally{
          anchor.remove();
          setTimeout(()=>URL.revokeObjectURL(url),30000);
        }
      }catch(e){setError('导出未完成，请重新运行验证，或使用对话工具导出。'+e.message);}
    };
    return h('div',{className:'wb-stack'},
      h('div',{className:'wb-row'},[['json','导出 JSON'],['csv','导出 CSV']].map(([format,label])=>h(Button,{key:format,sm:true,disabled:!report,
        onClick:()=>download(format)},label))),
      error?h(Notice,{tone:'error'},error):null);
  }
  function ValidationPanel({state,data,from,to,onStudy,scope,custom,onChange}) {
    const [view,setView]=React.useState('limit_up_ab');
    const [split,setSplit]=React.useState('');
    const [query,setQuery]=React.useState(null),[response,setResponse]=React.useState(null);
    const signature=JSON.stringify([view,from,to,scope,split,state.latestId]);
    const active=query?.signature===signature,loading=active&&response?.query!==query;
    const report=active&&!loading?response?.report:null,error=active&&!loading?response?.error:null;
    const ab=view==='limit_up_ab';
    const run=()=>setQuery({signature,args:{view,from,to,...scope,split:ab?split:''}});
    const demo=()=>setQuery({signature,args:{view,demo:true}});
    React.useEffect(()=>{
      if(!active){setQuery(null);setResponse(null);return;}
      let live=true;
      if(!data.studyReport||!state.studyTimer){setResponse({query,error:'请更新插件后重新打开工作台'});return;}
      data.studyReport(query.args).then(r=>{
        if(r?.meta?.view!==query.args.view||!r.meta.schemaVersion)throw Error('请重启插件后重新运行策略验证');
        if(state.studyTimer.preview)r={...r,meta:{...r.meta,demo:true}};
        if(live)setResponse({query,report:r});
      }).catch(e=>{if(live)setResponse({query,error:e.message});});
      return ()=>{live=false;};
    },[signature,query]);
    const meta=report?.meta,s=report?.summary;
    return h('div',{className:'wb-stack wb-validation'},
      h(Card,{title:'策略验证',subtitle:'仅读取本地归档 · 默认近 14 个自然日 · 上海时间 · 回放金额单位为元',
        action:h(ReportDownloads,{key:meta?.asOf??'idle',report})},
        h('div',{className:'wb-stack'},
          h(Tabs,{items:validationViews,value:view,onChange:setView,label:'验证方案'}),
          h('p',{className:'wb-small'},validationViews.find(v=>v.id===view).note),
          h(StudyFilters,{scope,custom,onChange}),
          h('div',{className:'wb-row'},
            ab?h('label',{className:'wb-small'},'样本外起始日（可选） ',h('input',{type:'date',className:'wb-input',value:split,onChange:e=>setSplit(e.target.value)})):null,
            h(Button,{sm:true,primary:true,disabled:loading||state.busy||!scope.decision||!!(from&&to&&from>to),onClick:run},loading?'正在回放…':'运行策略验证'),
            state.studyTimer?.preview?h(Button,{sm:true,quiet:true,disabled:loading,onClick:demo},'载入固定演示样本'):null))),
      error?h(Notice,{tone:'error'},error):null,
      s?h('div',{className:'wb-metrics compact'},[
        ['验证范围',sourceName(meta.provider)+' · '+meta.decision,meta.from+' 至 '+meta.to+' · '+(studyBoards[meta.board]??meta.board)],
        [ab?'配对日 / 已成熟':'可结算日 / 已成熟',s.complete+' / '+s.mature,'已排除 '+s.excluded+' 个成熟日'],
        ['进入回放的配置',s.groups+' 组','应观察 '+s.expected+' 日 · 选中 '+s.selected+' 批 · 有效 '+s.valid+' 批'],
        ['当前结果',s.status,s.complete?'固定本金，逐日独立回放':'请到样本检查核对缺口']
      ].map(([label,value,note])=>h(Card,{key:label,className:'wb-metric',body:false},
        h('span',{className:'wb-small wb-muted'},label),h('strong',{className:'wb-metric-value'},value),h('span',{className:'wb-small wb-muted'},note)))):null,
      s?h(Notice,{tone:'info'},meta.demo?'演示数据 · ':'','报告生成于 '+time(meta.asOf)+' · 导出保留当前查询的所有日期。 ',meta.note,' 回撤按有完整证据的日期累计，未结算风险单列。'):null,
      s&&!s.complete?h('div',{className:'wb-between wb-study-controls'},
        h('span',{className:'wb-small'},'选中 '+s.selected+' 个批次。请核对扫描时间与缺失分钟，选股日收盘后和次日 10:05 可补采。'),
        h(Button,{sm:true,onClick:onStudy},'检查样本')):null,
      report?.groups.map(g=>h(ValidationGroup,{key:g.id,group:g,meta})),
      report?h(ValidationDetails,{report}):null);
  }
  function ReplayPanel({data,state,from,to}) {
    const [decision,setDecision]=React.useState('14:50'), [split,setSplit]=React.useState(''), [result,setResult]=React.useState(null);
    const labels={open:'开盘',rules:'原有纪律',trail:'移动止盈'};
    const run=async()=>{
      setResult(null);
      try {setResult(await data.research({action:'backtest',decision,from,to,split}));} catch { /* adapter reports errors */ }
    };
    React.useEffect(()=>setResult(null),[from,to,decision,split,state.latestId,state.strategy?.market?.provider,state.strategy?.params?.board]);
    const gaps=[...new Set((result?.reports??[]).flatMap(r=>r.missing.map(m=>m.date+' · '+m.reason)))];
    return h('div',{className:'wb-stack'},
      h(Card,{title:'V2 与 V2.1 分钟回测',subtitle:'同源、同板块、同一组交易日 · 仅使用批次归档和后续分时'},
        h('div',{className:'wb-row',style:{flexWrap:'wrap'}},
          h('label',{className:'wb-small'},'决策时点 ',h('input',{className:'wb-input',type:'time',min:'14:30',max:'14:54',value:decision,onChange:e=>setDecision(e.target.value)})),
          h('label',{className:'wb-small'},'样本外起始 ',h('input',{className:'wb-input',type:'date',value:split,onChange:e=>setSplit(e.target.value)})),
          h(Button,{primary:true,sm:true,disabled:state.busy||!decision||!!(from&&to&&from>to),onClick:run},'运行对照回测')),
        h('p',{className:'wb-small wb-muted'},'按决策前最后一次盘中扫描建仓，使用后续分钟报价，扣除费用和双边滑点。14:54 决策通常已没有窗口内的下一分钟报价。')),
      result ? h(Card,{title:'可比较日期 '+(result.reports[0]?.days??0)+' / '+result.days+' 天',subtitle:result.note,body:false},
        h(Table,{dense:true,rows:result.reports.filter(r=>r.days),rowKey:r=>r.strategy+String(r.baseline),
          columns:[
            {key:'version',label:'方案',render:r=>r.baseline?'V2':'V2.1'},
            {key:'strategy',label:'退出方式',render:r=>labels[r.strategy]??r.strategy.slice(0,2)+':'+r.strategy.slice(2)},
            {key:'tradeCount',label:'笔数',numeric:true},
            {key:'net',label:'净盈亏',render:r=>pnl(r.net),numeric:true},
            {key:'returnPct',label:'收益率',render:r=>pct(r.returnPct),numeric:true},
            {key:'winPct',label:'胜率',render:r=>pct(r.winPct),numeric:true},
            {key:'payoff',label:'盈亏比',render:r=>r.payoff??'—',numeric:true},
            {key:'drawdown',label:'最大回撤',render:r=>pct(-r.drawdown),numeric:true},
            {key:'maxStreak',label:'连亏天数',numeric:true},
            {key:'emptyPct',label:'空仓率',render:r=>pct(r.emptyPct),numeric:true},
            {key:'fees',label:'费用 / 滑点',render:r=>money(r.fees)+' / '+money(r.slippage),numeric:true},
            ...(split?[{key:'samples',label:'样本外净盈亏',render:r=>r.samples?.['样本外']?pnl(r.samples['样本外'].net):'—'}]:[])
          ],empty:'暂无可比较的分钟样本。选股当日收盘后及次日 10:00 后，请在信号归因页回填分时。'})) : null,
      gaps.length ? h(Card,{title:'数据缺口',subtitle:'以下日期从两组统计中同时剔除，未计入空仓。'},
        gaps.map(g=>h('div',{key:g,className:'wb-small'},g))) : null);
  }
  function AuditFilters({audit,data,state,onToast,from,to}) {
    const f=audit.filters??{};
    const update=patch=>data.filterAudit({...f,from,to,...patch});
    React.useEffect(()=>{if((f.from??'')!==from || (f.to??'')!==to)update({});},[from,to]);
    const select=(key,label,options)=>h('label',{key,className:'wb-small'},label+' ',
      h('select',{className:'wb-input',value:f[key]??({mode:'unique',time:'14:50'}[key]??''),disabled:state.busy,onChange:e=>update({[key]:e.target.value})},
        options.map(([v,title])=>h('option',{key:v,value:v},title))));
    const repair=async()=>{
      try{const r=await data.research({action:'repair'});onToast?.('已修正 '+r.repaired+' 条，仍缺同源证据 '+r.unresolved+' 条');} catch { /* adapter reports errors */ }
    };
    return h(Card,{title:'归因口径',subtitle:'当前 '+audit.total+' 条记录 · '+(audit.uniqueCount??0)+' 个股票日 · '+(audit.days??0)+' 个交易日 · '+(audit.finalCount??0)+' 条已收盘'},
      h('div',{className:'wb-row',style:{flexWrap:'wrap'}},
        select('mode','取样',[['unique','按股票日去重（最后一批）'],['fixed','固定时点前最后一批'],['all','全部批次']]),
        f.mode==='fixed'?select('time','决策',['14:30','14:35','14:40','14:45','14:50','14:54','14:55'].map(t=>[t,t])):null,
        ...Object.entries({version:'版本',setup:'参数',board:'板块',provider:'来源',regimeLevel:'市场'}).map(([key,label])=>
          select(key,label,[['','全部'],...(audit.choices?.[key]??[]).map(v=>[v,key==='regimeLevel'?(REGIME_LABELS[v]??v):key==='provider'?sourceName(v):v])])),
        ...[['planned','仅计划内'],['filled','仅已买入']].map(([key,label])=>h('label',{key,className:'wb-small'},
          h('input',{type:'checkbox',checked:!!f[key],onChange:e=>update({[key]:e.target.checked})}),label))),
      audit.earlyCount>0?h(Notice,{tone:'warning'},'筛选中有 '+audit.earlyCount+' 条旧版提前结算记录，已隐藏其全天结果。 ',
        h(Button,{sm:true,disabled:state.busy,onClick:repair},'用同源收盘快照修正全部早结记录')):null,
      h('p',{className:'wb-small wb-muted'},'相对推荐快照的次日分时收益 · 括号内为样本数，未扣交易成本'),
      h('div',{className:'wb-row',style:{flexWrap:'wrap'}},(audit.morning??[]).map(r=>h('span',{className:'wb-small',key:r.time},
        ({max:'最大浮盈',min:'最大浮亏'}[r.time]??r.time.slice(0,2)+':'+r.time.slice(2))+' '+pct(r.avgPct)+' ('+r.count+')'))));
  }
  function ScreenRangeAudit({ audit }) {
    const [key, setKey] = React.useState('s1');
    const ranges = audit.byRange ?? [];
    const active = ranges.find(g => g.key === key) ?? ranges[0];
    if (!active) return h(Card, { title: '初筛条件 · 区间表现' },
      h('p', {className:'wb-muted'}, audit.total ? '请重新启动宿主以加载区间统计。' : '回填 T+1 开盘行情后展示区间统计。'));
    const label = ({min, max}) => min == null ? '< ' + max + active.unit
      : max == null ? '≥ ' + min + active.unit : min + active.unit + ' – ' + max + active.unit;
    const cell = (key, label, render) => ({ key, label, numeric:true, render:r=>h('div', {className:'wb-range-cell'},
      h('span', {className:'wb-range-mobile-label wb-small wb-muted', 'aria-hidden':true}, label), render(r)) });
    const fixed = audit.filters?.mode === 'fixed';
    return h(Card, {
      title:'初筛条件 · 区间表现', className:'wb-range-audit', body:false,
      subtitle:'按推荐快照分组，比较次日开盘相对推荐价的涨跌幅。仅统计已推荐样本，未扣费用。',
      action:h('div', {className:'wb-range-baseline'}, h('span',{className:'wb-small wb-muted'},'整体开盘均值'), pnl(audit.overall?.avgOpenPct,true)),
    },
      h('div',{className:'wb-between wb-range-controls'},
        h(Tabs, {label:'初筛指标', value:active.key, onChange:setKey,
          items:ranges.map(g=>({id:g.key,label:g.key.toUpperCase()+' '+g.name}))}),
        h('span',{className:'wb-small wb-muted','aria-live':'polite'},
          '已分组 ', active.count, ' / ', audit.total, ' 条',
          active.missingValue ? ' · 指标缺失 '+active.missingValue+' 条' : '',
          active.missingOpen ? ' · 缺开盘收益 '+active.missingOpen+' 条' : '')),
      h(Table, {dense:true, rows:active.bins, rowKey:r=>String(r.min),
        columns:[
          {key:'interval', label:active.name+'区间', render:r=>h('strong',{className:'wb-mono'},label(r))},
          cell('count','样本数',r=>h('div',{className:'wb-range-samples'},
            h('span',{className:'wb-range-track','aria-hidden':true},h('span',{style:{width:r.count/active.count*100+'%'}})),
            h('span',{className:'wb-range-count'},number(r.count,0)))),
          cell('days','交易日',r=>number(r.days,0)+' 天'),
          cell('win','开盘胜率',r=>number(r.openWinRatePct,1)+'%'),
          cell('avg','开盘均值',r=>pnl(r.avgOpenPct,true)),
          cell('worst','最差开盘',r=>pnl(r.worstOpenPct,true)),
          cell('diff','较整体（百分点）',r=>pnl(r.vsOverallPp)),
        ],
        empty:audit.total ? '筛选结果中没有同时具备该指标和次日开盘收益的记录。' : '暂无样本，请调整筛选条件或回填 T+1 表现。',
      }),
      h('div',{className:'wb-range-note wb-small wb-muted'},
        h('p',null,'区间含下限、不含上限，空区间隐藏。最差开盘取组内最低值，较整体为该组与全部筛选样本的开盘均值差。'),
        h('p',null,'当前筛选覆盖 ',audit.days,' 个交易日。', fixed
          ? '每个交易日取截至 '+(audit.filters.time || '14:50')+' 的最后一批尾盘推荐。'
          : '推荐可能包含盘后快照。复盘尾盘决策可在上方「取样」选择「固定时点前最后一批」。')));
  }
  function History({ state, data, tab, setTab, onDetail, onReceipt, onToast }) {
    const [from, setFrom] = React.useState(''), [to, setTo] = React.useState(''), [page, setPage] = React.useState(0);
    const [selection,setSelection]=React.useState(null);
    const defaults={provider:state.strategy?.market?.provider??'tencent',board:state.strategy?.params?.board??'all',decision:'14:50'};
    const scope=selection??defaults,custom=Object.keys(defaults).some(k=>defaults[k]!==scope[k]);
    const studyProps={state,data,from,to,scope,custom,onChange:setSelection};
    const inRange = (day) => (!from || day >= from) && (!to || day <= to);
    const records = (state.records ?? []).filter((r) => inRange(r.tradeDate)), account = state.account, selected = state.selected;
    React.useEffect(() => setPage(0), [from, to, tab]);
    const limit = 10, pages = Math.max(1, Math.ceil(records.length / limit)), current = Math.min(page, pages - 1);
    const valuations = [...(account.valuations ?? [])].filter((v) => inRange(date(v.valuedAt))).sort((a, b) => Date.parse(a.valuedAt) - Date.parse(b.valuedAt));
    const values = valuations.map((v) => ({ x: Date.parse(v.valuedAt), y: v.equity, label: date(v.valuedAt).slice(5) + ' ' + new Intl.DateTimeFormat('zh-CN', { timeZone: 'Asia/Shanghai', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(v.valuedAt)), fullLabel: time(v.valuedAt) }));
    const pnlRows = (account.pnlRecords ?? []).filter((p) => inRange(p.tradeDate));
    const wins = pnlRows.filter((p) => Number(p.pnl) > 0), losses = pnlRows.filter((p) => Number(p.pnl) < 0);
    const winCount = wins.length, lossCount = losses.length;
    const avgPnl = pnlRows.length ? pnlRows.reduce((s, p) => s + (Number(p.pnl) || 0), 0) / pnlRows.length : null;
    const avgWin = wins.length ? wins.reduce((s, p) => s + Number(p.pnl), 0) / wins.length : null;
    const avgLoss = losses.length ? Math.abs(losses.reduce((s, p) => s + Number(p.pnl), 0) / losses.length) : null;
    const profitFactor = avgWin != null && avgLoss != null && avgLoss > 0 ? avgWin / avgLoss : null;
    const maxWin = wins.length ? Math.max(...wins.map((p) => Number(p.pnl))) : null;
    const maxLoss = losses.length ? Math.min(...losses.map((p) => Number(p.pnl))) : null;
    let peakEq = null, troughEq = null, maxDrawdown = 0;
    for (const v of valuations) {
      const eq = Number(v.equity);
      if (!Number.isFinite(eq)) continue;
      if (peakEq == null || eq > peakEq) peakEq = eq;
      if (troughEq == null || eq < troughEq) troughEq = eq;
      if (peakEq > 0) maxDrawdown = Math.max(maxDrawdown, (peakEq - eq) / peakEq * 100);
    }
    const seen = new Set(), valuationRows = [];
    for (const v of [...valuations].reverse()) for (const p of v.positions ?? []) {
      const key = JSON.stringify([p.code, p.shares, p.cost, p.price, p.quoteTime, p.unrealizedPnl]);
      if (seen.has(key)) continue; seen.add(key); valuationRows.push({ ...p, id: key, snapshotTime: v.valuedAt });
    }
    const historical = selected && selected.record.id !== state.latestId;
    const setQuickRange = (days) => {
      if (days == null) { setFrom(''); setTo(''); return; }
      setFrom(shiftDate(1-days)); setTo(date());
    };
    const audit = state.auditSummary ?? { total: 0, overall: {}, byScoreBand: [], byStep: [], byRegime: [], recent: [], pendingCount: 0 };
    const ov = audit.overall ?? {};
    const recentAudit = (audit.recent ?? []).filter((r) => inRange(r.tradeDate));
    const runAudit = async () => {
      try {
        const res = await data.evaluateOutcomes();
        if(res?.study) onToast?.('推荐回填 '+res.evaluated+' 条，研究补采 '+res.study.requested+' 只，仍待补 '+res.study.summary.pending+' 只');
        else if(res?.archived>0) onToast?.('已归档 '+res.archived+' 只股票的当日分时，回填 '+res.evaluated+' 条次日表现');
        else if (res?.evaluated > 0) onToast?.(`已回填 ${res.evaluated} 条 T+1 信号表现`);
        else if (res?.pendingCount > 0) onToast?.(`暂未找到已收盘的次日日K（仍有 ${res.pendingCount} 条待回填）`);
        else onToast?.('历史推荐 T+1 信号已全部回填完成');
      } catch { /* data adapter publishes error */ }
    };
    return h('div', { className: 'wb-stack' },
      h('div', { className: 'wb-between wb-subtabs-bar' },
        h(Tabs, { items: [{ id: 'recommendations', label: '推荐历史' }, { id: 'pnl', label: '成交盈亏' }, { id: 'valuations', label: '估值历史' }, { id: 'audit', label: '信号归因', count: audit.pendingCount > 0 ? audit.pendingCount : undefined },{id:'study',label:'样本检查'},{id:'validation',label:'策略验证'},{id:'replay',label:'分钟回测'}], value: tab, onChange: setTab, label: '复盘与历史' }),
        h('div', { className: 'wb-row', style: { paddingBottom: '6px' } },
          h(Button, { sm: true, quiet: true, onClick: () => setQuickRange(7) }, '近7天'),
          h(Button, { sm: true, quiet: true, onClick: () => setQuickRange(30) }, '近30天'),
          from || to ? h(Button, { sm: true, quiet: true, onClick: () => setQuickRange(null) }, ['study','validation'].includes(tab)?'近14天':'全部') : null,
          h('label', { className: 'wb-small' }, '开始日期 ', h('input', { type: 'date', id: 'wb-history-from', className: 'wb-input wb-mono', value: from, onChange: (e) => setFrom(e.target.value) })),
          h('label', { className: 'wb-small' }, '结束日期 ', h('input', { type: 'date', id: 'wb-history-to', className: 'wb-input wb-mono', value: to, onChange: (e) => setTo(e.target.value) })))),
      from && to && from > to ? h(Notice, { tone: 'error' }, '开始日期不能晚于结束日期。') : null,
      tab === 'recommendations' ? h('div', { className: 'wb-master-detail' },
        h(Card, { className: 'wb-master-pane', title: '推荐批次', subtitle: '点击行切换右侧详情 · 含空仓留档', body: false },
          h(Table, {
            dense: true,
            columns: [
              { key: 'tradeDate', label: '日期 / 批次', render: (r) => h('div', { title: time(r.generatedAt) }, mono(r.tradeDate), h('small', { className: 'wb-mono' }, shortTime(r.generatedAt) + ' · ' + r.id.slice(0, 6))) },
              { key: 'picks', label: '推荐 / 来源', render: (r) => h('div', null, h('span', null, r.picks?.length ? r.picks.slice(0, 3).map((p) => p.name).join('、') : '本轮保持空仓'), h('small', null, sourceName(r.source) + ' · ' + (r.count ?? 0) + ' 只')) },
              { key: 'action', label: '操作', render: (r) => h(Button, { quiet: true, sm: true, onClick: () => data.select(r.id) }, r.id === selected?.record.id ? '正在查看' : '查看详情') },
            ],
            rows: records.slice(current * limit, (current + 1) * limit),
            onRow: (r) => data.select(r.id),
            selected: selected?.record.id,
          }),
          h('div', { className: 'wb-pagination' }, h(Button, { sm: true, disabled: current === 0, onClick: () => setPage(current - 1) }, '上一页'), mono(`${current + 1} / ${pages}`), h(Button, { sm: true, disabled: current + 1 >= pages, onClick: () => setPage(current + 1) }, '下一页'))),
        selected ? h(Card, { title: (historical ? '历史' : '当前') + '批次详情', subtitle: selected.screen.tradeDate + ' · ' + time(selected.screen.generatedAt) + ' · ' + sourceName(selected.screen.source) },
          h('div', { className: 'wb-stack' },
            h(Table, {
              dense: true,
              columns: [
                { key: 'name', label: '股票', render: stockCell },
                { key: 'price', label: '当时价格', numeric: true, render: (p) => money(p.price) },
                { key: 'score', label: '排名分', numeric: true, render: rankCell },
                { key: 'steps', label: '八步状态', render: (p) => h(StepDots, { steps: p.steps }) },
                { key: 'action', label: '操作', render: (p) => h(Button, { quiet: true, sm: true, onClick: () => onDetail(p, selected.screen.top) }, '查看八步评分') },
              ],
              rows: selected.screen.top,
              empty: '本轮保持空仓',
            }),
            h('h3', null, '当次建仓计划'),
            selected.plan ? h('p', { className: 'wb-small' }, '计划投入 ', mono(money(selected.plan.deployed)), ' · ', selected.plan.allocation.map((a) => a.name + ' ' + a.shares + '股').join('、')) : h('p', { className: 'wb-small wb-muted' }, '该批次未归档建仓计划'),
            h('h3', null, '关联模拟订单与成交回执'),
            h(Table, {
              dense: true,
              columns: [
                { key: 'name', label: '股票', render: stockCell },
                { key: 'side', label: '方向', render: (o) => h(Badge, { tone: o.side === 'buy' ? 'buy' : 'sell' }, o.side === 'buy' ? '模拟买入' : '模拟卖出') },
                { key: 'status', label: '状态', render: (o) => h(Badge, { tone: actionable(o) ? 'warning' : o.status === 'filled' ? 'primary' : 'neutral' }, statusNames[o.status]) },
                { key: 'shares', label: '股数', numeric: true },
                { key: 'action', label: '操作', render: (o) => h(Button, { quiet: true, sm: true, onClick: () => onReceipt(o) }, '查看订单详情') },
              ],
              rows: state.linkedOrders ?? [],
              rowKey: (o) => o.id,
              empty: '该批次没有关联模拟订单',
            }),
            h(Notice, { tone: 'info' }, '历史图形仅使用当时归档数据，缺失时显示“未保存当时图表数据”。'))) : h(Card, null, h(Empty, { title: '请选择推荐批次', description: '在左侧点击任意批次查看候选评分、建仓计划与关联订单。' }))) : null,
      tab === 'pnl' ? h('div', { className: 'wb-stack' },
        h('div', { className: 'wb-metrics' }, [
          ['累计收益率', pct(account.returnPct), account.returnPct, pnlRows.length ? `平仓胜率 ${number(winCount / pnlRows.length * 100, 0)}% (${winCount}/${pnlRows.length})` : '暂无平仓'],
          ['累计已实现收益', signedMoney(account.realizedPnl), account.realizedPnl, avgPnl != null ? `单笔均盈亏 ${signedMoney(avgPnl)}` : '已扣买卖费用'],
          ['累计总盈亏', signedMoney(account.totalPnl), account.totalPnl, '含当前浮盈亏'],
          ['初始资金', money(account.initialCapital), null, '建账时固定'],
        ].map(([label, value, amount, foot]) => h(Card, { key: label, className: 'wb-metric', body: false },
          h('span', { className: 'wb-small wb-muted' }, label),
          h('strong', { className: 'wb-metric-value ' + (amount > 0 ? 'wb-rise' : amount < 0 ? 'wb-fall' : '') }, value),
          h('span', { className: 'wb-small wb-muted' }, foot)))),
        account.performance?.length?h(Notice,null,account.performance.map(x=>x.category+'建仓 '+x.trades+' 笔 · 已实现 '+signedMoney(x.pnl)).join('　/　')):null,
        pnlRows.length ? h('div', { className: 'wb-stats-strip' }, [
          ['平仓笔数', `${pnlRows.length} 笔 (${winCount}盈 / ${lossCount}亏)`, ''],
          ['胜率', number(winCount / pnlRows.length * 100, 1) + '%', ''],
          ['盈亏比', profitFactor != null ? number(profitFactor, 2) : (winCount > 0 && lossCount === 0 ? '全胜' : '—'), ''],
          ['单笔均盈亏', signedMoney(avgPnl), avgPnl > 0 ? 'wb-rise' : avgPnl < 0 ? 'wb-fall' : ''],
          ['最大单笔盈利', maxWin != null ? signedMoney(maxWin) : '—', maxWin > 0 ? 'wb-rise' : ''],
          ['最大单笔亏损', maxLoss != null ? signedMoney(maxLoss) : '—', maxLoss < 0 ? 'wb-fall' : ''],
        ].map(([lbl, val, cls]) => h('div', { key: lbl, className: 'wb-stat-cell' }, h('span', { className: 'wb-small wb-muted' }, lbl), h('strong', { className: cls }, val)))) : null,
        h(Card, { title: '已实现成交盈亏', subtitle: 'FIFO 配对，包含买入成本与卖出费用；列表为最近 100 条，累计统计来自完整账本', body: false }, h(Table, {
          dense: true,
          rows: pnlRows,
          columns: [
            { key: 'date', label: '交易日期', render: (p) => mono(p.tradeDate) },
            { key: 'name', label: '股票', render: stockCell },
            {key:'timing',label:'买入时段',render:p=>h('span',{title:time(p.entryTime)},p.timing??'未记录')},
            {key:'deviation',label:'卖出与开盘价差',render:p=>p.exitCheck?.priceDifference==null?'—':signedMoney(p.exitCheck.priceDifference)},
            { key: 'shares', label: '配对股数', numeric: true, render: (p) => number(p.shares, 0) },
            { key: 'cost', label: '含费用成本', numeric: true, render: (p) => money(p.cost) },
            { key: 'proceeds', label: '卖出金额', numeric: true, render: (p) => money(p.proceeds) },
            { key: 'fee', label: '卖出费用', numeric: true, render: (p) => money(p.sellFee) },
            { key: 'pnl', label: '已实现收益', numeric: true, render: (p) => pnl(p.pnl, false, true) },
          ],
          empty: '尚无已平仓模拟交易',
        }))) : null,
      tab === 'valuations' ? h('div', { className: 'wb-stack' },
        valuations.length ? h('div', { className: 'wb-stats-strip' }, [
          ['最新采样权益', money(valuations.at(-1)?.equity), ''],
          ['区间最高权益', money(peakEq), ''],
          ['区间最低权益', money(troughEq), ''],
          ['采样最大回撤', maxDrawdown > 0 ? '-' + number(maxDrawdown, 2) + '%' : '0.00%', maxDrawdown > 0 ? 'wb-fall' : ''],
          ['有效采样点', valuations.length + ' 次', ''],
        ].map(([lbl, val, cls]) => h('div', { key: lbl, className: 'wb-stat-cell' }, h('span', { className: 'wb-small wb-muted' }, lbl), h('strong', { className: cls }, val)))) : null,
        h(Card, { title: '账户估值快照曲线', subtitle: '按真实采样时间绘制，鼠标悬停查看十字准星读数；跨日缺口保留，不插值为每日收益' },
          h(Chart, { points: values, gap: true, wide: true, kind: 'valuation', baseCapital: Number(account.initialCapital), label: '模拟账户估值快照曲线' }),
          h('p', { className: 'wb-small wb-muted', style: { marginTop: '8px' } }, '最近 ' + valuations.length + ' 个有效快照；行情静止时不会重复保存。休市与未采样时间均为缺口。')),
        h(Card, { title: '逐只持仓估值历史', subtitle: '相同报价、股数与成本合并展示', body: false }, h(Table, {
          dense: true,
          rows: valuationRows,
          columns: [
            { key: 'sample', label: '采样时间', render: (p) => mono(shortTime(p.snapshotTime), { title: time(p.snapshotTime) }) },
            { key: 'name', label: '股票', render: stockCell },
            { key: 'shares', label: '股数', numeric: true },
            { key: 'price', label: '估值价格', numeric: true, render: (p) => money(p.price) },
            { key: 'quote', label: '行情时间', render: (p) => mono(shortTime(p.quoteTime), { title: time(p.quoteTime) }) },
            { key: 'pnl', label: '浮动盈亏', numeric: true, render: (p) => pnl(p.unrealizedPnl, false, true) },
          ],
          empty: '尚无持仓估值快照',
        }))) : null,
      tab === 'study' ? h(StudyPanel,{...studyProps,onToast}) : null,
      tab === 'validation' ? h(ValidationPanel,{...studyProps,onStudy:()=>setTab('study')}) : null,
      tab === 'replay' ? h(ReplayPanel,{state,data,from,to}) : null,
      tab === 'audit' ? h('div', { className: 'wb-stack' },
        h(AuditFilters,{audit,state,data,onToast,from,to}),
        h(Card, {
          title: 'T+1 信号后验验证与因子归因',
          subtitle: '同时补采近 14 天两榜样本。选股日 15:05 后、次日 10:05 和收盘后回填，缺口见样本检查。',
          action: h('div', { className: 'wb-row' },
            h(Badge, { tone: audit.pendingCount > 0 ? 'warning' : 'primary' }, audit.pendingCount > 0 ? `待回填 ${audit.pendingCount} 条` : '已全部回填'),
            h(Button, { primary: true, sm: true, disabled: state.busy || typeof data.evaluateOutcomes !== 'function', onClick: runAudit }, state.busy ? '回填中…' : '回填 T+1 表现')),
        },
          h('div', { className: 'wb-metrics compact' }, [
            ['已回填样本', number(audit.total, 0) + ' 条', null, `待回填 ${number(audit.pendingCount ?? 0, 0)} 条`],
            ['T+1 开盘胜率', ov.openWinRatePct != null ? number(ov.openWinRatePct, 1) + '%' : '—', ov.openWinRatePct != null ? ov.openWinRatePct - 50 : null, `收盘胜率 ${ov.closeWinRatePct != null ? number(ov.closeWinRatePct, 1) + '%' : '—'}`],
            ['平均开盘溢价', pct(ov.avgOpenPct), ov.avgOpenPct, '次日开盘价相对推荐快照'],
            ['平均次日最高', pct(ov.avgHighPct), ov.avgHighPct, `收盘均值 ${pct(ov.avgClosePct)} · 最低均值 ${pct(ov.avgLowPct)}`],
          ].map(([label, value, sign, foot]) => h(Card, { key: label, className: 'wb-metric', body: false },
            h('span', { className: 'wb-small wb-muted' }, label),
            h('strong', { className: 'wb-metric-value ' + (sign > 0 ? 'wb-rise' : sign < 0 ? 'wb-fall' : '') }, value),
            h('span', { className: 'wb-small wb-muted' }, foot))))),
        h('div', { className: 'wb-two-equal' },
          h(Card, { title: '按分数段归因', subtitle: '检验高分段是否带来更高 T+1 溢价与胜率', body: false },
            h(Table, {
              dense: true,
              rowKey: (r) => r.band,
              rows: audit.byScoreBand ?? [],
              columns: [
                { key: 'band', label: '分数段', render: (r) => mono(r.band) },
                { key: 'count', label: '样本', numeric: true, render: (r) => number(r.count, 0) },
                { key: 'win', label: '开盘胜率', numeric: true, render: (r) => r.openWinRatePct != null ? number(r.openWinRatePct, 1) + '%' : '—' },
                { key: 'open', label: '开盘均溢价', numeric: true, render: (r) => pnl(r.avgOpenPct, true) },
                { key: 'close', label: '收盘均收益', numeric: true, render: (r) => pnl(r.avgClosePct, true) },
              ],
              empty: '点击「回填 T+1 表现」后展示各分数段统计',
            })),
          h(Card, { title: '按市场情绪归因', subtitle: '检验不同大盘环境下的隔夜胜率差异', body: false },
            h(Table, {
              dense: true,
              rowKey: (r) => r.level,
              rows: audit.byRegime ?? [],
              columns: [
                { key: 'label', label: '大盘情绪', render: (r) => h(Badge, { tone: REGIME_TONES[r.level] ?? 'neutral' }, r.label) },
                { key: 'count', label: '样本', numeric: true, render: (r) => number(r.count, 0) },
                { key: 'win', label: '开盘胜率', numeric: true, render: (r) => r.openWinRatePct != null ? number(r.openWinRatePct, 1) + '%' : '—' },
                { key: 'open', label: '开盘均溢价', numeric: true, render: (r) => pnl(r.avgOpenPct, true) },
                { key: 'close', label: '收盘均收益', numeric: true, render: (r) => pnl(r.avgClosePct, true) },
              ],
              empty: '包含市场情绪的历史推荐回填后展示',
            }))),
        h(Card, { title: '扩展因子表现', subtitle: '仅统计已推荐样本，按版本、参数和来源分组。未评估记录不参与收益比较。', body: false },
          h(Table, { dense: true, rowKey: r => r.key, rows: audit.byFactor ?? [],
            columns: [
              { key: 'name', label: '因子与参数', render: r => h('div', null, r.name, ' v', r.version,
                h('div', { className: 'wb-muted wb-small' }, [...Object.entries(r.params).map(([k,v]) => k + '=' + v),
                  '+' + r.bonus, r.required ? '必选' : '', sourceName(r.provider)].filter(Boolean).join(' · '))) },
              ...[['hit', '命中'], ['miss', '未命中']].flatMap(([k, label]) => [
                { key: k, label: label + '样本', numeric: true, render: r => r[k].count },
                { key: k+'Win', label: '开盘胜率', numeric: true, render: r => r[k].openWinRatePct == null ? '—' : number(r[k].openWinRatePct, 1) + '%' },
                { key: k+'Return', label: '开盘均值', numeric: true, render: r => r[k].avgOpenPct == null ? '—' : pnl(r[k].avgOpenPct, true) },
              ]),
              { key: 'lift', label: '开盘均值差', numeric: true, render: r => r.liftOpenPct == null ? '—' : pnl(r.liftOpenPct, true) },
              { key: 'unknownCount', label: '未评估', numeric: true },
            ], empty: '回填含扩展因子的推荐后展示表现' })),
        h(ScreenRangeAudit, {audit}),
        h(Card, { title: '深度校验与附加因子 · 通过组对照', subtitle: '开盘均值差为通过组减去未通过组。未评估样本单列，差异不能证明因果关系。', body: false },
          h(Table, {
            dense: true,
            rowKey: (r) => r.key,
            rows: (audit.byStep ?? []).filter(r=>!/^s[1-4]$/.test(r.key)),
            columns: [
              { key: 'name', label: '步骤因子', render: (r) => h('span', null, mono(r.key.toUpperCase(), { className: 'wb-mono wb-muted' }), ' ', r.name) },
              { key: 'passCount', label: '通过样本', numeric: true, render: (r) => number(r.passCount, 0) },
              { key: 'passOpen', label: '通过开盘均值', numeric: true, render: (r) => r.passAvgOpenPct != null ? pnl(r.passAvgOpenPct, true) : '—' },
              { key: 'failCount', label: '未通过样本', numeric: true, render: (r) => number(r.failCount, 0) },
              { key: 'failOpen', label: '未通过开盘均值', numeric: true, render: (r) => r.failAvgOpenPct != null ? pnl(r.failAvgOpenPct, true) : '—' },
              { key: 'unknownCount', label: '未评估', numeric:true, render:r=>number(r.unknownCount ?? audit.total-r.passCount-r.failCount,0) },
              { key: 'lift', label: '开盘均值差（百分点）', numeric: true, render: (r) => r.liftOpenPct != null ? pnl(r.liftOpenPct) : h('span', { className: 'wb-muted' }, '样本不足') },
            ],
            empty: '暂无可比较的历史样本',
          })),
        h(Card, { title: '最近 T+1 回填明细', subtitle: '按推荐日倒序展示最近 60 条后验记录（支持顶部日期筛选）', body: false },
          h(Table, {
            dense: true,
            rowKey: (r) => r.runId + '-' + r.code,
            rows: recentAudit,
            columns: [
              { key: 'dates', label: '推荐日 → T+1', render: (r) => mono(`${r.tradeDate} → ${r.nextTradeDate.slice(5)}`) },
              { key: 'name', label: '股票', render: stockCell },
              { key: 'score', label: '当时评分', numeric: true, render: (r) => r.score != null ? mono(scoreText(r.score)) : '—' },
              { key: 'regime', label: '情绪', render: (r) => r.regimeLevel ? h(Badge, { tone: REGIME_TONES[r.regimeLevel] ?? 'neutral' }, REGIME_LABELS[r.regimeLevel] ?? r.regimeLevel) : '—' },
              { key: 'entry', label: '快照价', numeric: true, render: (r) => money(r.entryPrice) },
              {key:'stage',label:'进度',render:r=>({open:'开盘',partial:'盘中',morning:'早盘',final:'已收盘',early:'待核实'}[r.stage]??'—')},
              { key: 'openPct', label: 'T+1 开盘', numeric: true, render: (r) => pnl(r.openPct, true) },
              { key: 'highPct', label: 'T+1 最高', numeric: true, render: (r) => pnl(r.highPct, true) },
              { key: 'closePct', label: 'T+1 收盘', numeric: true, render: (r) => pnl(r.closePct, true) },
            ],
            empty: audit.total ? '所选日期范围内无回填明细' : '尚无 T+1 后验记录，可点击上方「回填 T+1 表现」拉取次日日K',
          }))) : null);
  }
  function ClosingTools({ data, state, provider }) {
    const [status, setStatus] = React.useState('');
    const disabled = state.busy || state.status !== 'ready';
    async function run(file) {
      try {
        setStatus(file ? '正在导入…' : '正在采集…');
        const result = await data.closingData(file ? 'import' : 'collect', file ? JSON.parse(await file.text()) : undefined);
        setStatus((result.calendarYear ? result.calendarYear + ' 年日历已更新 · ' : '') +
          '新增 ' + result.saved + ' 条 · 重复 ' + result.duplicates + ' 条 · 跳过 ' + result.skipped + ' 条' +
          (result.partial ? ' · 部分批次失败' : '') + (result.skipped ? '。请核对交易日、收盘时间和涨停价。' : ''));
      } catch (e) { setStatus(e.message); }
    }
    return h('div', { className: 'wb-closing' },
      h('div', { className: 'wb-between' }, h('div', null, h('strong', null, '收盘数据 · ', sourceName(provider)),
        h('p', { className: 'wb-small wb-muted' }, '腾讯筛选自动取日 K。盘后归档及导入可补充缺失记录。')),
        h('div', { className: 'wb-row' },
          h(Button, { sm: true, disabled, onClick: () => run() }, '采集收盘行情'),
          h('label', { className: 'wb-file' }, '导入历史 JSON',
            h('input', { type: 'file', accept: '.json,application/json', disabled, onChange: e => {
              const file = e.target.files?.[0]; e.target.value = ''; if (file) run(file);
            } })))),
      status ? h('p', { role: 'status', className: 'wb-small' }, status) : null,
      h('details', { className: 'wb-small wb-muted' }, h('summary', null, '查看导入格式'),
        h('p', null, '仅导入相同来源的未复权收盘价和当日涨停价。以下为格式示例。'),
        h('code', null, JSON.stringify({ provider, records: [{ code: '300001', date: '2026-12-10', close: 12, limit_up: 12 }] }))));
  }

  function ifindHelp(setup) {
    if (!setup.installed) return '请先安装同花顺 iFinD 技能，完成后点击「重新检查」。';
    if (setup.issue === 'invalid') return '密钥配置文件格式有误，请先修复 JSON 文件。';
    if (setup.issue === 'unreadable') return '无法读取密钥配置文件，请检查文件权限。';
    if (!setup.configured) return '请先配置同花顺 iFinD MCP API 密钥。';
    return '';
  }

  function IfindTools({ state, data }) {
    const setup = state.ifindSetup;
    const [editing, setEditing] = React.useState(false);
    const [pending, setPending] = React.useState('');
    const [notice, setNotice] = React.useState(null);
    const disabled = !!pending || state.busy;
    const link = (href, label) => h('a', {href, target:'_blank', rel:'noopener noreferrer'}, label);
    const secure = typeof window !== 'undefined' && window.isSecureContext === true;
    async function run(action, event) {
      if (disabled) return;
      // 密钥只从当前输入框读取一次，不进入策略草稿或组件状态。
      let key;
      if (action === 'save') {
        const field = event.currentTarget.closest('.wb-ifind-edit').querySelector('input');
        key = field.value.trim();
        field.value = '';
      }
      setNotice(null);
      setPending(action);
      try {
        const result = await data.ifindSetup(action, key);
        if (result.error) {
          setNotice({tone:'error', text:result.error});
          return;
        }
        setEditing(false);
        if (result.ready) setNotice({tone:'ok', text:action === 'check'
          ? (result.demo ? '已刷新演示状态。' : '本地检查通过，尚未联网验证。')
          : action === 'save' ? '已确认 A 股财报工具权限，密钥已保存。' : '连接成功，已确认 A 股财报工具权限。'});
      } catch (error) { setNotice({tone:'error', text:error.message}); }
      finally { setPending(''); }
    }
    if (!setup) return h(Notice, {tone:'info'}, state.status === 'loading' ? '正在检查 iFinD 配置…' : '未获取到 iFinD 配置状态，请更新并重载隔夜持股插件。');
    const source = setup.demo ? '演示数据' : setup.source === 'env' ? '环境变量 IFIND_MCP_KEY'
      : setup.source === 'custom' ? '外部配置 IFIND_MCP_CONFIG' : '技能配置文件 mcp_config.json';
    const canEdit = setup.canSave && !setup.demo && secure;
    return h('section', {className:'oh-evidence wb-ifind-setup wb-small', 'aria-label':'同花顺 iFinD 配置检查'},
      h('div', {className:'wb-between'}, h('h3', null, '同花顺 iFinD · Ifind Finance Data'),
        h(Button, {sm:true, disabled:disabled || (editing && canEdit), onClick:()=>run('check')}, '重新检查')),
      h('div', {className:'wb-row'},
        h(Badge, {tone:setup.installed ? 'primary' : 'warning'}, setup.installed ? '技能已安装' + (setup.version ? ' · v'+setup.version : '') : '技能未安装或不完整'),
        h(Badge, {tone:setup.configured ? 'primary' : 'warning'}, setup.configured ? 'API 密钥已配置' : 'API 密钥未就绪'),
        setup.installed || setup.source !== 'skill' ? h('span', {className:'wb-muted'}, source) : null),
      !setup.ready ? h(Notice, null, ifindHelp(setup), ' ', !setup.installed
        ? link('https://mcp.51ifind.com/gwstatic/static/ds_web/ifind-mcp-web/skills/SKILL_INSTALL_GUIDE.md', '查看官方安装指南')
        : null) : null,
      setup.demo ? h('p', {className:'wb-muted'}, '仅演示配置状态，不读取或保存真实密钥。')
        : setup.source !== 'skill' ? h('p', {className:'wb-muted'}, '密钥由宿主环境管理。请在原配置中更新，修改环境变量后重启 Harness。')
        : setup.canSave && !secure ? h('p', null, '请通过本机工作台或 HTTPS 配置密钥。') : null,
      editing && canEdit ? h('div', {className:'wb-ifind-edit'},
        h('label', null, 'iFinD MCP API 密钥', h('input', {className:'wb-input', type:'password', autoComplete:'new-password',
          placeholder:'粘贴新密钥', maxLength:8192, disabled, spellCheck:false})),
        h('p', {className:'wb-muted'}, '仅在同花顺验证通过后写入技能配置，所有工作区共用。验证失败保留原配置。'),
        h('div', {className:'wb-row'},
          h(Button, {primary:true, sm:true, disabled, onClick:e=>run('save', e)}, setup.configured ? '验证并替换密钥' : '验证并保存密钥'),
          h(Button, {sm:true, disabled, onClick:()=>{setEditing(false);setNotice(null);}}, '取消')))
        : null,
      !setup.demo && setup.installed ? h('div', {className:'wb-row'},
        setup.ready && !(editing && canEdit) ? h(Button, {sm:true, disabled, onClick:()=>run('verify')}, '验证连接') : null,
        canEdit && !editing ? h(Button, {sm:true, primary:!setup.configured, disabled, onClick:()=>{setEditing(true);setNotice(null);}}, setup.configured ? '更换 API 密钥' : '配置 API 密钥') : null,
        link('https://mcp.51ifind.com/#/profile', '前往 iFinD 个人中心获取密钥')) : null,
      pending ? h(Notice, {tone:'info'}, pending === 'check' ? '正在检查本地配置…' : '正在验证同花顺连接和 A 股财报工具权限…')
        : notice && (notice.tone === 'error' || setup.ready) ? h(Notice, {tone:notice.tone}, notice.text) : null);
  }

  function StrategyPage({ ctx, t, data }) {
    const layout = ctx.layout ?? ctx.get('layout');
    const fallback = React.useMemo(() => ({ getSnapshot: () => ({ ids: [], byId: {} }), subscribe: () => () => {} }), []);
    const catalog = useSnapshot(ctx.sessions?.list ?? ctx.get('sessions')?.list ?? fallback), active = useSnapshot(ctx.uiSession?.adapter?.current ?? ctx.get('uiSession')?.adapter?.current ?? fallback);
    const form = pickForm(configService(ctx)).form;
    const configSnapshot = useSnapshot(form ?? fallback);
    const state = useSnapshot(data), config = configSnapshot.value ?? state.strategy ?? {};
    const [workspaceChoice, setWorkspaceChoice] = React.useState(null), [page, setPage] = React.useState('today'), [positionTab, setPositionTab] = React.useState('holdings'), [historyTab, setHistoryTab] = React.useState('recommendations'), [stageChoice, setStageChoice] = React.useState(null), [orderDraft, setOrderDraft] = React.useState(null), [detailState, setDetailState] = React.useState(null), [receipt, setReceipt] = React.useState(null), [visitedSettings, setVisitedSettings] = React.useState(false), [toast, setToast] = React.useState(null);
    const [theme, setTheme] = React.useState(() => { try { const saved = typeof localStorage !== 'undefined' ? localStorage.getItem('oh-theme') : null; return ['auto', 'light', 'dark'].includes(saved) ? saved : 'auto'; } catch { return 'auto'; } });
    const cycleTheme = () => setTheme((prev) => {
      const next = prev === 'auto' ? 'dark' : prev === 'dark' ? 'light' : 'auto';
      try { if (typeof localStorage !== 'undefined') localStorage.setItem('oh-theme', next); } catch {}
      showToast(next === 'dark' ? '已切换至深色主题' : next === 'light' ? '已切换至浅色主题' : '主题已设为跟随系统');
      return next;
    });
    const themeMeta = theme === 'dark' ? ['☾', '深色主题 · 点击切浅色'] : theme === 'light' ? ['☀', '浅色主题 · 点击跟随系统'] : ['◐', '跟随系统主题 · 点击切深色'];
    React.useEffect(() => {
      if (!toast) return;
      const timer = setTimeout(() => setToast(null), 2800);
      return () => clearTimeout(timer);
    }, [toast]);
    const showToast = (text) => setToast({ id: Date.now(), text });
    const byDirectory = new Map();
    for (const id of catalog.ids ?? []) {
      const row = catalog.byId[id]; if (!row?.cwd || row.origin === 'subagent') continue;
      const key = row.cwd.replace(/\/+$/, '') || '/'; const prior = byDirectory.get(key);
      if (!prior || id === active.key || row.retainedBy?.mainView) byDirectory.set(key, { ...row, id, key });
    }
    const workspaces = [...byDirectory.values()];
    const current = workspaceChoice === null ? (workspaces.find((r) => r.id === active.key) ?? workspaces[0]) : workspaces.find((r) => r.key === workspaceChoice);
    React.useEffect(() => {
      setOrderDraft(null);setDetailState(null);setReceipt(null);
      void data.load({ sessionId: current?.id, cwd: current?.cwd, stateDir: config.stateDir, research:config.risk?.research });
      const timer = setInterval(() => { void data.refresh(); }, 30000);
      return () => clearInterval(timer);
    }, [current?.id, config.stateDir, config.risk?.research, configSnapshot.revision, data]);
    const monitor=state.account?.positions?.some(p=>p.availableShares>0) && !state.account?.research;
    React.useEffect(()=>{
      if(!monitor||!current)return;
      const update=()=>{
        const t=new Date(Date.now()+28800000).toISOString().slice(11,16);
        if(t>='09:25' && t<=(config.plan?.forceExitTime??'10:00') && !data.getSnapshot().busy)void data.refreshPnl().catch(()=>{});
      };
      update();const handle=setInterval(update,20000);return ()=>clearInterval(handle);
    },[monitor,current?.id,data,config.plan?.forceExitTime]);
    const screen = state.selected?.screen, selectedId = state.selected?.record.id;
    const historical = Boolean(screen) && (selectedId !== state.latestId || screen.tradeDate !== date());
    const canTrade = Boolean(screen) && !historical && !state.block && state.status === 'ready';
    const stage = stageChoice ?? ((state.account?.positions ?? []).some((p) => p.availableShares >= 100) ? 'execute' : 'prepare');
    const [settingsSection, setSettingsSection] = React.useState(null);
    const navigate = (id, subtab) => { setPage(id); if (id === 'positions' && subtab) setPositionTab(subtab); if (id === 'history' && subtab) setHistoryTab(subtab); if (id === 'settings') setVisitedSettings(true); };
    const generate = async () => { try { await data.generate(); showToast('已生成最新尾盘推荐'); } catch { /* adapter publishes error */ } };
    const openOrder = (draft) => setOrderDraft({ ...draft, sessionId: current?.id, recommendationId: draft.side === 'buy' ? selectedId : undefined });
    const openDetail = (pick, list) => setDetailState({ pick, picks: list ?? screen?.top ?? [] });
    const switchWorkspace = async (e) => {
      if (state.busy || orderDraft) return;
      const chosen = workspaces.find((r) => r.key === e.target.value);
      setWorkspaceChoice(chosen?.key ?? ''); setStageChoice(null); setDetailState(null); setReceipt(null);
      await data.load({ sessionId: chosen?.id, cwd: chosen?.cwd, stateDir: config.stateDir });
    };
    const items = [['today', '今日工作台'], ['screen', '尾盘选股'], ['plan', '建仓计划'], ['positions', '持仓与订单'], ['history', '复盘与历史'], ['settings', '策略设置']].map(([id, label]) => ({ id, label, count: id === 'positions' ? (state.account?.orders ?? []).filter(actionable).length : undefined }));
    const headings = {
      today: ['今日工作台', '尾盘筛选，次日执行。让每次决策与持仓纪律清晰可见。'],
      screen: ['尾盘选股', '按八步法筛选与排序，核对推荐理由和数据完整性。'],
      plan: ['建仓计划', '区分策略测算与实际账户，按整手数量准备模拟订单。'],
      positions: ['持仓与订单', '跟踪持仓与订单，核对开盘表现、可卖股数和交易纪律。'],
      history: ['复盘与历史', '回看每个推荐批次、模拟成交与估值快照。'],
      settings: ['策略设置', '调整选股与仓位规则，保存后供下一次策略调用使用。'],
    };
    const marketTime = screen?.top?.reduce((latest, p) => p.quote_time > latest ? p.quote_time : latest, '') || screen?.tradeDate;
    const warnings = [...new Set([...(state.warnings ?? []), ...(screen?.warnings ?? [])])];
    return h('div', { className: 'oh-page wb-workbench', 'data-theme': theme }, h(StyleTag),
      h('div', { className: 'wb-header-sticky' },
        h('header', { className: 'wb-global' }, h('div', { className: 'wb-global-inner' },
          h('div', { className: 'wb-row' },
            layout?.toggleSidebar ? h(Button, {quiet:true, icon:true, sm:true, className:'wb-sidebar-toggle',
              'aria-label':'切换侧边栏', title:'展开或收起 Harness 侧边栏', onClick:()=>layout.toggleSidebar()},
              h(PanelIcon)) : null,
            h('label', { htmlFor: 'oh-workspace', className: 'wb-small wb-muted' }, '工作区'),
            h('select', { id: 'oh-workspace', className: 'wb-workspace', 'aria-label': '工作区', value: current?.key ?? '', title: current?.cwd, disabled: state.busy || Boolean(orderDraft), onChange: switchWorkspace },
              h('option', { value: '' }, '请选择工作区'), workspaces.map((r) => h('option', { key: r.key, value: r.key }, r.cwd))),
            h('div', { className: 'wb-global-status wb-row' },
              h('span', { className: 'wb-dot ' + (historical || warnings.length ? 'warn' : ''), 'aria-hidden': true }),
              mono(marketTime ? time(marketTime) : '尚无行情'),
              h('span', { className: 'wb-small wb-muted' }, sourceName(screen ? screen.source ?? '来源未归档' : config.market?.provider)),
              screen?.marketProvider === 'tencent' ? h('span', { className: 'wb-small wb-muted' }, '· 前复权') : null),
            current ? h(Button, { quiet: true, icon: true, sm: true, 'aria-label': '刷新数据', title: '手动刷新工作区数据', disabled: state.busy, onClick: () => { void data.refresh(); showToast('已刷新工作区数据'); } }, '↻') : null),
          h('div', { className: 'wb-row' },
            h(Button, { quiet: true, icon: true, sm: true, id: 'wb-theme-toggle', 'aria-label': '切换主题', title: themeMeta[1], onClick: cycleTheme }, themeMeta[0]),
            h(Badge, { tone: 'account' }, h('span', { className: 'wb-dot muted', 'aria-hidden': true }), state.account?.research?'独立研究账本 · 逐笔确认':'模拟账户 · 逐笔确认')))),
        h('nav', { className: 'wb-main-nav', 'aria-label': '工作台主页面' }, h(Tabs, { items, value: page, onChange: navigate, label: '六大主页面' }))),
      h('main', { className: 'wb-main' + (page === 'plan' ? ' wb-plan-page' : '') },
        h('header', { className: 'wb-page-head wb-between' },
          h('div', null, h('h1', null, headings[page][0]), h('p', { className: 'wb-muted' }, headings[page][1])),
          page === 'plan' && current ? h(PlanPicker,{state,data}) : null,
          page === 'today' ? h(Button, { primary: true, disabled: state.busy || !current, onClick: generate }, state.busy ? '处理中…' : '生成最新推荐') : null),
        (state.positionQuotes??[]).some(q=>q.signal && state.account?.positions.some(p=>p.code===q.code && p.availableShares>0))?
          h(Notice,{tone:'warning'},(state.positionQuotes??[]).filter(q=>q.signal && state.account?.positions.some(p=>p.code===q.code && p.availableShares>0)).map(q=>q.code+' '+q.signal+' · '+shortTime(q.quoteTime)).join('　'),'　卖出须逐笔确认。'):null,
        state.account?.research?h(Notice,null,'独立研究账本 · 允许盘后情景测算，资金与正式模拟隔离。'):null,
        current && ['today','screen'].includes(page) && config.params?.ifind_enabled && config.params.scoring_version !== 'v1' && state.ifindSetup && !state.ifindSetup.ready
          ? h(Notice, null, h('div', {className:'wb-between'},
            h('span', null, '实时选股前需要完成 iFinD 配置。', ifindHelp(state.ifindSetup)),
            h(Button, {sm:true, onClick:()=>{
              navigate('settings');
              setSettingsSection({id:'oh-factor-ifind_fundamentals'});
            }}, '前往配置 iFinD'))) : null,
        state.block && !historical && ['screen','plan','today'].includes(page)?h(Notice,null,'暂停新建仓 · '+state.block):null,
        historical ? h(Notice, null, h('div', { className: 'wb-between' },
          h('div', null, h(Badge, { tone: 'warning' }, '历史记录'), ' ', mono(screen.tradeDate), ' · ', selectedId === state.latestId ? '最近批次行情属于往日' : '正在查看历史推荐批次'),
          h(Button, { quiet: true, sm: true, disabled: state.busy, onClick: () => data.latest() }, '返回最新'))) : null,
        state.error ? h(Notice, { tone: 'error' }, h('div', { className: 'wb-between' }, h('span', null, state.error), h(Button, { quiet: true, sm: true, disabled: state.busy, onClick: () => data.refresh() }, '重试读取'))) : null,
        warnings.length ? h('details', { className: page === 'plan' ? 'wb-notice info' : 'wb-notice' }, h('summary', null, '行情与业务提示（' + warnings.length + '）'), warnings.map((w, i) => h('p', { key: i, className: 'wb-small' }, w))) : null,
        !current && page !== 'settings' ? h(Card, null, h(Empty, { title: '未选择工作区', description: '请在顶部选择工作区，读取对应的推荐记录与独立模拟账户。' })) : null,
        current && state.status === 'loading' && !state.account ? h('div', { className: 'wb-loading', role: 'status' }, '正在读取工作区数据…') : null,
        current && state.account && page === 'today' ? h(Today, { key:current.id, state, data, config, stage, onStage: setStageChoice, navigate, generate, onOrder: openOrder, onDetail: openDetail, canTrade }) : null,
        current && state.account && page === 'screen' ? h(Screener, { key: current.id + '-' + selectedId, state, data, generate, canTrade, onOrder: openOrder, onDetail: openDetail }) : null,
        current && state.account && page === 'plan' ? h(BuildPlan, { key:selectedId, state, config, canTrade, onOrder: openOrder }) : null,
        current && state.account && page === 'positions' ? h(Positions, { key: current.id, state, config, data, tab: positionTab, setTab: setPositionTab, onOrder: openOrder, onReceipt: setReceipt, onToast: showToast }) : null,
        current && state.account && page === 'history' ? h(History, { key: JSON.stringify([current.id,state.strategy?.market?.provider,state.strategy?.params?.board]), state, data, tab: historyTab, setTab: setHistoryTab, onDetail: openDetail, onReceipt: setReceipt, onToast: showToast }) : null,
        visitedSettings || page === 'settings' ? h('div', { hidden: page !== 'settings' }, form ? h(ConfigEditor, { form, t, compact: true, served: pickForm(configService(ctx)).served, embedded: true, state: current ? state : null,
          requestedSection:settingsSection,
          ifindTools: current && page === 'settings' ? h(IfindTools, { key: current.id, state, data }) : null,
          closingTools: current ? h(ClosingTools, { key: current.id, state, data, provider: config.market?.provider ?? 'tencent' }) : null }) : h(Notice, { tone: 'error' }, '配置服务不可用，暂时无法读取或保存策略参数。')) : null,
        h('footer', { className: 'wb-footer' }, '行情按实际日期标注 · 上海时区 CST · 模拟成交按参考报价计算 · 所有买卖逐笔确认')),
      orderDraft && state.account && orderDraft.sessionId === current?.id ? h(OrderDialog, { draft: orderDraft, data, account: state.account, config, provider: config.market?.provider, onClose: () => setOrderDraft(null), onToast: showToast }) : null,
      detailState ? h(StockDrawer, { research:state.account?.research,pick: detailState.pick, picks: detailState.picks, plan: state.selected?.plan, canTrade, busy: state.busy, recommendationId: selectedId, data, onSelect: (p) => setDetailState((cur) => ({ ...cur, pick: p })), onOrder: openOrder, onClose: () => setDetailState(null) }) : null,
      receipt ? h(ReceiptDrawer, { order: receipt, data, onClose: () => setReceipt(null) }) : null,
      toast ? h('div', { key: toast.id, className: 'wb-toast', role: 'status', 'aria-live': 'polite' }, toast.text) : null);
  }
  return { StrategyPage, Button, Card, Table, Tabs, Modal };
}

    const WorkbenchUI = createWorkbench(React, {useSnapshot,pickForm,configService,ConfigEditor,StyleTag,PanelIcon,entrySummary,Sizing,formatStudy});
    const StrategyPage = WorkbenchUI.StrategyPage;
    // END STITCH COMPONENTS

    function RowConfigView({ ctx, t, view, form }) {
      const service = configService(ctx);
      const picked = service ? pickForm(service) : { form: null, served: new Set() };
      if (view === "summary") {
        const source = form ?? picked.form;
        const value = source ? source.getSnapshot().value : undefined;
        const capital = value ? fmtMoney(value.capital) : "—";
        const positions = value ? value.topN : "—";
        return h("span", null, t("summaryPrefix") + capital + " · " + positions + " " + t("positions") + " · " + t("configureHint"));
      }
      const owned = form ?? picked.form;
      if (!owned) {
        return h("div", { className: "oh-page" }, h(StyleTag), h("div", { className: "oh-empty" }, t("noServiceHint")));
      }
      return h(ConfigEditor, { form: owned, t, compact: true, served: picked.served });
    }

    return {
      inject: ["slots", "locale", "layout", "configForms", "sessions", "uiSession", "connection"],
      apply(ctx) {
        ctx.effect(() => ctx.locale.register(NS, { zh, en }), "dsh-overnight-hold: dictionaries");
        const t = ctx.locale.bind(NS);
        const data = createDashboardData(ctx);
        ctx.effect(() => {
          const dispose = ctx.reflect.provide("overnightHoldData", data);
          return () => { data.dispose(); void dispose(); };
        }, "overnight-hold: dashboard data");

        ctx.slots.inject("main", () =>
          ctx.slots.register({ name: "main", key: PANEL_ID, locale: NS }, () => h(StrategyPage, { ctx, t, data })),
        );

        ctx.slots.inject("sidebar.panellist", () =>
          ctx.slots.register(
            { name: "sidebar.panellist", id: PANEL_ID, order: 30, label: () => t("panel"), locale: NS },
            PanelIcon,
          ),
        );

        ctx.slots.inject("plugins.row.config", () =>
          ctx.slots.register(
            { name: "plugins.row.config", key: ROW_KEY, locale: NS },
            (props) => h(RowConfigView, { ...props, ctx, t }),
          ),
        );
      },
    };
  },
});
