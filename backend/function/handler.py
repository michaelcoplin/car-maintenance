"""Car Maintenance Tracker API: one Lambda behind API Gateway (Cognito authorizer).
  GET  /api/cars   vehicles (with summaries), the maintenance types, and who I am
  POST /api/cars   {"action": ...}  list_records, get_record, add_vehicle, update_vehicle,
                   delete_vehicle, add_record, update_record, delete_record, upload_invoice,
                   get_invoice_url, remove_invoice, costs, add_type, rename_type, remove_type,
                   restore_type
  GET  /api/users  users
  POST /api/users  {"action": create | delete | reset_password, ...}
Actions go in the body, never the URL, so no id ever needs URL-encoding.
"""
import json
import logging
import uuid
from datetime import datetime, timezone

import common
import invoices
import mail
import records
import types_cfg
import users
import vehicles
from common import ValidationError

logger = logging.getLogger()
logger.setLevel(logging.INFO)

FLEET = "FLEET"
CONFIG_KEY = {"pk": "CONFIG", "sk": "TYPES"}
VEHICLE_PREFIX = "V#"
RECORD_PREFIX = "R#"


class NotFound(Exception):
    """An unknown vehicle, record or invoice; becomes a 404."""


# --- helpers -----------------------------------------------------------------

def _now() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def _today() -> str:
    try:
        from zoneinfo import ZoneInfo
        return datetime.now(timezone.utc).astimezone(ZoneInfo("America/New_York")).strftime("%Y-%m-%d")
    except Exception:  # no time zone data: fall back to UTC
        return datetime.now(timezone.utc).strftime("%Y-%m-%d")


def _json_body(event: dict) -> dict:
    try:
        body = json.loads(event.get("body") or "{}")
    except (TypeError, ValueError):
        raise ValidationError("The request was not valid JSON")
    if not isinstance(body, dict):
        raise ValidationError("The request was not valid JSON")
    return body


def _public(item: dict) -> dict:
    return {k: v for k, v in item.items() if k not in ("pk", "sk")}


def _query(pk: str, prefix: str) -> list[dict]:
    t = common.table()
    items, start = [], None
    while True:
        kwargs = {
            "KeyConditionExpression": "pk = :p AND begins_with(sk, :r)",
            "ExpressionAttributeValues": {":p": pk, ":r": prefix},
        }
        if start:
            kwargs["ExclusiveStartKey"] = start
        page = t.query(**kwargs)
        items.extend(page.get("Items", []))
        start = page.get("LastEvaluatedKey")
        if not start:
            return items


# --- maintenance types ---------------------------------------------------------

def _config() -> dict:
    item = common.table().get_item(Key=CONFIG_KEY).get("Item")
    return types_cfg.normalize(item)


def _save_config(config: dict) -> list[dict]:
    common.table().put_item(Item={**CONFIG_KEY, **config, "updated_at": _now()})
    return types_cfg.resolve(config)


def _kind_in_use(key: str) -> bool:
    for vehicle in _query(FLEET, VEHICLE_PREFIX):
        if any(r["kind"] == key for r in _query(VEHICLE_PREFIX + vehicle["id"], RECORD_PREFIX)):
            return True
    return False


def _types_post(action: str, body: dict) -> dict:
    config = _config()
    removed = ""
    if action == "add_type":
        config = types_cfg.add_type(config, body.get("label"), "custom_" + uuid.uuid4().hex[:10], body.get("icon"))
    elif action == "rename_type":
        config = types_cfg.rename_type(config, body.get("key"), body.get("label"), body.get("icon"))
    elif action == "restore_type":
        config = types_cfg.restore_type(config, body.get("key"))
    else:  # remove_type: delete an unused custom type, otherwise hide it (its records keep it)
        key = body.get("key")
        target = next((t for t in types_cfg.resolve(config) if t["key"] == key), None)
        if target is None:
            raise ValidationError("Unknown maintenance type")
        if not target["builtin"] and not _kind_in_use(key):
            config, removed = types_cfg.delete_custom(config, key), "deleted"
        else:
            config, removed = types_cfg.retire_type(config, key), "hidden"
    return common.ok({"types": _save_config(config), "removed": removed})


