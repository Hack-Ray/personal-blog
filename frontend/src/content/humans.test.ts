import assert from "node:assert/strict";
import { test } from "node:test";
import { buildHumansTxt } from "./humans.ts";
import { DEFAULT_PROFILE } from "./parse.ts";

test("humans.txt names the author, their links and the site", () => {
  const profile = {
    ...DEFAULT_PROFILE,
    name: "Ann",
    links: [{ label: "GitHub", url: "https://github.com/ann" }],
    site: { ...DEFAULT_PROFILE.site, title: "Ann's\nnotes" },
  };
  assert.equal(
    buildHumansTxt({ articles: [], profile }, (path) => `https://example.com/blog${path}`),
    [
      "/* AUTHOR */",
      "Name: Ann",
      "About: https://example.com/blog/about/",
      "GitHub: https://github.com/ann",
      "",
      "/* SITE */",
      "Name: Ann's notes",
      "URL: https://example.com/blog/",
      "Language: zh-Hant",
      "",
    ].join("\n"),
  );
});
