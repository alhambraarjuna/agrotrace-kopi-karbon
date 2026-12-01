"""Layanan data dan kalkulasi untuk backend FastAPI AgroTrace Carbon Passport.
Memakai agrotrace_lib.py sebagai satu-satunya sumber kebenaran untuk rumus karbon dan 8 aturan audit."""
from __future__ import annotations

import copy
import json
import math
import os
import sys
import threading
import time
import tomllib
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from typing import Any, Iterable

import numpy as np
import pandas as pd

ROOT_DIR = Path(__file__).resolve().parent.parent
DATA_DIR = ROOT_DIR / "data"
CUSTOM_BATCHES_FILE = DATA_DIR / "custom_batches.json"
if str(ROOT_DIR) not in sys.path:
    sys.path.insert(0, str(ROOT_DIR))

from agrotrace_lib import (  # noqa: E402
    KELOMPOK,
    KOMPONEN,
    LABEL,
    RENTANG_INTENSITAS,
    TAHAP,
    TAHAP_KOMPONEN,
    audit,
    hitung_karbon,
)
from backend.schemas import CreateBatchRequest, SimulateRequest  # noqa: E402

GAYO_LOCATIONS = [
    {"kabupaten": "Aceh Tengah", "desa": "Bebesen", "lat": 4.625, "lon": 96.835},
    {"kabupaten": "Aceh Tengah", "desa": "Pegasing", "lat": 4.585, "lon": 96.805},
    {"kabupaten": "Aceh Tengah", "desa": "Atu Lintang", "lat": 4.705, "lon": 96.675},
    {"kabupaten": "Aceh Tengah", "desa": "Ketol", "lat": 4.575, "lon": 96.935},
    {"kabupaten": "Aceh Tengah", "desa": "Kebayakan", "lat": 4.645, "lon": 96.885},
    {"kabupaten": "Bener Meriah", "desa": "Bener Kelipah", "lat": 4.755, "lon": 96.905},
    {"kabupaten": "Bener Meriah", "desa": "Wih Pesam", "lat": 4.775, "lon": 96.755},
    {"kabupaten": "Bener Meriah", "desa": "Permata", "lat": 4.725, "lon": 96.805},
]

DESTINATION_PRESETS = [
    {"tujuan": "Toko Kopi Bogor", "jarak_km": 2250},
    {"tujuan": "Kafe Kampus IPB", "jarak_km": 2250},
    {"tujuan": "Distributor Jakarta", "jarak_km": 2150},
    {"tujuan": "Toko Daring (kurir)", "jarak_km": 1900},
    {"tujuan": "Kedai Medan", "jarak_km": 650},
    {"tujuan": "Kafe Banda Aceh", "jarak_km": 450},
]

CATATAN = (
    "Perhitungan jejak karbon mengacu pada data aktivitas rantai pasok "
    "dan faktor emisi aktif (lihat tab Metodologi)."
)

_FE_METADATA: dict[str, dict[str, str]] = {
    "LISTRIK": {
        "scope": "Berbasis lokasi (Grid Sumatera Ex-Post)",
        "gwp_version": "CO₂ (Ditjen Gatrik ESDM)",
        "data_year": "2020",
        "replacement_note": "Terverifikasi (Ex-Post 2020; pembanding SRN-PPI KLHK 2019 = 0,94)",
    },
    "LPG": {
        "scope": "Pembakaran",
        "gwp_version": "IPCC 2006 / Cek ulang AR6",
        "data_year": "2006",
        "replacement_note": "",
    },
    "SOLAR": {
        "scope": "Pembakaran",
        "gwp_version": "IPCC 2006 / Cek ulang AR6",
        "data_year": "2006",
        "replacement_note": "",
    },
    "N_LAPANGAN": {
        "scope": "Emisi lahan langsung (Tier 1)",
        "gwp_version": "IPCC AR6 (N₂O = 273)",
        "data_year": "2019",
        "replacement_note": "",
    },
    "N_PRODUKSI": {
        "scope": "Produksi cradle-to-gate + CO₂ tertanam",
        "gwp_version": "CO₂e (Fertilizers Europe / Yara 2025)",
        "data_year": "2025",
        "replacement_note": "Terverifikasi (sekunder urea gas alam non-EU)",
    },
    "TRUK": {
        "scope": "Pembakaran (TTW, tanpa WTT)",
        "gwp_version": "IPCC AR5/AR6 (DESNZ 2025)",
        "data_year": "2025",
        "replacement_note": "Terverifikasi (sekunder DESNZ 2025); opsi WTT dicatat terpisah",
    },
    "FILM": {
        "scope": "Produksi bahan primer (incl. forming)",
        "gwp_version": "CO₂e (DESNZ 2025)",
        "data_year": "2025",
        "replacement_note": "Terverifikasi (sekunder LDPE/LLDPE primer)",
    },
    "KARDUS": {
        "scope": "Produksi bahan primer (cradle-to-gate)",
        "gwp_version": "CO₂e (DESNZ 2025)",
        "data_year": "2025",
        "replacement_note": "Terverifikasi (sekunder DESNZ 2025 board primer)",
    },
}

_STANDARD_META: dict[str, Any] = {
    "version": "v1.1",
    "effective_date": "1 Desember 2026",
    "cfp_classification": "CFP Parsial (Cradle-to-Customer)",
    "functional_unit": "1 kemasan 200 g kopi sangrai biji utuh medium roast",
    "additional_units": [
        "1 kg kopi sangrai",
        "1 kg setara green coffee (I_GC = I_sangrai × y_sangrai)",
    ],
    "gwp_reference": "IPCC AR6 GWP100 (N₂O = 273; CH₄ biogenik/non-fosil = 27,0; CH₄ fosil = 29,8)",
    "cutoff_rule": (
        "Item <1% dari massa, energi, atau emisi boleh dikecualikan dengan total pengecualian maksimal 5% (rentang usulan)."
    ),
    "allocation_rule": (
        "Alokasi massa untuk pembagian emisi hulu lot green bean ke batch roasting; "
        "perlakuan kulit ceri dan hasil samping dicatat untuk keputusan dan uji sensitivitas."
    ),
    "luc_biogenic_policy": (
        "Perubahan penggunaan lahan dan karbon biogenik saat ini dikecualikan dari total "
        "dan diarahkan untuk pelaporan terpisah (ISO 14067 & GHG Protocol)."
    ),
    "principles": [
        {
            "name": "Relevansi",
            "meaning": "Memilih batas sistem, sumber emisi, dan data yang mencerminkan jejak karbon nyata produk kopi.",
            "application": "Fokus penuh pada 6 tahap utama dari kebun Arabika Gayo hingga pengiriman kemasan 200 g.",
        },
        {
            "name": "Kelengkapan",
            "meaning": "Mencakup seluruh sumber emisi signifikan dalam batas sistem atau mencatat pengecualian secara tegas.",
            "application": "Menerapkan kriteria cut-off <1% per item (maks 5% total) dan daftar pos tidak termasuk.",
        },
        {
            "name": "Konsistensi",
            "meaning": "Menggunakan metodologi, alokasi massa, unit fungsional, dan GWP yang seragam antar-batch.",
            "application": "Perhitungan seragam lewat mesin hitung pusat dengan intensitas per kemasan 200 g dan per kg sangrai.",
        },
        {
            "name": "Akurasi",
            "meaning": "Mengurangi bias dan ketidakpastian sejauh memungkinkan melalui data terukur dan audit otomatis.",
            "application": "Audit data otomatis R1–R8 di setiap batch dan agenda penghapusan faktor emisi berstatus Asumsi di Fase 2.",
        },
        {
            "name": "Transparansi",
            "meaning": "Menyajikan sumber faktor emisi, estimasi internal, asal data, dan keterbatasan secara terbuka bagi peninjau.",
            "application": "Register faktor emisi berversi dan Pernyataan Kesesuaian ISO 14067 / ISO 22005 terbuka di halaman Metodologi.",
        },
    ],
    "data_hierarchy": [
        {
            "tier": 1,
            "title": "Primer terukur",
            "description": "Data hasil pengukuran langsung (meteran kWh, timbangan terkalibrasi, struk LPG/BBM, surat jalan).",
        },
        {
            "tier": 2,
            "title": "Primer dilaporkan mitra",
            "description": "Catatan operasional petani, unit pascapanen, huller, dan roastery mitra yang diverifikasi silang.",
        },
        {
            "tier": 3,
            "title": "Sekunder spesifik wilayah / sektor",
            "description": "Faktor emisi resmi wilayah/sektor terkait (mis. grid PLN sistem Sumatera Kementerian ESDM / JCM).",
        },
        {
            "tier": 4,
            "title": "Sekunder generik IPCC / LCI",
            "description": "Faktor emisi baku IPCC 2006 / 2019 Refinement atau basis data LCI terakreditasi.",
        },
        {
            "tier": 5,
            "title": "Estimasi internal sementara bertenggat",
            "description": "Estimasi awal bertenggat untuk pos yang belum memiliki rujukan resmi (seluruh 8 faktor emisi aktif saat ini telah berstatus Bersumber pada Tingkat 3–4).",
        },
    ],
    "origin_labels": [
        {
            "label": "Terukur",
            "meaning": "Diambil langsung dari instrumen pengukuran atau bukti transaksi resmi di lapangan.",
            "claim_eligibility": "Memenuhi syarat hingga Tingkat 1–3.",
        },
        {
            "label": "Dilaporkan mitra",
            "meaning": "Diinput dan dilaporkan petani atau operator mitra tanpa lampiran bukti alat ukur langsung.",
            "claim_eligibility": "Memenuhi syarat Tingkat 1–2 setelah melewati audit konsistensi.",
        },
        {
            "label": "Estimasi",
            "meaning": "Diturunkan dari konversi teknis, parameter rata-rata, atau faktor emisi sekunder resmi.",
            "claim_eligibility": "Memenuhi syarat Tingkat 1–2 bila estimasi dan referensi didokumentasikan.",
        },
        {
            "label": "Simulasi",
            "meaning": "Data contoh atau pemodelan skenario internal untuk keperluan uji sistem dan what-if.",
            "claim_eligibility": "Hanya Tingkat 0 (Indikatif); dilarang untuk klaim emisi komersial.",
        },
    ],
}

_CLAIM_LEVELS: dict[str, Any] = {
    "current_level": 0,
    "target_level": 2,
    "levels": [
        {
            "level": 0,
            "name": "Indikatif",
            "badge": "Status Saat Ini",
            "requirement": "Metode terdokumentasi dan seluruh status faktor emisi terbuka.",
            "allowed_claim": "Estimasi internal, belum diverifikasi",
        },
        {
            "level": 1,
            "name": "Terperiksa internal",
            "badge": "Gerbang A",
            "requirement": "Seluruh item inti checklist terpenuhi dan hitung ulang independen (V1–V3) lulus.",
            "allowed_claim": "Estimasi terperiksa internal",
        },
        {
            "level": 2,
            "name": "Ditinjau sejawat",
            "badge": "Target",
            "requirement": "Tinjauan ahli independen (ISO/TS 14071) selesai dan seluruh temuan telah ditanggapi.",
            "allowed_claim": "Ditinjau sejawat",
        },
        {
            "level": 3,
            "name": "Diverifikasi pihak ketiga",
            "badge": "Klaim Publik",
            "requirement": "Verifikasi lembaga terakreditasi sesuai ISO 14064-3 dan ISO 14065.",
            "allowed_claim": "Klaim publik sebatas ruang lingkup verifikasi",
        },
    ],
}

