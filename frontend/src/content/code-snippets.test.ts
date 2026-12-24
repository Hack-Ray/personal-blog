import assert from "node:assert/strict";
import { test } from "node:test";
import { cutLines, languageOf, rawUrl, snippetsIn } from "./code-snippets.ts";
import { renderMarkdown } from "./markdown.ts";

const COMMIT = "0123456789abcdef0123456789abcdef01234567";
const FILE = `https://github.com/me/repo/blob/${COMMIT}/src/a%20b.py`;
const cut = (file: string, from: number, to: number) => cutLines(file, { ...snippetsIn(`${FILE}#L1`)[0]!, from, to });

test("a permalink to lines of a file, alone in its paragraph, is a snippet", () => {
  const [snippet, ...others] = snippetsIn(`Text\n\n${FILE}#L3-L5\n\n> <${FILE}?plain=1#L9C2-L7C4>`);
  assert.deepEqual(snippet, { url: `${FILE}#L3-L5`, repo: "me/repo", commit: COMMIT, path: "src/a%20b.py", from: 3, to: 5 });
  assert.equal(rawUrl(snippet!), `https://raw.githubusercontent.com/me/repo/${COMMIT}/src/a%20b.py`);
  assert.deepEqual(others.map((s) => [s.from, s.to]), [[7, 9]]);
});

test("snippets are found wherever the site renders one: in lists, callouts and footnotes", () => {
  const line = (n: number) => `${FILE}#L${n}`;
  const markdown = `- a\n\n  ${line(1)}\n\n> [!NOTE]\n> ${line(2)}\n\nText[^1][^2]\n\n[^1]: ${line(3)}\n[^2]: Note\n\n    ${line(4)}\n`;
  const found = snippetsIn(markdown).map((s) => s.from);
  const html = renderMarkdown(markdown, "", {}, {}, Object.fromEntries([1, 2, 3, 4].map((n) => [line(n), `code ${n}`])));
  assert.deepEqual(found, [1, 2, 3, 4]);
  assert.equal(html.match(/class="snippet-source"/g)?.length, 4);
});

test("other links to GitHub stay links", () => {
  for (const md of [
    `see ${FILE}#L3`,
    `${FILE}#L3 is the code`,
    `[the code](${FILE}#L3)`,
    FILE,
    `https://github.com/me/repo/blob/${COMMIT}/../main/a.py#L3`,
    // fetch reads a backslash as a slash.
    `https://github.com/me/repo/blob/${COMMIT}/..\\main/a.py#L3`,
    `https://github.com/me/repo/blob/${COMMIT}/a/%2E%2e/%2e./main/a.py#L3`,
    `https://github.com/../repo/blob/${COMMIT}/main/a.py#L3`,
    "https://github.com/me/repo/blob/main/a.py#L3",
    `https://github.com.evil.example/me/repo/blob/${COMMIT}/a.py#L3`,
    `\`${FILE}#L3\``,
  ]) {
    assert.deepEqual(snippetsIn(md), [], md);
  }
});

test("the lines lose the indentation they share, and blank lines do not count", () => {
  assert.equal(cut("a\r\n    if x:\r\n\r\n        y\r\n", 2, 4), "if x:\n\n    y");
  assert.equal(cut("\tx\n  y\n", 1, 2), "\tx\n  y");
  assert.equal(cut("a\nb", 2, 2), "b");
});

test("lines past the end of the file are an error", () => {
  assert.throws(() => cut("a\nb\n", 2, 3), /the file has 2 lines/);
  assert.throws(() => cut("a", 0, 1), /the file has 1 lines/);
});

test("a file's language is its extension or its name", () => {
  assert.deepEqual(["src/a.test.ts", "Dockerfile", "x/B.PY"].map(languageOf), ["ts", "dockerfile", "py"]);
});

test("a fetched snippet renders as a code block with its file name and source; one that was not fetched stays a link", () => {
  const url = `https://github.com/me/repo/blob/${COMMIT}/src/a.py#L3-L5`;
  const html = renderMarkdown(url, "", {}, {}, { [url]: "print('<b>')" });
  assert.match(html, /^<div class="code-block"><div class="code-bar"><span class="code-title">src\/a\.py<\/span><span>Python<\/span>/);
  assert.match(html, /<pre class="shiki/);
  assert.doesNotMatch(html, /<b>/);
  assert.match(html, /<p class="snippet-source">出自 <a href="[^"]*#L3-L5"[^>]*>me\/repo<\/a> 第 3–5 行<\/p>\n$/);
  assert.match(renderMarkdown(url, "", {}, {}, {}), /^<p><a href="[^"]*#L3-L5"[^>]*class="external">/);
});
