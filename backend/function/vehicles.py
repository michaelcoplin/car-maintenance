"""Vehicles: validation and cleaning. Storage is done by handler.py."""
import re
from datetime import date

from common import ValidationError, clean_str

TRANSMISSIONS = ("automatic", "manual", "cvt", "other")
DRIVETRAINS = ("fwd", "rwd", "awd", "4wd")
STATUSES = ("active", "sold")
VIN_RE = re.compile(r"^[A-HJ-NPR-Z0-9]{17}$")
ID_RE = re.compile(r"^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$")
MAX_VEHICLES = 50
MAX_MILEAGE = 2_000_000

TEXT_FIELDS = {
    "nickname": 60, "make": 60, "model": 60, "trim": 60, "license_plate": 12, "plate_state": 2,
    "color": 40, "engine": 60, "tire_size": 30, "notes": 2000,
}


def clean_id(value, label: str = "record") -> str:
    if not isinstance(value, str) or not ID_RE.match(value):
        raise ValidationError(f"Unknown {label}")
    return value


def clean_int(value, *, field: str, low: int, high: int) -> int:
    if isinstance(value, bool):
        raise ValidationError(f"'{field}' must be a whole number")
    try:
        text = str(value).strip()
        number = int(text)
        if str(number) != text.lstrip("+"):
            raise ValueError
    except (TypeError, ValueError):
        raise ValidationError(f"'{field}' must be a whole number")
    if number < low or number > high:
        raise ValidationError(f"'{field}' must be between {low} and {high}")
    return number


def clean_date(value, *, field: str) -> str:
    text = clean_str(value, field=field, max_len=10)
    if not re.match(r"^\d{4}-\d{2}-\d{2}$", text):
        raise ValidationError(f"'{field}' must be a date (YYYY-MM-DD)")
    try:
        date.fromisoformat(text)
    except ValueError:
        raise ValidationError(f"'{field}' is not a real date")
    return text


def clean_vehicle(body: dict, current_year: int) -> dict:
    """Return the allowlisted, cleaned vehicle fields. Absent optional fields are omitted."""
    out: dict = {}
    out["year"] = clean_int(body.get("year"), field="year", low=1900, high=current_year + 1)
    for name in ("make", "model"):
        value = clean_str(body.get(name), field=name, max_len=TEXT_FIELDS[name])
        if not value:
            raise ValidationError(f"Enter the {name}")
        out[name] = value
    for name, max_len in TEXT_FIELDS.items():
        if name in out:
            continue
        value = clean_str(body.get(name), field=name, max_len=max_len)
        if value:
            out[name] = value.upper() if name == "plate_state" else value
    vin = clean_str(body.get("vin"), field="vin", max_len=40).upper().replace(" ", "")
    if vin:
        if not VIN_RE.match(vin):
            raise ValidationError("A VIN is 17 letters and digits (no I, O or Q)")
        out["vin"] = vin
    for name, allowed in (("transmission", TRANSMISSIONS), ("drivetrain", DRIVETRAINS)):
        value = clean_str(body.get(name), field=name, max_len=20)
        if value:
            if value not in allowed:
                raise ValidationError(f"'{name}' must be one of: " + ", ".join(allowed))
            out[name] = value
    status = clean_str(body.get("status"), field="status", max_len=10) or "active"
    if status not in STATUSES:
        raise ValidationError("'status' must be active or sold")
    out["status"] = status
    if body.get("purchase_date") not in (None, ""):
        out["purchase_date"] = clean_date(body.get("purchase_date"), field="purchase_date")
    for name in ("purchase_mileage", "current_mileage"):
        if body.get(name) not in (None, ""):
            out[name] = clean_int(body.get(name), field=name, low=0, high=MAX_MILEAGE)
    return out
