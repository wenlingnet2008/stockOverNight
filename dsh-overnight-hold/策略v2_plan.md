# A 股隔夜持股推荐策略优化实施计划

## Goal Description

针对 `/Users/wilsonxu/stockOverNight/dsh-overnight-hold` 现有的「尾盘八步法」选股、评分、建仓与复盘链路，分阶段解决以下核心策略问题，提升实盘信号质量与风险控制能力：

1. **P0（策略止血 · 零外部依赖）**：修复第⑧步不防尾盘冲高回落/长上影线、第⑥步不防高位超买乖离率过大、同分排序按最大量比自相矛盾、创业板漏扫 `sz302` 号段、科创板错误对标上证指数，以及 `buildPlan` 无最低入围分门槛的问题。
2. **P1（核心提胜率 · 择时与组合风控）**：引入大盘情绪与市场广度动态仓位控制（避免普跌日满仓硬买）、①②③步动态连续打分与第⑤步天量上限、基于 20 日日 K 收益率的相关性去重（防 3 只票同题材扎堆）、流动性成交额下限与次新股过滤、外内比降权与评分/波动率加权仓位。
3. **P2（数据闭环 · 推荐后验验证）**：在 SQLite 中新增历史推荐 T+1 表现归档表，复用现有日 K 接口一键回填历史推荐标的的次日开盘/最高/收盘涨跌幅，并在工作台「复盘与历史」中提供按分数段、按步骤（①–⑧）的因子归因胜率统计；补齐分板块（10%/20%）差异化默认参数与分时均价线退出提示。

```mermaid
flowchart TD
    A["全板行情快照 + 指数分时"] --> B["市场情绪评估 (P1: 广度/指数强弱)"]
    A --> C["硬过滤 (含成交额/次新/sz302)"]
    C --> D["深度校验 (日K/分时)"]
    D --> E["增强八步评分 (防长上影/防高乖离/连续打分/天量惩罚)"]
    E --> F["最低分数门槛 minScore 过滤 (P0)"]
    F --> G["20日日K收益率相关性去重 (P1)"]
    B --> H["动态仓位与评分/波动率加权建仓 (P1)"]
    G --> H
    H --> I["SQLite 留档与用户逐笔确认模拟交易"]
    I --> J["T+1 次日表现回填与因子归因复盘 (P2)"]
```

---

## User Review Required

