import { Marked, type Tokens } from "marked";
import { articleSyntax, type CodeSnippet, codeSnippet } from "./article-syntax.ts";

/** The code of each snippet the build could fetch, by its URL. */
export type Snippets = Record<string, string>;

/** Renders, because a callout's paragraphs and a footnote's text only take their final shape then. */
export function snippetsIn(markdown: string): CodeSnippet[] {
  const found: CodeSnippet[] = [];
  const paragraph = ({ tokens }: Tokens.Paragraph) => {
    const snippet = codeSnippet(tokens);
    if (snippet) found.push(snippet);
    return false as const;
  };
  new Marked(articleSyntax(), { renderer: { paragraph } }).parse(markdown, { async: false });
  return found;
}

export const rawUrl = ({ repo, commit, path }: CodeSnippet) => `https://raw.githubusercontent.com/${repo}/${commit}/${path}`;

/** The snippet's lines of the file, without the indentation they all share. */
export function cutLines(file: string, { from, to }: CodeSnippet): string {
  const all = file.replace(/\r\n/g, "\n").replace(/\n$/, "").split("\n");
  if (from < 1 || to > all.length) throw new Error(`the file has ${all.length} lines`);
  const lines = all.slice(from - 1, to);
  const indents = lines.filter((l) => l.trim()).map((l) => /^[ \t]*/.exec(l)![0]);
  const shared = indents.reduce((a, b) => {
    let n = 0;
    while (n < a.length && a[n] === b[n]) n++;
    return a.slice(0, n);
  }, indents[0] ?? "");
  return lines.map((l) => (l.trim() ? l.slice(shared.length) : "")).join("\n");
}

/** The language to highlight a file as: its extension, or its whole name, as in "Dockerfile". */
export const languageOf = (path: string): string => path.split("/").at(-1)!.split(".").at(-1)!.toLowerCase();
