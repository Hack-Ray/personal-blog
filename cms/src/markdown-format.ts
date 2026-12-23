export type Format = "bold" | "link" | "code" | "callout";

/** Replaces `from`–`to` with `insert`, then selects `select`. */
export type Edit = { from: number; to: number; insert: string; select: [number, number] };

type Keys = Pick<KeyboardEvent, "key" | "ctrlKey" | "metaKey" | "shiftKey" | "altKey">;

const SHORTCUTS: Record<string, Format> = { b: "bold", k: "link", e: "code" };

/** Ctrl or ⌘ with B, K or E. */
export const formatShortcut = (e: Keys): Format | undefined =>
  (e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey ? SHORTCUTS[e.key.toLowerCase()] : undefined;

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
  if (markdown.slice(0, from).endsWith(marker) && markdown.startsWith(marker, to)) {
    return { from: from - n, to: to + n, insert: text, select: [from - n, to - n] };
  }
  if (text.length > 2 * n && text.startsWith(marker) && text.endsWith(marker) && !text.slice(n, -n).includes(marker)) {
    return { from, to, insert: text.slice(n, -n), select: [from, to - 2 * n] };
  }
  return { from, to, insert: marker + text + marker, select: [from + n, to + n] };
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
  const from = markdown.lastIndexOf("\n", start - 1) + 1;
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
