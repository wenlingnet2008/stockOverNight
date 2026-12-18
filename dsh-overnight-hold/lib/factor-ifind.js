import { isoDay } from "./trading-calendar.js";

// 选股日盘中无法确认当天公告的发布时间。仅使用前一日及以前已经公开的定期报告。
export function minimumPeriod(day) {
  const year = Number(day.slice(0, 4)), md = day.slice(5);
  if (md > "10-31") return year + "-09-30";
  if (md > "08-31") return year + "-06-30";
  if (md > "04-30") return year + "-03-31";
  return (year - 1) + "-09-30";
}

export function reportDateIssue(report, day) {
  const period = isoDay(report.period), disclosed = isoDay(report.disclosed);
  if (!period || !/-(03-31|06-30|09-30|12-31)$/.test(period) || !disclosed || disclosed <= period)
    return "报告期或实际披露日期无效";
  if (disclosed >= day) return "选股日前尚不能确认财报已披露";
  if (period < minimumPeriod(day)) return "财报过期，仅取得 " + period + " 数据";
  return "";
}

const reasons = {
  config: "未配置有效的 iFinD MCP 密钥",
  auth: "iFinD 鉴权失败，请核对密钥或数据权限",
  limit: "iFinD 限流或额度不足，稍后重新选股",
  timeout: "iFinD 查询超时",
  network: "iFinD 连接失败，请检查网络",
  format: "iFinD 未返回可核对的同一报告期数据",
  history: "非当日或无日期行情不查询当前财报",
};
const yuan = v => Math.abs(v) >= 1e8 ? (v / 1e8).toFixed(2) + " 亿元"
  : Math.abs(v) >= 1e4 ? (v / 1e4).toFixed(2) + " 万元" : v.toFixed(2) + " 元";
const pct = v => (v > 0 ? "+" : "") + v.toFixed(2) + "%";

export const ifindFundamentals = {
  id: "ifind_fundamentals", prefix: "ifind", version: 1, name: "iFinD 基本面",
  description: "取最新定期报告的年初至报告期末数据。归母净利润和经营现金流净额均为正，且营收和归母净利润同比均不下降时，基本面支持买入。",
  needs: ["ifind"], bonus: 5,
  params: { enabled: { label: "启用", default: false } },
  evaluate({ stock, date, tradeDate }) {
    const report = stock.ifind;
    const unknown = desc => ({ pass: null, provider: "ifind", value: "未评估", desc });
    if (!report || report.error) return unknown(typeof report?.error === "string" && Object.hasOwn(reasons, report.error)
      ? reasons[report.error] : "缺少 iFinD 财报快照");
    const period = isoDay(report.period), disclosed = isoDay(report.disclosed), day = isoDay(date);
    if (!day || (tradeDate && day !== isoDay(tradeDate))) return unknown("行情日期与选股日不一致");
    const issue = reportDateIssue(report, day);
    if (issue) return unknown(issue);
    const { profit, cashFlow, revenueYoY, profitYoY } = report;
    if (![profit, cashFlow, revenueYoY, profitYoY].every(Number.isFinite)) return unknown("财报指标不全");
    const failed = [];
    if (profit <= 0) failed.push("归母净利润非正");
    if (cashFlow <= 0) failed.push("经营现金流非正");
    if (revenueYoY < 0) failed.push("营收同比 " + pct(revenueYoY));
    if (profitYoY < 0) failed.push("归母净利润同比 " + pct(profitYoY));
    const pass = !failed.length;
    return {
      pass, provider: "ifind", value: pass ? "支持买入" : "不支持买入",
      desc: period + " · " + (pass ? "盈利、经营净现金流为正，营收与利润同比未下降" : failed.join("、")),
      period, disclosed, profit, cashFlow, revenueYoY, profitYoY,
      evidenceTitle: "查看财报依据",
      evidence: [
        { date: "period", text: "报告期 " + period + " · 实际披露 " + disclosed + " · 年初至报告期末" },
        { date: "growth", text: "营收同比 " + pct(revenueYoY) + " · 归母净利润同比 " + pct(profitYoY) },
        { date: "income", text: "归母净利润 " + yuan(profit) + " · 经营现金流净额 " + yuan(cashFlow) },
        { date: "source", text: "来源为同花顺 iFinD。结论由本策略计算，仅用于筛选，不预测次日涨幅。" },
      ],
    };
  },
};
