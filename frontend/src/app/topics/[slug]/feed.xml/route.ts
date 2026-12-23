import { buildRss, topicChannel, topicFeedPath } from "../../../../content/feed.ts";
import { loadSiteContent } from "../../../../content/load.ts";
import { topics } from "../../../../content/queries.ts";
import { absoluteUrl } from "../../../../site.ts";
import { staticParams } from "../../../static-params.ts";

export const dynamic = "force-static";

export function generateStaticParams() {
  return staticParams(
    "slug",
    topics(loadSiteContent()).map((t) => t.slug),
  );
}

export async function GET(_request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const content = loadSiteContent();
  const topic = topics(content).find((t) => t.slug === slug);
  // Only the placeholder of a site without topics; the export fails on any other status.
  if (!topic) return new Response("");
  return new Response(buildRss(topicChannel(content, topic), topicFeedPath(topic), absoluteUrl), {
    headers: { "Content-Type": "application/rss+xml; charset=utf-8" },
  });
}
