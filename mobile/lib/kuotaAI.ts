/**
 * Jatah AI harian user — buat bar "Jatah AI" di Akun dan peringatan "jatah
 * mau habis" di Buat Script.
 *
 * Sumbernya server (supabase/functions/llm): tiap jawaban AI ikut bawa
 * `kuota`, dan layar bisa ngintip lewat `tugas: 'kuota'` tanpa makan jatah.
 * Disimpan per uid, biar ganti akun nggak nampilin jatah akun sebelumnya.
 *
 * Satuannya "jatah", bukan script: 1 script = 1 jatah, dan tiap kali AI baca
 * produk (sekali per tombol "Buat script") juga 1 jatah.
 */
import { useSyncExternalStore } from 'react';

export type KuotaAI = {
  pakai: number;
  batas: number;
  /** ISO, kapan jatahnya balik penuh (00.00 UTC = 07.00 WIB) */
  reset: string;
};

let kini: (KuotaAI & { uid: string }) | null = null;
const pendengar = new Set<() => void>();
const kabari = () => pendengar.forEach((f) => f());

/** Data dari server dicek dulu bentuknya; yang aneh diabaikan diam-diam. */
export function catatKuota(uid: string, raw: unknown) {
  if (!uid || !raw || typeof raw !== 'object') return;
  const o = raw as Record<string, unknown>;
  const pakai = Number(o.pakai);
  const batas = Number(o.batas);
  const reset = typeof o.reset === 'string' && !Number.isNaN(Date.parse(o.reset)) ? o.reset : '';
  if (!Number.isFinite(pakai) || !Number.isFinite(batas) || batas <= 0 || !reset) return;
  kini = { uid, pakai: Math.max(0, Math.min(batas, Math.round(pakai))), batas: Math.round(batas), reset };
  kabari();
}

/** Lupain (keluar akun / hapus akun). */
export function lupaKuota() {
  kini = null;
  kabari();
}

const langganan = (f: () => void) => {
  pendengar.add(f);
  return () => pendengar.delete(f);
};

/** Jatah punya akun ini, atau null kalau belum pernah kebaca / udah lewat jam reset. */
export function useKuotaAI(uid: string | undefined): KuotaAI | null {
  const k = useSyncExternalStore(langganan, () => kini, () => kini);
  if (!k || !uid || k.uid !== uid) return null;
  // Lewat jam reset = angka lama udah basi; layar ngintip ulang.
  if (Date.parse(k.reset) <= Date.now()) return null;
  return k;
}

export const sisaKuota = (k: KuotaAI) => Math.max(0, k.batas - k.pakai);

/**
 * Tingkat buat warna & peringatan:
 *   habis   : 0 sisa
 *   tipis   : sisa nggak cukup buat sekali bikin `butuh` script (+1 baca produk),
 *             atau tinggal ≤ 20% dari batas
 *   aman    : sisanya
 */
export function tingkatKuota(k: KuotaAI, butuh = 0): 'aman' | 'tipis' | 'habis' {
  const sisa = sisaKuota(k);
  if (sisa <= 0) return 'habis';
  if (sisa < butuh + 1 || sisa <= Math.ceil(k.batas * 0.2)) return 'tipis';
  return 'aman';
}

/** "07.00" — jam reset di zona waktu HP. */
export function jamReset(k: KuotaAI): string {
  const d = new Date(k.reset);
  const dua = (n: number) => String(n).padStart(2, '0');
  return `${dua(d.getHours())}.${dua(d.getMinutes())}`;
}
