import React, { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertTriangle,
  CheckCircle2,
  Loader2,
  Package,
  PlusCircle,
  Sparkles,
  Sprout,
  Truck,
  Wand2,
  X,
} from "lucide-react";
import { createBatch, getBatchFormOptions } from "../api/client";
import { fm } from "../utils/format";

function addDays(isoDate, days) {
  if (!isoDate) return "";
  const dt = new Date(`${isoDate}T00:00:00`);
  if (Number.isNaN(dt.getTime())) return "";
  dt.setDate(dt.getDate() + days);
  return dt.toISOString().slice(0, 10);
}

function buildDemoForm(options) {
  const today = new Date().toISOString().slice(0, 10);
  const tglKirim = today;
  const tglKemas = addDays(tglKirim, -4);
  const tglRoasting = addDays(tglKemas, -3);
  const tglHulling = addDays(tglRoasting, -35);
  const tglSelesaiJemur = addDays(tglHulling, -12);
  const lamaJemur = 18;
  const tglMulaiJemur = addDays(tglSelesaiJemur, -lamaJemur);
  const tglPanen = addDays(tglMulaiJemur, -1);

  const firstFarm = options?.farms?.[0];
  return {
    farmMode: firstFarm ? "existing" : "new",
    farm_id: firstFarm?.farm_id || "",
    petani: firstFarm?.petani || "Pak Arjuna Gayo",
    kabupaten: firstFarm?.kabupaten || "Aceh Tengah",
    desa: firstFarm?.desa || "Bebesen",
    lat: firstFarm?.lat ?? 4.625,
    lon: firstFarm?.lon ?? 96.835,
    ketinggian_mdpl: firstFarm?.ketinggian_mdpl ?? 1450,
    luas_ha: firstFarm?.luas_ha ?? 2.2,
    varietas: firstFarm?.varietas || "Gayo 1",
    praktik_budidaya: firstFarm?.praktik_budidaya || "Organik",

    tgl_panen: tglPanen,
    berat_ceri_kg: 650,
    ceri_merah_persen: 94.5,
    ceri_apung_persen: 1.5,
    tgl_mulai_jemur: tglMulaiJemur,
    lama_jemur_hari: lamaJemur,
    tgl_selesai_jemur: tglSelesaiJemur,
    metode_jemur: "Para-para (raised bed)",
    kadar_air_kering_persen: 11.6,
    pupuk_n_kg: 3.1,
    solar_angkut_liter: 9.5,
    listrik_sortasi_kwh: 2.8,

    tgl_hulling: tglHulling,
    berat_green_kg: 130,
    ukuran_ayakan: "Screen 17",
    cacat_per_300g: 4,
    kadar_air_green_persen: 11.4,
    skor_cupping: 86.25,
    gudang: "Gudang Green Bean Takengon",
    listrik_hulling_kwh: 6.8,
    listrik_gudang_kwh: 1.9,

    tgl_roasting: tglRoasting,
    mesin: "Roaster drum 15 kg",
    level: "Medium",
    muatan_green_kg: 14,
    suhu_charge_c: 198,
    suhu_drop_c: 212,
    durasi_menit: 12.6,
    susut_persen: 14.5,
    lpg_kg: 0.84,
    listrik_roasting_kwh: 1.54,

    fg_id: "",
    produk: "Kopi Arabika Gayo Natural - Medium Roast - 200 g",
    tgl_kemas: tglKemas,
    jumlah_kemasan: 58,
    tgl_kedaluwarsa: addDays(tglKemas, 270),
    film_kg: 0.696,
    kardus_kg: 1.276,
    listrik_kemas_kwh: 0.35,
    tujuan_distribusi: "Toko Kopi Bogor",
    tgl_kirim: tglKirim,
    jarak_km: 2250,
  };
}

const STEPS = [
  { id: 0, title: "1. Kebun & Panen", icon: Sprout },
  { id: 1, title: "2. Green & Roasting", icon: Package },
  { id: 2, title: "3. Kemas & Distribusi", icon: Truck },
];

