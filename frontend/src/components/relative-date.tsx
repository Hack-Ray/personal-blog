"use client";

import { useLayoutEffect, useState } from "react";
import { relativeDay } from "../content/relative-day.ts";
import { TIME_ZONE } from "../site.ts";

/** Shows `text`, the full date; in the browser a date of the last week reads "3 天前", with the full date in its title. */
export function RelativeDate({ date, text }: { date: Date; text: string }) {
  const [relative, setRelative] = useState<string>();
  // Not at build time: the page would keep saying "3 天前" until the next deploy.
  useLayoutEffect(() => setRelative(relativeDay(date, new Date(), TIME_ZONE)), [date]);
  return (
    <time dateTime={date.toISOString()} title={relative && text}>
      {relative ?? text}
    </time>
  );
}
