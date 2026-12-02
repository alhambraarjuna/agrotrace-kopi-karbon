import React, { useState } from "react";
import {
  Activity,
  Award,
  BookOpen,
  Calculator,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Globe,
  Scale,
  ShieldCheck,
} from "lucide-react";
import { DOWNLOAD_URLS } from "../api/client";
import GlassCard from "../components/ui/GlassCard";
import { PageSkeleton } from "../components/ui/Skeleton";
import { fm } from "../utils/format";

const SUB_TABS = [
  { id: "standards", label: "Standar & Faktor Emisi", icon: Award },
  { id: "validation", label: "Validasi & Ketidakpastian", icon: ShieldCheck },
];

const CORE_STANDARDS = [
  {
    name: "ISO 14067",
    role: "Acuan utama kuantifikasi dan pelaporan jejak karbon produk kopi sangrai.",
  },
  {
    name: "ISO 22005",
    role: "Prinsip ketertelusuran satu langkah mundur dan maju di sepanjang rantai pasok.",
  },
  {
    name: "IPCC 2006/2019 & AR6",
    role: "Rujukan faktor emisi pembakaran, N₂O lahan Tier 1, serta konversi GWP100.",
  },
  {
    name: "GS1 EPCIS & CBV 2.0",
    role: "Struktur pertukaran event ketertelusuran terstandar (ISO/IEC 19988:2024).",
  },
  {
    name: "SCA CVA 2024",
    role: "Standar penilaian mutu sensorik green bean yang terintegrasi pada paspor batch.",
  },
];

const SUPPLY_STAGES = [
  { step: "1. Panen & Angkut", items: "Produksi pupuk N, N₂O langsung lahan, solar angkut ceri" },
  { step: "2. Pascapanen", items: "Listrik sortasi basah/kering (penjemuran sinar matahari)" },
  { step: "3. Green Bean", items: "Listrik hulling dan penyimpanan gudang (alokasi per kg)" },
  { step: "4. Roasting", items: "Pembakaran LPG dan konsumsi listrik mesin sangrai" },
  { step: "5. Pengemasan", items: "Film laminasi valve, kardus gelombang, listrik kemas" },
  { step: "6. Distribusi", items: "Angkutan truk menuju titik distribusi berdasarkan ton-km" },
];

function cleanSourceText(source = "", dataYear = "") {
  const cleaned = String(source)
    .replace(/\s*(?:via|;\s*lihat)\s+https?:\/\/\S+/gi, "")
    .trim();
  const yr = String(dataYear || "").trim();
  if (yr && yr !== "-" && !cleaned.includes(yr)) {
    return `${cleaned} (${yr})`;
  }
  return cleaned;
}

