"""Autentikasi ringan HMAC-SHA256 berbasis Python standard library untuk portal /operator."""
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


def _secret_bytes() -> bytes:
    secret = os.environ.get("AUTH_SECRET") or "agrotrace-gayo-dev-secret-2026"
    return secret.encode("utf-8")


def _accounts() -> dict[str, dict[str, str]]:
    op_pass = os.environ.get("OPERATOR_PASSWORD") or "gayo-op-2026"
    admin_pass = os.environ.get("ADMIN_PASSWORD") or "gayo-admin-2026"
    return {
        "operator": {"username": "operator", "password": op_pass, "role": "operator"},
        "admin": {"username": "admin", "password": admin_pass, "role": "admin"},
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
    return {"username": acct["username"], "role": acct["role"]}


def create_access_token(username: str, role: str) -> dict[str, Any]:
    now = int(time.time())
    payload = {"sub": username, "role": role, "iat": now, "exp": now + TOKEN_TTL_SECONDS}
    payload_b64 = _b64url_encode(json.dumps(payload, separators=(",", ":")).encode("utf-8"))
    sig = hmac.new(_secret_bytes(), payload_b64.encode("ascii"), hashlib.sha256).digest()
    token = f"{payload_b64}.{_b64url_encode(sig)}"
    return {
        "access_token": token,
        "token_type": "bearer",
        "username": username,
        "role": role,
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
        if not username or role not in ("operator", "admin"):
            raise ValueError("Invalid claims")
        return {"username": username, "role": role}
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


def require_operator_or_admin(user: dict[str, str] = Depends(get_current_user)) -> dict[str, str]:
    if user.get("role") not in ("operator", "admin"):
        raise HTTPException(status_code=403, detail="Akses ditolak: peran operator atau admin diperlukan")
    return user


def require_admin(user: dict[str, str] = Depends(get_current_user)) -> dict[str, str]:
    if user.get("role") != "admin":
        raise HTTPException(status_code=403, detail="Akses ditolak: hanya peran admin yang dapat menghapus batch")
    return user