_STANDARDS_MAP: list[dict[str, str]] = [
    {
        "code": "ISO 14067:2018",
        "layer": "Karbon",
        "status": "Utama",
        "role": "Kerangka utama penghitungan Carbon Footprint of Products (CFP) parsial cradle-to-customer dan pelaporan.",
    },
    {
        "code": "ISO 14040:2006 & ISO 14044:2006",
        "layer": "Karbon",
        "status": "Utama",
        "role": "Landasan prinsip LCA, penentuan unit fungsional, alokasi massa, dan tinjauan kritis.",
    },
    {
        "code": "GHG Protocol Product Standard (2011)",
        "layer": "Karbon",
        "status": "Pendukung",
        "role": "Panduan praktis inventarisasi produk, pelaporan perubahan penggunaan lahan terpisah, dan manajemen kualitas data.",
    },
    {
        "code": "IPCC 2019 Refinement Vol. 4 AFOLU",
        "layer": "Karbon",
        "status": "Pendukung",
        "role": "Sudah dipakai sebagai dasar faktor EF1 iklim basah untuk emisi langsung N₂O pupuk di lahan.",
    },
    {
        "code": "IPCC 2006 Guidelines Vol. 2",
        "layer": "Karbon",
        "status": "Pendukung",
        "role": "Sudah dipakai untuk faktor emisi pembakaran LPG dan Solar berbasis nilai kalor netto (NCV).",
    },
    {
        "code": "IPCC AR6 GWP 100 tahun",
        "layer": "Karbon",
        "status": "Pendukung",
        "role": "Nilai GWP100 terverifikasi: CH₄ biogenik/non-fosil = 27,0 dan CH₄ fosil = 29,8 (GHG Protocol Agu 2024; Tabel 7.15 AR6), serta N₂O = 273 (menunggu cek silang akhir ke IPCC AR6 WG1 Bab 7).",
    },
    {
        "code": "ISO 22005:2007",
        "layer": "Ketertelusuran",
        "status": "Utama",
        "role": "Prinsip desain dan implementasi sistem ketertelusuran satu langkah mundur dan maju pada rantai pangan & kopi.",
    },
    {
        "code": "GS1 Global Traceability Standard",
        "layer": "Ketertelusuran",
        "status": "Pendukung",
        "role": "Acuan struktur identifier unik (GTIN, GLN, nomor batch/lot) untuk kesiapan integrasi rantai pasok global.",
    },
    {
        "code": "GS1 EPCIS & CBV 2.0",
        "layer": "Ketertelusuran",
        "status": "Pendukung",
        "role": "EPCIS & CBV 2.0 (versi 2.0.1; CBV 2.0 = ISO/IEC 19988:2024; EPCIS 2.1 rencana akhir 2026) sebagai arah interoperabilitas pertukaran event ketertelusuran.",
    },
    {
        "code": "EUDR — Regulation (EU) 2023/1115",
        "layer": "Regulasi",
        "status": "Bersyarat",
        "role": "Wajib bila ekspor ke UE (geolokasi plot & bebas deforestasi 31 Des 2020); berlaku 30 Des 2026 (besar/menengah) & 30 Jun 2027 (mikro/kecil) sesuai Reg. (EU) 2025/2650.",
    },
    {
        "code": "ISO/TS 14071:2014",
        "layer": "Verifikasi",
        "status": "Utama",
        "role": "Pedoman proses tinjauan kritis dan kompetensi peninjau sejawat independen untuk mencapai Klaim Tingkat 2.",
    },
    {
        "code": "ISO 14064-3:2019 & ISO 14065",
        "layer": "Verifikasi",
        "status": "Bersyarat",
        "role": "Standar audit/verifikasi pernyataan GRK serta persyaratan lembaga validasi/verifikasi untuk Klaim Publik (Tingkat 3).",
    },
    {
        "code": "ISO 14025 & PCR",
        "layer": "Verifikasi",
        "status": "Opsional",
        "role": "Acuan deklarasi produk lingkungan Tipe III bila di masa depan membutuhkan perbandingan antar-produk melalui PCR kopi.",
    },
    {
        "code": "ISO 19011:2018",
        "layer": "Verifikasi",
        "status": "Pendukung",
        "role": "Pedoman pelaksanaan audit internal kepatuhan data dan kesiapan tinjauan sebelum masuk verifikasi eksternal.",
    },
    {
        "code": "JCGM 100:2008 (GUM)",
        "layer": "Pengukuran",
        "status": "Pendukung",
        "role": "Kerangka evaluasi dan perambatan ketidakpastian pengukuran data aktivitas yang dipakai pada uji Monte Carlo V7.",
    },
    {
        "code": "OIML R76 & Metrologi Legal RI",
        "layer": "Pengukuran",
        "status": "Pendukung",
        "role": "Persyaratan kalibrasi dan tera timbangan non-otomatis untuk bobot ceri, green bean, roasting, dan kemasan 200 g.",
    },
    {
        "code": "Standar Cupping SCA (Seri CVA 2024)",
        "layer": "Mutu",
        "status": "Pendukung",
        "role": "Seri CVA 2024 (SCA-102, SCA-103-2024 Descriptive, SCA-104) menggantikan protokol cupping 2004 untuk evaluasi mutu sensorik green bean (di luar karbon).",
    },
]

_COMPLIANCE_ITEMS: list[dict[str, Any]] = [
    {"no": 1, "category": "Karbon", "title": "Tujuan, pembaca & tingkat klaim dinyatakan jelas", "is_core": True, "status": "Sebagian", "note": "Tingkat klaim 0–3 terdokumentasi; sasaran pembaca komersial eksternal ditetapkan pada fase lanjutan."},
    {"no": 2, "category": "Karbon", "title": "Unit fungsional & penyebut intensitas konsisten", "is_core": True, "status": "Sebagian", "note": "Kemasan 200 g dan kg sangrai aktif; konversi setara green coffee I_GC dipakai pada benchmark V8."},
    {"no": 3, "category": "Karbon", "title": "Batas sistem & daftar pos termasuk/dikecualikan jelas", "is_core": True, "status": "Terpenuhi", "note": "Ruang lingkup cradle-to-customer 6 tahap serta pos dikecualikan terbuka di API & UI."},
    {"no": 4, "category": "Karbon", "title": "Kriteria cut-off (<1% item, maks 5% total) dinyatakan", "is_core": False, "status": "Terpenuhi", "note": "Ditetapkan dan ditampilkan resmi pada halaman Metodologi v1.1."},
    {"no": 5, "category": "Karbon", "title": "Emisi perubahan penggunaan lahan (LUC) dilaporkan", "is_core": False, "status": "Belum", "note": "Saat ini dikecualikan; membutuhkan data historis tutupan lahan plot untuk pelaporan terpisah."},
    {"no": 6, "category": "Karbon", "title": "Karbon biogenik & penyerapan dilaporkan terpisah", "is_core": False, "status": "Sebagian", "note": "Kebijakan pemisahan sudah dicatat pada batas sistem; kuantifikasi serapan pohon naungan belum dihitung."},
    {"no": 7, "category": "Karbon", "title": "Alokasi massa didokumentasikan sesuai hierarki ISO", "is_core": True, "status": "Sebagian", "note": "Alokasi hulu lot green bean berjalan; uji sensitivitas nilai ekonomi kulit ceri disiapkan di Fase 2."},
    {"no": 8, "category": "Karbon", "title": "Satu versi GWP dinyatakan & konsisten di seluruh FE", "is_core": True, "status": "Sebagian", "note": "IPCC AR6 GWP100 (N₂O = 273; CH₄ biogenik 27,0 / fosil 29,8) ditetapkan; cek akhir dokumen WG1 Bab 7 & harmonisasi FE pembakaran berlanjut di Fase 2."},
    {"no": 9, "category": "Karbon", "title": "Rumus dasar & contoh hitung transparan", "is_core": False, "status": "Terpenuhi", "note": "Rumus aktivitas × FE, contoh LPG, alokasi hulu, I_GC, N₂O Tier 1, dan ε terdokumentasi."},
    {"no": 10, "category": "Karbon", "title": "Register faktor emisi memuat sumber, tahun & status", "is_core": False, "status": "Terpenuhi", "note": "Seluruh 8 FE berstatus Bersumber lengkap dengan lingkup, versi GWP, tahun data, dan sumber terverifikasi."},
    {"no": 11, "category": "Karbon", "title": "FE berstatus Asumsi diganti dengan sumber terukur/resmi", "is_core": True, "status": "Terpenuhi", "note": "Seluruh 8 FE berstatus Bersumber (IPCC 2006/2019, UK DESNZ 2025, Fertilizers Europe/Yara 2025, Ditjen Gatrik ESDM 2020)."},
    {"no": 12, "category": "Karbon", "title": "Lingkup FE konsisten (pembakaran vs siklus hidup/WTT)", "is_core": False, "status": "Belum", "note": "Harmonisasi well-to-wheel / cradle-to-gate di seluruh FE dijadwalkan pada pembaruan lanjutan."},
    {"no": 13, "category": "Karbon", "title": "Sumber emisi kebun lengkap atau pengecualian tertulis", "is_core": False, "status": "Belum diketahui", "note": "Memerlukan verifikasi inventarisasi aktivitas kebun (pestisida, herbisida, pengapuran) di lapangan."},
    {"no": 14, "category": "Karbon", "title": "Data aktivitas primer disertai bukti terverifikasi", "is_core": True, "status": "Belum diketahui", "note": "Perlu lampiran bukti timbang, struk energi, dan surat jalan pada pencatatan mitra."},
    {"no": 15, "category": "Karbon", "title": "Analisis ketidakpastian kuantitatif CFP dilakukan", "is_core": True, "status": "Sebagian", "note": "Uji Monte Carlo V7 (1.000 iterasi, 8 FE Bersumber) selesai dijalankan lokal (median 479,6 g/kemasan; U_rel ±5,73%; CV 2,9%); 7 dari 8 rentang ketidakpastian masih usulan dan menunggu data primer lapangan."},
    {"no": 16, "category": "Karbon", "title": "Analisis sensitivitas kontributor utama terdokumentasi", "is_core": False, "status": "Sebagian", "note": "Uji What-If (V3) dan peringkat pemicu ketidakpastian Spearman² (V7: N_LAPANGAN 44,9%, TRUK 31,3%, N_PRODUKSI 9,0%) sudah dijalankan pada 8 FE Bersumber; uji sensitivitas kulit ceri & kesepakatan final rentang dilanjutkan."},
    {"no": 17, "category": "Karbon", "title": "Benchmark terhadap literatur kopi pasca-harmonisasi", "is_core": False, "status": "Sebagian", "note": "Uji V8 pada I_GC setara green coffee (median 1,967; P5–P95: 1,564–2,429 kg CO₂e/kg) selesai dibandingkan dengan Cirad (median 3,6) dan Cornelius dkk. 2024 (2,18 ± 2,04) dengan catatan batas sistem LUC/biogenik serta menunggu data primer lapangan."},
    {"no": 18, "category": "Karbon", "title": "Keterbatasan metodologi dinyatakan secara eksplisit", "is_core": False, "status": "Terpenuhi", "note": "Daftar keterbatasan batas sistem dan catatan ruang lingkup benchmark V8 tampil terbuka di Metodologi."},
    {"no": 19, "category": "Karbon", "title": "Asal data dilabeli per catatan (Terukur/Mitra/Estimasi/Simulasi)", "is_core": True, "status": "Belum diketahui", "note": "Klasifikasi label ditetapkan; penerapan penandaan per-record pada skema input disiapkan berikutnya."},
    {"no": 20, "category": "Ketertelusuran", "title": "ID lot & batch unik saling terhubung antar tahap", "is_core": True, "status": "Terpenuhi", "note": "Setiap FG batch terhubung unik ke batch roasting, lot green bean, dan catatan panen kebun."},
    {"no": 21, "category": "Ketertelusuran", "title": "Relasi kebun–lot–batch–pelanggan tertelusur penuh", "is_core": True, "status": "Sebagian", "note": "Grafik aliran massa dan rincian paspor terhubung; cakupan hingga penerima akhir B2B terus diperkuat."},
    {"no": 22, "category": "Ketertelusuran", "title": "Neraca massa per tahap diverifikasi otomatis", "is_core": True, "status": "Sebagian", "note": "Uji lokal V4 baseline lulus ε ≤ 5% pada ceri → green → roasting (maks 0,25%); selisih kemasan vs sangrai terpantau sebagai indikator informatif."},
    {"no": 23, "category": "Ketertelusuran", "title": "Prinsip satu langkah mundur & satu langkah maju tercatat", "is_core": False, "status": "Sebagian", "note": "Identitas pemasok hulu & tujuan distribusi tercatat; nomor kontak/dokumen serah-terima disempurnakan."},
    {"no": 24, "category": "Ketertelusuran", "title": "Geolokasi tingkat plot (titik/poligon kebun EUDR)", "is_core": False, "status": "Belum", "note": "Saat ini tersedia 36 koordinat tingkat desa; pemetaan poligon batas plot dijadwalkan di Fase 3."},
    {"no": 25, "category": "Ketertelusuran", "title": "Uji bebas deforestasi batas tanggal 31 Des 2020", "is_core": False, "status": "Belum", "note": "Bergantung pada kelengkapan poligon plot Fase 3 sebelum verifikasi spasial dilakukan."},
    {"no": 26, "category": "Ketertelusuran", "title": "Event rantai pasok & dukungan ekspor GS1 EPCIS 2.0", "is_core": False, "status": "Belum diketahui", "note": "Edisi target terverifikasi: EPCIS & CBV 2.0 (v2.0.1; ISO/IEC 19988:2024); pemetaan ekspor dievaluasi di Fase 3."},
    {"no": 27, "category": "Ketertelusuran", "title": "Penggunaan identifier standar GS1 (GTIN, GLN, Batch/Lot)", "is_core": False, "status": "Belum", "note": "Saat ini memakai penomoran internal FG-GYO / RPT / GRN; pemetaan kode GS1 direncanakan di Fase 3."},
    {"no": 28, "category": "Ketertelusuran", "title": "Jejak audit perubahan data historis (audit trail)", "is_core": False, "status": "Belum diketahui", "note": "Metadata created_by & created_at tercatat saat input; log revisi/penghapusan penuh disiapkan."},
    {"no": 29, "category": "Ketertelusuran", "title": "Aturan audit kualitas data otomatis (R1–R8) aktif", "is_core": False, "status": "Terpenuhi", "note": "Delapan aturan audit berjalan otomatis setiap pemuatan data dan penambahan batch baru."},
    {"no": 30, "category": "Ketertelusuran", "title": "Uji simulasi penarikan kembali (recall) terdokumentasi", "is_core": False, "status": "Belum", "note": "Target waktu penelusuran ≤1 jam dijadwalkan pada Fase 3."},
    {"no": 31, "category": "Verifikasi & Tata Kelola", "title": "Hitung ulang independen di luar sistem utama", "is_core": True, "status": "Belum", "note": "Rencana uji V1 oleh evaluator eksternal menggunakan lembar kerja independen belum dijalankan."},
    {"no": 32, "category": "Verifikasi & Tata Kelola", "title": "Pengujian perangkat lunak /api/simulate & hitung ulang", "is_core": False, "status": "Terpenuhi", "note": "Uji V2, V3, dan suite integrasi test_backend.py lulus."},
    {"no": 33, "category": "Verifikasi & Tata Kelola", "title": "Tinjauan sejawat ahli independen (ISO/TS 14071)", "is_core": False, "status": "Belum", "note": "Dijadwalkan pada Fase 4 setelah Gerbang A–C terpenuhi untuk mencapai Klaim Tingkat 2."},
    {"no": 34, "category": "Verifikasi & Tata Kelola", "title": "Pernyataan kesesuaian ISO 14067 di halaman Metodologi", "is_core": False, "status": "Terpenuhi", "note": "36 item checklist beserta ringkasan status ditampilkan transparan pada tab Checklist & Mutu."},
    {"no": 35, "category": "Verifikasi & Tata Kelola", "title": "Kontrol versi faktor emisi dan metode penetapan standar", "is_core": False, "status": "Sebagian", "note": "Versi metode v1.1 (1 Des 2026) & versi FE aktif; riwayat rilis FE otomatis antar-periode disempurnakan."},
    {"no": 36, "category": "Verifikasi & Tata Kelola", "title": "Kontrol akses berbasis peran (RBAC 3 peran) aktif", "is_core": False, "status": "Terpenuhi", "note": "Pemisahan akses company, operator (petani), field_admin (admin), serta paspor QR publik berjalan."},
]

