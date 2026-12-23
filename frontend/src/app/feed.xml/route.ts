import { buildRss, siteChannel } from "../../content/feed.ts";
import { loadSiteContent } from "../../content/load.ts";
import { absoluteUrl } from "../../site.ts";

export const dynamic = "force-static";

export function GET() {
  return new Response(buildRss(siteChannel(loadSiteContent()), "/feed.xml", absoluteUrl), {
    headers: { "Content-Type": "application/rss+xml; charset=utf-8" },
  });
}
