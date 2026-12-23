interface Template {
  id: string;
  label: string;
  /** Each becomes a ## heading over a hint, which the author replaces. */
  sections: { heading: string; hint: string }[];
}

const BLANK: Template = { id: "blank", label: "空白", sections: [] };

export const TEMPLATES: Template[] = [
  BLANK,
  {
    id: "tutorial",
    label: "教學",
    sections: [
      { heading: "目標", hint: "（這篇要解決什麼問題？讀完能做到什麼？）" },
      { heading: "事前準備", hint: "（需要哪些工具、版本與背景知識？）" },
      { heading: "步驟", hint: "（一步一步怎麼做？每一步會看到什麼結果？）" },
      { heading: "確認結果", hint: "（怎麼知道成功了？）" },
      { heading: "常見問題", hint: "（哪裡容易出錯？怎麼處理？）" },
    ],
  },
  {
    id: "pitfall",
    label: "踩坑紀錄",
    sections: [
      { heading: "狀況", hint: "（發生了什麼事？錯誤訊息是什麼？）" },
      { heading: "環境", hint: "（用的是哪些工具與版本？）" },
      { heading: "原因", hint: "（問題出在哪裡？怎麼找到的？）" },
      { heading: "解法", hint: "（改了什麼？為什麼有效？）" },
      { heading: "學到的事", hint: "（下次怎麼避免或更早發現？）" },
    ],
  },
  {
    id: "reading-notes",
    label: "讀書筆記",
    sections: [
      { heading: "關於這本書", hint: "（書名、作者，為什麼讀它？）" },
      { heading: "重點整理", hint: "（書中最重要的幾個觀點是什麼？）" },
      { heading: "我的想法", hint: "（同意或不同意哪些地方？和自己的經驗有什麼關聯？）" },
      { heading: "可以怎麼用", hint: "（接下來想實際試試什麼？）" },
    ],
  },
];

const HINTS = new Set(TEMPLATES.flatMap((t) => t.sections.map((s) => s.hint)));

export function templateMarkdown(id: string): string {
  const { sections } = TEMPLATES.find((t) => t.id === id) ?? BLANK;
  return sections.map(({ heading, hint }) => `## ${heading}\n\n${hint}\n`).join("\n");
}

/** How many hints the author has not replaced yet. */
export function leftoverHints(markdown: string): number {
  return markdown.split("\n").filter((line) => HINTS.has(line.trim())).length;
}
