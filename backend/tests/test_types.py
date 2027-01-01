import pytest

import records
import types_cfg
from common import ValidationError
from kinds import KINDS

TODAY = "2026-06-15"


def labels(config):
    return {t["key"]: t["label"] for t in types_cfg.resolve(config)}


def test_default_lists_the_built_ins_in_order():
    types = types_cfg.resolve(types_cfg.default_config())
    assert [t["key"] for t in types] == list(KINDS)
    assert all(t["builtin"] and not t["retired"] for t in types)


def test_rename_and_reset():
    cfg = types_cfg.rename_type(types_cfg.default_config(), "atf", "  Transmission   service ")
    assert labels(cfg)["atf"] == "Transmission service"
    assert [t for t in types_cfg.resolve(cfg) if t["key"] == "atf"][0]["default_label"] == "Transmission fluid"
    cfg = types_cfg.rename_type(cfg, "atf", "Transmission fluid")  # back to the original clears the override
    assert cfg["renamed"] == {}


def test_names_must_be_valid_and_unique_ignoring_case():
    cfg = types_cfg.default_config()
    for bad in ("", "   ", "x" * 41, "<b>hi</b>", None):
        with pytest.raises(ValidationError):
            types_cfg.rename_type(cfg, "atf", bad)
    with pytest.raises(ValidationError):
        types_cfg.rename_type(cfg, "atf", "oil CHANGE")
    with pytest.raises(ValidationError):
        types_cfg.rename_type(cfg, "nope", "Fine")
    cfg = types_cfg.add_type(cfg, "Coolant flush", "custom_a")
    with pytest.raises(ValidationError):
        types_cfg.add_type(cfg, "coolant FLUSH", "custom_b")
    types_cfg.rename_type(cfg, "custom_a", "Coolant flush")  # keeping its own name is allowed (does not raise)


def test_custom_limit():
    cfg = types_cfg.default_config()
    for i in range(types_cfg.MAX_CUSTOM):
        cfg = types_cfg.add_type(cfg, f"Type {i}", f"custom_{i}")
    with pytest.raises(ValidationError):
        types_cfg.add_type(cfg, "One too many", "custom_x")


def test_retire_restore_delete():
    cfg = types_cfg.add_type(types_cfg.default_config(), "Coolant flush", "custom_a")
    cfg = types_cfg.retire_type(cfg, "battery")
    assert [t["retired"] for t in types_cfg.resolve(cfg) if t["key"] == "battery"] == [True]
    cfg = types_cfg.restore_type(cfg, "battery")
    assert cfg["retired"] == []
    with pytest.raises(ValidationError):
        types_cfg.delete_custom(cfg, "battery")
    cfg = types_cfg.delete_custom(types_cfg.rename_type(cfg, "custom_a", "Radiator"), "custom_a")
    assert "custom_a" not in labels(cfg) and cfg["renamed"] == {}


def test_custom_type_records_use_common_fields_and_next_due():
    cfg = types_cfg.add_type(types_cfg.default_config(), "Coolant flush", "custom_a")
    body = {"kind": "custom_a", "date": "2026-06-01", "mileage": 1000, "work_completed": "Flushed",
            "next_due_mileage": 31000, "quarts": 5, "notes": "n"}
    r = records.clean_record(body, TODAY, types_cfg.kind_defs(cfg))
    assert r["next_due_mileage"] == 31000 and "quarts" not in r  # fields of other kinds are dropped
    with pytest.raises(ValidationError):
        records.clean_record({**body, "work_completed": ""}, TODAY, types_cfg.kind_defs(cfg))
    with pytest.raises(ValidationError):
        records.clean_record(body, TODAY)  # unknown without the custom definitions


# --- icons ---

def icon_of(config, key):
    return [t["icon"] for t in types_cfg.resolve(config) if t["key"] == key][0]


def test_default_icons_are_the_builtin_key_and_a_clipboard_for_custom():
    cfg = types_cfg.add_type(types_cfg.default_config(), "Coolant flush", "custom_a")
    assert icon_of(cfg, "battery") == "battery" and icon_of(cfg, "custom_a") == "clipboard"


def test_choose_icons_for_custom_and_builtin_types():
    cfg = types_cfg.add_type(types_cfg.default_config(), "Tire purchase", "custom_a", "tire")
    assert icon_of(cfg, "custom_a") == "tire"
    cfg = types_cfg.rename_type(cfg, "custom_a", "Tire purchase", "spark_plug")
    assert icon_of(cfg, "custom_a") == "spark_plug"
    cfg = types_cfg.rename_type(cfg, "battery", "Battery", "bolt")
    assert icon_of(cfg, "battery") == "bolt"


def test_choosing_the_default_icon_clears_the_override():
    cfg = types_cfg.rename_type(types_cfg.default_config(), "battery", "Battery", "bolt")
    cfg = types_cfg.rename_type(cfg, "battery", "Battery", "battery")
    assert cfg["icons"] == {}
    cfg = types_cfg.add_type(cfg, "Coolant", "custom_a", "tire")
    assert types_cfg.rename_type(cfg, "custom_a", "Coolant", "clipboard")["icons"] == {}


