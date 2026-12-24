import Link from "next/link";
import { loadSiteContent } from "../../../content/load.ts";
import { renderMarkdown } from "../../../content/markdown.ts";
import { published } from "../../../content/queries.ts";
import { ArticleBody } from "../../../components/article-body.tsx";
import { ArticleList } from "../../../components/article-list.tsx";
import { Icon, ICON_NAMES } from "../../../components/site-icon.tsx";
import { LinkIcon } from "../../../components/link-icon.tsx";
import { SearchStatus } from "../../search/search-status.tsx";

const COLORS = ["bg", "surface", "code-bg", "accent-soft", "border", "muted", "fg", "link", "accent", "mark", "code-marked", "code-added", "code-removed"];

const ARTICLE = `第一段是導言，有[站內連結](/about/)、[外部連結](https://example.com/)、\`行內程式碼\`、**粗體**與 <kbd>Ctrl</kbd>。這裡有一個註腳[^1]。

## 第二層標題

- 項目
  - 巢狀項目
- [x] 完成的事

1. 第一步
2. 第二步

### 第三層標題

> 一般引言。

${["NOTE", "TIP", "IMPORTANT", "WARNING", "CAUTION"].map((kind) => `> [!${kind}]\n> 提示框的內容與[連結](https://example.com/)。`).join("\n\n")}

| 欄位 | 說明 |
| --- | --- |
| 甲 | 表格的一列 |
| 乙 | 表格的另一列 |

\`\`\`ts title="example.ts" {2} showLineNumbers
// 註解
const answer: number = 42;
export const text = \`值是 \${answer}\`;
\`\`\`

\`\`\`diff
-舊的一行
+新的一行
\`\`\`

[^1]: 註腳的內容。
`;

/** The components, framed twice by the page above. */
export default function Parts() {
  return (
    <>
      <h2>顏色</h2>
      <ul className="taxon-index">
        {COLORS.map((name) => (
          <li key={name}>
            <span style={{ display: "inline-block", width: 32, height: 32, verticalAlign: "middle", background: `var(--${name})`, border: "1px solid var(--border)" }} /> {name}
          </li>
        ))}
      </ul>
      <h2>按鈕</h2>
      <p className="search-retry">
        <button type="button" className="button button-primary">主要</button>
        <button type="button" className="button">次要</button>
        <Link href="/styleguide/" className="button"><LinkIcon url="mailto:a@example.com" />連結</Link>
        <button type="button" className="icon-button" aria-label="圖示"><Icon name="link" /></button>
        <button type="button" className="icon-button icon-button-plain" aria-label="無框圖示"><Icon name="close" /></button>
      </p>
      <h2>圖示</h2>
      <ul className="taxon-index">
        {ICON_NAMES.map((name) => (
          <li key={name}>
            <Icon name={name} className="text-icon" /> {name}
          </li>
        ))}
      </ul>
      <h2>輸入框與搜尋狀態</h2>
      <input type="search" placeholder="搜尋文章" aria-label="搜尋文章" />
      <SearchStatus snapshot={{ phase: "metadata-error", docs: [], message: "" }} />
      <SearchStatus snapshot={{ phase: "idle", docs: [] }} count={0} />
      <h2>文章卡片</h2>
      <ArticleList articles={published(loadSiteContent()).slice(0, 3)} showPinned grid />
      <h2>文章列表</h2>
      <ArticleList articles={published(loadSiteContent()).slice(0, 2)} />
      <h2>內文</h2>
      <ArticleBody html={renderMarkdown(ARTICLE, "styleguide")} />
    </>
  );
}
