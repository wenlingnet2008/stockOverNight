---
name: "A 股隔夜持股工作台 — 专业浅色交易系统"
description: "面向个人投资者的 A 股隔夜持股工作台设计系统，采用浅灰画布、纯白内容区、深灰文字与青绿色主操作色，严格遵循红涨绿跌与等宽数字规范。"
---

## Overview

本设计系统服务于面向个人投资者的 **A 股隔夜持股工作台**，覆盖「尾盘筛选 → 查看评分 → 核对建仓计划 → 确认模拟买入 → 次日处理持仓 → 盈亏复盘」完整闭环。整体风格为 **Corporate / Modern** 的专业金融工作台：浅灰底色、纯白卡片与表格、克制的青绿色主操作、高可读性的等宽数字，以及清晰的 A 股红涨绿跌语义。界面不制造情绪噪音，而是通过明确的任务优先级、可展开的八步评分依据、以及显眼的「模拟账户」与纪律提示，让用户在尾盘 15 分钟与次日早盘快速做出理性决策。

## Colors

以青绿色（`#005C55` / `#0F766E`）作为主操作色，传达冷静、纪律与工具感；中性底色采用极浅灰绿调（`#F7FAF8`）与纯白内容区（`#FFFFFF`）形成清晰层次。涨跌状态严格遵循 A 股习惯：**红涨绿跌**（`rise` 为深朱红 `#C62828`，`fall` 为深翠绿 `#157A3D`），仅用于行情涨跌幅与盈亏数值，不作装饰性使用。

```yaml
colors:
  rise: "#C62828"
  on-rise: "#FFFFFF"
  rise-container: "#FDECEC"
  on-rise-container: "#8E1111"
  fall: "#157A3D"
  on-fall: "#FFFFFF"
  fall-container: "#E8F5EE"
  on-fall-container: "#0B4F25"
  warning: "#A15C07"
  on-warning: "#FFFFFF"
  warning-container: "#FEF3C7"
  on-warning-container: "#6B3B04"
  light:
    primary: "#005C55"
    on-primary: "#FFFFFF"
    primary-container: "#0F766E"
    on-primary-container: "#A3FAEF"
    secondary: "#466460"
    on-secondary: "#FFFFFF"
    secondary-container: "#C5E6E1"
    on-secondary-container: "#4A6864"
    tertiary: "#7F4025"
    on-tertiary: "#FFFFFF"
    tertiary-container: "#9C573A"
    on-tertiary-container: "#FFE5DB"
    error: "#BA1A1A"
    on-error: "#FFFFFF"
    error-container: "#FFDAD6"
    on-error-container: "#93000A"
    background: "#F7FAF8"
    on-background: "#181C1C"
    surface: "#F7FAF8"
    surface-dim: "#D7DBD9"
    surface-bright: "#F7FAF8"
    surface-container-lowest: "#FFFFFF"
    surface-container-low: "#F1F4F3"
    surface-container: "#EBEFED"
    surface-container-high: "#E5E9E7"
    surface-container-highest: "#E0E3E1"
    on-surface: "#181C1C"
    surface-variant: "#D9E5E2"
    on-surface-variant: "#3E4947"
    outline: "#6E7977"
    outline-variant: "#BDC9C6"
    inverse-surface: "#2D3130"
    inverse-on-surface: "#EEF1F0"
    inverse-primary: "#80D5CB"
  dark:
    primary: "#80D5CB"
    on-primary: "#003733"
    primary-container: "#0F766E"
    on-primary-container: "#A3FAEF"
    secondary: "#ACCDC8"
    on-secondary: "#173532"
    secondary-container: "#304E4B"
    on-secondary-container: "#9EBFBA"
    tertiary: "#FFB598"
    on-tertiary: "#552007"
    tertiary-container: "#9C573A"
    on-tertiary-container: "#FFE5DB"
    error: "#FFB4AB"
    on-error: "#690005"
    error-container: "#93000A"
    on-error-container: "#FFDAD6"
    background: "#101414"
    on-background: "#E0E3E1"
    surface: "#101414"
    surface-dim: "#101414"
    surface-bright: "#363A39"
    surface-container-lowest: "#0B0F0E"
    surface-container-low: "#181C1C"
    surface-container: "#1C2020"
    surface-container-high: "#262B2A"
    surface-container-highest: "#313635"
    on-surface: "#E0E3E1"
    surface-variant: "#3E4947"
    on-surface-variant: "#BDC9C6"
    outline: "#889391"
    outline-variant: "#3E4947"
    inverse-surface: "#E0E3E1"
    inverse-on-surface: "#2D3130"
    inverse-primary: "#006A63"
```

## Typography

中文标题与正文统一使用 **Noto Sans SC**，保证简体中文字符在 12px–24px 常见字号下笔画清晰、字重层次分明；所有股票代码、价格、金额、涨跌幅、评分与时间戳统一使用 **Red Hat Mono** 并配合 `tabular-nums`，确保表格纵向对齐与快速扫视。

