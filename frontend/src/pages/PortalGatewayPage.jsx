import React, { useEffect, useState } from "react";
import {
  ArrowRight,
  BarChart3,
  Coffee,
  Database,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  QrCode,
  Search,
  ShieldCheck,
  Sprout,
} from "lucide-react";
import { getHealth, loginAuth } from "../api/client";
import { fm } from "../utils/format";

export default function PortalGatewayPage({ onLoginSuccess, onNavigate }) {
  const [health, setHealth] = useState(null);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPass, setShowPass] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const [batchCode, setBatchCode] = useState("");

  useEffect(() => {
    let active = true;
    getHealth()
      .then((res) => {
        if (active) setHealth(res);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const handleLogin = async (e) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res = await loginAuth(username, password);
      setPassword("");
      onLoginSuccess(res);
    } catch (err) {
      setError(err.message || "Username atau password tidak sesuai");
    } finally {
      setLoading(false);
    }
  };

  const handleLookupPassport = (e) => {
    e.preventDefault();
    const trimmed = batchCode.trim();
    if (!trimmed) return;
    onNavigate(`/?batch=${encodeURIComponent(trimmed)}`);
  };

  const isMongo = health?.source_mode === "mongodb";

  return (
    <div className="min-h-screen flex flex-col justify-between px-4 py-8 sm:px-6 lg:px-8">
      {/* Top Minimal Brand Bar */}
      <header className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-amber-500/35 bg-gradient-to-br from-amber-500/25 via-amber-500/10 to-emerald-500/20 shadow-glow">
            <Coffee className="h-5 w-5 text-amber-400" />
          </div>
          <div>
            <div className="flex items-center gap-2 text-base font-extrabold tracking-tight text-stone-100">
              <span>AgroTrace</span>
              <span className="rounded border border-emerald-500/30 bg-emerald-500/15 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-emerald-300">
                CARBON PASSPORT
              </span>
            </div>
            <p className="text-xs text-stone-400">
              Kopi Arabika Gayo Natural · Sistem Ketertelusuran & Emisi Karbon
            </p>
          </div>
        </div>

        <div
          className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-medium ${
            isMongo
              ? "border-emerald-500/35 bg-emerald-500/10 text-emerald-300"
              : "border-amber-500/30 bg-amber-500/10 text-amber-200"
          }`}
        >
          <Database className="h-3.5 w-3.5" />
          <span>
            {health
              ? `${isMongo ? "MongoDB Atlas" : "Demo Lokal"} · ${fm(health.total_batches, 0)} batch aktif`
              : "Memeriksa koneksi..."}
          </span>
        </div>
      </header>

      {/* Main Gateway Split Layout */}
      <main className="mx-auto my-8 grid w-full max-w-6xl items-center gap-8 lg:grid-cols-12">
        {/* Left: Corporate Positioning & Access Matrix */}
        <div className="space-y-6 lg:col-span-7">
          <div className="flex flex-wrap gap-2">
            <span className="rounded-full border border-emerald-500/35 bg-emerald-500/15 px-3 py-1 text-xs font-semibold text-emerald-300">
              Cradle-to-Customer LCA
            </span>
            <span className="rounded-full border border-amber-500/30 bg-amber-500/10 px-3 py-1 text-xs font-medium text-amber-200">
              Dataran Tinggi Gayo · 200 g
            </span>
          </div>

          <div>
            <h1 className="text-3xl font-extrabold tracking-tight text-stone-50 sm:text-4xl lg:text-[42px] lg:leading-[1.12]">
              Portal Terpadu{" "}
              <span className="bg-gradient-to-r from-amber-300 via-amber-400 to-emerald-400 bg-clip-text text-transparent">
                Ketertelusuran & Karbon
              </span>
            </h1>
            <p className="mt-3 max-w-2xl text-sm leading-relaxed text-stone-300 sm:text-base">
              Platform terintegrasi untuk memantau jejak karbon rantai pasok Kopi Arabika Gayo,
              mencatat aktivitas lapangan dari kebun hingga pengemasan, serta memverifikasi paspor
              produk secara transparan melalui QR Code.
            </p>
          </div>

          <div className="grid gap-3.5 sm:grid-cols-3">
            <div className="glass-card rounded-2xl p-4 space-y-2">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-500/15 border border-amber-500/30">
                <BarChart3 className="h-4.5 w-4.5 text-amber-400" />
              </div>
              <h2 className="text-sm font-bold text-stone-100">Manajemen Perusahaan</h2>
              <p className="text-xs leading-relaxed text-stone-400">
                Akses dashboard KPI, peta kebun Gayo, simulasi pengurangan emisi, dan audit R1–R8.
              </p>
            </div>

            <div className="glass-card rounded-2xl p-4 space-y-2">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500/15 border border-emerald-500/30">
                <Sprout className="h-4.5 w-4.5 text-emerald-400" />
              </div>
              <h2 className="text-sm font-bold text-stone-100">Petani & Lapangan</h2>
              <p className="text-xs leading-relaxed text-stone-400">
                Pencatatan data aktivitas kebun, roasting, hingga cetak QR paspor produk baru.
              </p>
            </div>

            <div className="glass-card rounded-2xl p-4 space-y-2">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-stone-800 border border-stone-700">
                <QrCode className="h-4.5 w-4.5 text-amber-300" />
              </div>
              <h2 className="text-sm font-bold text-stone-100">Paspor QR Publik</h2>
              <p className="text-xs leading-relaxed text-stone-400">
                Konsumen dapat memindai QR kemasan atau cek kode batch langsung tanpa perlu login.
              </p>
            </div>
          </div>
        </div>

        {/* Right: Unified Login + Public Passport Lookup */}
        <div className="space-y-4 lg:col-span-5">
          {/* Unified Login Card */}
          <div className="glass-card rounded-2xl border border-amber-500/25 p-6 space-y-4">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-500/15 border border-amber-500/35">
                <Lock className="h-5 w-5 text-amber-400" />
              </div>
              <div>
                <h2 className="text-base font-extrabold text-stone-50">Masuk Portal Internal</h2>
                <p className="text-xs text-stone-400">
                  Sistem mengarahkan otomatis ke ruang kerja sesuai peran akun
                </p>
              </div>
            </div>

            <form onSubmit={handleLogin} className="space-y-3.5">
              <div>
                <label className="mb-1 block text-[11px] font-medium text-stone-400">
                  Username
                </label>
                <input
                  type="text"
                  required
                  autoComplete="username"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="Masukkan username akun"
                  className="w-full rounded-xl border border-stone-700/80 bg-stone-900/90 px-3.5 py-2.5 text-sm text-stone-100 placeholder:text-stone-500 focus:border-amber-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-medium text-stone-400">
                  Password
                </label>
                <div className="relative">
                  <input
                    type={showPass ? "text" : "password"}
                    required
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Masukkan password"
                    className="w-full rounded-xl border border-stone-700/80 bg-stone-900/90 py-2.5 pl-3.5 pr-10 text-sm text-stone-100 placeholder:text-stone-500 focus:border-amber-500 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPass((v) => !v)}
                    aria-label="Tampilkan atau sembunyikan password"
                    className="absolute right-3 top-2.5 text-stone-400 hover:text-stone-200"
                  >
                    {showPass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              {error && (
                <div className="rounded-xl border border-terracotta-500/45 bg-terracotta-500/15 px-3.5 py-2 text-xs text-red-200">
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-amber-400 to-emerald-400 px-4 py-2.5 text-sm font-bold text-stone-950 shadow-glow transition hover:brightness-110 disabled:opacity-60"
              >
                {loading ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Memverifikasi Akun...
                  </>
                ) : (
                  <>
                    <ShieldCheck className="h-4 w-4" />
                    Masuk ke Portal
                    <ArrowRight className="h-4 w-4" />
                  </>
                )}
              </button>
            </form>
          </div>

          {/* Public Consumer Passport Lookup Card */}
          <div className="glass-card rounded-2xl border border-emerald-500/25 p-5 space-y-3">
            <div className="flex items-center gap-2">
              <QrCode className="h-4 w-4 text-emerald-400" />
              <h2 className="text-sm font-bold text-stone-100">Lacak Paspor Kopi (Publik)</h2>
            </div>
            <p className="text-xs text-stone-400">
              Punya kode batch pada kemasan kopi Anda? Periksa asal kebun dan jejak karbonnya tanpa
              perlu login.
            </p>
            <form onSubmit={handleLookupPassport} className="flex gap-2">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-stone-500" />
                <input
                  type="text"
                  value={batchCode}
                  onChange={(e) => setBatchCode(e.target.value)}
                  placeholder="FG-GYO-2601-008"
                  className="w-full rounded-xl border border-stone-700/80 bg-stone-900/90 py-2 pl-9 pr-3 font-mono text-xs text-stone-100 placeholder:text-stone-500 focus:border-emerald-500 focus:outline-none"
                />
              </div>
              <button
                type="submit"
                className="shrink-0 rounded-xl border border-emerald-500/40 bg-emerald-500/20 px-4 py-2 text-xs font-bold text-emerald-200 transition hover:bg-emerald-500/30"
              >
                Cek Paspor
              </button>
            </form>
          </div>
        </div>
      </main>

      {/* Footer */}
      <footer className="mx-auto w-full max-w-6xl border-t border-stone-800/80 pt-4 text-center text-[11px] text-stone-500 sm:text-left">
        AgroTrace Carbon Passport · Kelompok 8 ASDA 2026 · Perhitungan karbon berbasis{" "}
        <code className="font-mono text-stone-400">agrotrace_lib.py</code>
      </footer>
    </div>
  );
}
