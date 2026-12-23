/** Opens a new issue about an article in `repo` ("owner/name"), filled in as far as the site can. */
export function feedbackUrl(repo: string, url: string, title: string): string {
  const query = new URLSearchParams({ title: `文章勘誤：${title}`, body: `文章：${url}\n\n有誤的地方：\n` });
  return `https://github.com/${repo}/issues/new?${query}`;
}
