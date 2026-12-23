"""Checks exported Snapshot files against snapshot.schema.json, the written
contract with the public site (frontend/src/content/parse.ts reads them)."""

import json
from pathlib import Path

from jsonschema import Draft202012Validator

SCHEMA = json.loads(Path(__file__).with_name("snapshot.schema.json").read_text(encoding="utf-8"))
_FILES = {kind: Draft202012Validator({"$ref": f"#/$defs/{kind}", "$defs": SCHEMA["$defs"]}) for kind in ("manifest", "article", "profile")}


def problems(files: dict[str, bytes]) -> list[str]:
    """Where the Snapshot's JSON files break the format, as "file: place: reason"."""
    found = []
    for path, data in files.items():
        kind = "article" if path.startswith("articles/") else path.removesuffix(".json")
        for error in _FILES[kind].iter_errors(json.loads(data)):
            # The message can quote a whole article.
            found.append(f"{path}: {error.json_path}: {error.message[:200]}")
    return found
