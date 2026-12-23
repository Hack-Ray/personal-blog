import { useMemo } from "react";
import { type DiffLine, diffLines } from "./line-diff.ts";

function Line({ line }: { line: DiffLine }) {
  if (line.kind === "gap") return <p className="diff-gap">{`⋯ ${line.lines} 行沒有修改`}</p>;
  if (line.kind === "added") return <ins>{`+ ${line.text}`}</ins>;
  if (line.kind === "removed") return <del>{`- ${line.text}`}</del>;
  return <p>{`  ${line.text}`}</p>;
}

/** The lines that `after` adds to and removes from `before`. */
export function DiffView({ label, before, after }: { label: string; before: string; after: string }) {
  const lines = useMemo(() => diffLines(before, after), [before, after]);
  return (
    <section className="diff" aria-label={label} tabIndex={0}>
      {lines.map((line, i) => (
        <Line key={i} line={line} />
      ))}
    </section>
  );
}