_VALIDATION_PLAN: list[dict[str, str]] = [
    {"code": "V1", "name": "Hitung ulang independen manual", "procedure": "Pilih 3 batch acak dan hitung ulang 12 komponen emisi menggunakan lembar kerja independen dari data aktivitas & FE.", "pass_criteria": "Selisih total & per kemasan ≤ 0,1%.", "evidence": "Lembar kerja verifikasi V1 & log perbandingan.", "execution_status": "Terjadwal"},
    {"code": "V2", "name": "Rekonsiliasi Total", "procedure": "Verifikasi jumlah 12 komponen = 6 tahap = total batch serta konsistensi total agregat Beranda dan paritas mesin hitung produksi.", "pass_criteria": "Selisih antar-penjumlahan ≤ 10⁻⁶ kg CO₂e dan status audit 100% identik.", "evidence": "Hasil uji_validasi.py (selisih maks 1,42×10⁻¹⁴ kg; agregat 0,0) & test_backend.py.", "execution_status": "Lulus (lokal)"},
    {"code": "V3", "name": "Uji Perangkat Lunak & Slider What-If", "procedure": "Uji pengali 0, pengali 1, dan skenario slider Pupuk N, Listrik, Kemasan, serta LPG (0% → maks → 0%) pada mesin hitung & /api/simulate.", "pass_criteria": "Pengali 0 = nol, pengali 1 = dasar, dan penurunan skenario sesuai kontribusi teoretis.", "evidence": "Log uji_validasi.py V3 (selisih 0,0) & test_backend.py.", "execution_status": "Lulus (lokal)"},
    {"code": "V4", "name": "Neraca Massa per Tahap ε ≤ 5%", "procedure": "Evaluasi galat massa ε = |Σm_out − k·Σm_in| / (k·Σm_in) dari ceri → green bean → roasting & pantau kemasan 200 g vs sangrai.", "pass_criteria": "Seluruh lot memenuhi ε ≤ 5% pada konversi utama & audit R1–R4.", "evidence": "Hasil uji_validasi.py V4 (e1 maks 0,25%; e2 0,0%; e3 maks 0,11%).", "execution_status": "Lulus (baseline)"},
    {"code": "V5", "name": "Cek silang akhir N₂O AR6 & harmonisasi WTT", "procedure": "Cek silang langsung N₂O = 273 di IPCC AR6 WG1 Bab 7 serta dokumentasi opsi WTT pada faktor emisi pembakaran/transportasi.", "pass_criteria": "Seluruh referensi GWP & lingkup terverifikasi ke sumber primer AR6.", "evidence": "Catatan cek akhir Bab 7 AR6 & lampiran lingkup WTT.", "execution_status": "Terjadwal"},
    {"code": "V6", "name": "Pemeriksaan kelengkapan ID 6 tahap & penyebut unit", "procedure": "Periksa kelengkapan relasi panen–green–roasting–kemasan serta rekonsiliasi penyebut kg sangrai vs kemasan × 0,2 kg.", "pass_criteria": "Cakupan rantai lengkap ≥ 98% & deviasi penyebut teridentifikasi.", "evidence": "Ringkasan integritas state & laporan rekonsiliasi penyebut.", "execution_status": "Terjadwal"},
    {"code": "V7", "name": "Ketidakpastian Monte Carlo", "procedure": "Jalankan simulasi Monte Carlo (1.000 iterasi, aktivitas ±5%, seed 42) di atas 8 FE Bersumber serta analisis pemicu Spearman².", "pass_criteria": "CI 95%, U_rel (target ±30%), CV, dan kontributor ketidakpastian utama terdokumentasi.", "evidence": "Hasil mc_v7.py (median 479,6 g/kemasan; U_rel ±5,73%; CV 2,9%).", "execution_status": "Selesai (baseline)"},
    {"code": "V8", "name": "Benchmark Literatur", "procedure": "Bandingkan intensitas setara green coffee (I_GC = I_sangrai × y_sangrai) terhadap Cirad (Des 2023) & Cornelius dkk. (2024).", "pass_criteria": "Hasil berada dalam kisaran literatur dengan catatan batas sistem LUC & karbon biogenik.", "evidence": "I_GC median 1,967 kg CO₂e/kg vs Cirad (3,6; 0,15–14,5) & Cornelius dkk. (2,18 ± 2,04).", "execution_status": "Selesai (baseline)"},
    {"code": "V9", "name": "Verifikasi kalibrasi alat ukur & simulasi recall", "procedure": "Periksa sertifikat tera timbangan (OIML R76), meteran energi, dan uji telusur QR mundur–maju hingga lot kebun.", "pass_criteria": "Alat ukur utama terkalibrasi & waktu penelusuran lengkap ≤ 1 jam.", "evidence": "Salinan sertifikat tera & berita acara latihan recall.", "execution_status": "Terjadwal"},
    {"code": "V10", "name": "Pemetaan poligon plot & uji bebas deforestasi", "procedure": "Kumpulkan koordinat/poligon kebun mitra dan lakukan uji potong spasial terhadap batas tanggal 31 Des 2020 (EUDR).", "pass_criteria": "100% plot tergeolokasi tingkat poligon & bebas deforestasi.", "evidence": "Layer poligon GeoJSON & laporan verifikasi spasial Fase 3.", "execution_status": "Terjadwal"},
    {"code": "V11", "name": "Uji silang bukti primer mitra rantai", "procedure": "Cocokkan sampel acak data aktivitas yang diinput operator dengan struk LPG, tagihan kWh, dan nota pengiriman.", "pass_criteria": "100% sampel sesuai dokumen sumber & berlabel asal data.", "evidence": "Sampel bukti transaksi terlampir.", "execution_status": "Terjadwal"},
    {"code": "V12", "name": "Tinjauan sejawat & verifikasi eksternal", "procedure": "Serahkan paket Metodologi, Register FE, dan hasil V1–V11 ke peninjau independen sesuai ISO/TS 14071 / ISO 14064-3.", "pass_criteria": "Seluruh temuan kritis ditutup; pernyataan tinjauan terbit.", "evidence": "Laporan Critical Review / Sertifikat Verifikasi.", "execution_status": "Terjadwal"},
]

_ROADMAP_PHASES: list[dict[str, Any]] = [
    {
        "phase": 1,
        "name": "Fase 1 — Perapian Dasar & Penetapan Standar",
        "status": "Berjalan",
        "focus": "Penetapan CFP parsial, pembaruan 8 FE ke status Bersumber, 36 item checklist, dan eksekusi awal uji V2–V4, V7, V8.",
        "gate": "Gerbang A — Kesiapan Klaim Tingkat 1",
        "gate_criteria": "Seluruh item inti dokumentasi terpenuhi dan uji hitung ulang V1–V3 lulus.",
    },
    {
        "phase": 2,
        "name": "Fase 2 — Penguatan Data Primer & Ketidakpastian",
        "status": "Berikutnya",
        "focus": "Pengumpulan data primer mitra terukur, cek akhir N₂O WG1 Bab 7, harmonisasi lingkup WTT, serta kesepakatan final rentang Monte Carlo.",
        "gate": "Gerbang B — Data Siap",
        "gate_criteria": "Data primer mitra terverifikasi, ketidakpastian ±30% tervalidasi, dan penandaan asal data aktif.",
    },
    {
        "phase": 3,
        "name": "Fase 3 — Ketertelusuran Lanjut & Geolokasi",
        "status": "Direncanakan",
        "focus": "Pengumpulan poligon plot EUDR, uji deforestasi 31 Des 2020, implementasi GS1/EPCIS 2.0, dan simulasi recall ≤1 jam.",
        "gate": "Gerbang C — Rantai Siap",
        "gate_criteria": "100% plot tergeolokasi, galat neraca massa ε ≤ 5%, dan uji recall V9 lulus.",
    },
    {
        "phase": 4,
        "name": "Fase 4 — Tinjauan Sejawat & Verifikasi Eksternal",
        "status": "Direncanakan",
        "focus": "Pelaksanaan tinjauan ahli independen (ISO/TS 14071) serta kesiapan audit lembaga terakreditasi (ISO 14064-3).",
        "gate": "Pencapaian Klaim Tingkat 2–3",
        "gate_criteria": "Laporan tinjauan sejawat (Tingkat 2) atau sertifikat verifikasi eksternal (Tingkat 3) terbit.",
    },
]

