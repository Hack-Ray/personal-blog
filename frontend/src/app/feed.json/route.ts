import { buildJsonFeed, siteChannel } from "../../content/feed.ts";
import { loadSiteContent } from "../../content/load.ts";
import { absoluteUrl } from "../../site.ts";

export const dynamic = "force-static";

export function GET() {
  const content = loadSiteContent();
  return Response.json(buildJsonFeed(siteChannel(content), "/feed.json", absoluteUrl, content.profile.name), {
    headers: { "Content-Type": "application/feed+json; charset=utf-8" },
  });
}
