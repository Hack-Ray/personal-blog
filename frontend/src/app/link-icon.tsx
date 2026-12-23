import { brandOf } from "../content/brand.ts";
import { BRAND_ICONS } from "./brand-icons.ts";

/** The icon in front of a profile link: the site's mark, an envelope, or a plain link. The link's text names it. */
export function LinkIcon({ url }: { url: string }) {
  const brand = brandOf(url);
  if (brand) {
    return (
      <svg className="link-icon" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <path d={BRAND_ICONS[brand]} />
      </svg>
    );
  }
  return (
    <svg className="link-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {url.startsWith("mailto:") ? (
        <path d="M4 5h16a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1zM3 7l9 6 9-6" />
      ) : (
        <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
      )}
    </svg>
  );
}
