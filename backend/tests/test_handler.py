import base64
import json

import pytest

import users
from common import ValidationError

PDF = base64.b64encode(b"%PDF-1.4 test").decode()


def add_vehicle(call, **over):
    body = {"action": "add_vehicle", "year": 2020, "make": "Toyota", "model": "Highlander", "current_mileage": 50000}
    body.update(over)
    status, data = call(body=body)
    assert status == 200, data
    return data["vehicle"]


def add_record(call, vehicle_id, **over):
    body = {"action": "add_record", "vehicle_id": vehicle_id, "kind": "oil_change", "date": "2026-01-10",
            "mileage": 51000, "work_completed": "Oil", "cost_cents": 8995}
    body.update(over)
    return call(body=body)


def test_requires_signed_in_user(call):
    import handler
    res = handler.handler({"httpMethod": "GET", "resource": "/api/cars", "headers": {}, "requestContext": {}}, None)
    assert res["statusCode"] == 403


def test_vehicle_crud_and_summary(call):
    v = add_vehicle(call)
    status, data = call("GET")
    assert status == 200 and data["me"] == "alice@example.com"
    assert data["vehicles"][0]["record_count"] == 0 and data["vehicles"][0]["id"] == v["id"]
    status, data = call(body={"action": "update_vehicle", "vehicle_id": v["id"], "year": 2020, "make": "Toyota",
                              "model": "Highlander", "nickname": "Family car"})
    assert status == 200 and data["vehicle"]["nickname"] == "Family car"
    assert data["vehicle"]["current_mileage"] == 50000  # kept when the edit does not send it
    status, _ = call(body={"action": "update_vehicle", "vehicle_id": "nope", "year": 2020, "make": "a", "model": "b"})
    assert status == 400


def test_unknown_vehicle_is_404(call):
    status, _ = call(body={"action": "list_records", "vehicle_id": "00000000-0000-4000-8000-000000000000"})
    assert status == 404


def test_add_record_raises_vehicle_mileage_and_summarizes(call):
    v = add_vehicle(call)
    status, data = add_record(call, v["id"], mileage=52000)
    assert status == 200 and data["vehicle"]["current_mileage"] == 52000
    status, data = add_record(call, v["id"], date="2026-02-01", mileage=40000, cost_cents=None)
    assert data["vehicle"]["current_mileage"] == 52000 and data["warning"]
    status, data = call("GET")
    s = data["vehicles"][0]
    assert s["record_count"] == 2 and s["total_cost_cents"] == 8995 and s["last_record_date"] == "2026-02-01"


def test_list_records_filter_and_last_done(call):
    v = add_vehicle(call)
    add_record(call, v["id"])
    add_record(call, v["id"], kind="repair", title="Alternator", date="2026-02-01")
    status, data = call(body={"action": "list_records", "vehicle_id": v["id"], "kind": "repair"})
    assert [r["kind"] for r in data["records"]] == ["repair"]
    assert set(data["last_done"]) == {"oil_change", "repair"}


def test_update_record_changing_date_moves_it_and_keeps_invoices(call, table):
    v = add_vehicle(call)
    _, data = add_record(call, v["id"])
    rid = data["record"]["id"]
    call(body={"action": "upload_invoice", "vehicle_id": v["id"], "record_id": rid, "filename": "a.pdf", "data_base64": PDF})
    status, data = call(body={"action": "update_record", "vehicle_id": v["id"], "record_id": rid, "kind": "oil_change",
                              "date": "2026-03-03", "mileage": 51000, "work_completed": "Oil again"})
    assert status == 200 and data["record"]["date"] == "2026-03-03" and len(data["record"]["invoices"]) == 1
    status, data = call(body={"action": "list_records", "vehicle_id": v["id"]})
    assert len(data["records"]) == 1 and data["records"][0]["work_completed"] == "Oil again"


def test_delete_record(call):
    v = add_vehicle(call)
    _, data = add_record(call, v["id"])
    status, _ = call(body={"action": "delete_record", "vehicle_id": v["id"], "record_id": data["record"]["id"]})
    assert status == 200
    status, _ = call(body={"action": "get_record", "vehicle_id": v["id"], "record_id": data["record"]["id"]})
    assert status == 404


def test_delete_vehicle_needs_matching_count(call):
    v = add_vehicle(call)
    add_record(call, v["id"])
    for body in ({"confirm_record_count": 0}, {}):
        status, _ = call(body={"action": "delete_vehicle", "vehicle_id": v["id"], **body})
        assert status == 400
    assert len(call("GET")[1]["vehicles"]) == 1
    status, data = call(body={"action": "delete_vehicle", "vehicle_id": v["id"], "confirm_record_count": 1})
    assert status == 200 and data["records_deleted"] == 1
    assert call("GET")[1]["vehicles"] == []


def test_invoice_upload_view_remove(call, s3):
    v = add_vehicle(call)
    _, data = add_record(call, v["id"])
    ids = {"vehicle_id": v["id"], "record_id": data["record"]["id"]}
    status, data = call(body={"action": "upload_invoice", **ids, "filename": "../Invoice.PDF", "data_base64": PDF})
    assert status == 200
    inv = data["record"]["invoices"][0]
    assert inv["name"] == "Invoice.pdf" and inv["key"].startswith(f"invoices/{v['id']}/{ids['record_id']}/")
    assert inv["key"] in s3.objects
    status, data = call(body={"action": "get_invoice_url", **ids, "invoice_id": inv["id"]})
    assert status == 200 and "exp=300" in data["url"]
    status, data = call(body={"action": "remove_invoice", **ids, "invoice_id": inv["id"]})
    assert status == 200 and data["record"]["invoices"] == [] and s3.deleted == [inv["key"]]
    status, _ = call(body={"action": "get_invoice_url", **ids, "invoice_id": inv["id"]})
    assert status == 404


