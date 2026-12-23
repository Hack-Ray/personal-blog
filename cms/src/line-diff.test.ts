import assert from "node:assert/strict";
import { test } from "node:test";
import { diffLines } from "./line-diff.ts";

/** The diff as text, one line per entry. */
const diff = (before: string[], after: string[]) =>
  diffLines(before.join("\n"), after.join("\n")).map((l) => (l.kind === "gap" ? `@${l.lines}` : { same: " ", added: "+", removed: "-" }[l.kind] + l.text));

test("a changed line shows as removed and added, with two lines around it", () => {
  assert.deepEqual(diff(["1", "2", "3", "x", "4", "5", "6", "7"], ["1", "2", "3", "y", "4", "5", "6", "7"]), ["@1", " 2", " 3", "-x", "+y", " 4", " 5", "@2"]);
});

test("unchanged lines between two changes stay in place", () => {
  assert.deepEqual(diff(["a", "k", "b"], ["k", "b", "c"]), ["-a", " k", " b", "+c"]);
  assert.deepEqual(diff(["a", "a"], ["a", "a", "a"]), [" a", " a", "+a"]);
  assert.deepEqual(diff(["a"], ["a"]), ["@1"]);
});

test("texts too long to compare line by line show as replaced", () => {
  const long = (mark: string) => Array.from({ length: 2100 }, (_, i) => `${mark}${i}`);
  const lines = diffLines(long("a").join("\n"), long("b").join("\n"));
  assert.deepEqual([lines.length, lines[0]!.kind, lines.at(-1)!.kind], [4200, "removed", "added"]);
});
