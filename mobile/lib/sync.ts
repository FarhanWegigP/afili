/**
 * Sinkron script HP <-> Supabase, biar akun yang sama kebuka di HP lain.
 *
 * Tetap offline-first: app nulis ke HP dulu (store.ts), sinkron jalan di
 * belakang. Internet mati = app tetap jalan, perubahannya diantre dan naik
 * begitu nyambung lagi.
 *
 *   naik   — script yang diedit/dihapus di HP ini (dicatat di `kotor`/`hapus`)
 *   turun  — baris yang `updated_at`-nya lebih baru dari tarikan terakhir
 *
 * Bentrok (dua HP ngedit script yang sama): editan yang terakhir NAIK yang
 * menang. Jamnya jam server (trigger updated_at), bukan jam HP.
 *
 * Akun lokal ("Lewati") nggak ikut sama sekali — nggak punya akun di server.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';
import { AppState } from 'react-native';

import type { User } from './auth';
import { amatiPerubahan, pasangDariServer, pemilikSekarang, scriptSekarang } from './store';
import { supabase } from './supabase';
import { cekBaris, gabung, keBaris, terbaru, type BarisScript } from './syncMap';

const KEY = (uid: string) => `affili.sync.v1.${uid}`;
export const kunciSync = KEY;

type Catatan = {
  /** updated_at server paling baru yang udah diturunin. null = belum pernah. */
  tarikan: string | null;
  /**
   * id -> nomor editan. Nomornya buat jaga-jaga: kalau user ngedit LAGI pas
   * versi lamanya lagi dinaikin, tandanya nggak boleh ikut kehapus.
   */
  kotor: Record<string, number>;
  /** id yang dihapus di HP ini dan belum dikabarin ke server. */
  hapus: string[];
  /**
   * id -> nomor editan yang DITOLAK server (SE-21). Tetap kotor (biar versi
   * HP nggak ketimpa server), tapi nggak dikirim ulang tiap putaran sampai
   * user ngedit lagi (nomornya berubah). Ditampilin di layar Akun.
   */
  gagal: Record<string, number>;
};

/** Fungsi, bukan konstanta: catatan diubah di tempat, objek kosongnya nggak boleh kebagi. */
const kosong = (): Catatan => ({ tarikan: null, kotor: {}, hapus: [], gagal: {} });

/** `in(...)` masuk URL; daftar hapus yang panjang dipecah biar URL-nya nggak kepanjangan. */
const POTONG_HAPUS = 100;

/** Jeda setelah editan terakhir sebelum naik — ngetik nggak bikin 1 request per huruf. */
const JEDA_MS = 2_000;
/**
 * Tarikan mundur sedikit dari cap terakhir. Baris yang commit-nya telat bisa
 * punya updated_at sedikit LEBIH LAMA dari yang udah ketarik; tanpa tumpang
 * tindih ini dia kelewat selamanya. Narik ulang baris yang sama aman.
 */
const TUMPANG_MS = 5_000;

let uid: string | null = null;
let catatan: Catatan = kosong();
let nomor = 0;
let tunda: ReturnType<typeof setTimeout> | null = null;
let jalan: Promise<void> | null = null;
let lagi = false;
let lepasAppState: (() => void) | null = null;

/**
 * Keadaan sinkron buat ditampilin (layar Akun). Tanpa ini user nggak punya
 * cara tau script-nya udah aman di server atau masih numpuk di HP.
 */
export type StatusSync = {
  jalan: boolean;
  gagal: boolean;
  terakhir: number | null;
  /** Jumlah script yang ditolak server dan belum bisa dicadangkan. */
  tertahan: number;
};
let status: StatusSync = { jalan: false, gagal: false, terakhir: null, tertahan: 0 };
const hitungTertahan = () => Object.keys(catatan.gagal).length;
const pendengar = new Set<() => void>();
const setStatus = (s: Partial<StatusSync>) => {
  status = { ...status, ...s };
  pendengar.forEach((l) => l());
};
export function useStatusSync(): StatusSync {
  return useSyncExternalStore(
    (l) => {
      pendengar.add(l);
      return () => pendengar.delete(l);
    },
    () => status,
  );
}

