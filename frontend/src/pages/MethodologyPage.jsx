import React, { useMemo, useState } from "react";
import {
  Activity,
  Award,
  BookOpen,
  Calculator,
  CheckCircle2,
  ClipboardCheck,
  Download,
  FileSpreadsheet,
  Filter,
  GitBranch,
  Layers,
  MinusCircle,
  Route,
  Scale,
  ShieldAlert,
  ShieldCheck,
  Target,
} from "lucide-react";
import { DOWNLOAD_URLS } from "../api/client";
import GlassCard from "../components/ui/GlassCard";
import { PageSkeleton } from "../components/ui/Skeleton";
import { FactorStatusBadge } from "../components/ui/StatusBadge";
import { fm } from "../utils/format";

const SUB_TABS = [
  { id: "standards", label: "Standar & Ketetapan", icon: Award },
  { id: "factors", label: "Register FE & Rumus", icon: Calculator },
  { id: "checklist", label: "Checklist & Mutu", icon: ClipboardCheck },
  { id: "roadmap", label: "Validasi & Peta Jalan", icon: Route },
];

const STANDARD_LAYER_FILTERS = [
  "Semua",
  "Karbon",
  "Ketertelusuran",
  "Regulasi",
  "Verifikasi",
  "Pengukuran & Mutu",
];

const CHECKLIST_CATEGORIES = [
  "Semua",
  "Karbon",
  "Ketertelusuran",
  "Verifikasi & Tata Kelola",
];

const CHECKLIST_STATUSES = [
  "Semua",
  "Terpenuhi",
  "Sebagian",
  "Belum",
  "Belum diketahui",
];

const TONE_BADGE_MAP = {
  Utama: "border-emerald-500/40 bg-emerald-500/15 text-emerald-300",
  Pendukung: "border-sky-500/35 bg-sky-500/15 text-sky-300",
  Bersyarat: "border-amber-500/40 bg-amber-500/15 text-amber-300",
  Opsional: "border-stone-700 bg-stone-800/70 text-stone-300",
  Terpenuhi: "border-emerald-500/40 bg-emerald-500/15 text-emerald-300",
  Sebagian: "border-amber-500/40 bg-amber-500/15 text-amber-300",
  Belum: "border-terracotta-500/40 bg-terracotta-500/15 text-red-300",
  "Belum diketahui": "border-stone-700 bg-stone-800/80 text-stone-300",
  "Belum Diuji": "border-stone-700 bg-stone-800/80 text-stone-300",
  "Perlu Tinjauan": "border-terracotta-500/40 bg-terracotta-500/15 text-red-300",
  "Fase 2": "border-amber-500/40 bg-amber-500/15 text-amber-300",
  "Fase 3": "border-sky-500/35 bg-sky-500/15 text-sky-300",
  Berjalan: "border-emerald-500/40 bg-emerald-500/15 text-emerald-300",
  Berikutnya: "border-amber-500/40 bg-amber-500/15 text-amber-300",
  Direncanakan: "border-stone-700 bg-stone-800/70 text-stone-300",
  Terverifikasi: "border-emerald-500/40 bg-emerald-500/15 text-emerald-300",
  "Terverifikasi (sekunder 2020)": "border-emerald-500/40 bg-emerald-500/15 text-emerald-300",
  "Terverifikasi (sebagian)": "border-amber-500/40 bg-amber-500/15 text-amber-300",
  "Perlu cek ulang": "border-amber-500/40 bg-amber-500/15 text-amber-300",
  Lulus: "border-emerald-500/40 bg-emerald-500/15 text-emerald-300",
  "Lulus (lokal)": "border-emerald-500/40 bg-emerald-500/15 text-emerald-300",
  "Lulus (baseline)": "border-emerald-500/40 bg-emerald-500/15 text-emerald-300",
  "Selesai (baseline)": "border-amber-500/40 bg-amber-500/15 text-amber-300",
  "Terverifikasi (dengan catatan batas)": "border-amber-500/40 bg-amber-500/15 text-amber-300",
  Terjadwal: "border-stone-700 bg-stone-800/70 text-stone-300",
};

function PillBadge({ label, className = "" }) {
  const cls =
    TONE_BADGE_MAP[label] || "border-stone-700 bg-stone-800/70 text-stone-300";
  return (
    <span
      className={`inline-flex items-center whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${cls} ${className}`}
    >
      {label}
    </span>
  );
}

