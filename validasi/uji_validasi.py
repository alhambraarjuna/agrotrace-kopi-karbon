"""Uji validasi lokal V2 (Rekonsiliasi), V3 (Software/Slider), V4 (Neraca Massa), dan V8 (Benchmark)."""
from __future__ import annotations

import json
import sys
from pathlib import Path

import numpy as np
import pandas as pd

ROOT_DIR = Path(__file__).resolve().parent.parent
if str(ROOT_DIR) not in sys.path:
    sys.path.insert(0, str(ROOT_DIR))

from agrotrace_lib import KELOMPOK, KOMPONEN, RENTANG_INTENSITAS, TAHAP, hitung_karbon  # noqa: E402


def main() -> None:
    with (ROOT_DIR / "data" / "paspor.json").open("r", encoding="utf-8") as f:
        paspor = json.load(f)
    fdf = pd.read_csv(ROOT_DIR / "data" / "faktor_emisi.csv")
    F = dict(zip(fdf["kode"], fdf["nilai"].astype(float)))
    lo, hi = RENTANG_INTENSITAS

    # Kumpulkan batch valid dan dasar
    all_res = []
    valid_batches = []
    for p in paspor:
        k = hitung_karbon(p, F)
        all_res.append((p, k))
        if k["per_kg"] is not None and lo <= k["per_kg"] <= hi:
            valid_batches.append((p, k))

    # V2 — Rekonsiliasi Total
    max_diff_komp = max(abs(sum(k["komponen"].values()) - k["total"]) for _, k in all_res)
    max_diff_tahap = max(abs(sum(k["tahap"]) - k["total"]) for _, k in all_res)
    agg_total = sum(k["total"] for _, k in valid_batches)
    agg_stages = sum(sum(k["tahap"][i] for _, k in valid_batches) for i in range(len(TAHAP)))
    agg_diff = abs(agg_total - agg_stages)
    assert max_diff_komp < 1e-9 and max_diff_tahap < 1e-9 and agg_diff < 1e-6

    sum_sangrai = sum(k["kg_sangrai"] for _, k in valid_batches)
    sum_pack = sum(int(p["jumlah_kemasan"]) for p, _ in valid_batches)
    w_per_kg = agg_total / sum_sangrai
    w_g_pack = agg_total / sum_pack * 1000.0

    # V3 — Uji Perangkat Lunak & Slider What-If
    zero_mult = {k: 0.0 for k in KOMPONEN}
    one_mult = {k: 1.0 for k in KOMPONEN}
    zero_tot = sum(hitung_karbon(p, F, zero_mult)["total"] for p, _ in valid_batches)
    one_diff = abs(sum(hitung_karbon(p, F, one_mult)["total"] for p, _ in valid_batches) - agg_total)
    assert abs(zero_tot) < 1e-12 and one_diff < 1e-9

    slider_cases = [
        ("Pupuk", 1.0),
        ("Listrik", 1.0),
        ("Kemasan", 0.5),
        ("LPG", 0.5),
    ]
    slider_logs = []
    for grp, frac in slider_cases:
        mult = {k: (1.0 - frac) for k in KELOMPOK[grp]}
        scen_tot = sum(hitung_karbon(p, F, mult)["total"] for p, _ in valid_batches)
        expected_drop = sum(sum(k["komponen"][c] for c in KELOMPOK[grp]) for _, k in valid_batches) * frac
        actual_drop = agg_total - scen_tot
        assert abs(actual_drop - expected_drop) < 1e-9
        # Kembalikan ke 0%
        reset_tot = sum(hitung_karbon(p, F, {k: 1.0 for k in KELOMPOK[grp]})["total"] for p, _ in valid_batches)
        assert abs(reset_tot - agg_total) < 1e-9
        slider_logs.append({"kelompok": grp, "pct": int(frac * 100), "drop_kg": round(actual_drop, 3)})

    # V4 — Neraca Massa per Tahap (epsilon <= 5%)
    green_lots = {}
    roast_batches = {}
    roast_by_green: dict[str, dict[str, float]] = {}
    for p, _ in all_res:
        g = p["green"]
        gid = g["green_id"]
        green_lots[gid] = (g, p["panen"])
        roast_by_green.setdefault(gid, {})
        for r in p["roasting"]:
            roast_batches[r["roast_id"]] = r
            roast_by_green[gid][r["roast_id"]] = float(r["muatan_green_kg"])

    e1_list = []
    e2_list = []
    for gid, (g, panen_list) in green_lots.items():
        ceri = sum(float(h["berat_ceri_kg"]) for h in panen_list)
        expected_green = max(ceri * float(g["rendemen_persen"]) / 100.0, 1e-9)
        e1 = abs(float(g["berat_green_kg"]) - ceri * float(g["rendemen_persen"]) / 100.0) / expected_green
        e1_list.append(e1)
        used_green = sum(roast_by_green.get(gid, {}).values())
        if used_green > float(g["berat_green_kg"]):
            e2 = (used_green - float(g["berat_green_kg"])) / max(float(g["berat_green_kg"]), 1e-9)
        else:
            e2 = 0.0
        e2_list.append(e2)

    e3_list = []
    for r in roast_batches.values():
        muatan = float(r["muatan_green_kg"])
        susut = float(r["susut_persen"])
        expected_roast = max(muatan * (1.0 - susut / 100.0), 1e-9)
        e3 = abs(float(r["berat_sangrai_kg"]) - muatan * (1.0 - susut / 100.0)) / expected_roast
        e3_list.append(e3)

    pack_diffs = [
        (float(p["jumlah_kemasan"]) * 0.2 - k["kg_sangrai"]) / max(k["kg_sangrai"], 1e-9)
        for p, k in all_res
    ]
    e1_max, e2_max, e3_max = max(e1_list), max(e2_list), max(e3_list)
    assert e1_max <= 0.05 and e2_max <= 0.05 and e3_max <= 0.05

    # V8 — Benchmark Literatur (Setara Green Coffee)
    i_gc_vals = []
    y_sangrai_vals = []
    for p, k in valid_batches:
        m_green = sum(float(r["muatan_green_kg"]) for r in p["roasting"])
        y_s = k["kg_sangrai"] / max(m_green, 1e-9)
        y_sangrai_vals.append(y_s)
        i_gc_vals.append(k["per_kg"] * y_s)

    i_gc_med = float(np.median(i_gc_vals))
    i_gc_p5, i_gc_p95 = [float(x) for x in np.percentile(i_gc_vals, [5, 95])]
    mean_y_s = float(np.mean(y_sangrai_vals))

    out = {
        "valid_batches": len(valid_batches),
        "total_batches": len(all_res),
        "baseline": {
            "total_kgCO2e": round(agg_total, 2),
            "total_tCO2e": round(agg_total / 1000.0, 3),
            "per_kg_sangrai": round(w_per_kg, 3),
            "g_per_kemasan": round(w_g_pack, 1),
        },
        "V2": {
            "max_diff_komponen": max_diff_komp,
            "max_diff_tahap": max_diff_tahap,
            "agg_diff": agg_diff,
        },
        "V3": {
            "zero_mult_total": zero_tot,
            "one_mult_diff": one_diff,
            "sliders": slider_logs,
        },
        "V4": {
            "green_lots": len(green_lots),
            "roast_batches": len(roast_batches),
            "e1_max_pct": round(e1_max * 100.0, 4),
            "e2_max_pct": round(e2_max * 100.0, 4),
            "e3_max_pct": round(e3_max * 100.0, 4),
            "pack_vs_roast_min_pct": round(min(pack_diffs) * 100.0, 2),
            "pack_vs_roast_max_pct": round(max(pack_diffs) * 100.0, 2),
        },
        "V8": {
            "i_gc_median": round(i_gc_med, 3),
            "i_gc_p5_p95": [round(i_gc_p5, 3), round(i_gc_p95, 3)],
            "mean_y_sangrai": round(mean_y_s, 4),
        },
    }
    print(json.dumps(out, indent=2))


if __name__ == "__main__":
    main()
