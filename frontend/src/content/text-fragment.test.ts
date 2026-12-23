import assert from "node:assert/strict";
import { test } from "node:test";
import { textFragment } from "./text-fragment.ts";

/** The fragment for the text between "[" and "]", decoded so the cases stay readable. */
function fragment(...marked: string[]) {
  const point = (mark: string) => {
    const block = marked.findIndex((b) => b.includes(mark));
    return { block, offset: marked[block]!.replace(mark === "]" ? "[" : "]", "").indexOf(mark) };
  };
  const found = textFragment(marked.map((b) => b.replace(/[[\]]/g, "")), point("["), point("]"));
  return found && decodeURIComponent(found.replace("#:~:text=", ""));
}

test("a short passage is linked whole", () => {
  assert.equal(fragment("The quick [brown fox] jumps."), "brown fox");
  assert.equal(fragment("The quick[ brown fox ]jumps."), "brown fox");
});

test("half a word grows to the whole word, in Chinese too", () => {
  assert.equal(fragment("The quick br[own fo]x jumps."), "brown fox");
  assert.equal(fragment("舊網址會留下一頁，立[即轉到新網]址。"), "立即轉到新網址");
});

test("a long passage is linked by its first and last words, and so is one over several paragraphs", () => {
  const long = Array.from({ length: 30 }, (_, i) => `word${i}`).join(" ");
  assert.equal(fragment(`Before [${long}] after`), "word0 word1 word2 word3,word27 word28 word29");
  assert.equal(fragment("One [two three.", "Middle.", "Four five] six"), "two three.,Four five");
});

test("a passage that starts or ends at the edge of a paragraph leaves the neighbour out", () => {
  assert.equal(fragment("One.[", "Two three.", "]Four."), "Two three.");
});

test("a passage whose words occur earlier on the page gets the words before it as context", () => {
  assert.equal(fragment("建置流程", "這裡說明[建置流程]。"), "這裡說明-,建置流程");
  assert.equal(fragment("Setup", "The end.", "[setup]"), "The end.-,setup");
  assert.equal(fragment("[Setup]", "Setup"), "Setup");
});

test("text above the article counts as a repeat, but only article text is context", () => {
  const point = (offset: number) => ({ block: 1, offset });
  assert.equal(decodeURIComponent(textFragment(["The end.", "Setup"], point(0), point(5), "Contents Setup")!), "#:~:text=The end.-,Setup");
});

test("next to text that changes, the words after the passage are the context", () => {
  const link = (blocks: (string | null)[]) => decodeURIComponent(textFragment(blocks, { block: 2, offset: 0 }, { block: 2, offset: 5 })!);
  assert.equal(link(["Again.", null, "Again.", "Then more."]), "#:~:text=Again,-.");
  assert.equal(link(["Again", null, "Again", "Then more."]), "#:~:text=Again,-Then more.");
  assert.equal(link(["Again", null, "Again", null]), "#:~:text=Again");
});

test("characters that separate the parts of a fragment are encoded", () => {
  assert.equal(textFragment(["a-b, c & d"], { block: 0, offset: 0 }, { block: 0, offset: 10 }), "#:~:text=a%2Db%2C%20c%20%26%20d");
});

test("a blank passage has no link", () => {
  assert.equal(fragment("One[ ]two"), undefined);
});
