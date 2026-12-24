/**
 * RFC 9116 security.txt: tells whoever finds a hole in the site where to report it.
 * `repo` ("owner/name") holds the site's code; its security policy page says how.
 */
export function securityTxt(repo: string, now: Date): string {
  const expires = new Date(now);
  // The RFC advises less than a year. Every deploy moves the date.
  expires.setUTCMonth(expires.getUTCMonth() + 11);
  return [
    `Contact: https://github.com/${repo}/security/policy`,
    `Expires: ${expires.toISOString().slice(0, 19)}Z`,
    "Preferred-Languages: zh-Hant, en",
    "",
  ].join("\n");
}
