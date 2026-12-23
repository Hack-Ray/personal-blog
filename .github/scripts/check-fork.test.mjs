import assert from "node:assert/strict";
import { test } from "node:test";
import { checkFork, contentRepoOf } from "./check-fork.mjs";

const ready = {
  repo: { full_name: "me/personal-blog", private: false, has_issues: true, has_discussions: false },
  pages: { build_type: "workflow", html_url: "https://me.example/personal-blog/" },
  variables: {},
  secrets: ["CONTENT_REPO_TOKEN"],
  content: { private: true, hasManifest: true },
};
const errors = (change) => checkFork({ ...ready, ...change }).filter((r) => r.level === "error").map((r) => r.text);

test("a fork set up with only the required settings has no errors", () => {
  assert.deepEqual(errors({}), []);
});

test("a new fork is told about each missing setting", () => {
  const found = errors({ pages: null, secrets: [], content: null });
  assert.equal(found.length, 3);
  assert.match(found[0], /Pages/);
  assert.match(found[1], /CONTENT_REPO_TOKEN/);
  assert.match(found[2], /me\/personal-blog-content/);
});

test("Pages built from a branch, a public content repo and a missing manifest are errors", () => {
  const found = errors({
    pages: { ...ready.pages, build_type: "legacy" },
    content: { private: false, hasManifest: false },
  });
  assert.equal(found.length, 3);
});

test("a GitHub App replaces the token, and needs its private key", () => {
  const variables = { APP_CLIENT_ID: "Iv1" };
  assert.match(errors({ variables, secrets: ["CONTENT_REPO_TOKEN"] }).join(), /APP_PRIVATE_KEY/);
  assert.deepEqual(errors({ variables, secrets: ["APP_PRIVATE_KEY"] }), []);
});

test("giscus needs both ids and Discussions", () => {
  assert.match(errors({ variables: { GISCUS_REPO_ID: "R" } }).join(), /GISCUS_CATEGORY_ID/);
  const variables = { GISCUS_REPO_ID: "R", GISCUS_CATEGORY_ID: "C" };
  assert.match(errors({ variables }).join(), /Discussions/);
  assert.deepEqual(errors({ variables, repo: { ...ready.repo, has_discussions: true } }), []);
  assert.deepEqual(errors({ variables: { ...variables, GISCUS_REPO: "me/other" } }), []);
});

test("CONTENT_REPO overrides the default name", () => {
  assert.equal(contentRepoOf("me/blog", {}), "me/blog-content");
  assert.equal(contentRepoOf("me/blog", { CONTENT_REPO: "me/words" }), "me/words");
});
