import assert from "node:assert/strict";
import { test } from "node:test";
import { brandOf } from "./brand.ts";

test("a link's site comes from its host, subdomains included", () => {
  assert.equal(brandOf("https://github.com/someone"), "GitHub");
  assert.equal(brandOf("https://www.linkedin.com/in/someone/"), "LinkedIn");
  assert.equal(brandOf("https://twitter.com/someone"), "X");
  assert.equal(brandOf("https://netflix.com/"), undefined);
  assert.equal(brandOf("https://example.com/github.com"), undefined);
  assert.equal(brandOf("mailto:someone@github.com"), undefined);
  assert.equal(brandOf("not a url"), undefined);
});
