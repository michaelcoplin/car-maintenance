"""Service records: validation, "last done" summary and cost totals (all pure functions)."""
from datetime import date, timedelta
from decimal import Decimal

from common import ValidationError, clean_decimal, clean_str
from kinds import COMMON_TEXT, KINDS, MAX_MILEAGE, MAX_MONEY_CENTS, MONEY_FIELDS
from vehicles import clean_date, clean_int

MAX_RECORDS_PER_VEHICLE = 5000


def _clean_field(name: str, spec: tuple, value):
    """Clean one detail field. Returns None when blank (the field is then left out)."""
    kind = spec[0]
    if kind == "bool":
        if value in (None, ""):
            return None
        if isinstance(value, bool):
            return value
        raise ValidationError(f"'{name}' must be yes or no")
    if kind == "multi":
        if value in (None, "", []):
            return None
        if not isinstance(value, list) or any(v not in spec[1] for v in value):
            raise ValidationError(f"'{name}' has an unknown choice")
        return [v for v in spec[1] if v in value]  # fixed order, no duplicates
    if value in (None, ""):
        return None
    if kind == "text":
        text = clean_str(value, field=name, max_len=spec[1])
        return text or None
    if kind == "enum":
        text = clean_str(value, field=name, max_len=40)
        if text not in spec[1]:
            raise ValidationError(f"'{name}' must be one of: " + ", ".join(spec[1]))
        return text
    if kind == "int":
        return clean_int(value, field=name, low=spec[1], high=spec[2])
    if kind == "num":
        return clean_decimal(value, field=name, low=Decimal(spec[1]), high=Decimal(spec[2]))
    if kind == "date":
        return clean_date(value, field=name)
    raise ValidationError(f"'{name}' is not supported")


def clean_record(body: dict, today: str, defs: dict | None = None) -> dict:
    """The allowlisted, cleaned fields of a record (no id, invoices or timestamps).
    `defs` maps each known type key to its definition (the built-ins plus any custom types)."""
    defs = KINDS if defs is None else defs
    kind = body.get("kind")
    if not isinstance(kind, str) or kind not in defs:
        raise ValidationError("Choose what kind of record this is")
    definition = defs[kind]
    out: dict = {"kind": kind}
    out["date"] = clean_date(body.get("date"), field="date")
    latest = (date.fromisoformat(today) + timedelta(days=1)).isoformat()  # a day of slack for time zones
    if out["date"] > latest:
        raise ValidationError("The date cannot be in the future")
    out["mileage"] = clean_int(body.get("mileage"), field="mileage", low=0, high=MAX_MILEAGE)
    for name, max_len in COMMON_TEXT.items():
        value = clean_str(body.get(name), field=name, max_len=max_len)
        if value:
            out[name] = value
    if "work_completed" not in out and not definition.get("work_optional"):
        raise ValidationError("Describe the work completed")
    for name in MONEY_FIELDS:
        if body.get(name) not in (None, ""):
            out[name] = clean_int(body.get(name), field=name, low=0, high=MAX_MONEY_CENTS)
    for name, spec in definition["fields"].items():
        value = _clean_field(name, spec, body.get(name))
        if value is not None:
            out[name] = value
    for name in definition.get("required", ()):
        if name not in out:
            raise ValidationError(f"'{name}' is required for this kind of record")
    one_of = definition.get("one_of")
    if one_of and not any(name in out for name in one_of):
        raise ValidationError("Enter at least one tire's tread depth")
    return out


def sort_newest_first(records: list[dict]) -> list[dict]:
    return sorted(records, key=lambda r: (r["date"], r["mileage"], r.get("created_at", "")), reverse=True)


def last_done(records: list[dict]) -> dict:
    """The newest record of each kind: {kind: {id, date, mileage}}."""
    result: dict = {}
    for record in sort_newest_first(records):
        result.setdefault(record["kind"], {"id": record["id"], "date": record["date"], "mileage": record["mileage"]})
    return result


def cost_summary(records: list[dict], start: str = "", end: str = "") -> dict:
    """Totals in cents by year and by kind, for records within the optional date range."""
    by_year: dict = {}
    by_kind: dict = {}
    total = 0
    priced = 0
    unpriced = 0
    for record in records:
        if (start and record["date"] < start) or (end and record["date"] > end):
            continue
        cents = record.get("cost_cents")
        if cents is None:
            unpriced += 1
            continue
        cents = int(cents)
        priced += 1
        total += cents
        year = record["date"][:4]
        by_year[year] = by_year.get(year, 0) + cents
        by_kind[record["kind"]] = by_kind.get(record["kind"], 0) + cents
    return {"total_cents": total, "priced_count": priced, "unpriced_count": unpriced,
            "by_year": dict(sorted(by_year.items())), "by_kind": by_kind}


def mileage_warning(records: list[dict], new_date: str, new_mileage: int, own_id: str = "") -> str:
    """A note when this mileage is lower than an earlier record's (not an error)."""
    for record in records:
        if record["id"] != own_id and record["date"] <= new_date and int(record["mileage"]) > new_mileage:
            return "This mileage is lower than an earlier record's mileage. Check it."
    return ""
