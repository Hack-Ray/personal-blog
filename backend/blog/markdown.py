"""The Markdown parser behind images.refs and url_policy.blocked."""

import re

from markdown_it import MarkdownIt
from markdown_it.rules_block import StateBlock
from markdown_it.rules_core import StateCore

# The same rule as FOOTNOTE_DEF in frontend/src/content/article-syntax.ts.
_FOOTNOTE = re.compile(r"[ ]{0,3}\[\^[^\]\s]+\]:([^\n]*(?:\n(?:[ \t]*\n)*(?: {4}|\t)[^\n]*)*)")
_NOTES = "footnotes"


def _footnote(state: StateBlock, start: int, end: int, silent: bool) -> bool:
    if state.is_code_block(start) or not state.src.startswith("[^", state.bMarks[start] + state.tShift[start]):
        return False
    note = _FOOTNOTE.match(state.getLines(start, end, state.blkIndent, False))
    if note is None:
        return False
    if not silent:
        first, *rest = note[1].split("\n")
        text = "\n".join([first.strip(), *(re.sub(r"^(?: {4}|\t)", "", line) for line in rest)])
        state.env.setdefault(_NOTES, []).append(text)
        state.line = start + len(rest) + 1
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
