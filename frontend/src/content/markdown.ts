import { Marked, type Tokens } from "marked";
import { bundledLanguagesInfo, createHighlighter } from "shiki";
import { existsSync, readFileSync } from "node:fs";
import { SITE_ORIGIN } from "../site.ts";
import { inlineText, slugger } from "./headings.ts";
import { languageOf, type Snippets } from "./code-snippets.ts";
import { DIAGRAMS_FILE, IMAGE_SIZES_FILE, SNIPPETS_FILE } from "./load.ts";
import { articleSyntax, type CodeInfo, codeInfo, codeLines, codeSnippet, diagramHtml, hasLineStyles, isMermaid, isWide } from "./article-syntax.ts";
import { type Diagrams, diagramKey } from "./diagrams.ts";
import { allowedImage, allowedLink } from "./url-policy.ts";
import { avifSource, type ImageInfo, responsiveAttrs } from "./responsive-images.ts";
import { isExternal, legacySiteUrls, migrateSiteLink } from "./site-links.ts";

const legacyRoots = legacySiteUrls(process.env.LEGACY_SITE_URLS ?? "");

const LANGS = [
  "ts", "tsx", "js", "jsx", "json", "bash", "sh", "python", "go", "rust", "java",
  "c", "cpp", "csharp", "sql", "yaml", "html", "css", "markdown", "diff", "dockerfile",
];

// Created once so renderMarkdown stays synchronous.
const highlighter = await createHighlighter({ themes: ["github-light-high-contrast", "github-dark-default"], langs: LANGS });
const loaded = new Set(highlighter.getLoadedLanguages());

const escapeHtml = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

// marked keeps the "&amp;" of an address copied from HTML, which means "&" there and in Markdown.
const escapeUrl = (url: string) => escapeHtml(url.replace(/&amp;/g, "&"));

/** "ts" is shown as "TypeScript"; a language Shiki doesn't know keeps the author's word. */
function langName(word: string): string {
  const lang = word.toLowerCase();
  return bundledLanguagesInfo.find((l) => l.id === lang || l.aliases?.includes(lang))?.name ?? word;
}

function highlight(code: string, info: CodeInfo): string {
  const known = loaded.has(info.lang.toLowerCase());
  if (!known && !hasLineStyles(info)) return `<pre><code>${escapeHtml(code)}</code></pre>`;
  // defaultColor false emits only --shiki-light/--shiki-dark; styles/code.css picks one.
  return highlighter.codeToHtml(code, {
    lang: known ? info.lang.toLowerCase() : "text",
    themes: { light: "github-light-high-contrast", dark: "github-dark-default" },
    defaultColor: false,
    transformers: [codeLines(info)],
  });
}

const icon = (name: string, paths: string) =>
  `<svg class="${name}" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths}</svg>`;
const COPY_ICONS =
  icon("copy-icon", '<rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1"/>') +
  icon("check-icon", '<path d="M5 13l4 4L19 7"/>');

const FOLD_LINES = 30;

// The copy button stays hidden until ArticleBody's script can make it work. styles/code.css folds a long block only
// where scripts run, so the text is always reachable.
function codeBlock(code: string, info: CodeInfo): string {
  const lines = code.split("\n").length;
  const long = lines > FOLD_LINES;
  const title = info.title && `<span class="code-title">${escapeHtml(info.title)}</span>`;
  const unfold = long ? `<button type="button" class="unfold-code" aria-expanded="false">展開全部（${lines} 行）</button>` : "";
  return (
    `<div class="code-block${long ? " long" : ""}"><div class="code-bar">${title}<span>${escapeHtml(langName(info.lang))}</span>` +
    `<button type="button" class="icon-button icon-button-plain copy-code" hidden>${COPY_ICONS}<span aria-live="polite">複製程式碼</span></button></div>${highlight(code, info)}${unfold}</div>\n`
  );
}

type ImageSizes = Record<string, ImageInfo>;

// Written by the build; without it (unit tests, a fresh checkout) images get no size attributes.
const imageSizes: ImageSizes = existsSync(IMAGE_SIZES_FILE) ? JSON.parse(readFileSync(IMAGE_SIZES_FILE, "utf8")) : {};
const renderedDiagrams: Diagrams = existsSync(DIAGRAMS_FILE) ? JSON.parse(readFileSync(DIAGRAMS_FILE, "utf8")) : {};
const fetchedSnippets: Snippets = existsSync(SNIPPETS_FILE) ? JSON.parse(readFileSync(SNIPPETS_FILE, "utf8")) : {};