def test_invoice_rejects_bad_type_too_large_and_sixth_file(call):
    v = add_vehicle(call)
    _, data = add_record(call, v["id"])
    ids = {"vehicle_id": v["id"], "record_id": data["record"]["id"]}
    html = base64.b64encode(b"<html>").decode()
    assert call(body={"action": "upload_invoice", **ids, "filename": "x.pdf", "data_base64": html})[0] == 400
    big = base64.b64encode(b"%PDF-" + b"0" * 4_100_000).decode()
    assert call(body={"action": "upload_invoice", **ids, "filename": "x.pdf", "data_base64": big})[0] == 413
    for _ in range(5):
        assert call(body={"action": "upload_invoice", **ids, "filename": "x.pdf", "data_base64": PDF})[0] == 200
    assert call(body={"action": "upload_invoice", **ids, "filename": "x.pdf", "data_base64": PDF})[0] == 400


def test_costs(call):
    v = add_vehicle(call)
    add_record(call, v["id"])
    add_record(call, v["id"], date="2025-05-05", cost_cents=1000)
    _, data = call(body={"action": "costs", "vehicle_id": v["id"], "from": "2026-01-01"})
    assert data["costs"]["total_cents"] == 8995
    assert call(body={"action": "costs", "vehicle_id": v["id"], "from": "bad"})[0] == 400


def test_bad_requests_get_400_not_500(call):
    assert call(body={"action": "nope"})[0] == 400
    assert call(body={"action": "add_vehicle"})[0] == 400
    assert call(method="PUT")[0] == 400


def test_bad_json_is_400(call):
    import handler
    event = {"httpMethod": "POST", "resource": "/api/cars", "headers": {}, "body": "{oops",
             "requestContext": {"authorizer": {"claims": {"sub": "s", "email": "a@b.co"}}}}
    assert handler.handler(event, None)["statusCode"] == 400


# --- users ---

class FakeCognito:
    def __init__(self, emails):
        self.emails = list(emails)
        self.created, self.deleted, self.passwords = [], [], []

    def list_users(self, **kw):
        return {"Users": [{"Username": e, "UserStatus": "CONFIRMED", "Attributes": [{"Name": "email", "Value": e}]}
                          for e in self.emails]}

    def admin_create_user(self, **kw):
        self.created.append(kw["Username"])

    def admin_delete_user(self, **kw):
        self.deleted.append(kw["Username"])

    def admin_set_user_password(self, **kw):
        self.passwords.append(kw)


@pytest.fixture
def cognito(monkeypatch):
    fake = FakeCognito(["alice@example.com", "bob@example.com"])
    monkeypatch.setattr(users, "cognito", lambda: fake)
    return fake


def test_user_guards(cognito):
    with pytest.raises(ValidationError):
        users.delete_user("alice@example.com", "Alice@Example.com")  # yourself
    with pytest.raises(ValidationError):
        users.reset_password("alice@example.com", "alice@example.com")  # your own password
    with pytest.raises(ValidationError):
        users.create_user("BOB@example.com")  # duplicate, case-insensitive
    users.delete_user("bob@example.com", "alice@example.com")
    assert cognito.deleted == ["bob@example.com"]


def test_last_user_cannot_be_removed(monkeypatch):
    monkeypatch.setattr(users, "cognito", lambda: FakeCognito(["alice@example.com"]))
    with pytest.raises(ValidationError):
        users.delete_user("alice@example.com", "someone@else.com")


def test_users_route_create_and_reset(call, cognito, monkeypatch):
    import mail
    sent = []
    monkeypatch.setenv("CARS_FROM_EMAIL", "no-reply@example.com")
    monkeypatch.setattr(mail, "deliver", lambda to, message: sent.append((to, message)))
    status, data = call(path="/api/users", body={"action": "create", "email": "carol@example.com"})
    assert status == 200 and cognito.created == ["carol@example.com"]
    status, data = call(path="/api/users", body={"action": "reset_password", "email": "bob@example.com"})
    assert status == 200 and data["message"] == "sent"
    assert cognito.passwords[0]["Permanent"] is False
    assert cognito.passwords[0]["Password"] in sent[0][1]["text"]
    status, _ = call(path="/api/users", body={"action": "reset_password", "email": "alice@example.com"})
    assert status == 400
    status, data = call("GET", path="/api/users")
    assert status == 200 and [u["email"] for u in data["users"]][0] == "alice@example.com"


def test_temporary_password_meets_policy():
    for _ in range(20):
        p = users.temporary_password()
        assert len(p) == 16 and any(c.islower() for c in p) and any(c.isupper() for c in p)
        assert any(c.isdigit() for c in p) and any(not c.isalnum() for c in p)


def test_password_email_is_ascii_and_escaped():
    import mail
    m = mail.render_password("a<b>&c")
    assert "a&lt;b&gt;&amp;c" in m["html"] and "a<b>&c" in m["text"]
    assert m["subject"].isascii()
