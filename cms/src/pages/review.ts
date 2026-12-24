export type Span = "month" | "quarter";

/** A calendar month or quarter in the browser's time zone. `month` is 0–11, a quarter's first. */
export interface Period {
  span: Span;
  year: number;
  month: number;
}

const MONTHS: Record<Span, number> = { month: 1, quarter: 3 };

export function periodOf(span: Span, date: Date): Period {
  const month = date.getMonth();
  return { span, year: date.getFullYear(), month: month - (month % MONTHS[span]) };
}

const startOf = ({ year, month }: Period) => new Date(year, month, 1);

export function shift(period: Period, by: number): Period {
  return periodOf(period.span, new Date(period.year, period.month + by * MONTHS[period.span], 1));
}

export function periodLabel({ span, year, month }: Period): string {
  return span === "month" ? `${year} 年 ${month + 1} 月` : `${year} 年第 ${month / 3 + 1} 季（${month + 1}–${month + 3} 月）`;
}

export const isCurrent = (period: Period, now: Date) => startOf(shift(period, 1)) > now;

/** Local time with its offset, which also tells the backend which days the period has. */
function isoWithOffset(date: Date): string {
  const two = (n: number) => String(n).padStart(2, "0");
  const offset = -date.getTimezoneOffset();
  const size = Math.abs(offset);
  return `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}T00:00:00${offset < 0 ? "-" : "+"}${two(Math.floor(size / 60))}:${two(size % 60)}`;
}

export function bounds(period: Period): [start: string, end: string] {
  return [isoWithOffset(startOf(period)), isoWithOffset(startOf(shift(period, 1)))];
}

/** "比上一期多 3" for two numbers of the same kind. */
export function change(now: number, before: number): string {
  if (now === before) return "和上一期相同";
  return `比上一期${now > before ? "多" : "少"} ${Math.abs(now - before).toLocaleString("zh-TW")}`;
}