export default function AddBatchModal({ open, onClose, onCreated }) {
  const [step, setStep] = useState(0);
  const [options, setOptions] = useState(null);
  const [form, setForm] = useState(() => buildDemoForm(null));
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open) return;
    setError("");
    setStep(0);
    getBatchFormOptions()
      .then((res) => {
        setOptions(res);
        setForm((prev) => {
          if (prev.farmMode === "existing" && !prev.farm_id && res?.farms?.length) {
            const f = res.farms[0];
            return {
              ...prev,
              farm_id: f.farm_id,
              petani: f.petani,
              kabupaten: f.kabupaten,
              desa: f.desa,
              lat: f.lat,
              lon: f.lon,
              ketinggian_mdpl: f.ketinggian_mdpl,
              luas_ha: f.luas_ha,
              varietas: f.varietas,
              praktik_budidaya: f.praktik_budidaya,
            };
          }
          return prev;
        });
      })
      .catch(() => {});
  }, [open]);

  const setField = (key, value) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  const handleSelectExistingFarm = (farmId) => {
    const f = options?.farms?.find((item) => item.farm_id === farmId);
    if (!f) return;
    setForm((prev) => ({
      ...prev,
      farmMode: "existing",
      farm_id: f.farm_id,
      petani: f.petani,
      kabupaten: f.kabupaten,
      desa: f.desa,
      lat: f.lat,
      lon: f.lon,
      ketinggian_mdpl: f.ketinggian_mdpl,
      luas_ha: f.luas_ha,
      varietas: f.varietas,
      praktik_budidaya: f.praktik_budidaya,
    }));
  };

  const handleSelectLocationPreset = (idxStr) => {
    const loc = options?.gayo_locations?.[Number(idxStr)];
    if (!loc) return;
    setForm((prev) => ({
      ...prev,
      kabupaten: loc.kabupaten,
      desa: loc.desa,
      lat: loc.lat,
      lon: loc.lon,
    }));
  };

  const handleSelectDestination = (destName) => {
    const preset = options?.destinations?.find((d) => d.tujuan === destName);
    setForm((prev) => ({
      ...prev,
      tujuan_distribusi: destName,
      jarak_km: preset ? preset.jarak_km : prev.jarak_km,
    }));
  };

  // Real-time derived metrics & audit pre-check
  const preview = useMemo(() => {
    const ceri = Number(form.berat_ceri_kg) || 0;
    const green = Number(form.berat_green_kg) || 0;
    const muatan = Number(form.muatan_green_kg) || 0;
    const susut = Number(form.susut_persen) || 0;
    const sangrai = Number((muatan * (1 - susut / 100)).toFixed(2));
    const maxKemasan = Math.floor((sangrai * 1000) / 200);
    const estKemasan = Math.max(1, Math.floor((sangrai * 1000 * 0.98) / 200));
    const kemasan = Number(form.jumlah_kemasan) || estKemasan;
    const rendemen = ceri > 0 ? Number(((green / ceri) * 100).toFixed(1)) : 0;
    const kaGreen = Number(form.kadar_air_green_persen) || 0;

    const datesValid =
      form.tgl_panen <= form.tgl_mulai_jemur &&
      form.tgl_mulai_jemur <= form.tgl_selesai_jemur &&
      form.tgl_selesai_jemur <= form.tgl_hulling &&
      form.tgl_hulling <= form.tgl_roasting &&
      form.tgl_roasting <= form.tgl_kemas &&
      form.tgl_kemas <= form.tgl_kirim &&
      form.tgl_kemas <= form.tgl_kedaluwarsa;

    const massValid = muatan > 0 && muatan <= green && kemasan * 0.2 <= sangrai + 1e-6;
    const rendemenOk = rendemen >= 15 && rendemen <= 25;
    const susutOk = susut >= 10 && susut <= 20;
    const kaOk = kaGreen <= 12.5;

    return {
      rendemen,
      sangrai,
      maxKemasan,
      estKemasan,
      kemasan,
      datesValid,
      massValid,
      rendemenOk,
      susutOk,
      kaOk,
      allLikelyPass: datesValid && massValid && rendemenOk && susutOk && kaOk,
    };
  }, [form]);

  const handleAutoPackaging = () => {
    const packs = preview.estKemasan;
    setForm((prev) => ({
      ...prev,
      jumlah_kemasan: packs,
      film_kg: Number((packs * 0.012).toFixed(3)),
      kardus_kg: Number((packs * 0.022).toFixed(3)),
      listrik_kemas_kwh: Number((packs * 0.006).toFixed(2)),
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    if (Number(form.muatan_green_kg) > Number(form.berat_green_kg)) {
      setError("Muatan green bean roasting tidak boleh melebihi berat green bean lot.");
      setStep(1);
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        fg_id: form.fg_id.trim() || null,
        produk: form.produk,
        is_custom: true,
        farm_id: form.farmMode === "existing" && form.farm_id ? form.farm_id : null,
        petani: form.petani,
        kabupaten: form.kabupaten,
        desa: form.desa,
        lat: Number(form.lat),
        lon: Number(form.lon),
        ketinggian_mdpl: Number(form.ketinggian_mdpl),
        luas_ha: Number(form.luas_ha),
        varietas: form.varietas,
        praktik_budidaya: form.praktik_budidaya,

        tgl_panen: form.tgl_panen,
        berat_ceri_kg: Number(form.berat_ceri_kg),
        ceri_merah_persen: Number(form.ceri_merah_persen),
        ceri_apung_persen: Number(form.ceri_apung_persen),
        tgl_mulai_jemur: form.tgl_mulai_jemur || null,
        lama_jemur_hari: Number(form.lama_jemur_hari),
        tgl_selesai_jemur: form.tgl_selesai_jemur || null,
        metode_jemur: form.metode_jemur,
        kadar_air_kering_persen: Number(form.kadar_air_kering_persen),
        pupuk_n_kg: Number(form.pupuk_n_kg),
        solar_angkut_liter: Number(form.solar_angkut_liter),
        listrik_sortasi_kwh: Number(form.listrik_sortasi_kwh),

        tgl_hulling: form.tgl_hulling,
        berat_green_kg: Number(form.berat_green_kg),
        ukuran_ayakan: form.ukuran_ayakan,
        cacat_per_300g: Number(form.cacat_per_300g),
        kadar_air_green_persen: Number(form.kadar_air_green_persen),
        skor_cupping: Number(form.skor_cupping),
        gudang: form.gudang,
        listrik_hulling_kwh: Number(form.listrik_hulling_kwh),
        listrik_gudang_kwh: Number(form.listrik_gudang_kwh),

        tgl_roasting: form.tgl_roasting,
        mesin: form.mesin,
        level: form.level,
        muatan_green_kg: Number(form.muatan_green_kg),
        suhu_charge_c: Number(form.suhu_charge_c),
        suhu_drop_c: Number(form.suhu_drop_c),
        durasi_menit: Number(form.durasi_menit),
        susut_persen: Number(form.susut_persen),
        berat_sangrai_kg: preview.sangrai,
        lpg_kg: Number(form.lpg_kg),
        listrik_roasting_kwh: Number(form.listrik_roasting_kwh),

        tgl_kemas: form.tgl_kemas,
        jumlah_kemasan: Number(form.jumlah_kemasan) || null,
        tgl_kedaluwarsa: form.tgl_kedaluwarsa || null,
        film_kg: form.film_kg === "" ? null : Number(form.film_kg),
        kardus_kg: form.kardus_kg === "" ? null : Number(form.kardus_kg),
        listrik_kemas_kwh: form.listrik_kemas_kwh === "" ? null : Number(form.listrik_kemas_kwh),
        tujuan_distribusi: form.tujuan_distribusi,
        tgl_kirim: form.tgl_kirim || null,
        jarak_km: Number(form.jarak_km),
      };

      const created = await createBatch(payload);
      onCreated(created);
    } catch (err) {
      setError(err.message || "Gagal menyimpan batch baru");
    } finally {
      setSubmitting(false);
    }
  };

  const inputCls =
    "w-full rounded-xl border border-stone-700/80 bg-stone-900/90 px-3 py-2 text-xs text-stone-100 placeholder:text-stone-500 focus:border-amber-500 focus:outline-none";
  const labelCls = "mb-1 block text-[11px] font-medium text-stone-400";

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black/75 p-3 sm:p-5 backdrop-blur-md"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 12 }}
            transition={{ duration: 0.2 }}
            className="glass-card flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-amber-500/30 shadow-2xl"
          >
            {/* Header */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-800 bg-stone-950/70 px-5 py-4">
              <div>
                <div className="flex items-center gap-2">
                  <PlusCircle className="h-5 w-5 text-emerald-400" />
                  <h2 className="text-lg font-extrabold text-stone-50">Tambah Batch Paspor Baru</h2>
                </div>
                <p className="mt-0.5 text-xs text-stone-400">
                  Input aktivitas 6 tahap rantai pasok — karbon & 8 aturan audit dihitung otomatis oleh{" "}
                  <code className="font-mono text-amber-300">agrotrace_lib.py</code>
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setForm(buildDemoForm(options));
                    setError("");
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-amber-500/40 bg-amber-500/15 px-3 py-1.5 text-xs font-semibold text-amber-200 transition hover:bg-amber-500/25"
                >
                  <Wand2 className="h-3.5 w-3.5" />
                  Isi Contoh Data (Demo)
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-xl border border-stone-700 bg-stone-900 p-1.5 text-stone-400 hover:text-stone-100"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Step Tabs */}
            <div className="grid grid-cols-3 gap-2 border-b border-stone-800/80 bg-stone-950/40 px-5 py-3">
              {STEPS.map((s) => {
                const Icon = s.icon;
                const active = step === s.id;
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => setStep(s.id)}
                    className={`flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                      active
                        ? "border-amber-400/70 bg-gradient-to-r from-amber-500/20 to-emerald-500/15 text-amber-200"
                        : "border-stone-800 bg-stone-900/50 text-stone-400 hover:text-stone-200"
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    <span className="truncate">{s.title}</span>
                  </button>
                );
              })}
            </div>

            {/* Form Body */}
            <form onSubmit={handleSubmit} className="flex flex-1 flex-col overflow-hidden">
              <div className="flex-1 space-y-5 overflow-y-auto px-5 py-5">
                {step === 0 && (
                  <div className="space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-xs font-bold uppercase tracking-wider text-emerald-300">
                        Asal Kebun & Petani Gayo
                      </h3>
                      <div className="inline-flex rounded-xl border border-stone-800 bg-stone-950 p-1 text-xs">
                        <button
                          type="button"
                          onClick={() => setField("farmMode", "existing")}
                          className={`rounded-lg px-3 py-1 font-medium transition ${
                            form.farmMode === "existing"
                              ? "bg-amber-500/20 text-amber-200"
                              : "text-stone-400"
                          }`}
                        >
                          Kebun Eksisting
                        </button>
                        <button
                          type="button"
                          onClick={() => setForm((p) => ({ ...p, farmMode: "new", farm_id: "" }))}
                          className={`rounded-lg px-3 py-1 font-medium transition ${
                            form.farmMode === "new"
                              ? "bg-emerald-500/20 text-emerald-200"
                              : "text-stone-400"
                          }`}
                        >
                          Kebun Baru
                        </button>
                      </div>
                    </div>

                    {form.farmMode === "existing" && options?.farms?.length > 0 ? (
                      <div>
                        <label className={labelCls}>Pilih Kebun Terdaftar (Auto-isi Koordinat)</label>
                        <select
                          value={form.farm_id}
                          onChange={(e) => handleSelectExistingFarm(e.target.value)}
                          className={inputCls}
                        >
                          {options.farms.map((f) => (
                            <option key={f.farm_id} value={f.farm_id}>
                              {f.farm_id} · {f.petani} ({f.desa}, {f.kabupaten} — {f.praktik_budidaya})
                            </option>
                          ))}
                        </select>
                      </div>
                    ) : (
                      options?.gayo_locations?.length > 0 && (
                        <div>
                          <label className={labelCls}>Preset Kecamatan/Desa Gayo (Auto-isi Lat/Lon)</label>
                          <select
                            onChange={(e) => handleSelectLocationPreset(e.target.value)}
                            defaultValue=""
                            className={inputCls}
                          >
                            <option value="" disabled>
                              -- Pilih preset wilayah Gayo --
                            </option>
                            {options.gayo_locations.map((loc, idx) => (
                              <option key={`${loc.kabupaten}-${loc.desa}`} value={idx}>
                                {loc.desa}, {loc.kabupaten} ({loc.lat}, {loc.lon})
                              </option>
                            ))}
                          </select>
                        </div>
                      )
                    )}

                    <div className="grid gap-3 sm:grid-cols-3">
                      <div>
                        <label className={labelCls}>Nama Petani</label>
                        <input
                          type="text"
                          required
                          value={form.petani}
                          onChange={(e) => setField("petani", e.target.value)}
                          className={inputCls}
                        />
                      </div>
                      <div>
                        <label className={labelCls}>Kabupaten</label>
                        <input
                          type="text"
                          required
                          value={form.kabupaten}
                          onChange={(e) => setField("kabupaten", e.target.value)}
                          className={inputCls}
                        />
                      </div>
                      <div>
                        <label className={labelCls}>Desa / Kecamatan</label>
                        <input
                          type="text"
                          required
                          value={form.desa}
                          onChange={(e) => setField("desa", e.target.value)}
                          className={inputCls}
                        />
                      </div>
                      <div>
                        <label className={labelCls}>Latitude</label>
                        <input
                          type="number"
                          step="0.0001"
                          required
                          value={form.lat}
                          onChange={(e) => setField("lat", e.target.value)}
                          className={`${inputCls} font-mono`}
                        />
                      </div>
                      <div>
                        <label className={labelCls}>Longitude</label>
                        <input
                          type="number"
                          step="0.0001"
                          required
                          value={form.lon}
                          onChange={(e) => setField("lon", e.target.value)}
                          className={`${inputCls} font-mono`}
                        />
                      </div>
                      <div>
                        <label className={labelCls}>Praktik Budidaya</label>
                        <select
                          value={form.praktik_budidaya}
                          onChange={(e) => setField("praktik_budidaya", e.target.value)}
                          className={inputCls}
                        >
                          <option value="Organik">Organik</option>
                          <option value="Semi-organik">Semi-organik</option>
                          <option value="Konvensional">Konvensional</option>
                        </select>
                      </div>
                      <div>
                        <label className={labelCls}>Varietas</label>
                        <input
                          type="text"
                          value={form.varietas}
                          onChange={(e) => setField("varietas", e.target.value)}
                          className={inputCls}
                        />
                      </div>
                      <div>
                        <label className={labelCls}>Ketinggian (mdpl)</label>
                        <input
                          type="number"
                          value={form.ketinggian_mdpl}
                          onChange={(e) => setField("ketinggian_mdpl", e.target.value)}
                          className={`${inputCls} font-mono`}
                        />
                      </div>
                      <div>
                        <label className={labelCls}>Luas Lahan (ha)</label>
                        <input
                          type="number"
                          step="0.1"
                          value={form.luas_ha}
                          onChange={(e) => setField("luas_ha", e.target.value)}
                          className={`${inputCls} font-mono`}
                        />
                      </div>
                    </div>

                    <div className="border-t border-stone-800 pt-4">
                      <h3 className="mb-3 text-xs font-bold uppercase tracking-wider text-amber-300">
                        Aktivitas Panen & Penjemuran Natural
                      </h3>
                      <div className="grid gap-3 sm:grid-cols-4">
                        <div>
                          <label className={labelCls}>Tanggal Panen</label>
                          <input
                            type="date"
                            required
                            value={form.tgl_panen}
                            onChange={(e) => {
                              const nextPanen = e.target.value;
                              const mulai = addDays(nextPanen, 1);
                              const selesai = addDays(mulai, Number(form.lama_jemur_hari) || 18);
                              setForm((p) => ({
                                ...p,
                                tgl_panen: nextPanen,
                                tgl_mulai_jemur: mulai,
                                tgl_selesai_jemur: selesai,
                              }));
                            }}
                            className={`${inputCls} font-mono`}
                          />
                        </div>
                        <div>
                          <label className={labelCls}>Berat Ceri Panen (kg)</label>
                          <input
                            type="number"
                            step="0.1"
                            min="1"
                            required
                            value={form.berat_ceri_kg}
                            onChange={(e) => setField("berat_ceri_kg", e.target.value)}
                            className={`${inputCls} font-mono`}
                          />
                        </div>
                        <div>
                          <label className={labelCls}>Pupuk N Sintetis (kg N)</label>
                          <input
                            type="number"
                            step="0.01"
                            min="0"
                            required
                            value={form.pupuk_n_kg}
                            onChange={(e) => setField("pupuk_n_kg", e.target.value)}
                            className={`${inputCls} font-mono`}
                          />
                        </div>
                        <div>
                          <label className={labelCls}>Solar Angkut Ceri (liter)</label>
                          <input
                            type="number"
                            step="0.01"
                            min="0"
                            required
                            value={form.solar_angkut_liter}
                            onChange={(e) => setField("solar_angkut_liter", e.target.value)}
                            className={`${inputCls} font-mono`}
                          />
                        </div>
                        <div>
                          <label className={labelCls}>Tgl Mulai Jemur</label>
                          <input
                            type="date"
                            value={form.tgl_mulai_jemur}
                            onChange={(e) => setField("tgl_mulai_jemur", e.target.value)}
                            className={`${inputCls} font-mono`}
                          />
                        </div>
                        <div>
                          <label className={labelCls}>Lama Jemur (hari)</label>
                          <input
                            type="number"
                            min="1"
                            value={form.lama_jemur_hari}
                            onChange={(e) => {
                              const days = Number(e.target.value) || 1;
                              setForm((p) => ({
                                ...p,
                                lama_jemur_hari: days,
                                tgl_selesai_jemur: addDays(p.tgl_mulai_jemur, days),
                              }));
                            }}
                            className={`${inputCls} font-mono`}
                          />
                        </div>
                        <div>
                          <label className={labelCls}>Tgl Selesai Jemur</label>
                          <input
                            type="date"
                            value={form.tgl_selesai_jemur}
                            onChange={(e) => setField("tgl_selesai_jemur", e.target.value)}
                            className={`${inputCls} font-mono`}
                          />
                        </div>
                        <div>
                          <label className={labelCls}>Listrik Sortasi (kWh)</label>
                          <input
                            type="number"
                            step="0.01"
                            min="0"
                            required
                            value={form.listrik_sortasi_kwh}
                            onChange={(e) => setField("listrik_sortasi_kwh", e.target.value)}
                            className={`${inputCls} font-mono`}
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {step === 1 && (
                  <div className="space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-xs font-bold uppercase tracking-wider text-amber-300">
                        Tahap 3: Hulling & Lot Green Bean
                      </h3>
                      <span
                        className={`rounded-full px-2.5 py-0.5 font-mono text-[11px] font-semibold ${
                          preview.rendemenOk
                            ? "bg-emerald-500/15 text-emerald-300"
                            : "bg-terracotta-500/20 text-red-300"
                        }`}
                      >
                        Rendemen: {fm(preview.rendemen, 1)}% (target 15–25%)
                      </span>
                    </div>

                    <div className="grid gap-3 sm:grid-cols-4">
                      <div>
                        <label className={labelCls}>Tanggal Hulling</label>
                        <input
                          type="date"
                          required
                          value={form.tgl_hulling}
                          onChange={(e) => setField("tgl_hulling", e.target.value)}
                          className={`${inputCls} font-mono`}
                        />
                      </div>
                      <div>
                        <label className={labelCls}>Berat Green Bean (kg)</label>
                        <input
                          type="number"
                          step="0.1"
                          min="1"
                          required
                          value={form.berat_green_kg}
                          onChange={(e) => setField("berat_green_kg", e.target.value)}
                          className={`${inputCls} font-mono`}
                        />
                      </div>
                      <div>
                        <label className={labelCls}>Kadar Air Green (% ≤ 12.5)</label>
                        <input
                          type="number"
                          step="0.1"
                          required
                          value={form.kadar_air_green_persen}
                          onChange={(e) => setField("kadar_air_green_persen", e.target.value)}
                          className={`${inputCls} font-mono`}
                        />
                      </div>
                      <div>
                        <label className={labelCls}>Skor Cupping</label>
                        <input
                          type="number"
                          step="0.01"
                          value={form.skor_cupping}
                          onChange={(e) => setField("skor_cupping", e.target.value)}
                          className={`${inputCls} font-mono`}
                        />
                      </div>
                      <div>
                        <label className={labelCls}>Listrik Hulling (kWh)</label>
                        <input
                          type="number"
                          step="0.01"
                          min="0"
                          required
                          value={form.listrik_hulling_kwh}
                          onChange={(e) => setField("listrik_hulling_kwh", e.target.value)}
                          className={`${inputCls} font-mono`}
                        />
                      </div>
                      <div>
                        <label className={labelCls}>Listrik Gudang (kWh)</label>
                        <input
                          type="number"
                          step="0.01"
                          min="0"
                          required
                          value={form.listrik_gudang_kwh}
                          onChange={(e) => setField("listrik_gudang_kwh", e.target.value)}
                          className={`${inputCls} font-mono`}
                        />
                      </div>
                      <div>
                        <label className={labelCls}>Ukuran Ayakan</label>
                        <input
                          type="text"
                          value={form.ukuran_ayakan}
                          onChange={(e) => setField("ukuran_ayakan", e.target.value)}
                          className={inputCls}
                        />
                      </div>
                      <div>
                        <label className={labelCls}>Cacat / 300 g</label>
                        <input
                          type="number"
                          value={form.cacat_per_300g}
                          onChange={(e) => setField("cacat_per_300g", e.target.value)}
                          className={`${inputCls} font-mono`}
                        />
                      </div>
                    </div>

                    <div className="border-t border-stone-800 pt-4">
                      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                        <h3 className="text-xs font-bold uppercase tracking-wider text-terracotta-400">
                          Tahap 4: Penyangraian (Roasting)
                        </h3>
                        <span className="font-mono text-xs text-amber-300">
                          Output Sangrai: {fm(preview.sangrai, 2)} kg (maks. {preview.maxKemasan} kemasan 200 g)
                        </span>
                      </div>

                      <div className="grid gap-3 sm:grid-cols-4">
                        <div>
                          <label className={labelCls}>Tanggal Roasting</label>
                          <input
                            type="date"
                            required
                            value={form.tgl_roasting}
                            onChange={(e) => setField("tgl_roasting", e.target.value)}
                            className={`${inputCls} font-mono`}
                          />
                        </div>
                        <div>
                          <label className={labelCls}>Muatan Green Bean (kg)</label>
                          <input
                            type="number"
                            step="0.1"
                            min="0.5"
                            required
                            value={form.muatan_green_kg}
                            onChange={(e) => setField("muatan_green_kg", e.target.value)}
                            className={`${inputCls} font-mono`}
                          />
                        </div>
                        <div>
                          <label className={labelCls}>Susut Roasting (% 10–20)</label>
                          <input
                            type="number"
                            step="0.1"
                            required
                            value={form.susut_persen}
                            onChange={(e) => setField("susut_persen", e.target.value)}
                            className={`${inputCls} font-mono`}
                          />
                        </div>
                        <div>
                          <label className={labelCls}>LPG Roasting (kg)</label>
                          <input
                            type="number"
                            step="0.01"
                            min="0"
                            required
                            value={form.lpg_kg}
                            onChange={(e) => setField("lpg_kg", e.target.value)}
                            className={`${inputCls} font-mono`}
                          />
                        </div>
                        <div>
                          <label className={labelCls}>Listrik Roasting (kWh)</label>
                          <input
                            type="number"
                            step="0.01"
                            min="0"
                            required
                            value={form.listrik_roasting_kwh}
                            onChange={(e) => setField("listrik_roasting_kwh", e.target.value)}
                            className={`${inputCls} font-mono`}
                          />
                        </div>
                        <div>
                          <label className={labelCls}>Durasi (menit)</label>
                          <input
                            type="number"
                            step="0.1"
                            value={form.durasi_menit}
                            onChange={(e) => setField("durasi_menit", e.target.value)}
                            className={`${inputCls} font-mono`}
                          />
                        </div>
                        <div>
                          <label className={labelCls}>Suhu Charge (°C)</label>
                          <input
                            type="number"
                            value={form.suhu_charge_c}
                            onChange={(e) => setField("suhu_charge_c", e.target.value)}
                            className={`${inputCls} font-mono`}
                          />
                        </div>
                        <div>
                          <label className={labelCls}>Suhu Drop (°C)</label>
                          <input
                            type="number"
                            value={form.suhu_drop_c}
                            onChange={(e) => setField("suhu_drop_c", e.target.value)}
                            className={`${inputCls} font-mono`}
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {step === 2 && (
                  <div className="space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-xs font-bold uppercase tracking-wider text-amber-300">
                        Tahap 5 & 6: Pengemasan 200 g & Distribusi
                      </h3>
                      <button
                        type="button"
                        onClick={handleAutoPackaging}
                        className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/35 bg-emerald-500/15 px-2.5 py-1 text-[11px] font-semibold text-emerald-300 hover:bg-emerald-500/25"
                      >
                        <Sparkles className="h-3 w-3" />
                        Hitung Otomatis dari Berat Sangrai ({preview.estKemasan} pcs)
                      </button>
                    </div>

                    <div className="grid gap-3 sm:grid-cols-3">
                      <div>
                        <label className={labelCls}>
                          Kode Batch Kustom (opsional · default: {options?.next_fg_id || "auto"})
                        </label>
                        <input
                          type="text"
                          value={form.fg_id}
                          onChange={(e) => setField("fg_id", e.target.value)}
                          placeholder={`Otomatis (${options?.next_fg_id || "FG-GYO-..."})`}
                          className={`${inputCls} font-mono`}
                        />
                      </div>
                      <div>
                        <label className={labelCls}>Tanggal Kemas</label>
                        <input
                          type="date"
                          required
                          value={form.tgl_kemas}
                          onChange={(e) => {
                            const tk = e.target.value;
                            setForm((p) => ({
                              ...p,
                              tgl_kemas: tk,
                              tgl_kedaluwarsa: addDays(tk, 270),
                              tgl_kirim: addDays(tk, 4),
                            }));
                          }}
                          className={`${inputCls} font-mono`}
                        />
                      </div>
                      <div>
                        <label className={labelCls}>
                          Jumlah Kemasan 200 g (maks. {preview.maxKemasan})
                        </label>
                        <input
                          type="number"
                          min="1"
                          required
                          value={form.jumlah_kemasan}
                          onChange={(e) => setField("jumlah_kemasan", e.target.value)}
                          className={`${inputCls} font-mono`}
                        />
                      </div>
                      <div>
                        <label className={labelCls}>Film Kemasan (kg)</label>
                        <input
                          type="number"
                          step="0.001"
                          min="0"
                          value={form.film_kg}
                          onChange={(e) => setField("film_kg", e.target.value)}
                          className={`${inputCls} font-mono`}
                        />
                      </div>
                      <div>
                        <label className={labelCls}>Kardus Pengiriman (kg)</label>
                        <input
                          type="number"
                          step="0.001"
                          min="0"
                          value={form.kardus_kg}
                          onChange={(e) => setField("kardus_kg", e.target.value)}
                          className={`${inputCls} font-mono`}
                        />
                      </div>
                      <div>
                        <label className={labelCls}>Listrik Kemas (kWh)</label>
                        <input
                          type="number"
                          step="0.01"
                          min="0"
                          value={form.listrik_kemas_kwh}
                          onChange={(e) => setField("listrik_kemas_kwh", e.target.value)}
                          className={`${inputCls} font-mono`}
                        />
                      </div>
                      <div>
                        <label className={labelCls}>Tujuan Distribusi</label>
                        <input
                          type="text"
                          list="dest-presets"
                          required
                          value={form.tujuan_distribusi}
                          onChange={(e) => handleSelectDestination(e.target.value)}
                          className={inputCls}
                        />
                        <datalist id="dest-presets">
                          {(options?.destinations || []).map((d) => (
                            <option key={d.tujuan} value={d.tujuan} />
                          ))}
                        </datalist>
                      </div>
                      <div>
                        <label className={labelCls}>Jarak Angkut Truk (km)</label>
                        <input
                          type="number"
                          min="0"
                          step="1"
                          required
                          value={form.jarak_km}
                          onChange={(e) => setField("jarak_km", e.target.value)}
                          className={`${inputCls} font-mono`}
                        />
                      </div>
                      <div>
                        <label className={labelCls}>Tanggal Kirim</label>
                        <input
                          type="date"
                          required
                          value={form.tgl_kirim}
                          onChange={(e) => setField("tgl_kirim", e.target.value)}
                          className={`${inputCls} font-mono`}
                        />
                      </div>
                    </div>
                  </div>
                )}

                {/* Live Pre-Validation Strip */}
                <div className="rounded-xl border border-stone-800 bg-stone-950/75 p-3.5">
                  <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-stone-200">Pratinjau Validasi Real-Time</span>
                    {preview.allLikelyPass ? (
                      <span className="inline-flex items-center gap-1 text-emerald-400 font-semibold">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Parameter memenuhi standar audit R1–R6
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-amber-300 font-semibold">
                        <AlertTriangle className="h-3.5 w-3.5" />
                        Batch tetap tersimpan & ditandai untuk ditinjau audit
                      </span>
                    )}
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-[11px] sm:grid-cols-4 font-mono">
                    <div className={preview.rendemenOk ? "text-emerald-300" : "text-red-300"}>
                      Rendemen: {fm(preview.rendemen, 1)}%
                    </div>
                    <div className={preview.susutOk ? "text-emerald-300" : "text-red-300"}>
                      Susut: {fm(form.susut_persen, 1)}%
                    </div>
                    <div className={preview.massValid ? "text-emerald-300" : "text-red-300"}>
                      Kemas: {fm(preview.kemasan * 0.2, 1)} / {fm(preview.sangrai, 1)} kg
                    </div>
                    <div className={preview.datesValid ? "text-emerald-300" : "text-red-300"}>
                      Urutan Tgl: {preview.datesValid ? "Logis ✓" : "Cek urutan ✗"}
                    </div>
                  </div>
                </div>

                {error && (
                  <div className="rounded-xl border border-terracotta-500/45 bg-terracotta-500/15 px-4 py-2.5 text-xs text-red-200">
                    {error}
                  </div>
                )}
              </div>

              {/* Footer Actions */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-stone-800 bg-stone-950/80 px-5 py-3.5">
                <div className="flex gap-2">
                  {step > 0 && (
                    <button
                      type="button"
                      onClick={() => setStep((s) => s - 1)}
                      className="rounded-xl border border-stone-700 bg-stone-900 px-4 py-2 text-xs font-semibold text-stone-200 hover:border-stone-500"
                    >
                      Sebelumnya
                    </button>
                  )}
                  {step < 2 && (
                    <button
                      type="button"
                      onClick={() => setStep((s) => s + 1)}
                      className="rounded-xl border border-amber-500/40 bg-amber-500/15 px-4 py-2 text-xs font-semibold text-amber-200 hover:bg-amber-500/25"
                    >
                      Lanjut Tahap {step + 2}
                    </button>
                  )}
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-amber-400 to-emerald-400 px-5 py-2 text-xs sm:text-sm font-bold text-stone-950 shadow-glow transition hover:brightness-110 disabled:opacity-60"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Menyimpan & Menghitung...
                    </>
                  ) : (
                    <>
                      <PlusCircle className="h-4 w-4" />
                      Simpan & Hitung Karbon
                    </>
                  )}
                </button>
              </div>
            </form>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
