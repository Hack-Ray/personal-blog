"""Rules that hold for any input, checked with inputs Hypothesis makes up.

A failure prints the smallest input it found; add that input to the matching
example-based tests or shared fixture when fixing it.
"""

import os
import re
import string

import pytest
from hypothesis import example, given, settings
from hypothesis import strategies as st

from blog import articles, images, url_policy

# CI tries the same inputs every time, so an unlucky draw never blocks an unrelated change or a deploy;
# local runs keep looking for new ones. No time limit per input: a busy machine is not a failure.
settings.register_profile("blog", deadline=None, derandomize="CI" in os.environ)
settings.load_profile("blog")

IMAGE_IDS = st.from_regex(r"[0-9a-f]{64}\.(webp|gif|png|jpg)", fullmatch=True)
WORDS = st.text(alphabet=string.ascii_lowercase + string.digits, min_size=1, max_size=30)


@given(st.lists(WORDS, min_size=1).map("-".join))
def test_words_joined_by_hyphens_are_a_slug_unless_too_long_or_reserved(slug):
    if len(slug) > articles.SLUG_MAX_LENGTH or slug in articles.RESERVED_SLUGS:
        with pytest.raises(articles.InvalidSlug):
            articles._check_slug(slug)
    else:
        articles._check_slug(slug)


@given(st.text(alphabet=st.one_of(st.sampled_from("ab1-"), st.characters())))
def test_an_accepted_slug_is_the_same_in_a_url_and_a_file_name(slug):
    try:
        articles._check_slug(slug)
    except articles.InvalidSlug:
        return
    assert re.sub(r"[^a-z0-9-]", "", slug) == slug != ""
    assert not slug.startswith("-") and not slug.endswith("-") and "--" not in slug


@example(slug="a" * 78 + "-2", taken=0)
@example(slug="a" * 77 + "-bb", taken=0)
@given(slug=st.lists(WORDS, min_size=1).map("-".join).map(lambda s: s[: articles.SLUG_MAX_LENGTH].rstrip("-")), taken=st.integers(0, 120))
def test_a_suggested_slug_is_valid_and_free(slug, taken):
    seen = []

    def is_taken(_session, candidate, _article_id):
        if candidate == slug:  # a suggestion is only made when another article has the slug
            return True
        seen.append(candidate)
        return len(seen) <= taken

    with pytest.MonkeyPatch.context() as patch:
        patch.setattr(articles, "_taken", is_taken)
        suggestion = articles._suggest(None, slug, 1)
    articles._check_slug(suggestion)
    assert suggestion != slug
    assert len(set(seen)) == len(seen) == taken + 1


def _spellings(char: str) -> st.SearchStrategy[str]:
    """Ways to write one character that a browser reads as that character."""
    code = ord(char)
    ways = [char, char.upper(), f"&#{code};", f"&#x{code:x};", f"&#X{code:X};", f"&#{code:07};"]
    if char == ":":
        ways.append("&colon;")
    return st.tuples(st.sampled_from(ways), st.sampled_from(["", "", "\t", "\n", "\r", "&Tab;", "&NewLine;", "&#9;"])).map("".join)


def _spelled(text: str) -> st.SearchStrategy[str]:
    return st.tuples(*map(_spellings, text)).map("".join)


DISGUISED = st.tuples(
    st.text(alphabet=[chr(c) for c in range(0x21)], max_size=3),
    st.sampled_from(["javascript:", "data:", "vbscript:", "file:"]).flatmap(_spelled),
    st.text(),
).map("".join)


@given(DISGUISED)
def test_no_spelling_of_a_script_url_gets_through(url):
    assert not url_policy.allowed_link(url)
    assert not url_policy.allowed_image(url)


@given(st.sampled_from(["https://", "http://", "mailto:", "#", "images/", "./", "?"]), st.text())
def test_ordinary_links_are_allowed_whatever_follows(start, rest):
    assert url_policy.allowed_link(start + rest)


@example("[a](&#" + "9" * 5000 + ")")
@given(st.text(alphabet=st.one_of(st.sampled_from("[]()<>!&#x;:/\\ \n`*_^~0123456789"), st.characters())))
def test_the_checks_accept_any_markdown_without_an_error(markdown):
    for url in url_policy.blocked(markdown):
        assert not (url_policy.allowed_link(url) and url_policy.allowed_image(url))
    images.refs(markdown)


# Text around an image that cannot turn it into code, a link target or raw HTML.
PROSE = st.text(alphabet=string.ascii_letters + "，。 圖文", max_size=20).map(str.strip)
WRAPPERS = st.sampled_from(["{}", "**{}**", "> {}", "- {}", "1. {}", "## {}", "[{}](https://example.com)", "| a |\n| - |\n| {} |"])


@given(st.lists(st.tuples(PROSE, PROSE, IMAGE_IDS, WRAPPERS)))
def test_every_image_in_an_article_is_referenced_and_nothing_else(parts):
    markdown = "![](https://example.com/images/a.png)\n\n" + "\n\n".join(
        f"{before}\n\n" + wrapper.format(f"![{alt}](images/{image})") for before, alt, image, wrapper in parts
    )
    assert images.refs(markdown) == {image for _, _, image, _ in parts}


@given(IMAGE_IDS)
def test_an_image_in_code_is_not_referenced(image):
    assert images.refs(f"`![](images/{image})`\n\n```md\n![](images/{image})\n```\n\n    ![](images/{image})") == set()
