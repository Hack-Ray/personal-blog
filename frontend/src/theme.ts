export type Theme = "system" | "light" | "dark";

const KEY = "theme";
export const THEMES: Theme[] = ["system", "light", "dark"];
export const THEME_LABEL: Record<Theme, string> = { system: "跟隨系統", light: "淺色", dark: "深色" };
/** The page background (--bg in globals.css) per theme, for the mobile browser bar. */
export const THEME_COLOR = { light: "#ffffff", dark: "#0d1117" } as const;
export const THEME_COLOR_MEDIA = { light: "(prefers-color-scheme: light)", dark: "(prefers-color-scheme: dark)" } as const;

/**
 * Runs in <head> before first paint so a stored choice never flashes the other theme,
 * and points the theme-color metas (rendered just above it) at the forced theme's colour.
 */
export const THEME_SCRIPT = `try{var t=localStorage.getItem("${KEY}"),c=${JSON.stringify(THEME_COLOR)};if(t==="light"||t==="dark"){document.documentElement.dataset.theme=t;document.querySelectorAll('meta[name="theme-color"]').forEach(function(m){m.content=c[t]})}}catch(e){}`;


export function readTheme(): Theme {
  try {
    const t = localStorage.getItem(KEY);
    return t === "light" || t === "dark" ? t : "system";
  } catch {
    return "system";
  }
}

export function setTheme(theme: Theme): void {
  if (theme === "system") delete document.documentElement.dataset.theme;
  else document.documentElement.dataset.theme = theme;
  try {
    if (theme === "system") localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, theme);
  } catch {}
  syncThemeColor(theme);
  // An embedded giscus iframe does not see our attribute, so tell it.
  const frame = document.querySelector<HTMLIFrameElement>("iframe.giscus-frame");
  frame?.contentWindow?.postMessage({ giscus: { setConfig: { theme: giscusTheme(theme) } } }, "https://giscus.app");
}

export const giscusTheme = (theme: Theme): string => (theme === "system" ? "preferred_color_scheme" : theme);

/** The theme-color metas follow the system scheme; a forced theme points both at its own colour. */
export function syncThemeColor(theme: Theme): void {
  for (const meta of document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')) {
    const own = meta.media === THEME_COLOR_MEDIA.dark ? "dark" : "light";
    meta.content = THEME_COLOR[theme === "system" ? own : theme];
  }
}