_VERIFIED_REFERENCES: list[dict[str, str]] = [
    {
        "item": "GWP CH₄ (IPCC AR6 GWP100)",
        "result": "CH₄ biogenik/non-fosil 27,0; CH₄ fosil 29,8",
        "source": "GHG Protocol (Agu 2024); Tabel 7.15 AR6",
        "url": "",
        "status": "Terverifikasi",
    },
    {
        "item": "Standar Cupping SCA",
        "result": "Seri CVA 2024 (SCA-102, SCA-103-2024 Descriptive, SCA-104) menggantikan protokol 2004",
        "source": "SCA (sca.coffee); SCA-103-2024 (Nov 2024)",
        "url": "https://sca.coffee",
        "status": "Terverifikasi",
    },
    {
        "item": "Benchmark Literatur Cirad (V8)",
        "result": "Median 3,6 kg CO₂e/kg kopi hijau (34 studi; rentang 0,15–14,5)",
        "source": "Cirad, Review on Green Coffee Carbon Footprint (Des 2023)",
        "url": "",
        "status": "Terverifikasi",
    },
    {
        "item": "Benchmark Meta-Analisis (V8)",
        "result": "Median 2,18 ± 2,04 kg CO₂e/kg biji hijau",
        "source": "Cornelius dkk. 2024 (Environ. Rev. 2025)",
        "url": "",
        "status": "Terverifikasi",
    },
    {
        "item": "Edisi GS1 EPCIS / CBV",
        "result": "EPCIS & CBV 2.0 (v2.0.1); CBV 2.0 = ISO/IEC 19988:2024; EPCIS 2.1 rencana akhir 2026",
        "source": "GS1 (ref.gs1.org) & ISO 19988:2024",
        "url": "https://www.iso.org/standard/85558.html",
        "status": "Terverifikasi (sebagian)",
    },
    {
        "item": "FE Listrik Sistem Sumatera",
        "result": "0,832 kg CO₂e/kWh (Ex-Post 2020); pembanding DRAM SRN-PPI KLHK 2019 = 0,94",
        "source": "Ditjen Gatrik ESDM 2020 & SRN-PPI KLHK",
        "url": "https://asset.srnmenlh.id/srn-menlhk/files/666480a5-7c92-4502-ae4e-82d12454752d.pdf",
        "status": "Terverifikasi (sekunder 2020)",
    },
    {
        "item": "GWP N₂O (IPCC AR6)",
        "result": "273 (GWP100)",
        "source": "Menunggu cek silang akhir ke IPCC AR6 WG1 Bab 7",
        "url": "",
        "status": "Perlu cek ulang",
    },
]

_VALIDATION_RESULTS: dict[str, Any] = {
    "executed_at": "1 Desember 2026",
    "scope_note": (
        "Dijalankan pada mesin hitung produksi (12 komponen, seluruh 8 FE berstatus Bersumber). "
        "Rentang ketidakpastian V7 berstatus usulan kecuali N_LAPANGAN "
        "(bersumber EF1 0,016; CI 95% 0,013–0,019)."
    ),
    "benchmark_boundary_note": (
        "Batas sistem dashboard saat ini belum mencakup perubahan penggunaan lahan (LUC) "
        "dan penyerapan karbon biogenik sehingga perbandingan V8 dibaca dengan catatan batas."
    ),
    "tests_summary": [
        {
            "code": "V2",
            "name": "Rekonsiliasi Total",
            "status": "Lulus",
            "summary": "Jumlah 12 komponen = 6 tahap = total batch (selisih maks 1,42×10⁻¹⁴ kg CO₂e) dan total agregat Beranda 9.975,37 kg CO₂e (227 batch valid) konsisten (selisih 0,0 kg).",
        },
        {
            "code": "V3",
            "name": "Uji Perangkat Lunak & Slider What-If",
            "status": "Lulus",
            "summary": "Pengali 0 menghasilkan 0,0 kg, pengali 1 sama dengan dasar (selisih 0,0), dan slider Pupuk 100% (-3.869,5 kg), Listrik 100% (-946,5 kg), Kemasan 50% (-646,8 kg), serta LPG 50% (-448,4 kg) sesuai kontribusi teoretis.",
        },
        {
            "code": "V4",
            "name": "Neraca Massa per Tahap ε ≤ 5%",
            "status": "Lulus (baseline)",
            "summary": "Seluruh 36 lot green bean dan 423 batch roasting memenuhi galat ≤ 5% (ceri→green maks 0,25%; muatan→lot 0,0%; susut roasting maks 0,11%). Selisih kemasan 200 g vs berat sangrai (-5,76% s.d. +19,76%) dicatat sebagai indikator informatif.",
        },
        {
            "code": "V7",
            "name": "Ketidakpastian Monte Carlo",
            "status": "Selesai (baseline)",
            "summary": "1.000 iterasi (aktivitas ±5%, seed 42, 8 FE Bersumber): median 479,6 g CO₂e/kemasan (CI 95%: 452,84–507,80 g; U_rel ±5,73%; CV 2,9%).",
        },
        {
            "code": "V8",
            "name": "Benchmark Literatur",
            "status": "Terverifikasi (dengan catatan batas)",
            "summary": "Intensitas setara green coffee I_GC (median 1,967 kg CO₂e/kg; P5–P95: 1,564–2,429; rata-rata y_sangrai 0,8553) konsisten terhadap Cirad (median 3,6; rentang 0,15–14,5 kg CO₂e/kg) dan Cornelius dkk. 2024 (2,18 ± 2,04 kg CO₂e/kg); batas sistem dashboard belum mencakup LUC & penyerapan karbon.",
        },
    ],
    "monte_carlo_v7": {
        "iterations": 1000,
        "activity_uncertainty_pct": 5.0,
        "batches_evaluated": 227,
        "runtime_sec": 28.0,
        "cv_pct": 2.9,
        "u_rel_pct": 5.73,
        "metrics": {
            "total_kgCO2e": {
                "label": "Total (kg CO₂e)",
                "unit": "kg CO₂e",
                "base": 9975.37,
                "median": 9998.17,
                "p5_p95": [9518.78, 10504.91],
                "ci95": [9440.37, 10586.08],
            },
            "per_kg_sangrai": {
                "label": "Per kg sangrai",
                "unit": "kg CO₂e/kg",
                "base": 2.331,
                "median": 2.336,
                "p5_p95": [2.224, 2.454],
                "ci95": [2.206, 2.473],
            },
            "g_per_kemasan": {
                "label": "Per kemasan 200 g",
                "unit": "g CO₂e/kemasan",
                "base": 478.5,
                "median": 479.6,
                "p5_p95": [456.6, 503.91],
                "ci95": [452.84, 507.8],
            },
        },
        "uncertainty_drivers": [
            {"label": "FE N_LAPANGAN", "share_pct": 44.9, "category": "Faktor [Bersumber]"},
            {"label": "FE TRUK", "share_pct": 31.3, "category": "Faktor [Bersumber]"},
            {"label": "FE N_PRODUKSI", "share_pct": 9.0, "category": "Faktor [Bersumber]"},
            {"label": "FE LISTRIK", "share_pct": 4.6, "category": "Faktor [Bersumber]"},
            {"label": "FE FILM", "share_pct": 2.2, "category": "Faktor [Bersumber]"},
            {"label": "Aktivitas Pupuk: N₂O di lahan", "share_pct": 1.8, "category": "Aktivitas"},
            {"label": "FE LPG", "share_pct": 1.5, "category": "Faktor [Bersumber]"},
            {"label": "Aktivitas Distribusi truk", "share_pct": 1.4, "category": "Aktivitas"},
        ],
    },
}


def _read_secret(key: str) -> str | None:
    """Baca konfigurasi dari .streamlit/secrets.toml atau environment variable."""
    secrets_path = ROOT_DIR / ".streamlit" / "secrets.toml"
    if secrets_path.is_file():
        try:
            with secrets_path.open("rb") as f:
                secrets = tomllib.load(f)
            if key in secrets and secrets[key]:
                return str(secrets[key])
            for k, v in secrets.items():
                if k.lower() == key.lower() and v:
                    return str(v)
        except Exception:
            pass
    return os.environ.get(key) or os.environ.get(key.upper()) or os.environ.get(key.lower())


def sanitize(obj: Any) -> Any:
    """Konversi rekursif nilai NaN/Inf, tipe NumPy/Pandas, dan tanggal agar aman diserialisasi JSON."""
    if obj is None:
        return None
    if isinstance(obj, bool):
        return obj
    if isinstance(obj, (int, str)):
        return obj
    if isinstance(obj, float):
        return None if (math.isnan(obj) or math.isinf(obj)) else obj
    if isinstance(obj, (pd.Timestamp, datetime, date)):
        return obj.isoformat()
    if hasattr(obj, "item") and callable(obj.item):
        return sanitize(obj.item())
    if isinstance(obj, dict):
        return {str(k): sanitize(v) for k, v in obj.items()}
    if isinstance(obj, (list, tuple)):
        return [sanitize(v) for v in obj]
    try:
        if pd.isna(obj):
            return None
    except Exception:
        pass
    return obj