# --- vehicles ----------------------------------------------------------------

def _vehicle_item(vehicle_id) -> dict:
    vehicle_id = vehicles.clean_id(vehicle_id, "vehicle")
    item = common.table().get_item(Key={"pk": FLEET, "sk": VEHICLE_PREFIX + vehicle_id}).get("Item")
    if not item:
        raise NotFound()
    return item


def _vehicle_records(vehicle_id: str) -> list[dict]:
    return [_public(i) for i in _query(VEHICLE_PREFIX + vehicle_id, RECORD_PREFIX)]


def _vehicle_summary(vehicle: dict) -> dict:
    recs = records.sort_newest_first(_vehicle_records(vehicle["id"]))
    summary = dict(vehicle)
    summary["record_count"] = len(recs)
    summary["total_cost_cents"] = sum(int(r["cost_cents"]) for r in recs if r.get("cost_cents") is not None)
    if recs:
        summary["last_record_date"] = recs[0]["date"]
        summary["last_record_mileage"] = int(recs[0]["mileage"])
    return summary


def _list_vehicles() -> list[dict]:
    items = [_public(i) for i in _query(FLEET, VEHICLE_PREFIX)]
    out = [_vehicle_summary(v) for v in items]
    return sorted(out, key=lambda v: ((v.get("nickname") or f"{v['year']} {v['make']} {v['model']}").lower()))


def _add_vehicle(body: dict, caller: str) -> dict:
    if len(_query(FLEET, VEHICLE_PREFIX)) >= vehicles.MAX_VEHICLES:
        raise ValidationError(f"You can keep up to {vehicles.MAX_VEHICLES} vehicles")
    fields = vehicles.clean_vehicle(body, int(_today()[:4]))
    vehicle_id = str(uuid.uuid4())
    now = _now()
    item = {"pk": FLEET, "sk": VEHICLE_PREFIX + vehicle_id, "id": vehicle_id, **fields,
            "created_by": caller, "created_at": now, "updated_at": now}
    common.table().put_item(Item=item)
    return _public(item)


def _update_vehicle(body: dict) -> dict:
    existing = _vehicle_item(body.get("vehicle_id"))
    fields = vehicles.clean_vehicle(body, int(_today()[:4]))
    if "current_mileage" not in fields and "current_mileage" in existing:
        fields["current_mileage"] = existing["current_mileage"]
    item = {"pk": FLEET, "sk": existing["sk"], "id": existing["id"], **fields,
            "created_by": existing.get("created_by", ""), "created_at": existing.get("created_at", ""),
            "updated_at": _now()}
    common.table().put_item(Item=item)
    return _public(item)


def _delete_vehicle(body: dict) -> dict:
    vehicle = _vehicle_item(body.get("vehicle_id"))
    recs = _query(VEHICLE_PREFIX + vehicle["id"], RECORD_PREFIX)
    try:
        expected = vehicles.clean_int(body.get("confirm_record_count"), field="confirm_record_count", low=0, high=10**6)
    except ValidationError:
        raise ValidationError("Reload the vehicle and try again")
    if expected != len(recs):
        raise ValidationError("This vehicle's records changed. Reload it and try again.")
    t = common.table()
    with t.batch_writer() as batch:
        for r in recs:
            batch.delete_item(Key={"pk": r["pk"], "sk": r["sk"]})
    # The vehicle goes last, so a failed run can be retried.
    t.delete_item(Key={"pk": FLEET, "sk": vehicle["sk"]})
    return {"deleted": True, "records_deleted": len(recs)}


# --- records -----------------------------------------------------------------

