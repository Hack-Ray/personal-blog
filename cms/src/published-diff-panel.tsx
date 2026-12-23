import { useMemo } from "react";
import { type DiffLine, diffLines } from "./published-diff.ts";

function Line({ line }: { line: DiffLine }) {
  if (line.kind === "gap") return <p className="diff-gap">{`⋯ ${line.lines} 行沒有修改`}</p>;
  if (line.kind === "added") return <ins>{`+ ${line.text}`}</ins>;
  if (line.kind === "removed") return <del>{`- ${line.text}`}</del>;
  return <p>{`  ${line.text}`}</p>;
}

/** The Markdown lines the draft adds to and removes from the published version. */
export function PublishedDiff({ version, before, after }: { version: number; before: string; after: string }) {
  const lines = useMemo(() => diffLines(before, after), [before, after]);
  return (
    <section className="diff" aria-label={`和已發布的第 ${version} 版的內文差異`} tabIndex={0}>
      {lines.map((line, i) => (
        <Line key={i} line={line} />
      ))}
    </section>
  );
}
