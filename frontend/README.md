# Frontend

Public site: Next.js static export. `deploy.yml` serves it on the repo's GitHub Pages; `out/` is plain static files, so any static host can serve it too.

The build reads a Content Snapshot from `SITE_DATA_DIR` (default: `sample-site-data/`). In `deploy.yml` it is your private content repo (Addendum 02, PUB-002).

```sh
npm ci
npm test            # unit tests
npm run typecheck
npm run lint        # Biome's lint rules (../biome.jsonc) and knip: unused files, exports and dependencies
npx playwright install chromium   # once; the build renders Mermaid diagrams with it
npm run build       # copies snapshot images, makes list thumbnails, renders diagrams, writes out/
npm run check-links # every site path a built page links to exists in out/
npm run test:e2e    # browser tests against out/ (sample data), including axe accessibility checks
npm run check-budget # bytes of each page's HTML, JS, CSS and images, and of the search index, against quality-budget.json
npm run lighthouse  # Lighthouse scores per page (about 2.5 minutes); reports in lighthouse-reports/
SITE_DATA_DIR=/path/to/personal-blog-content npm run build
```

## Quality gate

`quality-budget.json` lists the pages to check and the thresholds: byte budgets per page (HTML plus the JS and CSS it loads, raw and gzip, and its images at the largest size a browser would pick), one for the search index, and Lighthouse's minimum score per category (a page can override them with `minScores`). The axe spec in `e2e/a11y.spec.ts`, `scripts/check-budget.ts` and `scripts/lighthouse.ts` all read it. Run `npm run build` first; the Lighthouse script uses Playwright's Chromium. When a page legitimately grows, raise its budget in the same PR and say why. Addendum 04 FE-021 has the reasoning.

Lighthouse runs in CI only when performance-related files change: frontend source (except unit tests), public assets, sample content, build scripts, dependencies, Next/TypeScript configuration, the budget, Node version, or the CI/deploy workflow. Docs, backend, CMS and test-only PRs skip it, and so does a `cms-v*` tag, which deploys only the CMS; all other frontend checks still run. If the commit comparison fails, Lighthouse runs conservatively. A step summary says whether it ran and why.

To force it, open Actions → CI → Run workflow and leave **run_lighthouse** checked. This runs CI only and does not publish the site. A reusable-workflow caller can also pass `run_lighthouse: true`.

## Mutation testing

