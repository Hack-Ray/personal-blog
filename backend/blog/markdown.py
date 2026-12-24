"""The Markdown parser behind images.refs and url_policy.blocked."""

import re

from markdown_it import MarkdownIt
from markdown_it.rules_block import StateBlock
from markdown_it.rules_core import StateCore

# The same rule as FOOTNOTE_DEF in frontend/src/content/article-syntax.ts.
_FIRST_LINE = re.compile(r" {0,3}\[\^[^\]\s]+\]:(.*)")
_INDENT = re.compile(r" {4}|\t")
_NOTES = "footnotes"


def _line(state: StateBlock, n: int) -> str:
    line = state.getLines(n, n + 1, state.blkIndent, False)
    if not state.blkIndent:
        return line
    # The list around it took part of a tab, and what is left must still count as an indent.
    text = line.lstrip(" \t")
    return line[: len(line) - len(text)].replace("\t", "    ") + text


def _footnote(state: StateBlock, start: int, end: int, silent: bool) -> bool:
    if state.is_code_block(start) or not state.src.startswith("[^", state.bMarks[start] + state.tShift[start]):
        return False
    first = _FIRST_LINE.match(_line(state, start))
    if first is None:
        return False
    if silent:
        return True
    note = [first[1].strip()]
    state.line = start + 1
    for n in range(start + 1, end):
        line = _line(state, n)
        if _INDENT.match(line):
            note += [""] * (n - state.line) + [_INDENT.sub("", line, count=1)]
            state.line = n + 1
        elif line.strip(" \t"):
            break
    state.env.setdefault(_NOTES, []).append("\n".join(note))
    return True


def _note_blocks(state: StateCore) -> None:
    # A note can hold another one, which joins the list while it is read.
    for text in state.env.get(_NOTES, []):
        state.md.block.parse(text, state.md, state.env, state.tokens)


def parser() -> MarkdownIt:
    """CommonMark plus the site's footnotes, whose blocks come after the rest.

    Without them "[^1]: ![](images/x.webp)" reads as the address of a link named
    "^1", and a note's later paragraphs, indented by four spaces, as code."""
    md = MarkdownIt("commonmark")
    md.block.ruler.before("reference", "footnote", _footnote, {"alt": ["paragraph", "reference"]})
    md.core.ruler.after("block", "footnote_blocks", _note_blocks)
    return md
