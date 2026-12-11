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
  "scoreHint": "固定100分制：①5分 · ②10分 · ③10分 · ④仅过滤 · ⑤–⑧各15分 · 外内比10分 · 现价≥今开5分。深度条件未勾选时参与评分；勾选后未满足或缺数据均剔除。",
  "sourceHint": "腾讯财经：全板快照 → 日K与分时 → 八步评分。候选榜数量与实际持股数量独立设置。",
  "invalid": "参数无效：请检查数值范围及上下限。",
  "workspace": "策略工作台",
  "heroSubtitle": "尾盘筛选，次日执行。把持仓纪律写进参数。",
  "sourceBadge": "腾讯财经 · 行情源",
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
  "sourceBody": "腾讯快照、前复权日 K 与当日分时。筛选结果与建仓计划在对话中查看。",
  "navFilters": "筛选范围",
  "navDeep": "八步条件",
  "navSizing": "资金仓位",
  "navPlan": "交易纪律",
  "unitBillion": "亿",
  "unitYuan": "元"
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
  "scoreHint": "Fixed 100-point scoring. Optional deep checks affect scores; required checks reject failures and missing data.",
  "sourceHint": "Tencent Finance: quotes → daily bars and intraday → eight-step scoring. Candidates and positions have separate counts.",
  "invalid": "Invalid parameters: check bounds and lower/upper ranges.",
  "workspace": "STRATEGY WORKSPACE",
  "heroSubtitle": "Screen at the close. Execute your discipline the next morning.",
  "sourceBadge": "Tencent Finance · Data source",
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
  "sourceBody": "Tencent quotes, adjusted daily bars and intraday data. View screens and plans in the conversation.",
  "navFilters": "Screening",
  "navDeep": "Eight-step checks",
  "navSizing": "Capital & sizing",
  "navPlan": "Trade discipline",
  "unitBillion": "100M",
  "unitYuan": "CNY"
};

    const FIELD_META = {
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
`;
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
      const names = { cyb: "boardCyb", main: "boardMain", all: "boardAll" };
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
            h("div", { className: "oh-head-meta" }, h("span", { className: "oh-source" }, t("sourceBadge")),
              h("span", { className: "oh-status " + (!writable ? "readonly" : dirty ? "dirty" : "") }, !writable ? t("statusReadonly") : dirty ? t("pending") : t("synced")))),
          h("div", { className: "oh-stats" }, statTiles.map((tile) => h("div", { className: "oh-stat", key: tile.label },
            h("span", { className: "oh-stat-label" }, tile.label), h("b", null, tile.value), h("small", null, tile.foot)))),
          h("nav", { className: "oh-nav", "aria-label": t("workspace") }, ["Filters", "Deep", "Sizing", "Plan"].map((key, i) =>
            h("a", { key, href: "#oh-section-" + key.toLowerCase() }, h("em", null, "0" + (i + 1)), t("nav" + key)))),
          h("div", { className: "oh-layout" }, h("main", { className: "oh-content" },
            h(Section, { id: "oh-section-filters", number: "01", title: t("filtersTitle"), description: t("scopeDesc"), tag: t("filterTag") },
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
    function StrategyPage({ ctx, t }) {
      const service = configService(ctx);
      if (!service) {
        return h("div", { className: "oh-page" }, h(StyleTag), h("div", { className: "oh-empty" }, t("noServiceHint")));
      }
      const picked = pickForm(service);
      const form = picked.form;
      return h(ConfigEditor, { form, t, served: picked.served });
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
      inject: ["slots", "locale", "configForms"],
      apply(ctx) {
        ctx.effect(() => ctx.locale.register(NS, { zh, en }), "dsh-overnight-hold: dictionaries");
        const t = ctx.locale.bind(NS);

        ctx.slots.inject("main", () =>
          ctx.slots.register({ name: "main", key: PANEL_ID, locale: NS }, () => h(StrategyPage, { ctx, t })),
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