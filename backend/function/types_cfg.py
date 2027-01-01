"""Maintenance types the household can manage: rename any type, add custom types, remove (hide) types.

The built-in kinds (kinds.py) keep their special detail fields and their keys forever, so saved records
never lose their meaning. What can change is how a type is shown and offered:

  config = {"renamed": {key: label}, "retired": [key, ...], "custom": [{"key": ..., "label": ...}],
            "icons": {key: icon}}

* renamed: a display name that replaces the built-in label (set back to the original to clear it).
* retired: hidden from the "add record" list. Existing records keep their type and still show it.
* icons: a picture chosen for a type instead of its default (a built-in uses its own, a custom type a clipboard).
* custom: extra types. They have the common record fields plus the optional next-due fields.

Everything here is a pure function over that dict; handler.py does the storage.
"""
import re

from common import ValidationError
from kinds import KINDS, NEXT_DUE

MAX_CUSTOM = 30
MAX_LABEL = 40

# The pictures a type can use. The built-in kinds use their own key by default; the rest are extras.
# Mirror of frontend/src/lib/icons.ts.
EXTRA_ICONS = ("tire", "spark_plug", "bolt", "thermometer", "bulb", "car", "clipboard")
ICONS = tuple(KINDS) + EXTRA_ICONS
CUSTOM_DEFAULT_ICON = "clipboard"


def default_config() -> dict:
    return {"renamed": {}, "retired": [], "custom": [], "icons": {}}


def normalize(raw: dict | None) -> dict:
    cfg = default_config()
    if raw:
        cfg["renamed"] = dict(raw.get("renamed") or {})
        cfg["retired"] = list(raw.get("retired") or [])
        cfg["icons"] = dict(raw.get("icons") or {})
        cfg["custom"] = [dict(c) for c in raw.get("custom") or []]
    return cfg


def resolve(config: dict) -> list[dict]:
    """Every type in display order (built-ins, then custom), with its current label and state."""
    retired = set(config["retired"])
    out = []
    for key, definition in KINDS.items():
        out.append({"key": key, "label": config["renamed"].get(key, definition["label"]),
                    "default_label": definition["label"], "builtin": True, "retired": key in retired,
                    "icon": config["icons"].get(key, key)})
    for c in config["custom"]:
        out.append({"key": c["key"], "label": config["renamed"].get(c["key"], c["label"]),
                    "default_label": c["label"], "builtin": False, "retired": c["key"] in retired,
                    "icon": config["icons"].get(c["key"], CUSTOM_DEFAULT_ICON)})
    return out


def kind_defs(config: dict) -> dict:
    """Definitions for validation: the built-ins plus a generic definition for each custom type."""
    defs = dict(KINDS)
    for c in config["custom"]:
        defs[c["key"]] = {"label": c["label"], "fields": dict(NEXT_DUE)}
    return defs


def clean_label(value) -> str:
    text = re.sub(r"\s+", " ", str(value or "")).strip()
    if not text or len(text) > MAX_LABEL or re.search(r"[\x00-\x1f\x7f<>]", text):
        raise ValidationError(f"Enter a name of up to {MAX_LABEL} characters")
    return text


def clean_icon(value) -> str:
    if not isinstance(value, str) or value not in ICONS:
        raise ValidationError("Choose one of the listed pictures")
    return value


def _set_icon(config: dict, key: str, icon: str, default: str) -> None:
    if icon == default:
        config["icons"].pop(key, None)
    else:
        config["icons"][key] = icon


def _find(config: dict, key) -> dict:
    for t in resolve(config):
        if t["key"] == key:
            return t
    raise ValidationError("Unknown maintenance type")


def _check_unique(config: dict, label: str, own_key: str = "") -> None:
    for t in resolve(config):
        if t["key"] != own_key and t["label"].lower() == label.lower():
            raise ValidationError(f"There is already a type named '{t['label']}'")


def add_type(config: dict, label, key: str, icon=None) -> dict:
    label = clean_label(label)
    icon = clean_icon(icon) if icon not in (None, "") else None
    if len(config["custom"]) >= MAX_CUSTOM:
        raise ValidationError(f"You can add up to {MAX_CUSTOM} custom types")
    _check_unique(config, label)
    config = normalize(config)
    config["custom"].append({"key": key, "label": label})
    if icon:
        _set_icon(config, key, icon, CUSTOM_DEFAULT_ICON)
    return config


def rename_type(config: dict, key, label, icon=None) -> dict:
    """Change a type's name and, when `icon` is given, its picture."""
    target = _find(config, key)
    label = clean_label(label)
    icon = clean_icon(icon) if icon not in (None, "") else None
    _check_unique(config, label, own_key=target["key"])
    config = normalize(config)
    if label == target["default_label"]:
        config["renamed"].pop(target["key"], None)
    else:
        config["renamed"][target["key"]] = label
    if icon:
        _set_icon(config, target["key"], icon, target["key"] if target["builtin"] else CUSTOM_DEFAULT_ICON)
    return config


def retire_type(config: dict, key) -> dict:
    target = _find(config, key)
    config = normalize(config)
    if target["key"] not in config["retired"]:
        config["retired"].append(target["key"])
    return config


def restore_type(config: dict, key) -> dict:
    target = _find(config, key)
    config = normalize(config)
    config["retired"] = [k for k in config["retired"] if k != target["key"]]
    return config


def delete_custom(config: dict, key) -> dict:
    target = _find(config, key)
    if target["builtin"]:
        raise ValidationError("Built-in types cannot be deleted")
    config = normalize(config)
    config["custom"] = [c for c in config["custom"] if c["key"] != target["key"]]
    config["renamed"].pop(target["key"], None)
    config["icons"].pop(target["key"], None)
    config["retired"] = [k for k in config["retired"] if k != target["key"]]
    return config
