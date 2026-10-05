/**
 * Logika sinkron yang nggak butuh React Native: terjemahan Script <-> baris
 * tabel `script`, dan aturan gabung data server ke data di HP. Dipisah dari
 * sync.ts biar bisa dites pakai node (npm test).
 */
import type { Script } from './script';

/** Bentuk baris tabel public.script (lihat supabase/migrations/0002_data.sql). */
export type BarisScript = {
  id: string;
  user_id: string;
  premis: string;
  sasaran: string | null;
  hook: string;
  body: string;
  reveal: string;
  visual: string | null;
  cta: string;
  teks: string | null;
  caption: string | null;
  hashtag: string[] | null;
  produk: string;
  kategori: string;
  tone: string;
  durasi: number;
  manual: boolean;
  tanggal: string;
  jam: string | null;
  jam_selesai: string | null;
  shot: boolean;
  shot_at: string | null;
  trim_start: number | null;
  trim_end: number | null;
  created_at: string;
  /** Diisi trigger server. Nggak pernah dikirim dari HP. */
  updated_at?: string;
  deleted_at: string | null;
};

/**
 * Field yang cuma berlaku di HP ini, jadi NGGAK ikut naik ke server dan NGGAK
 * boleh ketimpa waktu data server turun:
 *   eventId  — id acara di Kalender HP ini
 *   videoUri — file di cache app ini
 *   assetId  — id video di Galeri HP ini
 *   fotoId   — foto produk masih disimpan lokal; nyusul ke Storage belakangan
 */
export const LOKAL_SAJA = ['eventId', 'videoUri', 'assetId', 'fotoId'] as const;

/**
 * Batas yang sama persis kayak CHECK constraint di
 * supabase/migrations/0004_kunci_akses.sql. Server NOLAK baris yang lewat
 * batas, dan upsert-nya per batch — satu script kepanjangan bikin SEMUA
 * script di batch itu gagal naik, tiap kali dicoba, selamanya. Jadi dipotong
 * di sini dulu. Kalau angka di migrasi diubah, ubah juga di sini.
 */
export const BATAS = {
  produk: 500,
  premis: 300,
  /** hook + body + reveal + cta + visual, digabung. */
  isi: 8000,
  teks: 10000,
  caption: 4000,
  hashtag: 30,
  label: 60,
} as const;

const potong = (s: string, n: number) => (s.length > n ? s.slice(0, n) : s);

const kosongJadiNull = <T>(v: T | undefined | '') => (v === undefined || v === '' ? null : v);
const keIso = (ms?: number) => (typeof ms === 'number' && Number.isFinite(ms) ? new Date(ms).toISOString() : null);
const keMs = (iso: string | null | undefined) => {
  if (!iso) return undefined;
  const t = Date.parse(iso);
  return Number.isFinite(t) ? t : undefined;
};
/** Postgres balikin `time` sebagai 'HH:MM:SS'; app nyimpen 'HH:MM'. */
const keJam = (t: string | null) => (t ? t.slice(0, 5) : undefined);

