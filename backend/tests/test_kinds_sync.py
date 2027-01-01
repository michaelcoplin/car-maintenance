"""The backend kinds (kinds.py) and the frontend mirror (frontend/src/lib/kinds.ts) must list the same kinds and fields."""
import os
import re

from kinds import KINDS

TS = os.path.join(os.path.dirname(__file__), "..", "..", "frontend", "src", "lib", "kinds.ts")


def _ts_blocks() -> dict:
    text = open(TS, encoding="utf-8").read()
    start = text.index("export const KINDS")
    body = text[start:]
    blocks = {}
    parts = re.split(r"\n  \{\n    key: '", body)[1:]
    for part in parts:
        key = part.split("'", 1)[0]
        blocks[key] = part
    return blocks


def test_same_kinds():
    assert set(_ts_blocks()) == set(KINDS)


def test_same_fields_per_kind():
    blocks = _ts_blocks()
    for key, definition in KINDS.items():
        ts_fields = set(re.findall(r"\{ name: '([a-z_0-9]+)'", blocks[key]))
        if "...NEXT_DUE" in blocks[key]:
            ts_fields |= {"next_due_mileage", "next_due_date"}
        assert ts_fields == set(definition["fields"]), key


def test_same_enum_choices():
    blocks = _ts_blocks()
    for key, definition in KINDS.items():
        for name, spec in definition["fields"].items():
            if spec[0] in ("enum", "multi"):
                line = next(l for l in blocks[key].splitlines() if f"name: '{name}'" in l)
                values = set(re.findall(r"\['([a-z_0-9]+)', '", line))
                assert values == set(spec[1]), f"{key}.{name}"


def test_same_icons():
    import types_cfg
    icons_ts = os.path.join(os.path.dirname(__file__), "..", "..", "frontend", "src", "lib", "icons.ts")
    ids = re.findall(r"\{ id: '([a-z_]+)'", open(icons_ts, encoding="utf-8").read())
    assert set(ids) == set(types_cfg.ICONS) and len(ids) == len(types_cfg.ICONS)