> [!IMPORTANT]
> **历史 Python 评分基准兼容性（`v1` vs `v2` 双轨策略）**
> 现有 [engine.test.mjs](file:///Users/wilsonxu/stockOverNight/dsh-overnight-hold/test/engine.test.mjs#L48-L58) 包含 13 组由原始 Python `strategy.py` 生成的严格逐步分值基准（[strategy-reference.json](file:///Users/wilsonxu/stockOverNight/dsh-overnight-hold/test/fixtures/strategy-reference.json)），例如 `turnover=3%` 断言 `s3.score === 0`、`vol_ratio=3.1` 断言 `s2.score === 0`。
>
> 计划默认采用 **双轨版本模式（`params.scoring_version`: `"v1"` | `"v2"`）**：
> - `"v1"`：100% 保持原 Python 八步评分基准，确保 13 组旧基准测试零破坏、老用户可随时回切对照；
> - `"v2"`（新默认）：启用增强评分（收盘贴近度、乖离率风控、动态连续打分、天量上限、负分惩罚、理性同分排序）。
>
> 若你更希望**直接覆盖旧公式**并同步更新基准用例（不保留 `v1` 开关），请在批准前明确告知。

> [!WARNING]
> **配置 Schema 与历史数据兼容**
> - 新增策略参数全部放在 `params` / `plan` 下并提供安全默认值，保证老版本 `cordis.patch.yml` / profile 配置无需手动迁移即可启动；
> - 新增 SQLite 表 `recommendation_outcomes` 独立建表，不修改现有 11 张表结构，确保与已缓存的旧版账本兼容；
> - 科创板新增 `sh000688`（科创 50）指数映射时，如行情源（特别是 KLineAPI）未能返回 `sh000688` 分时，自动显式降级为未评估并在 `dataGaps` 中标注，不默默回退到上证指数。

---

## Confirmed Decisions

> [!NOTE]
> 用户已确认以下全部执行边界（2026-12-14）：
> 1. **实施范围**：**P0 + P1 + P2 全套**（含 SQLite `recommendation_outcomes` 表、T+1 后验回填、工作台「信号归因」页签及 `overnight_journal action=audit` 工具入口）。
> 2. **评分兼容模式**：采用 **`scoring_version: "v1" | "v2"` 双轨模式**（默认 `"v2"`，保留 `"v1"` 100% 兼容原有 13 组 Python 评分基准）。
> 3. **弱市风控行为**：**自动按大盘情绪系数缩减建仓计划预算 / 触发普跌红线时自动建议空仓**（保留候选榜供查看，建仓计划透明列出情绪系数与缩减依据）。
> 4. **参数校准**：结合 A 股 20% 创业板弹性，默认 `max_bias_ma5 = 10`（%）、`max_bias_ma20 = 22`（%）、`max_vol_expand = 8`（倍），均可在策略设置中自由收紧或放宽。

---

## Proposed Changes

### 1. 策略计算核心（P0 + P1）

#### [MODIFY] [strategy.js](file:///Users/wilsonxu/stockOverNight/dsh-overnight-hold/lib/strategy.js)

1. **板块代码段与指数归属修复（P0）**
   - `BOARD_CONFIG.cyb.prefixes` 补充 `"sz302"`，与 `indexFor` / `limitOf` 中的 `/^sz30[012]/` 保持一致。
   - `INDEX_NAMES` 新增 `sh000688: "科创50"`，`indexFor(code)` 将 `^sh68[89]` 映射到 `"sh000688"`，避免科创板与上证主板权重指数错配。

2. **新增可配置策略风控参数（带默认值，兼容 `v1`）**
   ```js
   export const DEFAULT_STRATEGY_PARAMS = Object.freeze({
     // 原有字段全部保留
     board: "cyb", pct_min: 2.5, pct_max: 6, vr_min: 1.5, turnover_min: 3, turnover_max: 10,
     mv_min: 50, mv_max: 200, amp_min: 3, amp_max: 9, buy_ratio_min: 1.1, exclude_st: true,
     s5_required: false, s6_required: false, s7_required: false, s8_required: false, s7_ratio: 80, top_n: 10,
     // P0/P1 新增策略参数
     scoring_version: "v2",        // "v1"(原Python基准) | "v2"(增强策略)
     min_score: 72,                // 建仓最低入围分（0-100，0表示不限）
     min_amount_wan: 5000,         // 最小日成交额（万元，流动性底线）
     min_list_bars: 20,            // 至少具备有效日K根数（防次新股缺均线）
     max_bias_ma5: 6,              // 现价偏离 MA5 上限（%，防短期追高）
     max_bias_ma20: 18,            // 现价偏离 MA20 上限（%，防高位接盘）
     max_tail_pullback: 1.0,       // 尾盘距日内高点最大回落（%，防长上影线）
     min_close_pos: 0.72,          // 收盘在日内振幅中的最低位置 (price-low)/(high-low)
     max_vol_expand: 4.5,          // 今日量相对前5日均量上限（倍，防天量出货）
     max_corr: 0.75,               // 建仓候选20日收益最大相关系数（防同题材扎堆）
     regime_control: true,         // 是否开启大盘情绪与市场广度风控
   });
   ```

3. **硬过滤增强（P0 + P1）**
   - 在 `evaluateFilters(s, p)` 中增加：
     - 流动性过滤：`p.min_amount_wan > 0 && s.amount !== null && s.amount < p.min_amount_wan * 1e4` 时剔除并记录拒绝原因；
     - 准涨停过滤：距涨停价不足 `0.5%`（`s.limit_up > 0 && s.price >= s.limit_up * 0.995`）提示准涨停难成交风险；
     - `v2` 模式下在深度校验后剔除 `bars.length < p.min_list_bars` 的次新/数据严重不足标的。

4. **增强八步评分 `v2`（仍保持 100 分制，结构清晰可解释）**
   - **①②③ 快照因子改连续钟形得分（25 分）**：不再写死固定区间，根据 `[min, max]` 窗口与板块涨停弹性 `limit` 计算理想中心点并平滑给分，彻底解决 `3%–5%` 换手得 0 分、调参后全员 0 分的问题。
   - **⑤ 持续放量增加天量惩罚（15 分）**：保留 `MA5V > MA10V` 与放量判定，引入 A 股 U 型量能分段折算曲线替代匀速 `240 / elapsed`；若 `today / prev5 > p.max_vol_expand`（异常天量对倒），降分并标注「异常放量警示」。
   - **⑥ 均线多头增加乖离率与近 5 日超买约束（15 分）**：计算 `bias5 = (price / ma5 - 1) * 100` 与 `bias20 = (price / ma20 - 1) * 100`；超出 `max_bias_ma5` 或 `max_bias_ma20` 时标记 `pass: false` 并扣分；空头排列（`price < ma20 && ma5 < ma10`）施加负向警示标记。
   - **⑧ 尾盘创新高增加防上影线 / 收盘贴近度（15 分）**：除 `ha >= hb` 与站稳均价线外，新增 `pullback = (ha - last.price) / ha * 100 <= p.max_tail_pullback` 与日内收盘位置 `closePos >= p.min_close_pos` 校验；冲高回落超过阈值无法通过第⑧步。
   - **额外加分重配（15 分）**：外内比权重由 `10 → 5` 分；新增 **收盘强度 & 尾盘 30 分钟资金质量（10 分）**（包含 `price >= open` + 尾盘 14:30 后量价稳步抬升度），替换纯依赖易失真的外内比。
   - **理性同分排序**：`v2` 排序改为 `b.score - a.score || b.passed_count - a.passed_count || b.closePos - a.closePos || Math.abs(a.bias5 ?? 99) - Math.abs(b.bias5 ?? 99) || a.code.localeCompare(b.code)`，彻底修正按最大量比破平的矛盾。

5. **市场情绪与 20 日收益率相关性计算（P1）**
   - 新增纯函数 `assessMarketRegime(market, indexes, board)`：结合全板上涨家数占比 `upRatio = up / total` 与对应指数涨跌幅/均价线位置，输出：
     - `regime`: `"strong"`（强势，仓位系数 `1.0`）| `"neutral"`（震荡，仓位系数 `0.7`）| `"weak"`（弱势，仓位系数 `0.35`）| `"avoid"`（普跌避险，仓位系数 `0`，建议空仓）
     - 附带人类可读依据（如 `创业板上涨家数占比 22.4%，创业板指 -1.86% 且低于均价线`）。
   - 新增纯函数 `computeReturnSeries(bars)` 与 `pearsonCorrelation(r1, r2)`：在 `evaluateStock` 中附带最近 20 日对数/简单日收益率精简数组 `returns_20d`，供建仓阶段零外部依赖计算候选两两相关性。
   - 优化 `prepareCandidates` 初筛截断：当 `stage1 > 80` 时，除按快照分排序外，优先保障收盘位置高、成交额活跃的标的进入前 80 名。

---

### 2. 建仓仓位、相关性去重与退出纪律（P0 + P1 + P2）

#### [MODIFY] [engine.js](file:///Users/wilsonxu/stockOverNight/dsh-overnight-hold/lib/engine.js)

1. **`buildPlan` 增加最低分门槛、相关性去重与市场情绪仓位缩放**
   - 过滤总分低于 `params.params.min_score`（且 `scoring_version === "v2"` 时）以及存在关键缺口（如 `missingFactors` 含 `s7/s8` 且未满足最低分）的弱标的，写明 `skipped` 原因。
   - 在挑选前 `topN` 只标的时，依次校验与已入选标的的 20 日收益率相关系数；若 `corr > params.params.max_corr`，跳过该高度同质化标的并记录 `skipped`（`与已入选标的 300XXX 20日相关性 0.84 过高，避免同题材扎堆`），自动顺延下一候选。
   - 接收可选 `marketRegime`：当 `regime_control === true` 时，按情绪系数缩放有效 `budget`（如 `avoid` 时生成空仓计划并给出明确风控说明）。
   - 资金分配由死板等权升级为**评分 + 逆波动率轻度加权**（上限仍严守 `maxPositionPct`，单票波动率以当日振幅或 20 日收益标准差衡量），高分低噪标的获更高预算，同时仍严格遵循 100 股整手含费约束。

2. **分板块退出纪律预设与动态分时提示（P2）**
   - 新增 `BOARD_EXIT_PRESETS`（主板 `+2.5% / -1.8%`、创业板/科创板 `+4.0% / -2.5%`），供策略设置一键套用；
   - `exitPlan` 增加「高开达标分批止盈 + 跌破分时均价线 / 高点回撤 2% 移动止盈」与「09:40 持续低于均价线提前离场」纪律说明。

---

### 3. 配置 Schema、行情与工具入口（P0 + P1 + P2）

#### [MODIFY] [config.js](file:///Users/wilsonxu/stockOverNight/dsh-overnight-hold/lib/config.js)
- 在 `Config` Schema 与 `effectiveConfig` 中同步声明并校验新增 `params.*` 参数（全部带向后兼容默认值与合法范围检查）。

#### [MODIFY] [market-klineapi.js](file:///Users/wilsonxu/stockOverNight/dsh-overnight-hold/lib/market-klineapi.js)
- `fetchIndexData` 支持 `sh000688`（科创 50），若接口不返回或身份不匹配时走既有的显式警告与拒绝逻辑，不伪造数据。

#### [MODIFY] [market-tencent.js](file:///Users/wilsonxu/stockOverNight/dsh-overnight-hold/lib/market-tencent.js)
- `fetchIndexData` 支持 `sh000688`（腾讯原生支持科创 50 实时快照与分时）。

#### [MODIFY] [market.js](file:///Users/wilsonxu/stockOverNight/dsh-overnight-hold/lib/market.js)
- `screenLive` 将 `assessMarketRegime` 计算结果写入 `result.market.regime`，随推荐快照一同持久化到 SQLite 与 JSON。

#### [MODIFY] [prompt.js](file:///Users/wilsonxu/stockOverNight/dsh-overnight-hold/lib/prompt.js)
- 更新注入的系统提示 `METHODOLOGY`，补充 `v2` 增强八步风控项（防长上影线、乖离率、市场情绪仓位缩放、相关性分散与 T+1 后验复盘说明）。

#### [MODIFY] [index.js](file:///Users/wilsonxu/stockOverNight/dsh-overnight-hold/index.js)
- `overnight_plan` 调用 `buildPlan` 时透传 `sourceScreen.market?.regime`。
- `overnight_strategy` 展示当前 `scoring_version` 与新增风控规则摘要。
- 视 P2 范围扩展信号后验评估工具能力（如 `overnight_journal` 新增 `action: "audit"` 或独立 `overnight_audit` 工具用于回填历史推荐 T+1 实际表现）。

---

### 4. 历史推荐 T+1 后验评估与因子归因（P2）

#### [NEW] [audit.js](file:///Users/wilsonxu/stockOverNight/dsh-overnight-hold/lib/audit.js)
- 纯计算 + 行情回填模块：
  - `evaluateRecommendationOutcomes(db, fetchKlineFn, options)`：扫描 `trade_date < today` 且尚未回填结果的推荐股票，调用已配置行情源的 `fetchKline`，定位紧随推荐 `tradeDate` 之后的下一交易日（`T+1`）K 线，计算：
    - `openPct = (next.open / pick.price - 1) * 100`（次日开盘溢价）
    - `highPct = (next.high / pick.price - 1) * 100`（次日盘中最大冲高）
    - `lowPct = (next.low / pick.price - 1) * 100`（次日最大回撤）
    - `closePct = (next.close / pick.price - 1) * 100`（次日收盘收益）
  - `summarizeFactorAttribution(rows)`：按总分数段（`90+` / `80–89` / `70–79` / `<70`）、按单个步骤（`s1–s8` 通过 vs 未通过）、按市场情绪状态（`strong` / `neutral` / `weak`）聚合统计样本数、次日开盘胜率、平均开盘溢价、平均最高冲高。

#### [MODIFY] [database.js](file:///Users/wilsonxu/stockOverNight/dsh-overnight-hold/lib/database.js)
- 新增兼容表（不修改已有表）：
  ```sql
  CREATE TABLE IF NOT EXISTS recommendation_outcomes(
    run_id TEXT NOT NULL REFERENCES recommendation_runs(id),
    code TEXT NOT NULL,
    trade_date TEXT NOT NULL,
    next_trade_date TEXT NOT NULL,
    entry_price_cents INTEGER NOT NULL,
    open_cents INTEGER,
    high_cents INTEGER,
    low_cents INTEGER,
    close_cents INTEGER,
    open_pct REAL,
    high_pct REAL,
    low_pct REAL,
    close_pct REAL,
    source TEXT NOT NULL,
    evaluated_at TEXT NOT NULL,
    PRIMARY KEY(run_id, code)
  );
  ```
- 新增读写方法：`saveOutcome(row)`、`listOutcomes(limit = 500)`、`pendingOutcomeTargets(today, limit = 60)`。

#### [MODIFY] [trading-service.js](file:///Users/wilsonxu/stockOverNight/dsh-overnight-hold/lib/trading-service.js)
- `dashboard` 响应新增只读 `auditSummary`（直接查库，不触发额外网络请求）；
- 新增认证 Remote 方法 `evaluateOutcomes(request)`：供工作台点击「回填 T+1 表现」按需拉取日 K 并落库。
- `generateRecommendations` 中将 `saved.market?.regime` 传入 `buildPlan`。

---

### 5. 工作台 UI 与设置同步（P0 + P1 + P2）

#### [MODIFY] [workbench.js](file:///Users/wilsonxu/stockOverNight/dsh-overnight-hold/components/workbench.js) & [workbench.css](file:///Users/wilsonxu/stockOverNight/dsh-overnight-hold/components/workbench.css) & [client.js](file:///Users/wilsonxu/stockOverNight/dsh-overnight-hold/client.js)
- **今日工作台 & 尾盘选股**：在风险栏与选股头部展示「市场情绪状态」徽章（强势 / 震荡 / 弱势 / 建议空仓 + 上涨家数占比），在个股抽屉八步明细中直观展示乖离率、收盘位置、天量提示与 `v1/v2` 版本标识。
- **建仓计划**：清晰标注情绪仓位系数、因相关性过高或低于 `minScore` 被跳过的标的及原因。
- **复盘与历史（P2）**：新增第 4 个子页签「信号归因」，提供「一键回填 T+1 表现」按钮、分数段胜率表与八步因子贡献对比表。
- **策略设置**：在 `client.js` 中补齐新增参数表单项（版本切换 `v1/v2`、风控阈值组、一键套用主板/创业板推荐预设），随后执行 `npm run build:ui` & `npm run preview:build` 同步打包。

---

## Verification Plan

### Automated Tests
1. **语法与包校验**：
   ```sh
   cd /Users/wilsonxu/stockOverNight/dsh-overnight-hold && npm run check && npm run verify
   ```
2. **核心策略与全量单元测试**：
   - 在 [engine.test.mjs](file:///Users/wilsonxu/stockOverNight/dsh-overnight-hold/test/engine.test.mjs) 保留原有 13 组 `v1` Python 评分基准全通过，并新增 `v2` 策略专项测试：
     - 长上影线/尾盘冲高回落被第⑧步拦下；
     - 高位超买乖离率（`MA5`/`MA20`）触发扣分与不通过；
     - 天量异常放量惩罚与连续打分单调性；
     - 市场情绪（`strong`/`neutral`/`weak`/`avoid`）动态仓位缩放；
     - 20 日收益率高相关标的在 `buildPlan` 自动去重顺延；
     - `min_score` 门槛拦截低分候选与 `sz302` / `sh000688` 映射；
   - 新增 `test/audit.test.mjs` 验证 T+1 表现回填、幂等更新、跨周末定位下一交易日、分数段与因子归因汇总；
   - 执行全量测试：
     ```sh
     cd /Users/wilsonxu/stockOverNight/dsh-overnight-hold && npm test
     ```

### Manual Verification
1. 运行 `npm run preview:build && npm run preview`（访问 `http://127.0.0.1:8767/`），通过无头 Chrome 截图验收：
   - 市场情绪徽章与动态仓位系数展示；
   - 建仓计划中「相关性去重」「最低分门槛」跳过原因展示；
   - 复盘与历史「信号归因」页签的分数段/因子胜率汇总表；
   - 策略设置中 `v1/v2` 与风控参数草稿保存、重置与校验。
2. 如在 DeepSeek Harness 中测试真实行情：重启「隔夜持股」插件，对创业板与科创板分别运行一次尾盘筛选，核对 `sz302` 扫描覆盖、科创 50 对比状态及数据缺口提示。
