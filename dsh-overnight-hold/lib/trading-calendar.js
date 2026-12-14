/** 沪深交易所年度休市安排，只列工作日。周末调休不补市。未知年份不猜测。 */
const holidays = {
  2024: "0101 0209 0212 0213 0214 0215 0216 0404 0405 0501 0502 0503 0610 0916 0917 1001 1002 1003 1004 1007",
  2025: "0101 0128 0129 0130 0131 0203 0204 0404 0501 0502 0505 0602 1001 1002 1003 1006 1007 1008",
  2026: "0101 0102 0216 0217 0218 0219 0220 0223 0406 0501 0504 0505 0619 0925 1001 1002 1005 1006 1007",
};

export function isoDay(value) {
  const d = String(value ?? "").replace(/^(\d{4})(\d\d)(\d\d)$/, "$1-$2-$3");
  if (!/^\d{4}-\d\d-\d\d$/.test(d)) return "";
  const time = Date.parse(d);
  return Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === d ? d : "";
}

export function isTradingDay(day, calendars = {}) {
  const year = day.slice(0, 4);
  if (calendars[year]) return calendars[year].has(day);
  if (!holidays[year]) return null;
  const weekday = new Date(day).getUTCDay();
  return weekday > 0 && weekday < 6 && !holidays[year].includes(day.slice(5).replace("-", ""));
}

export function previousTradingDays(date, count, calendars) {
  const end = isoDay(date), days = [];
  if (!end) return days;
  for (let t = Date.parse(end) - 86400000; days.length < count; t -= 86400000) {
    const day = new Date(t).toISOString().slice(0, 10);
    const open = isTradingDay(day, calendars);
    if (open === null) break;
    if (open) days.push(day);
  }
  return days;
}
