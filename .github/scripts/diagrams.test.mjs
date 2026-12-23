// docs/architecture/diagrams.en.md translates the diagrams of two Chinese documents. This fails when only one side is changed.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const read = (name) => readFileSync(new URL(`../../docs/architecture/${name}`, import.meta.url), "utf8");
const diagrams = (name) => [...read(name).matchAll(/^```mermaid\n([\s\S]*?)^```$/gm)].map(([, source]) => source);

/** A diagram's nodes and arrows without the words on them. */
const shape = (source) =>
  source
    .trim()
    .split("\n")
    .map((line) =>
      line
        .replace(/^( *(?:(?:actor|participant) \w+ as|loop)) .*/, "$1")
        .replace(/^( *\S+?(?:->>| --> )\S+?): .*/, "$1")
        .replace(/"[^"]*"/g, '""'),
    );

test("the English diagrams have the same nodes and arrows as the Chinese ones", () => {
  const chinese = [...diagrams("how-it-works.md"), ...diagrams("aws.md")].map(shape);
  const english = diagrams("diagrams.en.md").map(shape);
  assert.equal(chinese.length, 5);
  assert.deepEqual(english, chinese);
});

test("no Chinese is left in the English diagrams", () => {
  assert.doesNotMatch(diagrams("diagrams.en.md").join(""), /\p{Script=Han}|[，、：（）]/u);
});
