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

test("the diff turns one text into the other and never shows more changed lines than needed", () => {
  const shared = (a: string[], b: string[]): number => {
    if (a.length === 0 || b.length === 0) return 0;
    const [x, ...restA] = a;
    const [y, ...restB] = b;
    return x === y ? 1 + shared(restA, restB) : Math.max(shared(restA, b), shared(a, restB));
  };
  // Every text of one to four lines made of "x", "y" and "z", against every other.
  const longer = (texts: string[][]) => texts.flatMap((t) => ["x", "y", "z"].map((line) => [...t, line]));
  const texts = [1, 2, 3, 4].flatMap((n) => Array.from({ length: n }).reduce<string[][]>((t) => longer(t), [[]]));
  for (const before of texts) {
    for (const after of texts) {
      const left = [...before];
      const right = [...after];
      let changed = 0;
      for (const line of diffLines(before.join("\n"), after.join("\n"))) {
        if (line.kind === "gap") assert.deepEqual(left.splice(0, line.lines), right.splice(0, line.lines));
        else {
          if (line.kind !== "added") assert.equal(left.shift(), line.text);
          if (line.kind !== "removed") assert.equal(right.shift(), line.text);
          if (line.kind !== "same") changed++;
        }
      }
      assert.deepEqual([left, right], [[], []]);
      assert.equal(changed, before.length + after.length - 2 * shared(before, after), `${before} / ${after}`);
    }
  }
});