Coverage says which lines ran, not whether a test would notice a mistake in them. [Stryker](https://stryker-mutator.io/) makes small mistakes on purpose and lists the ones that no test catches. It is not a dependency and not in CI, because a run takes about 6 minutes. Use it after larger changes to the core modules in `stryker.config.json`:

```sh
npx -p @stryker-mutator/core@10.2.0 stryker run                              # all of them; report in reports/mutation/
npx -p @stryker-mutator/core@10.2.0 stryker run --mutate src/content/search.ts
```

On 2026-12-23 the tests caught 96% of 892 mistakes. Many of the rest change only an error's wording or nothing a reader could see, so 100% is not the goal.

## Snapshot format (schema_version 1, draft)

```text
manifest.json
profile.json            optional
articles/{docId}.json
images/{contentHash}.{ext}
```

`manifest.json`:

```json
{
  "schema_version": 1,
  "release_id": "<ULID>",
  "created_at": "<ISO 8601>",
  "articles": [{ "doc_id": "<ULID>", "version": 1, "slug": "my-post", "redirect_from": ["<ULID>"] }],
  "archived_articles": [{ "doc_id": "<ULID>" }]
}
```

`slug` and `redirect_from` appear only when set, on published and archived entries alike. An article lives at `/posts/<slug>/` when it has a slug and at `/posts/<docId>/` otherwise; each `redirect_from` segment is an earlier URL that becomes a redirect page. Every `/posts/<segment>/` must belong to one article (Addendum 04 FE-015).

`articles/{docId}.json` holds `doc_id`, `version`, `title`, `topic` (`slug`, `name`), `tags` (list of `slug`, `name`), `published_at` and `markdown`. Optional keys appear only when set: `updated_at` (from the second version on), `excerpt`, `cover` (an `images/<file>` path the article itself contains), `series` (`slug`, `name`) and `pinned_at`. Markdown references images as `images/<file>` with image syntax (inline or reference-style); text in code, plain links and raw HTML `<img>` are not references. The backend uses the same rule, checked by `test-fixtures/image-refs.json`. Archived articles have no article file.

Articles and the profile intro may not contain raw HTML or arbitrary URLs. Raw HTML is shown as text. Links may use `https:`, `http:`, `mailto:`, `#` anchors or relative paths, and images `images/…` or `https:`. Any other URL fails the build (`src/content/url-policy.ts`). The CMS preview and publish check use a copy of the same rule, and both are tested against `test-fixtures/url-policy.json`.

Articles may use GitHub footnotes (`[^1]`), alert callouts (`> [!NOTE]`) and `mermaid` code blocks (`src/content/article-syntax.ts`, Addendum 04 FE-023). `scripts/render-diagrams.ts` renders the diagrams to SVG in headless Chromium before `next build`, launching it only when the snapshot has one; a diagram with a syntax error fails the build.

`profile.json` is the About page: `name`, `headline`, `location`, optional `avatar` (an `images/<file>` path), `intro` (Markdown), optional `now` (`text` in Markdown, `updated_at`), `links` (`label`, `url`), `experience` (`role`, `organization`, `period`, `description`) and `projects` (`name`, optional `url`, `description`, `outcome`, optional `demo`, `source` and `cover`, `tags`). Links and project URLs must start with `https://` or `mailto:`. A snapshot without it gets the placeholder profile in `src/content/parse.ts`, which matches what the backend seeds.

It also holds `site` (`title`, `description`, `footer`, `aliases`): the title names the site in page titles, the header, `og:site_name` and the RSS feed; a non-empty description is the default meta description and the feed's channel description (the feed falls back to the title); a non-empty footer replaces the default `© year name` footer; `aliases` are other spellings of the title, given only to search engines. `site` may be missing and then is `{"title": "Personal Blog", "description": "", "footer": "", "aliases": []}` (Addendum 04 FE-009); a `site` without `footer` gets `""`, and one without `aliases` gets `[]`.

The build fails, and nothing is deployed, when the schema version is unknown, an article file is missing, its `doc_id` or `version` disagrees with the manifest, a docId is listed twice, `profile.json` is malformed, or a referenced image is missing.

## Build settings

| Variable | Default | Set by `deploy.yml` from |
| --- | --- | --- |
| `BASE_PATH` | `/personal-blog` | the repo's Pages URL (`""` for a custom domain or a `<user>.github.io` repo) |
| `SITE_ORIGIN` | `https://example.com` | the repo's Pages URL; used in canonical URLs, the sitemap, RSS and `og:image` |
| `GISCUS_REPO`, `GISCUS_CATEGORY` | `""`, `Announcements` | repository variables, defaulting to this repo and `Announcements` |
| `GISCUS_REPO_ID`, `GISCUS_CATEGORY_ID` | `""` (no comments) | repository variables, from <https://giscus.app> |
| `GOOGLE_SITE_VERIFICATION` | `""` (no tag) | repository variable; the `content` of Search Console's `google-site-verification` meta tag |
| `PINNED_GITHUB_USER` | `""` (no section) | repository variable; a GitHub login whose pinned repositories every page except articles lists, fetched at build time |
| `GITHUB_TOKEN` | unset | only read when `PINNED_GITHUB_USER` is set (GitHub's GraphQL API requires a token); `deploy.yml` passes `github.token`. Without it the section is omitted with a warning |
| `LEGACY_SITE_URLS` | `""` | repository variable; comma-separated roots of earlier sites, whose links in Markdown become relative links to this site (`docs/site-domain.md`) |

## Icons

`public/icon.svg` is the only source. `npm run icons` writes `favicon.ico`, `apple-touch-icon.png` and `og-default.png` (the share image for pages without one of their own) next to it. Commit the SVG and the three generated files; the build does not regenerate them.

Articles without a cover or uploaded image get their own share image: the build draws `public/og/<docId>.png` (1200x630, the title on the site's dark theme with the icon and site name) with `scripts/generate-share-images.ts`. It is not committed. Titles with Chinese need a CJK font known to fontconfig, such as `fonts-noto-cjk` on Debian/Ubuntu; the build fails when there is none. CI installs it.

## Checking the built site

```sh
GISCUS_REPO_ID=x GISCUS_CATEGORY_ID=x npm run build   # the check expects a comments section
mkdir -p /tmp/site && ln -sfn "$PWD/out" /tmp/site/personal-blog
(cd /tmp/site && python3 -m http.server 8123) &
scripts/verify-site.sh http://127.0.0.1:8123/personal-blog
```

CI runs the same check, the link check and the browser tests (`e2e/`) on the sample-data build (`.github/workflows/ci.yml`). The deploy workflow runs the link check on the real content too, so an article linking to a missing page or image is not deployed. The checks expect the sample data and the default `BASE_PATH` and `SITE_ORIGIN`, which CI uses whatever the fork's own settings are.