function StandardsAndRulesTab({ data }) {
  const [layerFilter, setLayerFilter] = useState("Semua");
  const meta = data.standard_meta || {};
  const claimLevels = data.claim_levels || { current_level: 0, target_level: 2, levels: [] };
  const standards = data.standards_map || [];

  const filteredStandards = useMemo(() => {
    if (layerFilter === "Semua") return standards;
    if (layerFilter === "Pengukuran & Mutu") {
      return standards.filter((s) => s.layer === "Pengukuran" || s.layer === "Mutu");
    }
    return standards.filter((s) => s.layer === layerFilter);
  }, [standards, layerFilter]);

  return (
    <div className="space-y-6">
      {/* 4 TINGKAT KLAIM */}
      <GlassCard>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Award className="h-4.5 w-4.5 text-amber-400" />
            <h2 className="text-base font-bold text-stone-100">
              Posisi & Tingkat Klaim Standar (Tingkat 0–3)
            </h2>
          </div>
          <span className="text-xs text-stone-400">
            Status saat ini: <strong className="text-emerald-300">Tingkat {claimLevels.current_level}</strong>{" "}
            · Sasaran terdekat: <strong className="text-amber-300">Tingkat {claimLevels.target_level}</strong>
          </span>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {(claimLevels.levels || []).map((lvl) => {
            const isCurrent = lvl.level === claimLevels.current_level;
            const isTarget = lvl.level === claimLevels.target_level;
            return (
              <div
                key={lvl.level}
                className={`rounded-xl border p-3.5 transition ${
                  isCurrent
                    ? "border-emerald-500/55 bg-emerald-500/10"
                    : isTarget
                    ? "border-amber-500/45 bg-amber-500/10"
                    : "border-stone-800 bg-stone-950/60"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-xs font-bold text-stone-200">
                    Tingkat {lvl.level}
                  </span>
                  <span
                    className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${
                      isCurrent
                        ? "border-emerald-400/50 bg-emerald-500/20 text-emerald-200"
                        : isTarget
                        ? "border-amber-400/50 bg-amber-500/20 text-amber-200"
                        : "border-stone-700 bg-stone-900 text-stone-400"
                    }`}
                  >
                    {lvl.badge}
                  </span>
                </div>
                <div className="mt-1.5 text-sm font-bold text-stone-50">{lvl.name}</div>
                <p className="mt-1.5 text-xs leading-relaxed text-stone-300">{lvl.requirement}</p>
                <div className="mt-2.5 border-t border-stone-800/80 pt-2 text-[11px] text-stone-400">
                  Klaim: <span className="font-medium text-stone-200">{lvl.allowed_claim}</span>
                </div>
              </div>
            );
          })}
        </div>
      </GlassCard>

      {/* KETETAPAN TEKNIS + BATAS SISTEM */}
      <div className="grid gap-5 lg:grid-cols-12">
        <GlassCard className="lg:col-span-6 space-y-3.5">
          <div className="flex items-center gap-2">
            <Scale className="h-4.5 w-4.5 text-amber-400" />
            <h2 className="text-base font-bold text-stone-100">Ketetapan Teknis Perhitungan</h2>
          </div>

          <div className="rounded-xl border border-amber-500/30 bg-amber-500/5 p-3.5 space-y-1.5">
            <div className="text-[11px] font-mono uppercase tracking-wider text-amber-300">
              Unit Fungsional Utama
            </div>
            <div className="text-xs font-semibold text-stone-100">{meta.functional_unit}</div>
            {Array.isArray(meta.additional_units) && meta.additional_units.length > 0 && (
              <div className="text-[11px] text-stone-400">
                Unit pembanding: {meta.additional_units.join(" · ")}
              </div>
            )}
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-xl border border-stone-800 bg-stone-950/60 p-3">
              <div className="text-[11px] font-mono uppercase text-emerald-300">Acuan GWP</div>
              <p className="mt-1 text-xs leading-relaxed text-stone-200">{meta.gwp_reference}</p>
            </div>
            <div className="rounded-xl border border-stone-800 bg-stone-950/60 p-3">
              <div className="text-[11px] font-mono uppercase text-amber-300">Kriteria Cut-Off</div>
              <p className="mt-1 text-xs leading-relaxed text-stone-300">{meta.cutoff_rule}</p>
            </div>
          </div>

          <div className="rounded-xl border border-stone-800 bg-stone-950/60 p-3 space-y-1">
            <div className="text-xs font-bold text-stone-200">Aturan Alokasi & Hasil Samping</div>
            <p className="text-xs leading-relaxed text-stone-300">{meta.allocation_rule}</p>
          </div>

          <div className="rounded-xl border border-stone-800 bg-stone-950/60 p-3 space-y-1">
            <div className="text-xs font-bold text-stone-200">
              Perubahan Lahan (LUC) & Karbon Biogenik
            </div>
            <p className="text-xs leading-relaxed text-stone-300">{meta.luc_biogenic_policy}</p>
          </div>
        </GlassCard>

        <GlassCard className="lg:col-span-6 space-y-4">
          <div className="flex items-center gap-2">
            <BookOpen className="h-4.5 w-4.5 text-amber-400" />
            <h2 className="text-base font-bold text-stone-100">Batas Sistem (Cradle-to-Customer)</h2>
          </div>
          <p className="text-xs leading-relaxed text-stone-300">{data.system_boundary.scope}</p>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/5 p-3.5">
              <div className="mb-2 text-xs font-bold text-emerald-300">Termasuk dalam Perhitungan</div>
              <ul className="space-y-1.5 text-xs text-stone-300">
                {data.system_boundary.included.map((item) => (
                  <li key={item} className="flex items-start gap-1.5">
                    <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="rounded-xl border border-stone-800 bg-stone-950/60 p-3.5">
              <div className="mb-2 text-xs font-bold text-stone-300">Tidak Termasuk</div>
              <ul className="space-y-1.5 text-xs text-stone-400">
                {data.system_boundary.excluded.map((item) => (
                  <li key={item} className="flex items-start gap-1.5">
                    <MinusCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-stone-500" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </GlassCard>
      </div>

      {/* 5 PRINSIP & HIERARKI DATA */}
      <div className="grid gap-5 lg:grid-cols-12">
        <GlassCard className="lg:col-span-6 space-y-3">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4.5 w-4.5 text-emerald-400" />
            <h2 className="text-base font-bold text-stone-100">5 Prinsip Penetapan Standar</h2>
          </div>
          <div className="space-y-2.5">
            {(meta.principles || []).map((p) => (
              <div
                key={p.name}
                className="rounded-xl border border-stone-800 bg-stone-950/60 p-3"
              >
                <div className="text-xs font-bold text-amber-300">{p.name}</div>
                <p className="mt-0.5 text-xs text-stone-300">{p.meaning}</p>
                <p className="mt-1 text-[11px] text-emerald-300/90">
                  Penerapan: {p.application}
                </p>
              </div>
            ))}
          </div>
        </GlassCard>

        <GlassCard className="lg:col-span-6 space-y-3">
          <div className="flex items-center gap-2">
            <Layers className="h-4.5 w-4.5 text-amber-400" />
            <h2 className="text-base font-bold text-stone-100">Hierarki Kualitas Data (5 Tingkat)</h2>
          </div>
          <div className="space-y-2.5">
            {(meta.data_hierarchy || []).map((h) => (
              <div
                key={h.tier}
                className="flex items-start gap-3 rounded-xl border border-stone-800 bg-stone-950/60 p-3"
              >
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border border-amber-500/35 bg-amber-500/15 font-mono text-xs font-bold text-amber-300">
                  {h.tier}
                </span>
                <div>
                  <div className="text-xs font-bold text-stone-100">{h.title}</div>
                  <p className="mt-0.5 text-xs text-stone-400 leading-relaxed">{h.description}</p>
                </div>
              </div>
            ))}
          </div>
        </GlassCard>
      </div>

      {/* PETA ACUAN STANDAR */}
      <GlassCard>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-stone-100">
              Peta Acuan Standar ({filteredStandards.length} standar)
            </h2>
            <p className="text-xs text-stone-400">
              Standar karbon, ketertelusuran, regulasi ekspor, verifikasi, pengukuran, dan mutu.
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {STANDARD_LAYER_FILTERS.map((layer) => (
              <button
                key={layer}
                type="button"
                onClick={() => setLayerFilter(layer)}
                className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
                  layerFilter === layer
                    ? "border-amber-400/60 bg-amber-500/20 text-amber-200"
                    : "border-stone-800 bg-stone-900/70 text-stone-400 hover:text-stone-200"
                }`}
              >
                {layer}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-stone-800 text-[11px] uppercase text-stone-400">
              <tr>
                <th className="py-2.5 pr-3">Standar / Regulasi</th>
                <th className="py-2.5 pr-3">Lapis</th>
                <th className="py-2.5 pr-3">Status</th>
                <th className="py-2.5">Peran di AgroTrace</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-800/70">
              {filteredStandards.map((s) => (
                <tr key={s.code} className="hover:bg-stone-900/40">
                  <td className="py-3 pr-3 font-mono font-bold text-amber-300 whitespace-nowrap">
                    {s.code}
                  </td>
                  <td className="py-3 pr-3 text-stone-300 whitespace-nowrap">{s.layer}</td>
                  <td className="py-3 pr-3">
                    <PillBadge label={s.status} />
                  </td>
                  <td className="py-3 text-stone-300 leading-relaxed">{s.role}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </GlassCard>

      {/* REFERENSI STANDAR & BENCHMARK TERVERIFIKASI */}
      <GlassCard>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-stone-100">
              Referensi Standar &amp; Benchmark Terverifikasi ({(data.verified_references || []).length})
            </h2>
            <p className="text-xs text-stone-400">
              Ringkasan hasil verifikasi acuan GWP, standar mutu cupping, edisi EPCIS/CBV, dan
              benchmark literatur.
            </p>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-stone-800 text-[11px] uppercase text-stone-400">
              <tr>
                <th className="py-2.5 pr-3">Item</th>
                <th className="py-2.5 pr-3">Hasil Terverifikasi</th>
                <th className="py-2.5 pr-3">Sumber / Tindak Lanjut</th>
                <th className="py-2.5">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-800/70">
              {(data.verified_references || []).map((ref) => (
                <tr key={ref.item} className="hover:bg-stone-900/40 align-top">
                  <td className="py-3 pr-3 font-semibold text-stone-100 whitespace-nowrap">
                    {ref.item}
                  </td>
                  <td className="py-3 pr-3 font-medium text-amber-200 leading-relaxed">
                    {ref.result}
                  </td>
                  <td className="py-3 pr-3 text-stone-400 leading-relaxed">
                    {ref.url ? (
                      <a
                        href={ref.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-amber-300 underline decoration-amber-500/40 underline-offset-2 transition hover:text-amber-200"
                      >
                        {ref.source} ↗
                      </a>
                    ) : (
                      ref.source
                    )}
                  </td>
                  <td className="py-3 whitespace-nowrap">
                    <PillBadge label={ref.status} />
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

function FactorsAndFormulasTab({ data }) {
  const additionalFormulas = [
    {
      title: "Setara Green Coffee",
      eq: "I_GC = I_sangrai × y_sangrai",
      desc: "Menormalkan perbandingan intensitas karbon antar-roaster meski rasio susut sangrai berbeda (y_sangrai = kg sangrai / kg green bean).",
    },
    {
      title: "Alokasi Hulu Lot Green Bean",
      eq: "E_hulu,batch = E_total_lot × (m_green,batch / m_green,lot)",
      desc: "Membagi emisi kebun, pascapanen, hulling, dan gudang secara proporsional ke tiap batch roasting sesuai berat green bean yang dipakai.",
    },
    {
      title: "Emisi N₂O Lahan (Tier 1)",
      eq: "FE_N2O = 0,016 × (44/28) × 273 = 6,86 kg CO₂e/kg N",
      desc: "Berdasarkan EF₁ iklim basah IPCC 2019 Refinement Vol. 4 dikalikan faktor stoikiometri 44/28 dan GWP 100 tahun IPCC AR6 (273).",
    },
    {
      title: "Galat Neraca Massa (ε)",
      eq: "ε = |Σm_keluar − k · Σm_masuk| / (k · Σm_masuk)",
      desc: "Digunakan untuk memantau konsistensi konversi massa antar-tahap dengan batas kelulusan awal ε ≤ 5%.",
    },
  ];

  return (
    <div className="space-y-6">
      <div className="grid gap-5 lg:grid-cols-12">
        <GlassCard className="lg:col-span-6 space-y-3.5">
          <div className="flex items-center gap-2">
            <Calculator className="h-4.5 w-4.5 text-amber-400" />
            <h2 className="text-base font-bold text-stone-100">Rumus Inti & Alokasi Massa</h2>
          </div>

          <div className="rounded-xl border border-amber-500/30 bg-amber-500/5 p-3.5">
            <div className="text-[11px] font-mono uppercase tracking-wider text-amber-300">
              Rumus Dasar
            </div>
            <p className="mt-1 text-xs leading-relaxed text-stone-200">{data.formula}</p>
          </div>

          <div className="rounded-xl border border-stone-800 bg-stone-950/60 p-3.5 space-y-1.5">
            <div className="text-xs font-bold text-stone-200">Alokasi Massa Hulu</div>
            <p className="text-xs leading-relaxed text-stone-300">{data.mass_allocation}</p>
          </div>

          <div className="rounded-xl border border-stone-800 bg-stone-950/60 p-3.5 space-y-1.5">
            <div className="text-xs font-bold text-emerald-300">Hitung Ulang Otomatis</div>
            <p className="text-xs leading-relaxed text-stone-300">{data.auto_recalculation}</p>
          </div>
        </GlassCard>

        <GlassCard className="lg:col-span-6 space-y-3.5">
          <div className="flex items-center gap-2">
            <GitBranch className="h-4.5 w-4.5 text-emerald-400" />
            <h2 className="text-base font-bold text-stone-100">Rumus Pendukung Standar</h2>
          </div>

          <div className="grid gap-3">
            {additionalFormulas.map((f) => (
              <div
                key={f.title}
                className="rounded-xl border border-stone-800 bg-stone-950/60 p-3 space-y-1"
              >
                <div className="text-xs font-bold text-stone-100">{f.title}</div>
                <div className="font-mono text-xs font-semibold text-amber-300">{f.eq}</div>
                <p className="text-[11.5px] leading-relaxed text-stone-400">{f.desc}</p>
              </div>
            ))}
          </div>
        </GlassCard>
      </div>

      {/* REGISTER FAKTOR EMISI BERVERSI */}
      <GlassCard>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-stone-100">
              Register Faktor Emisi Berversi ({data.emission_factors.length})
            </h2>
            <p className="text-xs text-stone-400">
              Sumber dasar: <code className="font-mono text-amber-300">data/faktor_emisi.csv</code>{" "}
              dengan metadata lingkup, tahun data, dan versi GWP.
            </p>
          </div>
          <a
            href={DOWNLOAD_URLS.faktorEmisi}
            download="faktor_emisi.csv"
            className="inline-flex items-center gap-2 rounded-xl border border-stone-700 bg-stone-900 px-3.5 py-2 text-xs font-semibold text-stone-200 transition hover:border-amber-500/40"
          >
            <FileSpreadsheet className="h-4 w-4 text-amber-400" />
            Unduh faktor_emisi.csv
          </a>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-stone-800 text-[11px] uppercase text-stone-400">
              <tr>
                <th className="py-2.5 pr-3">Kode / Aktivitas</th>
                <th className="py-2.5 pr-3">Nilai & Satuan</th>
                <th className="py-2.5 pr-3">Lingkup</th>
                <th className="py-2.5 pr-3">Sumber & Tahun</th>
                <th className="py-2.5 pr-3">Versi GWP</th>
                <th className="py-2.5 pr-3">Status</th>
                <th className="py-2.5">Catatan Fase 2</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-800/70">
              {data.emission_factors.map((f) => (
                <tr key={f.kode} className="hover:bg-stone-900/40 align-top">
                  <td className="py-3 pr-3">
                    <div className="font-mono font-bold text-amber-300">{f.kode}</div>
                    <div className="mt-0.5 text-stone-200 max-w-[200px]">{f.nama}</div>
                  </td>
                  <td className="py-3 pr-3 whitespace-nowrap">
                    <div className="font-metric font-bold text-emerald-300">{f.nilai}</div>
                    <div className="mt-0.5 font-mono text-[11px] text-stone-400">{f.satuan}</div>
                  </td>
                  <td className="py-3 pr-3 text-stone-300 max-w-[170px]">{f.scope || "-"}</td>
                  <td className="py-3 pr-3 max-w-xs text-stone-400 leading-relaxed">
                    <div>{f.sumber}</div>
                    <div className="mt-1 font-mono text-[10.5px] text-amber-200/80">
                      Tahun: {f.data_year || "-"}
                    </div>
                  </td>
                  <td className="py-3 pr-3 font-mono text-[11px] text-stone-300 whitespace-nowrap">
                    {f.gwp_version || "-"}
                  </td>
                  <td className="py-3 pr-3 whitespace-nowrap">
                    <FactorStatusBadge status={f.status} />
                  </td>
                  <td className="py-3 text-[11.5px] text-amber-200/90 max-w-[180px]">
                    {f.replacement_note || <span className="text-stone-500">—</span>}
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

function ChecklistAndQualityTab({ data }) {
  const [catFilter, setCatFilter] = useState("Semua");
  const [statusFilter, setStatusFilter] = useState("Semua");
  const [onlyCore, setOnlyCore] = useState(false);

  const checklist = data.compliance_checklist || {
    baseline_date: "30 November 2026",
    total_items: 0,
    core_items_count: 0,
    summary: {},
    items: [],
  };
  const summary = checklist.summary || {};
  const total = checklist.total_items || checklist.items?.length || 1;
  const indicators = data.quality_indicators || [];

  const filteredItems = useMemo(() => {
    return (checklist.items || []).filter((it) => {
      if (catFilter !== "Semua" && it.category !== catFilter) return false;
      if (statusFilter !== "Semua" && it.status !== statusFilter) return false;
      if (onlyCore && !it.is_core) return false;
      return true;
    });
  }, [checklist.items, catFilter, statusFilter, onlyCore]);

  const summaryBars = [
    { key: "Terpenuhi", color: "bg-emerald-500", text: "text-emerald-300" },
    { key: "Sebagian", color: "bg-amber-400", text: "text-amber-300" },
    { key: "Belum", color: "bg-terracotta-500", text: "text-red-300" },
    { key: "Belum diketahui", color: "bg-stone-600", text: "text-stone-300" },
  ];

  return (
    <div className="space-y-6">
      {/* RINGKASAN CHECKLIST */}
      <GlassCard className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ClipboardCheck className="h-4.5 w-4.5 text-emerald-400" />
            <h2 className="text-base font-bold text-stone-100">
              Pernyataan Kesesuaian ISO 14067 & ISO 22005 ({checklist.total_items} Item)
            </h2>
          </div>
          <span className="font-mono text-xs text-stone-400">
            Baseline: {checklist.baseline_date} · {checklist.core_items_count} item inti
          </span>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {summaryBars.map((sb) => {
            const count = summary[sb.key] ?? 0;
            const pct = Math.round((count / total) * 100);
            return (
              <div
                key={sb.key}
                className="rounded-xl border border-stone-800 bg-stone-950/60 p-3.5"
              >
                <div className="text-xs text-stone-400">{sb.key}</div>
                <div className="mt-1 flex items-baseline gap-2">
                  <span className={`font-metric text-2xl font-bold ${sb.text}`}>{count}</span>
                  <span className="font-mono text-xs text-stone-500">({pct}%)</span>
                </div>
              </div>
            );
          })}
        </div>

        {/* Stacked progress bar */}
        <div className="h-2.5 w-full overflow-hidden rounded-full bg-stone-900 flex">
          {summaryBars.map((sb) => {
            const count = summary[sb.key] ?? 0;
            const widthPct = (count / total) * 100;
            return (
              <div
                key={sb.key}
                style={{ width: `${widthPct}%` }}
                className={sb.color}
                title={`${sb.key}: ${count} item`}
              />
            );
          })}
        </div>

        {/* Filter Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-stone-800/80 pt-3">
          <div className="flex flex-wrap items-center gap-1.5">
            <Filter className="mr-1 h-3.5 w-3.5 text-stone-400" />
            {CHECKLIST_CATEGORIES.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setCatFilter(c)}
                className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
                  catFilter === c
                    ? "border-amber-400/60 bg-amber-500/20 text-amber-200"
                    : "border-stone-800 bg-stone-900/70 text-stone-400 hover:text-stone-200"
                }`}
              >
                {c}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              aria-label="Filter status checklist"
              className="rounded-lg border border-stone-800 bg-stone-900 px-2.5 py-1 text-xs text-stone-200 focus:border-amber-500 focus:outline-none"
            >
              {CHECKLIST_STATUSES.map((st) => (
                <option key={st} value={st}>
                  Status: {st}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => setOnlyCore((prev) => !prev)}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-semibold transition ${
                onlyCore
                  ? "border-emerald-400/60 bg-emerald-500/20 text-emerald-200"
                  : "border-stone-800 bg-stone-900/70 text-stone-300 hover:border-stone-600"
              }`}
            >
              <span>Hanya Item Inti</span>
              <span className="font-mono text-[10px] opacity-80">({checklist.core_items_count})</span>
            </button>
          </div>
        </div>

        {/* Checklist Table */}
        <div className="max-h-[460px] overflow-x-auto overflow-y-auto pr-1">
          <table className="w-full text-left text-xs">
            <thead className="sticky top-0 bg-stone-950/95 border-b border-stone-800 text-[11px] uppercase text-stone-400">
              <tr>
                <th className="py-2.5 pr-3">No</th>
                <th className="py-2.5 pr-3">Kategori</th>
                <th className="py-2.5 pr-3">Persyaratan / Item</th>
                <th className="py-2.5 pr-3">Status</th>
                <th className="py-2.5">Catatan</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-800/70">
              {filteredItems.map((it) => (
                <tr key={it.no} className="hover:bg-stone-900/40 align-top">
                  <td className="py-2.5 pr-3 font-mono font-bold text-stone-400">{it.no}</td>
                  <td className="py-2.5 pr-3 whitespace-nowrap text-stone-300">{it.category}</td>
                  <td className="py-2.5 pr-3">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-medium text-stone-100">{it.title}</span>
                      {it.is_core && (
                        <span className="rounded border border-amber-500/40 bg-amber-500/15 px-1.5 py-0.5 font-mono text-[10px] font-bold text-amber-300">
                          Inti
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="py-2.5 pr-3 whitespace-nowrap">
                    <PillBadge label={it.status} />
                  </td>
                  <td className="py-2.5 text-stone-400 leading-relaxed">{it.note}</td>
                </tr>
              ))}
              {filteredItems.length === 0 && (
                <tr>
                  <td colSpan={5} className="py-6 text-center text-stone-400">
                    Tidak ada item checklist yang cocok dengan filter saat ini.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </GlassCard>

      {/* 9 INDIKATOR MUTU SISTEM */}
      <GlassCard>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Activity className="h-4.5 w-4.5 text-amber-400" />
            <h2 className="text-base font-bold text-stone-100">
              9 Indikator Mutu Sistem (Live Status)
            </h2>
          </div>
          <span className="text-xs text-stone-400">
            Nilai batch audit dan register faktor emisi diambil langsung dari state server aktif.
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-stone-800 text-[11px] uppercase text-stone-400">
              <tr>
                <th className="py-2.5 pr-3">Indikator</th>
                <th className="py-2.5 pr-3">Rumus / Definisi</th>
                <th className="py-2.5 pr-3">Status Saat Ini</th>
                <th className="py-2.5 pr-3">Ambang Target</th>
                <th className="py-2.5">Kondisi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-800/70">
              {indicators.map((ind) => (
                <tr key={ind.id} className="hover:bg-stone-900/40 align-top">
                  <td className="py-3 pr-3 font-semibold text-stone-100 whitespace-nowrap">
                    {ind.name}
                  </td>
                  <td className="py-3 pr-3 font-mono text-[11px] text-stone-400">
                    {ind.formula}
                  </td>
                  <td className="py-3 pr-3 font-medium text-emerald-300">{ind.current_value}</td>
                  <td className="py-3 pr-3 font-mono text-amber-300 whitespace-nowrap">
                    {ind.target}
                  </td>
                  <td className="py-3 whitespace-nowrap">
                    <PillBadge label={ind.status} />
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

function driverTagStyle(tag = "") {
  const s = tag.toLowerCase();
  if (s.includes("bersumber")) {
    return {
      pill: "border-emerald-500/35 bg-emerald-500/15 text-emerald-300",
      bar: "bg-gradient-to-r from-emerald-500 to-emerald-400",
    };
  }
  if (s.includes("asumsi")) {
    return {
      pill: "border-terracotta-500/40 bg-terracotta-500/15 text-red-300",
      bar: "bg-gradient-to-r from-amber-500 to-terracotta-500",
    };
  }
  if (s.includes("cek ulang")) {
    return {
      pill: "border-amber-500/40 bg-amber-500/15 text-amber-300",
      bar: "bg-gradient-to-r from-amber-500 to-amber-300",
    };
  }
  return {
    pill: "border-sky-500/35 bg-sky-500/15 text-sky-300",
    bar: "bg-gradient-to-r from-sky-500 to-sky-400",
  };
}

function ValidationAndRoadmapTab({ data }) {
  const phases = data.roadmap_phases || [];
  const tests = data.validation_plan || [];
  const originLabels = data.standard_meta?.origin_labels || [];
  const vr = data.validation_results || {};
  const testsSummary = vr.tests_summary || [];
  const mc = vr.monte_carlo_v7 || {};
  const mcMetrics = mc.metrics || {};
  const pkg = mcMetrics.g_per_kemasan || {};
  const roast = mcMetrics.per_kg_sangrai || {};
  const totalKg = mcMetrics.total_kgCO2e || {};
  const drivers = mc.uncertainty_drivers || [];
  const maxDriverShare = Math.max(...drivers.map((d) => Number(d.share_pct || 0)), 45);

  return (
    <div className="space-y-6">
      {/* PETA JALAN 4 FASE & 3 GERBANG */}
      <GlassCard>
        <div className="mb-4 flex items-center gap-2">
          <Target className="h-4.5 w-4.5 text-emerald-400" />
          <h2 className="text-base font-bold text-stone-100">
            Peta Jalan 4 Fase & 3 Gerbang Keputusan
          </h2>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {phases.map((p) => {
            const isActive = p.status === "Berjalan";
            const isNext = p.status === "Berikutnya";
            return (
              <div
                key={p.phase}
                className={`rounded-xl border p-4 flex flex-col justify-between gap-3 ${
                  isActive
                    ? "border-emerald-500/50 bg-emerald-500/10"
                    : isNext
                    ? "border-amber-500/40 bg-amber-500/5"
                    : "border-stone-800 bg-stone-950/60"
                }`}
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-bold text-amber-300">
                      FASE {p.phase}
                    </span>
                    <PillBadge label={p.status} />
                  </div>
                  <div className="text-xs font-bold text-stone-100 leading-snug">{p.name}</div>
                  <p className="text-xs leading-relaxed text-stone-300">{p.focus}</p>
                </div>

                <div className="border-t border-stone-800/80 pt-2.5 space-y-1">
                  <div className="text-[11px] font-mono font-bold text-emerald-300">{p.gate}</div>
                  <p className="text-[11px] leading-relaxed text-stone-400">{p.gate_criteria}</p>
                </div>
              </div>
            );
          })}
        </div>
      </GlassCard>

      {/* RINGKASAN HASIL UJI VALIDASI LOKAL */}
      {testsSummary.length > 0 && (
        <GlassCard className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-4.5 w-4.5 text-emerald-400" />
              <h2 className="text-base font-bold text-stone-100">
                Ringkasan Hasil Uji Validasi Lokal (V2, V3, V4, V7, V8)
              </h2>
            </div>
            {vr.executed_at && (
              <span className="font-mono text-xs text-stone-400">
                Dieksekusi: {vr.executed_at}
              </span>
            )}
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {testsSummary.map((item) => (
              <div
                key={item.code}
                className="rounded-xl border border-stone-800 bg-stone-950/65 p-3.5 space-y-2"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono text-xs font-bold text-amber-300">{item.code}</span>
                  <PillBadge label={item.status} />
                </div>
                <div className="text-xs font-bold text-stone-100">{item.name}</div>
                <p className="text-xs leading-relaxed text-stone-300">{item.summary}</p>
              </div>
            ))}
          </div>
        </GlassCard>
      )}

      {/* HASIL MONTE CARLO V7 */}
      {drivers.length > 0 && (
        <GlassCard className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Activity className="h-4.5 w-4.5 text-amber-400" />
              <h2 className="text-base font-bold text-stone-100">
                Hasil Monte Carlo V7 ({fm(mc.iterations, 0)} Iterasi, Aktivitas ±
                {fm(mc.activity_uncertainty_pct, 0)}%, 8 FE Bersumber)
              </h2>
            </div>
            <span className="font-mono text-xs text-stone-400">
              {mc.batches_evaluated || 227} batch valid · {fm(mc.runtime_sec, 1)} detik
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
                Dasar: {fm(pkg.base, 1)} g · P5–P95: {fm(pkg.p5_p95?.[0], 2)}–
                {fm(pkg.p5_p95?.[1], 2)} g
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
                Dasar: {fm(roast.base, 3)} kg · P5–P95: {fm(roast.p5_p95?.[0], 3)}–
                {fm(roast.p5_p95?.[1], 3)} kg
              </div>
            </div>

            <div className="rounded-xl border border-stone-800 bg-stone-950/65 p-3.5">
              <div className="text-[11px] font-mono uppercase tracking-wider text-stone-400">
                Ketidakpastian Relatif
              </div>
              <div className="mt-1 font-metric text-xl font-bold text-amber-300">
                ±{fm(mc.u_rel_pct, 2)}%
              </div>
              <div className="mt-1 text-xs text-stone-200">
                CV {fm(mc.cv_pct, 1)}% (target ambang ±30%)
              </div>
              <div className="mt-0.5 text-[11px] text-stone-400">
                Total agregat: {fm(totalKg.median, 0)} kg (dasar {fm(totalKg.base, 0)} kg)
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-stone-800 bg-stone-950/60 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-stone-200">
                Pemicu Ketidakpastian Utama (Spearman² Dinormalkan)
              </h3>
              <span className="text-[11px] text-stone-400">8 kontributor dominan</span>
            </div>

            <div className="space-y-2.5">
              {drivers.map((d) => {
                const style = driverTagStyle(d.category);
                const widthPct = Math.max(2.5, (Number(d.share_pct || 0) / maxDriverShare) * 100);
                return (
                  <div key={d.label} className="space-y-1">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono font-semibold text-stone-100">{d.label}</span>
                        <span
                          className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${style.pill}`}
                        >
                          {d.category}
                        </span>
                      </div>
                      <span className="font-metric font-bold text-stone-200">
                        {fm(d.share_pct, 1)}%
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-stone-900">
                      <div
                        style={{ width: `${Math.min(100, widthPct)}%` }}
                        className={`h-full rounded-full ${style.bar}`}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {(vr.scope_note || vr.benchmark_boundary_note) && (
            <div className="rounded-xl border border-amber-500/25 bg-amber-500/5 px-4 py-3 text-xs leading-relaxed text-stone-300 space-y-1">
              {vr.scope_note && <p>{vr.scope_note}</p>}
              {vr.benchmark_boundary_note && (
                <p className="text-stone-400">{vr.benchmark_boundary_note}</p>
              )}
            </div>
          )}
        </GlassCard>
      )}

      {/* 12 RENCANA VALIDASI V1-V12 */}
      <GlassCard>
        <div className="mb-3 flex items-center gap-2">
          <ShieldCheck className="h-4.5 w-4.5 text-amber-400" />
          <h2 className="text-base font-bold text-stone-100">
            12 Rencana Uji Validasi & Verifikasi ({tests.length})
          </h2>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-stone-800 text-[11px] uppercase text-stone-400">
              <tr>
                <th className="py-2.5 pr-3">Kode</th>
                <th className="py-2.5 pr-3">Nama Uji</th>
                <th className="py-2.5 pr-3">Status Eksekusi</th>
                <th className="py-2.5 pr-3">Prosedur Singkat</th>
                <th className="py-2.5 pr-3">Kriteria Lulus</th>
                <th className="py-2.5">Bukti</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-800/70">
              {tests.map((t) => (
                <tr key={t.code} className="hover:bg-stone-900/40 align-top">
                  <td className="py-3 pr-3 font-mono font-bold text-amber-300 whitespace-nowrap">
                    {t.code}
                  </td>
                  <td className="py-3 pr-3 font-semibold text-stone-100 min-w-[160px]">{t.name}</td>
                  <td className="py-3 pr-3 whitespace-nowrap">
                    <PillBadge label={t.execution_status || "Terjadwal"} />
                  </td>
                  <td className="py-3 pr-3 text-stone-300 leading-relaxed">{t.procedure}</td>
                  <td className="py-3 pr-3 text-emerald-300 leading-relaxed">{t.pass_criteria}</td>
                  <td className="py-3 text-stone-400 leading-relaxed">{t.evidence}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </GlassCard>

      {/* LABEL ASAL DATA & KETERBATASAN */}
      <div className="grid gap-5 lg:grid-cols-12">
        <GlassCard className="lg:col-span-7">
          <h2 className="mb-3 text-base font-bold text-stone-100">
            Klasifikasi Label Asal Data
          </h2>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-stone-800 text-[11px] uppercase text-stone-400">
                <tr>
                  <th className="py-2 pr-3">Label</th>
                  <th className="py-2 pr-3">Arti</th>
                  <th className="py-2">Kelayakan Tingkat Klaim</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-800/70">
                {originLabels.map((ol) => (
                  <tr key={ol.label} className="align-top">
                    <td className="py-2.5 pr-3 font-mono font-bold text-amber-300 whitespace-nowrap">
                      {ol.label}
                    </td>
                    <td className="py-2.5 pr-3 text-stone-300 leading-relaxed">{ol.meaning}</td>
                    <td className="py-2.5 text-emerald-300 leading-relaxed">
                      {ol.claim_eligibility}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </GlassCard>

        <GlassCard className="lg:col-span-5 border-terracotta-500/30 bg-terracotta-500/5">
          <div className="mb-2.5 flex items-center gap-2 text-sm font-bold text-amber-300">
            <ShieldAlert className="h-4 w-4 text-terracotta-400" />
            Keterbatasan yang Perlu Dicatat
          </div>
          <ul className="space-y-2 text-xs leading-relaxed text-stone-300">
            {(data.limitations || []).map((lim) => (
              <li key={lim}>• {lim}</li>
            ))}
          </ul>
        </GlassCard>
      </div>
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

  const meta = data.standard_meta || {};
  const claim = data.claim_levels || { current_level: 0, target_level: 2, levels: [] };
  const currentLevelObj = claim.levels?.find((l) => l.level === claim.current_level);
  const targetLevelObj = claim.levels?.find((l) => l.level === claim.target_level);

  return (
    <div className="space-y-6">
      {/* HEADER METODOLOGI */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full border border-emerald-500/35 bg-emerald-500/15 px-3 py-0.5 text-xs font-semibold text-emerald-300">
              {meta.cfp_classification || "CFP Parsial · Cradle-to-Customer"}
            </span>
            <span className="rounded-full border border-amber-500/35 bg-amber-500/10 px-3 py-0.5 font-mono text-xs font-medium text-amber-200">
              Versi {meta.version || "v1.1"} · {meta.effective_date || "1 Desember 2026"}
            </span>
            <span className="rounded-full border border-stone-700 bg-stone-900/90 px-3 py-0.5 text-xs text-stone-200">
              Tingkat {claim.current_level} — {currentLevelObj?.name || "Indikatif"} → Target Tingkat{" "}
              {claim.target_level} — {targetLevelObj?.name || "Ditinjau sejawat"}
            </span>
          </div>

          <h1 className="text-2xl font-extrabold text-stone-50">
            Metodologi & Penetapan Standar
          </h1>
          <p className="text-xs text-stone-400">
            Kerangka acuan ISO 14067 & ISO 22005, register faktor emisi berversi, checklist
            kesesuaian, indikator mutu, serta peta jalan validasi.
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

      {/* 4 SUB-TAB SWITCHER */}
      <div className="flex flex-wrap gap-2 border-b border-stone-800/90 pb-3">
        {SUB_TABS.map((tab) => {
          const Icon = tab.icon;
          const active = subTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSubTab(tab.id)}
              className={`inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-semibold transition ${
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

      {subTab === "standards" && <StandardsAndRulesTab data={data} />}
      {subTab === "factors" && <FactorsAndFormulasTab data={data} />}
      {subTab === "checklist" && <ChecklistAndQualityTab data={data} />}
      {subTab === "roadmap" && <ValidationAndRoadmapTab data={data} />}
    </div>
  );
}