const simpanCatatan = () => {
  if (uid) AsyncStorage.setItem(KEY(uid), JSON.stringify(catatan)).catch(() => {});
};

function catatPerubahan(id: string, jenis: 'ubah' | 'hapus') {
  if (!uid) return;
  if (jenis === 'hapus') {
    delete catatan.kotor[id];
    delete catatan.gagal[id];
    if (!catatan.hapus.includes(id)) catatan.hapus.push(id);
  } else {
    catatan.kotor[id] = ++nomor;
    catatan.hapus = catatan.hapus.filter((h) => h !== id);
  }
  simpanCatatan();
  jadwalkan();
}

function jadwalkan(ms = JEDA_MS) {
  if (tunda) clearTimeout(tunda);
  tunda = setTimeout(() => {
    tunda = null;
    sinkronSekarang();
  }, ms);
}

/**
 * Satu putaran: naik dulu, baru turun. Urutan ini penting — kalau turun
 * duluan, editan HP ini yang belum naik bisa ketimpa versi server yang lebih
 * lama.
 *
 * Dipanggil barengan berkali-kali aman: yang datang pas lagi jalan cuma
 * nandain "ulang sekali lagi", bukan jalan paralel.
 */
export function sinkronSekarang(): Promise<void> {
  if (jalan) {
    lagi = true;
    return jalan;
  }
  jalan = (async () => {
    setStatus({ jalan: true });
    try {
      do {
        lagi = false;
        await putaran();
      } while (lagi && uid);
      if (uid) setStatus({ gagal: false, terakhir: Date.now() });
    } catch {
      // Gagal (offline, server sibuk): catatan kotor tetap ada, dicoba lagi
      // putaran berikutnya. Nggak ada yang ilang.
      setStatus({ gagal: true });
    } finally {
      jalan = null;
      setStatus({ jalan: false });
    }
  })();
  return jalan;
}

/** Error PostgREST yang punya kode = server NOLAK barisnya; tanpa kode = jaringan/timeout. */
const ditolakServer = (e: unknown) => !!(e as { code?: unknown } | null)?.code;