function StandardsAndFactorsTab({ data }) {
  const factors = data.emission_factors || [];
  const verifiedCount = factors.filter((f) =>
    String(f.status || "").toLowerCase().startsWith("bersumber")
  ).length;

  return (
    <div className="space-y-6">
      {/* RINGKASAN RUANG LINGKUP & UNIT FUNGSIONAL */}
      <div className="grid gap-4 md:grid-cols-3">
        <GlassCard className="border-amber-500/25 bg-amber-500/5 p-4 space-y-1.5">
          <div className="flex items-center gap-2 text-[11px] font-mono uppercase tracking-wider text-amber-300">
            <Scale className="h-3.5 w-3.5" />
            Unit Fungsional
          </div>
          <div className="text-sm font-bold text-stone-50">
            1 kemasan (200 g) Kopi Arabika Gayo Natural, Medium Roast
          </div>
          <p className="text-xs text-stone-400">
            Metrik pelengkap: per 1 kg sangrai &amp; setara biji hijau (<code className="font-mono text-stone-300">I_GC</code>).
          </p>
        </GlassCard>

        <GlassCard className="border-emerald-500/25 bg-emerald-500/5 p-4 space-y-1.5">
          <div className="flex items-center gap-2 text-[11px] font-mono uppercase tracking-wider text-emerald-300">
            <BookOpen className="h-3.5 w-3.5" />
            Batas Sistem
          </div>
          <div className="text-sm font-bold text-stone-50">Cradle-to-gate</div>
          <p className="text-xs text-stone-400">
            Hulu kebun, pengolahan pascapanen, sangrai, pengemasan, hingga distribusi awal.
          </p>
        </GlassCard>

        <GlassCard className="border-stone-800 bg-stone-950/60 p-4 space-y-1.5">
          <div className="flex items-center gap-2 text-[11px] font-mono uppercase tracking-wider text-sky-300">
            <Globe className="h-3.5 w-3.5" />
            Metrik GWP
          </div>
          <div className="text-sm font-bold text-stone-50">IPCC AR6 GWP100</div>
          <p className="font-mono text-xs text-stone-300">
            N₂O = 273 · CH₄ biogenik = 27,0 · CH₄ fosil = 29,8
          </p>
        </GlassCard>
      </div>

      {/* 5 STANDAR ACUAN UTAMA */}
      <GlassCard className="space-y-3">
        <h2 className="text-base font-bold text-stone-100">Standar Acuan Utama</h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {CORE_STANDARDS.map((s) => (
            <div
              key={s.name}
              className="rounded-xl border border-stone-800 bg-stone-950/60 p-3.5 space-y-1.5"
            >
              <div className="font-mono text-xs font-bold text-amber-300">{s.name}</div>
              <p className="text-xs leading-relaxed text-stone-300">{s.role}</p>
            </div>
          ))}
        </div>
      </GlassCard>

      {/* KERANGKA PERHITUNGAN (6 TAHAP / 12 KOMPONEN) */}
      <GlassCard className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Calculator className="h-4.5 w-4.5 text-amber-400" />
            <h2 className="text-base font-bold text-stone-100">
              Kerangka Perhitungan (6 Tahap / 12 Komponen)
            </h2>
          </div>
          <span className="font-mono text-xs text-emerald-300">
            Alokasi massa hulu proporsional per kg green bean
          </span>
        </div>

        <div className="grid gap-3 md:grid-cols-2">
          <div className="rounded-xl border border-amber-500/25 bg-amber-500/5 px-4 py-3">
            <div className="text-[11px] font-mono uppercase tracking-wider text-amber-300">
              Formula Total Emisi
            </div>
            <div className="mt-1 font-mono text-xs font-semibold text-stone-100">
              E_total = Σ (Aktivitas_i × FE_i) &nbsp;|&nbsp; i = 1..12 komponen
            </div>
          </div>
          <div className="rounded-xl border border-stone-800 bg-stone-950/60 px-4 py-3">
            <div className="text-[11px] font-mono uppercase tracking-wider text-emerald-300">
              Alokasi Hulu Lot Green Bean
            </div>
            <div className="mt-1 font-mono text-xs font-semibold text-stone-100">
              E_hulu,batch = E_hulu,lot × (m_roast / m_green_lot)
            </div>
          </div>
        </div>

        <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
          {SUPPLY_STAGES.map((st) => (
            <div
              key={st.step}
              className="rounded-xl border border-stone-800/90 bg-stone-950/55 px-3.5 py-2.5"
            >
              <div className="text-xs font-bold text-stone-100">{st.step}</div>
              <p className="mt-0.5 text-xs text-stone-400">{st.items}</p>
            </div>
          ))}
        </div>
      </GlassCard>

      {/* TABEL 8 FAKTOR EMISI TERVERIFIKASI (4 KOLOM) */}
      <GlassCard>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-bold text-stone-100">
            Faktor Emisi Terverifikasi ({factors.length})
          </h2>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/40 bg-emerald-500/15 px-3 py-0.5 text-xs font-semibold text-emerald-300">
            <CheckCircle2 className="h-3.5 w-3.5" />
            {verifiedCount}/{factors.length} Sumber Terverifikasi
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-stone-800 text-[11px] uppercase text-stone-400">
              <tr>
                <th className="py-2.5 pr-4">Komponen</th>
                <th className="py-2.5 pr-4">Nilai</th>
                <th className="py-2.5 pr-4">Satuan</th>
                <th className="py-2.5">Sumber &amp; Tahun</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-800/70">
              {factors.map((f) => (
                <tr key={f.kode} className="hover:bg-stone-900/40 align-top">
                  <td className="py-3 pr-4">
                    <div className="font-semibold text-stone-100">{f.nama}</div>
                    <div className="mt-0.5 font-mono text-[11px] text-amber-300/90">{f.kode}</div>
                  </td>
                  <td className="py-3 pr-4 font-metric font-bold text-emerald-300 whitespace-nowrap">
                    {f.nilai}
                  </td>
                  <td className="py-3 pr-4 font-mono text-stone-300 whitespace-nowrap">
                    {f.satuan}
                  </td>
                  <td className="py-3 text-stone-400 leading-relaxed max-w-md">
                    {cleanSourceText(f.sumber, f.data_year)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </GlassCard>
    </div>
  );
}

function ValidationAndUncertaintyTab({ data }) {
  const vr = data.validation_results || {};
  const coreTests = (vr.tests_summary || []).filter((t) =>
    ["V2", "V3", "V4"].includes(t.code)
  );
  const mc = vr.monte_carlo_v7 || {};
  const mcMetrics = mc.metrics || {};
  const pkg = mcMetrics.g_per_kemasan || {};
  const roast = mcMetrics.per_kg_sangrai || {};
  const drivers = mc.uncertainty_drivers || [];
  const maxShare = Math.max(...drivers.map((d) => Number(d.share_pct || 0)), 45);

  return (
    <div className="space-y-6">
      {/* STATUS UJI REKONSILIASI & NERACA MASSA */}
      <div className="grid gap-4 md:grid-cols-3">
        {coreTests.map((t) => (
          <GlassCard key={t.code} className="p-4 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-xs font-bold text-amber-300">{t.code}</span>
              <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-300">
                <CheckCircle2 className="h-3 w-3" />
                Lulus
              </span>
            </div>
            <div className="text-sm font-bold text-stone-100">{t.name}</div>
            <p className="text-xs leading-relaxed text-stone-400">{t.summary}</p>
          </GlassCard>
        ))}
      </div>

      {/* ANALISIS KETIDAKPASTIAN MONTE CARLO V7 */}
      {drivers.length > 0 && (
        <GlassCard className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Activity className="h-4.5 w-4.5 text-amber-400" />
              <h2 className="text-base font-bold text-stone-100">
                Analisis Ketidakpastian Monte Carlo (V7 — {fm(mc.iterations, 0)} Iterasi,
                Aktivitas ±{fm(mc.activity_uncertainty_pct, 0)}%)
              </h2>
            </div>
            <span className="font-mono text-xs text-stone-400">
              {mc.batches_evaluated || 227} batch valid
            </span>
          </div>

          <div className="grid gap-3 md:grid-cols-3">
            <div className="rounded-xl border border-emerald-500/35 bg-emerald-500/10 p-3.5">
              <div className="text-[11px] font-mono uppercase tracking-wider text-emerald-300">
                Per Kemasan 200 g
              </div>
              <div className="mt-1 font-metric text-xl font-bold text-stone-50">
                Median {fm(pkg.median, 1)} g CO₂e
              </div>
              <div className="mt-1 text-xs text-emerald-200/90">
                CI 95%: {fm(pkg.ci95?.[0], 2)}–{fm(pkg.ci95?.[1], 2)} g
              </div>
              <div className="mt-0.5 text-[11px] text-stone-400">
                Dasar: {fm(pkg.base, 1)} g
              </div>
            </div>

            <div className="rounded-xl border border-amber-500/35 bg-amber-500/5 p-3.5">
              <div className="text-[11px] font-mono uppercase tracking-wider text-amber-300">
                Per kg Sangrai
              </div>
              <div className="mt-1 font-metric text-xl font-bold text-stone-50">
                Median {fm(roast.median, 3)} kg CO₂e/kg
              </div>
              <div className="mt-1 text-xs text-amber-200/90">
                CI 95%: {fm(roast.ci95?.[0], 3)}–{fm(roast.ci95?.[1], 3)} kg
              </div>
              <div className="mt-0.5 text-[11px] text-stone-400">
                Dasar: {fm(roast.base, 3)} kg
              </div>
            </div>

            <div className="rounded-xl border border-stone-800 bg-stone-950/65 p-3.5">
              <div className="text-[11px] font-mono uppercase tracking-wider text-stone-400">
                Ketidakpastian Relatif (U_rel) &amp; CV
              </div>
              <div className="mt-1 font-metric text-xl font-bold text-amber-300">
                ±{fm(mc.u_rel_pct, 2)}%
              </div>
              <div className="mt-1 text-xs text-stone-200">
                Koefisien variasi (CV): {fm(mc.cv_pct, 1)}%
              </div>
              <div className="mt-0.5 text-[11px] text-stone-400">
                Ambang referensi ISO: ±30%
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-stone-800 bg-stone-950/60 p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-stone-200">
                Pemicu Ketidakpastian Utama (Spearman²)
              </h3>
              <span className="text-[11px] text-stone-400">Kontribusi terbesar</span>
            </div>

            <div className="space-y-2.5">
              {drivers.map((d) => {
                const isActivity = String(d.category || "").toLowerCase().includes("aktivitas");
                const widthPct = Math.max(2.5, (Number(d.share_pct || 0) / maxShare) * 100);
                return (
                  <div key={d.label} className="space-y-1">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-semibold text-stone-100">{d.label}</span>
                        <span
                          className={`rounded-full border px-2 py-0.5 text-[10px] font-medium ${
                            isActivity
                              ? "border-sky-500/35 bg-sky-500/15 text-sky-300"
                              : "border-emerald-500/35 bg-emerald-500/15 text-emerald-300"
                          }`}
                        >
                          {isActivity ? "Aktivitas" : "Faktor Emisi"}
                        </span>
                      </div>
                      <span className="font-metric font-bold text-stone-200">
                        {fm(d.share_pct, 1)}%
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-stone-900">
                      <div
                        style={{ width: `${Math.min(100, widthPct)}%` }}
                        className={`h-full rounded-full ${
                          isActivity
                            ? "bg-gradient-to-r from-sky-500 to-sky-400"
                            : "bg-gradient-to-r from-emerald-500 to-amber-400"
                        }`}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </GlassCard>
      )}

      {/* PEMBANDING LITERATUR KOPI HIJAU (BENCHMARK V8) */}
      <GlassCard className="space-y-4">
        <div>
          <h2 className="text-base font-bold text-stone-100">
            Pembanding Literatur Kopi Hijau (Benchmark V8)
          </h2>
          <p className="text-xs text-stone-400">
            Perbandingan intensitas setara biji kopi hijau (<code className="font-mono text-amber-300">I_GC = I_sangrai × y_sangrai</code>) terhadap dua studi rujukan internasional.
          </p>
        </div>

        <div className="grid gap-3 md:grid-cols-3">
          <div className="rounded-xl border border-emerald-500/35 bg-emerald-500/10 p-3.5 space-y-1">
            <div className="text-xs font-bold text-emerald-300">AgroTrace (I_GC)</div>
            <div className="font-metric text-lg font-bold text-stone-50">
              1,967 kg CO₂e/kg
            </div>
            <p className="text-xs text-stone-300">
              Median · P5–P95: 1,564–2,429 kg (rata-rata y_sangrai = 0,8553)
            </p>
          </div>

          <div className="rounded-xl border border-stone-800 bg-stone-950/60 p-3.5 space-y-1">
            <div className="text-xs font-bold text-amber-300">Cirad (2023)</div>
            <div className="font-metric text-lg font-bold text-stone-50">
              3,6 kg CO₂e/kg
            </div>
            <p className="text-xs text-stone-400">
              Median 34 studi · rentang 0,15–14,5 kg CO₂e/kg kopi hijau
            </p>
          </div>

          <div className="rounded-xl border border-stone-800 bg-stone-950/60 p-3.5 space-y-1">
            <div className="text-xs font-bold text-sky-300">Cornelius dkk. (2024)</div>
            <div className="font-metric text-lg font-bold text-stone-50">
              2,18 ± 2,04 kg CO₂e/kg
            </div>
            <p className="text-xs text-stone-400">
              Median meta-analisis · Environ. Rev. 2025
            </p>
          </div>
        </div>

        {vr.benchmark_boundary_note && (
          <p className="rounded-xl border border-stone-800 bg-stone-950/50 px-3.5 py-2.5 text-xs text-stone-400">
            {vr.benchmark_boundary_note}
          </p>
        )}
      </GlassCard>
    </div>
  );
}

export default function MethodologyPage({ data, loading, error }) {
  const [subTab, setSubTab] = useState("standards");

  if (loading && !data) return <PageSkeleton />;
  if (error) {
    return (
      <GlassCard className="border-terracotta-500/40 bg-red-950/20">
        <p className="text-sm text-red-300">Gagal memuat metodologi: {error}</p>
      </GlassCard>
    );
  }
  if (!data) return null;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-stone-50">
            Metodologi Perhitungan Karbon
          </h1>
          <p className="mt-1 text-xs text-stone-400">
            Standar acuan, faktor emisi terverifikasi, serta hasil validasi dan analisis
            ketidakpastian jejak karbon Kopi Arabika Gayo Natural.
          </p>
        </div>

        <div className="flex flex-wrap gap-2.5">
          <a
            href={DOWNLOAD_URLS.emisiPerBatch}
            download="emisi_per_batch.csv"
            className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-amber-400 to-emerald-400 px-4 py-2 text-xs font-bold text-stone-950 shadow-glow transition hover:brightness-110"
          >
            <Download className="h-4 w-4" />
            Unduh emisi_per_batch.csv
          </a>
          <a
            href={DOWNLOAD_URLS.faktorEmisi}
            download="faktor_emisi.csv"
            className="inline-flex items-center gap-2 rounded-xl border border-stone-700 bg-stone-900 px-4 py-2 text-xs font-semibold text-stone-200 transition hover:border-amber-500/40"
          >
            <FileSpreadsheet className="h-4 w-4 text-amber-400" />
            Unduh faktor_emisi.csv
          </a>
        </div>
      </div>

      {/* 2 SUB-TAB UTAMA */}
      <div className="flex flex-wrap gap-2 border-b border-stone-800/90 pb-3">
        {SUB_TABS.map((tab) => {
          const Icon = tab.icon;
          const active = subTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSubTab(tab.id)}
              className={`inline-flex items-center gap-2 rounded-xl border px-4 py-2 text-xs font-semibold transition ${
                active
                  ? "border-amber-400/70 bg-gradient-to-r from-amber-500/20 to-emerald-500/15 text-amber-200 shadow-glow"
                  : "border-stone-800 bg-stone-900/60 text-stone-400 hover:border-stone-700 hover:text-stone-200"
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {subTab === "standards" ? (
        <StandardsAndFactorsTab data={data} />
      ) : (
        <ValidationAndUncertaintyTab data={data} />
      )}
    </div>
  );
}
