import type { Metadata, Viewport } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { loadSiteContent } from "../content/load.ts";
import { absoluteUrl, BASE_PATH, DEFAULT_OG_IMAGE, siteOg, TIME_ZONE } from "../site.ts";
import "./globals.css";
import { THEME_COLOR, THEME_COLOR_MEDIA, THEME_SCRIPT } from "../theme.ts";
import { GitHubPinned } from "../components/github-pinned.tsx";
import { HeaderNav } from "../components/header-nav.tsx";
import { HeaderSearch } from "../components/header-search.tsx";
import { LinkIcon } from "../components/link-icon.tsx";
import { NavLink } from "../components/nav-link.tsx";
import { PageFade } from "../components/page-fade.tsx";
import { PostDate } from "../components/post-date.tsx";
import { ScrollToTop } from "../components/scroll-to-top.tsx";
import { ThemeToggle } from "../components/theme-toggle.tsx";

// styles/base.css keeps content out of the unsafe areas.
export const viewport: Viewport = { viewportFit: "cover" };

const yearFormat = new Intl.DateTimeFormat("en-US", { year: "numeric", timeZone: TIME_ZONE });

export function generateMetadata(): Metadata {
  const { title, description } = loadSiteContent().profile.site;
  const googleVerification = process.env.GOOGLE_SITE_VERIFICATION;
  return {
    title: { default: title, template: `%s | ${title}` },
    description: description || undefined,
    openGraph: { ...siteOg(title), images: [DEFAULT_OG_IMAGE] },
    twitter: { card: "summary", images: [DEFAULT_OG_IMAGE] },
    // Lets Google show large image previews, e.g. in Discover. Pages that set robots (noindex) replace this.
    robots: { "max-image-preview": "large" },
    // Edit frontend/public/icon.svg and run `npm run icons` to change them and og-default.png.
    icons: {
      icon: [
        { url: `${BASE_PATH}/favicon.ico`, sizes: "48x48" },
        { url: `${BASE_PATH}/icon.svg`, type: "image/svg+xml" },
      ],
      apple: { url: `${BASE_PATH}/apple-touch-icon.png`, sizes: "180x180" },
    },
    verification: googleVerification ? { google: googleVerification } : undefined,
  };
}

export default function RootLayout({ children }: { children: ReactNode }) {
  const { name, links, site } = loadSiteContent().profile;
  const { title } = site;
  return (
    <html lang="zh-Hant" suppressHydrationWarning>
      <head>
        {/* Not viewport.themeColor: Next re-renders those on client navigation and would undo a forced theme's colour. */}
        {(["light", "dark"] as const).map((scheme) => (
          <meta key={scheme} name="theme-color" media={THEME_COLOR_MEDIA[scheme]} content={THEME_COLOR[scheme]} />
        ))}
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
        {/* Not metadata.alternates: every page sets its own alternates.canonical, which replaces the layout's. */}
        <link rel="alternate" type="application/rss+xml" title={title} href={absoluteUrl("/feed.xml")} />
        <link rel="alternate" type="application/feed+json" title={title} href={absoluteUrl("/feed.json")} />
      </head>
      <body>
        <ScrollToTop />
        <a className="skip-link" href="#main">
          跳到主要內容
        </a>
        <header>
          <Link href="/" className="site-title">
            <img src={`${BASE_PATH}/icon.svg`} alt="" width="32" height="32" />
            {title}
          </Link>
          <HeaderNav>
            <NavLink href="/">首頁</NavLink>
            <NavLink href="/posts/" sections={["/posts/", "/archive/"]}>
              文章
            </NavLink>
            <NavLink href="/topics/" sections={["/topics/", "/tags/", "/series/"]}>
              分類
            </NavLink>
            <HeaderSearch />
            <NavLink href="/about/">關於</NavLink>
            <ThemeToggle />
          </HeaderNav>
        </header>
        <main id="main">
          {children}
          <GitHubPinned />
        </main>
        <PageFade />
        <footer>
          <div className="footer-columns">
            <section>
              <h2>{title}</h2>
              {site.description && <p>{site.description}</p>}
            </section>
            <nav aria-label="頁尾">
              <h2>網站</h2>
              <ul>
                <li>
                  <Link href="/posts/">文章</Link>
                </li>
                <li>
                  <Link href="/topics/">分類</Link>
                </li>
                <li>
                  <Link href="/archive/">歸檔</Link>
                </li>
                <li>
                  <Link href="/about/">關於</Link>
                </li>
                <li>
                  <a href={`${BASE_PATH}/feed.xml`}>RSS</a>
                </li>
              </ul>
            </nav>
            {links.length > 0 && (
              <section>
                <h2>連結</h2>
                <ul>
                  {links.map((l, i) => (
                    <li key={i}>
                      <a href={l.url} rel="me noopener">
                        <LinkIcon url={l.url} />
                        {l.label}
                      </a>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </div>
          <p>
            <span>{site.footer || `© ${yearFormat.format(new Date())} ${name}`}</span>
            <span>
              網站更新於 <PostDate date={new Date()} />
            </span>
            <a href="#">回到頂端</a>
          </p>
        </footer>
      </body>
    </html>
  );
}
