"""Manage the people who can sign in (Cognito user pool): list, invite, remove, reset password.
Every signed-in user is equal, so any of them may manage the others. Guards: you cannot
remove yourself, the last user cannot be removed, and you cannot reset your own password
from here (use Account, so a reset never locks you out).
"""
import os
import secrets
import string

from common import ValidationError, clean_email

_client = None


def _pool_id() -> str:
    return os.environ.get("USER_POOL_ID", "")


def cognito():
    global _client
    if _client is None:
        import boto3
        _client = boto3.client("cognito-idp")
    return _client


def _attr(user: dict, name: str) -> str:
    for attr in user.get("Attributes", []):
        if attr["Name"] == name:
            return attr["Value"]
    return ""


def list_users() -> list[dict]:
    people, token = [], None
    while True:
        kwargs = {"UserPoolId": _pool_id(), "Limit": 60}
        if token:
            kwargs["PaginationToken"] = token
        resp = cognito().list_users(**kwargs)
        for u in resp.get("Users", []):
            people.append({
                "email": _attr(u, "email") or u.get("Username", ""),
                "status": u.get("UserStatus", ""),
                "created": u["UserCreateDate"].isoformat() if u.get("UserCreateDate") else "",
            })
        token = resp.get("PaginationToken")
        if not token:
            break
    return sorted(people, key=lambda p: p["email"].lower())


def _find(email: str, people: list[dict] | None = None) -> dict | None:
    for p in people if people is not None else list_users():
        if p["email"].lower() == email.lower():
            return p
    return None


def create_user(email: str) -> None:
    """Invite a user; Cognito emails them a temporary password."""
    email = clean_email(email)
    if _find(email):
        raise ValidationError("That email already has an account")
    cognito().admin_create_user(
        UserPoolId=_pool_id(),
        Username=email,
        UserAttributes=[{"Name": "email", "Value": email}, {"Name": "email_verified", "Value": "true"}],
        DesiredDeliveryMediums=["EMAIL"],
    )


def delete_user(email: str, caller_email: str) -> None:
    email = clean_email(email)
    if email.lower() == (caller_email or "").lower():
        raise ValidationError("You cannot remove your own account")
    people = list_users()
    if not _find(email, people):
        raise ValidationError("No such user")
    if len(people) <= 1:
        raise ValidationError("The last user cannot be removed")
    cognito().admin_delete_user(UserPoolId=_pool_id(), Username=email)


def temporary_password() -> str:
    """A random 16-character password that meets the pool policy."""
    groups = [string.ascii_lowercase, string.ascii_uppercase, string.digits, "!@#$%^&*-_=+"]
    chars = [secrets.choice(g) for g in groups]
    pool = "".join(groups)
    chars += [secrets.choice(pool) for _ in range(12)]
    secrets.SystemRandom().shuffle(chars)
    return "".join(chars)


def reset_password(email: str, caller_email: str) -> tuple[str, str]:
    """Set a new temporary password (they must change it at next sign-in).
    Returns (password, the user's email as the account spells it)."""
    email = clean_email(email)
    if email.lower() == (caller_email or "").lower():
        raise ValidationError("Change your own password from Account instead")
    person = _find(email)
    if not person:
        raise ValidationError("No such user")
    password = temporary_password()
    cognito().admin_set_user_password(UserPoolId=_pool_id(), Username=person["email"], Password=password, Permanent=False)
    return password, person["email"]
