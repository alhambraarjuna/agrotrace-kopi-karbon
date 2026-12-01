"""Simulasi ketidakpastian Monte Carlo V7 & ranking pemicu Spearman^2."""
from __future__ import annotations

import argparse
import json
import sys
import time
from pathlib import Path

import numpy as np
import pandas as pd

ROOT_DIR = Path(__file__).resolve().parent.parent
if str(ROOT_DIR) not in sys.path:
    sys.path.insert(0, str(ROOT_DIR))

from agrotrace_lib import KOMPONEN, LABEL, RENTANG_INTENSITAS, hitung_karbon  # noqa: E402


def _summarize(arr: np.ndarray, base_val: float, dec: int) -> dict:
    p25, p5, p50, p95, p975 = [float(x) for x in np.percentile(arr, [2.5, 5.0, 50.0, 95.0, 97.5])]
    return {
        "base": round(float(base_val), dec),
        "median": round(p50, dec),
        "p5_p95": [round(p5, dec), round(p95, dec)],
        "ci95": [round(p25, dec), round(p975, dec)],
    }


def main() -> None:
    parser = argparse.ArgumentParser(description="Monte Carlo V7 untuk AgroTrace CFP")
    parser.add_argument("--iter", type=int, default=1000)
    parser.add_argument("--aktivitas", type=float, default=0.05)
    parser.add_argument("--seed", type=int, default=42)
    args = parser.parse_args()

    t0 = time.perf_counter()
    with (ROOT_DIR / "data" / "paspor.json").open("r", encoding="utf-8") as f:
        paspor = json.load(f)
    fdf = pd.read_csv(ROOT_DIR / "data" / "faktor_emisi.csv")
    udf = pd.read_csv(ROOT_DIR / "validasi" / "rentang_ketidakpastian.csv")

    F = dict(zip(fdf["kode"], fdf["nilai"].astype(float)))
    lo, hi = RENTANG_INTENSITAS

    valid_batches = []
    base_total = 0.0
    sum_sangrai = 0.0
    sum_pack = 0
    for p in paspor:
        k = hitung_karbon(p, F)
        if k["per_kg"] is not None and lo <= k["per_kg"] <= hi:
            valid_batches.append(p)
            base_total += k["total"]
            sum_sangrai += k["kg_sangrai"]
            sum_pack += int(p["jumlah_kemasan"])

    base_per_kg = base_total / sum_sangrai
    base_g_pack = base_total / sum_pack * 1000.0

    fe_ranges = [
        (r["kode"], float(r["min_rel"]), float(r["max_rel"]), str(r["status"]).strip())
        for _, r in udf.iterrows()
    ]
    fe_status_map = {str(r["kode"]): str(r["status"]).strip() for _, r in fdf.iterrows()}

    rng = np.random.default_rng(args.seed)
    n_iter = args.iter
    act_u = args.aktivitas

    tot_samples = np.empty(n_iter, dtype=float)
    per_kg_samples = np.empty(n_iter, dtype=float)
    g_pack_samples = np.empty(n_iter, dtype=float)

    input_samples: dict[str, np.ndarray] = {}
    input_meta: dict[str, tuple[str, str]] = {}
    for kode, _, _, u_status in fe_ranges:
        input_samples[f"FE_{kode}"] = np.empty(n_iter, dtype=float)
        fe_st = fe_status_map.get(kode, u_status.capitalize())
        input_meta[f"FE_{kode}"] = (f"FE {kode}", f"Faktor [{fe_st}]")
    for comp in KOMPONEN:
        input_samples[f"ACT_{comp}"] = np.empty(n_iter, dtype=float)
        input_meta[f"ACT_{comp}"] = (f"Aktivitas {LABEL[comp]}", "Aktivitas")

    for idx in range(n_iter):
        F_iter = dict(F)
        for kode, mn, mx, _ in fe_ranges:
            m_fe = float(rng.triangular(mn, 1.0, mx))
            F_iter[kode] = F[kode] * m_fe
            input_samples[f"FE_{kode}"][idx] = m_fe

        mult_iter = {}
        for comp in KOMPONEN:
            m_act = float(rng.triangular(1.0 - act_u, 1.0, 1.0 + act_u))
            mult_iter[comp] = m_act
            input_samples[f"ACT_{comp}"][idx] = m_act

        it_total = sum(hitung_karbon(p, F_iter, mult_iter)["total"] for p in valid_batches)
        tot_samples[idx] = it_total
        per_kg_samples[idx] = it_total / sum_sangrai
        g_pack_samples[idx] = it_total / sum_pack * 1000.0

    elapsed = time.perf_counter() - t0
    p25, p50, p975 = [float(x) for x in np.percentile(tot_samples, [2.5, 50.0, 97.5])]
    u_rel_pct = (p975 - p25) / (2.0 * p50) * 100.0
    cv_pct = float(np.std(tot_samples, ddof=1) / np.mean(tot_samples) * 100.0)

    # Hitung Spearman rank correlation^2 terhadap tot_samples
    y_rank = pd.Series(tot_samples).rank().to_numpy(dtype=float, copy=True)
    y_rank = y_rank - y_rank.mean()
    y_norm = np.linalg.norm(y_rank)

    rho2_rows = []
    for key, arr in input_samples.items():
        x_rank = pd.Series(arr).rank().to_numpy(dtype=float, copy=True)
        x_rank = x_rank - x_rank.mean()
        denom = np.linalg.norm(x_rank) * y_norm
        rho = float(np.dot(x_rank, y_rank) / denom) if denom > 0 else 0.0
        rho2_rows.append((key, rho * rho))

    rho2_sum = sum(v for _, v in rho2_rows) or 1.0
    rho2_rows.sort(key=lambda item: item[1], reverse=True)
    top8 = [
        {
            "label": input_meta[k][0],
            "share_pct": round(v / rho2_sum * 100.0, 1),
            "category": input_meta[k][1],
        }
        for k, v in rho2_rows[:8]
    ]

    result = {
        "iterations": n_iter,
        "activity_uncertainty_pct": round(act_u * 100.0, 1),
        "batches_evaluated": len(valid_batches),
        "runtime_sec": round(elapsed, 2),
        "cv_pct": round(cv_pct, 1),
        "u_rel_pct": round(u_rel_pct, 2),
        "metrics": {
            "total_kgCO2e": _summarize(tot_samples, base_total, 2),
            "per_kg_sangrai": _summarize(per_kg_samples, base_per_kg, 3),
            "g_per_kemasan": _summarize(g_pack_samples, base_g_pack, 2),
        },
        "uncertainty_drivers": top8,
    }
    print(json.dumps(result, indent=2))


if __name__ == "__main__":
    main()
