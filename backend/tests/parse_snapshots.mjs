// Reads a JSON array of {manifest, article, profile} from stdin and prints, for
// each, null or the reason the public site's build refuses it.
import { readFileSync } from "node:fs";
import { parseSnapshot } from "../../frontend/src/content/parse.ts";

const results = JSON.parse(readFileSync(0, "utf8")).map(({ manifest, article, profile }) => {
  try {
    parseSnapshot({ manifest, profile, readArticle: () => article, hasImage: () => true });
    return null;
  } catch (e) {
    return e.message;
  }
});
console.log(JSON.stringify(results));