def _find_record(vehicle_id, record_id) -> dict:
    vehicle = _vehicle_item(vehicle_id)
    record_id = vehicles.clean_id(record_id, "record")
    t = common.table()
    start = None
    while True:
        kwargs = {
            "KeyConditionExpression": "pk = :p AND begins_with(sk, :r)",
            "FilterExpression": "id = :i",
            "ExpressionAttributeValues": {":p": VEHICLE_PREFIX + vehicle["id"], ":r": RECORD_PREFIX, ":i": record_id},
        }
        if start:
            kwargs["ExclusiveStartKey"] = start
        page = t.query(**kwargs)
        if page.get("Items"):
            return page["Items"][0]
        start = page.get("LastEvaluatedKey")
        if not start:
            raise NotFound()


def _raise_mileage(vehicle: dict, mileage: int) -> dict:
    """Keep the vehicle's current mileage at the highest odometer reading seen."""
    if int(vehicle.get("current_mileage", -1)) >= mileage:
        return _public(vehicle)
    vehicle = {**vehicle, "current_mileage": mileage, "updated_at": _now()}
    common.table().put_item(Item=vehicle)
    return _public(vehicle)


def _save_record(body: dict, caller: str, existing: dict | None) -> dict:
    vehicle = _vehicle_item(body.get("vehicle_id"))
    config = _config()
    fields = records.clean_record(body, _today(), types_cfg.kind_defs(config))
    if existing is None and fields["kind"] in config["retired"]:
        raise ValidationError("That maintenance type has been removed. Restore it in Settings first.")
    others = _vehicle_records(vehicle["id"])
    if existing is None and len(others) >= records.MAX_RECORDS_PER_VEHICLE:
        raise ValidationError("This vehicle has reached the limit of records")
    warning = records.mileage_warning(others, fields["date"], fields["mileage"], existing["id"] if existing else "")
    now = _now()
    record_id = existing["id"] if existing else str(uuid.uuid4())
    item = {
        "pk": VEHICLE_PREFIX + vehicle["id"], "sk": f"{RECORD_PREFIX}{fields['date']}#{record_id}",
        "id": record_id, "vehicle_id": vehicle["id"], **fields,
        "invoices": existing.get("invoices", []) if existing else [],
        "created_by": existing.get("created_by", caller) if existing else caller,
        "created_at": existing.get("created_at", now) if existing else now,
        "updated_at": now,
    }
    t = common.table()
    t.put_item(Item=item)  # write the new item first so a failure never loses the record
    if existing and existing["sk"] != item["sk"]:
        t.delete_item(Key={"pk": existing["pk"], "sk": existing["sk"]})
    updated_vehicle = _raise_mileage(vehicle, fields["mileage"])
    return {"record": _public(item), "vehicle": updated_vehicle, "warning": warning}


def _set_invoices(record: dict, items: list[dict]) -> dict:
    common.table().update_item(
        Key={"pk": record["pk"], "sk": record["sk"]},
        UpdateExpression="SET invoices = :i, updated_at = :u",
        ExpressionAttributeValues={":i": items, ":u": _now()},
    )
    return _public({**record, "invoices": items})


def _invoice_of(record: dict, invoice_id) -> dict:
    invoice_id = vehicles.clean_id(invoice_id, "invoice")
    for inv in record.get("invoices", []):
        if inv["id"] == invoice_id:
            return inv
    raise NotFound()


