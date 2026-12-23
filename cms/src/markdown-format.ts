export type Format = "bold" | "link" | "code" | "callout";

/** Replaces `from`–`to` with `insert`, then selects `select`. */
export type Edit = { from: number; to: number; insert: string; select: [number, number] };

type Keys = Pick<KeyboardEvent, "key" | "ctrlKey" | "metaKey" | "shiftKey" | "altKey">;

const SHORTCUTS: Record<string, Format> = { b: "bold", k: "link", e: "code" };

/** Ctrl with B, K or E, or ⌘ on a Mac, where Ctrl with these keys moves the caret and deletes. */
export const formatShortcut = (e: Keys, mac: boolean): Format | undefined =>
  (mac ? e.metaKey && !e.ctrlKey : e.ctrlKey && !e.metaKey) && !e.shiftKey && !e.altKey ? SHORTCUTS[e.key.toLowerCase()] : undefined;

/** The edit that applies `format` to the selection `start`–`end`. */
export function formatEdit(markdown: string, start: number, end: number, format: Format): Edit {
  if (format === "callout") return callout(markdown, start, end);
  // Spaces beside a marker keep it from working, so they stay outside.
  const selected = markdown.slice(start, end);
  const text = selected.trim();
  if (text) {
    start += selected.length - selected.trimStart().length;
    end = start + text.length;
  } else {
    start = end;
  }
  if (format === "bold") return toggle(markdown, start, end, "**");
  if (format === "link") return link(start, end, text);
  return text.includes("\n") ? codeBlock(markdown, start, end) : inlineCode(markdown, start, end, text);
}

const longestRun = (text: string) => Math.max(0, ...[...text.matchAll(/`+/g)].map((m) => m[0].length));

function toggle(markdown: string, from: number, to: number, marker: string): Edit {
  const text = markdown.slice(from, to);
  const n = marker.length;
  const line = markdown.slice(0, from).split("\n").at(-1)!;
  const opened = line.split(marker).length % 2 === 0;
  if (from === to && opened && !line.endsWith(marker) && markdown.startsWith(marker, to)) {
    return { from, to, insert: "", select: [to + n, to + n] }; // typed up to the closing marker, so step past it
  }
  if (markdown.slice(0, from).endsWith(marker) && markdown.startsWith(marker, to)) {
    return { from: from - n, to: to + n, insert: text, select: [from - n, to - n] };
  }
  if (text.length > 2 * n && text.startsWith(marker) && text.endsWith(marker) && !text.slice(n, -n).includes(marker)) {
    return { from, to, insert: text.slice(n, -n), select: [from, to - 2 * n] };
  }
  if (marker === "**") [from, to] = boldable(markdown, from, to);
  return { from, to, insert: marker + markdown.slice(from, to) + marker, select: [from + n, to + n] };
}

const OPENING = /^[「『（《〈【“‘"']/;
const CLOSING = /[」』）》〉】”’"'。，、；：！？…,.;:!?]$/;

/** Leaves out quotes and punctuation at the ends of `from`–`to` when "**" between them and a letter would not be read as bold. */
function boldable(markdown: string, from: number, to: number): [number, number] {
  const beforeLetter = /^[^\s\p{P}\p{S}]/u.test(markdown.slice(to));
  const afterLetter = /[^\s\p{P}\p{S}]$/u.test(markdown.slice(0, from));
  let [a, b] = [from, to];
  if (beforeLetter) while (b > a && CLOSING.test(markdown.slice(a, b))) b--;
  if (afterLetter) while (b > a && OPENING.test(markdown.slice(a, b))) a++;
  return a < b ? [a, b] : [from, to];
}

function link(from: number, to: number, text: string): Edit {
  if (/^https?:\/\/\S+$/.test(text)) return { from, to, insert: `[](${text})`, select: [from + 1, from + 1] };
  const caret = text ? from + text.length + "[](".length : from + 1;
  return { from, to, insert: `[${text}]()`, select: [caret, caret] };
}

function inlineCode(markdown: string, from: number, to: number, text: string): Edit {
  const run = longestRun(text);
  if (run === 0 || /^`[^`]+`$/.test(text)) return toggle(markdown, from, to, "`");
  const fence = "`".repeat(run + 1);
  const start = from + fence.length + 1;
  return { from, to, insert: `${fence} ${text} ${fence}`, select: [start, start + text.length] };
}

/** Grows the selection to whole lines. */
function lines(markdown: string, start: number, end: number): { from: number; to: number; text: string } {
  const from = start === 0 ? 0 : markdown.lastIndexOf("\n", start - 1) + 1;
  const next = markdown.indexOf("\n", end);
  const to = next === -1 ? markdown.length : next;
  return { from, to, text: markdown.slice(from, to) };
}

function codeBlock(markdown: string, start: number, end: number): Edit {
  const { from, to, text } = lines(markdown, start, end);
  const fence = "`".repeat(Math.max(3, longestRun(text) + 1));
  const caret = from + fence.length; // where the language goes
  return { from, to, insert: `${fence}\n${text}\n${fence}`, select: [caret, caret] };
}

function callout(markdown: string, start: number, end: number): Edit {
  // A selection that ends right after a line break does not include the next line.
  const { from, to, text } = lines(markdown, start, end > start && markdown[end - 1] === "\n" ? end - 1 : end);
  const before = from === 0 || /(^|\n)[ \t]*\n$/.test(markdown.slice(0, from)) ? "" : "\n";
  const after = to === markdown.length || /^\n[ \t]*(\n|$)/.test(markdown.slice(to)) ? "" : "\n";
  const quoted = text.split("\n").map((line) => `> ${line}`).join("\n");
  const body = `${before}> [!NOTE]\n${quoted}`;
  const caret = from + body.length;
  return { from, to, insert: body + after, select: [caret, caret] };
}
