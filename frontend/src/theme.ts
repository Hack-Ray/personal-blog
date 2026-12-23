export type Theme = "system" | "light" | "dark";

const KEY = "theme";
export const THEMES: Theme[] = ["system", "light", "dark"];
export const THEME_LABEL: Record<Theme, string> = { system: "跟隨系統", light: "淺色", dark: "深色" };
/** The page background (--bg in styles/tokens.css) per theme, for the mobile browser bar. */
export const THEME_COLOR = { light: "#ffffff", dark: "#12181b" } as const;
export const THEME_COLOR_MEDIA = { light: "(prefers-color-scheme: light)", dark: "(prefers-color-scheme: dark)" } as const;

const OVERRIDE = "theme-color-override";

/**
 * Runs in <head> before first paint so a stored choice never flashes the other theme.
 * A forced theme also gets its own theme-color meta, first in <head> so it wins over the
 * layout's per-scheme metas, which React owns and must not be edited.
 */
export const THEME_SCRIPT = `try{var t=localStorage.getItem("${KEY}"),c=${JSON.stringify(THEME_COLOR)};if(t==="light"||t==="dark"){document.documentElement.dataset.theme=t;var m=document.createElement("meta");m.name="theme-color";m.id="${OVERRIDE}";m.content=c[t];document.head.prepend(m)}}catch(e){}`;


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

function syncThemeColor(theme: Theme): void {
  let meta = document.getElementById(OVERRIDE) as HTMLMetaElement | null;
  if (theme === "system") {
    meta?.remove();
    return;
  }
  if (!meta) {
    meta = Object.assign(document.createElement("meta"), { name: "theme-color", id: OVERRIDE });
    document.head.prepend(meta);
  }
  meta.content = THEME_COLOR[theme];
}
