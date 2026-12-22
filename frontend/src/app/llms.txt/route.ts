import { buildLlmsTxt } from "../../content/llms.ts";
import { loadSiteContent } from "../../content/load.ts";
import { absoluteUrl } from "../../site.ts";

export const dynamic = "force-static";

export function GET() {
  return new Response(buildLlmsTxt(loadSiteContent(), absoluteUrl), {
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
}
