import type { Profile } from "../api.ts";
import { URL_POLICY, urlProblems } from "../editor/publish-checks.ts";

// Same rule as the backend and the public site's snapshot parser.
const URL_SCHEME = /^(https:\/\/|mailto:)\S+$/;

// Same limits as Site.aliases in backend/blog/profile.py.
const MAX_ALIASES = 10;
const MAX_ALIAS_LENGTH = 100;

// Same limit as Now.text in backend/blog/profile.py.
const MAX_NOW_LENGTH = 5000;

export interface ProfileForm {
  name: string;
  headline: string;
  location: string;
  /** The uploaded image's id, "" for none. */
  avatar: string;
  intro: string;
  /** "" leaves the section out of the site. */
  now: string;
  links: { label: string; url: string }[];
  experience: { role: string; organization: string; period: string; description: string }[];
  /** url, demo, source and cover (an uploaded image's id) are "" for none; tags is the comma-separated input */
  projects: { name: string; url: string; description: string; outcome: string; demo: string; source: string; cover: string; tags: string }[];
  /** aliases is the comma-separated input */
  site: { title: string; description: string; footer: string; aliases: string };
}

export const EMPTY_ROW = {
  links: { label: "", url: "" },
  experience: { role: "", organization: "", period: "", description: "" },
  projects: { name: "", url: "", description: "", outcome: "", demo: "", source: "", cover: "", tags: "" },
};

export const parseTagList = (input: string): string[] =>
  input
    .split(/[,，、]/)
    .map((t) => t.trim())
    .filter(Boolean);

export function toForm(p: Profile): ProfileForm {
  return {
    avatar: "",
    ...p,
    now: p.now?.text ?? "",
    links: p.links.map((l) => ({ ...l })),
    experience: p.experience.map((e) => ({ ...e })),
    projects: p.projects.map((j) => ({
      name: j.name,
      url: j.url ?? "",
      description: j.description,
      outcome: j.outcome,
      demo: j.demo ?? "",
      source: j.source ?? "",
      cover: j.cover ?? "",
      tags: j.tags.join(", "),
    })),
    site: { ...p.site, aliases: p.site.aliases.join(", ") },
  };
}

export function fromForm(f: ProfileForm): Profile {
  const t = (s: string) => s.trim();
  return {
    name: t(f.name),
    headline: t(f.headline),
    location: t(f.location),
    ...(f.avatar ? { avatar: f.avatar } : {}),
    intro: t(f.intro),
    ...(t(f.now) ? { now: { text: t(f.now) } } : {}),
    links: f.links.map((l) => ({ label: t(l.label), url: t(l.url) })),
    experience: f.experience.map((e) => ({
      role: t(e.role),
      organization: t(e.organization),
      period: t(e.period),
      description: t(e.description),
    })),
    projects: f.projects.map((j) => ({
      name: t(j.name),
      ...(t(j.url) ? { url: t(j.url) } : {}),
      description: t(j.description),
      outcome: t(j.outcome),
      ...(t(j.demo) ? { demo: t(j.demo) } : {}),
      ...(t(j.source) ? { source: t(j.source) } : {}),
      ...(j.cover ? { cover: j.cover } : {}),
      tags: parseTagList(j.tags),
    })),
    site: { title: t(f.site.title), description: t(f.site.description), footer: t(f.site.footer), aliases: parseTagList(f.site.aliases) },
  };
}

/** Problems keyed by field path, e.g. "links.0.url". Empty when the form can be saved. */
export function validate(f: ProfileForm): Record<string, string> {
  const errors: Record<string, string> = {};
  const blank = (s: string) => s.trim() === "";
  const badUrl = (s: string) => !URL_SCHEME.test(s.trim());
  const URL_RULE = "網址必須以 https:// 或 mailto: 開頭";
  if (blank(f.site.title)) errors["site.title"] = "網站名稱不可空白";
  const aliases = parseTagList(f.site.aliases);
  if (aliases.length > MAX_ALIASES || aliases.some((a) => [...a].length > MAX_ALIAS_LENGTH)) {
    errors["site.aliases"] = `別名最多 ${MAX_ALIASES} 個，每個最多 ${MAX_ALIAS_LENGTH} 字`;
  }
  if (blank(f.name)) errors.name = "名字不可空白";
  const introUrls = urlProblems(f.intro);
  if (introUrls.length > 0) errors.intro = `${introUrls.join("、")}（${URL_POLICY}）`;
  const nowUrls = urlProblems(f.now);
  if (nowUrls.length > 0) errors.now = `${nowUrls.join("、")}（${URL_POLICY}）`;
  else if ([...f.now.trim()].length > MAX_NOW_LENGTH) errors.now = `最多 ${MAX_NOW_LENGTH} 字`;
  f.links.forEach((l, i) => {
    if (blank(l.label)) errors[`links.${i}.label`] = `連結 ${i + 1}：名稱不可空白`;
    if (badUrl(l.url)) errors[`links.${i}.url`] = `連結 ${i + 1}：${URL_RULE}`;
  });
  f.experience.forEach((e, i) => {
    if (blank(e.role)) errors[`experience.${i}.role`] = `經歷 ${i + 1}：職稱不可空白`;
  });
  f.projects.forEach((j, i) => {
    if (blank(j.name)) errors[`projects.${i}.name`] = `作品 ${i + 1}：名稱不可空白`;
    for (const key of ["url", "demo", "source"] as const) {
      if (!blank(j[key]) && badUrl(j[key])) errors[`projects.${i}.${key}`] = `作品 ${i + 1}：${URL_RULE}`;
    }
  });
  return errors;
}

export function move<T>(list: T[], from: number, to: number): T[] {
  if (to < 0 || to >= list.length) return list;
  const next = [...list];
  next.splice(to, 0, ...next.splice(from, 1));
  return next;
}

export const sameForm = (a: ProfileForm, b: ProfileForm) => JSON.stringify(a) === JSON.stringify(b);

/** FastAPI's 422 detail is a list of {loc, msg}; anything else is shown as is. */
export function describeError(status: number, detail: unknown, fallback: string): string {
  if (status === 422 && Array.isArray(detail)) {
    const items = detail.map((d: { loc?: unknown[]; msg?: string }) => `${(d.loc ?? []).slice(2).join(".")} ${d.msg ?? ""}`.trim());
    return `輸入不合法：${items.join("；")}`;
  }
  return fallback;
}
