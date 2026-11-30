import React, { useEffect, useState } from "react";
import QRCode from "qrcode";
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  Coffee,
  Copy,
  Download,
  FlipHorizontal2,
  MapPin,
  QrCode,
  RotateCcw,
  Search,
} from "lucide-react";
import { getBatchDetail } from "../api/client";
import { AuditBadge, IntensityBadge } from "../components/ui/StatusBadge";
import PassportCard3D from "../components/three/PassportCard3D";
import { STAGE_COLORS, fm, fmtDate } from "../utils/format";

export default function PublicPassportPage({ fgId, onNavigate }) {
  const [detail, setDetail] = useState(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [error, setError] = useState("");
  const [lookupInput, setLookupInput] = useState(fgId || "");

  const [activeStage, setActiveStage] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [resetSignal, setResetSignal] = useState(0);

  const [qrDataUrl, setQrDataUrl] = useState("");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setLookupInput(fgId || "");
    if (!fgId) {
      setLoading(false);
      setNotFound(true);
      return undefined;
    }

    let active = true;
    setLoading(true);
    setNotFound(false);
    setError("");
    setDetail(null);

    getBatchDetail(fgId)
      .then((res) => {
        if (!active) return;
        setDetail(res);
        setLoading(false);
      })
      .catch((err) => {
        if (!active) return;
        if (err.status === 404) {
          setNotFound(true);
        } else {
          setError(err.message || "Gagal memuat data paspor");
        }
        setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [fgId]);

  useEffect(() => {
    if (!detail?.qr_payload) return undefined;
    let active = true;
    QRCode.toDataURL(detail.qr_payload, {
      width: 320,
      margin: 2,
      color: { dark: "#0c0a09", light: "#ffffff" },
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        if (active) setQrDataUrl("");
      });
    return () => {
      active = false;
    };
  }, [detail?.qr_payload]);

  const handleSearchOther = (e) => {
    e.preventDefault();
    const code = lookupInput.trim();
    if (!code) return;
    onNavigate(`/?batch=${encodeURIComponent(code)}`);
  };

  const handleCopyPayload = () => {
    if (!detail?.qr_payload) return;
    navigator.clipboard?.writeText(detail.qr_payload);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleDownloadQr = () => {
    if (!qrDataUrl || !detail) return;
    const link = document.createElement("a");
    link.href = qrDataUrl;
    link.download = `qr_${detail.fg_id}.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const stages = detail?.karbon?.tahap || [];
  const stageObj = stages[activeStage];

  return (
    <div className="min-h-screen pb-14">
      {/* Compact Public Consumer Header */}
      <header className="sticky top-3 z-40 mx-auto max-w-6xl px-4">
        <div className="glass-nav flex flex-wrap items-center justify-between gap-3 rounded-2xl px-4 py-2.5 shadow-2xl">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-amber-500/35 bg-gradient-to-br from-amber-500/25 to-emerald-500/20">
              <Coffee className="h-4.5 w-4.5 text-amber-400" />
            </div>
            <div>
              <div className="flex items-center gap-1.5 text-sm font-bold text-stone-100">
                <span>AgroTrace</span>
                <span className="rounded border border-emerald-500/30 bg-emerald-500/15 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-emerald-300">
                  PASPOR PUBLIK
                </span>
              </div>
              <p className="text-[11px] text-stone-400">Verifikasi Ketertelusuran & Jejak Karbon</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <form onSubmit={handleSearchOther} className="hidden sm:flex items-center gap-1.5">
              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-stone-500" />
                <input
                  type="text"
                  value={lookupInput}
                  onChange={(e) => setLookupInput(e.target.value)}
                  placeholder="Cari kode batch..."
                  className="w-40 rounded-xl border border-stone-700/80 bg-stone-900/90 py-1.5 pl-8 pr-2.5 font-mono text-xs text-stone-100 focus:border-emerald-500 focus:outline-none"
                />
              </div>
              <button
                type="submit"
                className="rounded-xl border border-stone-700 bg-stone-900 px-2.5 py-1.5 text-xs font-medium text-stone-200 hover:border-emerald-500/40"
              >
                Cek
              </button>
            </form>

            <a
              href="/"
              onClick={(e) => {
                e.preventDefault();
                onNavigate("/");
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-stone-700 bg-stone-900/80 px-3 py-1.5 text-xs font-semibold text-stone-200 hover:border-amber-500/40 hover:text-amber-300"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Portal AgroTrace
            </a>
          </div>
        </div>
      </header>

      <main className="mx-auto mt-6 max-w-6xl px-4 space-y-6">
        {loading && (
          <div className="grid gap-5 lg:grid-cols-12">
            <div className="glass-card rounded-2xl p-6 lg:col-span-6">
              <div className="h-72 animate-pulse rounded-xl bg-stone-800/70" />
            </div>
            <div className="glass-card rounded-2xl p-6 lg:col-span-6 space-y-4">
              <div className="h-7 w-48 animate-pulse rounded-xl bg-stone-800/70" />
              <div className="h-20 animate-pulse rounded-xl bg-stone-800/70" />
              <div className="h-28 animate-pulse rounded-xl bg-stone-800/70" />
            </div>
          </div>
        )}

        {!loading && notFound && (
          <div className="glass-card mx-auto max-w-lg rounded-2xl border border-amber-500/30 p-7 text-center space-y-4">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-amber-500/35 bg-amber-500/15">
              <AlertTriangle className="h-6 w-6 text-amber-400" />
            </div>
            <div>
              <h1 className="text-xl font-extrabold text-stone-50">Paspor Batch Tidak Ditemukan</h1>
              <p className="mt-1.5 text-xs leading-relaxed text-stone-400">
                Kode batch <code className="font-mono text-amber-300">{fgId}</code> tidak tersedia
                di basis data AgroTrace. Periksa kembali kode pada label kemasan Anda.
              </p>
            </div>
            <form onSubmit={handleSearchOther} className="flex gap-2">
              <input
                type="text"
                value={lookupInput}
                onChange={(e) => setLookupInput(e.target.value)}
                placeholder="Contoh: FG-GYO-2601-008"
                className="flex-1 rounded-xl border border-stone-700 bg-stone-900 px-3 py-2 font-mono text-xs text-stone-100 focus:border-emerald-500 focus:outline-none"
              />
              <button
                type="submit"
                className="rounded-xl bg-emerald-500 px-4 py-2 text-xs font-bold text-stone-950"
              >
                Cari Lagi
              </button>
            </form>
            <button
              type="button"
              onClick={() => onNavigate("/")}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-300 hover:underline"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Kembali ke Portal AgroTrace
            </button>
          </div>
        )}

        {!loading && error && (
          <div className="glass-card rounded-2xl border border-terracotta-500/40 bg-red-950/20 p-5 text-sm text-red-200">
            {error}
          </div>
        )}

        {!loading && detail && (
          <>
            {/* Top Bento: 3D Passport Card + Summary + 2D QR */}
            <div className="grid gap-5 lg:grid-cols-12">
              <div className="glass-card rounded-2xl p-5 lg:col-span-6 flex flex-col justify-between gap-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-sm font-bold uppercase tracking-wider text-amber-300">
                      Paspor Karbon Digital 3D
                    </h2>
                    <p className="text-xs text-stone-400">
                      Putar bebas atau balik kartu untuk ringkasan 6 tahap
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setFlipped((f) => !f)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-amber-500/35 bg-amber-500/10 px-3 py-1.5 text-xs font-semibold text-amber-200 hover:bg-amber-500/20"
                    >
                      <FlipHorizontal2 className="h-3.5 w-3.5" />
                      {flipped ? "Sisi Depan" : "Balik Kartu"}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setFlipped(false);
                        setResetSignal((n) => n + 1);
                      }}
                      title="Reset sudut 3D"
                      className="inline-flex items-center gap-1 rounded-xl border border-stone-700 bg-stone-900/70 px-2.5 py-1.5 text-xs text-stone-300 hover:border-stone-500"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
                <PassportCard3D batch={detail} flipped={flipped} resetSignal={resetSignal} />
              </div>

              <div className="glass-card rounded-2xl p-5 lg:col-span-6 flex flex-col justify-between gap-4">
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <AuditBadge status={detail.status_audit} />
                    <IntensityBadge category={detail.kategori} />
                  </div>

                  <div>
                    <h1 className="font-metric text-2xl font-extrabold text-stone-50">
                      {detail.fg_id}
                    </h1>
                    <p className="text-xs text-stone-400">{detail.produk}</p>
                  </div>

                  <p className="text-sm leading-relaxed text-stone-300">
                    Batch ini berisi <strong className="text-stone-100">{fm(detail.jumlah_kemasan, 0)} kemasan</strong>{" "}
                    (dikemas {fmtDate(detail.tgl_kemas)}). Kopinya dipanen dari{" "}
                    <strong className="text-stone-100">{detail.summary.petani_count} petani</strong> di{" "}
                    {detail.summary.kabupaten_list.join(" & ")}, dijemur natural rata-rata{" "}
                    <strong className="text-stone-100">{fm(detail.summary.avg_lama_jemur_hari, 1)} hari</strong>,
                    dan memiliki skor cupping green bean{" "}
                    <strong className="font-metric text-amber-300">
                      {fm(detail.summary.skor_cupping, 2)}
                    </strong>
                    .
                  </p>

                  <div className="grid grid-cols-3 gap-3">
                    <div className="rounded-xl border border-stone-800 bg-stone-950/60 p-3">
                      <div className="text-[11px] text-stone-400">Emisi Batch</div>
                      <div className="mt-1 font-metric text-lg font-bold text-stone-100">
                        {fm(detail.karbon.total, 1)} kg
                      </div>
                      <div className="text-[10px] text-stone-500">CO₂e total</div>
                    </div>
                    <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/5 p-3">
                      <div className="text-[11px] text-emerald-300">Per Kemasan 200 g</div>
                      <div className="mt-1 font-metric text-lg font-bold text-emerald-300">
                        {fm(detail.karbon.g_per_kemasan, 0)} g
                      </div>
                      <div className="text-[10px] text-stone-400">CO₂e / pouch</div>
                    </div>
                    <div className="rounded-xl border border-stone-800 bg-stone-950/60 p-3">
                      <div className="text-[11px] text-stone-400">Intensitas</div>
                      <div className="mt-1 font-metric text-lg font-bold text-amber-300">
                        {fm(detail.karbon.per_kg, 2)}
                      </div>
                      <div className="text-[10px] text-stone-500">kg CO₂e / kg sangrai</div>
                    </div>
                  </div>

                  {detail.failed_rules?.length > 0 && (
                    <div className="rounded-xl border border-terracotta-500/40 bg-terracotta-500/10 p-3 text-xs text-red-200">
                      <div className="mb-1 flex items-center gap-1.5 font-semibold text-red-300">
                        <AlertTriangle className="h-3.5 w-3.5" />
                        Catatan Audit ({detail.failed_rules.length})
                      </div>
                      <ul className="space-y-0.5">
                        {detail.failed_rules.map((r) => (
                          <li key={r.code}>
                            <span className="font-mono font-bold">{r.code}:</span> {r.aturan} (
                            {r.catatan})
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>

                {/* 2D QR Code Block */}
                <div className="rounded-xl border border-stone-800 bg-stone-950/70 p-3.5">
                  <div className="flex flex-wrap items-center gap-3">
                    {qrDataUrl && (
                      <div className="shrink-0 rounded-lg bg-white p-1.5 shadow">
                        <img
                          src={qrDataUrl}
                          alt={`QR Passport ${detail.fg_id}`}
                          className="h-20 w-20 block"
                        />
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 text-xs font-semibold text-stone-200">
                        <QrCode className="h-3.5 w-3.5 text-amber-400" />
                        QR Verifikasi Produk
                      </div>
                      <p className="mt-0.5 break-all font-mono text-[11px] text-stone-400">
                        {detail.qr_payload}
                      </p>
                      <div className="mt-2 flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={handleDownloadQr}
                          disabled={!qrDataUrl}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/35 bg-emerald-500/20 px-3 py-1 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/30 disabled:opacity-50"
                        >
                          <Download className="h-3.5 w-3.5" />
                          Download QR (PNG)
                        </button>
                        <button
                          type="button"
                          onClick={handleCopyPayload}
                          className="inline-flex items-center gap-1 rounded-lg border border-stone-700 bg-stone-900 px-2.5 py-1 text-xs text-stone-300 hover:border-stone-500"
                        >
                          {copied ? (
                            <>
                              <Check className="h-3.5 w-3.5 text-emerald-400" />
                              Tersalin
                            </>
                          ) : (
                            <>
                              <Copy className="h-3.5 w-3.5" />
                              Salin Link
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* 6-Stage Traceability Timeline */}
            <div className="glass-card rounded-2xl p-5 space-y-5">
              <div>
                <h2 className="text-base font-bold text-stone-100">
                  Linimasa Ketertelusuran Rantai Pasok (6 Tahap)
                </h2>
                <p className="text-xs text-stone-400">
                  Klik setiap tahap untuk menelusuri asal petani, proses, dan kontribusi emisinya
                </p>
              </div>

              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
                {stages.map((st, idx) => {
                  const active = activeStage === idx;
                  return (
                    <button
                      key={st.index}
                      type="button"
                      onClick={() => setActiveStage(idx)}
                      className={`rounded-xl border p-3 text-left transition ${
                        active
                          ? "border-amber-400/70 bg-gradient-to-br from-amber-500/15 to-emerald-500/10 shadow-glow"
                          : "border-stone-800 bg-stone-950/50 hover:border-stone-700"
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span
                          className="flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold text-stone-950"
                          style={{ backgroundColor: STAGE_COLORS[idx] }}
                        >
                          {idx + 1}
                        </span>
                        <span className="font-metric text-[11px] text-stone-400">
                          {fm(st.share_pct, 0)}%
                        </span>
                      </div>
                      <div className="mt-2 text-xs font-semibold text-stone-100">{st.name}</div>
                      <div className="font-metric text-xs font-bold text-amber-300">
                        {fm(st.total_kg_co2e, 2)} kg
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="grid gap-5 lg:grid-cols-12">
                <div className="rounded-xl border border-stone-800/90 bg-stone-950/55 p-4 lg:col-span-8">
                  {activeStage === 0 && (
                    <div>
                      <h3 className="mb-3 text-sm font-bold text-stone-100">
                        Panen & Angkut: Asal Kebun Gayo ({detail.stages_data.panen.length} Lot)
                      </h3>
                      <div className="grid gap-3 sm:grid-cols-2">
                        {detail.stages_data.panen.map((h) => (
                          <div
                            key={h.harvest_id}
                            className="rounded-xl border border-stone-800 bg-stone-900/70 p-3 text-xs space-y-1.5"
                          >
                            <div className="flex items-center justify-between">
                              <span className="font-mono font-bold text-amber-300">
                                {h.harvest_id} · {h.petani}
                              </span>
                              <span className="rounded bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-300">
                                {h.praktik_budidaya}
                              </span>
                            </div>
                            <div className="flex items-center gap-1 text-stone-400">
                              <MapPin className="h-3 w-3" />
                              {h.desa}, {h.kabupaten} · {h.ketinggian_mdpl} mdpl · {h.varietas}
                            </div>
                            <div className="text-[11px] font-mono text-stone-300">
                              Panen {fmtDate(h.tgl_panen)} · {fm(h.berat_ceri_kg, 0)} kg ceri
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {activeStage === 1 && (
                    <div>
                      <h3 className="mb-2 text-sm font-bold text-stone-100">
                        Pascapanen: Penjemuran Natural Matahari
                      </h3>
                      <div className="grid gap-2.5 sm:grid-cols-2">
                        {detail.stages_data.pascapanen.map((p) => (
                          <div
                            key={p.harvest_id}
                            className="rounded-xl border border-stone-800 bg-stone-900/70 p-3 text-xs space-y-1"
                          >
                            <div className="font-mono font-bold text-amber-300">{p.harvest_id}</div>
                            <div className="text-stone-300">{p.metode_jemur}</div>
                            <div className="font-mono text-[11px] text-stone-400">
                              {fmtDate(p.tgl_mulai_jemur)} – {fmtDate(p.tgl_selesai_jemur)} (
                              {p.lama_jemur_hari} hari) · KA {fm(p.kadar_air_kering_persen, 1)}%
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {activeStage === 2 && (
                    <div>
                      <h3 className="mb-3 text-sm font-bold text-stone-100">
                        Green Bean: {detail.stages_data.green.green_id}
                      </h3>
                      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                        {[
                          ["Tanggal hulling", fmtDate(detail.stages_data.green.tgl_hulling)],
                          ["Berat green bean", `${fm(detail.stages_data.green.berat_green_kg, 1)} kg`],
                          ["Rendemen", `${fm(detail.stages_data.green.rendemen_persen, 1)}%`],
                          ["Ukuran ayakan", detail.stages_data.green.ukuran_ayakan],
                          ["Kadar air", `${fm(detail.stages_data.green.kadar_air_green_persen, 1)}%`],
                          ["Skor cupping", fm(detail.stages_data.green.skor_cupping, 2)],
                        ].map(([k, v]) => (
                          <div key={k} className="rounded-xl border border-stone-800 bg-stone-900/70 p-3">
                            <div className="text-[11px] text-stone-400">{k}</div>
                            <div className="mt-0.5 font-metric text-sm font-bold text-stone-100">{v}</div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {activeStage === 3 && (
                    <div>
                      <h3 className="mb-3 text-sm font-bold text-stone-100">
                        Roasting ({detail.stages_data.roasting.length} Batch ·{" "}
                        {fm(detail.karbon.kg_sangrai, 2)} kg Sangrai)
                      </h3>
                      <div className="space-y-2">
                        {detail.stages_data.roasting.map((r) => (
                          <div
                            key={r.roast_id}
                            className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-stone-800 bg-stone-900/70 p-3 text-xs"
                          >
                            <div>
                              <span className="font-mono font-bold text-amber-300">{r.roast_id}</span>
                              <span className="ml-2 text-stone-400">
                                {fmtDate(r.tgl_roasting)} · {r.mesin} ({r.level})
                              </span>
                            </div>
                            <div className="font-mono text-stone-200">
                              {fm(r.muatan_green_kg, 1)} kg → {fm(r.berat_sangrai_kg, 2)} kg (susut{" "}
                              {fm(r.susut_persen, 1)}%)
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {activeStage === 4 && (
                    <div>
                      <h3 className="mb-3 text-sm font-bold text-stone-100">Pengemasan 200 g</h3>
                      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                        {[
                          ["Tanggal Kemas", fmtDate(detail.stages_data.kemas.tgl_kemas)],
                          ["Jumlah Kemasan", `${fm(detail.stages_data.kemas.jumlah_kemasan, 0)} pcs`],
                          ["Kedaluwarsa", fmtDate(detail.stages_data.kemas.tgl_kedaluwarsa)],
                        ].map(([k, v]) => (
                          <div key={k} className="rounded-xl border border-stone-800 bg-stone-900/70 p-3">
                            <div className="text-[11px] text-stone-400">{k}</div>
                            <div className="mt-0.5 font-metric text-sm font-bold text-stone-100">{v}</div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {activeStage === 5 && (
                    <div>
                      <h3 className="mb-3 text-sm font-bold text-stone-100">Distribusi</h3>
                      <div className="grid gap-3 sm:grid-cols-3">
                        {[
                          ["Tujuan", detail.stages_data.distribusi.tujuan_distribusi],
                          ["Tanggal Kirim", fmtDate(detail.stages_data.distribusi.tgl_kirim)],
                          ["Jarak Angkut", `${fm(detail.stages_data.distribusi.jarak_km, 0)} km`],
                        ].map(([k, v]) => (
                          <div key={k} className="rounded-xl border border-stone-800 bg-stone-900/70 p-3">
                            <div className="text-[11px] text-stone-400">{k}</div>
                            <div className="mt-0.5 font-metric text-sm font-bold text-stone-100">{v}</div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                {/* Stage Carbon Share */}
                <div className="rounded-xl border border-stone-800/90 bg-stone-950/55 p-4 lg:col-span-4 space-y-4">
                  <div>
                    <div className="text-xs text-stone-400">Emisi Tahap {activeStage + 1}</div>
                    <div className="mt-1 font-metric text-2xl font-bold text-amber-300">
                      {fm(stageObj?.total_kg_co2e, 2)} kg CO₂e
                    </div>
                    <div className="text-xs text-emerald-400">
                      {fm(stageObj?.share_pct, 1)}% dari total batch
                    </div>
                  </div>
                  <div className="space-y-2.5">
                    {stageObj?.components?.map((c) => {
                      const pct = stageObj.total_kg_co2e
                        ? (c.kg_co2e / stageObj.total_kg_co2e) * 100
                        : 0;
                      return (
                        <div key={c.key}>
                          <div className="flex justify-between text-xs">
                            <span className="text-stone-300">{c.label}</span>
                            <span className="font-metric text-stone-100">{fm(c.kg_co2e, 2)} kg</span>
                          </div>
                          <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-stone-800">
                            <div
                              className="h-full rounded-full"
                              style={{
                                width: `${Math.min(100, pct)}%`,
                                backgroundColor: STAGE_COLORS[activeStage],
                              }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>

            <div className="rounded-xl border border-stone-800 bg-stone-900/50 px-4 py-3 text-xs leading-relaxed text-stone-400">
              {detail.catatan}
            </div>
          </>
        )}
      </main>
    </div>
  );
}