```yaml
typography:
  display-md:
    fontFamily: "Noto Sans SC"
    fontSize: 28px
    fontWeight: 700
    lineHeight: 36px
    letterSpacing: -0.25px
  display-md-mobile:
    fontFamily: "Noto Sans SC"
    fontSize: 24px
    fontWeight: 700
    lineHeight: 32px
    letterSpacing: -0.2px
  headline-lg:
    fontFamily: "Noto Sans SC"
    fontSize: 22px
    fontWeight: 600
    lineHeight: 30px
    letterSpacing: 0px
  headline-md:
    fontFamily: "Noto Sans SC"
    fontSize: 18px
    fontWeight: 600
    lineHeight: 26px
    letterSpacing: 0px
  title-md:
    fontFamily: "Noto Sans SC"
    fontSize: 15px
    fontWeight: 600
    lineHeight: 22px
    letterSpacing: 0px
  body-md:
    fontFamily: "Noto Sans SC"
    fontSize: 14px
    fontWeight: 400
    lineHeight: 22px
    letterSpacing: 0px
  body-sm:
    fontFamily: "Noto Sans SC"
    fontSize: 12px
    fontWeight: 400
    lineHeight: 18px
    letterSpacing: 0px
  label-lg:
    fontFamily: "Noto Sans SC"
    fontSize: 14px
    fontWeight: 500
    lineHeight: 20px
    letterSpacing: 0px
  label-sm:
    fontFamily: "Noto Sans SC"
    fontSize: 12px
    fontWeight: 500
    lineHeight: 16px
    letterSpacing: 0px
  mono-lg:
    fontFamily: "Red Hat Mono"
    fontSize: 22px
    fontWeight: 600
    lineHeight: 28px
    letterSpacing: -0.25px
    fontFeature: "tnum"
  mono-md:
    fontFamily: "Red Hat Mono"
    fontSize: 14px
    fontWeight: 500
    lineHeight: 20px
    letterSpacing: 0px
    fontFeature: "tnum"
  mono-sm:
    fontFamily: "Red Hat Mono"
    fontSize: 12px
    fontWeight: 500
    lineHeight: 16px
    letterSpacing: 0px
    fontFeature: "tnum"
```

## Layout & Spacing

桌面端以 **1440px** 画布为基准，保留左侧宿主侧栏（220px，768px 窄窗口下收起为可展开抽屉或精简栏），主工作区顶部提供统一的全局状态栏（工作区选择器、行情日期与接口状态、「模拟账户」标识）与六大页面顶部页签导航。采用 12 栏流式网格与严格的 4px/8px 间距步进：桌面端内边距 `24px`，卡片与区块间距 `16px`，表格单元格紧凑内边距 `12px 16px`，兼顾信息密度与呼吸感。在 **1024px** 与 **768px** 窄窗口下，双栏内容（如「今日任务 + 风险纪律栏」）自动堆叠为单栏，关键操作与核心账户数字始终保持首屏可见。

```yaml
spacing:
  gutter-xs: 4px
  gutter-sm: 8px
  gutter-md: 16px
  gutter-lg: 24px
  gutter-xl: 32px
  section: 24px
  page-margin: 24px
```

## Elevation & Depth

采用 **Tonal layers + Low-contrast outlines**（色调层级叠加低对比度细边框）建立清晰的金融工作台层次：画布底层为 `light-surface`（`#F7FAF8`），卡片与表格容器为 `light-surface-container-lowest`（`#FFFFFF`）并辅以 `1px` `light-outline-variant`（`#BDC9C6`）细边框；次级信息条与表头使用 `light-surface-container-low`（`#F1F4F3`）。抽屉与确认弹窗使用轻微环境阴影与高对比度遮罩，不使用重阴影或毛玻璃效果。

## Shapes

克制的小圆角体系：输入框、表格徽章与小按钮使用 `4px`（`sm`），标准按钮与子卡片使用 `6px`（`DEFAULT`），主内容卡片与面板使用 `8px`（`md`），模态框与抽屉容器使用 `12px`（`lg`），状态胶囊与阶段切换器使用 `full`。

```yaml
rounded:
  sm: 4px
  DEFAULT: 6px
  md: 8px
  lg: 12px
  full: 9999px
```

## Motion & Micro-interaction

动效保持迅速、克制且具有机械感：按钮与页签切换在 `100ms` 内完成反馈，抽屉滑入与确认弹窗出现控制在 `200ms`，避免任何装饰性循环动画，严格遵守 `prefers-reduced-motion`。

```yaml
motion:
  state-change:
    duration: 100ms
    delay: 0ms
    timingFunction: ease-out
  surface-enter:
    duration: 200ms
    delay: 0ms
    timingFunction: cubic-bezier(0.2, 0, 0, 1)
  surface-exit:
    duration: 150ms
    delay: 0ms
    timingFunction: cubic-bezier(0.3, 0, 1, 1)
```

## Voice & Content Strategy

- **语气**：冷静、客观、直白、以行动为导向。不出现夸大收益的营销话术，明确区分「策略测算计划」与「模拟账户可执行订单」。
- **术语统一**：统一使用「模拟账户」「尾盘选股」「建仓计划」「持仓与订单」「复盘与历史」「策略设置」「八步评分」「现金缓冲」「T+1 不可卖」。
- **操作文案**：按钮使用动宾短语，如「生成最新推荐」「准备模拟买入」「获取报价并复核」「确认模拟买入」「更新估值」「返回最新」。
- **时间与数据口径**：所有时间标明上海时区或具体行情日期/来源（如 `2026-12-11 14:50 CST · 腾讯财经`），历史视图醒目标注「历史记录」。

## Components

Component implementations live as individual HTML sticker sheet files in
`components/`. Each file contains the canonical, styled HTML components with
`<!-- COMPONENT: name -->` comment markers. Read each file before use.

- **Button** → `@components/button.html` — `button-primary`, `button-icon`, `button-with-icon`
- **Card** → `@components/card.html` — `card-elevated`, `card-action`, `card-interactive`, `card-interactive-2`
- **Modal** → `@components/modal.html` — `modal-standard`, `modal-alert`, `modal-drawer`
- **Table** → `@components/table.html` — `table-standard`, `table-interactive`, `table-selectable`
- **Tabs** → `@components/tabs.html` — `tabs-horizontal`, `tabs-with-icon`