def test_renaming_without_an_icon_keeps_the_icon():
    cfg = types_cfg.add_type(types_cfg.default_config(), "Tire purchase", "custom_a", "tire")
    assert icon_of(types_cfg.rename_type(cfg, "custom_a", "New tires"), "custom_a") == "tire"


def test_unknown_icons_are_refused():
    for bad in ("../../x", "Tire", 5, ["tire"]):
        with pytest.raises(ValidationError):
            types_cfg.add_type(types_cfg.default_config(), "X", "custom_a", bad)
        with pytest.raises(ValidationError):
            types_cfg.rename_type(types_cfg.default_config(), "atf", "ATF", bad)


def test_deleting_a_custom_type_forgets_its_icon():
    cfg = types_cfg.add_type(types_cfg.default_config(), "Tire purchase", "custom_a", "tire")
    assert types_cfg.delete_custom(cfg, "custom_a")["icons"] == {}


def test_older_saved_settings_without_icons_still_load():
    cfg = types_cfg.normalize({"renamed": {}, "retired": ["atf"], "custom": [{"key": "custom_a", "label": "X"}]})
    assert icon_of(cfg, "custom_a") == "clipboard"


# --- through the API ---

def vehicle(call):
    status, data = call(body={"action": "add_vehicle", "year": 2020, "make": "Toyota", "model": "Highlander"})
    assert status == 200
    return data["vehicle"]["id"]


def record_body(vid, kind, **over):
    return {"action": "add_record", "vehicle_id": vid, "kind": kind, "date": "2026-01-10",
            "mileage": 1000, "work_completed": "Done", **over}


def test_types_come_with_the_vehicle_list(call):
    status, data = call("GET")
    assert status == 200 and [t["key"] for t in data["types"]] == list(KINDS)


def test_add_rename_and_use_a_custom_type(call):
    status, data = call(body={"action": "add_type", "label": "Coolant flush"})
    assert status == 200
    key = [t["key"] for t in data["types"] if not t["builtin"]][0]
    assert key.startswith("custom_")
    vid = vehicle(call)
    assert call(body=record_body(vid, key))[0] == 200
    status, data = call(body={"action": "rename_type", "key": key, "label": "Coolant service"})
    assert [t["label"] for t in data["types"] if t["key"] == key] == ["Coolant service"]
    assert call(body={"action": "rename_type", "key": "oil_change", "label": "coolant service"})[0] == 400


def test_removing_a_used_custom_type_hides_it_and_keeps_records(call):
    _, data = call(body={"action": "add_type", "label": "Coolant flush"})
    key = [t["key"] for t in data["types"] if not t["builtin"]][0]
    vid = vehicle(call)
    call(body=record_body(vid, key))
    status, data = call(body={"action": "remove_type", "key": key})
    assert data["removed"] == "hidden" and [t["retired"] for t in data["types"] if t["key"] == key] == [True]
    assert call(body=record_body(vid, key))[0] == 400  # cannot add new ones while hidden
    _, listed = call(body={"action": "list_records", "vehicle_id": vid})
    assert len(listed["records"]) == 1 and listed["records"][0]["kind"] == key
    rid = listed["records"][0]["id"]
    status, _ = call(body={**record_body(vid, key, work_completed="Edited"), "action": "update_record", "record_id": rid})
    assert status == 200  # existing records of a hidden type can still be edited
    status, data = call(body={"action": "restore_type", "key": key})
    assert [t["retired"] for t in data["types"] if t["key"] == key] == [False]
    assert call(body=record_body(vid, key))[0] == 200


def test_removing_an_unused_custom_type_deletes_it(call):
    _, data = call(body={"action": "add_type", "label": "Coolant flush"})
    key = [t["key"] for t in data["types"] if not t["builtin"]][0]
    status, data = call(body={"action": "remove_type", "key": key})
    assert data["removed"] == "deleted" and key not in [t["key"] for t in data["types"]]


def test_removing_a_built_in_hides_it_but_never_deletes(call):
    status, data = call(body={"action": "remove_type", "key": "wipers"})
    assert data["removed"] == "hidden"
    assert "wipers" in [t["key"] for t in data["types"]]
    assert call(body={"action": "remove_type", "key": "nope"})[0] == 400
    vid = vehicle(call)
    assert call(body=record_body(vid, "wipers", positions=["driver"]))[0] == 400
    call(body={"action": "restore_type", "key": "wipers"})
    assert call(body=record_body(vid, "wipers", positions=["driver"]))[0] == 200


def test_icons_through_the_api(call):
    status, data = call(body={"action": "add_type", "label": "Tire purchase", "icon": "tire"})
    assert status == 200
    key = [t["key"] for t in data["types"] if not t["builtin"]][0]
    assert [t["icon"] for t in data["types"] if t["key"] == key] == ["tire"]
    status, data = call(body={"action": "rename_type", "key": key, "label": "Tire purchase", "icon": "spark_plug"})
    assert [t["icon"] for t in data["types"] if t["key"] == key] == ["spark_plug"]
    assert call(body={"action": "rename_type", "key": key, "label": "Tire purchase", "icon": "nope"})[0] == 400
    _, listed = call("GET")
    assert [t["icon"] for t in listed["types"] if t["key"] == key] == ["spark_plug"]
    assert [t["icon"] for t in listed["types"] if t["key"] == "battery"] == ["battery"]