class AgroTraceService:
    """Mengelola cache data paspor, perhitungan ulang karbon, audit, dan ekspor CSV."""

    def __init__(self, ttl_seconds: int = 300) -> None:
        self.ttl_seconds = ttl_seconds
        self._lock = threading.RLock()
        self._loaded_at: float = 0.0
        self._cached_at_iso: str = ""
        self._state: dict[str, Any] | None = None
        self._local_added: dict[str, dict[str, Any]] = {}
        self._local_deleted: set[str] = set()
        self._load_local_custom_sidecar()

    def _load_local_custom_sidecar(self) -> None:
        if CUSTOM_BATCHES_FILE.is_file():
            try:
                with CUSTOM_BATCHES_FILE.open("r", encoding="utf-8") as f:
                    items = json.load(f)
                if isinstance(items, list):
                    for item in items:
                        if isinstance(item, dict) and item.get("fg_id"):
                            self._local_added[str(item["fg_id"])] = item
            except Exception:
                pass

    def _persist_local_custom(self) -> None:
        if os.environ.get("VERCEL"):
            return
        try:
            with CUSTOM_BATCHES_FILE.open("w", encoding="utf-8") as f:
                json.dump(list(self._local_added.values()), f, ensure_ascii=False, indent=1)
        except OSError:
            pass

    def _load_local(self) -> tuple[list[dict[str, Any]], pd.DataFrame]:
        fcsv = pd.read_csv(DATA_DIR / "faktor_emisi.csv")
        with (DATA_DIR / "paspor.json").open("r", encoding="utf-8") as f:
            raw_data = json.load(f)
        merged = [
            d
            for d in raw_data
            if d.get("fg_id") not in self._local_deleted and d.get("fg_id") not in self._local_added
        ]
        merged.extend(copy.deepcopy(list(self._local_added.values())))
        return merged, fcsv

    def _load_from_source(self) -> tuple[list[dict[str, Any]], pd.DataFrame, str, str]:
        fcsv = pd.read_csv(DATA_DIR / "faktor_emisi.csv")
        uri = _read_secret("mongo_uri")
        if uri:
            try:
                from pymongo import MongoClient

                client = MongoClient(uri, serverSelectionTimeoutMS=5000)
                db = client["agrotrace_kopi"]
                data = list(db["paspor"].find({}, {"_id": 0}))
                fk = list(db["faktor_emisi"].find({}, {"_id": 0}))
                if data:
                    fdf = pd.DataFrame(fk) if fk else fcsv
                    return data, fdf, "mongodb", "MongoDB Atlas"
                raw_data, local_fcsv = self._load_local()
                return (
                    raw_data,
                    local_fcsv,
                    "local_fallback",
                    "berkas lokal data/ (koleksi paspor MongoDB kosong)",
                )
            except Exception as exc:
                raw_data, local_fcsv = self._load_local()
                return (
                    raw_data,
                    local_fcsv,
                    "local_fallback",
                    f"berkas lokal data/ (fallback otomatis: {type(exc).__name__})",
                )
        raw_data, local_fcsv = self._load_local()
        return (
            raw_data,
            local_fcsv,
            "local",
            "berkas lokal data/ (mode demo, belum terhubung MongoDB)",
        )

    def _build_state(self) -> dict[str, Any]:
        raw_data, fdf, source_mode, source_label = self._load_from_source()
        data = copy.deepcopy(raw_data)
        F = dict(zip(fdf["kode"], fdf["nilai"].astype(float)))

        for d in data:
            d["audit"] = audit(d, F)
            d["status_audit"] = "Lulus" if all(a["lulus"] for a in d["audit"]) else "Perlu ditinjau"

        rows = []
        for d in data:
            k = hitung_karbon(d, F)
            d["_k"] = k
            rows.append(
                {
                    "fg_id": d["fg_id"],
                    "tgl": pd.to_datetime(d["tgl_kemas"]),
                    "kemasan": int(d["jumlah_kemasan"]),
                    "total": k["total"],
                    "per_kg": k["per_kg"],
                    "g_kemasan": k["g_per_kemasan"],
                    "tujuan": d["tujuan_distribusi"],
                    "green": d["green"]["green_id"],
                    "cupping": d["green"]["skor_cupping"],
                    **{f"t{i}": v for i, v in enumerate(k["tahap"])},
                }
            )

        S = pd.DataFrame(rows).sort_values("fg_id").reset_index(drop=True)
        status_map = {d["fg_id"]: d["status_audit"] for d in data}
        S["status"] = S["fg_id"].map(status_map)

        try:
            S["kategori"] = pd.qcut(S["per_kg"], 3, labels=["Rendah", "Sedang", "Tinggi"]).astype(str)
        except Exception:
            S["kategori"] = "Sedang"

        lo, hi = RENTANG_INTENSITAS
        S["valid"] = S["per_kg"].between(lo, hi)
        SV = S[S["valid"]].copy()
        valid_ids = set(SV["fg_id"])
        DV = [d for d in data if d["fg_id"] in valid_ids]
        POR = {d["fg_id"]: d for d in data}

        return {
            "data": data,
            "fdf": fdf,
            "F": F,
            "S": S,
            "SV": SV,
            "DV": DV,
            "POR": POR,
            "source_mode": source_mode,
            "source_label": source_label,
        }

    def _ensure_state(self, force_refresh: bool = False) -> dict[str, Any]:
        with self._lock:
            now = time.monotonic()
            if (
                force_refresh
                or self._state is None
                or (now - self._loaded_at) >= self.ttl_seconds
            ):
                self._state = self._build_state()
                self._loaded_at = now
                self._cached_at_iso = datetime.now(timezone.utc).isoformat()
            return self._state

    def refresh(self) -> dict[str, Any]:
        self._ensure_state(force_refresh=True)
        return self.get_health()

    def get_health(self) -> dict[str, Any]:
        st = self._ensure_state()
        return sanitize(
            {
                "status": "ok",
                "source_mode": st["source_mode"],
                "source_label": st["source_label"],
                "total_batches": len(st["S"]),
                "valid_batches": len(st["SV"]),
                "cached_at": self._cached_at_iso,
            }
        )

    def get_overview(self) -> dict[str, Any]:
        st = self._ensure_state()
        data, S, SV, F = st["data"], st["S"], st["SV"], st["F"]
        lo, hi = RENTANG_INTENSITAS

        tot = [float(SV[f"t{i}"].sum()) for i in range(6)]
        tot_sum = sum(tot) or 1.0
        stages = [
            {
                "index": i,
                "name": TAHAP[i],
                "total_kg_co2e": round(tot[i], 3),
                "share_pct": round(tot[i] / tot_sum * 100.0, 2),
            }
            for i in range(6)
        ]
        top_stage = max(stages, key=lambda x: x["total_kg_co2e"])

        # Agregasi bulanan berdasarkan tgl_kemas untuk batch valid
        sv_m = SV.copy()
        sv_m["bulan"] = sv_m["tgl"].dt.strftime("%Y-%m")
        m_df = sv_m.groupby("bulan", sort=True)[[f"t{i}" for i in range(6)]].sum().reset_index()
        monthly = []
        for _, row in m_df.iterrows():
            st_vals = [round(float(row[f"t{i}"]), 3) for i in range(6)]
            monthly.append(
                {
                    "bulan": row["bulan"],
                    "total_kg_co2e": round(sum(st_vals), 3),
                    "stages": st_vals,
                    **{f"t{i}": st_vals[i] for i in range(6)},
                }
            )

        # Aliran massa Sankey (sama persis dengan app.py)
        cher = sum({h["harvest_id"]: h["berat_ceri_kg"] for d in data for h in d["panen"]}.values())
        gl = {d["green"]["green_id"]: d["green"]["berat_green_kg"] for d in data}
        rr = {r["roast_id"]: r for d in data for r in d["roasting"]}
        green = sum(gl.values())
        used = sum(r["muatan_green_kg"] for r in rr.values())
        out = sum(r["berat_sangrai_kg"] for r in rr.values())
        packed = min(out, float(S["kemasan"].sum()) * 0.2)
        lab = [
            "Ceri panen",
            "Green bean",
            "Susut pengolahan",
            "Disangrai",
            "Stok green tersisa",
            "Kopi sangrai",
            "Susut roasting",
            "Dikemas",
            "Belum dikemas",
        ]
        src = [0, 0, 1, 1, 3, 3, 5, 5]
        dst = [1, 2, 3, 4, 5, 6, 7, 8]
        val = [
            green,
            max(cher - green, 0.0),
            used,
            max(green - used, 0.0),
            out,
            max(used - out, 0.0),
            packed,
            max(out - packed, 0.0),
        ]
        sankey = {
            "nodes": [{"id": idx, "name": name} for idx, name in enumerate(lab)],
            "links": [
                {
                    "source": s,
                    "target": t,
                    "source_name": lab[s],
                    "target_name": lab[t],
                    "value": round(float(v), 2),
                }
                for s, t, v in zip(src, dst, val)
            ],
            "totals": {
                "ceri_kg": round(float(cher), 2),
                "green_kg": round(float(green), 2),
                "disangrai_kg": round(float(used), 2),
                "kopi_sangrai_kg": round(float(out), 2),
                "dikemas_kg": round(float(packed), 2),
            },
        }

        # Agregasi kebun asal (deduplikasi harvest_id)
        fr: dict[str, dict[str, Any]] = {}
        for d in data:
            for h in d["panen"]:
                e = (h.get("pupuk_n_kg") or 0.0) * (F["N_PRODUKSI"] + F["N_LAPANGAN"]) + (
                    h.get("solar_angkut_liter") or 0.0
                ) * F["SOLAR"]
                fr[h["harvest_id"]] = {
                    "farm_id": h["farm_id"],
                    "petani": h["petani"],
                    "desa": h["desa"],
                    "kabupaten": h["kabupaten"],
                    "lat": h["lat"],
                    "lon": h["lon"],
                    "praktik_budidaya": h["praktik_budidaya"],
                    "berat_ceri_kg": h["berat_ceri_kg"],
                    "emisi_budidaya_kg": e,
                }
        ldf = (
            pd.DataFrame(fr.values())
            .groupby(["farm_id", "petani", "desa", "kabupaten", "lat", "lon", "praktik_budidaya"], as_index=False)
            .sum(numeric_only=True)
        )
        ldf["kg_co2e_per_kg_ceri"] = ldf["emisi_budidaya_kg"] / ldf["berat_ceri_kg"]
        farms = [
            {
                "farm_id": r["farm_id"],
                "petani": r["petani"],
                "desa": r["desa"],
                "kabupaten": r["kabupaten"],
                "lat": round(float(r["lat"]), 4),
                "lon": round(float(r["lon"]), 4),
                "praktik_budidaya": r["praktik_budidaya"],
                "berat_ceri_kg": round(float(r["berat_ceri_kg"]), 1),
                "emisi_budidaya_kg": round(float(r["emisi_budidaya_kg"]), 3),
                "kg_co2e_per_kg_ceri": round(float(r["kg_co2e_per_kg_ceri"]), 4),
            }
            for _, r in ldf.sort_values("farm_id").iterrows()
        ]

        total_batches = int(len(S))
        pass_count = int((S["status"] == "Lulus").sum())
        review_count = int((S["status"] != "Lulus").sum())
        total_packages = int(S["kemasan"].sum())
        total_em_kg = float(SV["total"].sum())

        return sanitize(
            {
                "source_mode": st["source_mode"],
                "source_label": st["source_label"],
                "catatan": CATATAN,
                "rentang_intensitas": [lo, hi],
                "kpi": {
                    "total_batches": total_batches,
                    "unique_green_lots": int(S["green"].nunique()),
                    "total_packages": total_packages,
                    "total_coffee_ton": round(total_packages * 0.2 / 1000.0, 3),
                    "valid_batches_count": int(len(SV)),
                    "excluded_batches_count": int(len(S) - len(SV)),
                    "total_emission_kg": round(total_em_kg, 2),
                    "total_emission_ton": round(total_em_kg / 1000.0, 3),
                    "avg_g_per_package": round(float(SV["g_kemasan"].mean()), 1) if len(SV) else 0.0,
                    "avg_kg_co2e_per_kg_roast": round(float(SV["per_kg"].mean()), 3) if len(SV) else 0.0,
                    "audit_pass_count": pass_count,
                    "audit_review_count": review_count,
                    "audit_pass_rate_pct": round(pass_count / total_batches * 100.0, 1) if total_batches else 0.0,
                },
                "stages": stages,
                "top_stage": top_stage,
                "monthly": monthly,
                "sankey": sankey,
                "farms": farms,
            }
        )

    def get_batches(
        self,
        tujuan: str | None = None,
        status: str | None = None,
        search: str | None = None,
        custom_only: bool = False,
    ) -> dict[str, Any]:
        st = self._ensure_state()
        S, POR = st["S"], st["POR"]
        destinations = sorted(S["tujuan"].unique().tolist())

        filtered = S
        if tujuan and tujuan != "Semua":
            filtered = filtered[filtered["tujuan"] == tujuan]
        if status and status != "Semua":
            filtered = filtered[filtered["status"] == status]
        if search and search.strip():
            q = search.strip().lower()
            mask = (
                filtered["fg_id"].str.lower().str.contains(q, regex=False)
                | filtered["green"].str.lower().str.contains(q, regex=False)
                | filtered["tujuan"].str.lower().str.contains(q, regex=False)
            )
            filtered = filtered[mask]

        items = []
        for _, row in filtered.iterrows():
            doc = POR[row["fg_id"]]
            is_cust = bool(doc.get("is_custom", False))
            if custom_only and not is_cust:
                continue
            items.append(
                {
                    "fg_id": row["fg_id"],
                    "produk": doc["produk"],
                    "tgl_kemas": doc["tgl_kemas"],
                    "tgl_kirim": doc["tgl_kirim"],
                    "tujuan_distribusi": row["tujuan"],
                    "jumlah_kemasan": int(row["kemasan"]),
                    "green_id": row["green"],
                    "skor_cupping": float(row["cupping"]),
                    "total_kg_co2e": round(float(row["total"]), 3),
                    "per_kg": round(float(row["per_kg"]), 3) if row["per_kg"] is not None else None,
                    "g_per_kemasan": round(float(row["g_kemasan"]), 1) if row["g_kemasan"] is not None else None,
                    "kategori": row["kategori"],
                    "status_audit": row["status"],
                    "valid": bool(row["valid"]),
                    "is_custom": is_cust,
                    "created_by": doc.get("created_by"),
                    "created_at": doc.get("created_at"),
                }
            )

        return sanitize(
            {
                "total": int(len(S)),
                "filtered_count": len(items),
                "destinations": destinations,
                "items": items,
            }
        )

    def get_batch_detail(self, fg_id: str) -> dict[str, Any] | None:
        st = self._ensure_state()
        POR, S, SV = st["POR"], st["S"], st["SV"]
        P = POR.get(fg_id)
        if P is None:
            return None

        K = P["_k"]
        g = P["green"]
        rs = P["roasting"]
        hs = P["panen"]
        row = S[S["fg_id"] == fg_id].iloc[0]

        base = (_read_secret("BASE_URL") or "").strip().rstrip("/")
        qr_payload = f"{base}?batch={fg_id}" if base else f"AGROTRACE|{fg_id}"

        petani_list = sorted({h["petani"] for h in hs})
        kabupaten_list = sorted({h["kabupaten"] for h in hs})
        jemur_vals = [h["lama_jemur_hari"] for h in hs if h.get("lama_jemur_hari") is not None]
        avg_lama_jemur = sum(jemur_vals) / len(jemur_vals) if jemur_vals else None

        total_kg = K["total"] or 0.0
        tahap_detail = []
        waterfall = []
        running = 0.0
        for i in range(6):
            t_val = float(K["tahap"][i])
            comps = [
                {
                    "key": c,
                    "label": LABEL[c],
                    "kg_co2e": round(float(K["komponen"][c]), 3),
                }
                for c in TAHAP_KOMPONEN[i]
            ]
            tahap_detail.append(
                {
                    "index": i,
                    "name": TAHAP[i],
                    "total_kg_co2e": round(t_val, 3),
                    "share_pct": round(t_val / total_kg * 100.0, 2) if total_kg else 0.0,
                    "components": comps,
                }
            )
            start = running
            running += t_val
            waterfall.append(
                {
                    "type": "relative",
                    "label": TAHAP[i],
                    "value": round(t_val, 3),
                    "start": round(start, 3),
                    "end": round(running, 3),
                }
            )
        waterfall.append(
            {
                "type": "total",
                "label": "Total",
                "value": round(float(total_kg), 3),
                "start": 0.0,
                "end": round(float(total_kg), 3),
            }
        )

        pascapanen_rows = [
            {
                "harvest_id": h.get("harvest_id"),
                "metode_jemur": h.get("metode_jemur"),
                "tgl_mulai_jemur": h.get("tgl_mulai_jemur"),
                "tgl_selesai_jemur": h.get("tgl_selesai_jemur"),
                "lama_jemur_hari": h.get("lama_jemur_hari"),
                "kadar_air_kering_persen": h.get("kadar_air_kering_persen"),
                "ceri_apung_persen": h.get("ceri_apung_persen"),
                "listrik_sortasi_kwh": h.get("listrik_sortasi_kwh"),
            }
            for h in hs
        ]

        audit_list = [
            {
                "code": f"R{idx + 1}",
                "aturan": item["aturan"],
                "lulus": bool(item["lulus"]),
                "catatan": item["catatan"],
            }
            for idx, item in enumerate(P["audit"])
        ]
        failed_rules = [item for item in audit_list if not item["lulus"]]

        return sanitize(
            {
                "fg_id": P["fg_id"],
                "produk": P["produk"],
                "tgl_kemas": P["tgl_kemas"],
                "tgl_kedaluwarsa": P["tgl_kedaluwarsa"],
                "tgl_kirim": P["tgl_kirim"],
                "jumlah_kemasan": int(P["jumlah_kemasan"]),
                "tujuan_distribusi": P["tujuan_distribusi"],
                "jarak_km": P.get("jarak_km"),
                "qr_payload": qr_payload,
                "kategori": row["kategori"],
                "valid": bool(row["valid"]),
                "status_audit": P["status_audit"],
                "is_custom": bool(P.get("is_custom", False)),
                "created_by": P.get("created_by"),
                "created_at": P.get("created_at"),
                "summary": {
                    "petani_list": petani_list,
                    "petani_count": len(petani_list),
                    "kabupaten_list": kabupaten_list,
                    "avg_lama_jemur_hari": round(avg_lama_jemur, 1) if avg_lama_jemur is not None else None,
                    "roast_count": len(rs),
                    "skor_cupping": g["skor_cupping"],
                    "avg_valid_per_kg": round(float(SV["per_kg"].mean()), 3) if len(SV) else None,
                },
                "karbon": {
                    "total": round(float(K["total"]), 3),
                    "kg_sangrai": round(float(K["kg_sangrai"]), 3),
                    "per_kg": round(float(K["per_kg"]), 3) if K["per_kg"] is not None else None,
                    "g_per_kemasan": round(float(K["g_per_kemasan"]), 1) if K["g_per_kemasan"] is not None else None,
                    "kosong": K["kosong"],
                    "komponen": {k: round(float(v), 3) for k, v in K["komponen"].items()},
                    "tahap": tahap_detail,
                    "waterfall": waterfall,
                },
                "stages_data": {
                    "panen": hs,
                    "pascapanen": pascapanen_rows,
                    "green": g,
                    "roasting": rs,
                    "kemas": {
                        "fg_id": P["fg_id"],
                        "produk": P["produk"],
                        "tgl_kemas": P["tgl_kemas"],
                        "jumlah_kemasan": P["jumlah_kemasan"],
                        "tgl_kedaluwarsa": P["tgl_kedaluwarsa"],
                        "film_kg": P.get("film_kg"),
                        "kardus_kg": P.get("kardus_kg"),
                        "listrik_kemas_kwh": P.get("listrik_kemas_kwh"),
                    },
                    "distribusi": {
                        "tujuan_distribusi": P["tujuan_distribusi"],
                        "tgl_kirim": P["tgl_kirim"],
                        "jarak_km": P.get("jarak_km"),
                    },
                },
                "audit": audit_list,
                "failed_rules": failed_rules,
                "catatan": CATATAN,
            }
        )

    def get_carbon_analysis(self) -> dict[str, Any]:
        st = self._ensure_state()
        S, SV, DV, F = st["S"], st["SV"], st["DV"], st["F"]
        lo, hi = RENTANG_INTENSITAS

        total_valid_kg = sum(d["_k"]["total"] for d in DV) or 1.0
        components = []
        for k in KOMPONEN:
            val = sum(d["_k"]["komponen"][k] for d in DV)
            stage_idx = next(t for t, v in TAHAP_KOMPONEN.items() if k in v)
            components.append(
                {
                    "key": k,
                    "label": LABEL[k],
                    "stage_index": stage_idx,
                    "stage_name": TAHAP[stage_idx],
                    "kg_co2e": round(float(val), 3),
                    "share_pct": round(float(val) / total_valid_kg * 100.0, 2),
                }
            )
        components.sort(key=lambda x: x["kg_co2e"], reverse=True)

        # Distribusi intensitas & histogram (25 bins)
        vals = SV["per_kg"].dropna().to_numpy()
        histogram = []
        if len(vals) > 0:
            counts, edges = np.histogram(vals, bins=25)
            for idx in range(len(counts)):
                histogram.append(
                    {
                        "x0": round(float(edges[idx]), 3),
                        "x1": round(float(edges[idx + 1]), 3),
                        "label": f"{edges[idx]:.2f}–{edges[idx + 1]:.2f}",
                        "count": int(counts[idx]),
                    }
                )
        intensity_items = [
            {
                "fg_id": r["fg_id"],
                "per_kg": round(float(r["per_kg"]), 4),
                "g_kemasan": round(float(r["g_kemasan"]), 2),
            }
            for _, r in SV.iterrows()
        ]

        # Emisi budidaya per kg ceri berdasarkan praktik
        unique_harvests = {x["harvest_id"]: x for d in DV for x in d["panen"]}.values()
        practice_points = []
        for h in unique_harvests:
            intens = (
                (h.get("pupuk_n_kg") or 0.0) * (F["N_PRODUKSI"] + F["N_LAPANGAN"])
                + (h.get("solar_angkut_liter") or 0.0) * F["SOLAR"]
            ) / h["berat_ceri_kg"]
            practice_points.append(
                {
                    "harvest_id": h["harvest_id"],
                    "farm_id": h["farm_id"],
                    "petani": h["petani"],
                    "praktik": h["praktik_budidaya"],
                    "intensitas": round(float(intens), 4),
                }
            )
        pr_df = pd.DataFrame(practice_points)
        practice_summary = []
        for praktik in ["Organik", "Semi-organik", "Konvensional"]:
            sub = pr_df[pr_df["praktik"] == praktik]["intensitas"] if len(pr_df) else pd.Series(dtype=float)
            if len(sub):
                practice_summary.append(
                    {
                        "praktik": praktik,
                        "count": int(len(sub)),
                        "min": round(float(sub.min()), 4),
                        "q1": round(float(sub.quantile(0.25)), 4),
                        "median": round(float(sub.median()), 4),
                        "q3": round(float(sub.quantile(0.75)), 4),
                        "max": round(float(sub.max()), 4),
                        "mean": round(float(sub.mean()), 4),
                    }
                )
            else:
                practice_summary.append(
                    {"praktik": praktik, "count": 0, "min": 0.0, "q1": 0.0, "median": 0.0, "q3": 0.0, "max": 0.0, "mean": 0.0}
                )

        cupping_vs_intensity = [
            {
                "fg_id": r["fg_id"],
                "cupping": float(r["cupping"]),
                "per_kg": round(float(r["per_kg"]), 4),
                "tujuan": r["tujuan"],
                "kemasan": int(r["kemasan"]),
            }
            for _, r in SV.iterrows()
        ]

        def _top_rows(df: pd.DataFrame) -> list[dict[str, Any]]:
            return [
                {
                    "fg_id": r["fg_id"],
                    "tujuan_distribusi": r["tujuan"],
                    "jumlah_kemasan": int(r["kemasan"]),
                    "per_kg": round(float(r["per_kg"]), 2),
                    "g_per_kemasan": round(float(r["g_kemasan"]), 2),
                }
                for _, r in df.iterrows()
            ]

        return sanitize(
            {
                "valid_batches_count": int(len(SV)),
                "excluded_batches_count": int(len(S) - len(SV)),
                "rentang_intensitas": [lo, hi],
                "components": components,
                "intensity_distribution": {
                    "items": intensity_items,
                    "histogram": histogram,
                },
                "cultivation_by_practice": {
                    "summary": practice_summary,
                    "points": practice_points,
                },
                "cupping_vs_intensity": cupping_vs_intensity,
                "top5_lowest": _top_rows(SV.nsmallest(5, "per_kg")),
                "top5_highest": _top_rows(SV.nlargest(5, "per_kg")),
                "baseline_simulation": self.simulate(SimulateRequest()),
            }
        )

    def simulate(self, req: SimulateRequest) -> dict[str, Any]:
        st = self._ensure_state()
        DV, SV, F = st["DV"], st["SV"], st["F"]

        mult = (
            {k: 1.0 - req.pupuk_n_pct / 100.0 for k in KELOMPOK["Pupuk"]}
            | {"lpg_roasting": 1.0 - req.lpg_pct / 100.0}
            | {k: 1.0 - req.listrik_pct / 100.0 for k in KELOMPOK["Listrik"]}
            | {k: 1.0 - req.kemasan_pct / 100.0 for k in KELOMPOK["Kemasan"]}
        )

        sim_results = [hitung_karbon(d, F, mult) for d in DV]
        base_total = sum(d["_k"]["total"] for d in DV)
        sim_total = sum(r["total"] for r in sim_results)
        total_packages = float(SV["kemasan"].sum()) or 1.0

        reduction_kg = base_total - sim_total
        reduction_pct = ((sim_total - base_total) / base_total * 100.0) if base_total else 0.0

        stages = []
        for i in range(6):
            tb = sum(d["_k"]["tahap"][i] for d in DV)
            ts = sum(r["tahap"][i] for r in sim_results)
            stages.append(
                {
                    "index": i,
                    "name": TAHAP[i],
                    "baseline_kg": round(float(tb), 2),
                    "scenario_kg": round(float(ts), 2),
                    "delta_kg": round(float(ts - tb), 2),
                }
            )

        return sanitize(
            {
                "params": req.model_dump(),
                "baseline_total_kg": round(float(base_total), 2),
                "baseline_total_ton": round(float(base_total) / 1000.0, 3),
                "scenario_total_kg": round(float(sim_total), 2),
                "scenario_total_ton": round(float(sim_total) / 1000.0, 3),
                "reduction_kg": round(float(reduction_kg), 2),
                "reduction_pct": round(float(reduction_pct), 2),
                "baseline_g_per_package": round(float(base_total) / total_packages * 1000.0, 1),
                "scenario_g_per_package": round(float(sim_total) / total_packages * 1000.0, 1),
                "stages": stages,
            }
        )

    def get_audit(self, only_review: bool = False) -> dict[str, Any]:
        st = self._ensure_state()
        data = sorted(st["data"], key=lambda x: x["fg_id"])
        total_batches = len(data)
        pass_count = sum(1 for d in data if d["status_audit"] == "Lulus")
        review_count = total_batches - pass_count

        aturan_titles = [x["aturan"] for x in data[0]["audit"]] if data else []
        rules = []
        for idx, title in enumerate(aturan_titles):
            fail_cnt = sum(1 for d in data if not d["audit"][idx]["lulus"])
            rules.append(
                {
                    "code": f"R{idx + 1}",
                    "aturan": title,
                    "fail_count": fail_cnt,
                    "pass_count": total_batches - fail_cnt,
                }
            )

        total_findings = sum(r["fail_count"] for r in rules)
        most_failed = max(rules, key=lambda r: r["fail_count"]) if rules else {"code": "-", "aturan": "-", "fail_count": 0}

        batches = []
        findings = []
        for d in data:
            checks = {f"R{idx + 1}": bool(x["lulus"]) for idx, x in enumerate(d["audit"])}
            for idx, x in enumerate(d["audit"]):
                if not x["lulus"]:
                    findings.append(
                        {
                            "fg_id": d["fg_id"],
                            "code": f"R{idx + 1}",
                            "aturan": x["aturan"],
                            "catatan": x["catatan"],
                        }
                    )
            if only_review and d["status_audit"] == "Lulus":
                continue
            batches.append(
                {
                    "fg_id": d["fg_id"],
                    "status_audit": d["status_audit"],
                    "checks": checks,
                }
            )

        return sanitize(
            {
                "summary": {
                    "total_batches": total_batches,
                    "pass_count": pass_count,
                    "review_count": review_count,
                    "pass_rate_pct": round(pass_count / total_batches * 100.0, 1) if total_batches else 0.0,
                    "total_findings": total_findings,
                    "most_failed_rule": {
                        "code": most_failed["code"],
                        "aturan": most_failed["aturan"],
                        "count": most_failed["fail_count"],
                    },
                },
                "rules": rules,
                "batches": batches,
                "findings": findings,
            }
        )

    def get_methodology(self) -> dict[str, Any]:
        st = self._ensure_state()
        data = st["data"]
        S = st["S"]
        fdf = st["fdf"]
        lo, hi = RENTANG_INTENSITAS

        enriched_fe: list[dict[str, Any]] = []
        for rec in fdf.to_dict("records"):
            kode = str(rec.get("kode", "")).strip().upper()
            status_str = str(rec.get("status", ""))
            meta = _FE_METADATA.get(kode, {})
            default_note = (
                "Target penggantian Fase 2"
                if ("asumsi" in status_str.lower() or "cek ulang" in status_str.lower())
                else ""
            )
            enriched_fe.append(
                {
                    **rec,
                    "scope": meta.get("scope", "Data aktivitas rantai pasok"),
                    "gwp_version": meta.get("gwp_version", "Perlu konfirmasi"),
                    "data_year": meta.get("data_year", "-"),
                    "replacement_note": meta.get("replacement_note", default_note),
                }
            )

        total_fe = len(enriched_fe)
        sourced_fe = sum(1 for f in enriched_fe if str(f.get("status", "")).lower().startswith("bersumber"))
        check_fe = sum(1 for f in enriched_fe if "cek ulang" in str(f.get("status", "")).lower())

        total_batches = int(len(S))
        pass_count = int((S["status"] == "Lulus").sum()) if total_batches else 0
        review_count = total_batches - pass_count
        pass_rate_pct = round(pass_count / total_batches * 100.0, 1) if total_batches else 0.0
        complete_chain = sum(
            1
            for d in data
            if d.get("panen") and d.get("green") and d.get("roasting") and d.get("tujuan_distribusi") and d.get("jumlah_kemasan")
        )
        chain_pct = round(complete_chain / total_batches * 100.0, 1) if total_batches else 0.0
        unique_farms = len({h.get("farm_id") for d in data for h in d.get("panen", []) if h.get("farm_id")})

        quality_indicators = [
            {
                "id": "QI-1",
                "name": "Faktor emisi bersumber",
                "formula": "FE berstatus Bersumber / Total FE",
                "target": "100% untuk tingkat klaim 1+",
                "current_value": (
                    f"{sourced_fe} dari {total_fe} (100%)"
                    if (sourced_fe == total_fe and check_fe == 0)
                    else f"{sourced_fe} dari {total_fe} ({check_fe} cek ulang)"
                ),
                "status": "Terpenuhi" if (sourced_fe == total_fe and check_fe == 0) else "Fase 2",
            },
            {
                "id": "QI-2",
                "name": "Batch lulus audit data",
                "formula": "Batch lulus R1–R8 / Total batch × 100%",
                "target": "≥95%",
                "current_value": f"{pass_rate_pct:.1f}% ({review_count} dari {total_batches} perlu ditinjau)",
                "status": "Terpenuhi" if pass_rate_pct >= 95.0 else "Perlu Tinjauan",
            },
            {
                "id": "QI-3",
                "name": "Cakupan rantai lengkap",
                "formula": "Batch lengkap 6 tahap / Total batch × 100%",
                "target": "≥98%",
                "current_value": f"{chain_pct:.1f}% batch memuat 6 tahap rantai pasok",
                "status": "Terpenuhi" if chain_pct >= 98.0 else "Perlu Tinjauan",
            },
            {
                "id": "QI-4",
                "name": "Neraca massa (ε)",
                "formula": "ε = |Σm_out − k·Σm_in| / (k·Σm_in)",
                "target": "≤5%",
                "current_value": "Terpantau pada aturan audit R1–R4 (evaluasi ε per tahap)",
                "status": "Sebagian",
            },
            {
                "id": "QI-5",
                "name": "Kelengkapan geolokasi plot",
                "formula": "Kebun dengan poligon plot / Total kebun × 100%",
                "target": "100%",
                "current_value": f"Tingkat desa ({unique_farms} kebun)",
                "status": "Fase 3",
            },
            {
                "id": "QI-6",
                "name": "Selisih hitung ulang independen",
                "formula": "|CFP_sistem − CFP_independen| / CFP_independen × 100%",
                "target": "≤0,1%",
                "current_value": "Belum diuji",
                "status": "Belum Diuji",
            },
            {
                "id": "QI-7",
                "name": "Ketidakpastian relatif CFP",
                "formula": "Simulasi Monte Carlo 95% CI (GUM)",
                "target": "Target ±30%",
                "current_value": "±5,73% (CV 2,9%; MC 1.000 iterasi 8 FE Bersumber, target ±30%)",
                "status": "Sebagian",
            },
            {
                "id": "QI-8",
                "name": "Waktu penelusuran (recall)",
                "formula": "Durasi telusur QR → hulu & distribusi akhir",
                "target": "≤1 jam",
                "current_value": "Belum diuji",
                "status": "Belum Diuji",
            },
            {
                "id": "QI-9",
                "name": "Konsistensi unit fungsional",
                "formula": "Deviasi penyebut kemasan 200 g vs kg sangrai",
                "target": "0%",
                "current_value": "Evaluasi selisih 1–5% pada penyebut intensitas",
                "status": "Sebagian",
            },
        ]

        checklist_statuses = ("Terpenuhi", "Sebagian", "Belum", "Belum diketahui")
        checklist_summary = {
            key: sum(1 for item in _COMPLIANCE_ITEMS if item["status"] == key)
            for key in checklist_statuses
        }

        return sanitize(
            {
                "system_boundary": {
                    "scope": "Cradle-to-customer (dari budidaya di kebun sampai barang jadi tiba di tujuan).",
                    "included": [
                        "Produksi dan aplikasi pupuk N sintetis di lahan",
                        "Solar pengangkutan ceri kopi",
                        "Listrik sortasi pascapanen (penjemuran memakai sinar matahari)",
                        "Listrik hulling dan penyimpanan gudang green bean",
                        "LPG dan listrik proses roasting",
                        "Film kemasan, kardus pengiriman, dan listrik pengemasan",
                        "Distribusi truk dari roastery ke tujuan pengiriman",
                    ],
                    "excluded": [
                        "Penyerapan karbon pohon kopi dan pohon naungan",
                        "Perubahan tata guna lahan",
                        "Penyeduhan dan konsumsi akhir",
                        "Pembuangan kemasan pascakonsumsi",
                    ],
                },
                "formula": "emisi = data aktivitas × faktor emisi (contoh: LPG roasting 0,72 kg × 2,987 kg CO2e/kg = 2,15 kg CO2e).",
                "mass_allocation": (
                    "Emisi hulu satu lot green bean (kebun, pascapanen, hulling, gudang) dibagi rata per kg green bean, "
                    "lalu dibebankan ke tiap batch roasting sesuai jumlah green bean yang disangrai. "
                    "Emisi roasting, kemasan, dan distribusi dibebankan langsung ke batch yang melakukannya "
                    "sehingga stok green bean yang belum disangrai tidak ikut dibebankan."
                ),
                "auto_recalculation": (
                    "Sistem menghitung ulang jejak karbon dan 8 aturan audit secara otomatis "
                    "setiap kali data batch diperbarui dari basis data."
                ),
                "rentang_intensitas": [lo, hi],
                "catatan": CATATAN,
                "limitations": [
                    "Perhitungan emisi menggunakan pendekatan berbasis aktivitas (data aktivitas × faktor emisi) dalam ruang lingkup cradle-to-customer.",
                    "Faktor emisi rujukan nasional dan regional ditinjau secara berkala untuk menjaga akurasi perhitungan.",
                    "Laporan ini menyediakan transparansi dan ketertelusuran rantai pasok internal sebagai dasar evaluasi pengurangan emisi.",
                ],
                "emission_factors": enriched_fe,
                "downloads": {
                    "emisi_per_batch": "/api/download/emisi_per_batch.csv",
                    "faktor_emisi": "/api/download/faktor_emisi.csv",
                },
                "standard_meta": _STANDARD_META,
                "claim_levels": _CLAIM_LEVELS,
                "standards_map": _STANDARDS_MAP,
                "verified_references": _VERIFIED_REFERENCES,
                "quality_indicators": quality_indicators,
                "compliance_checklist": {
                    "baseline_date": "1 Desember 2026",
                    "total_items": len(_COMPLIANCE_ITEMS),
                    "core_items_count": sum(1 for item in _COMPLIANCE_ITEMS if item["is_core"]),
                    "summary": checklist_summary,
                    "items": _COMPLIANCE_ITEMS,
                },
                "validation_plan": _VALIDATION_PLAN,
                "validation_results": _VALIDATION_RESULTS,
                "roadmap_phases": _ROADMAP_PHASES,
            }
        )

    def get_emisi_csv_bytes(self) -> bytes:
        st = self._ensure_state()
        S = st["S"]
        e = pd.DataFrame(
            {
                "Batch": S["fg_id"],
                "Kemasan": S["kemasan"],
                **{TAHAP[i]: S[f"t{i}"].round(2) for i in range(6)},
                "Total kg CO2e": S["total"].round(2),
                "kg CO2e per kg sangrai": S["per_kg"].round(3),
                "g CO2e per kemasan": S["g_kemasan"].round(1),
            }
        )
        return e.to_csv(index=False).encode("utf-8")

    def get_faktor_csv_bytes(self) -> bytes:
        st = self._ensure_state()
        return st["fdf"].to_csv(index=False).encode("utf-8")

    @staticmethod
    def _next_suffix(ids: Iterable[str], prefix: str) -> int:
        max_num = 0
        for item in ids:
            if not item or not str(item).startswith(prefix):
                continue
            tail = str(item).rsplit("-", 1)[-1]
            if tail.isdigit():
                max_num = max(max_num, int(tail))
        return max_num + 1

    def get_batch_form_options(self) -> dict[str, Any]:
        st = self._ensure_state()
        data = st["data"]
        farms_map: dict[str, dict[str, Any]] = {}
        for d in data:
            for h in d.get("panen", []):
                fid = h.get("farm_id")
                if fid and fid not in farms_map:
                    farms_map[fid] = {
                        "farm_id": fid,
                        "petani": h.get("petani"),
                        "kabupaten": h.get("kabupaten"),
                        "desa": h.get("desa"),
                        "lat": h.get("lat"),
                        "lon": h.get("lon"),
                        "ketinggian_mdpl": h.get("ketinggian_mdpl"),
                        "luas_ha": h.get("luas_ha"),
                        "varietas": h.get("varietas"),
                        "praktik_budidaya": h.get("praktik_budidaya"),
                    }
        farms = sorted(farms_map.values(), key=lambda x: str(x["farm_id"]))
        seq = self._next_suffix(st["POR"].keys(), "FG-GYO-")
        yymm = date.today().strftime("%y%m")
        return sanitize(
            {
                "farms": farms,
                "gayo_locations": GAYO_LOCATIONS,
                "destinations": DESTINATION_PRESETS,
                "next_fg_id": f"FG-GYO-{yymm}-{seq:03d}",
            }
        )

    def create_batch(self, req: CreateBatchRequest, created_by: dict[str, str] | None = None) -> dict[str, Any]:
        with self._lock:
            st = self._ensure_state()
            data, POR, F, source_mode = st["data"], st["POR"], st["F"], st["source_mode"]

            if req.fg_id:
                if req.fg_id in POR:
                    raise ValueError("DUPLICATE_FG_ID")
                fg_id = req.fg_id
            else:
                seq = self._next_suffix(POR.keys(), "FG-GYO-")
                yymm = req.tgl_kemas.strftime("%y%m")
                while f"FG-GYO-{yymm}-{seq:03d}" in POR:
                    seq += 1
                fg_id = f"FG-GYO-{yymm}-{seq:03d}"

            all_harvest_ids = [h["harvest_id"] for d in data for h in d.get("panen", []) if h.get("harvest_id")]
            all_green_ids = [d["green"]["green_id"] for d in data if d.get("green", {}).get("green_id")]
            all_roast_ids = [r["roast_id"] for d in data for r in d.get("roasting", []) if r.get("roast_id")]
            all_farm_ids = [h["farm_id"] for d in data for h in d.get("panen", []) if h.get("farm_id")]

            harvest_id = f"PNN-{self._next_suffix(all_harvest_ids, 'PNN-'):03d}"
            green_id = f"GRN-{self._next_suffix(all_green_ids, 'GRN-'):02d}"
            roast_id = f"RST-{self._next_suffix(all_roast_ids, 'RST-'):03d}"
            farm_id = req.farm_id or f"KBN-{self._next_suffix(all_farm_ids, 'KBN-'):02d}"

            tgl_mulai_jemur = req.tgl_mulai_jemur or (req.tgl_panen + timedelta(days=1))
            tgl_selesai_jemur = req.tgl_selesai_jemur or (tgl_mulai_jemur + timedelta(days=req.lama_jemur_hari))
            rendemen_persen = round(req.berat_green_kg / req.berat_ceri_kg * 100.0, 1)
            lama_simpan_hari = max(0, (req.tgl_roasting - req.tgl_hulling).days)
            berat_sangrai_kg = (
                round(req.berat_sangrai_kg, 2)
                if req.berat_sangrai_kg is not None
                else round(req.muatan_green_kg * (1.0 - req.susut_persen / 100.0), 2)
            )
            jumlah_kemasan = (
                int(req.jumlah_kemasan)
                if req.jumlah_kemasan is not None
                else max(1, int(berat_sangrai_kg * 1000.0 / 200.0 * 0.98))
            )
            tgl_kedaluwarsa = req.tgl_kedaluwarsa or (req.tgl_kemas + timedelta(days=270))
            tgl_kirim = req.tgl_kirim or (req.tgl_kemas + timedelta(days=4))
            film_kg = round(req.film_kg, 3) if req.film_kg is not None else round(jumlah_kemasan * 0.012, 3)
            kardus_kg = round(req.kardus_kg, 3) if req.kardus_kg is not None else round(jumlah_kemasan * 0.022, 3)
            listrik_kemas_kwh = (
                round(req.listrik_kemas_kwh, 2)
                if req.listrik_kemas_kwh is not None
                else round(jumlah_kemasan * 0.006, 2)
            )

            doc: dict[str, Any] = {
                "fg_id": fg_id,
                "roast_ids": roast_id,
                "green_id": green_id,
                "produk": req.produk,
                "tgl_kemas": req.tgl_kemas.isoformat(),
                "jumlah_kemasan": jumlah_kemasan,
                "tgl_kedaluwarsa": tgl_kedaluwarsa.isoformat(),
                "tujuan_distribusi": req.tujuan_distribusi,
                "tgl_kirim": tgl_kirim.isoformat(),
                "jarak_km": round(float(req.jarak_km), 1),
                "film_kg": film_kg,
                "kardus_kg": kardus_kg,
                "listrik_kemas_kwh": listrik_kemas_kwh,
                "is_custom": bool(req.is_custom),
                "created_by": f"{created_by['username']} ({created_by['role']})" if created_by else None,
                "created_at": datetime.now(timezone.utc).isoformat(),
                "panen": [
                    {
                        "harvest_id": harvest_id,
                        "farm_id": farm_id,
                        "tgl_panen": req.tgl_panen.isoformat(),
                        "berat_ceri_kg": round(float(req.berat_ceri_kg), 1),
                        "ceri_merah_persen": round(float(req.ceri_merah_persen), 1),
                        "ceri_apung_persen": round(float(req.ceri_apung_persen), 1),
                        "tgl_mulai_jemur": tgl_mulai_jemur.isoformat(),
                        "lama_jemur_hari": int(req.lama_jemur_hari),
                        "tgl_selesai_jemur": tgl_selesai_jemur.isoformat(),
                        "metode_jemur": req.metode_jemur,
                        "kadar_air_kering_persen": round(float(req.kadar_air_kering_persen), 1),
                        "pupuk_n_kg": round(float(req.pupuk_n_kg), 2),
                        "solar_angkut_liter": round(float(req.solar_angkut_liter), 2),
                        "listrik_sortasi_kwh": round(float(req.listrik_sortasi_kwh), 2),
                        "petani": req.petani,
                        "kabupaten": req.kabupaten,
                        "desa": req.desa,
                        "lat": round(float(req.lat), 4),
                        "lon": round(float(req.lon), 4),
                        "ketinggian_mdpl": int(req.ketinggian_mdpl),
                        "luas_ha": round(float(req.luas_ha), 1),
                        "varietas": req.varietas,
                        "praktik_budidaya": req.praktik_budidaya,
                    }
                ],
                "green": {
                    "harvest_ids": harvest_id,
                    "tgl_hulling": req.tgl_hulling.isoformat(),
                    "berat_green_kg": round(float(req.berat_green_kg), 1),
                    "rendemen_persen": rendemen_persen,
                    "ukuran_ayakan": req.ukuran_ayakan,
                    "cacat_per_300g": int(req.cacat_per_300g),
                    "kadar_air_green_persen": round(float(req.kadar_air_green_persen), 1),
                    "skor_cupping": round(float(req.skor_cupping), 2),
                    "gudang": req.gudang,
                    "lama_simpan_hari": lama_simpan_hari,
                    "listrik_hulling_kwh": round(float(req.listrik_hulling_kwh), 2),
                    "listrik_gudang_kwh": round(float(req.listrik_gudang_kwh), 2),
                    "green_id": green_id,
                },
                "roasting": [
                    {
                        "roast_id": roast_id,
                        "green_id": green_id,
                        "tgl_roasting": req.tgl_roasting.isoformat(),
                        "mesin": req.mesin,
                        "level": req.level,
                        "muatan_green_kg": round(float(req.muatan_green_kg), 2),
                        "suhu_charge_c": int(req.suhu_charge_c),
                        "suhu_drop_c": int(req.suhu_drop_c),
                        "durasi_menit": round(float(req.durasi_menit), 1),
                        "susut_persen": round(float(req.susut_persen), 1),
                        "berat_sangrai_kg": berat_sangrai_kg,
                        "lpg_kg": round(float(req.lpg_kg), 2),
                        "listrik_roasting_kwh": round(float(req.listrik_roasting_kwh), 2),
                    }
                ],
            }

            k = hitung_karbon(doc, F)
            a = audit(doc, F)
            doc["karbon"] = {
                "tahap": [round(x, 3) for x in k["tahap"]],
                "total_kgco2e": round(k["total"], 3),
                "kgco2e_per_kg": round(k["per_kg"], 3) if k["per_kg"] is not None else None,
                "g_per_kemasan": round(k["g_per_kemasan"], 1) if k["g_per_kemasan"] is not None else None,
                "komponen": {c: round(v, 3) for c, v in k["komponen"].items()},
            }
            doc["audit"] = a
            doc["status_audit"] = "Lulus" if all(x["lulus"] for x in a) else "Perlu ditinjau"

            if source_mode == "mongodb":
                from pymongo import MongoClient
                from pymongo.errors import DuplicateKeyError

                uri = _read_secret("mongo_uri")
                client = MongoClient(uri, serverSelectionTimeoutMS=5000)
                db = client["agrotrace_kopi"]
                try:
                    db["paspor"].insert_one(copy.deepcopy(doc))
                except DuplicateKeyError as exc:
                    raise ValueError("DUPLICATE_FG_ID") from exc
            else:
                self._local_deleted.discard(fg_id)
                self._local_added[fg_id] = copy.deepcopy(doc)
                self._persist_local_custom()

            self._ensure_state(force_refresh=True)
            detail = self.get_batch_detail(fg_id)
            assert detail is not None
            return detail

    def delete_batch(self, fg_id: str) -> dict[str, Any] | None:
        with self._lock:
            st = self._ensure_state()
            if fg_id not in st["POR"]:
                return None

            if st["source_mode"] == "mongodb":
                from pymongo import MongoClient

                uri = _read_secret("mongo_uri")
                client = MongoClient(uri, serverSelectionTimeoutMS=5000)
                db = client["agrotrace_kopi"]
                res = db["paspor"].delete_one({"fg_id": fg_id})
                if res.deleted_count == 0:
                    return None
            else:
                self._local_added.pop(fg_id, None)
                self._local_deleted.add(fg_id)
                self._persist_local_custom()

            self._ensure_state(force_refresh=True)
            return sanitize({"deleted": True, "fg_id": fg_id})


service = AgroTraceService(ttl_seconds=300)