// Snapshot Markdown references images as images/<file>; the build copies them
// to public/images, which is served under the site's basePath.
export function renderMarkdown(
  markdown: string,
  basePath: string,
  sizes: ImageSizes = imageSizes,
  diagrams: Diagrams = renderedDiagrams,
  snippets: Snippets = fetchedSnippets,
): string {
  const idFor = slugger();
  let imagesSeen = 0;
  const diagramsSeen = new Map<string, number>();
  const diagram = (source: string) => {
    const key = diagramKey(source);
    const svg = diagrams[key];
    if (!svg) throw new Error(`Mermaid diagram ${key} has no rendered SVG; npm run build renders the snapshot's diagrams first (scripts/render-diagrams.ts)`);
    const seen = (diagramsSeen.get(key) ?? 0) + 1;
    diagramsSeen.set(key, seen);
    // A repeat of the same diagram on one page needs its own ids.
    const own = (s: string) => (seen === 1 ? s : s.replaceAll(`mermaid-${key}-`, `mermaid-${key}-${seen}-`));
    return diagramHtml(own(svg.light), own(svg.dark));
  };
  const marked = new Marked(articleSyntax(), {
    renderer: {
      code: ({ text, lang }) => (isMermaid(lang) ? diagram(text) : codeBlock(text, codeInfo(lang))),
      // Raw HTML is shown as text (articles may not run code on the page).
      html: ({ text, block }) => (block ? `<p>${escapeHtml(text.trim())}</p>\n` : escapeHtml(text)),
      // Links to other sites open in a new tab; a link around an image gets no marker.
      // A URL outside the policy keeps its text but is not a link; the build fails on it anyway.
      link({ href, title, tokens }) {
        const inner = this.parser.parseInline(tokens);
        if (!allowedLink(href)) return inner;
        href = migrateSiteLink(href, basePath, legacyRoots);
        const attrs = `href="${escapeUrl(href)}"${title ? ` title="${escapeHtml(title)}"` : ""}`;
        if (!isExternal(href, SITE_ORIGIN)) return `<a ${attrs}>${inner}</a>`;
        const onlyImage = tokens.every((t) => t.type === "image");
        return `<a ${attrs} target="_blank" rel="noopener noreferrer"${onlyImage ? "" : ' class="external"'}>${inner}</a>`;
      },
      // marked leaves the alt text unescaped. walkTokens has put basePath in front of images/ hrefs.
      image({ href, title, text }) {
        if (href === "") return escapeHtml(text);
        const path = href.startsWith(`${basePath}/images/`) ? href.slice(basePath.length + 1) : "";
        const size = sizes[path];
        const wide = isWide({ title });
        const dims = size ? ` width="${size.width}" height="${size.height}"${responsiveAttrs(path, size, basePath, wide)}` : "";
        // The first image is often near the top and the page's largest paint, so it loads right away.
        const loading = imagesSeen++ === 0 ? ' fetchpriority="high"' : ' loading="lazy"';
        const source = size ? avifSource(path, size, basePath, wide) : "";
        const img = `<img src="${escapeUrl(href)}" alt="${escapeHtml(text)}"${title && !wide ? ` title="${escapeHtml(title)}"` : ""}${dims}${loading} decoding="async">`;
        return source ? `<picture>${source}${img}</picture>` : img;
      },
      // An image alone in its paragraph is a figure, captioned with its alt text.
      // A GitHub permalink to some lines, alone in its paragraph, is that code with a link to its source.
      paragraph({ tokens }) {
        const snippet = codeSnippet(tokens);
        const code = snippet && snippets[snippet.url];
        if (snippet && code !== undefined) {
          const { url, repo, path, from, to } = snippet;
          const lines = from === to ? `第 ${from} 行` : `第 ${from}–${to} 行`;
          return (
            codeBlock(code, { lang: languageOf(path), title: path, marked: [], numbered: false }) +
            `<p class="snippet-source">出自 <a href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer" class="external">${escapeHtml(repo)}</a> ${lines}</p>\n`
          );
        }
        const inner = this.parser.parseInline(tokens);
        const image = tokens.length === 1 && tokens[0]!.type === "image" ? (tokens[0] as Tokens.Image) : undefined;
        if (!image?.text.trim() || image.href === "") return `<p>${inner}</p>\n`;
        const width = sizes[image.href.slice(basePath.length + 1)]?.width;
        const wide = isWide(image) ? ` class="wide"${width ? ` style="--image-width:${width}px"` : ""}` : "";
        return `<figure${wide}>${inner}<figcaption>${escapeHtml(image.text)}</figcaption></figure>\n`;
      },
      heading({ tokens, depth }) {
        const inner = this.parser.parseInline(tokens);
        // Same order and rule as headings(), so the table of contents links match.
        if (depth !== 2 && depth !== 3) return `<h${depth}>${inner}</h${depth}>\n`;
        const id = idFor(inlineText(tokens).trim());
        // The "#" comes from CSS, so it is not part of the heading's text. The click handler is in article-body.tsx.
        const link = `<a class="heading-link" href="#${id}" aria-label="這一節的連結" aria-live="polite"></a>`;
        return `<h${depth} id="${id}">${inner}${link}</h${depth}>\n`;
      },
    },
    walkTokens(token) {
      if (token.type !== "image") return;
      if (!allowedImage(token.href)) token.href = "";
      else if (token.href.startsWith("images/")) token.href = `${basePath}/${token.href}`;
    },
  });
  return marked.parse(markdown, { async: false });
}
