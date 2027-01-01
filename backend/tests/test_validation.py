import base64
from decimal import Decimal

import pytest

import invoices
import records
import vehicles
from common import ValidationError
from kinds import KINDS

TODAY = "2026-06-15"


def rec(**over):
    base = {"kind": "oil_change", "date": "2026-06-01", "mileage": 52000, "work_completed": "Changed oil"}
    base.update(over)
    return base


def veh(**over):
    base = {"year": 2020, "make": "Toyota", "model": "Highlander"}
    base.update(over)
    return base


# --- vehicles ---

def test_vehicle_requires_year_make_model():
    for missing in ("year", "make", "model"):
        body = veh()
        body.pop(missing)
        with pytest.raises(ValidationError):
            vehicles.clean_vehicle(body, 2026)


def test_vehicle_vin_and_defaults():
    v = vehicles.clean_vehicle(veh(vin="1hgcm82633a004352", plate_state="ga", status=""), 2026)
    assert v["vin"] == "1HGCM82633A004352" and v["plate_state"] == "GA" and v["status"] == "active"
    for bad in ("123", "1HGCM82633A00435I"):
        with pytest.raises(ValidationError):
            vehicles.clean_vehicle(veh(vin=bad), 2026)


def test_vehicle_ignores_unknown_fields_and_bad_year():
    v = vehicles.clean_vehicle(veh(id="x", created_at="y", admin=True), 2026)
    assert set(v) == {"year", "make", "model", "status"}
    with pytest.raises(ValidationError):
        vehicles.clean_vehicle(veh(year=1800), 2026)
    with pytest.raises(ValidationError):
        vehicles.clean_vehicle(veh(year=2028), 2026)


def test_vehicle_choices_checked():
    with pytest.raises(ValidationError):
        vehicles.clean_vehicle(veh(drivetrain="sideways"), 2026)
    assert vehicles.clean_vehicle(veh(drivetrain="awd"), 2026)["drivetrain"] == "awd"


# --- records ---

def test_common_fields_required():
    assert records.clean_record(rec(), TODAY)["mileage"] == 52000
    for missing in ("kind", "date", "mileage", "work_completed"):
        body = rec()
        body.pop(missing)
        with pytest.raises(ValidationError):
            records.clean_record(body, TODAY)


def test_date_checks():
    for bad in ("2026-13-01", "06/01/2026", "2026-06-17"):
        with pytest.raises(ValidationError):
            records.clean_record(rec(date=bad), TODAY)
    assert records.clean_record(rec(date="2026-06-16"), TODAY)["date"] == "2026-06-16"  # a day of slack


def test_mileage_limits():
    for bad in (-1, 2_000_001, "abc", 1.5, True):
        with pytest.raises(ValidationError):
            records.clean_record(rec(mileage=bad), TODAY)


def test_money_in_cents_and_blank_means_unknown():
    r = records.clean_record(rec(cost_cents=8995, parts_cost_cents="", labor_cost_cents=2000), TODAY)
    assert r["cost_cents"] == 8995 and r["labor_cost_cents"] == 2000 and "parts_cost_cents" not in r
    assert "cost_cents" not in records.clean_record(rec(), TODAY)
    assert records.clean_record(rec(cost_cents=0), TODAY)["cost_cents"] == 0
    with pytest.raises(ValidationError):
        records.clean_record(rec(cost_cents=-5), TODAY)
    with pytest.raises(ValidationError):
        records.clean_record(rec(cost_cents=89.95), TODAY)


def test_unknown_fields_are_dropped():
    r = records.clean_record(rec(invoices=[{"key": "x"}], id="evil", pattern="x_pattern", created_by="me"), TODAY)
    assert set(r) == {"kind", "date", "mileage", "work_completed"}


def test_detail_fields_per_kind():
    r = records.clean_record(rec(oil_type="full_synthetic", oil_weight="0W-20", quarts="5.5", next_due_mileage=57000), TODAY)
    assert r["quarts"] == Decimal("5.5") and r["next_due_mileage"] == 57000
    with pytest.raises(ValidationError):
        records.clean_record(rec(oil_type="motor honey"), TODAY)


