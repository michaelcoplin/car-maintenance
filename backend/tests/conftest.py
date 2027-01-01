import json

import pytest

import common


class FakeTable:
    """Just enough of a DynamoDB Table for the expressions handler.py uses."""

    def __init__(self):
        self.items: dict = {}

    def put_item(self, Item):
        self.items[(Item["pk"], Item["sk"])] = dict(Item)

    def get_item(self, Key):
        item = self.items.get((Key["pk"], Key["sk"]))
        return {"Item": dict(item)} if item else {}

    def delete_item(self, Key):
        self.items.pop((Key["pk"], Key["sk"]), None)

    def update_item(self, Key, UpdateExpression, ExpressionAttributeValues):
        item = self.items[(Key["pk"], Key["sk"])]
        item["invoices"] = ExpressionAttributeValues[":i"]
        item["updated_at"] = ExpressionAttributeValues[":u"]

    def query(self, KeyConditionExpression, ExpressionAttributeValues, FilterExpression=None, ExclusiveStartKey=None):
        v = ExpressionAttributeValues
        found = [dict(i) for (pk, sk), i in sorted(self.items.items())
                 if pk == v[":p"] and sk.startswith(v[":r"])]
        if FilterExpression:
            found = [i for i in found if i.get("id") == v[":i"]]
        return {"Items": found}

    def batch_writer(self):
        table = self

        class Writer:
            def __enter__(self):
                return self

            def __exit__(self, *a):
                return False

            def delete_item(self, Key):
                table.delete_item(Key=Key)

        return Writer()


class FakeS3:
    def __init__(self):
        self.objects: dict = {}
        self.deleted: list = []

    def put_object(self, Bucket, Key, Body, ContentType):
        self.objects[Key] = Body

    def delete_object(self, Bucket, Key):
        self.deleted.append(Key)

    def generate_presigned_url(self, op, Params, ExpiresIn):
        return f"https://example.invalid/{Params['Key']}?exp={ExpiresIn}"


@pytest.fixture
def table(monkeypatch):
    t = FakeTable()
    monkeypatch.setattr(common, "table", lambda env_var="CARS_TABLE": t)
    return t


@pytest.fixture
def s3(monkeypatch):
    import invoices
    fake = FakeS3()
    monkeypatch.setattr(invoices, "s3", lambda: fake)
    return fake


@pytest.fixture
def call(table, s3):
    """call(method, path, body) -> (status, parsed body), as the signed-in user alice@example.com."""
    import handler

    def _call(method="POST", path="/api/cars", body=None, email="alice@example.com"):
        event = {
            "httpMethod": method, "resource": path, "headers": {},
            "body": json.dumps(body) if body is not None else None,
            "requestContext": {"authorizer": {"claims": {"sub": "sub-1", "email": email}}},
        }
        res = handler.handler(event, None)
        return res["statusCode"], json.loads(res["body"])

    return _call
