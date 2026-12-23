// Fetches the code that articles and the About page show from GitHub (FE-024), so readers' browsers ask GitHub for nothing.
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { cutLines, rawUrl, type Snippets, snippetsIn } from "../src/content/code-snippets.ts";
import { loadSiteContent, SNIPPETS_FILE } from "../src/content/load.ts";

rmSync(SNIPPETS_FILE, { force: true });

const { articles, profile } = loadSiteContent();
const texts = [...articles.flatMap((a) => (a.state === "published" ? [a.markdown] : [])), profile.intro, profile.now?.text ?? ""];
const wanted = new Map(texts.flatMap(snippetsIn).map((s) => [s.url, s]));
const snippets: Snippets = {};
await Promise.all(
  [...wanted.values()].map(async (snippet) => {
    // GitHub being down must not block a content release; the article keeps the link.
    try {
      const response = await fetch(rawUrl(snippet), { headers: { "User-Agent": "personal-blog-build" }, signal: AbortSignal.timeout(15000) });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      snippets[snippet.url] = cutLines(await response.text(), snippet);
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      console.log(`::warning::Code from ${snippet.url}: ${reason.replaceAll("\n", " ")}`);
    }
  }),
);
if (wanted.size > 0) {
  mkdirSync(dirname(SNIPPETS_FILE), { recursive: true });
  writeFileSync(SNIPPETS_FILE, JSON.stringify(snippets));
  console.log(`Fetched ${Object.keys(snippets).length} of ${wanted.size} code snippets.`);
}
