import assert from "node:assert/strict";
import { test } from "node:test";
import { parseRecent, withRecent } from "./recent-searches.ts";

test("the latest search comes first and at most five are kept", () => {
  assert.deepEqual(withRecent(["a", "b"], " c "), ["c", "a", "b"]);
  assert.deepEqual(withRecent(["1", "2", "3", "4", "5"], "6"), ["6", "1", "2", "3", "4"]);
});

test("a repeated search moves to the front instead of appearing twice", () => {
  assert.deepEqual(withRecent(["docker", "FastAPI"], "fastapi"), ["fastapi", "docker"]);
});

test("a blank search is not kept", () => {
  assert.deepEqual(withRecent(["a"], "  "), ["a"]);
});

test("stored text that is not a list of strings reads as no searches", () => {
  for (const stored of [null, "", "{", "{}", "null", "3"]) assert.deepEqual(parseRecent(stored), []);
  assert.deepEqual(parseRecent('["a",1,null,"b"]'), ["a", "b"]);
});
