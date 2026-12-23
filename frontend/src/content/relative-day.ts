const RECENT_DAYS = 7;

const relativeFormat = new Intl.RelativeTimeFormat("zh-TW", { numeric: "auto" });

/** "今天", "昨天", "3 天前"… counted in calendar days of the time zone; nothing for a date over a week old or in the future. */
export function relativeDay(date: Date, now: Date, timeZone: string): string | undefined {
  const day = new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" });
  const days = Math.round((Date.parse(day.format(now)) - Date.parse(day.format(date))) / 86_400_000);
  return days >= 0 && days <= RECENT_DAYS ? relativeFormat.format(-days, "day") : undefined;
}
