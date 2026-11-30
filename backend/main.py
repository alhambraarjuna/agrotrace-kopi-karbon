"""FastAPI REST API untuk AgroTrace Carbon Passport — Kopi Arabika Gayo Natural."""
from __future__ import annotations

from fastapi import Depends, FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import Response

from backend.auth import (
    authenticate_user,
    create_access_token,
    get_current_user,
    require_authenticated,
    require_company,
    require_field_admin,
    require_input_role,
)
from backend.data_service import service
from backend.schemas import CreateBatchRequest, LoginRequest, SimulateRequest

app = FastAPI(
    title="AgroTrace Carbon Passport API",
    description="REST API untuk ketertelusuran kopi dan perhitungan karbon dinamis berbasis agrotrace_lib.py",
    version="1.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/api/health")
def health() -> dict:
    return service.get_health()


@app.post("/api/auth/login")
def auth_login(req: LoginRequest) -> dict:
    user = authenticate_user(req.username, req.password)
    if user is None:
        raise HTTPException(status_code=401, detail="Username atau password salah")
    return create_access_token(user["username"], user["role"], user["label"])


@app.get("/api/auth/me")
def auth_me(user: dict[str, str] = Depends(get_current_user)) -> dict:
    return user


@app.post("/api/cache/refresh")
def refresh_cache(_user: dict[str, str] = Depends(require_authenticated)) -> dict:
    return service.refresh()


@app.get("/api/overview")
def overview(_user: dict[str, str] = Depends(require_company)) -> dict:
    return service.get_overview()


@app.get("/api/batches")
def list_batches(
    tujuan: str | None = Query(default=None, description="Filter tujuan distribusi"),
    status: str | None = Query(default=None, description="Filter status audit (Lulus / Perlu ditinjau)"),
    search: str | None = Query(default=None, description="Kata kunci pencarian fg_id / green_id / tujuan"),
    custom_only: bool = Query(default=False, description="Tampilkan hanya batch baru/kustom"),
    _user: dict[str, str] = Depends(require_authenticated),
) -> dict:
    return service.get_batches(tujuan=tujuan, status=status, search=search, custom_only=custom_only)


@app.get("/api/batch-form-options")
def batch_form_options(_user: dict[str, str] = Depends(require_input_role)) -> dict:
    return service.get_batch_form_options()


@app.post("/api/batches", status_code=201)
def create_batch(
    req: CreateBatchRequest,
    user: dict[str, str] = Depends(require_input_role),
) -> dict:
    try:
        return service.create_batch(req, created_by=user)
    except ValueError as exc:
        if str(exc) == "DUPLICATE_FG_ID":
            raise HTTPException(status_code=409, detail=f"Batch '{req.fg_id}' sudah ada") from exc
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.get("/api/batches/{fg_id}")
def get_batch(fg_id: str) -> dict:
    """Publik: dipakai oleh pemindaian QR konsumen dan pencarian paspor publik."""
    detail = service.get_batch_detail(fg_id)
    if detail is None:
        raise HTTPException(status_code=404, detail=f"Batch '{fg_id}' tidak ditemukan")
    return detail


@app.delete("/api/batches/{fg_id}")
def delete_batch(
    fg_id: str,
    _user: dict[str, str] = Depends(require_field_admin),
) -> dict:
    res = service.delete_batch(fg_id)
    if res is None:
        raise HTTPException(status_code=404, detail=f"Batch '{fg_id}' tidak ditemukan")
    return res


@app.get("/api/carbon-analysis")
def carbon_analysis(_user: dict[str, str] = Depends(require_company)) -> dict:
    return service.get_carbon_analysis()


@app.post("/api/simulate")
def simulate(
    req: SimulateRequest,
    _user: dict[str, str] = Depends(require_company),
) -> dict:
    return service.simulate(req)


@app.get("/api/audit")
def audit_summary(
    only_review: bool = Query(default=False, description="Tampilkan hanya batch dengan status Perlu ditinjau"),
    _user: dict[str, str] = Depends(require_company),
) -> dict:
    return service.get_audit(only_review=only_review)


@app.get("/api/methodology")
def methodology(_user: dict[str, str] = Depends(require_company)) -> dict:
    return service.get_methodology()


@app.get("/api/download/emisi_per_batch.csv")
def download_emisi_csv() -> Response:
    csv_bytes = service.get_emisi_csv_bytes()
    return Response(
        content=csv_bytes,
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": 'attachment; filename="emisi_per_batch.csv"'},
    )


@app.get("/api/download/faktor_emisi.csv")
def download_faktor_csv() -> Response:
    csv_bytes = service.get_faktor_csv_bytes()
    return Response(
        content=csv_bytes,
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": 'attachment; filename="faktor_emisi.csv"'},
    )
