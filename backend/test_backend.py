"""Pengujian integrasi backend FastAPI AgroTrace + RBAC 3-peran menggunakan stdlib + uvicorn."""
from __future__ import annotations

import csv
import io
import json
import os
import subprocess
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

import pandas as pd

ROOT_DIR = Path(__file__).resolve().parent.parent
if str(ROOT_DIR) not in sys.path:
    sys.path.insert(0, str(ROOT_DIR))

from agrotrace_lib import KELOMPOK, RENTANG_INTENSITAS, audit as lib_audit, hitung_karbon  # noqa: E402

BASE_URL = "http://127.0.0.1:8099"


def request_json(
    path: str,
    method: str = "GET",
    body: dict | None = None,
    headers: dict[str, str] | None = None,
) -> tuple[int, dict, dict]:
    req_headers = dict(headers or {})
    data = None
    if body is not None:
        data = json.dumps(body).encode("utf-8")
        req_headers["Content-Type"] = "application/json"
    req = urllib.request.Request(f"{BASE_URL}{path}", data=data, headers=req_headers, method=method)
    try:
        with urllib.request.urlopen(req, timeout=15) as resp:
            raw = resp.read().decode("utf-8")
            return resp.status, dict(resp.headers), json.loads(raw)
    except urllib.error.HTTPError as err:
        raw = err.read().decode("utf-8")
        return err.code, dict(err.headers), json.loads(raw) if raw else {}


def request_raw(path: str) -> tuple[int, dict, bytes]:
    req = urllib.request.Request(f"{BASE_URL}{path}", method="GET")
    with urllib.request.urlopen(req, timeout=15) as resp:
        return resp.status, dict(resp.headers), resp.read()


def wait_for_server(timeout_s: float = 20.0) -> None:
    deadline = time.monotonic() + timeout_s
    while time.monotonic() < deadline:
        try:
            code, _, _ = request_json("/api/health")
            if code == 200:
                return
        except Exception:
            time.sleep(0.3)
    raise RuntimeError("Server uvicorn tidak siap sebelum batas waktu.")


def login_as(username: str, password: str) -> tuple[dict, dict[str, str]]:
    code, _, data = request_json(
        "/api/auth/login",
        method="POST",
        body={"username": username, "password": password},
    )
    assert code == 200, f"Login failed for {username}: {code} {data}"
    return data, {"Authorization": f"Bearer {data['access_token']}"}


