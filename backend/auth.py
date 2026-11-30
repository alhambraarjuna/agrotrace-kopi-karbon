"""Autentikasi ringan HMAC-SHA256 berbasis Python standard library untuk Role-Based Company Portal."""
from __future__ import annotations

import base64
import hashlib
import hmac
import json
import os
import time
from typing import Any

from fastapi import Depends, Header, HTTPException

TOKEN_TTL_SECONDS = 12 * 3600  # 12 jam
VALID_ROLES = {"company", "operator", "field_admin"}
ROLE_LABELS = {
    "company": "Manajemen Perusahaan",
    "operator": "Petani / Operator Lapangan",
    "field_admin": "Admin Lapangan",
}


def _secret_bytes() -> bytes:
    secret = os.environ.get("AUTH_SECRET") or "agrotrace-gayo-dev-secret-2026"
    return secret.encode("utf-8")


def _accounts() -> dict[str, dict[str, str]]:
    company_pass = os.environ.get("COMPANY_PASSWORD") or "gayo-corp-2026"
    farmer_pass = (
        os.environ.get("FARMER_PASSWORD")
        or os.environ.get("OPERATOR_PASSWORD")
        or "gayo-petani-2026"
    )
    admin_pass = os.environ.get("ADMIN_PASSWORD") or "gayo-admin-2026"
    return {
        "perusahaan": {
            "username": "perusahaan",
            "password": company_pass,
            "role": "company",
            "label": ROLE_LABELS["company"],
        },
        "petani": {
            "username": "petani",
            "password": farmer_pass,
            "role": "operator",
            "label": ROLE_LABELS["operator"],
        },
        "admin": {
            "username": "admin",
            "password": admin_pass,
            "role": "field_admin",
            "label": ROLE_LABELS["field_admin"],
        },
    }


def _b64url_encode(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode("ascii")


def _b64url_decode(text: str) -> bytes:
    padding = "=" * (-len(text) % 4)
    return base64.urlsafe_b64decode(text + padding)


def authenticate_user(username: str, password: str) -> dict[str, str] | None:
    uname = username.strip()
    acct = _accounts().get(uname)
    if acct is None:
        return None
    if not hmac.compare_digest(password.encode("utf-8"), acct["password"].encode("utf-8")):
        return None
    return {"username": acct["username"], "role": acct["role"], "label": acct["label"]}


def create_access_token(username: str, role: str, label: str | None = None) -> dict[str, Any]:
    now = int(time.time())
    role_label = label or ROLE_LABELS.get(role, role)
    payload = {
        "sub": username,
        "role": role,
        "label": role_label,
        "iat": now,
        "exp": now + TOKEN_TTL_SECONDS,
    }
    payload_b64 = _b64url_encode(json.dumps(payload, separators=(",", ":")).encode("utf-8"))
    sig = hmac.new(_secret_bytes(), payload_b64.encode("ascii"), hashlib.sha256).digest()
    token = f"{payload_b64}.{_b64url_encode(sig)}"
    return {
        "access_token": token,
        "token_type": "bearer",
        "username": username,
        "role": role,
        "label": role_label,
        "expires_in": TOKEN_TTL_SECONDS,
    }


def verify_access_token(token: str) -> dict[str, str]:
    try:
        parts = token.split(".")
        if len(parts) != 2:
            raise ValueError("Malformed token")
        payload_b64, sig_b64 = parts
        expected_sig = hmac.new(_secret_bytes(), payload_b64.encode("ascii"), hashlib.sha256).digest()
        provided_sig = _b64url_decode(sig_b64)
        if not hmac.compare_digest(expected_sig, provided_sig):
            raise ValueError("Invalid signature")
        payload = json.loads(_b64url_decode(payload_b64).decode("utf-8"))
        if int(payload.get("exp", 0)) <= int(time.time()):
            raise ValueError("Token expired")
        username = str(payload.get("sub") or "")
        role = str(payload.get("role") or "")
        if not username or role not in VALID_ROLES:
            raise ValueError("Invalid claims")
        label = str(payload.get("label") or ROLE_LABELS.get(role, role))
        return {"username": username, "role": role, "label": label}
    except Exception as exc:
        raise HTTPException(
            status_code=401,
            detail="Token autentikasi tidak valid atau kedaluwarsa",
            headers={"WWW-Authenticate": "Bearer"},
        ) from exc


def get_current_user(authorization: str | None = Header(default=None)) -> dict[str, str]:
    if not authorization or not authorization.lower().startswith("bearer "):
        raise HTTPException(
            status_code=401,
            detail="Autentikasi diperlukan (Bearer token)",
            headers={"WWW-Authenticate": "Bearer"},
        )
    token = authorization.split(" ", 1)[1].strip()
    if not token:
        raise HTTPException(
            status_code=401,
            detail="Token kosong",
            headers={"WWW-Authenticate": "Bearer"},
        )
    return verify_access_token(token)


require_authenticated = get_current_user


def require_company(user: dict[str, str] = Depends(get_current_user)) -> dict[str, str]:
    if user.get("role") != "company":
        raise HTTPException(
            status_code=403,
            detail="Akses ditolak: khusus akun Manajemen Perusahaan (role company)",
        )
    return user


def require_input_role(user: dict[str, str] = Depends(get_current_user)) -> dict[str, str]:
    if user.get("role") not in ("operator", "field_admin"):
        raise HTTPException(
            status_code=403,
            detail="Akses ditolak: khusus akun Petani / Operator atau Admin Lapangan",
        )
    return user


def require_field_admin(user: dict[str, str] = Depends(get_current_user)) -> dict[str, str]:
    if user.get("role") != "field_admin":
        raise HTTPException(
            status_code=403,
            detail="Akses ditolak: hanya Admin Lapangan (field_admin) yang dapat menghapus batch",
        )
    return user
