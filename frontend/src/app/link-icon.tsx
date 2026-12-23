import { brandOf } from "../content/brand.ts";
import { BRAND_ICONS } from "./brand-icons.ts";
import { Icon } from "./site-icon.tsx";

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
  return <Icon name={url.startsWith("mailto:") ? "mail" : "link"} className="link-icon" />;
}
