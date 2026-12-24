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
