import html
import json
from pathlib import Path

import pytest

from blog import url_policy

CASES = json.loads((Path(__file__).parents[2] / "frontend/test-fixtures/url-policy.json").read_text())


def test_a_long_character_reference_is_read_like_a_short_one():
    assert not url_policy.allowed_link("&#" + "0" * 5000 + "106avascript:")
    assert url_policy.allowed_link("&#" + "9" * 5000)


@pytest.mark.parametrize("case", CASES, ids=[c["name"] for c in CASES])
def test_blocked_urls_match_the_shared_fixture(case):
    # marked keeps character references raw and markdown-it decodes those that CommonMark defines.
    found = [html.unescape(u) for u in url_policy.blocked(case["markdown"])]
    assert found == [html.unescape(u) for u in case["blocked"]]
