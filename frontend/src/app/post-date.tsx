import { TIME_ZONE } from "../site.ts";
import { RelativeDate } from "./relative-date.tsx";

const dateFormat = new Intl.DateTimeFormat("zh-TW", { dateStyle: "medium", timeZone: TIME_ZONE });

/** With `relative`, a date of the last week reads "3 天前". */
export function PostDate({ date, relative = false }: { date: Date; relative?: boolean }) {
  const text = dateFormat.format(date);
  if (relative) return <RelativeDate date={date} text={text} />;
  return <time dateTime={date.toISOString()}>{text}</time>;
}
