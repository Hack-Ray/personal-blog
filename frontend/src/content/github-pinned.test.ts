import assert from "node:assert/strict";
import { test } from "node:test";
import { parsePinnedResponse } from "./github-pinned.ts";

function node(overrides: Record<string, unknown> = {}) {
  return {
    name: "hello",
    owner: { login: "octocat" },
    url: "https://github.com/octocat/hello",
    description: "A repo",
    stargazerCount: 3,
    primaryLanguage: { name: "TypeScript", color: "#3178c6" },
    pushedAt: "2026-03-01T00:00:00Z",
    languages: { totalSize: 200, edges: [{ size: 150, node: { name: "TypeScript", color: "#3178c6" } }, { size: 30, node: { name: "CSS", color: "purple" } }] },
    ...overrides,
  };
}

const response = (...nodes: unknown[]) => ({ data: { user: { pinnedItems: { nodes } } } });

test("pinned repos: own repos use the bare name", () => {
  assert.deepEqual(parsePinnedResponse(response(node()), "octocat"), [
    {
      name: "hello",
      url: "https://github.com/octocat/hello",
      description: "A repo",
      language: "TypeScript",
      languageColor: "#3178c6",
      languages: [
        { name: "TypeScript", color: "#3178c6", percent: 75 },
        { name: "CSS", color: null, percent: 15 },
      ],
      stars: 3,
      pushedAt: "2026-03-01T00:00:00Z",
    },
  ]);
});

test("pinned repos: owner login is compared case-insensitively", () => {
  assert.equal(parsePinnedResponse(response(node()), "OctoCat")[0].name, "hello");
});

test("pinned repos: foreign repos get an owner prefix", () => {
  const repos = parsePinnedResponse(response(node({ owner: { login: "someorg" }, url: "https://github.com/someorg/hello" })), "octocat");
  assert.equal(repos[0].name, "someorg/hello");
});

test("pinned repos: missing description and language stay null", () => {
  const [repo] = parsePinnedResponse(response(node({ description: null, primaryLanguage: null })), "octocat");
  assert.equal(repo.description, null);
  assert.equal(repo.language, null);
  assert.equal(repo.languageColor, null);
});

test("pinned repos: an empty repository has no languages and no push time", () => {
  const [repo] = parsePinnedResponse(response(node({ pushedAt: null, languages: { totalSize: 0, edges: [] } })), "octocat");
  assert.deepEqual(repo.languages, []);
  assert.equal(repo.pushedAt, null);
});

test("pinned repos: only #rrggbb language colors are kept", () => {
  const color = (value: unknown) => parsePinnedResponse(response(node({ primaryLanguage: { name: "Go", color: value } })), "octocat")[0].languageColor;
  assert.equal(color("#00ADD8"), "#00ADD8");
  assert.equal(color("red"), null);
  assert.equal(color("#fff"), null);
  assert.equal(color("#00ADD8; background: url(x)"), null);
  assert.equal(color(null), null);
  assert.equal(color(123), null);
});

test("pinned repos: no pinned items is an empty list", () => {
  assert.deepEqual(parsePinnedResponse(response(), "octocat"), []);
});

test("pinned repos: GraphQL errors throw with their message", () => {
  assert.throws(() => parsePinnedResponse({ errors: [{ message: "Bad credentials" }] }, "octocat"), /Bad credentials/);
});

test("pinned repos: unknown user throws", () => {
  assert.throws(() => parsePinnedResponse({ data: { user: null } }, "octocat"), /octocat/);
});

test("pinned repos: non-github urls are rejected", () => {
  assert.throws(() => parsePinnedResponse(response(node({ url: "https://evil.example/octocat/hello" })), "octocat"), /url/);
  assert.throws(() => parsePinnedResponse(response(node({ url: "javascript:alert(1)" })), "octocat"), /url/);
});

test("pinned repos: malformed nodes throw", () => {
  assert.throws(() => parsePinnedResponse(response(null), "octocat"));
  for (const stargazerCount of ["3", -1, 1.5]) assert.throws(() => parsePinnedResponse(response(node({ stargazerCount })), "octocat"));
  assert.throws(() => parsePinnedResponse(response(node({ pushedAt: "yesterday" })), "octocat"), /push time/);
  assert.throws(() => parsePinnedResponse(response(node({ languages: { edges: [] } })), "octocat"), /languages/);
  assert.throws(() => parsePinnedResponse(response(node({ languages: { totalSize: 1, edges: [{ size: 1 }] } })), "octocat"), /languages/);
  assert.throws(() => parsePinnedResponse("nope", "octocat"));
});