def test_tread_needs_one_depth_and_no_work_text():
    body = {"kind": "tire_tread", "date": "2026-06-01", "mileage": 52000}
    with pytest.raises(ValidationError):
        records.clean_record(body, TODAY)
    r = records.clean_record({**body, "lf": "6", "rf": 5.5}, TODAY)
    assert r["lf"] == Decimal("6") and r["rf"] == Decimal("5.5")
    with pytest.raises(ValidationError):
        records.clean_record({**body, "lf": 25}, TODAY)


def test_required_detail_fields():
    base = {"date": "2026-06-01", "mileage": 1, "work_completed": "x"}
    with pytest.raises(ValidationError):
        records.clean_record({**base, "kind": "repair"}, TODAY)
    assert records.clean_record({**base, "kind": "repair", "title": "Alternator"}, TODAY)["title"] == "Alternator"
    with pytest.raises(ValidationError):
        records.clean_record({**base, "kind": "brakes"}, TODAY)
    with pytest.raises(ValidationError):
        records.clean_record({**base, "kind": "wipers"}, TODAY)
    w = records.clean_record({**base, "kind": "wipers", "positions": ["rear", "driver"]}, TODAY)
    assert w["positions"] == ["driver", "rear"]
    with pytest.raises(ValidationError):
        records.clean_record({**base, "kind": "wipers", "positions": ["roof"]}, TODAY)


def test_every_kind_is_accepted_with_minimum_fields():
    required_values = {"title": "T", "axle": "front", "positions": ["driver"], "lf": 5}
    for kind in KINDS:
        body = {"kind": kind, "date": "2026-06-01", "mileage": 100, "work_completed": "x"}
        for name in (*KINDS[kind].get("required", ()), *KINDS[kind].get("one_of", ())[:1]):
            body[name] = required_values[name]
        assert records.clean_record(body, TODAY)["kind"] == kind


def test_bool_fields():
    r = records.clean_record(rec(kind="tire_rotation", balanced=True), TODAY)
    assert r["balanced"] is True
    with pytest.raises(ValidationError):
        records.clean_record(rec(kind="tire_rotation", balanced="yes"), TODAY)


# --- summaries ---

def test_last_done_and_cost_summary():
    recs = [
        {"id": "a", "kind": "oil_change", "date": "2025-01-10", "mileage": 40000, "cost_cents": 9000},
        {"id": "b", "kind": "oil_change", "date": "2026-01-10", "mileage": 50000, "cost_cents": 10000},
        {"id": "c", "kind": "repair", "date": "2026-02-01", "mileage": 51000},
    ]
    assert records.last_done(recs)["oil_change"]["id"] == "b"
    s = records.cost_summary(recs)
    assert s["total_cents"] == 19000 and s["unpriced_count"] == 1 and s["by_year"] == {"2025": 9000, "2026": 10000}
    assert records.cost_summary(recs, start="2026-01-01")["total_cents"] == 10000


def test_mileage_warning():
    recs = [{"id": "a", "date": "2026-01-01", "mileage": 50000}]
    assert records.mileage_warning(recs, "2026-03-01", 49000)
    assert not records.mileage_warning(recs, "2026-03-01", 51000)
    assert not records.mileage_warning(recs, "2026-03-01", 49000, own_id="a")


# --- invoices ---

def test_file_type_from_magic_bytes_not_name():
    assert invoices.kind_of(b"%PDF-1.7 ...") == "pdf"
    assert invoices.kind_of(b"\x89PNG\r\n\x1a\n....") == "png"
    assert invoices.kind_of(b"\xff\xd8\xff\xe0....") == "jpg"
    assert invoices.kind_of(b"RIFF\x00\x00\x00\x00WEBPVP8 ") == "webp"
    assert invoices.kind_of(b"<html><script>") == ""
    assert invoices.kind_of(b"<svg xmlns=") == ""
    assert invoices.kind_of(b"\x00\x00\x00\x18ftypheic") == ""


def test_safe_name():
    assert invoices.safe_name("../../etc/passwd", "pdf") == "passwd.pdf"
    assert invoices.safe_name("C:\\x\\Invoice 12.jpeg", "jpg") == "Invoice 12.jpg"
    assert invoices.safe_name("", "png") == "invoice.png"


def test_decode_limits():
    with pytest.raises(ValidationError):
        invoices.decode("")
    with pytest.raises(ValidationError):
        invoices.decode("not base64!!")
    with pytest.raises(invoices.TooLarge):
        invoices.decode(base64.b64encode(b"%PDF-" + b"0" * (invoices.MAX_BYTES + 1)).decode())
