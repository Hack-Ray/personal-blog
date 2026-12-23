import { buildHumansTxt } from "../../content/humans.ts";
import { loadSiteContent } from "../../content/load.ts";
import { absoluteUrl } from "../../site.ts";

export const dynamic = "force-static";

export function GET() {
  return new Response(buildHumansTxt(loadSiteContent(), absoluteUrl), {
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
}
