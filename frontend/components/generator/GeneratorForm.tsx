"use client";

import { useState } from "react";
import { Sparkles, AlertCircle } from "lucide-react";
import { Chip } from "@/components/ui/Chip";
import { Button } from "@/components/ui/Button";
import {
  KATEGORI,
  TONE,
  ANGLE,
  DURASI,
  JUMLAH_VARIASI,
} from "@/lib/constants";
import { generateScript, type Variasi } from "@/lib/api";
import { ResultCard } from "./ResultCard";
import { LoadingSkeleton } from "./LoadingSkeleton";

export function GeneratorForm() {
  const [produk, setProduk] = useState("");
  const [kategori, setKategori] = useState<string>("skincare");
  const [tone, setTone] = useState<string>("fun");
  const [angle, setAngle] = useState<string>("auto");
  const [durasi, setDurasi] = useState<number>(30);
  const [jumlah, setJumlah] = useState<number>(3);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hasil, setHasil] = useState<Variasi[] | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (produk.trim().length < 3) {
      setError("Isi dulu info produknya ya (minimal 3 huruf).");
      return;
    }
    setLoading(true);
    setError(null);
    setHasil(null);
    try {
      const variasi = await generateScript({
        produk: produk.trim(),
        kategori,
        tone,
        angle,
        durasi,
        jumlah_variasi: jumlah,
      });
      setHasil(variasi);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Ada yang error. Coba lagi.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,420px)_1fr]">
      {/* ---- Panel Form ---- */}
      <form
        onSubmit={submit}
        className="h-fit rounded-3xl border border-line bg-white p-6 shadow-sm lg:sticky lg:top-24"
      >
        <h2 className="font-display text-xl font-extrabold text-ink">
          Buat Script Baru
        </h2>

        <div className="mt-5 space-y-5">
          <Field label="Produk">
            <textarea
              value={produk}
              onChange={(e) => setProduk(e.target.value)}
              rows={3}
              placeholder="Contoh: Serum vitamin C lokal, mencerahkan, harga terjangkau, atau tempel link TikTok Shop"
              className="w-full resize-none rounded-2xl border border-line bg-white px-4 py-3 text-ink placeholder:text-slate/70 focus:border-pink-400 focus:outline-none focus:ring-2 focus:ring-pink-400/30"
            />
          </Field>

          <Field label="Kategori">
            <div className="flex flex-wrap gap-2">
              {KATEGORI.map((k) => (
                <Chip
                  key={k.value}
                  active={kategori === k.value}
                  onClick={() => setKategori(k.value)}
                >
                  {k.emoji} {k.label}
                </Chip>
              ))}
            </div>
          </Field>

          <Field label="Tone">
            <div className="flex flex-wrap gap-2">
              {TONE.map((t) => (
                <Chip
                  key={t.value}
                  active={tone === t.value}
                  onClick={() => setTone(t.value)}
                >
                  {t.emoji} {t.label}
                </Chip>
              ))}
            </div>
          </Field>

          <Field label="Angle">
            <select
              value={angle}
              onChange={(e) => setAngle(e.target.value)}
              className="w-full rounded-2xl border border-line bg-white px-4 py-3 font-semibold text-ink focus:border-pink-400 focus:outline-none focus:ring-2 focus:ring-pink-400/30"
            >
              {ANGLE.map((a) => (
                <option key={a.value} value={a.value}>
                  {a.label}
                </option>
              ))}
            </select>
          </Field>

          <div className="grid grid-cols-2 gap-4">
            <Field label="Durasi">
              <Segmented
                options={DURASI.map((d) => ({ value: d, label: `${d}s` }))}
                value={durasi}
                onChange={setDurasi}
              />
            </Field>
            <Field label="Jumlah variasi">
              <Segmented
                options={JUMLAH_VARIASI.map((n) => ({ value: n, label: `${n}` }))}
                value={jumlah}
                onChange={setJumlah}
              />
            </Field>
          </div>

          <Button type="submit" className="w-full" disabled={loading}>
            <Sparkles className="h-5 w-5" strokeWidth={2.5} />
            {loading ? "Lagi nyusun..." : "Buat Script"}
          </Button>
        </div>
      </form>

      {/* ---- Panel Hasil ---- */}
      <div>
        {error && (
          <div className="mb-5 flex items-start gap-3 rounded-2xl border border-pink-400/40 bg-bg-soft p-4 text-sm text-magenta">
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" />
            <span className="font-semibold">{error}</span>
          </div>
        )}

        {loading && <LoadingSkeleton />}

        {!loading && hasil && (
          <div className="space-y-5">
            {hasil.map((v, i) => (
              <ResultCard key={i} v={v} index={i} />
            ))}
          </div>
        )}

        {!loading && !hasil && !error && <EmptyState />}
      </div>
    </div>
  );
}

function Field({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-2">
      <label className="text-sm font-bold text-ink">{label}</label>
      {children}
    </div>
  );
}

function Segmented<T extends number>({
  options,
  value,
  onChange,
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
}) {
  return (
    <div className="flex gap-1.5 rounded-2xl border border-line bg-bg-soft p-1.5">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          onClick={() => onChange(o.value)}
          className={`flex-1 rounded-xl py-2 text-sm font-bold transition-all ${
            value === o.value
              ? "bg-grad-main text-white shadow-pink"
              : "text-slate hover:text-pink-500"
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

function EmptyState() {
  return (
    <div className="flex min-h-[280px] flex-col items-center justify-center rounded-3xl border-2 border-dashed border-line bg-bg-soft/50 p-8 text-center">
      <div className="text-5xl">👇</div>
      <p className="mt-4 max-w-xs font-display text-lg font-bold text-ink">
        Hasil scriptmu bakal muncul di sini
      </p>
      <p className="mt-1 text-sm text-slate">
        Isi produk, pilih gaya, terus klik Buat Script.
      </p>
    </div>
  );
}
