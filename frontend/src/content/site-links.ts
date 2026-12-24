/** Old site roots include the old basePath, so sibling sites on the same host stay external. */
export function legacySiteUrls(value: string): string[] {
  return value.split(",").map((v) => v.trim().replace(/\/+$/, "")).filter(Boolean).map((value) => {
    const url = new URL(value);
    if (!/^https?:$/.test(url.protocol) || url.username || url.password || url.search || url.hash) {
      throw new Error("LEGACY_SITE_URLS must contain http(s) site roots without credentials, queries or fragments");
    }
    return url.href.replace(/\/+$/, "");
  }).sort((a, b) => b.length - a.length);
}

/** Whether the address is `root` or is under it; "https://a.example" does not cover "https://a.example.org". */
const isUnder = (href: string, root: string): boolean => href.startsWith(root) && /^(?:$|[/?#])/.test(href.slice(root.length));

/** Whether a link leaves the site served from `origin` ("" when that is unknown). */
export const isExternal = (href: string, origin: string): boolean => /^https?:\/\//i.test(href) && !(origin && isUnder(href, origin));

export function migrateSiteLink(href: string, basePath: string, roots: readonly string[]): string {
  for (const root of roots) {
    if (isUnder(href, root)) {
      const suffix = href.slice(root.length);
      return `${basePath}${suffix.startsWith("/") ? suffix : `/${suffix}`}`;
    }
  }
  return href;
}
