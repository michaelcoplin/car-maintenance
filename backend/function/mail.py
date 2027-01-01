"""Email: the temporary-password message, sent through SES.
Static text is plain ASCII and anything typed by a person is HTML-escaped.
"""
import html
import os
from email.utils import formataddr

SENDER_NAME = "Car Maintenance Tracker"
_ses = None


def from_email() -> str:
    return os.environ.get("CARS_FROM_EMAIL", "")


def site_url() -> str:
    return os.environ.get("SITE_URL", "")


def is_configured() -> bool:
    return bool(from_email())


def ses():
    global _ses
    if _ses is None:
        import boto3
        _ses = boto3.client("sesv2")
    return _ses


def deliver(to_addresses: list[str], message: dict) -> None:
    ses().send_email(
        FromEmailAddress=formataddr((SENDER_NAME, from_email())),
        Destination={"ToAddresses": list(to_addresses)},
        Content={
            "Simple": {
                "Subject": {"Data": message["subject"], "Charset": "UTF-8"},
                "Body": {
                    "Html": {"Data": message["html"], "Charset": "UTF-8"},
                    "Text": {"Data": message["text"], "Charset": "UTF-8"},
                },
            }
        },
    )


def render_password(password: str) -> dict:
    link_text = f"\nOpen the site: {site_url()}\n" if site_url() else ""
    link_html = (f"<p><a href='{html.escape(site_url(), quote=True)}'>Open the site</a></p>"
                 if site_url() else "")
    text = (
        "Hello,\n\nA temporary password was set for your Car Maintenance Tracker account.\n\n"
        f"Temporary password: {password}\n\n"
        "Sign in with your email and this password. You will be asked to choose a new one.\n"
        "If you did not expect this, tell the person who manages the site.\n" + link_text
    )
    page = (
        "<html><body style='font-family:Arial,sans-serif;color:#1f2933'>"
        "<p>Hello,</p>"
        "<p>A temporary password was set for your Car Maintenance Tracker account.</p>"
        f"<p>Temporary password: <strong style='font-family:monospace'>{html.escape(password)}</strong></p>"
        "<p>Sign in with your email and this password. You will be asked to choose a new one.</p>"
        "<p>If you did not expect this, tell the person who manages the site.</p>"
        + link_html + "</body></html>"
    )
    return {"subject": "Your Car Maintenance Tracker temporary password", "text": text, "html": page}
