import { readFileSync } from "node:fs";

const app = new URL("../src/app/", import.meta.url);
const files = [...readFileSync(new URL("globals.css", app), "utf8").matchAll(/^@import "(.+?)"/gm)].map((m) => m[1]!);

/** The site's stylesheets as one text, in the order globals.css imports them. */
export const siteCss = files.map((file) => readFileSync(new URL(file, app), "utf8")).join("\n");
