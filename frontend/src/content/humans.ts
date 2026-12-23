import type { SiteContent } from "./model.ts";

const oneLine = (s: string) => s.replace(/\s+/g, " ").trim();

/** The site's humans.txt (https://humanstxt.org): who writes the site and where to find them;
 * `url` maps a site path to an absolute URL. */
export function buildHumansTxt({ profile }: SiteContent, url: (path: string) => string): string {
  return [
    "/* AUTHOR */",
    `Name: ${oneLine(profile.name)}`,
    `About: ${url("/about/")}`,
    ...profile.links.map((l) => `${oneLine(l.label)}: ${l.url}`),
    "",
    "/* SITE */",
    `Name: ${oneLine(profile.site.title)}`,
    `URL: ${url("/")}`,
    "Language: zh-Hant",
    "",
  ].join("\n");
}
