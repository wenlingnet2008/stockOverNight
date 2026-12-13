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
  "scoreHint": "固定100分制：①5分 · ②10分 · ③10分 · ④仅过滤 · ⑤–⑧各15分 · 外内比10分 · 现价≥今开5分。深度条件未勾选时参与评分；勾选后未满足或缺数据均剔除。",
  "sourceHint": "当前行情源：板块快照 → 日K与分时 → 八步评分。候选榜数量与实际持股数量独立设置。",
  "invalid": "参数无效：请检查数值范围及上下限。",
  "workspace": "策略工作台",
  "heroSubtitle": "尾盘筛选，次日执行。把持仓纪律写进参数。",
  "sourceBadge": "行情数据源",
  "marketProvider": "行情接口",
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
  "deepDesc": "日 K 与分时验证，四项各占 15 分。",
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
  "confirmPriceNotice": "按这里展示的参考报价模拟即时成交，不保证真实市场成交。报价有效期2分钟，只有确认后才改变模拟账户。",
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
  "scoreMaxSub": "满分 100 分",
  "archiveSub": "SQLite 留档",
  "deployPctSub": "计划仓位"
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
  "scoreHint": "Fixed 100-point scoring. Optional deep checks affect scores; required checks reject failures and missing data.",
  "sourceHint": "Selected provider: quotes → daily bars and intraday → eight-step scoring. Candidates and positions have separate counts.",
  "invalid": "Invalid parameters: check bounds and lower/upper ranges.",
  "workspace": "STRATEGY WORKSPACE",
  "heroSubtitle": "Screen at the close. Execute your discipline the next morning.",
  "sourceBadge": "Market data source",
  "marketProvider": "Market data provider",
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
  "deepDesc": "Daily bars and intraday checks, 15 points each.",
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
  "confirmPriceNotice": "Simulated instant fill at the reviewed reference quote; this does not guarantee an actual market fill. Confirm within two minutes.",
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
  "scoreMaxSub": "Out of 100 pts",
  "archiveSub": "SQLite archive",
  "deployPctSub": "Deployed"
};

    const FIELD_META = {
  "market.provider": { "kind": "select", "options": ["klineapi", "tencent"] },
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
  "params.s5_required": "s5Required",
  "params.s6_required": "s6Required",
  "params.s7_required": "s7Required",
  "params.s8_required": "s8Required",
  "params.s7_ratio": "s7Ratio",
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

    const ALL_FIELDS = Object.keys(FIELD_META);

    const getPath = (value, path) => {
      let current = value;
      for (const key of path) {
        if (current === null || current === undefined) return undefined;
        current = current[key];
      }
      return current;
    };

    const toDraft = (value) => {
      const draft = {};
      for (const field of ALL_FIELDS) {
        const raw = getPath(value, field.split("."));
        const boolean = FIELD_META[field].kind === "boolean";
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
    const CSS = "@import url('https://fonts.googleapis.com/css2?family=Noto+Sans+SC:wght@400;500;600;700&family=Red+Hat+Mono:wght@400;500;600;700&display=swap');\n.oh-page{--rise:#C62828;--on-rise:#FFFFFF;--rise-container:#FDECEC;--on-rise-container:#8E1111;--fall:#157A3D;--on-fall:#FFFFFF;--fall-container:#E8F5EE;--on-fall-container:#0B4F25;--warning:#A15C07;--on-warning:#FFFFFF;--warning-container:#FEF3C7;--on-warning-container:#6B3B04;--light-primary:#005C55;--light-on-primary:#FFFFFF;--light-primary-container:#0F766E;--light-on-primary-container:#A3FAEF;--light-secondary:#466460;--light-on-secondary:#FFFFFF;--light-secondary-container:#C5E6E1;--light-on-secondary-container:#4A6864;--light-tertiary:#7F4025;--light-on-tertiary:#FFFFFF;--light-tertiary-container:#9C573A;--light-on-tertiary-container:#FFE5DB;--light-error:#BA1A1A;--light-on-error:#FFFFFF;--light-error-container:#FFDAD6;--light-on-error-container:#93000A;--light-background:#F7FAF8;--light-on-background:#181C1C;--light-surface:#F7FAF8;--light-surface-dim:#D7DBD9;--light-surface-bright:#F7FAF8;--light-surface-container-lowest:#FFFFFF;--light-surface-container-low:#F1F4F3;--light-surface-container:#EBEFED;--light-surface-container-high:#E5E9E7;--light-surface-container-highest:#E0E3E1;--light-on-surface:#181C1C;--light-surface-variant:#D9E5E2;--light-on-surface-variant:#3E4947;--light-outline:#6E7977;--light-outline-variant:#BDC9C6;--light-inverse-surface:#2D3130;--light-inverse-on-surface:#EEF1F0;--light-inverse-primary:#80D5CB;--dark-primary:#80D5CB;--dark-on-primary:#003733;--dark-primary-container:#0F766E;--dark-on-primary-container:#A3FAEF;--dark-secondary:#ACCDC8;--dark-on-secondary:#173532;--dark-secondary-container:#304E4B;--dark-on-secondary-container:#9EBFBA;--dark-tertiary:#FFB598;--dark-on-tertiary:#552007;--dark-tertiary-container:#9C573A;--dark-on-tertiary-container:#FFE5DB;--dark-error:#FFB4AB;--dark-on-error:#690005;--dark-error-container:#93000A;--dark-on-error-container:#FFDAD6;--dark-background:#101414;--dark-on-background:#E0E3E1;--dark-surface:#101414;--dark-surface-dim:#101414;--dark-surface-bright:#363A39;--dark-surface-container-lowest:#0B0F0E;--dark-surface-container-low:#181C1C;--dark-surface-container:#1C2020;--dark-surface-container-high:#262B2A;--dark-surface-container-highest:#313635;--dark-on-surface:#E0E3E1;--dark-surface-variant:#3E4947;--dark-on-surface-variant:#BDC9C6;--dark-outline:#889391;--dark-outline-variant:#3E4947;--dark-inverse-surface:#E0E3E1;--dark-inverse-on-surface:#2D3130;--dark-inverse-primary:#006A63;--gutter-xs:4px;--gutter-sm:8px;--gutter-md:16px;--gutter-lg:24px;--gutter-xl:32px;--section:24px;--page-margin:24px;--radius-sm:4px;--radius-default:6px;--radius-md:8px;--radius-lg:12px;--radius-full:9999px;--font-display:\"Noto Sans SC\",sans-serif;--font-headline:\"Noto Sans SC\",sans-serif;--font-title:\"Noto Sans SC\",sans-serif;--font-body:\"Noto Sans SC\",sans-serif;--font-label:\"Noto Sans SC\",sans-serif;--font-mono:\"Red Hat Mono\",monospace;--display-md-size:28px;--display-md-line:36px;--display-md-tracking:-0.25px;--display-md-mobile-size:24px;--display-md-mobile-line:32px;--display-md-mobile-tracking:-0.2px;--headline-lg-size:22px;--headline-lg-line:30px;--headline-lg-tracking:0px;--headline-md-size:18px;--headline-md-line:26px;--headline-md-tracking:0px;--title-md-size:15px;--title-md-line:22px;--title-md-tracking:0px;--body-md-size:14px;--body-md-line:22px;--body-md-tracking:0px;--body-sm-size:12px;--body-sm-line:18px;--body-sm-tracking:0px;--label-lg-size:14px;--label-lg-line:20px;--label-lg-tracking:0px;--label-sm-size:12px;--label-sm-line:16px;--label-sm-tracking:0px;--mono-lg-size:22px;--mono-lg-line:28px;--mono-lg-tracking:-0.25px;--mono-md-size:14px;--mono-md-line:20px;--mono-md-tracking:0px;--mono-sm-size:12px;--mono-sm-line:16px;--mono-sm-tracking:0px;--duration-state-change:100ms;--duration-surface-enter:200ms;--duration-surface-exit:150ms;--easing-state-change:ease-out;--easing-surface-enter:cubic-bezier(0.2, 0, 0, 1);--easing-surface-exit:cubic-bezier(0.3, 0, 1, 1);}\n.oh-page{height:100%;min-height:0;overflow:auto;container-type:inline-size;background:var(--light-surface);color:var(--light-on-surface);font-family:var(--font-body);font-size:var(--body-md-size);line-height:var(--body-md-line);box-sizing:border-box;color-scheme:light}\n.oh-page *{box-sizing:border-box}.oh-page button,.oh-page input,.oh-page select{font:inherit}.oh-page button{cursor:pointer}.oh-page button:disabled{opacity:.5;cursor:not-allowed}.oh-page button:focus-visible,.oh-page input:focus-visible,.oh-page select:focus-visible,.wb-table tr:focus-visible{outline:2px solid var(--light-primary);outline-offset:2px}.oh-page h1,.oh-page h2,.oh-page h3,.oh-page h4,.oh-page p{margin:0}.oh-page h1,.oh-page .oh-title{font-size:var(--display-md-size);line-height:var(--display-md-line);font-weight:700;letter-spacing:var(--display-md-tracking)}.oh-page h2{font-size:var(--headline-md-size);line-height:var(--headline-md-line);font-weight:600}.oh-page h3{font-size:var(--title-md-size);line-height:var(--title-md-line);font-weight:600}.wb-mono,.oh-page input[type=number],.oh-page input[type=date],.oh-page time,.oh-unit{font-family:var(--font-mono);font-variant-numeric:tabular-nums;font-feature-settings:'tnum';font-size:var(--mono-md-size);line-height:var(--mono-md-line)}.wb-small{font-size:var(--body-sm-size);line-height:var(--body-sm-line)}.wb-muted,.oh-sub,.oh-inline-note,.oh-field label{color:var(--light-on-surface-variant)}.wb-stack{display:flex;flex-direction:column;gap:var(--gutter-md);min-width:0}.wb-row{display:flex;align-items:center;gap:var(--gutter-sm);flex-wrap:wrap}.wb-between{display:flex;align-items:center;justify-content:space-between;gap:var(--gutter-md);flex-wrap:wrap}.wb-global{background:var(--light-surface-container-lowest);border-bottom:1px solid var(--light-outline-variant);padding:12px var(--page-margin)}.wb-global-inner{max-width:1220px;margin:auto;display:flex;align-items:center;justify-content:space-between;gap:var(--gutter-md);flex-wrap:wrap}.wb-workspace{max-width:360px;min-width:160px}.wb-global-status{padding:4px 8px;background:var(--light-surface-container-low);border:1px solid var(--light-outline-variant);border-radius:var(--radius-default)}.wb-global-status .wb-mono{font-size:var(--mono-sm-size)}.wb-global select{max-width:320px}.wb-dot{display:inline-block;width:8px;height:8px;border-radius:var(--radius-full);background:var(--light-primary)}.wb-dot.warn{background:var(--warning)}.wb-main-nav{background:var(--light-surface-container-lowest);border-bottom:1px solid var(--light-outline-variant)}.wb-tabs{display:flex;gap:var(--gutter-lg);overflow-x:auto;scrollbar-width:thin;max-width:1220px;margin:auto}.wb-main-nav .wb-tabs{padding:0 var(--page-margin)}.wb-tab{white-space:nowrap;flex-shrink:0;border:0;border-bottom:2px solid transparent;background:transparent;padding:12px 0;color:var(--light-on-surface-variant);font-size:var(--label-lg-size)!important;font-weight:500}.wb-tab[aria-selected=true]{color:var(--light-primary);border-bottom-color:var(--light-primary)}.wb-tab:hover{color:var(--light-primary)}.wb-main{max-width:1220px;width:100%;margin:auto;padding:var(--page-margin);display:flex;flex-direction:column;gap:var(--section)}.wb-page-head p{margin-top:var(--gutter-sm)}.wb-card{background:var(--light-surface-container-lowest);border:1px solid var(--light-outline-variant);border-radius:var(--radius-md);min-width:0;overflow:hidden}.wb-card-head{padding:var(--gutter-md) var(--gutter-lg);border-bottom:1px solid var(--light-outline-variant)}.wb-card-body{padding:var(--gutter-lg)}.wb-card-body:empty{display:none}.wb-metrics{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:var(--gutter-md)}.wb-metric{padding:var(--gutter-lg)}.wb-metric-value{display:block;font-family:var(--font-mono);font-variant-numeric:tabular-nums;font-size:var(--mono-lg-size);line-height:var(--mono-lg-line);font-weight:600;margin:var(--gutter-sm) 0;letter-spacing:var(--mono-lg-tracking)}.wb-rise{color:var(--rise)}.wb-fall{color:var(--fall)}.wb-button,.oh-btn{display:inline-flex;align-items:center;justify-content:center;gap:var(--gutter-sm);padding:8px 16px;min-height:36px;border:1px solid var(--light-outline-variant);border-radius:var(--radius-default);background:var(--light-surface-container-lowest);color:var(--light-on-surface);font-size:var(--label-lg-size)!important;line-height:var(--label-lg-line)!important;font-weight:500;white-space:nowrap;transition:background var(--duration-state-change) ease-out}.wb-button:hover,.oh-btn:hover{background:var(--light-surface-container-low)}.wb-button.primary,.oh-btn.primary{background:var(--light-primary);border-color:var(--light-primary);color:var(--light-on-primary)}.wb-button.primary:hover{background:var(--light-primary-container)}.wb-button.quiet{border-color:transparent;background:transparent;color:var(--light-primary);padding:4px 8px}.wb-button.icon{padding:8px;min-width:36px}.wb-badge{display:inline-flex;align-items:center;gap:var(--gutter-xs);padding:4px 8px;border-radius:var(--radius-sm);background:var(--light-surface-container-low);color:var(--light-on-surface-variant);font-size:var(--label-sm-size);line-height:var(--label-sm-line);font-weight:500}.wb-badge.primary{background:var(--light-secondary-container);color:var(--light-primary)}.wb-badge.warning{background:var(--warning-container);color:var(--on-warning-container)}.wb-badge.account{border-radius:var(--radius-full);background:var(--warning-container);color:var(--on-warning-container)}.wb-notice{padding:12px 16px;border:1px solid var(--light-outline-variant);border-radius:var(--radius-md);background:var(--warning-container);color:var(--on-warning-container)}.wb-notice.error{background:var(--light-error-container);color:var(--light-on-error-container)}.wb-notice.info{background:var(--light-surface-container-low);color:var(--light-on-surface-variant)}.wb-two-column{display:grid;grid-template-columns:minmax(0,2fr) minmax(280px,1fr);gap:var(--gutter-lg);align-items:start}.wb-two-equal{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:var(--gutter-md)}.wb-stage{display:flex;gap:var(--gutter-xs);padding:var(--gutter-xs);background:var(--light-surface-container);border-radius:var(--radius-full);max-width:max-content;overflow:auto}.wb-stage button{padding:8px 16px;border:0;background:transparent;color:var(--light-on-surface-variant);border-radius:var(--radius-full);white-space:nowrap;font-size:var(--label-lg-size);font-weight:500}.wb-stage button[aria-selected=true]{background:var(--light-primary);color:var(--light-on-primary)}.wb-task{padding:var(--gutter-md) 0;border-bottom:1px solid var(--light-outline-variant);display:flex;justify-content:space-between;gap:var(--gutter-md);align-items:center}.wb-task:first-child{padding-top:0}.wb-task:last-child{border-bottom:0;padding-bottom:0}.wb-task-copy{display:flex;gap:var(--gutter-md);align-items:start}.wb-task-number{width:32px;height:32px;border-radius:var(--radius-default);background:var(--light-surface-container-low);color:var(--light-primary);display:grid;place-items:center;flex-shrink:0;font-family:var(--font-mono)}.wb-task p{margin-top:var(--gutter-xs)}.wb-risk-item{padding:var(--gutter-md) 0;border-bottom:1px solid var(--light-outline-variant)}.wb-risk-item:first-child{padding-top:0}.wb-risk-item:last-child{border-bottom:0;padding-bottom:0}.wb-risk-item p{margin-top:var(--gutter-xs)}.wb-picks{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:var(--gutter-md)}.wb-pick{padding:var(--gutter-md);border:1px solid var(--light-outline-variant);border-radius:var(--radius-default)}.wb-pick .wb-price{font-size:var(--mono-lg-size);line-height:var(--mono-lg-line)}.wb-pick-score{color:var(--light-primary);font-size:var(--mono-lg-size);font-weight:600}.wb-pick .wb-row{margin-top:var(--gutter-sm)}.wb-pick .wb-button{width:100%;margin-top:var(--gutter-md)}.wb-empty{padding:var(--gutter-xl);text-align:center;display:flex;flex-direction:column;align-items:center;gap:var(--gutter-md);color:var(--light-on-surface-variant)}.wb-empty h2{color:var(--light-on-surface)}.wb-empty-symbol{display:grid;place-items:center;width:48px;height:48px;border-radius:var(--radius-full);background:var(--light-surface-variant);color:var(--light-primary);font-size:var(--headline-lg-size)}.wb-table-wrap{overflow:auto}.wb-table{width:100%;border-collapse:collapse;white-space:nowrap;text-align:left}.wb-table th{background:var(--light-surface-container-low);font-size:var(--label-sm-size);line-height:var(--label-sm-line);font-weight:500;color:var(--light-on-surface-variant)}.wb-table th,.wb-table td{padding:12px 16px;border-bottom:1px solid var(--light-outline-variant)}.wb-table tbody tr:last-child td{border-bottom:0}.wb-table tbody tr:hover{background:var(--light-surface)}.wb-table td.numeric,.wb-table th.numeric{text-align:right}.wb-table .numeric{font-family:var(--font-mono);font-size:var(--mono-md-size);font-variant-numeric:tabular-nums}.wb-table td small{display:block;font-size:var(--body-sm-size);line-height:var(--body-sm-line);color:var(--light-on-surface-variant);margin-top:4px}.wb-table .clickable{cursor:pointer}.wb-table .selected{background:var(--light-surface-container-low)}.wb-table input[type=checkbox]{accent-color:var(--light-primary);width:16px;height:16px}.wb-input,.oh-control input,.oh-control select,.wb-global select{min-height:36px;min-width:0;border:1px solid var(--light-outline-variant);border-radius:var(--radius-sm);padding:8px 12px;background:var(--light-surface-container-lowest);color:var(--light-on-surface)}.wb-input[type=search]{width:260px;max-width:100%}.wb-input[type=date]{max-width:160px}.wb-controls{padding:var(--gutter-md) var(--gutter-lg);border-bottom:1px solid var(--light-outline-variant)}.wb-allocation{display:flex;width:100%;height:32px;overflow:hidden;border-radius:var(--radius-default);background:var(--light-surface-container)}.wb-allocation span{display:flex;align-items:center;justify-content:center;overflow:hidden;white-space:nowrap;font-family:var(--font-mono);font-size:var(--mono-sm-size)}.wb-allocation .slot-0{background:var(--light-primary);color:var(--light-on-primary)}.wb-allocation .slot-1{background:var(--light-primary-container);color:var(--light-on-primary)}.wb-allocation .slot-2{background:var(--light-secondary-container);color:var(--light-primary)}.wb-timeline{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:var(--gutter-lg)}.wb-timeline li{padding:var(--gutter-md);border-left:2px solid var(--light-primary);background:var(--light-surface-container-low)}.wb-timeline p{margin-top:var(--gutter-sm)}.wb-overlay{position:fixed;inset:0;z-index:1000;background:color-mix(in srgb,var(--light-inverse-surface) 48%,transparent);display:flex;align-items:center;justify-content:center;padding:var(--gutter-lg)}.wb-modal{width:min(640px,100%);max-height:calc(100dvh - 48px);overflow:auto;background:var(--light-surface-container-lowest);border:1px solid var(--light-outline-variant);border-radius:var(--radius-lg);box-shadow:0 8px 32px color-mix(in srgb,var(--light-inverse-surface) 16%,transparent);animation:wb-enter var(--duration-surface-enter) var(--easing-surface-enter)}.wb-modal.wide{width:min(1040px,100%)}.wb-modal.drawer{width:min(600px,100%);height:100dvh;max-height:100dvh;margin-left:auto;border-radius:var(--radius-lg) 0 0 var(--radius-lg)}.wb-overlay:has(.drawer){padding:0}.wb-modal-head{padding:var(--gutter-md) var(--gutter-lg);border-bottom:1px solid var(--light-outline-variant);position:sticky;top:0;background:var(--light-surface-container-lowest);z-index:1}.wb-modal-body{padding:var(--gutter-lg);display:flex;flex-direction:column;gap:var(--gutter-md)}.wb-order-stage{display:flex;gap:var(--gutter-md);flex-wrap:wrap;padding-bottom:var(--gutter-md);border-bottom:1px solid var(--light-outline-variant)}.wb-order-stage span{color:var(--light-on-surface-variant)}.wb-order-stage span.active{color:var(--light-primary);font-weight:600}.wb-review-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:var(--gutter-md)}.wb-review-grid dt{color:var(--light-on-surface-variant);font-size:var(--body-sm-size)}.wb-review-grid dd{margin:4px 0 0;overflow-wrap:anywhere}.wb-review-grid dl{margin:0;padding:12px;background:var(--light-surface-container-low);border-radius:var(--radius-default)}.wb-step{border:1px solid var(--light-outline-variant);border-radius:var(--radius-default);padding:12px 16px}.wb-step p{margin-top:var(--gutter-sm)}.wb-score-track{height:4px;border-radius:var(--radius-full);background:var(--light-surface-container);margin-top:var(--gutter-sm);overflow:hidden}.wb-score-track span{display:block;height:100%;background:var(--light-primary)}.wb-chart{width:100%;height:auto;display:block;background:var(--light-surface-container-lowest)}.wb-chart text{font-family:var(--font-mono);font-size:var(--mono-sm-size);fill:var(--light-on-surface-variant)}.wb-chart-grid{stroke:var(--light-outline-variant);stroke-width:1}.wb-chart-line{fill:none;stroke:var(--light-primary);stroke-width:2}.wb-chart-average{fill:none;stroke:var(--warning);stroke-width:1.5}.wb-chart-ma10{fill:none;stroke:var(--light-secondary);stroke-width:1.5}.wb-chart-ma20{fill:none;stroke:var(--light-tertiary);stroke-width:1.5}.wb-chart-up{stroke:var(--light-primary);fill:var(--light-surface-container-lowest)}.wb-chart-down{stroke:var(--light-primary);fill:var(--light-primary)}.wb-chart-gap{stroke:var(--light-outline);stroke-dasharray:4 4}.wb-pagination{padding:var(--gutter-md);display:flex;justify-content:flex-end;align-items:center;gap:var(--gutter-md)}.wb-settings{display:flex;flex-direction:column;gap:var(--gutter-lg);padding-bottom:var(--gutter-xl)}.wb-fields,.oh-fields{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:var(--gutter-md)}.oh-field{display:flex;flex-direction:column;gap:var(--gutter-sm);min-width:0}.oh-control{display:flex;align-items:center;gap:var(--gutter-sm);position:relative}.oh-control input,.oh-control select{width:100%}.oh-unit{position:absolute;right:12px;pointer-events:none;font-size:var(--mono-sm-size)}.oh-control:has(.oh-unit) input{padding-right:40px}.oh-switch{display:flex;align-items:center;gap:var(--gutter-sm);color:var(--light-on-surface-variant)}.oh-switch input{accent-color:var(--light-primary)}.oh-switch-track{display:none}.oh-control [aria-invalid=true]{border-color:var(--light-error)}.wb-savebar{position:sticky;bottom:0;padding:var(--gutter-md) var(--gutter-lg);background:var(--light-surface-container-lowest);border:1px solid var(--light-outline-variant);border-radius:var(--radius-md);z-index:10}.wb-footer{text-align:center;color:var(--light-on-surface-variant);font-size:var(--body-sm-size);line-height:var(--body-sm-line);padding:var(--gutter-md) 0}.wb-loading{padding:var(--gutter-md);color:var(--light-primary);background:var(--light-surface-container-low);border-radius:var(--radius-default)}.oh-shell{max-width:1220px;margin:auto;padding:var(--page-margin)}.oh-head{display:flex;justify-content:space-between;gap:var(--gutter-md);align-items:center;margin-bottom:var(--gutter-lg)}.oh-heading{display:flex;gap:var(--gutter-md);align-items:center}.oh-mark{width:48px;height:48px;color:var(--light-primary)}.oh-mark svg{width:100%;height:100%}.oh-empty,.oh-note{padding:var(--gutter-xl);color:var(--light-on-surface-variant)}.oh-eyebrow{font-family:var(--font-mono);font-size:var(--mono-sm-size);color:var(--light-primary)}\n@keyframes wb-enter{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:translateY(0)}}\n@container(max-width:1024px){.wb-two-column{grid-template-columns:1fr}.wb-picks{grid-template-columns:repeat(3,minmax(0,1fr))}.wb-global-status{max-width:100%;overflow-wrap:anywhere}.wb-main{gap:var(--gutter-md)}.wb-metric{padding:var(--gutter-md)}}\n@container(max-width:768px){.wb-metrics{grid-template-columns:repeat(2,minmax(0,1fr))}.wb-main{padding:var(--gutter-md)}.wb-global{padding:12px var(--gutter-md)}.wb-main-nav .wb-tabs{padding:0 var(--gutter-md)}.wb-picks,.wb-timeline,.wb-two-equal{grid-template-columns:1fr}.wb-task{align-items:start;flex-wrap:wrap}.wb-task>.wb-button{margin-left:48px}.wb-page-head h1,.oh-title{font-size:var(--display-md-mobile-size);line-height:var(--display-md-mobile-line)}.wb-card-body,.wb-card-head{padding:var(--gutter-md)}.wb-global-inner{align-items:start}.wb-fields,.oh-fields{grid-template-columns:1fr}.wb-modal-body{padding:var(--gutter-md)}.wb-workspace,.wb-global select{max-width:240px}.wb-table th,.wb-table td{padding:12px}.wb-savebar{padding:var(--gutter-md)}.wb-metric-value{font-size:var(--mono-lg-size)}.wb-page-head .wb-button{max-width:100%}}\n@media(prefers-reduced-motion:reduce){.oh-page *{animation:none!important;transition:none!important;scroll-behavior:auto!important}}\n.oh-page [hidden]{display:none!important}.oh-toggle{display:flex;align-items:center;justify-content:space-between;gap:var(--gutter-md);border:1px solid var(--light-outline-variant);border-radius:var(--radius-default);padding:12px 16px;font-size:var(--body-sm-size);line-height:var(--body-sm-line)}.oh-toggle-input{accent-color:var(--light-primary);width:16px;height:16px}.oh-control input[type=text]{font-family:var(--font-mono);font-variant-numeric:tabular-nums}\n@container(max-width:768px){.wb-today .wb-two-column>.wb-stack{display:contents}.wb-today .wb-two-column>.wb-stack>.wb-card:first-child{order:0}.wb-today .wb-two-column>.wb-stack>.wb-card:last-child{order:2}.wb-today .wb-two-column>.wb-card{order:1}}\n";
    // END STITCH STYLES

    const StyleTag = () => h("style", { "data-oh": "styles", dangerouslySetInnerHTML: { __html: CSS } });

    const PanelIcon = () =>
      h(
        "svg",
        { viewBox: "0 0 20 20", width: 18, height: 18, "aria-hidden": true, style: { display: "block" } },
        h("path", {
          d: "M12.4 2.6a6.6 6.6 0 1 0 4.2 10.9 7.8 7.8 0 0 1-4.2-10.9z",
          fill: "var(--dsw-alias-brand-primary)",
        }),
        h("path", {
          d: "M4.2 15.4v-2.8M7.4 15.4V10M10.6 15.4v-1.9",
          stroke: "var(--dsw-alias-state-success-primary)",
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
      "capital": "元", "maxPositionPct": "%", "cashBufferPct": "%", "params.pct_min": "%", "params.pct_max": "%",
      "params.turnover_min": "%", "params.turnover_max": "%", "params.mv_min": "亿", "params.mv_max": "亿",
      "params.amp_min": "%", "params.amp_max": "%", "params.s7_ratio": "%", "plan.takeProfitGapPct": "%", "plan.stopLossGapPct": "%",
    };
    function Control({ id, meta, value, disabled, onChange, t, invalid }) {
      const controlId = "oh-" + id;
      const props = { id: controlId, value, disabled, "aria-label": t(LABELS[id]), "aria-invalid": invalid || undefined,
        onChange: (event) => onChange(event.target.value) };
      const names = { cyb: "boardCyb", main: "boardMain", scb: "boardScb", all: "boardAll", tencent: "providerTencent", klineapi: "providerKlineapi" };
      const unit = UNITS[id];
      return h("div", { className: "oh-control" + (unit ? " has-unit" : "") },
        meta.kind === "select" ? h("select", props, meta.options.map((option) => h("option", { key: option, value: option }, t(names[option]))))
          : h("input", { ...props, type: meta.kind === "text" ? "text" : "number", min: meta.min, max: meta.max, step: meta.step,
              inputMode: meta.kind === "number" ? "decimal" : undefined, autoComplete: "off" }),
        unit ? h("span", { className: "oh-unit", "aria-hidden": true }, unit === "亿" ? t("unitBillion") : unit === "元" ? t("unitYuan") : unit) : null);
    }
    function Field({ id, meta, value, disabled, onChange, t, label, invalid }) {
      if (meta.kind === "boolean") return h("div", { className: "oh-toggle" },
        h("label", { htmlFor: "oh-" + id }, label ?? t(LABELS[id])),
        h("input", { id: "oh-" + id, className: "oh-toggle-input", type: "checkbox", role: "switch", checked: Boolean(value), disabled,
          "aria-label": t(LABELS[id]), onChange: (event) => onChange(event.target.checked) }));
      return h("div", { className: "oh-field" }, h("label", { htmlFor: "oh-" + id }, label ?? t(LABELS[id])),
        h(Control, { id, meta, value, disabled, onChange, t, invalid }));
    }
    function ConfigEditor({ form, t, compact, served, embedded }) {
      const snapshot = useSnapshot(form);
      // 首次渲染就用已就绪的快照建草稿，避免先闪一帧“读取配置”
      const [draft, setDraft] = React.useState(() =>
        snapshot.status === "ready" && snapshot.value !== undefined ? toDraft(snapshot.value) : null,
      );
      const [dirty, setDirty] = React.useState(false);
      const [busy, setBusy] = React.useState(false);
      const [note, setNote] = React.useState(null);
      const [baseRevision, setBaseRevision] = React.useState(snapshot.revision);

      React.useEffect(() => {
        if (snapshot.status !== "ready" || snapshot.value === undefined) return;
        if (dirty) return;
        setDraft(toDraft(snapshot.value));
        setBaseRevision(snapshot.revision);
      }, [snapshot.status, snapshot.value, snapshot.revision, dirty]);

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
      const update = (field) => (next) => {
        setDraft((current) => ({ ...current, [field]: next }));
        setDirty(true);
        setNote(null);
      };

      const collectOps = () => {
        const ops = [];
        for (const field of ALL_FIELDS) {
          const meta = FIELD_META[field];
          const raw = draft[field];
          const current = getPath(snapshot.value, field.split("."));
          let next;
          if (meta.kind === "boolean") {
            next = Boolean(raw);
          } else if (meta.kind === "select" || meta.kind === "text") {
            next = String(raw).trim();
            if (!next || (meta.options && !meta.options.includes(next))) return { error: field };
          } else {
            if (raw === "") return { error: field };
            next = Number(raw);
            if (!Number.isFinite(next) || (meta.min !== undefined && next < meta.min) || (meta.max !== undefined && next > meta.max) || (meta.integer && !Number.isInteger(next))) return { error: field };
          }
          if (!sameValue(next, current)) ops.push({ op: "set", path: field.split("."), value: next });
        }
        for (const prefix of ["pct", "turnover", "mv", "amp"]) {
          if (Number(draft["params." + prefix + "_min"]) > Number(draft["params." + prefix + "_max"])) return { error: prefix };
        }
        const validTime=(v)=>/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(v);
        for(const id of ["plan.entryWindow","plan.exitWindow"]){const pair=String(draft[id]).split("-");if(pair.length!==2||!pair.every(validTime)||pair[0]>=pair[1])return {error:id};}
        if(!validTime(draft["plan.forceExitTime"]))return {error:"plan.forceExitTime"};
        return { ops };
      };

      const save = async () => {
        if (snapshot.revision !== baseRevision) { setNote({ text: "保存冲突：参数已在其他窗口修改，请放弃修改后重新编辑。", kind: "err" }); return; }
        const collected = collectOps();
        if (collected.error) {
          setNote({ text: t("invalid") + "（" + (t(LABELS[collected.error]) || collected.error) + "）", kind: "err", field: collected.error });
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

      const field = (id) => h(Field, {key:id,id,meta:FIELD_META[id],value:draft[id],disabled:!writable||busy,onChange:update(id),t,invalid:note?.field===id});
      const groups = [
        {title:"01 选股条件",fields:["params.board","params.top_n","params.pct_min","params.pct_max","params.vr_min","params.turnover_min","params.turnover_max","params.mv_min","params.mv_max","params.amp_min","params.amp_max","params.buy_ratio_min","params.exclude_st"]},
        {title:"02 深度校验",fields:["params.s5_required","params.s6_required","params.s7_required","params.s8_required","params.s7_ratio"],hint:"第 5–8 步可设置为必须通过；缺少数据时该条件也会排除候选。"},
        {title:"03 资金与仓位",fields:["capital","topN","maxPositionPct","cashBufferPct"],hint:"修改策略资金不会重置已有模拟账户；实际可执行金额以账户现金、权益和持仓复核为准。"},
        {title:"04 交易纪律与费用",fields:["plan.entryWindow","plan.exitWindow","plan.forceExitTime","plan.takeProfitGapPct","plan.stopLossGapPct","plan.maxHoldDays","fees.commissionRate","fees.minCommission","fees.stampDutyRate","fees.transferFeeRate"],hint:"清仓和止盈止损仅作为纪律提示，所有卖出逐笔确认。"},
        {title:"05 行情接口",fields:["market.provider"],hint:t("marketKeyHint")},
      ];
      const changed = ALL_FIELDS.filter((id)=>!sameValue(draft[id],toDraft(snapshot.value)[id])).length;
      const {Card,Button}=WorkbenchUI;
      const content=h("div",{className:"wb-settings"},groups.map((group)=>h(Card,{key:group.title,title:group.title},h("div",{className:"wb-stack"},h("div",{className:"wb-fields"},group.fields.map(field)),group.hint?h("p",{className:"wb-small wb-muted"},group.hint):null))),
        h("footer",{className:"wb-savebar wb-between"},h("div",{role:"status","aria-live":"polite",className:note?.kind==="err"?"wb-notice error":"wb-small wb-muted"},note?.text??(!writable?t("readonlyHint"):dirty?"有未保存修改 · "+changed+" 项；切换页面保留草稿":"参数已同步")),h("div",{className:"wb-row"},h(Button,{disabled:!dirty||busy,onClick:discard},"放弃修改"),h(Button,{primary:true,disabled:!writable||busy||!dirty,onClick:save},busy?"保存中…":"保存设置"))));
      return embedded?content:h("div",{className:"oh-page"},h(StyleTag),h("div",{className:"oh-shell"},h("header",{className:"oh-head"},h("h1",null,"策略设置")),content));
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
      let generation = 0, controller = null, lastInput = null, mutation = false;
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
        if (mutation && !internal) return;
        const seq = ++generation; controller?.abort(); controller = new AbortController();
        const signal = controller.signal, changed = input?.sessionId !== lastInput?.sessionId; lastInput = input;
        if (!input?.sessionId) { publish({ status: "empty", records: [], selected: null, account: null, error: null, latestId: null, linkedOrders: [], warnings: [], failedCodes: [], positionQuotes: [] }); return; }
        publish({ status: "loading", error: null, ...(changed ? { selected: null, records: [], account: null, linkedOrders: [], failedCodes: [], positionQuotes: [], warnings: [] } : {}) });
        try {
          const value = await call("dashboard", { sessionId: input.sessionId, ...(recommendationId ? { recommendationId } : {}) }, signal);
          if (seq === generation) publish({ ...value, status: "ready", error: null });
        } catch (error) { if (!signal.aborted && seq === generation) publish({ status: "failed", error: error.message }); }
      };
      const mutate = async (method, args) => {
        if (mutation) throw new Error("操作正在处理中，请勿重复提交");
        if (!lastInput?.sessionId) throw new Error("请先选择工作会话");
        mutation = true; generation++; controller?.abort(); publish({ busy: true, error: null, action: method });
        const scopeId = lastInput.sessionId;
        try {
          const value = await call(method, { ...args, sessionId: scopeId });
          if (lastInput.sessionId === scopeId) {
            await load(lastInput, value.recommendationId ?? snapshot.selected?.record.id, true);
            if (method === "refreshPnl") publish({ failedCodes: value.failedCodes ?? [], positionQuotes: value.positionQuotes ?? [] });
            if (value.warnings?.length) publish({ warnings: value.warnings });
          }
          return value;
        } catch (error) { publish({ error: error.message }); throw error; }
        finally { mutation = false; publish({ busy: false, action: null }); }
      };
      return { getSnapshot: () => snapshot, subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); }, load,
        refresh() { return load(lastInput, snapshot.selected?.record.id); }, select(id) { return load(lastInput, id); }, latest() { return load(lastInput); },
        prepare(args) { return mutate("prepareOrder", args); }, review(orderId) { return mutate("reviewOrder", { orderId }); },
        confirm(orderId, confirmationToken) { return mutate("confirmOrder", { orderId, confirmationToken, userConfirmed: true }); },
        cancel(orderId) { return mutate("cancelOrder", { orderId }); }, refreshPnl() { return mutate("refreshPnl", {}); },
        generate() { return mutate("generateRecommendations", {}); },
        stockDetails(args) {
          if (!lastInput?.sessionId) return Promise.reject(new Error("请先选择工作区"));
          const selected = snapshot.selected, screen = selected?.screen;
          const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Shanghai" }).format(new Date());
          if (screen && args.recommendationId === selected.record.id && (selected.record.id !== snapshot.latestId || screen.tradeDate !== today)) {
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
/** Stitch component structures and live workbench. Bundled into the host's single-file client. */
function createWorkbench(React, services) {
  const h = React.createElement;
  const { useSnapshot, pickForm, configService, ConfigEditor, StyleTag } = services;
  const date = (value = new Date()) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Shanghai' }).format(new Date(value));
  const time = (value, full = true) => {
    if (!value) return '—';
    const raw = String(value);
    if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw + ' CST · 仅行情日期';
    if (/^\d{14}$/.test(raw)) return `${raw.slice(0,4)}-${raw.slice(4,6)}-${raw.slice(6,8)} ${raw.slice(8,10)}:${raw.slice(10,12)}:${raw.slice(12,14)} CST`;
    const instant = new Date(value);
    if (!Number.isFinite(instant.getTime())) return raw;
    return new Intl.DateTimeFormat('zh-CN', { timeZone: 'Asia/Shanghai', ...(full ? { year:'numeric',month:'2-digit',day:'2-digit' } : {}), hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23' }).format(instant) + ' CST';
  };
  const number = (v, digits = 2) => v == null || !Number.isFinite(Number(v)) ? '—' : Number(v).toLocaleString('zh-CN', { minimumFractionDigits:digits,maximumFractionDigits:digits });
  const money = (v) => v == null ? '—' : '¥' + number(v);
  const pct = (v) => v == null || !Number.isFinite(Number(v)) ? '—' : (Number(v)>0?'+':'') + number(v) + '%';
  const score = (p) => p.score ?? p.quant_score;
  const change = (p) => p.pct ?? p.pctChange;
  const mono = (v, props = {}) => h('span', {className:'wb-mono',...props},v);
  const pnl = (v, percent = false) => h('span', {className:'wb-mono ' + (v > 0 ? 'wb-rise' : v < 0 ? 'wb-fall' : '')}, percent ? pct(v) : number(v));
  const statusNames = {pending:'待确认',filled:'已成交',cancelled:'已取消',expired:'已过期'};
  const actionable = (o) => ['pending','expired'].includes(o.status);
  const sourceName = (id) => id === 'tencent' ? '腾讯财经' : id === 'klineapi' ? 'KLineAPI' : id || '尚无行情';
  function Button({ children, primary, quiet, icon, className = '', ...props }) {
    return h('button', {type:'button',className:'wb-button ' + (primary?'primary ':'') + (quiet?'quiet ':'') + (icon?'icon ':'') + className,...props},children);
  }
  function Badge({ children, tone = '' }) { return h('span', {className:'wb-badge '+tone},children); }
  function Notice({ children, tone = '', ...props }) { return h('div', {className:'wb-notice '+tone,role:tone==='error'?'alert':'status',...props},children); }
  function Card({ title, subtitle, action, children, className = '', body = true }) {
    return h('section',{className:'wb-card '+className},title||action?h('header',{className:'wb-card-head wb-between'},h('div',null,h('h2',null,title),subtitle?h('p',{className:'wb-small wb-muted'},subtitle):null),action):null,
      body?h('div',{className:'wb-card-body'},children):children);
  }
  function Tabs({ items, value, onChange, label = '页面导航' }) {
    return h('div',{className:'wb-tabs',role:'tablist','aria-label':label},items.map((item)=>h('button',{type:'button',key:item.id,className:'wb-tab',role:'tab','aria-selected':value===item.id,onClick:()=>onChange(item.id)},item.label,item.count?h(Badge,{tone:'warning'},mono(item.count)):null)));
  }
  function Table({ columns, rows, rowKey = (r)=>r.id??r.code, onRow, selected, empty = '暂无记录' }) {
    return h('div',{className:'wb-table-wrap'},h('table',{className:'wb-table'},h('thead',null,h('tr',null,columns.map((c)=>h('th',{key:c.key,scope:'col',className:c.numeric?'numeric':''},c.label)))),
      h('tbody',null,rows.length?rows.map((r,i)=>h('tr',{key:rowKey(r),className:(onRow?'clickable ':'')+(selected===rowKey(r)?'selected':''),tabIndex:onRow?0:undefined,'aria-label':onRow?'查看 '+(r.name||r.code||r.tradeDate):undefined,
        onClick:onRow?(event)=>{if(event.target.closest('button,input,a,select'))return;onRow(r);}:undefined,
        onKeyDown:onRow?(event)=>{if(event.target!==event.currentTarget)return;if(event.key==='Enter'||event.key===' '){event.preventDefault();onRow(r);}}:undefined},columns.map((c)=>h('td',{key:c.key,className:c.numeric?'numeric':''},c.render?c.render(r,i):r[c.key])))):
        h('tr',null,h('td',{colSpan:columns.length},h('div',{className:'wb-empty'},empty))))));
  }
  function Modal({ id, title, children, onClose, wide, drawer, locked }) {
    React.useEffect(()=>{
      const previous=document.activeElement, dialog=document.getElementById(id);
      dialog?.focus();
      const keydown=(event)=>{
        if(event.key==='Escape'&&!locked){event.stopPropagation();onClose();}
        if(event.key!=='Tab')return;
        const targets=[...(dialog?.querySelectorAll('button:not(:disabled),input:not(:disabled),select:not(:disabled),[tabindex="0"]')??[])];
        const first=targets[0],last=targets.at(-1);
        if(event.shiftKey&&(document.activeElement===first||document.activeElement===dialog)){event.preventDefault();last?.focus();}
        else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first?.focus();}
      };
      dialog?.addEventListener('keydown',keydown);
      return()=>{dialog?.removeEventListener('keydown',keydown);previous?.isConnected&&previous.focus();};
    },[id,locked]);
    return h('div',{className:'wb-overlay'},h('section',{id,role:'dialog','aria-modal':true,'aria-labelledby':id+'-title',tabIndex:-1,className:'wb-modal '+(wide?'wide ':'')+(drawer?'drawer':'')},
      h('header',{className:'wb-modal-head wb-between'},h('h2',{id:id+'-title'},title),h(Button,{icon:true,'aria-label':'关闭',disabled:locked,onClick:onClose},'×')),
      h('div',{className:'wb-modal-body'},children)));
  }
  function Empty({ title, description, action }) { return h('div',{className:'wb-empty'},h('span',{className:'wb-empty-symbol','aria-hidden':true},'◇'),h('h2',null,title),h('p',null,description),action); }
  function Metrics({ account }) {
    return h('div',{className:'wb-metrics'},[['总权益',money(account?.equity),'含当前持仓估值'],['可用现金',money(account?.cash),'待确认订单不冻结资金'],['当前浮动盈亏',number(account?.unrealizedPnl),'按最近一次有效估值',account?.unrealizedPnl],['累计已实现盈亏',number(account?.realizedPnl),'已扣除买卖费用',account?.realizedPnl]].map(([label,value,foot,amount])=>
      h(Card,{key:label,className:'wb-metric',body:false},h('span',{className:'wb-small wb-muted'},label),h('strong',{className:'wb-metric-value '+(amount>0?'wb-rise':amount<0?'wb-fall':'')},value),h('span',{className:'wb-small wb-muted'},foot))));
  }
  function Steps({ pick }) {
    const entries=Object.entries(pick.steps??{});
    const render=([key,s])=>h('section',{key,className:'wb-step'},
      h('div',{className:'wb-between'},h('h3',null,s.name),h('div',{className:'wb-row'},h(Badge,{tone:s.pass===true?'primary':s.pass===false?'warning':''},s.pass===true?'通过':s.pass===false?'未通过':'未评估'),mono(`${number(s.score,0)} / ${number(s.max,0)}`))),
      h('div',{className:'wb-score-track'},h('span',{style:{width:Math.min(100,Math.max(0,s.max>0?s.score/s.max*100:0))+'%'}})),h('p',{className:'wb-small wb-muted'},'实际值：',mono(s.value??'—'),' · ',s.desc));
    return h('div',{className:'wb-stack'},entries.length?h('div',{className:'wb-stack'},h('h3',null,'八步校验'),entries.filter(([key])=>key.startsWith('s')).map(render),h('h3',null,'额外加分项'),entries.filter(([key])=>!key.startsWith('s')).map(render)):h(Notice,{tone:'info'},'这份记录没有逐步评分数据'),
      h('p',{className:'wb-small wb-muted'},'总分用于策略排序，不表示上涨概率。'));
  }
  function Chart({ points, candles, label, gap = false }) {
    const valid=(points??[]).filter((p)=>Number.isFinite(p.y));
    if(!valid.length)return h(Empty,{title:'暂无图表数据',description:'等待有效行情或估值快照。'});
    const width=600,height=230,left=64,right=16,top=16,bottom=42;
    const ys=valid.flatMap((p)=>[p.y,p.avg,...(p.ma??[]),...(candles?[p.open,p.high,p.low]:[])].filter(Number.isFinite));
    let min=Math.min(...ys),max=Math.max(...ys);if(min===max){min-=1;max+=1;}const pad=(max-min)*.08;min-=pad;max+=pad;
    const xmin=Math.min(...valid.map((p)=>p.x)),xmax=Math.max(...valid.map((p)=>p.x));
    const x=(p)=>left+(p.x-xmin)/Math.max(1,xmax-xmin)*(width-left-right);
    const y=(v)=>top+(max-v)/(max-min)*(height-top-bottom);
    const segments=[];let segment=[];
    for(const p of valid){if(gap&&segment.length&&(date(p.x)!==date(segment.at(-1).x)||p.x-segment.at(-1).x>4*3600000)){segments.push(segment);segment=[];}segment.push(p);}if(segment.length)segments.push(segment);
    const path=(items,key)=>items.filter((p)=>Number.isFinite(key(p))).map((p,i)=>(i?'L':'M')+x(p).toFixed(2)+','+y(key(p)).toFixed(2)).join(' ');
    return h('svg',{viewBox:`0 0 ${width} ${height}`,className:'wb-chart',role:'img','aria-label':label},
      [0,1,2,3].map((i)=>{const v=min+(max-min)*i/3;return h('g',{key:'grid'+i},h('line',{x1:left,x2:width-right,y1:y(v),y2:y(v),className:'wb-chart-grid'}),h('text',{x:left-8,y:y(v)+4,textAnchor:'end'},number(v)));}),
      candles?valid.map((p,i)=>h('g',{key:'candle'+i,className:p.y>=p.open?'wb-chart-up':'wb-chart-down'},h('line',{x1:x(p),x2:x(p),y1:y(p.high),y2:y(p.low)}),h('rect',{x:x(p)-Math.max(1,Math.min(4,(width-left-right)/valid.length/3)),y:Math.min(y(p.open),y(p.y)),width:Math.max(2,Math.min(8,(width-left-right)/valid.length*.6)),height:Math.max(1,Math.abs(y(p.open)-y(p.y)))}))):
        segments.map((items,i)=>h('path',{key:'line'+i,d:path(items,(p)=>p.y),className:'wb-chart-line'})),
      [0,1,2].map((i)=>h('path',{key:'ma'+i,d:path(valid,(p)=>candles?p.ma?.[i]:i===0?p.avg:undefined),className:i===0?'wb-chart-average':i===1?'wb-chart-ma10':'wb-chart-ma20'})),
      gap?segments.slice(1).map((s,i)=>h('g',{key:'gap'+i},h('line',{x1:x(s[0]),x2:x(s[0]),y1:top,y2:height-bottom,className:'wb-chart-gap'}),h('text',{x:x(s[0])+4,y:top+14},'跨日 / 采样缺口'))):null,
      [valid[0],valid[Math.floor(valid.length/2)],valid.at(-1)].map((p,i)=>h('text',{key:'label'+i,x:x(p),y:height-12,textAnchor:i===0?'start':i===2?'end':'middle'},p.label)),
      valid.length===1?h('circle',{cx:x(valid[0]),cy:y(valid[0].y),r:3,fill:'var(--light-primary)'}):null);
  }
  function StockDrawer({ pick, recommendationId, data, onClose }) {
    const [detail,setDetail]=React.useState(null),[error,setError]=React.useState(null),[chartTab,setChartTab]=React.useState('minutes');
    React.useEffect(()=>{let cancelled=false;setDetail(null);setError(null);data.stockDetails({code:pick.code,recommendationId}).then((value)=>{if(!cancelled)setDetail(value);}).catch((e)=>{if(!cancelled)setError(e.message);});return()=>{cancelled=true;};},[pick.code,recommendationId,data]);
    const bars=(detail?.kline??[]).slice(-80);
    const candles=bars.map((b,i)=>({x:i,label:b.date,y:Number(b.close),open:Number(b.open),high:Number(b.high),low:Number(b.low),ma:[5,10,20].map((n)=>i+1<n?undefined:bars.slice(i+1-n,i+1).reduce((sum,v)=>sum+Number(v.close),0)/n)}));
    const points=(detail?.minutes?.points??[]).map((p,i)=>({x:i,label:p.time,y:Number(p.price),avg:p.avg==null?undefined:Number(p.avg)}));
    return h(Modal,{id:'wb-stock-detail',title:pick.name+' · '+pick.code,drawer:true,onClose},
      h('div',{className:'wb-between'},h('div',{className:'wb-row'},mono(money(pick.price)),pnl(change(pick),true)),h(Badge,{tone:'primary'},mono(number(score(pick),0)+' / 100'))),
      h('p',{className:'wb-small wb-muted'},'评分对应推荐快照；图表来源：'+sourceName(detail?.source)+' · '+(detail?.adjustment??'归档口径')),
      error?h(Notice,{tone:'error'},error):null,
      !detail&&!error?h('div',{className:'wb-loading',role:'status'},'正在读取个股图表…'):null,
      detail?h(React.Fragment??'div',null,
        h(Tabs,{items:[{id:'minutes',label:'分时与均价线'},{id:'kline',label:'日 K · MA5/10/20'}],value:chartTab,onChange:setChartTab,label:'个股图表'}),
        detail.historical&&!points.length&&!candles.length?h(Empty,{title:'未保存当时图表数据',description:'八步评分与建仓计划仍可查看。'}):h(Chart,{points:chartTab==='kline'?candles:points,candles:chartTab==='kline',label:chartTab==='kline'?'日 K 与 MA5/10/20':'分时价格与均价线'}),
        chartTab==='kline'?h('p',{className:'wb-small wb-muted'},'MA5：琥珀色 · MA10：灰绿色 · MA20：棕色；空心 / 实心区分开收盘价格。'):null,
        (detail.warnings??[]).map((w,i)=>h(Notice,{key:i},w))):null,
      h('h2',null,'八步评分与加分项'),h(Steps,{pick}),h(Notice,{tone:'info'},Object.values(pick.steps??{}).some((s)=>s.pass==null)?'存在未评估步骤，请核对数据缺口。':'当前批次各步骤评估状态如上。'));
  }
  function Compare({ picks, onClose }) {
    const fields=[['评分',(p)=>mono(number(score(p),0)+' / 100')],['价格',(p)=>mono(money(p.price))],['涨幅',(p)=>pnl(change(p),true)],['量比',(p)=>mono(number(p.vol_ratio??p.volumeRatio))],['换手率',(p)=>mono(number(p.turnover??p.turnoverRate)+'%')],['流通市值',(p)=>mono(number(p.float_mv/1e8)+' 亿')],['通过步骤',(p)=>mono((p.passed_count??'—')+' / 8')],['数据完整性',(p)=>Object.values(p.steps??{}).some((s)=>s.pass==null)?'存在未评估':'已评估']];
    const keys=[...new Set(picks.flatMap((p)=>Object.keys(p.steps??{})))];
    keys.forEach((key)=>fields.push([picks.find((p)=>p.steps?.[key])?.steps[key].name,(p)=>{const s=p.steps?.[key];return s?`${s.pass===true?'通过':s.pass===false?'未通过':'未评估'} · ${s.score} / ${s.max}`:'未保存';}]));
    return h(Modal,{id:'wb-compare',title:'候选并排对比 · 同一推荐批次',wide:true,onClose},h(Table,{columns:[{key:'label',label:'比较项目'},...picks.map((p)=>({key:p.code,label:h('div',null,p.name,mono(p.code)),render:(row)=>row.render(p)}))],rows:fields.map(([label,render])=>({id:label,label,render}))}));
  }
  function OrderDialog({ draft, data, account, provider, onClose }) {
    const [shares,setShares]=React.useState(String(draft.shares??100)),[review,setReview]=React.useState(null),[error,setError]=React.useState(null),[busy,setBusy]=React.useState(false),[receipt,setReceipt]=React.useState(null),[now,setNow]=React.useState(Date.now());
    React.useEffect(()=>{const timer=setInterval(()=>setNow(Date.now()),1000);return()=>clearInterval(timer);},[]);
    const order=review?.order,side=order?.side??draft.side;
    const seconds=order?Math.max(0,Math.ceil((Date.parse(order.expiresAt)-now)/1000)):0;
    const expired=Boolean(order)&&(seconds===0||order.tradeDate!==date());
    const run=async(fn)=>{if(busy)return;setBusy(true);setError(null);try{await fn();}catch(e){setError(e.message);}finally{setBusy(false);}};
    const prepare=()=>run(async()=>{
      const count=Number(shares);
      if(!draft.orderId&&(!Number.isSafeInteger(count)||count<=0||count%100!==0))throw Error('股数须为 100 股整手，请输入正整数手数。');
      const value=draft.orderId||order?await data.review(draft.orderId??order.id):await data.prepare({code:draft.code,side,shares:count,...(side==='buy'?{recommendationId:draft.recommendationId}:{})});
      setReview(value);setNow(Date.now());
    });
    const confirm=()=>run(async()=>{if(expired)throw Error('报价已过期，请重新报价并复核。');const value=await data.confirm(order.id,review.confirmationToken);setReceipt(value.order??order);});
    const cancel=()=>run(async()=>{const id=order?.id??draft.orderId;if(id)await data.cancel(id);onClose();});
    const stock=order??draft;
    const rows=order?[['参考价格',money(order.price)],['股数',number(order.shares,0)+' 股'],['订单金额',money(order.amount)],['预计费用',money(order.fee)],['现金变化',money(order.cashChange)],['确认后现金',money(account.cash+order.cashChange)],['报价时间',time(order.quoteTime)],['报价截止',time(order.expiresAt)]]:[];
    return h(Modal,{id:'oh-sim-dialog',title:receipt?'模拟成交回执':order?'确认模拟'+(side==='buy'?'买入':'卖出'):'准备模拟'+(side==='buy'?'买入':'卖出'),onClose,locked:busy},
      h(Badge,{tone:'account'},'模拟账户 · 逐笔确认'),h('div',{className:'wb-order-stage'},['输入股数','获取报价并复核','用户确认','成交回执'].map((label,i)=>h('span',{key:label,className:(receipt?i===3:order?i===2:i===0)?'active':''},mono(String(i+1).padStart(2,'0')),' ',label))),
      h('div',{className:'wb-between'},h('h2',null,stock.name),mono(stock.code),h(Badge,{tone:'primary'},side==='buy'?'模拟买入':'模拟卖出')),
      receipt?h('div',{className:'wb-stack'},h(Notice,{tone:'info'},'已完成模拟成交，账户与持仓已同步。'),h('div',{className:'wb-review-grid'},[['成交编号',receipt.fillId??receipt.id],['成交时间',time(receipt.confirmedAt)],['成交价格',money(receipt.price)],['成交股数',number(receipt.shares,0)+' 股'],['费用',money(receipt.fee)],['现金变化',money(receipt.cashChange)]].map(([label,value])=>h('dl',{key:label},h('dt',null,label),h('dd',{className:'wb-mono'},value)))),h(Button,{primary:true,onClick:onClose},'完成')):
        h('div',{className:'wb-stack'},
          !order?h('div',{className:'oh-field'},h('label',{htmlFor:'oh-order-shares'},'模拟股数 · 100 股整手'),h('input',{id:'oh-order-shares',className:'wb-input wb-mono',type:'number',min:100,step:100,value:shares,disabled:busy||Boolean(draft.orderId),onChange:(e)=>setShares(e.target.value)}),h('p',{className:'wb-small wb-muted'},draft.orderId?'原订单股数固定，重新报价后复核。':'准备订单不会扣款或增加持仓。')):null,
          order?h('div',{className:'wb-review-grid'},rows.map(([label,value])=>h('dl',{key:label},h('dt',null,label),h('dd',{className:'wb-mono'},value)))):null,
          order?h(Notice,{tone:expired?'':'info'},expired?'报价已过期或跨日，请重新报价并复核。':h('span',null,'报价剩余 ',mono(`${String(Math.floor(seconds/60)).padStart(2,'0')}:${String(seconds%60).padStart(2,'0')}`),' · 来源：',sourceName(review.source??provider))):null,
          h('p',{className:'wb-small wb-muted'},'按参考报价即时模拟成交；费用和现金以本次复核为准。止盈、止损与清仓时间仅作纪律提示。'),
          error?h(Notice,{tone:'error'},error):null,
          h('div',{className:'wb-between'},h(Button,{disabled:busy,onClick:cancel},order||draft.orderId?'取消该订单':'取消'),h('div',{className:'wb-row'},order?h(Button,{disabled:busy,onClick:prepare},'重新报价并复核'):null,h(Button,{primary:true,disabled:busy||Boolean(order&&expired),onClick:order?confirm:prepare},busy?'处理中…':order?'确认模拟'+(side==='buy'?'买入':'卖出'):'获取报价并复核')))));
  }
  function ReceiptDrawer({ order, data, onClose }) {
    const [detail,setDetail]=React.useState(null),[error,setError]=React.useState(null);
    React.useEffect(()=>{let cancelled=false;data.orderDetails(order.id).then((v)=>{if(!cancelled)setDetail(v);}).catch((e)=>{if(!cancelled)setError(e.message);});return()=>{cancelled=true;};},[order.id,data]);
    const names={prepared:'准备订单',reviewed:'重新报价',cancelled:'用户取消',user_confirmed:'用户确认成交'};
    return h(Modal,{id:'wb-order-detail',title:'模拟订单详情 · '+order.name,drawer:true,onClose},h(Badge,{tone:actionable(order)?'warning':'primary'},statusNames[order.status]),
      h('div',{className:'wb-review-grid'},[['股票',order.code],['方向',order.side==='buy'?'模拟买入':'模拟卖出'],['股数',number(order.shares,0)],['参考价格',money(order.price)],['费用',money(order.fee)],['现金变化',money(order.cashChange)],['报价时间',time(order.quoteTime)],['订单编号',order.id]].map(([label,value])=>h('dl',{key:label},h('dt',null,label),h('dd',{className:'wb-mono'},value)))),
      error?h(Notice,{tone:'error'},error):null,!detail&&!error?h('div',{className:'wb-loading'},'读取成交回执…'):null,
      detail?.fill?h(Notice,{tone:'info'},'成交编号：'+detail.fill.id+' · '+time(detail.fill.filledAt)):null,
      h('h2',null,'订单状态记录'),(detail?.events??[]).map((e,i)=>h('div',{key:i,className:'wb-step'},h('h3',null,names[e.event]??e.event),h('p',{className:'wb-small wb-mono wb-muted'},time(e.createdAt)))));
  }
  const stockCell=(p)=>h('div',null,h('strong',null,p.name||p.code),h('small',{className:'wb-mono'},p.code));
  function Picks({ picks, plan, canTrade, onOrder, onDetail, busy }) {
    const allocations=new Map((plan?.allocation??[]).map((a)=>[a.code,a]));
    if(!picks.length)return h(Empty,{title:'本轮保持空仓',description:'没有股票通过当前筛选条件，空仓也是策略结果。'});
    return h('div',{className:'wb-picks'},picks.map((p)=>{const allocation=allocations.get(p.code);return h('article',{key:p.code,className:'wb-pick'},
      h('div',{className:'wb-between'},h('div',null,h('h3',null,p.name),h('span',{className:'wb-mono wb-small wb-muted'},p.code)),mono(number(score(p),0),{className:'wb-mono wb-pick-score'})),
      h('div',{className:'wb-row'},mono(money(p.price),{className:'wb-mono wb-price'}),pnl(change(p),true)),
      h('div',{className:'wb-row wb-small wb-muted'},'量比 ',mono(number(p.vol_ratio??p.volumeRatio)),' · 通过 ',mono((p.passed_count??'—')+'/8')),
      h('div',{className:'wb-row wb-small'},'计划股数 ',mono(allocation?number(allocation.shares,0):'未分配')),
      h(Button,{quiet:true,onClick:()=>onDetail(p)},'查看八步评分'),h(Button,{primary:true,disabled:busy||!canTrade,onClick:()=>onOrder({code:p.code,name:p.name,side:'buy',shares:allocation?.shares??100})},'准备模拟买入'));}));
  }
  function RiskRail({ screen, plan, account, config, failedCodes }) {
    const buffer=account?.equity>0?account.cash/account.equity*100:null;
    const warningList=[...(screen?.warnings??[]),...(screen?.dataGaps??[])];
    const rules=config.plan??{};
    return h(Card,{title:'风险与纪律提示'},h('div',{className:'wb-stack'},
      h('div',null,h(Badge,{tone:'warning'},'纪律提示 · 手动确认执行'),h('p',{className:'wb-small wb-muted'},'清仓与止盈止损不会自动下单。')),
      h('div',{className:'wb-risk-item'},h('h3',null,'现金缓冲'),h('p',{className:'wb-small wb-muted'},'实际 ',mono(buffer==null?'—':number(buffer)+'%'),' · 最低要求 ',mono(number(config.cashBufferPct??20,0)+'%')),buffer!=null&&buffer<(config.cashBufferPct??20)?h(Badge,{tone:'warning'},'低于现金缓冲要求'):null),
      h('div',{className:'wb-risk-item'},h('h3',null,'仓位纪律'),h('p',{className:'wb-small wb-muted'},'单票上限 ',mono(number(config.maxPositionPct??35,0)+'%'),' · 最多 ',mono(config.topN??3),' 只 · 不补仓')),
      h('div',{className:'wb-risk-item'},h('h3',null,'次日退出'),h('p',{className:'wb-small wb-muted'},'卖出窗口 ',mono(rules.exitWindow??'09:30-10:00'),'；',mono(rules.forceExitTime??'10:00'),' 前清仓。'),h('p',{className:'wb-small wb-muted'},'开盘涨幅 ≥ ',mono((rules.takeProfitGapPct??3)+'%'),' 止盈；≤ ',mono('-'+(rules.stopLossGapPct??2)+'%'),' 止损。')),
      failedCodes?.length?h(Notice,null,'估值更新失败：'+failedCodes.join('、')+'，保留上次快照。'):null,
      warningList.length?h('div',{className:'wb-risk-item'},h('h3',null,'行情与数据缺口'),warningList.slice(0,4).map((w,i)=>h('p',{className:'wb-small wb-muted',key:i},typeof w==='string'?w:JSON.stringify(w))),warningList.length>4?h('p',{className:'wb-small'},'其余 '+(warningList.length-4)+' 项在尾盘选股查看。'):null):h('div',{className:'wb-risk-item'},h('h3',null,'行情状态'),h('p',{className:'wb-small wb-muted'},screen?'请按实际行情日期核对本轮推荐。':'尚未生成本轮推荐。'))));
  }
  function Today({ state, config, stage, onStage, navigate, generate, onOrder, onDetail, canTrade }) {
    const account=state.account,screen=state.selected?.screen,plan=state.selected?.plan;
    const sells=(account?.positions??[]).filter((p)=>p.availableShares>=100),pending=(account?.orders??[]).filter(actionable);
    const tasks=[{id:'sell',title:sells.length?`${sells.length} 只持仓可卖`:'核对次日持仓',description:sells.length?'检查开盘表现与清仓纪律，逐只确认模拟卖出。':'当前没有可卖持仓，买入当日遵循 T+1。',label:'查看持仓',action:()=>navigate('positions')},
      {id:'order',title:`${pending.length} 笔订单待复核`,description:'核对价格与费用后确认，过期订单需重新报价。',label:'复核订单',action:()=>navigate('positions','orders')},
      {id:'scan',title:'生成本轮尾盘推荐',description:screen?`最近批次：${screen.tradeDate}，共 ${screen.top.length} 只候选。`:'扫描配置板块，核对八步评分与数据完整性。',label:'生成最新推荐',action:generate},
      {id:'review',title:'回看交易与盈亏',description:'查看推荐批次、成交费用和持仓估值快照。',label:'查看复盘',action:()=>navigate('history')}];
    const sequence=stage==='execute'?['sell','order','scan','review']:stage==='review'?['review','order','sell','scan']:['scan','order','sell','review'];
    return h('div',{className:'wb-stack wb-today'},h(Metrics,{account}),h('div',{className:'wb-between'},h('div',null,h('h2',null,'交易阶段焦点'),h('p',{className:'wb-small wb-muted'},'根据当前任务安排操作，所有交易逐笔确认。')),h('div',{className:'wb-stage',role:'tablist','aria-label':'交易阶段'},[['prepare','尾盘准备'],['execute','次日执行'],['review','盘后复盘']].map(([id,label])=>h('button',{key:id,type:'button',role:'tab','aria-selected':stage===id,onClick:()=>onStage(id)},label)))),
      h('div',{className:'wb-two-column'},h('div',{className:'wb-stack'},h(Card,{title:'今日任务',action:h(Badge,{tone:'primary'},'按阶段排序')},sequence.map((id,i)=>{const task=tasks.find((t)=>t.id===id);return h('article',{className:'wb-task',key:id},h('div',{className:'wb-task-copy'},h('span',{className:'wb-task-number'},String(i+1).padStart(2,'0')),h('div',null,h('h3',null,task.title),h('p',{className:'wb-small wb-muted'},task.description))),h(Button,{primary:i===0,disabled:state.busy,onClick:task.action},task.label));})),
        h(Card,{title:'Top 3 推荐摘要',subtitle:'按八步评分排序 · 价格为筛选时的快照',action:h(Button,{quiet:true,onClick:()=>navigate('screen')},'全部候选')},screen?h(Picks,{picks:screen.top.slice(0,3),plan,canTrade,onOrder,onDetail,busy:state.busy}):h(Empty,{title:'尚无推荐记录',description:'生成最新推荐后，查看评分与建仓计划。',action:h(Button,{primary:true,disabled:state.busy,onClick:generate},'生成最新推荐')}))),
        h(RiskRail,{screen,plan,account,config,failedCodes:state.failedCodes})));
  }
  function Screener({ state, generate, canTrade, onOrder, onDetail }) {
    const [query,setQuery]=React.useState(''),[onlyPlan,setOnlyPlan]=React.useState(false),[selected,setSelected]=React.useState([]),[compare,setCompare]=React.useState(false),[sort,setSort]=React.useState('rank');
    const screen=state.selected?.screen,plan=state.selected?.plan,top=screen?.top??[];
    const planCodes=new Set((plan?.allocation??[]).map((a)=>a.code));
    React.useEffect(()=>{setSelected([]);setCompare(false);},[state.selected?.record.id]);
    const picks=top.filter((p)=>(!onlyPlan||planCodes.has(p.code))&&(!query||p.code.includes(query)||p.name?.includes(query))).sort((a,b)=>sort==='score'?score(b)-score(a):sort==='pct'?change(b)-change(a):(a.rank??0)-(b.rank??0));
    const checked=top.filter((p)=>selected.includes(p.code));
    const toggle=(code)=>setSelected((old)=>old.includes(code)?old.filter((c)=>c!==code):old.length<3?[...old,code]:old);
    const columns=[{key:'select',label:'对比',render:(p)=>h('input',{type:'checkbox','aria-label':'对比 '+p.name,checked:selected.includes(p.code),disabled:!selected.includes(p.code)&&selected.length>=3,onChange:()=>toggle(p.code)})},{key:'rank',label:'排名',numeric:true},{key:'name',label:'股票',render:stockCell},{key:'price',label:'快照价格',numeric:true,render:(p)=>money(p.price)},{key:'pct',label:'涨幅',numeric:true,render:(p)=>pnl(change(p),true)},{key:'score',label:'评分',numeric:true,render:(p)=>number(score(p),0)},
      {key:'passed',label:'通过步骤',numeric:true,render:(p)=>(p.passed_count??'—')+'/8'},{key:'vr',label:'量比',numeric:true,render:(p)=>number(p.vol_ratio??p.volumeRatio)},{key:'turn',label:'换手率',numeric:true,render:(p)=>number(p.turnover??p.turnoverRate)+'%'},{key:'mv',label:'流通市值',numeric:true,render:(p)=>number(p.float_mv/1e8)+' 亿'},
      {key:'data',label:'数据状态',render:(p)=>h(Badge,{tone:Object.values(p.steps??{}).some((s)=>s.pass==null)?'warning':'primary'},Object.values(p.steps??{}).some((s)=>s.pass==null)?'存在未评估':'已评估')},
      {key:'action',label:'操作',render:(p)=>h(Button,{quiet:true,disabled:state.busy||!canTrade,onClick:()=>onOrder({code:p.code,name:p.name,side:'buy',shares:plan?.allocation?.find((a)=>a.code===p.code)?.shares??100})},'准备模拟买入')}];
    return h('div',{className:'wb-stack'},h('div',{className:'wb-metrics'},[['扫描股票',screen?.total],['筛选通过',screen?.accepted??screen?.stats?.kept],['候选榜',top.length],['计划标的',plan?.allocation?.length]].map(([label,value])=>h(Card,{key:label,className:'wb-metric',body:false},h('span',{className:'wb-small wb-muted'},label),h('strong',{className:'wb-metric-value'},number(value,0))))),
      state.busy?h('div',{className:'wb-loading',role:'status'},'操作处理中，扫描完成后会刷新推荐与计划…'):null,
      h(Card,{title:'候选榜',subtitle:screen?`${screen.tradeDate} · ${sourceName(screen.source)} · ${time(screen.generatedAt)}`:'默认候选数量 10 只，按策略配置生成。',action:h(Button,{primary:true,disabled:state.busy,onClick:generate},state.busy?'处理中…':'生成最新推荐'),body:false},
        h('div',{className:'wb-controls wb-between'},h('div',{className:'wb-row'},h('input',{id:'wb-candidate-search',type:'search',className:'wb-input',placeholder:'搜索股票名称 / 代码','aria-label':'搜索股票名称或代码',value:query,onChange:(e)=>setQuery(e.target.value)}),h('label',{className:'wb-row wb-small'},h('input',{type:'checkbox',checked:onlyPlan,onChange:(e)=>setOnlyPlan(e.target.checked)}),'仅计划标的'),h('select',{className:'wb-input','aria-label':'候选排序',value:sort,onChange:(e)=>setSort(e.target.value)},h('option',{value:'rank'},'排名排序'),h('option',{value:'score'},'评分降序'),h('option',{value:'pct'},'涨幅降序'))),h(Button,{disabled:checked.length<2,onClick:()=>setCompare(true)},'对比已选 ',mono(checked.length+'/3'))),
        h(Table,{columns,rows:picks,onRow:onDetail,empty:!screen?'尚未生成推荐':top.length?'没有匹配的候选':'本轮保持空仓'})),
      screen?.dataGaps?.length?h(Card,{title:'数据完整性'},screen.dataGaps.map((w,i)=>h('p',{key:i,className:'wb-small wb-muted'},typeof w==='string'?w:JSON.stringify(w)))):null,
      compare?h(Compare,{picks:checked,onClose:()=>setCompare(false)}):null);
  }
  function BuildPlan({ state, config, canTrade, onOrder }) {
    const plan=state.selected?.plan,account=state.account;
    if(!plan)return h(Card,null,h(Empty,{title:'暂无对应建仓计划',description:'生成最新推荐会同时创建本轮建仓计划；历史批次可能未归档计划。'}));
    const allocation=plan.allocation??[],planRules=state.selected?.screen?.paramsForPlan?.plan??config.plan;
    const unavailable=(a)=>{if(account.positions.some((p)=>p.code===a.code))return '已持有，不补仓';if(account.positions.length>=config.topN)return '已达持股数量上限';if(a.cost+a.estimatedBuyFee>account.cash-account.equity*config.cashBufferPct/100)return '现金不足或突破缓冲';if(a.cost>account.equity*config.maxPositionPct/100)return '超过实际单票上限';return '下单时再次复核';};
    return h('div',{className:'wb-stack'},h('div',{className:'wb-two-equal'},h(Card,{title:'策略测算计划',subtitle:'使用本次推荐归档的策略资金'},h('div',{className:'wb-review-grid'},[['策略资金',money(plan.capital)],['计划投入',money(plan.deployed)],['预计费用',money(plan.deployedFees)],['计划剩余现金',money(plan.cashLeft)]].map(([label,value])=>h('dl',{key:label},h('dt',null,label),h('dd',{className:'wb-mono'},value))))),
      h(Card,{title:'模拟账户实际可执行状态',subtitle:'订单按当前账户现金、权益与持仓复核'},h('div',{className:'wb-review-grid'},[['实际现金',money(account.cash)],['当前权益',money(account.equity)],['已有持仓',number(account.positions.length,0)+' 只'],['现金缓冲要求',number(config.cashBufferPct,0)+'%']].map(([label,value])=>h('dl',{key:label},h('dt',null,label),h('dd',{className:'wb-mono'},value)))))),
      h(Card,{title:'资金分配',subtitle:'股数按 100 股整手测算，预算包含买入费用'},h('div',{className:'wb-stack'},h('div',{className:'wb-allocation','aria-label':'计划资金分配'},allocation.map((a,i)=>h('span',{key:a.code,className:'slot-'+(i%3),style:{width:a.weightPct+'%'},title:a.name+' '+number(a.weightPct)+'%'},a.name+' '+number(a.weightPct,0)+'%')),h('span',{style:{flex:1}},'现金与费用')),h('div',{className:'wb-row wb-small'},allocation.map((a)=>h('span',{key:a.code},a.name+' ',mono(number(a.weightPct)+'%'))),'现金 ',mono(money(plan.cashLeft))))),
      h(Card,{title:'建仓明细',body:false},h(Table,{columns:[{key:'name',label:'股票',render:stockCell},{key:'price',label:'参考价格',numeric:true,render:(a)=>money(a.price)},{key:'shares',label:'计划股数',numeric:true,render:(a)=>number(a.shares,0)},{key:'cost',label:'买入金额',numeric:true,render:(a)=>money(a.cost)},{key:'fees',label:'预计费用',numeric:true,render:(a)=>money(a.estimatedBuyFee)},{key:'weight',label:'资金占比',numeric:true,render:(a)=>number(a.weightPct)+'%'},{key:'state',label:'实际账户核对',render:unavailable},{key:'action',label:'操作',render:(a)=>h(Button,{primary:true,disabled:state.busy||!canTrade,onClick:()=>onOrder({code:a.code,name:a.name,side:'buy',shares:a.shares})},'准备模拟买入')}],rows:allocation,empty:'本轮没有满足整手约束的标的'}),
        plan.skipped?.length?h('div',{className:'wb-card-body'},h('h3',null,'跳过原因'),plan.skipped.map((p)=>h('p',{className:'wb-small wb-muted',key:p.code},p.name+' '+p.code+'：'+p.reason))):null),
      h(Card,{title:'交易纪律时间轴'},h('ol',{className:'wb-timeline'},[['T 日尾盘',planRules.entryWindow,'分批买入，保留现金缓冲；买入后不补仓。'],['T+1 次日',planRules.exitWindow,'开盘止盈 +'+planRules.takeProfitGapPct+'%，止损 -'+planRules.stopLossGapPct+'%。'],['清仓纪律',planRules.forceExitTime,'最多持有 '+planRules.maxHoldDays+' 个交易日，逐笔确认模拟卖出。']].map(([label,when,description])=>h('li',{key:label},h('h3',null,label),mono(when),h('p',{className:'wb-small wb-muted'},description))))));
  }
  function Positions({ state, config, data, tab, setTab, onOrder, onReceipt }) {
    const [filter,setFilter]=React.useState('all');
    const account=state.account,positions=account.positions??[],orders=account.orders??[];
    const market=new Map((state.positionQuotes??[]).map((p)=>[p.code,p]));
    const failed=new Set(state.failedCodes??[]);
    const act=async(fn)=>{try{await fn();}catch{/* data adapter publishes actionable errors */}};
    const opening=(p)=>market.get(p.code)?.quoteTime===p.quoteTime?market.get(p.code)?.openPct:null;
    const discipline=(p)=>{
      const open=opening(p);
      if(p.availableShares<100)return 'T+1 不可卖';
      if(open!=null&&open>=config.plan.takeProfitGapPct)return '开盘止盈条件达标';
      if(open!=null&&open<=-config.plan.stopLossGapPct)return '开盘止损条件达标';
      return config.plan.forceExitTime+' 清仓纪律';
    };
    return h('div',{className:'wb-stack'},h(Metrics,{account}),h('div',{className:'wb-between'},h(Tabs,{items:[{id:'holdings',label:'当前持仓'},{id:'orders',label:'模拟订单',count:orders.filter(actionable).length}],value:tab,onChange:setTab,label:'持仓与订单'}),h(Button,{disabled:state.busy,onClick:()=>act(()=>data.refreshPnl())},state.busy?'更新中…':'更新估值')),
      h(Notice,{tone:'info'},'开盘涨跌幅按昨收计算，持仓浮盈亏按含费用成本计算。10:00 清仓和止盈止损仅作纪律提示，卖出需要用户逐笔确认。'),
      failed.size?h(Notice,null,'部分估值更新失败：'+[...failed].join('、')+'，对应股票保留上次快照。'):null,
      tab==='holdings'?h(Card,{title:'当前模拟持仓',body:false},h(Table,{rows:positions,columns:[{key:'name',label:'股票',render:stockCell},{key:'shares',label:'持仓股数',numeric:true,render:(p)=>number(p.shares,0)},{key:'available',label:'可卖股数',numeric:true,render:(p)=>h('div',null,number(p.availableShares,0),p.availableShares<p.shares?h('small',null,'买入当日 T+1 不可卖'):null)},
        {key:'cost',label:'含费用成本价',numeric:true,render:(p)=>money(p.averageCost)},{key:'price',label:'估值价格',numeric:true,render:(p)=>h('div',null,money(p.price),h('small',null,p.priceSource==='fill'?'成交价参考':time(p.quoteTime)),failed.has(p.code)?h(Badge,{tone:'warning'},'旧快照'):null)},
        {key:'opening',label:'开盘涨跌幅',numeric:true,render:(p)=>opening(p)==null?h('span',{className:'wb-small wb-muted'},'未取得 · 更新估值'):pnl(opening(p),true)},{key:'pnl',label:'持仓浮盈亏',numeric:true,render:(p)=>pnl(p.unrealizedPnl)},
        {key:'weight',label:'仓位',numeric:true,render:(p)=>number(account.equity>0?p.marketValue/account.equity*100:null)+'%'},{key:'discipline',label:'纪律提示',render:(p)=>h(Badge,{tone:'warning'},discipline(p))},
        {key:'action',label:'操作',render:(p)=>h(Button,{primary:true,disabled:state.busy||p.availableShares<100,onClick:()=>onOrder({code:p.code,name:p.name,side:'sell',shares:Math.floor(p.availableShares/100)*100})},'准备模拟卖出')}],empty:'当前没有模拟持仓'})):
      h(Card,{title:'模拟订单记录',subtitle:'待确认订单不冻结资金；过期后须重新报价',action:h('select',{className:'wb-input','aria-label':'订单状态筛选',value:filter,onChange:(e)=>setFilter(e.target.value)},h('option',{value:'all'},'全部状态'),Object.entries(statusNames).map(([id,label])=>h('option',{key:id,value:id},label))),body:false},
        h(Table,{rows:orders.filter((o)=>filter==='all'||o.status===filter),rowKey:(o)=>o.id,onRow:onReceipt,columns:[{key:'time',label:'时间',render:(o)=>mono(time(o.createdAt))},{key:'name',label:'股票',render:stockCell},{key:'side',label:'方向',render:(o)=>o.side==='buy'?'模拟买入':'模拟卖出'},{key:'shares',label:'股数',numeric:true,render:(o)=>number(o.shares,0)},{key:'price',label:'参考价格',numeric:true,render:(o)=>money(o.price)},{key:'fee',label:'费用',numeric:true,render:(o)=>money(o.fee)},
          {key:'status',label:'状态',render:(o)=>h(Badge,{tone:actionable(o)?'warning':o.status==='filled'?'primary':''},statusNames[o.status])},{key:'action',label:'操作',render:(o)=>actionable(o)?h('div',{className:'wb-row'},h(Button,{quiet:true,disabled:state.busy,onClick:()=>onOrder({orderId:o.id,code:o.code,name:o.name,side:o.side,shares:o.shares})},'重新报价 / 复核'),h(Button,{quiet:true,disabled:state.busy,onClick:()=>act(()=>data.cancel(o.id))},'取消订单')):h(Button,{quiet:true,onClick:()=>onReceipt(o)},'查看回执')}]})));
  }
  function History({ state, data, tab, setTab, onDetail, onReceipt }) {
    const [from,setFrom]=React.useState(''),[to,setTo]=React.useState(''),[page,setPage]=React.useState(0);
    const inRange=(day)=>(!from||day>=from)&&(!to||day<=to);
    const records=(state.records??[]).filter((r)=>inRange(r.tradeDate)),account=state.account,selected=state.selected;
    React.useEffect(()=>setPage(0),[from,to,tab]);
    const limit=10,pages=Math.max(1,Math.ceil(records.length/limit)),current=Math.min(page,pages-1);
    const valuations=[...(account.valuations??[])].filter((v)=>inRange(date(v.valuedAt))).sort((a,b)=>Date.parse(a.valuedAt)-Date.parse(b.valuedAt));
    const values=valuations.map((v)=>({x:Date.parse(v.valuedAt),y:v.equity,label:date(v.valuedAt).slice(5)+' '+new Intl.DateTimeFormat('zh-CN',{timeZone:'Asia/Shanghai',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date(v.valuedAt)),fullLabel:time(v.valuedAt)}));
    const pnlRows=(account.pnlRecords??[]).filter((p)=>inRange(p.tradeDate));
    const seen=new Set(),valuationRows=[];
    for(const v of [...valuations].reverse())for(const p of v.positions??[]){const key=JSON.stringify([p.code,p.shares,p.cost,p.price,p.quoteTime,p.unrealizedPnl]);if(seen.has(key))continue;seen.add(key);valuationRows.push({...p,id:key,snapshotTime:v.valuedAt});}
    const historical=selected&&selected.record.id!==state.latestId;
    return h('div',{className:'wb-stack'},h('div',{className:'wb-between'},h(Tabs,{items:[{id:'recommendations',label:'推荐历史'},{id:'pnl',label:'成交盈亏'},{id:'valuations',label:'估值历史'}],value:tab,onChange:setTab,label:'复盘与历史'}),
      h('div',{className:'wb-row'},h('label',{className:'wb-small'},'开始日期 ',h('input',{type:'date',id:'wb-history-from',className:'wb-input wb-mono',value:from,onChange:(e)=>setFrom(e.target.value)})),h('label',{className:'wb-small'},'结束日期 ',h('input',{type:'date',id:'wb-history-to',className:'wb-input wb-mono',value:to,onChange:(e)=>setTo(e.target.value)})))),
      from&&to&&from>to?h(Notice,{tone:'error'},'开始日期不能晚于结束日期。'):null,
      tab==='recommendations'?h('div',{className:'wb-stack'},h(Card,{title:'推荐批次',subtitle:'同一天多次扫描分别保存，空仓结果也保留',body:false},h(Table,{columns:[{key:'tradeDate',label:'行情日期',render:(r)=>mono(r.tradeDate)},{key:'batch',label:'生成时间 / 批次',render:(r)=>h('div',null,mono(time(r.generatedAt)),h('small',{className:'wb-mono'},r.id.slice(0,8)))},{key:'picks',label:'推荐股票',render:(r)=>r.picks?.length?r.picks.map((p)=>p.name).join('、'):'本轮保持空仓'},{key:'count',label:'候选数',numeric:true},{key:'source',label:'行情来源',render:(r)=>sourceName(r.source)},{key:'action',label:'操作',render:(r)=>h(Button,{quiet:true,onClick:()=>data.select(r.id)},r.id===selected?.record.id?'正在查看':'查看详情')}],rows:records.slice(current*limit,(current+1)*limit),onRow:(r)=>data.select(r.id),selected:selected?.record.id}),
        h('div',{className:'wb-pagination'},h(Button,{disabled:current===0,onClick:()=>setPage(current-1)},'上一页'),mono(`${current+1} / ${pages}`),h(Button,{disabled:current+1>=pages,onClick:()=>setPage(current+1)},'下一页'))),
        selected?h(Card,{title:(historical?'历史':'当前')+'批次详情',subtitle:selected.screen.tradeDate+' · '+time(selected.screen.generatedAt)},h('div',{className:'wb-stack'},h(Table,{columns:[{key:'name',label:'股票',render:stockCell},{key:'price',label:'当时价格',numeric:true,render:(p)=>money(p.price)},{key:'score',label:'评分',numeric:true,render:(p)=>number(score(p),0)},{key:'action',label:'操作',render:(p)=>h(Button,{quiet:true,onClick:()=>onDetail(p)},'查看八步评分')}],rows:selected.screen.top,empty:'本轮保持空仓'}),
          h('h3',null,'当次建仓计划'),selected.plan?h('p',{className:'wb-small'},'计划投入 ',mono(money(selected.plan.deployed)),' · ',selected.plan.allocation.map((a)=>a.name+' '+a.shares+'股').join('、')):h('p',{className:'wb-small wb-muted'},'该批次未归档建仓计划'),
          h('h3',null,'关联模拟订单与成交回执'),h(Table,{columns:[{key:'name',label:'股票',render:stockCell},{key:'side',label:'方向',render:(o)=>o.side==='buy'?'模拟买入':'模拟卖出'},{key:'status',label:'状态',render:(o)=>statusNames[o.status]},{key:'shares',label:'股数',numeric:true},{key:'action',label:'操作',render:(o)=>h(Button,{quiet:true,onClick:()=>onReceipt(o)},'查看订单详情')}],rows:state.linkedOrders??[],rowKey:(o)=>o.id,empty:'该批次没有关联模拟订单'}),h(Notice,{tone:'info'},'历史图形仅使用当时归档数据，缺失时显示“未保存当时图表数据”。'))):null):null,
      tab==='pnl'?h('div',{className:'wb-stack'},h('div',{className:'wb-metrics'},[['累计收益率',pct(account.returnPct),account.returnPct],['累计已实现收益',money(account.realizedPnl),account.realizedPnl],['累计总盈亏',money(account.totalPnl),account.totalPnl],['初始资金',money(account.initialCapital)]].map(([label,value,amount])=>h(Card,{key:label,className:'wb-metric',body:false},h('span',{className:'wb-small wb-muted'},label),h('strong',{className:'wb-metric-value '+(amount>0?'wb-rise':amount<0?'wb-fall':'')},value)))),
        h(Card,{title:'已实现成交盈亏',subtitle:'FIFO 配对，包含买入成本与卖出费用；列表为最近 100 条，累计统计来自完整账本',body:false},h(Table,{rows:pnlRows,columns:[{key:'date',label:'交易日期',render:(p)=>mono(p.tradeDate)},{key:'name',label:'股票',render:stockCell},{key:'shares',label:'配对股数',numeric:true,render:(p)=>number(p.shares,0)},{key:'cost',label:'含费用成本',numeric:true,render:(p)=>money(p.cost)},{key:'proceeds',label:'卖出金额',numeric:true,render:(p)=>money(p.proceeds)},{key:'fee',label:'卖出费用',numeric:true,render:(p)=>money(p.sellFee)},{key:'pnl',label:'已实现收益',numeric:true,render:(p)=>pnl(p.pnl)}],empty:'尚无已平仓模拟交易'}))):null,
      tab==='valuations'?h('div',{className:'wb-stack'},h(Card,{title:'账户估值快照曲线',subtitle:'按真实采样时间绘制；跨日缺口保留，不插值为每日收益'},h(Chart,{points:values,gap:true,label:'模拟账户估值快照曲线'}),h('p',{className:'wb-small wb-muted'},'最近 '+valuations.length+' 个有效快照；行情静止时不会重复保存。休市与未采样时间均为缺口。')),
        h(Card,{title:'逐只持仓估值历史',subtitle:'相同报价、股数与成本合并展示',body:false},h(Table,{rows:valuationRows,columns:[{key:'sample',label:'采样时间',render:(p)=>mono(time(p.snapshotTime))},{key:'name',label:'股票',render:stockCell},{key:'shares',label:'股数',numeric:true},{key:'price',label:'估值价格',numeric:true,render:(p)=>money(p.price)},{key:'quote',label:'行情时间',render:(p)=>mono(time(p.quoteTime))},{key:'pnl',label:'浮动盈亏',numeric:true,render:(p)=>pnl(p.unrealizedPnl)}],empty:'尚无持仓估值快照'}))):null);
  }
  function StrategyPage({ ctx, t, data }) {
    const fallback=React.useMemo(()=>({getSnapshot:()=>({ids:[],byId:{}}),subscribe:()=>()=>{}}),[]);
    const catalog=useSnapshot(ctx.sessions?.list??ctx.get('sessions')?.list??fallback),active=useSnapshot(ctx.uiSession?.adapter?.current??ctx.get('uiSession')?.adapter?.current??fallback);
    const form=pickForm(configService(ctx)).form;
    const configSnapshot=useSnapshot(form??fallback);
    const state=useSnapshot(data),config=configSnapshot.value??state.strategy??{};
    const [workspaceChoice,setWorkspaceChoice]=React.useState(null),[page,setPage]=React.useState('today'),[positionTab,setPositionTab]=React.useState('holdings'),[historyTab,setHistoryTab]=React.useState('recommendations'),[stageChoice,setStageChoice]=React.useState(null),[orderDraft,setOrderDraft]=React.useState(null),[detailPick,setDetailPick]=React.useState(null),[receipt,setReceipt]=React.useState(null),[visitedSettings,setVisitedSettings]=React.useState(false);
    const byDirectory=new Map();
    for(const id of catalog.ids??[]){const row=catalog.byId[id];if(!row?.cwd||row.origin==='subagent')continue;const key=row.cwd.replace(/\/+$/,'')||'/';const prior=byDirectory.get(key);if(!prior||id===active.key||row.retainedBy?.mainView)byDirectory.set(key,{...row,id,key});}
    const workspaces=[...byDirectory.values()];
    const current=workspaceChoice===null?(workspaces.find((r)=>r.id===active.key)??workspaces[0]):workspaces.find((r)=>r.key===workspaceChoice);
    React.useEffect(()=>{void data.load({sessionId:current?.id,cwd:current?.cwd,stateDir:config.stateDir});const timer=setInterval(()=>{void data.refresh();},30000);return()=>clearInterval(timer);},[current?.id,config.stateDir,data]);
    const screen=state.selected?.screen,selectedId=state.selected?.record.id;
    const historical=Boolean(screen)&&(selectedId!==state.latestId||screen.tradeDate!==date());
    const canTrade=Boolean(screen)&&!historical&&state.status==='ready';
    const stage=stageChoice??((state.account?.positions??[]).some((p)=>p.availableShares>=100)?'execute':'prepare');
    const navigate=(id,subtab)=>{setPage(id);if(id==='positions'&&subtab)setPositionTab(subtab);if(id==='history'&&subtab)setHistoryTab(subtab);if(id==='settings')setVisitedSettings(true);};
    const generate=async()=>{try{await data.generate();}catch{/* adapter publishes error */}};
    const openOrder=(draft)=>setOrderDraft({...draft,sessionId:current?.id,recommendationId:draft.side==='buy'?selectedId:undefined});
    const switchWorkspace=async(e)=>{if(state.busy||orderDraft)return;const chosen=workspaces.find((r)=>r.key===e.target.value);setWorkspaceChoice(chosen?.key??'');setStageChoice(null);setDetailPick(null);setReceipt(null);await data.load({sessionId:chosen?.id,cwd:chosen?.cwd,stateDir:config.stateDir});};
    const items=[['today','今日工作台'],['screen','尾盘选股'],['plan','建仓计划'],['positions','持仓与订单'],['history','复盘与历史'],['settings','策略设置']].map(([id,label])=>({id,label,count:id==='positions'?(state.account?.orders??[]).filter(actionable).length:undefined}));
    const headings={today:['今日工作台','尾盘筛选，次日执行。让每次决策与持仓纪律清晰可见。'],screen:['尾盘选股','按八步法筛选与排序，核对推荐理由和数据完整性。'],plan:['建仓计划','区分策略测算与实际账户，按整手数量准备模拟订单。'],positions:['持仓与订单','跟踪持仓与订单，核对开盘表现、可卖股数和交易纪律。'],history:['复盘与历史','回看每个推荐批次、模拟成交与估值快照。'],settings:['策略设置','调整选股与仓位规则，保存后供下一次策略调用使用。']};
    const marketTime=screen?.top?.reduce((latest,p)=>p.quote_time>latest?p.quote_time:latest,'')||screen?.tradeDate;
    const warnings=[...new Set([...(state.warnings??[]),...(screen?.warnings??[])])];
    return h('div',{className:'oh-page'},h(StyleTag),h('header',{className:'wb-global'},h('div',{className:'wb-global-inner'},h('div',{className:'wb-row'},h('label',{htmlFor:'oh-workspace',className:'wb-small wb-muted'},'工作区'),h('select',{id:'oh-workspace',className:'wb-workspace','aria-label':'工作区',value:current?.key??'',title:current?.cwd,disabled:state.busy||Boolean(orderDraft),onChange:switchWorkspace},h('option',{value:''},'请选择工作区'),workspaces.map((r)=>h('option',{key:r.key,value:r.key},r.cwd))),
      h('div',{className:'wb-global-status wb-row'},h('span',{className:'wb-dot '+(historical||warnings.length?'warn':''),'aria-hidden':true}),mono(marketTime?time(marketTime):'尚无行情'),h('span',{className:'wb-small'},sourceName(screen?screen.source??'来源未归档':config.market?.provider)),screen?.marketProvider==='tencent'?h('span',{className:'wb-small'},'· 前复权'):null)),h(Badge,{tone:'account'},'模拟账户 · 逐笔确认'))),
      h('nav',{className:'wb-main-nav','aria-label':'工作台主页面'},h(Tabs,{items,value:page,onChange:navigate,label:'六大主页面'})),
      h('main',{className:'wb-main'},h('header',{className:'wb-page-head wb-between'},h('div',null,h('h1',null,headings[page][0]),h('p',{className:'wb-muted'},headings[page][1])),page==='today'?h(Button,{primary:true,disabled:state.busy||!current,onClick:generate},'生成最新推荐'):null),
        historical?h(Notice,null,h('div',{className:'wb-between'},h('div',null,h(Badge,{tone:'warning'},'历史记录'),' ',mono(screen.tradeDate),' · ',selectedId===state.latestId?'最近批次行情属于往日':'正在查看历史推荐批次'),h(Button,{quiet:true,disabled:state.busy,onClick:()=>data.latest()},'返回最新'))):null,
        state.error?h(Notice,{tone:'error'},h('div',{className:'wb-between'},h('span',null,state.error),h(Button,{quiet:true,disabled:state.busy,onClick:()=>data.refresh()},'重试读取'))):null,
        warnings.length?h('details',{className:'wb-notice'},h('summary',null,'行情与业务提示（'+warnings.length+'）'),warnings.map((w,i)=>h('p',{key:i,className:'wb-small'},w))):null,
        !current&&page!=='settings'?h(Card,null,h(Empty,{title:'未选择工作区',description:'请在顶部选择工作区，读取对应的推荐记录与独立模拟账户。'})):null,
        current&&state.status==='loading'&&!state.account?h('div',{className:'wb-loading',role:'status'},'正在读取工作区数据…'):null,
        current&&state.account&&page==='today'?h(Today,{state,config,stage,onStage:setStageChoice,navigate,generate,onOrder:openOrder,onDetail:setDetailPick,canTrade}):null,
        current&&state.account&&page==='screen'?h(Screener,{key:current.id+'-'+selectedId,state,generate,canTrade,onOrder:openOrder,onDetail:setDetailPick}):null,
        current&&state.account&&page==='plan'?h(BuildPlan,{state,config,canTrade,onOrder:openOrder}):null,
        current&&state.account&&page==='positions'?h(Positions,{key:current.id,state,config,data,tab:positionTab,setTab:setPositionTab,onOrder:openOrder,onReceipt:setReceipt}):null,
        current&&state.account&&page==='history'?h(History,{key:current.id,state,data,tab:historyTab,setTab:setHistoryTab,onDetail:setDetailPick,onReceipt:setReceipt}):null,
        visitedSettings||page==='settings'?h('div',{hidden:page!=='settings'},form?h(ConfigEditor,{form,t,compact:true,served:pickForm(configService(ctx)).served,embedded:true}):h(Notice,{tone:'error'},'配置服务不可用，暂时无法读取或保存策略参数。')):null,
        h('footer',{className:'wb-footer'},'行情按实际日期标注 · 上海时区 CST · 模拟成交按参考报价计算 · 所有买卖逐笔确认')),
      orderDraft&&orderDraft.sessionId===current?.id?h(OrderDialog,{draft:orderDraft,data,account:state.account,provider:config.market?.provider,onClose:()=>setOrderDraft(null)}):null,
      detailPick?h(StockDrawer,{pick:detailPick,recommendationId:selectedId,data,onClose:()=>setDetailPick(null)}):null,
      receipt?h(ReceiptDrawer,{order:receipt,data,onClose:()=>setReceipt(null)}):null);
  }
  return { StrategyPage, Button, Card, Table, Tabs, Modal };
}

    const WorkbenchUI = createWorkbench(React, {useSnapshot,pickForm,configService,ConfigEditor,StyleTag});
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
      inject: ["slots", "locale", "configForms", "sessions", "uiSession", "connection"],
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