export function keBaris(s: Script, userId: string): BarisScript {
  // Jatah isi dibagi berurutan: yang duluan (hook) dapet duluan. Script AI
  // nggak pernah nyampe batas ini; yang kena cuma tempelan teks raksasa.
  let sisa: number = BATAS.isi;
  const jatah = (v: string | undefined) => {
    const hasil = potong(v ?? '', Math.max(0, sisa));
    sisa -= hasil.length;
    return hasil;
  };
  const hook = jatah(s.hook);
  const body = jatah(s.body);
  const reveal = jatah(s.reveal);
  const cta = jatah(s.cta);
  const visual = jatah(s.visual);
  return {
    id: s.id,
    user_id: userId,
    premis: potong(s.premis ?? '', BATAS.premis),
    sasaran: kosongJadiNull(s.sasaran),
    hook,
    body,
    reveal,
    visual: kosongJadiNull(visual),
    cta,
    teks: kosongJadiNull(s.teks && potong(s.teks, BATAS.teks)),
    caption: kosongJadiNull(s.caption && potong(s.caption, BATAS.caption)),
    hashtag: s.hashtag?.length ? s.hashtag.slice(0, BATAS.hashtag) : null,
    produk: potong(s.produk ?? '', BATAS.produk),
    kategori: potong(s.kategori ?? '', BATAS.label),
    tone: potong(s.tone ?? '', BATAS.label),
    // Kolomnya int. Durasi pecahan bikin seluruh upsert ditolak, bukan dibulatin.
    durasi: Math.round(s.durasi || 0),
    manual: Boolean(s.manual),
    tanggal: s.date,
    jam: kosongJadiNull(s.jam),
    jam_selesai: kosongJadiNull(s.jamSelesai),
    shot: Boolean(s.shot),
    shot_at: s.shot ? keIso(s.shotAt) : null,
    trim_start: s.trimStart ?? null,
    trim_end: s.trimEnd ?? null,
    created_at: keIso(s.createdAt) ?? new Date().toISOString(),
    // Dikirim null secara eksplisit: script yang pernah dihapus lalu diedit
    // lagi di HP lain (yang belum tau soal hapusnya) idup lagi, bukan tetap
    // kekubur. Edit terakhir yang menang, termasuk lawan hapus.
    deleted_at: null,
  };
}

/** Baris server -> Script. Field lokal diambil dari versi HP kalau ada. */
export function dariBaris(r: BarisScript, lokal?: Script): Script {
  const s: Script = {
    id: r.id,
    premis: r.premis,
    hook: r.hook,
    body: r.body,
    reveal: r.reveal,
    cta: r.cta,
    produk: r.produk,
    kategori: r.kategori,
    tone: r.tone,
    durasi: r.durasi,
    date: r.tanggal,
    shot: r.shot,
    createdAt: keMs(r.created_at) ?? Date.now(),
  };
  if (r.sasaran) s.sasaran = r.sasaran;
  if (r.visual) s.visual = r.visual;
  if (r.teks) s.teks = r.teks;
  if (r.caption) s.caption = r.caption;
  if (r.hashtag?.length) s.hashtag = r.hashtag;
  if (r.manual) s.manual = true;
  const jam = keJam(r.jam);
  if (jam) s.jam = jam;
  const jamSelesai = keJam(r.jam_selesai);
  if (jamSelesai) s.jamSelesai = jamSelesai;
  const shotAt = keMs(r.shot_at);
  if (r.shot && shotAt) s.shotAt = shotAt;
  if (r.trim_start != null) s.trimStart = r.trim_start;
  if (r.trim_end != null) s.trimEnd = r.trim_end;
  if (lokal) {
    for (const k of LOKAL_SAJA) {
      if (lokal[k] !== undefined) (s as Record<string, unknown>)[k] = lokal[k];
    }
  }
  return s;
}

/**
 * Gabungin baris yang turun dari server ke daftar di HP.
 *
 * Aturannya: script yang masih "kotor" (diedit di HP ini dan belum sempat
 * naik) dibiarin — versi HP yang bakal naik dan menang. Sisanya ikut server:
 * yang dihapus di server dibuang, yang baru ditambah, yang berubah diganti.
 */
export function gabung(lokal: Script[], baris: BarisScript[], kotor: ReadonlySet<string>): Script[] {
  const peta = new Map(lokal.map((s) => [s.id, s]));
  for (const r of baris) {
    if (kotor.has(r.id)) continue;
    if (r.deleted_at) peta.delete(r.id);
    else peta.set(r.id, dariBaris(r, peta.get(r.id)));
  }
  // Urutan app: terbaru di atas (addScript naruh di depan).
  return [...peta.values()].sort((a, b) => b.createdAt - a.createdAt);
}

/** Cap waktu server paling baru di satu tarikan — titik mulai tarikan berikutnya. */
export function terbaru(baris: BarisScript[], sebelumnya: string | null): string | null {
  let max = sebelumnya;
  for (const r of baris) {
    if (r.updated_at && (!max || r.updated_at > max)) max = r.updated_at;
  }
  return max;
}