async function putaran() {
  const u = uid;
  if (!u || !supabase || pemilikSekarang() !== u) return;

  // Sesi supabase-js wajib punya akun yang sama. Kalau sesinya ilang / ganti
  // (anonim, akun lain), UPDATE di bawah lolos tanpa error tapi nyentuh 0
  // baris — dan antrean hapusnya dulu dibuang seolah beres (sync.ts:146).
  // Berhenti di sini; listener auth yang ngeluarin user.
  const { data: sd } = await supabase.auth.getSession();
  if (sd.session?.user.id !== u || sd.session.user.is_anonymous) throw new Error('sesi bukan milik akun ini');

  // --- naik: hapus ---
  const hapus = [...catatan.hapus];
  for (let i = 0; i < hapus.length; i += POTONG_HAPUS) {
    const bagian = hapus.slice(i, i + POTONG_HAPUS);
    const { error } = await supabase
      .from('script')
      .update({ deleted_at: new Date().toISOString() })
      .eq('user_id', u)
      .in('id', bagian);
    if (error) throw error;
    if (uid !== u) return;
    // Sesinya udah pasti akun ini, jadi id yang nggak kena = memang belum
    // pernah naik ke server. Nggak ada yang perlu dihapus di sana.
    catatan.hapus = catatan.hapus.filter((h) => !bagian.includes(h));
    simpanCatatan();
  }

  // --- naik: tambah & ubah ---
  const kirim = { ...catatan.kotor };
  const ada = new Map(scriptSekarang().map((s) => [s.id, s]));
  const siap: BarisScript[] = [];
  const ditolak = new Set<string>();
  for (const [id, n] of Object.entries(kirim)) {
    const s = ada.get(id);
    if (!s) continue;
    // Udah ditolak dan belum diedit lagi: jangan dikirim ulang tiap putaran.
    if (catatan.gagal[id] === n) continue;
    const b = keBaris(s, u);
    const alasan = cekBaris(b);
    if (alasan) {
      console.warn('sync: script nggak bisa dicadangkan', id.slice(0, 16), alasan);
      ditolak.add(id);
    } else siap.push(b);
  }
  if (siap.length) {
    const { error } = await supabase.from('script').upsert(siap, { onConflict: 'id' });
    if (error) {
      if (!ditolakServer(error)) throw error;
      // Satu baris racun bikin seluruh batch ditolak (SE-21). Kirim satu-satu:
      // yang sehat tetap naik, yang ditolak ditandai.
      for (const b of siap) {
        const { error: e1 } = await supabase.from('script').upsert([b], { onConflict: 'id' });
        if (!e1) continue;
        if (!ditolakServer(e1)) throw e1;
        console.warn('sync: script ditolak server', b.id.slice(0, 16), e1.code);
        ditolak.add(b.id);
      }
    }
  }
  if (uid !== u) return;
  // Yang dihapus tandanya cuma yang nomornya belum berubah selama dikirim.
  for (const [id, n] of Object.entries(kirim)) {
    if (catatan.kotor[id] !== n) continue;
    if (ditolak.has(id)) catatan.gagal[id] = n;
    else if (catatan.gagal[id] !== n) {
      delete catatan.kotor[id];
      delete catatan.gagal[id];
    }
  }
  // Script yang udah nggak ada di HP nggak perlu ditandai lagi.
  for (const id of Object.keys(catatan.gagal)) if (!Object.prototype.hasOwnProperty.call(catatan.kotor, id)) delete catatan.gagal[id];
  setStatus({ tertahan: hitungTertahan() });
  simpanCatatan();

  // --- turun ---
  let q = supabase.from('script').select('*').order('updated_at', { ascending: true });
  if (catatan.tarikan) {
    const mulai = new Date(Date.parse(catatan.tarikan) - TUMPANG_MS).toISOString();
    q = q.gt('updated_at', mulai);
  } else {
    // Tarikan pertama: yang udah kehapus nggak perlu diturunin sama sekali.
    q = q.is('deleted_at', null);
  }
  const { data, error } = await q;
  if (error) throw error;
  if (uid !== u) return;
  const turun = (data ?? []) as BarisScript[];
  if (turun.length) {
    pasangDariServer(u, gabung(scriptSekarang(), turun, new Set(Object.keys(catatan.kotor))));
  }
  catatan.tarikan = terbaru(turun, catatan.tarikan);
  simpanCatatan();
}

/**
 * Mulai sinkron buat user ini. Dipanggil SETELAH openStore selesai, biar
 * daftar script di store udah punya dia.
 */
export async function mulaiSync(user: User | null) {
  hentikanSync();
  if (!user || user.local || !supabase) return;
  const id = user.id;
  uid = id;

  let tersimpan: Catatan | null = null;
  try {
    const raw = await AsyncStorage.getItem(KEY(id));
    tersimpan = raw ? (JSON.parse(raw) as Catatan) : null;
  } catch {
    tersimpan = null;
  }
  if (uid !== id) return;

  if (tersimpan) {
    catatan = { ...kosong(), ...tersimpan };
    catatan.gagal ??= {};
    setStatus({ tertahan: hitungTertahan() });
  } else {
    // Pertama kali akun ini sinkron di HP ini: semua script yang udah ada di HP
    // dianggap baru, biar ikut naik dan nggak ketinggalan.
    catatan = kosong();
    for (const s of scriptSekarang()) catatan.kotor[s.id] = ++nomor;
    simpanCatatan();
  }
  nomor = Math.max(nomor, ...Object.values(catatan.kotor), 0);

  amatiPerubahan(catatPerubahan);
  const sub = AppState.addEventListener('change', (s) => {
    if (s === 'active') sinkronSekarang();
  });
  lepasAppState = () => sub.remove();

  await sinkronSekarang();
}

export function hentikanSync() {
  if (tunda) clearTimeout(tunda);
  tunda = null;
  amatiPerubahan(null);
  lepasAppState?.();
  lepasAppState = null;
  uid = null;
  catatan = kosong();
  setStatus({ jalan: false, gagal: false, terakhir: null, tertahan: 0 });
}
