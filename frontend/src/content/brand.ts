const HOSTS = {
  Facebook: ["facebook.com"],
  X: ["x.com", "twitter.com"],
  Threads: ["threads.com", "threads.net"],
  LINE: ["line.me"],
  GitHub: ["github.com"],
  LinkedIn: ["linkedin.com"],
};

export type Brand = keyof typeof HOSTS;

/** The site a profile link points to, when it is one the pages have an icon for. */
export function brandOf(url: string): Brand | undefined {
  if (!URL.canParse(url)) return undefined;
  const { hostname } = new URL(url);
  return (Object.keys(HOSTS) as Brand[]).find((b) => HOSTS[b].some((h) => hostname === h || hostname.endsWith(`.${h}`)));
}