def _cars_post(body: dict, caller: str) -> dict:
    action = body.get("action")
    if action in ("add_type", "rename_type", "remove_type", "restore_type"):
        return _types_post(action, body)
    if action == "add_vehicle":
        return common.ok({"vehicle": _add_vehicle(body, caller)})
    if action == "update_vehicle":
        return common.ok({"vehicle": _update_vehicle(body)})
    if action == "delete_vehicle":
        return common.ok(_delete_vehicle(body))
    if action == "list_records":
        vehicle = _vehicle_item(body.get("vehicle_id"))
        recs = _vehicle_records(vehicle["id"])
        kind = body.get("kind")
        shown = [r for r in recs if r["kind"] == kind] if kind else recs
        return common.ok({"vehicle": _public(vehicle), "records": records.sort_newest_first(shown),
                          "last_done": records.last_done(recs)})
    if action == "get_record":
        return common.ok({"record": _public(_find_record(body.get("vehicle_id"), body.get("record_id")))})
    if action == "add_record":
        return common.ok(_save_record(body, caller, None))
    if action == "update_record":
        return common.ok(_save_record(body, caller, _find_record(body.get("vehicle_id"), body.get("record_id"))))
    if action == "delete_record":
        record = _find_record(body.get("vehicle_id"), body.get("record_id"))
        common.table().delete_item(Key={"pk": record["pk"], "sk": record["sk"]})
        return common.ok({"deleted": True})
    if action == "upload_invoice":
        record = _find_record(body.get("vehicle_id"), body.get("record_id"))
        current = list(record.get("invoices", []))
        if len(current) >= invoices.MAX_PER_RECORD:
            raise ValidationError(f"A record can have up to {invoices.MAX_PER_RECORD} invoices")
        entry = invoices.store(record["vehicle_id"], record["id"], body.get("filename"), body.get("data_base64"), _now())
        return common.ok({"record": _set_invoices(record, current + [entry])})
    if action == "get_invoice_url":
        record = _find_record(body.get("vehicle_id"), body.get("record_id"))
        return common.ok({"url": invoices.link(_invoice_of(record, body.get("invoice_id")))})
    if action == "remove_invoice":
        record = _find_record(body.get("vehicle_id"), body.get("record_id"))
        target = _invoice_of(record, body.get("invoice_id"))
        updated = _set_invoices(record, [i for i in record.get("invoices", []) if i["id"] != target["id"]])
        invoices.remove(target)
        return common.ok({"record": updated})
    if action == "costs":
        vehicle = _vehicle_item(body.get("vehicle_id"))
        start = vehicles.clean_date(body["from"], field="from") if body.get("from") else ""
        end = vehicles.clean_date(body["to"], field="to") if body.get("to") else ""
        return common.ok({"costs": records.cost_summary(_vehicle_records(vehicle["id"]), start, end)})
    raise ValidationError("Unknown action")


# --- users -------------------------------------------------------------------

def _users_post(body: dict, caller: str) -> dict:
    action = body.get("action")
    email = body.get("email")
    message = ""
    if action == "create":
        users.create_user(email)
    elif action == "delete":
        users.delete_user(email, caller)
    elif action == "reset_password":
        if not mail.is_configured():
            raise ValidationError("Email is not set up for this site")
        password, address = users.reset_password(email, caller)
        mail.deliver([address], mail.render_password(password))
        message = "sent"
    else:
        raise ValidationError("Unknown action")
    return common.ok({"users": users.list_users(), "me": caller, "message": message})


# --- entry point -------------------------------------------------------------

def handler(event, context):
    common.set_request_origin(event)
    try:
        if not common.get_sub(event):
            return common.forbidden()
        caller = common.get_email(event)
        method = event.get("httpMethod")
        path = (event.get("resource") or event.get("path") or "").rstrip("/")
        if path.endswith("/users"):
            if method == "GET":
                return common.ok({"users": users.list_users(), "me": caller})
            if method == "POST":
                return _users_post(_json_body(event), caller)
        elif method == "GET":
            return common.ok({"vehicles": _list_vehicles(), "types": types_cfg.resolve(_config()), "me": caller})
        elif method == "POST":
            return _cars_post(_json_body(event), caller)
        return common.bad_request("Unsupported method")
    except invoices.TooLarge as exc:
        return common.too_large(str(exc))
    except ValidationError as exc:
        return common.bad_request(str(exc))
    except NotFound:
        return common.not_found()
    except Exception:
        logger.exception("Unhandled error")
        return common.server_error()
