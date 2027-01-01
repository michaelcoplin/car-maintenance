"""Invoice files: validation by file signature, storage in the documents bucket, short-lived links."""
import base64
import binascii
import os
import re
import uuid

from common import ValidationError

LINK_SECONDS = 300
MAX_BYTES = 4_000_000  # base64 in the request body must stay under the 6 MB Lambda limit
MAX_PER_RECORD = 5
PREFIX = "invoices/"

# kind -> (content type, extension)
TYPES = {
    "pdf": "application/pdf",
    "png": "image/png",
    "jpg": "image/jpeg",
    "webp": "image/webp",
}

_s3 = None


def bucket() -> str:
    return os.environ.get("DOCS_BUCKET", "")


def s3():
    """S3 client pinned to the bucket's Region with SigV4, or presigned links fail with a region error."""
    global _s3
    if _s3 is None:
        import boto3
        from botocore.config import Config
        _s3 = boto3.client(
            "s3", region_name=os.environ.get("AWS_REGION", "us-east-2"),
            config=Config(signature_version="s3v4", s3={"addressing_style": "virtual"}),
        )
    return _s3


def kind_of(data: bytes) -> str:
    """The file type from its first bytes (never from its name), or "" when not accepted."""
    if data.startswith(b"%PDF-"):
        return "pdf"
    if data.startswith(b"\x89PNG\r\n\x1a\n"):
        return "png"
    if data.startswith(b"\xff\xd8\xff"):
        return "jpg"
    if data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return "webp"
    return ""


def safe_name(name, kind: str) -> str:
    """A display name with no path or control characters, ending in the real extension."""
    text = os.path.basename(str(name or "").replace("\\", "/"))
    text = re.sub(r"[\x00-\x1f\x7f\"<>|:*?]", "", text).strip(" .")
    stem = os.path.splitext(text)[0][:80].strip(" .") or "invoice"
    return f"{stem}.{kind}"


def decode(data_b64) -> bytes:
    if not isinstance(data_b64, str) or not data_b64:
        raise ValidationError("Choose a file to upload")
    if len(data_b64) > MAX_BYTES * 4 // 3 + 8:
        raise TooLarge()
    try:
        data = base64.b64decode(data_b64, validate=True)
    except (binascii.Error, ValueError):
        raise ValidationError("The file could not be read")
    if len(data) > MAX_BYTES:
        raise TooLarge()
    return data


class TooLarge(ValidationError):
    def __init__(self):
        super().__init__(f"The file is too large. The limit is {MAX_BYTES // 1_000_000} MB.")


def store(vehicle_id: str, record_id: str, filename, data_b64, now: str) -> dict:
    """Validate and save one file. Returns the invoice entry to put on the record."""
    data = decode(data_b64)
    kind = kind_of(data)
    if not kind:
        raise ValidationError("Only PDF, PNG, JPEG and WebP files can be uploaded")
    invoice_id = str(uuid.uuid4())
    name = safe_name(filename, kind)
    key = f"{PREFIX}{vehicle_id}/{record_id}/{invoice_id}-{name}"
    s3().put_object(Bucket=bucket(), Key=key, Body=data, ContentType=TYPES[kind])
    return {"id": invoice_id, "name": name, "content_type": TYPES[kind], "size": len(data),
            "key": key, "uploaded_at": now}


def link(invoice: dict) -> str:
    """A 5-minute link. PDFs and images open in the browser."""
    name = str(invoice["name"]).replace('"', "")
    return s3().generate_presigned_url(
        "get_object",
        Params={
            "Bucket": bucket(), "Key": invoice["key"],
            "ResponseContentType": invoice["content_type"],
            "ResponseContentDisposition": f'inline; filename="{name}"',
        },
        ExpiresIn=LINK_SECONDS,
    )


def remove(invoice: dict) -> None:
    """Versioned bucket: this adds a delete marker, so the file is recoverable."""
    s3().delete_object(Bucket=bucket(), Key=invoice["key"])
