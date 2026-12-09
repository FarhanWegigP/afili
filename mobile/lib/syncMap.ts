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
  /** id script; lebih dari ini nggak bisa dipotong (jadi script lain), ditandai. */
  id: 64,
  produk: 500,
  premis: 300,
  sasaran: 300,
  /** hook + body + reveal + cta + visual, digabung. */
  isi: 8000,
  teks: 10000,
  caption: 4000,
  hashtag: 30,
  /** Panjang satu tag. Server cuma nerima array 1 dimensi berisi teks. */
  tagPanjang: 100,
  label: 60,
  /** Batas server buat path foto di Storage (belum dikirim dari HP). */
  fotoPath: 200,
} as const;

/**
 * Bersihin teks sebelum naik: NUL (`\u0000`) ditolak Postgres, dan surrogate
 * yatim (setengah emoji) bikin JSON-nya ditolak. Dua-duanya bikin SATU baris
 * gagal — dan dulu itu berarti seluruh batch gagal selamanya (SE-21).
 */
export function bersihkan(v: string): string {
  let out = '';
  for (let i = 0; i < v.length; i++) {
    const c = v.charCodeAt(i);
    if (c === 0) continue;
    if (c >= 0xd800 && c <= 0xdbff) {
      const d = v.charCodeAt(i + 1);
      if (d >= 0xdc00 && d <= 0xdfff) {
        out += v[i] + v[i + 1];
        i++;
      } else out += '\ufffd';
      continue;
    }
    if (c >= 0xdc00 && c <= 0xdfff) {
      out += '\ufffd';
      continue;
    }
    out += v[i];
  }
  return out;
}

/** Potong tanpa membelah emoji: kalau potongannya jatuh di tengah pasangan surrogate, mundur satu. */
export function potong(s: string, n: number): string {
  const v = bersihkan(s);
  if (v.length <= n) return v;
  let t = v.slice(0, Math.max(0, n));
  const akhir = t.charCodeAt(t.length - 1);
  if (akhir >= 0xd800 && akhir <= 0xdbff) t = t.slice(0, -1);
  return t;
}

const angkaAtauNull = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const JAM = /^\d{2}:\d{2}(:\d{2})?$/;
const jamAtauNull = (v: string | undefined) => (v && JAM.test(v) ? v : null);
const INT_MAX = 2_147_483_647;

const kosongJadiNull = <T>(v: T | undefined | '') => (v === undefined || v === '' ? null : v);
const keIso = (ms?: number) => {
  if (typeof ms !== 'number' || !Number.isFinite(ms)) return null;
  // Di luar rentang Date, toISOString melempar — dan itu dulu ngebunuh batch.
  const d = new Date(ms);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
};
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
    sasaran: kosongJadiNull(s.sasaran && potong(s.sasaran, BATAS.sasaran)),
    hook,
    body,
    reveal,
    visual: kosongJadiNull(visual),
    cta,
    teks: kosongJadiNull(s.teks && potong(s.teks, BATAS.teks)),
    caption: kosongJadiNull(s.caption && potong(s.caption, BATAS.caption)),
    hashtag: rapikanTag(s.hashtag),
    produk: potong(s.produk ?? '', BATAS.produk),
    kategori: potong(s.kategori ?? '', BATAS.label),
    tone: potong(s.tone ?? '', BATAS.label),
    // Kolomnya int. Durasi pecahan bikin seluruh upsert ditolak, bukan dibulatin.
    durasi: Math.min(INT_MAX, Math.max(0, Math.round(angkaAtauNull(s.durasi) ?? 0))),
    manual: Boolean(s.manual),
    tanggal: s.date,
    jam: jamAtauNull(s.jam),
    jam_selesai: jamAtauNull(s.jamSelesai),
    shot: Boolean(s.shot),
    shot_at: s.shot ? keIso(s.shotAt) : null,
    trim_start: angkaAtauNull(s.trimStart),
    trim_end: angkaAtauNull(s.trimEnd),
    created_at: keIso(s.createdAt) ?? new Date().toISOString(),
    // Dikirim null secara eksplisit: script yang pernah dihapus lalu diedit
    // lagi di HP lain (yang belum tau soal hapusnya) idup lagi, bukan tetap
    // kekubur. Edit terakhir yang menang, termasuk lawan hapus.
    deleted_at: null,
  };
}

/** Hashtag: cuma teks, 1 dimensi, nggak kosong, tiap tag & jumlahnya dibatasi. */
function rapikanTag(h: unknown): string[] | null {
  if (!Array.isArray(h)) return null;
  const out = h
    .filter((t): t is string => typeof t === 'string')
    .map((t) => potong(t, BATAS.tagPanjang))
    .filter((t) => t.trim() !== '')
    .slice(0, BATAS.hashtag);
  return out.length ? out : null;
}

const TANGGAL = /^(\d{4})-(\d{2})-(\d{2})$/;

/**
 * Baris yang tetap nggak bisa diterima server walau udah dirapikan keBaris:
 * id kepanjangan/kosong (nggak bisa dipotong — jadi script lain) atau tanggal
 * rusak (kolom `date not null`). Balikin alasannya, null = aman dikirim.
 * Baris ini DITANDAI di sync.ts, bukan dibuang diam-diam.
 */
export function cekBaris(r: BarisScript): string | null {
  if (typeof r.id !== 'string' || !r.id || r.id.length > BATAS.id) return 'id';
  const m = TANGGAL.exec(r.tanggal ?? '');
  if (!m) return 'tanggal';
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  if (d.getUTCMonth() !== +m[2] - 1 || d.getUTCDate() !== +m[3]) return 'tanggal';
  return null;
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