def main() -> None:
    env = dict(os.environ)
    env["VERCEL"] = "1"
    proc = subprocess.Popen(
        [sys.executable, "-m", "uvicorn", "backend.main:app", "--host", "127.0.0.1", "--port", "8099"],
        cwd=str(ROOT_DIR),
        env=env,
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
        text=True,
    )
    try:
        wait_for_server()

        # 1. Public Endpoints: /api/health + /api/batches/{fg_id} + CSV downloads
        code, hdrs, health = request_json("/api/health", headers={"Origin": "http://localhost:5173"})
        assert code == 200 and health["status"] == "ok" and health["source_mode"] == "local"
        assert health["total_batches"] == 229
        cors_val = hdrs.get("access-control-allow-origin") or hdrs.get("Access-Control-Allow-Origin")
        assert cors_val == "*"
        print(f"[PASS] Public /api/health -> total={health['total_batches']}, mode={health['source_mode']}, cors={cors_val}")

        code, _, detail = request_json("/api/batches/FG-GYO-2602-001")
        assert code == 200 and detail["fg_id"] == "FG-GYO-2602-001" and detail["status_audit"] == "Lulus"
        assert len(detail["audit"]) == 8 and len(detail["karbon"]["waterfall"]) == 7
        with (ROOT_DIR / "data" / "paspor.json").open("r", encoding="utf-8") as f:
            raw_paspor_pub = json.load(f)
        fdf_pub = pd.read_csv(ROOT_DIR / "data" / "faktor_emisi.csv")
        F_pub = dict(zip(fdf_pub["kode"], fdf_pub["nilai"].astype(float)))
        doc001 = next(d for d in raw_paspor_pub if d["fg_id"] == "FG-GYO-2602-001")
        ref = hitung_karbon(doc001, F_pub)
        assert abs(detail["karbon"]["total"] - float(ref["total"])) < 0.01
        assert abs(detail["karbon"]["per_kg"] - float(ref["per_kg"])) < 0.01
        assert abs(detail["karbon"]["g_per_kemasan"] - float(ref["g_per_kemasan"])) < 0.2

        code, _, _ = request_json("/api/batches/INVALID-BATCH-999")
        assert code == 404
        print(
            f"[PASS] Public /api/batches/FG-GYO-2602-001 -> total={detail['karbon']['total']}, "
            f"per_kg={detail['karbon']['per_kg']}, 404_check=404"
        )

        # 2. Unauthenticated calls to protected endpoints -> 401
        new_payload = {
            "petani": "Pak Arjuna Test",
            "kabupaten": "Aceh Tengah",
            "desa": "Bebesen",
            "lat": 4.625,
            "lon": 96.835,
            "ketinggian_mdpl": 1450,
            "luas_ha": 2.2,
            "varietas": "Gayo 1",
            "praktik_budidaya": "Organik",
            "tgl_panen": "2026-08-01",
            "berat_ceri_kg": 650.0,
            "lama_jemur_hari": 18,
            "pupuk_n_kg": 3.1,
            "solar_angkut_liter": 9.5,
            "listrik_sortasi_kwh": 2.8,
            "tgl_hulling": "2026-09-01",
            "berat_green_kg": 130.0,
            "kadar_air_green_persen": 11.4,
            "skor_cupping": 86.25,
            "listrik_hulling_kwh": 6.8,
            "listrik_gudang_kwh": 1.9,
            "tgl_roasting": "2026-10-05",
            "muatan_green_kg": 14.0,
            "susut_persen": 14.5,
            "lpg_kg": 0.84,
            "listrik_roasting_kwh": 1.54,
            "tgl_kemas": "2026-10-08",
            "jumlah_kemasan": 58,
            "tujuan_distribusi": "Toko Kopi Bogor",
            "tgl_kirim": "2026-10-12",
            "jarak_km": 2250,
        }
        for ep in ["/api/overview", "/api/carbon-analysis", "/api/audit", "/api/methodology", "/api/batches", "/api/batch-form-options", "/api/auth/me"]:
            c, _, _ = request_json(ep)
            assert c == 401, f"Expected 401 for unauthenticated GET {ep}, got {c}"
        for ep, m, b in [
            ("/api/simulate", "POST", {"pupuk_n_pct": 0, "lpg_pct": 0, "listrik_pct": 0, "kemasan_pct": 0}),
            ("/api/batches", "POST", new_payload),
            ("/api/batches/FG-GYO-2602-001", "DELETE", None),
        ]:
            c, _, _ = request_json(ep, method=m, body=b)
            assert c == 401, f"Expected 401 for unauthenticated {m} {ep}, got {c}"

        code, _, _ = request_json("/api/auth/login", method="POST", body={"username": "perusahaan", "password": "wrong"})
        assert code == 401
        print("[PASS] Unauthenticated protected endpoints & bad login -> 401")

        # 3. Login all 3 roles + /api/auth/me checks
        comp_res, comp_hdrs = login_as("perusahaan", os.environ.get("COMPANY_PASSWORD", "gayo-corp-2026"))
        assert comp_res["role"] == "company"
        op_res, op_hdrs = login_as("petani", os.environ.get("FARMER_PASSWORD") or os.environ.get("OPERATOR_PASSWORD") or "gayo-petani-2026")
        assert op_res["role"] == "operator"
        adm_res, adm_hdrs = login_as("admin", os.environ.get("ADMIN_PASSWORD", "gayo-admin-2026"))
        assert adm_res["role"] == "field_admin"

        for hdrs, expected_role in [(comp_hdrs, "company"), (op_hdrs, "operator"), (adm_hdrs, "field_admin")]:
            c, _, me = request_json("/api/auth/me", headers=hdrs)
            assert c == 200 and me["role"] == expected_role
        print("[PASS] All 3 role logins & /api/auth/me -> company, operator, field_admin")

        # 4. Company role ('perusahaan'): full monitoring access + blocked from input/delete (403)
        code, _, ov = request_json("/api/overview", headers=comp_hdrs)
        assert code == 200 and len(ov["stages"]) == 6 and len(ov["sankey"]["nodes"]) == 9 and len(ov["farms"]) == 36
        assert ov["kpi"]["total_batches"] == 229

        code, _, batches_all = request_json("/api/batches", headers=comp_hdrs)
        assert code == 200 and batches_all["total"] == 229
        tujuan_param = urllib.parse.quote("Toko Kopi Bogor")
        code, _, batches_filt = request_json(f"/api/batches?tujuan={tujuan_param}&status=Lulus", headers=comp_hdrs)
        assert code == 200 and 0 < batches_filt["filtered_count"] < 229

        code, _, ca = request_json("/api/carbon-analysis", headers=comp_hdrs)
        assert code == 200 and len(ca["components"]) == 12

        params = {"pupuk_n_pct": 50, "lpg_pct": 30, "listrik_pct": 100, "kemasan_pct": 25}
        code, _, sim1 = request_json("/api/simulate", method="POST", body=params, headers=comp_hdrs)
        assert code == 200 and sim1["scenario_total_kg"] < sim1["baseline_total_kg"]
        with (ROOT_DIR / "data" / "paspor.json").open("r", encoding="utf-8") as f:
            raw_paspor = json.load(f)
        fdf = pd.read_csv(ROOT_DIR / "data" / "faktor_emisi.csv")
        F = dict(zip(fdf["kode"], fdf["nilai"].astype(float)))
        lo, hi = RENTANG_INTENSITAS
        mult = (
            {k: 1.0 - params["pupuk_n_pct"] / 100.0 for k in KELOMPOK["Pupuk"]}
            | {"lpg_roasting": 1.0 - params["lpg_pct"] / 100.0}
            | {k: 1.0 - params["listrik_pct"] / 100.0 for k in KELOMPOK["Listrik"]}
            | {k: 1.0 - params["kemasan_pct"] / 100.0 for k in KELOMPOK["Kemasan"]}
        )
        direct_base = sum(hitung_karbon(d, F)["total"] for d in raw_paspor if lo <= (hitung_karbon(d, F)["per_kg"] or 0) <= hi)
        direct_sim = sum(hitung_karbon(d, F, mult)["total"] for d in raw_paspor if lo <= (hitung_karbon(d, F)["per_kg"] or 0) <= hi)
        assert abs(sim1["baseline_total_kg"] - round(direct_base, 2)) <= 0.02
        assert abs(sim1["scenario_total_kg"] - round(direct_sim, 2)) <= 0.02

        code, _, aud_all = request_json("/api/audit", headers=comp_hdrs)
        assert code == 200 and len(aud_all["rules"]) == 8 and aud_all["summary"]["pass_count"] + aud_all["summary"]["review_count"] == 229
        code, _, meth = request_json("/api/methodology", headers=comp_hdrs)
        assert code == 200 and len(meth["emission_factors"]) == 8
        for legacy_key in [
            "system_boundary",
            "formula",
            "mass_allocation",
            "auto_recalculation",
            "rentang_intensitas",
            "catatan",
            "limitations",
            "emission_factors",
            "downloads",
        ]:
            assert legacy_key in meth, f"Missing legacy key in /api/methodology: {legacy_key}"
        for fe in meth["emission_factors"]:
            for fe_key in ["kode", "nama", "satuan", "nilai", "sumber", "status", "scope", "gwp_version", "data_year", "replacement_note"]:
                assert fe_key in fe, f"Missing enriched FE key {fe_key} on {fe.get('kode')}"
        assert all(fe["status"] == "Bersumber" for fe in meth["emission_factors"])
        sm = meth["standard_meta"]
        assert sm["version"] == "v1.1" and len(sm["principles"]) == 5 and len(sm["data_hierarchy"]) == 5 and len(sm["origin_labels"]) == 4
        cl = meth["claim_levels"]
        assert cl["current_level"] == 0 and cl["target_level"] == 2 and len(cl["levels"]) == 4
        assert len(meth["standards_map"]) >= 16
        assert len(meth["verified_references"]) == 7
        assert all({"item", "result", "source", "status"} <= set(r.keys()) for r in meth["verified_references"])
        assert len(meth["quality_indicators"]) == 9
        cc = meth["compliance_checklist"]
        assert cc["total_items"] == 36 and len(cc["items"]) == 36 and sum(cc["summary"].values()) == 36
        assert cc["items"][10]["status"] == "Terpenuhi"
        assert len(meth["validation_plan"]) == 12
        assert all("execution_status" in t for t in meth["validation_plan"])
        vr = meth["validation_results"]
        assert len(vr["tests_summary"]) == 5
        mc_v7 = vr["monte_carlo_v7"]
        assert mc_v7["iterations"] == 1000 and len(mc_v7["uncertainty_drivers"]) == 8
        for m_key in ["total_kgCO2e", "per_kg_sangrai", "g_per_kemasan"]:
            assert {"base", "median", "p5_p95", "ci95"} <= set(mc_v7["metrics"][m_key].keys())
        assert len(meth["roadmap_phases"]) == 4

        # Company blocked from input/delete -> 403
        for ep, m, b in [
            ("/api/batch-form-options", "GET", None),
            ("/api/batches", "POST", new_payload),
            ("/api/batches/FG-GYO-2602-001", "DELETE", None),
        ]:
            c, _, _ = request_json(ep, method=m, body=b, headers=comp_hdrs)
            assert c == 403, f"Expected 403 for company {m} {ep}, got {c}"
        print("[PASS] Company role -> monitoring=200 (parity verified), input/delete=403")

        # 5. Operator ('petani') & Field Admin ('admin'): blocked from company endpoints (403)
        for hdrs, rname in [(op_hdrs, "operator"), (adm_hdrs, "field_admin")]:
            for ep, m, b in [
                ("/api/overview", "GET", None),
                ("/api/carbon-analysis", "GET", None),
                ("/api/audit", "GET", None),
                ("/api/methodology", "GET", None),
                ("/api/simulate", "POST", {"pupuk_n_pct": 0, "lpg_pct": 0, "listrik_pct": 0, "kemasan_pct": 0}),
            ]:
                c, _, _ = request_json(ep, method=m, body=b, headers=hdrs)
                assert c == 403, f"Expected 403 for {rname} {m} {ep}, got {c}"

        code, _, opts = request_json("/api/batch-form-options", headers=op_hdrs)
        assert code == 200 and len(opts["farms"]) == 36

        code, _, created = request_json("/api/batches", method="POST", body=new_payload, headers=op_hdrs)
        assert code == 201
        created_id = created["fg_id"]
        assert created["created_by"] == "petani (operator)"
        assert created["status_audit"] == "Lulus"

        # Parity check with agrotrace_lib
        direct_doc = {
            "fg_id": created_id,
            "jumlah_kemasan": created["jumlah_kemasan"],
            "tgl_kemas": created["tgl_kemas"],
            "tgl_kedaluwarsa": created["tgl_kedaluwarsa"],
            "tgl_kirim": created["tgl_kirim"],
            "jarak_km": created["jarak_km"],
            "film_kg": created["stages_data"]["kemas"]["film_kg"],
            "kardus_kg": created["stages_data"]["kemas"]["kardus_kg"],
            "listrik_kemas_kwh": created["stages_data"]["kemas"]["listrik_kemas_kwh"],
            "panen": created["stages_data"]["panen"],
            "green": created["stages_data"]["green"],
            "roasting": created["stages_data"]["roasting"],
        }
        dk = hitung_karbon(direct_doc, F)
        assert abs(created["karbon"]["total"] - round(dk["total"], 3)) < 0.005

        code, _, ov2 = request_json("/api/overview", headers=comp_hdrs)
        assert code == 200 and ov2["kpi"]["total_batches"] == 230
        code, _, b_cust = request_json("/api/batches?custom_only=true", headers=op_hdrs)
        assert code == 200 and b_cust["filtered_count"] == 1

        # Duplicate -> 409; Invalid mass -> 422; Operator DELETE -> 403
        code, _, _ = request_json("/api/batches", method="POST", body={**new_payload, "fg_id": created_id}, headers=op_hdrs)
        assert code == 409
        code, _, _ = request_json("/api/batches", method="POST", body={**new_payload, "muatan_green_kg": 999.0}, headers=op_hdrs)
        assert code == 422
        code, _, _ = request_json(f"/api/batches/{created_id}", method="DELETE", headers=op_hdrs)
        assert code == 403
        assert not (ROOT_DIR / "data" / "custom_batches.json").exists()

        # 6. Field Admin ('admin') DELETE -> 200 & restores 229
        code, _, deleted = request_json(f"/api/batches/{created_id}", method="DELETE", headers=adm_hdrs)
        assert code == 200 and deleted["deleted"] is True
        code, _, ov3 = request_json("/api/overview", headers=comp_hdrs)
        assert code == 200 and ov3["kpi"]["total_batches"] == 229
        code, _, _ = request_json(f"/api/batches/{created_id}")
        assert code == 404
        print(
            f"[PASS] Operator/FieldAdmin RBAC -> op_mon=403, op_post=201 ({created_id}), "
            f"op_del=403, adm_del=200, restored=229"
        )

        # 7. CSV Downloads
        code, _, em_bytes = request_raw("/api/download/emisi_per_batch.csv")
        assert code == 200 and len(list(csv.reader(io.StringIO(em_bytes.decode("utf-8"))))) == 230
        code, _, fk_bytes = request_raw("/api/download/faktor_emisi.csv")
        assert code == 200 and len(list(csv.reader(io.StringIO(fk_bytes.decode("utf-8"))))) == 9
        print("[PASS] /api/download/*.csv -> emisi=229, faktor=8")

        print("ALL BACKEND TESTS PASSED")
    finally:
        proc.terminate()
        try:
            proc.wait(timeout=5)
        except subprocess.TimeoutExpired:
            proc.kill()
            proc.wait(timeout=5)


if __name__ == "__main__":
    main()
