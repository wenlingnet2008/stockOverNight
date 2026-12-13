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
  "generatePicks": "生成最新推荐"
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
  "generatePicks": "Generate latest picks"
};

    Object.assign(zh, {
      backtestTitle: "历史回测", backtestSubtitle: "回放尾盘决策，查看扣费后的资金变化。", backtestInput: "历史数据文件", backtestStart: "开始日期", backtestEnd: "结束日期",
      backtestCapital: "初始资金（元）", backtestTopN: "最多持股", backtestSignal: "选股时间", backtestSlippage: "双边滑点（基点）", backtestRun: "运行回测", backtestRunning: "正在回测…",
      backtestHint: "使用当前工作区的完整历史行情。腾讯历史日 K 可辅助准备数据，但不能单独还原尾盘快照与次日分时成交。",
      backtestRule: "默认14:50选股、下一分钟买入；次日开盘涨跌幅相对昨收判断，否则按配置清仓时间卖出。", backtestHistory: "回测记录", backtestEmpty: "尚无回测结果",
      backtestReturn: "总收益率", backtestDrawdown: "最大回撤", backtestWinRate: "已平仓胜率", backtestEquity: "期末权益", backtestCurve: "权益曲线", backtestDaily: "逐日回放",
      backtestTrades: "已平仓交易", backtestOpen: "期末未平仓", backtestExport: "导出", backtestDate: "交易日", backtestCash: "现金", backtestNetPnl: "净盈亏", backtestBuy: "买入", backtestSell: "卖出",
      backtestReason: "退出原因", backtestPrevious: "上一页", backtestNext: "下一页", backtestNoTrades: "没有已平仓交易", backtestSource: "来源", backtestSkipped: "未成交", backtestWarnings: "数据缺口与纪律",
    });
    Object.assign(en, {
      backtestTitle: "Historical backtest", backtestSubtitle: "Replay late-session decisions and review returns after costs.", backtestInput: "Historical data file", backtestStart: "Start date", backtestEnd: "End date",
      backtestCapital: "Initial capital (CNY)", backtestTopN: "Position limit", backtestSignal: "Signal time", backtestSlippage: "Slippage per side (bps)", backtestRun: "Run backtest", backtestRunning: "Running backtest…",
      backtestHint: "Use complete historical data in this workspace. Tencent daily bars alone cannot reconstruct historical snapshots or next-day intraday fills.",
      backtestRule: "Default signal at 14:50, fill next minute; exit on the next open's change versus previous close, otherwise at the configured exit time.", backtestHistory: "Backtest history", backtestEmpty: "No backtest results yet",
      backtestReturn: "Total return", backtestDrawdown: "Max drawdown", backtestWinRate: "Closed-trade win rate", backtestEquity: "Final equity", backtestCurve: "Equity curve", backtestDaily: "Daily replay",
      backtestTrades: "Closed trades", backtestOpen: "Open positions at end", backtestExport: "Export", backtestDate: "Trading date", backtestCash: "Cash", backtestNetPnl: "Net P&L", backtestBuy: "Buy", backtestSell: "Sell",
      backtestReason: "Exit reason", backtestPrevious: "Previous", backtestNext: "Next", backtestNoTrades: "No closed trades", backtestSource: "Source", backtestSkipped: "Unfilled", backtestWarnings: "Data and discipline",
    });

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
      return "¥" + number.toFixed(0);
    };

    const CSS = `
.oh-page{--oh-ink:var(--dsw-alias-label-primary,#24302d);--oh-muted:var(--dsw-alias-label-tertiary,#738079);--oh-line:var(--dsw-alias-border-l3,#dfe5df);--oh-paper:var(--dsw-alias-bg-layer-1,#f8faf7);--oh-panel:var(--dsw-alias-bg-layer-2,#fff);--oh-accent:#bc792e;--oh-soft:color-mix(in srgb,var(--oh-accent) 9%,var(--oh-panel));--oh-green:var(--dsw-alias-state-success-primary,#32715c);height:100%;min-height:0;overflow:auto;color:var(--oh-ink);background:var(--oh-paper);font-family:"Avenir Next","PingFang SC","Microsoft YaHei",sans-serif;font-size:13px;line-height:1.5;scroll-behavior:smooth;box-sizing:border-box;container-type:inline-size}
.oh-page *{box-sizing:border-box}.oh-shell{max-width:1300px;margin:0 auto;padding:32px 38px 0}.oh-page button,.oh-page input,.oh-page select{font:inherit}.oh-page button{cursor:pointer}.oh-page button:disabled{cursor:default;opacity:.45}.oh-page a{color:inherit}.oh-head{display:flex;justify-content:space-between;gap:24px;align-items:center;padding-bottom:24px}.oh-heading{display:flex;align-items:center;gap:16px;min-width:0}.oh-mark{width:48px;height:48px;display:grid;place-items:center;color:var(--oh-accent);border:1px solid color-mix(in srgb,var(--oh-accent) 35%,var(--oh-line));border-radius:14px;background:var(--oh-soft)}.oh-eyebrow{font:10px "Avenir Next",sans-serif;letter-spacing:2.4px;font-weight:600;color:var(--oh-accent);margin-bottom:5px}.oh-title{margin:0;font-size:25px;line-height:1.25;letter-spacing:-.8px;font-weight:650}.oh-sub{color:var(--oh-muted);margin-top:7px;font-size:12px}.oh-status{display:flex;align-items:center;gap:7px;white-space:nowrap;font-size:11px;color:var(--oh-muted)}.oh-status:before{content:"";width:6px;height:6px;flex-shrink:0;border-radius:50%;background:var(--oh-green)}.oh-status.dirty:before{background:var(--oh-accent)}.oh-status.readonly:before{background:var(--oh-muted)}.oh-head-meta{display:flex;gap:12px;align-items:center;flex-shrink:0}.oh-source{border:1px solid var(--oh-line);border-radius:5px;padding:4px 8px;font-size:10px;color:var(--oh-muted)}
.oh-stats{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));border-top:1px solid var(--oh-line);border-bottom:1px solid var(--oh-line);padding:19px 0;margin-bottom:28px}.oh-stat{padding:0 24px;border-left:1px solid var(--oh-line)}.oh-stat:first-child{border-left:0;padding-left:0}.oh-stat:last-child{padding-right:0}.oh-stat-label{color:var(--oh-muted);font-size:11px}.oh-stat b{display:block;font-size:26px;line-height:1.35;font-weight:500;letter-spacing:-.5px;margin-top:4px;font-variant-numeric:tabular-nums}.oh-stat small{font-size:10px;color:var(--oh-muted);display:block;margin-top:3px}.oh-nav{display:flex;gap:25px;font-size:11px;border-bottom:1px solid var(--oh-line);margin-bottom:25px;overflow:auto;scrollbar-width:thin}.oh-nav a{text-decoration:none;padding:0 0 11px;white-space:nowrap;color:var(--oh-muted);border-bottom:2px solid transparent}.oh-nav a:first-child{color:var(--oh-ink);border-color:var(--oh-accent)}.oh-nav a:hover{color:var(--oh-accent)}.oh-nav em{font-style:normal;margin-right:6px;font-size:9px;color:var(--oh-accent)}.oh-layout{display:grid;grid-template-columns:minmax(0,1fr) 280px;gap:28px;align-items:start}.oh-content{min-width:0}.oh-section{border:1px solid var(--oh-line);background:var(--oh-panel);border-radius:12px;margin-bottom:20px;scroll-margin-top:18px;overflow:hidden}.oh-section-head{display:flex;align-items:center;justify-content:space-between;gap:14px;padding:20px 22px 15px}.oh-section-title{display:flex;align-items:center;gap:10px}.oh-section-num{font-family:"Avenir Next",sans-serif;font-size:10px;color:var(--oh-accent);font-weight:600}.oh-section h3{margin:0;font-size:15px;font-weight:600;letter-spacing:-.2px}.oh-section-desc{color:var(--oh-muted);font-size:11px;margin:5px 0 0 23px}.oh-section-body{padding:0 22px 21px}.oh-section-tag{font-size:10px;white-space:nowrap;color:var(--oh-accent);background:var(--oh-soft);border-radius:4px;padding:3px 6px}.oh-context-fields{display:grid;grid-template-columns:1fr 1fr;gap:16px;border-bottom:1px solid var(--oh-line);padding-bottom:18px;margin-bottom:6px}.oh-fields{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px}.oh-field{min-width:0;display:flex;flex-direction:column;gap:7px}.oh-field label{font-size:11px;color:var(--oh-muted)}.oh-control{display:flex;align-items:center;min-width:0;position:relative}.oh-control input,.oh-control select{width:100%;height:36px;border:1px solid var(--oh-line);border-radius:6px;padding:7px 10px;background:var(--oh-paper);color:var(--oh-ink);outline:none;min-width:0;font-variant-numeric:tabular-nums;transition:border-color .15s,box-shadow .15s}.oh-control input[type=number]{appearance:textfield;-moz-appearance:textfield}.oh-control input::-webkit-inner-spin-button,.oh-control input::-webkit-outer-spin-button{appearance:none;margin:0}.oh-control input:focus,.oh-control select:focus{border-color:var(--oh-accent);box-shadow:0 0 0 3px color-mix(in srgb,var(--oh-accent) 12%,transparent)}.oh-control input:disabled,.oh-control select:disabled{opacity:.55;cursor:not-allowed}.oh-control input[aria-invalid=true]{border-color:#b45c4d}.oh-unit{font-size:10px;color:var(--oh-muted);position:absolute;right:11px;pointer-events:none}.oh-control.has-unit input{padding-right:40px}.oh-range{display:grid;grid-template-columns:minmax(90px,.9fr) minmax(0,1.3fr);gap:18px;align-items:center;padding:13px 0;border-bottom:1px solid var(--oh-line)}.oh-range:last-child{border:0}.oh-range-name{display:flex;align-items:center;gap:8px;font-size:12px}.oh-step-index{font-size:9px;width:20px;height:20px;border:1px solid var(--oh-line);border-radius:4px;display:grid;place-items:center;color:var(--oh-muted)}.oh-range-controls{display:flex;align-items:center;gap:8px;min-width:0}.oh-range-controls .oh-control{flex:1}.oh-range-divider{font-size:11px;color:var(--oh-muted)}.oh-range-single{max-width:none}.oh-filter-footer{margin-top:12px;padding-top:15px;display:flex;justify-content:space-between;align-items:center;gap:16px}.oh-filter-footer .oh-toggle{flex:1}.oh-toggle{display:flex;align-items:center;justify-content:space-between;gap:14px;position:relative}.oh-toggle label{font-size:12px;cursor:pointer}.oh-toggle-input{width:30px;height:18px;flex:none;appearance:none;border:1px solid var(--oh-line);border-radius:999px;background:color-mix(in srgb,var(--oh-muted) 14%,var(--oh-panel));position:relative;cursor:pointer;transition:background .2s}.oh-toggle-input:before{content:"";position:absolute;width:12px;height:12px;left:2px;top:2px;background:var(--oh-panel);border-radius:50%;box-shadow:0 1px 3px #0002;transition:transform .2s}.oh-toggle-input:checked{background:var(--oh-green);border-color:var(--oh-green)}.oh-toggle-input:checked:before{transform:translateX(12px);background:#fff}.oh-toggle-input:focus-visible{outline:2px solid var(--oh-accent);outline-offset:3px}.oh-toggle-input:disabled{opacity:.45;cursor:default}.oh-deep-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}.oh-deep{border:1px solid var(--oh-line);border-radius:8px;padding:14px;min-width:0;transition:background .2s,border-color .2s}.oh-deep.active{background:color-mix(in srgb,var(--oh-green) 6%,var(--oh-panel));border-color:color-mix(in srgb,var(--oh-green) 35%,var(--oh-line))}.oh-deep-top{display:flex;align-items:center;justify-content:space-between;margin-bottom:8px}.oh-deep-index{font-size:10px;color:var(--oh-accent)}.oh-deep-score{font-size:9px;color:var(--oh-muted)}.oh-deep h4{font-size:12px;margin:0 0 6px;font-weight:600}.oh-deep p{font-size:10px;line-height:1.7;color:var(--oh-muted);margin:0;min-height:34px}.oh-deep-mode{border-top:1px solid var(--oh-line);margin-top:12px;padding-top:10px;display:flex;align-items:center;justify-content:space-between;gap:8px}.oh-deep-mode .oh-toggle label{font-size:10px}.oh-deep-mode .oh-toggle{width:100%}.oh-inline-note{font-size:10px;color:var(--oh-muted);line-height:1.7;margin-top:13px}.oh-deep-threshold{display:grid;grid-template-columns:1fr minmax(110px,160px);gap:20px;align-items:center;border-top:1px solid var(--oh-line);padding-top:16px;margin-top:16px}.oh-deep-threshold p{font-size:10px;color:var(--oh-muted);margin:4px 0 0}.oh-budget{padding-top:18px;margin-top:20px;border-top:1px solid var(--oh-line)}.oh-budget-head{display:flex;justify-content:space-between;font-size:10px;color:var(--oh-muted)}.oh-budget-head strong{font-weight:500;color:var(--oh-ink)}.oh-budget-track{display:flex;gap:3px;height:7px;margin:10px 0;border-radius:2px;overflow:hidden}.oh-budget-deploy{background:var(--oh-green)}.oh-budget-cash{background:color-mix(in srgb,var(--oh-green) 17%,var(--oh-panel))}.oh-budget-legend{display:flex;justify-content:space-between;font-size:10px;color:var(--oh-muted)}.oh-budget-legend b{font-weight:500;color:var(--oh-ink)}.oh-fees{margin-bottom:26px}.oh-fees>summary{list-style:none;cursor:pointer;padding:18px 22px;display:flex;align-items:center;justify-content:space-between;gap:10px;font-size:12px;font-weight:500}.oh-fees>summary::-webkit-details-marker{display:none}.oh-fees>summary:after{content:"+";font-size:17px;font-weight:400;color:var(--oh-muted)}.oh-fees[open]>summary:after{content:"−"}.oh-side{position:sticky;top:20px;display:flex;flex-direction:column;gap:18px}.oh-execution{background:var(--oh-soft);border:1px solid color-mix(in srgb,var(--oh-accent) 22%,var(--oh-line));border-radius:12px;padding:22px}.oh-side-kicker{font-size:9px;letter-spacing:1.8px;color:var(--oh-accent);font-weight:600}.oh-execution h3{font-size:16px;font-weight:600;margin:7px 0 0}.oh-exit-time{font-size:45px;font-weight:400;letter-spacing:-2px;line-height:1.2;font-variant-numeric:tabular-nums;margin:20px 0 4px}.oh-exit-caption{font-size:10px;color:var(--oh-muted)}.oh-timeline{list-style:none;margin:22px 0 0;padding:0}.oh-timeline li{position:relative;padding:0 0 18px 17px;border-left:1px solid color-mix(in srgb,var(--oh-accent) 30%,var(--oh-line));margin-left:3px}.oh-timeline li:last-child{padding-bottom:0;border-left-color:transparent}.oh-timeline li:before{content:"";position:absolute;left:-4px;top:5px;border-radius:50%;width:7px;height:7px;background:var(--oh-accent);border:2px solid var(--oh-soft)}.oh-timeline b{font-size:11px;font-weight:600}.oh-timeline span{display:block;font-size:10px;color:var(--oh-muted);margin-top:3px}.oh-exit-rules{display:grid;grid-template-columns:1fr 1fr;gap:12px;border-top:1px solid color-mix(in srgb,var(--oh-accent) 20%,var(--oh-line));margin-top:20px;padding-top:16px}.oh-exit-rules span{font-size:10px;color:var(--oh-muted)}.oh-exit-rules b{display:block;font-size:20px;letter-spacing:-.3px;font-weight:500;margin-top:3px;font-variant-numeric:tabular-nums}.oh-positive{color:var(--oh-green)}.oh-negative{color:#b26850}.oh-score{padding:20px 22px;border:1px solid var(--oh-line);border-radius:12px;background:var(--oh-panel)}.oh-score-heading{display:flex;align-items:center;justify-content:space-between}.oh-score-heading h3{font-size:12px;font-weight:600;margin:0}.oh-score-total{font-size:20px;color:var(--oh-ink);font-variant-numeric:tabular-nums}.oh-score-total small{font-size:10px;color:var(--oh-muted);margin-left:2px}.oh-score-track{height:6px;display:flex;gap:3px;margin:14px 0 17px}.oh-score-track span{height:100%;border-radius:2px}.oh-score-row{display:flex;justify-content:space-between;font-size:10px;margin:10px 0;color:var(--oh-muted)}.oh-score-row span{display:flex;gap:6px;align-items:center}.oh-score-dot{width:5px;height:5px;border-radius:1px}.oh-score-row b{font-weight:500;color:var(--oh-ink)}.oh-score-foot{border-top:1px solid var(--oh-line);padding-top:12px;margin-top:16px;font-size:10px;line-height:1.7;color:var(--oh-muted)}.oh-side-foot{font-size:10px;line-height:1.8;color:var(--oh-muted);padding:0 5px}.oh-side-foot strong{font-size:10px;display:block;font-weight:500;color:var(--oh-ink);margin-bottom:3px}
.oh-savebar{position:sticky;bottom:0;z-index:2;display:flex;justify-content:space-between;align-items:center;gap:18px;padding:14px 0;margin-top:2px;border-top:1px solid var(--oh-line);background:var(--oh-paper)}.oh-save-message{font-size:11px;color:var(--oh-muted);display:flex;gap:8px;align-items:center;min-width:0}.oh-save-message.dirty{color:var(--oh-accent)}.oh-save-message.err{color:#b45c4d}.oh-save-message.ok{color:var(--oh-green)}.oh-save-actions{display:flex;gap:8px;flex-shrink:0}.oh-btn{border:1px solid var(--oh-line);border-radius:6px;padding:8px 15px;color:var(--oh-ink);background:var(--oh-panel);font-size:11px;transition:background .15s}.oh-btn:hover{background:var(--oh-soft)}.oh-btn.primary{background:var(--oh-ink);border-color:var(--oh-ink);color:var(--oh-panel);min-width:95px}.oh-btn.primary:hover{background:var(--oh-green);border-color:var(--oh-green);color:#fff}.oh-note{font-size:11px;color:var(--oh-muted);padding:12px 0}.oh-empty{max-width:650px;margin:35px auto;border:1px solid var(--oh-line);border-radius:12px;padding:28px;line-height:1.8;background:var(--oh-panel)}.oh-compact .oh-shell{padding:22px 24px 0}.oh-compact .oh-layout{grid-template-columns:minmax(0,1fr)}.oh-compact .oh-side{display:none}.oh-compact .oh-title{font-size:21px}.oh-compact .oh-stats b{font-size:22px}.oh-compact .oh-head-meta .oh-source{display:none}
@container (max-width:940px){.oh-shell{padding:25px 25px 0}.oh-layout{grid-template-columns:minmax(0,1fr) 245px;gap:18px}.oh-stat{padding:0 18px}.oh-section-head{padding:18px 18px 14px}.oh-section-body{padding:0 18px 18px}.oh-execution,.oh-score{padding:18px}.oh-head-meta{flex-direction:column;align-items:flex-end;gap:8px}.oh-title{font-size:23px}}
@container (max-width:730px){.oh-layout{grid-template-columns:minmax(0,1fr)}.oh-side{position:static;display:grid;grid-template-columns:1fr 1fr;margin-bottom:20px}.oh-side-foot{grid-column:1/-1}.oh-head{gap:12px}.oh-stat b{font-size:23px}.oh-stat{padding:0 12px}.oh-nav{gap:18px}.oh-source{display:none}.oh-head-meta{max-width:95px;white-space:normal}.oh-status{white-space:nowrap;font-size:10px}}
@container (max-width:480px){.oh-shell,.oh-compact .oh-shell{padding:20px 16px 0}.oh-heading{gap:11px}.oh-mark{height:39px;width:39px;border-radius:11px}.oh-title{font-size:20px}.oh-sub{font-size:10px}.oh-eyebrow{font-size:8px;letter-spacing:1.5px}.oh-stats{grid-template-columns:repeat(2,minmax(0,1fr));gap:16px;padding:16px 0}.oh-stat:nth-child(3){padding-left:0;border:0}.oh-stat b{font-size:23px}.oh-stat small{font-size:9px}.oh-deep-grid,.oh-side{grid-template-columns:minmax(0,1fr)}.oh-deep p{min-height:0}.oh-range{grid-template-columns:minmax(75px,.8fr) minmax(0,1.5fr);gap:10px}.oh-context-fields{gap:12px}.oh-fields{gap:12px}.oh-range-controls{gap:5px}.oh-control input,.oh-control select{padding:7px 8px;font-size:12px}.oh-control.has-unit input{padding-right:30px}.oh-unit{right:7px;font-size:9px}.oh-section-head{padding:16px 15px 12px}.oh-section-body{padding:0 15px 16px}.oh-section h3{font-size:14px}.oh-savebar{gap:10px}.oh-save-actions{gap:6px}.oh-btn{padding:8px 10px;font-size:10px}.oh-btn.primary{min-width:80px}.oh-save-message{font-size:10px}.oh-side-foot{grid-column:auto}}
@media(prefers-reduced-motion:reduce){.oh-page{scroll-behavior:auto}.oh-page *{transition:none!important}}
.oh-dashboard-actions{display:flex;gap:8px;align-items:center;flex-shrink:0}.oh-dashboard-context{display:flex;align-items:center;gap:10px;border-top:1px solid var(--oh-line);padding:14px 0;font-size:11px;flex-wrap:wrap}.oh-dashboard-context>.oh-muted{margin-left:auto}.oh-workspace-select{display:flex;align-items:center;gap:8px;min-width:0}.oh-workspace-select label{color:var(--oh-muted);white-space:nowrap}.oh-workspace-select select{background:var(--oh-panel);color:var(--oh-ink);border:1px solid var(--oh-line);border-radius:6px;padding:7px;font:inherit;min-width:0;max-width:320px;text-overflow:ellipsis}.oh-workspace-select select:focus-visible{outline:2px solid var(--oh-accent);outline-offset:2px}.oh-history-nav{display:flex;gap:8px;flex-wrap:wrap}.oh-history-nav button[aria-expanded="true"]{color:var(--oh-accent);border-color:var(--oh-accent);background:var(--oh-soft)}.oh-history-panel{margin-bottom:24px}.oh-history-panel .oh-section{margin-bottom:0}.oh-pnl-heading{font-size:12px;margin:0;padding:15px 22px;border-top:1px solid var(--oh-line)}.oh-muted{color:var(--oh-muted)}.oh-dashboard .oh-stats{margin-bottom:22px}.oh-dashboard-section-head{display:flex;justify-content:space-between;gap:15px;align-items:center;margin:26px 0 15px}.oh-dashboard-section-head h3{font-size:17px;font-weight:600;margin:0}.oh-dashboard-section-head p{font-size:11px;color:var(--oh-muted);margin:6px 0 0}.oh-dashboard-section-actions{display:flex;align-items:center;gap:10px}.oh-recommendations{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:16px;margin-bottom:24px}.oh-pick{background:var(--oh-panel);border:1px solid var(--oh-line);border-radius:12px;overflow:hidden;min-width:0}.oh-pick-heading{display:flex;align-items:center;justify-content:space-between;padding:19px 19px 12px;gap:10px}.oh-pick-identity{display:flex;gap:10px;align-items:center;min-width:0}.oh-pick-rank{font-size:10px;color:var(--oh-accent);width:25px;height:25px;border:1px solid var(--oh-line);border-radius:6px;display:grid;place-items:center;flex-shrink:0}.oh-pick h3{font-size:15px;font-weight:600;margin:0;overflow-wrap:anywhere}.oh-pick-code{font-size:10px;color:var(--oh-muted);letter-spacing:1px}.oh-pick-score{font-size:24px;font-weight:500;font-variant-numeric:tabular-nums;color:var(--oh-accent);white-space:nowrap}.oh-pick-score small{font-size:9px;color:var(--oh-muted);margin-left:3px}.oh-pick-market{padding:4px 19px 18px;display:flex;align-items:baseline;gap:12px}.oh-pick-market strong{font-size:25px;font-weight:500;letter-spacing:-.7px;font-variant-numeric:tabular-nums}.oh-pick-market>span{font-size:12px;font-weight:500}.oh-pick-factors{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));padding:13px 19px;border-top:1px solid var(--oh-line);gap:10px}.oh-pick-factors span{font-size:10px;color:var(--oh-muted)}.oh-pick-factors b{display:block;margin-top:4px;font-size:12px;font-weight:500;color:var(--oh-ink);font-variant-numeric:tabular-nums}.oh-pick-allocation{padding:11px 19px;background:var(--oh-soft);font-size:10px;color:var(--oh-muted)}.oh-pick-allocation>div{display:flex;justify-content:space-between;gap:8px}.oh-pick-allocation b{font-weight:500;color:var(--oh-ink)}.oh-pick-details>summary{padding:12px 19px;cursor:pointer;font-size:10px;color:var(--oh-muted);border-top:1px solid var(--oh-line)}.oh-pick-details .oh-detail-step{padding:10px 19px;border-top:1px solid var(--oh-line)}.oh-detail-step-head{display:flex;align-items:center;gap:7px;font-size:10px}.oh-detail-step-head b{font-weight:500;flex:1}.oh-detail-step p{font-size:10px;line-height:1.7;color:var(--oh-muted);margin:6px 0 0}.oh-step-state{font-weight:600}.oh-step-state.pass{color:var(--oh-green)}.oh-step-state.fail{color:#b26850}.oh-step-state.unknown{color:var(--oh-muted)}.oh-dashboard-empty{border:1px dashed var(--oh-line);border-radius:12px;text-align:center;padding:40px 22px;background:var(--oh-panel);margin-bottom:24px}.oh-dashboard-empty strong{font-size:15px;font-weight:500}.oh-dashboard-empty p{color:var(--oh-muted);font-size:12px;margin:10px auto 0;max-width:440px;line-height:1.8}.oh-dashboard-empty.small{font-size:12px;color:var(--oh-muted);padding:22px;border:0;margin:0}.oh-dashboard-notice{font-size:11px;line-height:1.7;padding:10px 14px;border-left:2px solid var(--oh-accent);background:var(--oh-soft);margin-bottom:10px;border-radius:0 5px 5px 0}.oh-dashboard-notice.error{border-left-color:#b26850;color:#b26850}.oh-table-wrap{overflow-x:auto}.oh-history-table{border-collapse:collapse;width:100%;text-align:left;font-size:11px;white-space:nowrap}.oh-history-table th{color:var(--oh-muted);font-size:10px;font-weight:500;padding:12px 20px;border-bottom:1px solid var(--oh-line);background:var(--oh-paper)}.oh-history-table td{padding:15px 20px;border-bottom:1px solid var(--oh-line);color:var(--oh-ink)}.oh-history-table tr:last-child td{border:0}.oh-history-table tr.selected td{background:var(--oh-soft)}.oh-history-table td b{font-weight:500}.oh-history-table td small{display:block;color:var(--oh-muted);font-size:10px;margin-top:4px}.oh-history-names{display:flex;flex-wrap:wrap;gap:6px;max-width:350px}.oh-history-names span{font-size:10px;border:1px solid var(--oh-line);padding:2px 6px;border-radius:4px}.oh-link-btn{padding:0;border:0;background:none;font:inherit;color:var(--oh-accent);cursor:pointer}.oh-link-btn:hover{text-decoration:underline}.oh-pagination{display:flex;align-items:center;justify-content:flex-end;gap:14px;padding:13px 20px;border-top:1px solid var(--oh-line);font-size:10px;color:var(--oh-muted)}.oh-candidates{border:1px solid var(--oh-line);border-radius:9px;background:var(--oh-panel);margin-bottom:18px;overflow:hidden}.oh-candidates>summary{padding:13px 18px;font-size:11px;cursor:pointer;color:var(--oh-muted)}.oh-data-gaps{padding:0 20px 15px 34px;color:var(--oh-muted);font-size:11px;line-height:1.8}.oh-dashboard-plan{display:grid;grid-template-columns:180px 1fr;gap:25px;border:1px solid var(--oh-line);border-radius:10px;background:var(--oh-soft);padding:20px;margin-bottom:24px}.oh-dashboard-plan h3{font-size:13px;margin:0}.oh-dashboard-plan p{font-size:11px;line-height:1.8;color:var(--oh-muted);margin:5px 0}.oh-dashboard-footer{font-size:10px;color:var(--oh-muted);padding:5px 0 28px}.oh-settings-page{height:100%;min-height:0;display:flex;flex-direction:column}.oh-settings-page>.oh-settings-back{padding:12px 30px;border-bottom:1px solid var(--dsw-alias-border-l3,#dfe5df);background:var(--dsw-alias-bg-layer-1,#f7f9f6)}.oh-settings-page>.oh-page{flex:1;height:auto}.oh-settings-back button{background:none;border:0;padding:0;color:var(--dsw-alias-label-primary,#24302d);font-size:12px;cursor:pointer}.oh-settings-back button:hover{color:#bc792e}
@container(max-width:900px){.oh-recommendations{grid-template-columns:repeat(2,minmax(0,1fr))}.oh-dashboard-context{flex-wrap:wrap}.oh-dashboard-context>.oh-muted{margin-left:0}.oh-pick-heading{padding:16px 15px 11px}.oh-pick-market{padding:4px 15px 15px}.oh-pick-factors{padding:12px 15px}.oh-pick-allocation{padding:11px 15px}}
@container(max-width:550px){.oh-workspace-select{width:100%}.oh-workspace-select select{flex:1;max-width:100%}.oh-recommendations{grid-template-columns:minmax(0,1fr)}.oh-dashboard .oh-head{flex-wrap:wrap}.oh-dashboard-actions{width:100%;justify-content:flex-end}.oh-dashboard-context>.oh-muted{width:100%}.oh-dashboard-plan{grid-template-columns:1fr;gap:8px}.oh-history-table th,.oh-history-table td{padding:12px}.oh-dashboard-section-head{align-items:flex-start}.oh-dashboard-section-actions{flex-direction:column;align-items:flex-end;gap:5px}.oh-dashboard-section-head h3{font-size:15px}.oh-dashboard-section-head p{font-size:10px}}
.oh-pick-trade{border-top:1px solid var(--oh-line);padding:12px 19px;display:flex;justify-content:flex-end}.oh-account{margin-bottom:25px}.oh-account-stats{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));padding:0 22px 15px;gap:18px}.oh-account-stats span{display:block;font-size:10px;color:var(--oh-muted)}.oh-account-stats b{display:block;font-size:21px;line-height:1.5;font-weight:500;font-variant-numeric:tabular-nums;margin-top:5px}.oh-account-note{margin:0;padding:0 22px 16px;font-size:10px;line-height:1.7;color:var(--oh-muted)}.oh-account-details{border-top:1px solid var(--oh-line)}.oh-account-details>summary{padding:13px 22px;font-size:11px;cursor:pointer}.oh-modal-backdrop{position:fixed;inset:0;z-index:50;background:#07110c80;display:flex;align-items:center;justify-content:center;padding:20px;backdrop-filter:blur(3px)}.oh-order-dialog{width:min(480px,100%);max-height:90vh;overflow:auto;background:var(--oh-panel);color:var(--oh-ink);border:1px solid var(--oh-line);border-radius:14px;padding:25px;box-shadow:0 25px 90px #0003}.oh-order-dialog:focus{outline:none}.oh-order-head{display:flex;align-items:center;justify-content:space-between}.oh-order-head h3{font-size:18px;margin:5px 0 0}.oh-order-head>.oh-link-btn{font-size:23px}.oh-simulation-label{margin:18px 0;padding:10px 12px;background:var(--oh-soft);border:1px solid color-mix(in srgb,var(--oh-accent) 22%,var(--oh-line));border-radius:6px;font-size:11px;color:var(--oh-accent)}.oh-order-stock{display:flex;align-items:center;gap:10px;margin-bottom:20px}.oh-order-stock b{font-size:16px;font-weight:600}.oh-order-stock>span{font-size:11px;color:var(--oh-muted)}.oh-order-stock em{margin-left:auto;font-style:normal;font-size:10px;color:var(--oh-green)}.oh-order-review{border-top:1px solid var(--oh-line)}.oh-order-review>div{display:flex;justify-content:space-between;gap:15px;padding:11px 0;border-bottom:1px solid var(--oh-line);font-size:12px}.oh-order-review span{color:var(--oh-muted)}.oh-order-review b{font-weight:500;font-variant-numeric:tabular-nums}.oh-order-dialog input{width:100%;border:1px solid var(--oh-line);background:var(--oh-paper);color:var(--oh-ink);border-radius:6px;padding:10px 12px;outline:none}.oh-order-dialog input:focus{border-color:var(--oh-accent)}.oh-order-actions{display:flex;justify-content:flex-end;gap:10px;border-top:1px solid var(--oh-line);padding-top:18px;margin-top:20px}.oh-requote{display:block;font-size:11px;margin:14px 0 0 auto}.oh-generate-btn{background:var(--oh-green)!important;color:white!important;border-color:var(--oh-green)!important}.oh-link-btn:disabled{opacity:.4;cursor:default}
@container(max-width:700px){.oh-account-stats{grid-template-columns:repeat(2,minmax(0,1fr));gap:15px}.oh-dashboard-actions{flex-wrap:wrap}.oh-account-stats b{font-size:19px}.oh-order-dialog{padding:20px}.oh-modal-backdrop{padding:12px}}
`;
    const BACKTEST_CSS = `.oh-backtest-form{padding:0 22px 22px;display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:16px}.oh-backtest-form label{display:block;font-size:11px;color:var(--oh-muted)}.oh-backtest-form label.wide{grid-column:1/-1}.oh-backtest-form input{width:100%;margin-top:6px;padding:9px 11px;border:1px solid var(--oh-line);border-radius:6px;background:var(--oh-paper);color:var(--oh-ink);min-width:0}.oh-backtest-form input:focus-visible{outline:2px solid var(--oh-accent);outline-offset:2px}.oh-backtest-form .oh-inline-note{grid-column:1/-1;margin:0}.oh-backtest-history{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin:20px 0}.oh-backtest-history select{max-width:100%;padding:8px;border:1px solid var(--oh-line);border-radius:6px;background:var(--oh-panel);color:var(--oh-ink)}.oh-backtest-chart{padding:5px 22px 20px}.oh-backtest-chart svg{width:100%;height:auto;display:block;color:var(--oh-accent)}.oh-backtest-axis{display:flex;justify-content:space-between;color:var(--oh-muted);font-size:10px;margin-top:8px}.oh-backtest .oh-head{flex-wrap:wrap}.oh-backtest .oh-dashboard-context{margin-bottom:20px}.oh-backtest .oh-dashboard-section-actions{flex-wrap:wrap}.oh-backtest-empty{padding:65px 20px;text-align:center;color:var(--oh-muted)}@container(max-width:650px){.oh-backtest-form{grid-template-columns:repeat(2,minmax(0,1fr));padding:0 15px 18px}.oh-backtest .oh-stats{grid-template-columns:repeat(2,minmax(0,1fr));gap:18px}.oh-backtest .oh-stat:nth-child(3){border-left:0;padding-left:0}}`;
    const StyleTag = () => h("style", { "data-oh": "styles", dangerouslySetInnerHTML: { __html: CSS + BACKTEST_CSS } });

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
    function RangeRow({ name, index, low, high, field, t }) {
      return h("div", { className: "oh-range" },
        h("div", { className: "oh-range-name" }, h("span", { className: "oh-step-index", "aria-hidden": true }, index), t(name)),
        h("div", { className: "oh-range-controls" }, field(low, true), high ? h("span", { className: "oh-range-divider", "aria-hidden": true }, "—") : null,
          high ? field(high, true) : null));
    }
    function Section({ id, number, title, description, tag, children }) {
      return h("section", { className: "oh-section", id, "aria-labelledby": id + "-title" },
        h("div", { className: "oh-section-head" },
          h("div", null, h("div", { className: "oh-section-title" }, h("span", { className: "oh-section-num" }, number), h("h3", { id: id + "-title" }, title)),
            description ? h("p", { className: "oh-section-desc" }, description) : null), tag ? h("span", { className: "oh-section-tag" }, tag) : null),
        h("div", { className: "oh-section-body" }, children));
    }
    function ExecutionRail({ draft, t }) {
      const scores = [{ name: "scoreSnapshot", points: 25, color: "var(--oh-accent)" },
        { name: "scoreDeep", points: 60, color: "var(--oh-green)" }, { name: "scoreExtra", points: 15, color: "var(--oh-muted)" }];
      return h("aside", { className: "oh-side", "aria-label": t("executionTitle") },
        h("section", { className: "oh-execution" }, h("div", { className: "oh-side-kicker" }, "T + 1 / EXIT PLAN"), h("h3", null, t("executionTitle")),
          h("div", { className: "oh-exit-time" }, draft["plan.forceExitTime"] || "—"), h("div", { className: "oh-exit-caption" }, t("forceExitCaption")),
          h("ol", { className: "oh-timeline" },
            [{ day: "T", time: draft["plan.entryWindow"], text: "timelineEntry" }, { day: "T+1", time: draft["plan.exitWindow"], text: "timelineExit" },
              { day: "T+1", time: draft["plan.forceExitTime"], text: "timelineForce" }].map((item) => h("li", { key: item.text }, h("b", null, item.day + " · " + (item.time || "—")), h("span", null, t(item.text))))),
          h("div", { className: "oh-exit-rules" }, h("div", null, h("span", null, t("profitShort")), h("b", { className: "oh-positive" }, "+" + draft["plan.takeProfitGapPct"] + "%")),
            h("div", null, h("span", null, t("lossShort")), h("b", { className: "oh-negative" }, "−" + draft["plan.stopLossGapPct"] + "%")))),
        h("section", { className: "oh-score" }, h("div", { className: "oh-score-heading" }, h("h3", null, t("scoreTitle")), h("span", { className: "oh-score-total" }, "100", h("small", null, t("pointsUnit")))),
          h("div", { className: "oh-score-track", "aria-hidden": true }, scores.map((item) => h("span", { key: item.name, style: { width: item.points + "%", background: item.color } }))),
          scores.map((item) => h("div", { className: "oh-score-row", key: item.name }, h("span", null, h("i", { className: "oh-score-dot", style: { background: item.color }, "aria-hidden": true }), t(item.name)), h("b", null, item.points + " " + t("pointsUnit")))),
          h("div", { className: "oh-score-foot" }, t("scoreFoot"))),
        h("div", { className: "oh-side-foot" }, h("strong", null, t("sourceTitle")), t("sourceBody")));
    }

    function ConfigEditor({ form, t, compact, served }) {
      const snapshot = useSnapshot(form);
      // 首次渲染就用已就绪的快照建草稿，避免先闪一帧“读取配置”
      const [draft, setDraft] = React.useState(() =>
        snapshot.status === "ready" && snapshot.value !== undefined ? toDraft(snapshot.value) : null,
      );
      const [dirty, setDirty] = React.useState(false);
      const [busy, setBusy] = React.useState(false);
      const [note, setNote] = React.useState(null);

      React.useEffect(() => {
        if (snapshot.status !== "ready" || snapshot.value === undefined) return;
        if (dirty) return;
        setDraft(toDraft(snapshot.value));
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
        return { ops };
      };

      const save = async () => {
        const collected = collectOps();
        if (collected.error) {
          setNote({ text: t("invalid"), kind: "err" });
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
          const accepted = await form.mutate(collected.ops, snapshot.revision);
          if (accepted) {
            setDirty(false);
            setNote({ text: t("saved"), kind: "ok" });
          } else {
            setNote({ text: t("refused"), kind: "err" });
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
        setNote(null);
      };

      const field = (id, bare = false, label) => h(bare ? Control : Field, { key: id, id, meta: FIELD_META[id], value: draft[id],
        disabled: !writable || busy, onChange: update(id), t, label });
      const projectedPct = Math.max(0, Math.min(100 - (Number(draft.cashBufferPct) || 0), (Number(draft.topN) || 0) * (Number(draft.maxPositionPct) || 0)));
      const capital = Number(draft.capital) || 0;
      const changed = ALL_FIELDS.filter((id) => {
        const raw = draft[id], meta = FIELD_META[id];
        const value = meta.kind === "boolean" ? Boolean(raw) : meta.kind === "number" ? raw === "" ? null : Number(raw) : String(raw).trim();
        return !sameValue(value, getPath(snapshot.value, id.split(".")));
      }).length;
      const statTiles = [
        { label: t("capital"), value: fmtMoney(draft.capital), foot: t("capitalFoot") },
        { label: t("positions"), value: draft.topN || "—", foot: t("positionsFoot") },
        { label: t("cap"), value: (draft.maxPositionPct || "—") + "%", foot: t("capFoot") },
        { label: t("cash"), value: (draft.cashBufferPct || "—") + "%", foot: t("cashFoot") },
      ];
      const deep = [
        { number: "05", field: "params.s5_required", title: "s5Title", description: "s5Desc" },
        { number: "06", field: "params.s6_required", title: "s6Title", description: "s6Desc" },
        { number: "07", field: "params.s7_required", title: "s7Title", description: "s7Desc" },
        { number: "08", field: "params.s8_required", title: "s8Title", description: "s8Desc" },
      ];
      return h("div", { className: "oh-page" + (compact ? " oh-compact" : "") }, h(StyleTag),
        h("div", { className: "oh-shell" },
          h("header", { className: "oh-head" }, h("div", { className: "oh-heading" },
            h("div", { className: "oh-mark" }, h(PanelIcon)), h("div", null, h("div", { className: "oh-eyebrow" }, "OVERNIGHT / STRATEGY"),
              h("h2", { className: "oh-title" }, t("title")), h("div", { className: "oh-sub" }, t("heroSubtitle")))),
            h("div", { className: "oh-head-meta" }, h("span", { className: "oh-source" }, t(draft["market.provider"] === "tencent" ? "providerTencent" : "providerKlineapi")),
              h("span", { className: "oh-status " + (!writable ? "readonly" : dirty ? "dirty" : "") }, !writable ? t("statusReadonly") : dirty ? t("pending") : t("synced")))),
          h("div", { className: "oh-stats" }, statTiles.map((tile) => h("div", { className: "oh-stat", key: tile.label },
            h("span", { className: "oh-stat-label" }, tile.label), h("b", null, tile.value), h("small", null, tile.foot)))),
          h("nav", { className: "oh-nav", "aria-label": t("workspace") }, ["Filters", "Deep", "Sizing", "Plan"].map((key, i) =>
            h("a", { key, href: "#oh-section-" + key.toLowerCase() }, h("em", null, "0" + (i + 1)), t("nav" + key)))),
          h("div", { className: "oh-layout" }, h("main", { className: "oh-content" },
            h(Section, { id: "oh-section-filters", number: "01", title: t("filtersTitle"), description: t("scopeDesc"), tag: t("filterTag") },
              field("market.provider"), h("p", { className: "oh-inline-note" }, t("marketKeyHint")),
              h("div", { className: "oh-context-fields" }, field("params.board"), field("params.top_n")),
              [{ name: "rangePct", index: "01", low: "params.pct_min", high: "params.pct_max" },
                { name: "rangeVolume", index: "02", low: "params.vr_min" },
                { name: "rangeTurnover", index: "03", low: "params.turnover_min", high: "params.turnover_max" },
                { name: "rangeMarketCap", index: "04", low: "params.mv_min", high: "params.mv_max" },
                { name: "rangeAmplitude", index: "+", low: "params.amp_min", high: "params.amp_max" },
                { name: "rangeBuyRatio", index: "+", low: "params.buy_ratio_min" }].map((row) => h(RangeRow, { ...row, key: row.low, field, t })),
              h("div", { className: "oh-filter-footer" }, field("params.exclude_st"))),
            h(Section, { id: "oh-section-deep", number: "02", title: t("deepTitle"), description: t("deepDesc"), tag: t("deepTag") },
              h("div", { className: "oh-deep-grid" }, deep.map((item) => h("div", { className: "oh-deep" + (draft[item.field] ? " active" : ""), key: item.field },
                h("div", { className: "oh-deep-top" }, h("span", { className: "oh-deep-index" }, item.number), h("span", { className: "oh-deep-score" }, "15 " + t("pointsUnit"))),
                h("h4", null, t(item.title)), h("p", null, t(item.description)),
                h("div", { className: "oh-deep-mode" }, field(item.field, false, draft[item.field] ? t("requiredLabel") : t("scoringOnly")))))),
              h("div", { className: "oh-deep-threshold" }, h("div", null, h("span", null, t("thresholdTitle")), h("p", null, t("thresholdDesc"))), field("params.s7_ratio", true)),
              h("div", { className: "oh-inline-note" }, t("deepFoot"))),
            h(Section, { id: "oh-section-sizing", number: "03", title: t("groupSizing"), description: t("sizingDesc") },
              h("div", { className: "oh-fields" }, ["capital", "topN", "maxPositionPct", "cashBufferPct"].map((id) => field(id))),
              h("div", { className: "oh-budget" }, h("div", { className: "oh-budget-head" }, t("budgetTitle"), h("strong", null, fmtMoney(capital * projectedPct / 100))),
                h("div", { className: "oh-budget-track", "aria-hidden": true }, h("span", { className: "oh-budget-deploy", style: { width: projectedPct + "%" } }),
                  h("span", { className: "oh-budget-cash", style: { width: (100 - projectedPct) + "%" } })),
                h("div", { className: "oh-budget-legend" }, h("span", null, t("budgetDeploy") + " ", h("b", null, projectedPct + "%")),
                  h("span", null, t("budgetCash") + " ", h("b", null, (100 - projectedPct) + "%"))), h("div", { className: "oh-inline-note" }, t("budgetFoot")))),
            h(Section, { id: "oh-section-plan", number: "04", title: t("groupPlan"), description: t("planDesc"), tag: t("planTag") },
              h("div", { className: "oh-fields" }, ["plan.entryWindow", "plan.exitWindow", "plan.forceExitTime", "plan.maxHoldDays", "plan.takeProfitGapPct", "plan.stopLossGapPct"].map((id) => field(id)))),
            h("details", { className: "oh-section oh-fees" }, h("summary", null, t("feesTitle"), h("span", { className: "oh-section-tag" }, t("feesHint"))),
              h("div", { className: "oh-section-body oh-fields" }, ["fees.commissionRate", "fees.minCommission", "fees.stampDutyRate", "fees.transferFeeRate"].map((id) => field(id))))),
            compact ? null : h(ExecutionRail, { draft, t })),
          h("footer", { className: "oh-savebar" }, h("div", { className: "oh-save-message " + (note?.kind ?? (dirty ? "dirty" : "")), role: "status", "aria-live": "polite" },
            note ? note.text : !writable ? t("readonlyHint") : dirty ? changed + " " + t("changesUnit") : t("unchangedHint")),
            h("div", { className: "oh-save-actions" }, h("button", { type: "button", className: "oh-btn", disabled: !dirty || busy, onClick: discard }, t("reset")),
              h("button", { type: "button", className: "oh-btn primary", disabled: !writable || busy || !dirty, onClick: save }, busy ? t("saving") : t("save"))))));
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
      return { form: service.get(id), id, served };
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
        const result = await connection.rpc.call("/api", "overnightTrading/" + method, { args: { request } }, signal);
        if (!result.ok) { const error = new Error(result.error?.message ?? "模拟交易服务调用失败"); error.code = result.error?.code; throw error; }
        return result.value;
      };
      const load = async (input, recommendationId) => {
        if (mutation) return;
        const seq = ++generation; controller?.abort(); controller = new AbortController();
        const signal = controller.signal, changed = input?.sessionId !== lastInput?.sessionId; lastInput = input;
        if (!input?.sessionId) { publish({ status: "empty", records: [], selected: null, account: null, error: null, latestId: null }); return; }
        publish({ status: "loading", error: null, ...(changed ? { selected: null, records: [], account: null } : {}) });
        try {
          const value = await call("dashboard", { sessionId: input.sessionId, ...(recommendationId ? { recommendationId } : {}) }, signal);
          if (seq === generation) publish({ ...value, status: "ready", error: null });
        } catch (error) { if (!signal.aborted && seq === generation) publish({ status: "failed", error: error.message }); }
      };
      const mutate = async (method, args) => {
        if (mutation) throw new Error("操作正在处理中，请勿重复提交");
        if (!lastInput?.sessionId) throw new Error("请先选择工作会话");
        mutation = true; publish({ busy: true, error: null });
        const scopeId = lastInput.sessionId;
        try {
          const value = await call(method, { ...args, sessionId: scopeId });
          mutation = false;
          if (lastInput.sessionId === scopeId) await load(lastInput, value.recommendationId ?? snapshot.selected?.record.id);
          if (value.warnings?.length) publish({ warnings: value.warnings });
          return value;
        } catch (error) { publish({ error: error.message }); throw error; }
        finally { mutation = false; publish({ busy: false }); }
      };
      return { getSnapshot: () => snapshot, subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); }, load,
        refresh() { return load(lastInput, snapshot.selected?.record.id); }, select(id) { return load(lastInput, id); }, latest() { return load(lastInput); },
        prepare(args) { return mutate("prepareOrder", args); }, review(orderId) { return mutate("reviewOrder", { orderId }); },
        confirm(orderId, confirmationToken) { return mutate("confirmOrder", { orderId, confirmationToken, userConfirmed: true }); },
        cancel(orderId) { return mutate("cancelOrder", { orderId }); }, refreshPnl() { return mutate("refreshPnl", {}); },
        generate() { return mutate("generateRecommendations", {}); },
        backtestRun(args) { return call("backtestRun", args); },
        backtestList(args, signal) { return call("backtestList", args, signal); },
        backtestGet(args, signal) { return call("backtestGet", args, signal); },
        dispose() { generation++; controller?.abort(); listeners.clear(); } };
    }

    const numberText = (value, digits = 2) => value === null || value === undefined || !Number.isFinite(Number(value)) ? "—" : Number(value).toFixed(digits);
    const pctText = (value) => value === null || value === undefined || !Number.isFinite(Number(value)) ? "—" : (Number(value) > 0 ? "+" : "") + Number(value).toFixed(2) + "%";
    const timeText = (value) => {
      if (!value) return "—";
      const date = new Date(value);
      return Number.isFinite(date.getTime()) ? new Intl.DateTimeFormat("zh-CN", { timeZone: "Asia/Shanghai", hour: "2-digit", minute: "2-digit" }).format(date) : value;
    };
    function RecommendationCard({ pick, allocation, t, onOrder, canTrade, busy }) {
      const steps = Object.entries(pick.steps ?? {});
      return h("article", { className: "oh-pick" },
        h("div", { className: "oh-pick-heading" }, h("div", { className: "oh-pick-identity" }, h("span", { className: "oh-pick-rank" }, String(pick.rank ?? 1).padStart(2, "0")),
          h("div", null, h("h3", null, pick.name || pick.code), h("span", { className: "oh-pick-code" }, pick.code))),
          h("div", { className: "oh-pick-score" }, numberText(pick.score ?? pick.quant_score, 0), h("small", null, "/ 100"))),
        h("div", { className: "oh-pick-market" }, h("strong", null, "¥" + numberText(pick.price)),
          h("span", { className: Number(pick.pct ?? pick.pctChange) >= 0 ? "oh-positive" : "oh-negative" }, pctText(pick.pct ?? pick.pctChange))),
        h("div", { className: "oh-pick-factors" },
          h("span", null, t("volumeShort"), h("b", null, numberText(pick.vol_ratio ?? pick.volumeRatio))),
          h("span", null, t("turnoverShort"), h("b", null, numberText(pick.turnover ?? pick.turnoverRate) + "%")),
          h("span", null, t("passedSteps"), h("b", null, (pick.passed_count ?? "—") + " / 8"))),
        h("div", { className: "oh-pick-allocation" }, allocation
          ? h(React.Fragment ?? "div", null, h("span", null, t("plannedShares") + " " + allocation.shares), h("b", null, fmtMoney(allocation.cost)))
          : h("span", null, t("noAllocation"))),
        h("div", { className: "oh-pick-trade" }, h("button", { type: "button", className: "oh-btn", disabled: !canTrade || busy, onClick: () => onOrder({ code: pick.code, name: pick.name, side: "buy", shares: allocation?.shares ?? 100 }) }, t("buySimulation"))),
        h("details", { className: "oh-pick-details" }, h("summary", null, t("stepDetails")),
          steps.length ? steps.map(([key, step]) => h("div", { className: "oh-detail-step", key },
            h("div", { className: "oh-detail-step-head" }, h("span", { className: "oh-step-state " + (step.pass === true ? "pass" : step.pass === false ? "fail" : "unknown") }, step.pass === true ? "✓" : step.pass === false ? "×" : "—"),
              h("b", null, step.name), h("span", null, `${step.score} / ${step.max}`)), h("p", null, step.desc))) : h("p", null, t("noStepData"))));
    }
    function RecommendationHistory({ records, selectedId, onSelect, t }) {
      const [page, setPage] = React.useState(0), pageSize = 10;
      const pages = Math.max(1, Math.ceil(records.length / pageSize));
      const current = Math.min(page, pages - 1), rows = records.slice(current * pageSize, (current + 1) * pageSize);
      return h("section", { className: "oh-section oh-history", "aria-labelledby": "oh-history-title" },
        h("div", { className: "oh-section-head" }, h("div", { className: "oh-section-title" }, h("span", { className: "oh-section-num" }, "HISTORY"),
          h("h3", { id: "oh-history-title" }, t("historyTitle"))), h("span", { className: "oh-section-tag" }, records.length + " " + t("recordsUnit"))),
        rows.length ? h("div", { className: "oh-table-wrap" }, h("table", { className: "oh-history-table" },
          h("thead", null, h("tr", null, ["historyDate", "historyPicks", "historyCount", "historyBoard", "historyAction"].map((key) => h("th", { key, scope: "col" }, t(key))))),
          h("tbody", null, rows.map((row) => h("tr", { key: row.id, className: row.id === selectedId ? "selected" : "" },
            h("td", null, h("b", null, row.tradeDate), h("small", null, timeText(row.generatedAt))),
            h("td", null, row.picks?.length ? h("div", { className: "oh-history-names" }, row.picks.map((pick) => h("span", { key: pick.code }, pick.name || pick.code))) : h("span", { className: "oh-muted" }, t("emptyPosition"))),
            h("td", null, row.count), h("td", null, row.boardName || "—"),
            h("td", null, h("button", { type: "button", className: "oh-link-btn", onClick: () => onSelect(row.id) }, row.id === selectedId ? t("viewing") : t("viewDetails"))))))))
          : h("div", { className: "oh-dashboard-empty small" }, t("noHistory")),
        pages > 1 ? h("div", { className: "oh-pagination" }, h("button", { type: "button", className: "oh-btn", disabled: current === 0, onClick: () => setPage(current - 1) }, t("previousPage")),
          h("span", null, `${current + 1} / ${pages}`), h("button", { type: "button", className: "oh-btn", disabled: current + 1 >= pages, onClick: () => setPage(current + 1) }, t("nextPage"))) : null);
    }
    function OrderDialog({ draft, data, t, onClose, onReviewed }) {
      const [shares, setShares] = React.useState(String(draft.review?.order.shares ?? draft.shares ?? 100));
      const [review, setReview] = React.useState(draft.review ?? null), [error, setError] = React.useState(null), [busy, setBusy] = React.useState(false);
      const order = review?.order;
      const run = async (fn) => { setBusy(true); setError(null); try { await fn(); } catch (error) { setError(error.message); } finally { setBusy(false); } };
      const prepare = () => run(async () => {
        const value = draft.orderId ? await data.review(draft.orderId) : await data.prepare({ code: draft.code, side: draft.side, shares: Number(shares), ...(draft.recommendationId ? { recommendationId: draft.recommendationId } : {}) });
        setReview(value); onReviewed?.(value.order);
      });
      const confirm = () => run(async () => { await data.confirm(order.id, review.confirmationToken); onClose(); });
      const cancel = () => run(async () => { const id = order?.id ?? draft.orderId; if (id) await data.cancel(id); onClose(); });
      React.useEffect(() => {
        const prior = document.activeElement;
        const dialog = document.getElementById("oh-sim-dialog"); dialog?.focus();
        const trap = (event) => {
          if (event.key === "Escape") { if (!busy) onClose(); return; }
          if (event.key !== "Tab") return;
          const focusable = [...(dialog?.querySelectorAll("button:not(:disabled),input:not(:disabled)") ?? [])];
          const first=focusable[0],last=focusable.at(-1);
          if(event.shiftKey && (document.activeElement===first || document.activeElement===dialog)){event.preventDefault();last?.focus();}
          else if(!event.shiftKey && document.activeElement===last){event.preventDefault();first?.focus();}
        };
        dialog?.addEventListener("keydown",trap);
        return () => { dialog?.removeEventListener("keydown",trap);prior?.focus?.(); };
      }, [busy,onClose]);
      return h("div", { className: "oh-modal-backdrop" }, h("section", { id: "oh-sim-dialog", className: "oh-order-dialog", role: "dialog", "aria-modal": true, "aria-labelledby": "oh-order-title", tabIndex: -1 },
        h("div", { className: "oh-order-head" }, h("div", null, h("div", { className: "oh-eyebrow" }, "PAPER TRADING / CONFIRMATION"),
          h("h3", { id: "oh-order-title" }, t(order ? "confirmSimOrder" : "prepareSimOrder"))), h("button", { type: "button", className: "oh-link-btn", disabled: busy, "aria-label": t("closeDialog"), onClick: onClose }, "×")),
        h("div", { className: "oh-simulation-label" }, t("simulationOnly")),
        h("div", { className: "oh-order-stock" }, h("b", null, order?.name ?? draft.name), h("span", null, order?.code ?? draft.code),
          h("em", null, t((order?.side ?? draft.side) === "sell" ? "sellSimulation" : "buySimulation"))),
        order ? h("div", { className: "oh-order-review" },
          [["stockPrice", "¥" + numberText(order.price)], ["orderShares", order.shares], ["orderAmount", fmtMoney(order.amount)], ["orderFees", "¥" + numberText(order.fee)],
            ["cashImpact", "¥" + numberText(order.cashChange)], ["quoteTime", order.quoteTime], ["quoteExpires", timeText(order.expiresAt)]].map(([key,value]) => h("div", { key }, h("span", null, t(key)), h("b", null, String(value)))))
          : h("div", { className: "oh-field" }, h("label", { htmlFor: "oh-order-shares" }, t("orderShares")), h("input", { id: "oh-order-shares", type: "number", min: 100, step: 100, value: shares, disabled: busy || Boolean(draft.orderId), onChange: (event) => setShares(event.target.value) })),
        h("p", { className: "oh-inline-note" }, t(order ? "confirmPriceNotice" : "preparePriceNotice")),
        error ? h("div", { className: "oh-dashboard-notice error", role: "alert" }, error) : null,
        h("div", { className: "oh-order-actions" }, h("button", { type: "button", className: "oh-btn", disabled: busy, onClick: order || draft.orderId ? cancel : onClose }, t(order || draft.orderId ? "cancelOrder" : "cancelAction")),
          h("button", { type: "button", className: "oh-btn primary", disabled: busy, onClick: order ? confirm : prepare }, t(busy ? "processingOrder" : order ? "confirmSimOrder" : "reviewLiveQuote"))),
        order ? h("button", { type: "button", className: "oh-link-btn oh-requote", disabled: busy, onClick: () => run(async () => setReview(await data.review(order.id))) }, t("requote")) : null));
    }
    function SimulationAccount({ account, data, onOrder, t, busy }) {
      if (!account) return null;
      const entries = [["simCash",fmtMoney(account.cash)], ["simEquity",fmtMoney(account.equity)], ["unrealizedPnl",numberText(account.unrealizedPnl)], ["realizedPnl",numberText(account.realizedPnl)]];
      return h("section", { className: "oh-section oh-account", "aria-label": t("simAccount") },
        h("div", { className: "oh-section-head" }, h("div", { className: "oh-section-title" }, h("span", { className: "oh-section-num" }, "PAPER ACCOUNT"), h("h3", null, t("simAccount"))),
          h("button", { type: "button", className: "oh-btn", disabled: busy, onClick: () => { void data.refreshPnl().catch(() => {}); } }, t("refreshPnl"))),
        h("div", { className: "oh-account-stats" }, entries.map(([key,value]) => h("div", { key }, h("span", null, t(key)), h("b", null, value)))),
        h("p", { className: "oh-account-note" }, t("accountNotice") + " " + t("initialCapital") + fmtMoney(account.initialCapital)),
        account.positions.length ? h("div", { className: "oh-table-wrap" }, h("table", { className: "oh-history-table" }, h("thead", null, h("tr", null,
          ["stockName","positionShares","availableShares","costPrice","markPrice","unrealizedPnl","historyAction"].map((key) => h("th", { key }, t(key))))),
          h("tbody", null, account.positions.map((p) => h("tr", { key: p.code }, h("td", null, h("b", null, p.name || p.code), h("small", null, p.code)),
            h("td", null, p.shares), h("td", null, p.availableShares), h("td", null, numberText(p.averageCost)), h("td", null, numberText(p.price), h("small", null, p.quoteTime || t("fillPriceFallback"))),
            h("td", { className: p.unrealizedPnl >= 0 ? "oh-positive" : "oh-negative" }, numberText(p.unrealizedPnl)), h("td", null, h("button", { type: "button", className: "oh-link-btn", disabled: busy || p.availableShares < 100,
              onClick: () => onOrder({ code:p.code,name:p.name,side:"sell",shares:Math.floor(p.availableShares/100)*100 }) }, t("sellSimulation"))))))))
          : h("div", { className: "oh-dashboard-empty small" }, t("noPositions")),
        h("details", { className: "oh-account-details", open: account.orders.some((o) => o.status === "pending") }, h("summary", null, t("orderRecords") + ` (${account.orders.length})`),
          account.orders.length ? h("div", { className: "oh-table-wrap" }, h("table", { className: "oh-history-table" }, h("thead", null, h("tr", null,
            ["historyDate","stockName","orderSide","orderShares","stockPrice","orderStatus","historyAction"].map((key)=>h("th",{key},t(key))))),
            h("tbody",null,account.orders.map((o)=>h("tr",{key:o.id},h("td",null,o.tradeDate),h("td",null,o.name||o.code),h("td",null,t(o.side==="buy"?"buySimulation":"sellSimulation")),
              h("td",null,o.shares),h("td",null,numberText(o.price)),h("td",null,t("order_"+o.status)),h("td",null,["pending","expired"].includes(o.status)?h("button",{type:"button",className:"oh-link-btn",disabled:busy,
                onClick:()=>onOrder({orderId:o.id,code:o.code,name:o.name,side:o.side,shares:o.shares})},t("reviewOrder")):"—")))))) : h("div",{className:"oh-dashboard-empty small"},t("noOrders"))),
        null);
    }

    function HoldingsHistory({ account, t }) {
      const records = account?.pnlRecords ?? [], valuations = account?.valuations ?? [];
      const seen = new Set(), valuationRows = [];
      for (const v of valuations) for (const p of v.positions ?? []) {
        const key = JSON.stringify([p.code, p.shares, p.cost, p.price, p.quoteTime, p.unrealizedPnl]);
        if (seen.has(key)) continue;
        seen.add(key); valuationRows.push({ ...p, snapshotTime: v.valuedAt, key });
      }
      const timestamp = (value) => value ? new Intl.DateTimeFormat("zh-CN", { timeZone: "Asia/Shanghai", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" }).format(new Date(value)) : "—";
      return h("section", { className: "oh-section", "aria-labelledby": "oh-holdings-history-title" },
        h("div", { className: "oh-section-head" }, h("div", { className: "oh-section-title" }, h("span", { className: "oh-section-num" }, "P&L HISTORY"),
          h("h3", { id: "oh-holdings-history-title" }, t("holdingsHistory")))),
        h("h4", { className: "oh-pnl-heading" }, t("pnlRecords")),
        records.length ? h("div", { className: "oh-table-wrap" }, h("table", { className: "oh-history-table" },
          h("thead", null, h("tr", null, ["historyDate", "stockName", "orderShares", "realizedPnl"].map((key) => h("th", { key, scope: "col" }, t(key))))),
          h("tbody", null, records.map((p) => h("tr", { key: p.id }, h("td", null, p.tradeDate), h("td", null, h("b", null, p.name || p.code), h("small", null, p.code)),
            h("td", null, p.shares), h("td", { className: p.pnl >= 0 ? "oh-positive" : "oh-negative" }, numberText(p.pnl)))))))
          : h("div", { className: "oh-dashboard-empty small" }, t("noRealizedPnl")),
        h("h4", { className: "oh-pnl-heading" }, t("valuationHistory")),
        valuationRows.length ? h("div", { className: "oh-table-wrap" }, h("table", { className: "oh-history-table" },
          h("thead", null, h("tr", null, ["valuationTime", "stockName", "positionShares", "markPrice", "unrealizedPnl"].map((key) => h("th", { key, scope: "col" }, t(key))))),
          h("tbody", null, valuationRows.map((p) => h("tr", { key: p.key },
            h("td", null, timestamp(p.snapshotTime)), h("td", null, h("b", null, p.name || p.code), h("small", null, p.code)), h("td", null, p.shares),
            h("td", null, numberText(p.price), h("small", null, p.quoteTime)), h("td", { className: p.unrealizedPnl >= 0 ? "oh-positive" : "oh-negative" }, numberText(p.unrealizedPnl))))
          )))
          : h("div", { className: "oh-dashboard-empty small" }, t("noValuations")));
    }

    function DashboardHome({ ctx, t, data, onSettings, onBacktest, workspaceChoice, onWorkspaceChange }) {
      const catalogSource = ctx.sessions?.list ?? ctx.get("sessions")?.list;
      const activeSource = ctx.uiSession?.adapter?.current ?? ctx.get("uiSession")?.adapter?.current;
      const fallback = React.useMemo(() => ({ getSnapshot: () => ({ ids: [], byId: {} }), subscribe: () => () => {} }), []);
      const catalog = useSnapshot(catalogSource ?? fallback), active = useSnapshot(activeSource ?? fallback);
      const available = (catalog.ids ?? []).map((id) => catalog.byId[id]).filter((row) => row && row.origin !== "subagent");
      const byDirectory = new Map();
      for (const row of available) {
        if (typeof row.cwd !== "string" || !row.cwd.trim()) continue;
        const key = row.cwd.replace(/\/+$/, "") || "/";
        const prior = byDirectory.get(key);
        if (!prior || row.id === active.key || (prior.id !== active.key && (row.retainedBy?.mainView ?? 0) > 0)) byDirectory.set(key, { ...row, key });
      }
      const workspaces = [...byDirectory.values()];
      const selectedSession = workspaces.find((row) => row.key === workspaceChoice)
        ?? workspaces.find((row) => row.id === active.key)
        ?? workspaces.find((row) => (row.retainedBy?.mainView ?? 0) > 0)
        ?? workspaces[0];
      const form = pickForm(configService(ctx)).form;
      const configSnapshot = useSnapshot(form), config = configSnapshot.value ?? {};
      const dashboard = useSnapshot(data);
      const [orderDraft, setOrderDraft] = React.useState(null);
      const [historyView, setHistoryView] = React.useState(null);
      React.useEffect(() => {
        const input = { sessionId: selectedSession?.id, cwd: selectedSession?.cwd, stateDir: config.stateDir ?? ".overnight-hold" };
        void data.load(input);
        const timer = setInterval(() => { void data.refresh(); }, 30000);
        return () => clearInterval(timer);
      }, [selectedSession?.id, selectedSession?.cwd, config.stateDir, data]);
      const selected = dashboard.selected, screen = selected?.screen, plan = selected?.plan;
      const isLatest = selected?.record.id === dashboard.latestId;
      const top = screen?.top ?? [], positions = Math.max(1, Number(screen?.paramsForPlan?.topN ?? config.topN ?? 3));
      const recommendations = top.slice(0, positions);
      const allocations = new Map((plan?.allocation ?? []).map((item) => [item.code, item]));
      const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Shanghai" }).format(new Date());
      const stale = screen && screen.tradeDate !== today;
      const openOrder = (draft) => setOrderDraft({ ...draft, sessionId: selectedSession?.id, recommendationId: draft.side === "buy" ? selected?.record.id : undefined });
      React.useEffect(() => { setOrderDraft(null); }, [selectedSession?.id]);
      const stats = [{ label: "recommendCount", value: recommendations.length }, { label: "highestScore", value: top.length ? numberText(top[0].score ?? top[0].quant_score, 0) : "—" },
        { label: "planAmount", value: plan ? fmtMoney(plan.deployed) : "—" }, { label: "historyTitle", value: dashboard.records.length }];
      return h("div", { className: "oh-page oh-dashboard" }, h(StyleTag), h("div", { className: "oh-shell" },
        h("header", { className: "oh-head" }, h("div", { className: "oh-heading" }, h("div", { className: "oh-mark" }, h(PanelIcon)),
          h("div", null, h("div", { className: "oh-eyebrow" }, "OVERNIGHT / HOLDINGS"), h("h2", { className: "oh-title" }, t("dashboardTitle")), h("div", { className: "oh-sub" }, t("dashboardSubtitle")))),
          h("div", { className: "oh-dashboard-actions" }, h("button", { type: "button", className: "oh-btn oh-generate-btn", disabled: dashboard.busy || !selectedSession, onClick: () => { void data.generate().catch(() => {}); } }, t(dashboard.busy ? "processingOrder" : "generatePicks")), h("button", { type: "button", className: "oh-btn", disabled: dashboard.status === "loading" || dashboard.busy, onClick: () => data.refresh() }, t("refreshRecords")),
            h("button", { type: "button", className: "oh-btn", disabled: dashboard.busy || Boolean(orderDraft), onClick: onBacktest }, t("backtestTitle")),
            h("button", { type: "button", className: "oh-btn primary", onClick: onSettings }, t("settingsTitle")))),
        h("div", { className: "oh-dashboard-context" },
          h("div", { className: "oh-workspace-select" }, h("label", { htmlFor: "oh-workspace" }, t("workspaceLabel")),
            h("select", { id: "oh-workspace", "aria-label": t("workspaceLabel"), title: selectedSession?.cwd,
              value: selectedSession?.key ?? "", disabled: dashboard.busy || Boolean(orderDraft) || !workspaces.length,
              onChange: (event) => {
                if (dashboard.busy || orderDraft) return;
                const workspace = workspaces.find((row) => row.key === event.target.value);
                if (!workspace || workspace.key === selectedSession?.key) return;
                onWorkspaceChange(workspace.key); setHistoryView(null);
                return data.load({ sessionId: workspace.id, cwd: workspace.cwd, stateDir: config.stateDir ?? ".overnight-hold" });
              } },
              workspaces.length ? workspaces.map((row) => h("option", { key: row.key, value: row.key }, row.cwd)) : h("option", { value: "" }, t("noWorkspace")))),
          h("nav", { className: "oh-history-nav", "aria-label": t("historyNavigation") },
            [["recommendations", "historyTitle"], ["pnl", "holdingsHistory"]].map(([view, label]) =>
              h("button", { key: view, type: "button", className: "oh-btn", "aria-expanded": historyView === view, "aria-controls": "oh-history-panel",
                onClick: () => setHistoryView(historyView === view ? null : view) }, t(label)))),
          h("span", { className: "oh-muted" }, dashboard.status === "loading" ? t("readingRecords") : screen ? screen.tradeDate + " · " + timeText(screen.generatedAt) : t("waitingForScreen"))),
        historyView ? h("div", { id: "oh-history-panel", className: "oh-history-panel" }, historyView === "recommendations"
          ? h(RecommendationHistory, { records: dashboard.records, selectedId: selected?.record.id, onSelect: (id) => { void data.select(id); setHistoryView(null); }, t })
          : h(HoldingsHistory, { account: dashboard.account, t })) : null,
        h("div", { className: "oh-stats" }, stats.map((stat) => h("div", { className: "oh-stat", key: stat.label }, h("span", { className: "oh-stat-label" }, t(stat.label)), h("b", null, stat.value)))),
        dashboard.error ? h("div", { className: "oh-dashboard-notice error", role: "alert" }, t("readFailed") + dashboard.error) : null,
        stale ? h("div", { className: "oh-dashboard-notice" }, t("historicalNotice") + screen.tradeDate) : null,
        [...(dashboard.warnings ?? []), ...(screen?.warnings ?? [])].map((warning, i) => h("div", { className: "oh-dashboard-notice", key: i }, warning)),
        h("div", { className: "oh-dashboard-section-head" }, h("div", null, h("h3", null, t("recommendTitle")),
          h("p", null, screen ? `${screen.board_name ?? ""} · ${screen.source ?? ""} · ` + t("screenedLabel") + (screen.total ?? 0) : t("recommendHint"))),
          h("div", { className: "oh-dashboard-section-actions" }, selected ? h("span", { className: "oh-section-tag" }, t(isLatest ? "latestRecord" : "historicalRecord")) : null,
            selected && !isLatest ? h("button", { type: "button", className: "oh-link-btn", onClick: () => data.latest() }, t("backToLatest")) : null)),
        recommendations.length ? h("div", { className: "oh-recommendations" }, recommendations.map((pick) => h(RecommendationCard, { key: pick.code, pick, allocation: allocations.get(pick.code), t, onOrder: openOrder, canTrade: !stale && isLatest, busy: dashboard.busy })))
          : h("div", { className: "oh-dashboard-empty" }, h("strong", null, screen ? t("emptyPosition") : t("noRecommendations")),
            h("p", null, screen ? t("emptyPositionHint") : t("noRecommendationsHint"))),
        screen && top.length > recommendations.length ? h("details", { className: "oh-candidates" }, h("summary", null, t("allCandidates") + ` (${top.length})`),
          h("div", { className: "oh-table-wrap" }, h("table", { className: "oh-history-table" }, h("thead", null, h("tr", null, ["stockName", "stockPrice", "stockChange", "stockScore", "volumeShort", "turnoverShort"].map((key) => h("th", { key }, t(key))))),
            h("tbody", null, top.map((pick) => h("tr", { key: pick.code }, h("td", null, h("b", null, pick.name || pick.code), h("small", null, pick.code)),
              h("td", null, numberText(pick.price)), h("td", null, pctText(pick.pct ?? pick.pctChange)), h("td", null, numberText(pick.score, 0)),
              h("td", null, numberText(pick.vol_ratio ?? pick.volumeRatio)), h("td", null, numberText(pick.turnover ?? pick.turnoverRate) + "%"))))))) : null,
        screen?.dataGaps?.length ? h("details", { className: "oh-candidates" }, h("summary", null, t("dataGapsLabel") + ` (${screen.dataGaps.length})`), h("ul", { className: "oh-data-gaps" }, screen.dataGaps.map((gap, i) => h("li", { key: i }, gap)))) : null,
        plan ? h("section", { className: "oh-dashboard-plan" }, h("div", null, h("h3", null, t("planSummary")), h("p", null, t("cashRemaining") + " " + fmtMoney(plan.cashLeft))),
          h("div", null, (plan.rules ?? []).map((rule, i) => h("p", { key: i }, rule)))) : null,
        h(SimulationAccount, { account: dashboard.account, data, onOrder: openOrder, t, busy: dashboard.busy }),
        h("footer", { className: "oh-dashboard-footer" }, t("dashboardFoot")),
        orderDraft && orderDraft.sessionId === selectedSession?.id ? h(OrderDialog, { key: orderDraft.orderId ?? orderDraft.code + orderDraft.side, draft: orderDraft, data, t, onClose: () => setOrderDraft(null) }) : null));
    }

    function BacktestPage({ ctx, t, data, workspaceChoice, onWorkspaceChange, onBack }) {
      const fallback = React.useMemo(() => ({ getSnapshot: () => ({ ids: [], byId: {} }), subscribe: () => () => {} }), []);
      const catalog = useSnapshot(ctx.sessions?.list ?? fallback), active = useSnapshot(ctx.uiSession?.adapter?.current ?? fallback);
      const byDirectory = new Map();
      for (const id of catalog.ids ?? []) {
        const row = catalog.byId[id];
        if (!row || row.origin === "subagent" || typeof row.cwd !== "string" || !row.cwd.trim()) continue;
        const key = row.cwd.replace(/\/+$/, "") || "/", prior = byDirectory.get(key);
        if (!prior || id === active.key || prior.id !== active.key && (row.retainedBy?.mainView ?? 0) > 0) byDirectory.set(key, { ...row, key });
      }
      const workspaces = [...byDirectory.values()], session = workspaces.find((s) => s.key === workspaceChoice) ?? workspaces.find((s) => s.id === active.key) ?? workspaces.find((s) => s.retainedBy?.mainView) ?? workspaces[0];
      const config = useSnapshot(pickForm(configService(ctx)).form).value ?? {};
      const [form, setForm] = React.useState(() => ({ inputFile: "", startDate: "", endDate: "", capital: String(config.capital ?? 100000), topN: String(config.topN ?? 3), signalTime: "14:50", slippageBps: "5" }));
      const [state, setState] = React.useState({ busy: false, error: null, records: [], result: null, daily: [], trades: [], tradeTotal: 0, tradeOffset: 0, historyWarnings: [] });
      const [dayPage, setDayPage] = React.useState(0);
      const request = (args) => ({ ...args, sessionId: session?.id });
      const readResult = async (runId, signal) => {
        const [result, curve, trades] = await Promise.all([
          data.backtestGet(request({ runId }), signal), data.backtestGet(request({ runId, section: "daily", limit: 1000 }), signal), data.backtestGet(request({ runId, section: "trades", limit: 100 }), signal),
        ]);
        const daily = [...curve.rows];
        for (let offset = daily.length; offset < curve.total; offset += 1000) daily.push(...(await data.backtestGet(request({ runId, section: "daily", offset, limit: 1000 }), signal)).rows);
        return { result, daily, trades: trades.rows, tradeTotal: trades.total, tradeOffset: 0 };
      };
      React.useEffect(() => {
        const controller = new AbortController();
        setState({ busy: Boolean(session?.id), error: null, records: [], result: null, daily: [], trades: [], tradeTotal: 0, tradeOffset: 0, historyWarnings: [] }); setDayPage(0);
        if (session?.id) void data.backtestList(request({ limit: 1000 }), controller.signal).then(async (history) => {
          const selected = history.records[0] ? await readResult(history.records[0].runId, controller.signal) : {};
          if (!controller.signal.aborted) setState((s) => ({ ...s, ...selected, records: history.records, historyWarnings: history.warnings, busy: false }));
        }).catch((error) => { if (!controller.signal.aborted) setState((s) => ({ ...s, busy: false, error: error.message })); });
        return () => controller.abort();
      }, [session?.id, data]);
      const run = async (event) => {
        event.preventDefault();
        if (state.busy || !session) return;
        setState((s) => ({ ...s, busy: true, error: null }));
        try {
          const args = { inputFile: form.inputFile, capital: Number(form.capital), topN: Number(form.topN), signalTime: form.signalTime, slippageBps: Number(form.slippageBps),
            ...(form.startDate ? { startDate: form.startDate } : {}), ...(form.endDate ? { endDate: form.endDate } : {}) };
          const result = await data.backtestRun(request(args));
          const [selected, history] = await Promise.all([readResult(result.runId), data.backtestList(request({ limit: 1000 }))]);
          setState((s) => ({ ...s, ...selected, records: history.records, historyWarnings: history.warnings, busy: false })); setDayPage(0);
        } catch (error) { setState((s) => ({ ...s, busy: false, error: error.message })); }
      };
      const select = async (runId) => {
        setState((s) => ({ ...s, busy: true, error: null }));
        try { const selected = await readResult(runId); setState((s) => ({ ...s, ...selected, busy: false })); setDayPage(0); }
        catch (error) { setState((s) => ({ ...s, busy: false, error: error.message })); }
      };
      const tradePage = async (offset) => {
        setState((s) => ({ ...s, busy: true, error: null }));
        try { const page = await data.backtestGet(request({ runId: state.result.runId, section: "trades", offset, limit: 100 })); setState((s) => ({ ...s, trades: page.rows, tradeOffset: offset, busy: false })); }
        catch (error) { setState((s) => ({ ...s, busy: false, error: error.message })); }
      };
      const download = async (format, section) => {
        setState((s) => ({ ...s, busy: true, error: null }));
        try {
          const file = await data.backtestGet(request({ runId: state.result.runId, format, ...(section ? { section } : {}) }));
          const url = URL.createObjectURL(new Blob([file.text], { type: file.mimeType })), link = document.createElement("a");
          try { link.href = url; link.download = file.filename; document.body.append(link); link.click(); } finally { link.remove(); URL.revokeObjectURL(url); }
          setState((s) => ({ ...s, busy: false }));
        } catch (error) { setState((s) => ({ ...s, busy: false, error: error.message })); }
      };
      const field = (key, label, type = "text", extra = {}) => h("label", { className: key === "inputFile" ? "wide" : "", key }, t(label),
        h("input", { id: "oh-backtest-" + key, name: key, type, value: form[key], disabled: state.busy, ...extra,
          onChange: (event) => setForm((s) => ({ ...s, [key]: event.target.value })) }));
      const result = state.result, summary = result?.summary, curve = state.daily;
      const series = result ? [summary.initialCapital, ...curve.map((row) => row.equity)] : [];
      const low = series.length ? Math.min(...series) : 0, high = series.length ? Math.max(...series) : 1;
      const graph = series.map((value, i) => `${i ? "L" : "M"}${10 + i / Math.max(1, series.length - 1) * 780},${170 - (value - low) / Math.max(1, high - low) * 150}`).join(" ");
      const source = result?.source;
      return h("div", { className: "oh-page oh-dashboard oh-backtest" }, h(StyleTag), h("div", { className: "oh-shell" },
        h("header", { className: "oh-head" }, h("div", null, h("div", { className: "oh-eyebrow" }, "OVERNIGHT / BACKTEST"), h("h2", { className: "oh-title" }, t("backtestTitle")), h("p", { className: "oh-sub" }, t("backtestSubtitle"))),
          h("button", { type: "button", className: "oh-btn", disabled: state.busy, onClick: onBack }, t("backDashboard"))),
        h("div", { className: "oh-dashboard-context" }, h("div", { className: "oh-workspace-select" }, h("label", { htmlFor: "oh-backtest-workspace" }, t("workspaceLabel")),
          h("select", { id: "oh-backtest-workspace", value: session?.key ?? "", disabled: state.busy, onChange: (event) => onWorkspaceChange(event.target.value) },
            workspaces.map((row) => h("option", { key: row.key, value: row.key }, row.cwd))))),
        h("form", { className: "oh-section", onSubmit: run }, h("div", { className: "oh-section-head" }, h("h3", null, t("backtestRun")),
          h("button", { type: "submit", className: "oh-btn primary", disabled: state.busy || !session || !form.inputFile }, t(state.busy ? "backtestRunning" : "backtestRun"))),
          h("div", { className: "oh-backtest-form" }, field("inputFile", "backtestInput", "text", { required: true, placeholder: "data/backtest.json" }),
            field("startDate", "backtestStart", "date"), field("endDate", "backtestEnd", "date"), field("signalTime", "backtestSignal", "time", { required: true }),
            field("capital", "backtestCapital", "number", { min: 0.01, step: 0.01, required: true }), field("topN", "backtestTopN", "number", { min: 1, max: 10, step: 1, required: true }),
            field("slippageBps", "backtestSlippage", "number", { min: 0, max: 100, step: 0.1, required: true }),
            h("p", { className: "oh-inline-note" }, t("backtestHint")), h("p", { className: "oh-inline-note" }, t("backtestRule")))),
        state.error ? h("div", { className: "oh-dashboard-notice error", role: "alert" }, state.error) : null,
        h("div", { className: "oh-backtest-history" }, h("label", { htmlFor: "oh-backtest-history" }, t("backtestHistory")),
          h("select", { id: "oh-backtest-history", disabled: state.busy || !state.records.length, value: result?.runId ?? "", onChange: (event) => { void select(event.target.value); } },
            state.records.length ? state.records.map((row) => h("option", { key: row.runId, value: row.runId }, row.startDate + " — " + row.endDate + " · " + pctText(row.summary.totalReturnPct) + " · " + timeText(row.generatedAt))) : h("option", { value: "" }, t("backtestEmpty")))),
        ...state.historyWarnings.map((warning, i) => h("div", { key: "history-" + i, className: "oh-dashboard-notice" }, warning)),
        result ? h("div", null,
          h("div", { className: "oh-stats" }, [
            ["backtestReturn", pctText(summary.totalReturnPct)], ["backtestDrawdown", pctText(-summary.maxDrawdownPct)], ["backtestWinRate", pctText(summary.winRatePct)], ["backtestEquity", fmtMoney(summary.finalEquity)],
          ].map(([label, value]) => h("div", { className: "oh-stat", key: label }, h("span", { className: "oh-stat-label" }, t(label)), h("b", null, value)))),
          h("div", { className: "oh-dashboard-section-head" }, h("p", { className: "oh-muted" }, t("backtestSource") + ": " + (typeof source === "string" ? source : source?.name ?? "—") + " · " + result.actualStartDate + " — " + result.actualEndDate),
            h("div", { className: "oh-dashboard-section-actions" }, [["json"], ["csv", "trades"], ["csv", "daily"]].map(([format, section]) => h("button", { type: "button", className: "oh-btn", key: section ?? format, disabled: state.busy, onClick: () => download(format, section) }, t("backtestExport") + " " + (section ? t(section === "trades" ? "backtestTrades" : "backtestDaily") + " CSV" : "JSON"))))),
          ...result.warnings.map((warning, i) => h("div", { className: "oh-dashboard-notice", key: i }, warning)),
          h("section", { className: "oh-section" }, h("div", { className: "oh-section-head" }, h("h3", null, t("backtestCurve"))), h("div", { className: "oh-backtest-chart" },
            h("svg", { viewBox: "0 0 800 190", role: "img", "aria-label": t("backtestCurve") }, h("line", { x1: 10, y1: 170, x2: 790, y2: 170, stroke: "currentColor", opacity: 0.2 }), h("path", { d: graph, fill: "none", stroke: "currentColor", strokeWidth: 2.5 })),
            h("div", { className: "oh-backtest-axis" }, h("span", null, result.actualStartDate + " · " + fmtMoney(low)), h("span", null, result.actualEndDate + " · " + fmtMoney(high))))),
          h("section", { className: "oh-section" }, h("div", { className: "oh-section-head" }, h("h3", null, t("backtestDaily"))),
            h("div", { className: "oh-table-wrap" }, h("table", { className: "oh-history-table" }, h("thead", null, h("tr", null, ["backtestDate", "backtestEquity", "backtestCash", "backtestReturn", "historyPicks", "historyAction"].map((key) => h("th", { key }, t(key))))),
              h("tbody", null, curve.slice(dayPage * 10, dayPage * 10 + 10).map((day) => h("tr", { key: day.tradeDate }, h("td", null, day.tradeDate), h("td", null, numberText(day.equity)), h("td", null, numberText(day.cash)), h("td", null, pctText(day.returnPct)),
                h("td", null, day.top.slice(0, result.paramsSnapshot.topN).map((p) => p.name || p.code).join(" / ") || t("emptyPosition")),
                h("td", null, h("details", null, h("summary", null, t("historyAction")),
                  day.top.map((pick) => h("p", { key: pick.code }, pick.code + " " + pick.name + " · " + pick.score + "/100", h("small", null, Object.values(pick.steps).map((step) => step.name + " " + step.score + ": " + step.desc).join("；")))),
                  day.fills.map((fill, i) => h("p", { key: "fill-" + i }, fill.code + " " + t(fill.side === "buy" ? "backtestBuy" : "backtestSell") + " " + fill.time + " · " + fill.shares + " @ " + numberText(fill.price))),
                  day.skipped.map((item, i) => h("p", { key: "skip-" + i }, t("backtestSkipped") + ": " + item.code + " " + item.reason)),
                  day.warnings.map((warning, i) => h("p", { key: "warning-" + i }, warning))))))))),
            h("div", { className: "oh-pagination" }, h("button", { type: "button", className: "oh-btn", disabled: dayPage === 0, onClick: () => setDayPage(dayPage - 1) }, t("backtestPrevious")),
              h("span", null, (dayPage + 1) + " / " + Math.max(1, Math.ceil(curve.length / 10))), h("button", { type: "button", className: "oh-btn", disabled: (dayPage + 1) * 10 >= curve.length, onClick: () => setDayPage(dayPage + 1) }, t("backtestNext")))),
          h("section", { className: "oh-section" }, h("div", { className: "oh-section-head" }, h("h3", null, t("backtestTrades")), h("span", { className: "oh-section-tag" }, state.tradeTotal)),
            state.trades.length ? h("div", { className: "oh-table-wrap" }, h("table", { className: "oh-history-table" }, h("thead", null, h("tr", null, ["stockName", "backtestBuy", "backtestSell", "backtestNetPnl", "backtestReason"].map((key) => h("th", { key }, t(key))))),
              h("tbody", null, state.trades.map((trade, i) => h("tr", { key: i }, h("td", null, trade.name || trade.code, h("small", null, trade.code + " · " + trade.shares)),
                h("td", null, trade.buyDate + " " + trade.buyTime, h("small", null, numberText(trade.buyPrice))), h("td", null, trade.sellDate + " " + trade.sellTime, h("small", null, numberText(trade.sellPrice))),
                h("td", null, numberText(trade.netPnl), h("small", null, pctText(trade.returnPct))), h("td", null, trade.exitReason)))))) : h("p", { className: "oh-account-note" }, t("backtestNoTrades")),
            h("div", { className: "oh-pagination" }, h("button", { type: "button", className: "oh-btn", disabled: state.busy || !state.tradeOffset, onClick: () => { void tradePage(state.tradeOffset - 100); } }, t("backtestPrevious")),
              h("span", null, (Math.floor(state.tradeOffset / 100) + 1) + " / " + Math.max(1, Math.ceil(state.tradeTotal / 100))), h("button", { type: "button", className: "oh-btn", disabled: state.busy || state.tradeOffset + 100 >= state.tradeTotal, onClick: () => { void tradePage(state.tradeOffset + 100); } }, t("backtestNext")))),
          result.positions.length ? h("section", { className: "oh-section" }, h("div", { className: "oh-section-head" }, h("h3", null, t("backtestOpen"))), h("div", { className: "oh-table-wrap" }, h("table", { className: "oh-history-table" },
            h("tbody", null, result.positions.map((position) => h("tr", { key: position.code }, h("td", null, position.name || position.code), h("td", null, position.shares), h("td", null, numberText(position.markPrice)), h("td", null, numberText(position.unrealizedPnl)))))))) : null,
        ) : h("div", { className: "oh-backtest-empty" }, t("backtestEmpty")),
        h("footer", { className: "oh-dashboard-footer" }, t("backtestRule"))));
    }

    function StrategyPage({ ctx, t, data }) {
      const [page, setPage] = React.useState("home");
      const [workspaceChoice, setWorkspaceChoice] = React.useState(null);
      if (page === "backtest") return h(BacktestPage, { ctx, t, data, workspaceChoice, onWorkspaceChange: setWorkspaceChoice, onBack: () => setPage("home") });
      if (page === "settings") {
        const service = configService(ctx);
        if (!service) return h("div", { className: "oh-page" }, h(StyleTag), h("div", { className: "oh-empty" }, t("noServiceHint")));
        const picked = pickForm(service);
        return h("div", { className: "oh-settings-page" }, h("div", { className: "oh-settings-back" },
          h("button", { type: "button", onClick: () => setPage("home") }, t("backDashboard"))), h(ConfigEditor, { form: picked.form, t, served: picked.served }));
      }
      return h(DashboardHome, { ctx, t, data, workspaceChoice, onWorkspaceChange: setWorkspaceChoice, onSettings: () => setPage("settings"), onBacktest: () => setPage("backtest") });
    }

    /** Registration into plugins.row.config, keyed by bundle package and row id. */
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
