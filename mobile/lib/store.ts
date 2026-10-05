/**
 * Semua script yang disimpan user, di AsyncStorage. Satu modul store dengan
 * useSyncExternalStore — nggak perlu Provider, nggak perlu reducer.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';
import { AppState } from 'react-native';

import { hapusFoto } from './image';
import type { NewScript, Script } from './script';

export * from './script';

/** Data dipisah per user — ganti akun nggak boleh kebawa script akun lama. */
const keyFor = (userId: string) => `affili.scripts.v1.${userId}`;
/** Dibuka buat pindah data akun tamu & hapus akun — satu sumber nama kunci. */
export const kunciScript = keyFor;

type State = { ready: boolean; scripts: Script[] };

let owner: string | null = null;
/** Nomor urut pembukaan store — cuma yang terakhir yang boleh nulis ke state. */
let bukaKe = 0;
let state: State = { ready: false, scripts: [] };
const listeners = new Set<() => void>();

/**
 * Tulis ke disk ditunda sebentar dan digabung.
 *
 * Ngedit isi script itu nulis ULANG seluruh daftar tiap ketikan. Terukur: 400
 * script = 322 KB per tulisan. Ngirim segitu ke flash 5-10 kali per detik pas
 * user ngetik itu bikin patah-patah, boros baterai, dan nyiksa penyimpanan —
 * padahal yang dilihat user cuma state di memori, yang tetap update seketika.
 *
 * Yang dijaga: JANGAN sampai ada yang ilang. Tulisan dipaksa keluar pas app
 * masuk background dan pas ganti akun, jadi jendela rawannya cuma kalau app
 * di-kill paksa dalam PERSIST_MS terakhir.
 */
const PERSIST_MS = 400;
let tunda: ReturnType<typeof setTimeout> | null = null;
/** Pemilik saat tulisan dijadwalkan — bukan pemilik sekarang. Ganti akun di
 *  tengah tunda nggak boleh bikin script lama nyasar ke kunci akun baru. */
let tundaOwner: string | null = null;
let tundaData: Script[] | null = null;

function tulisSekarang() {
  if (tunda) {
    clearTimeout(tunda);
    tunda = null;
  }
  if (!tundaOwner || !tundaData) return;
  const key = keyFor(tundaOwner);
  const json = JSON.stringify(tundaData);
  tundaOwner = null;
  tundaData = null;
  AsyncStorage.setItem(key, json).catch(() => {});
}

/** Dipanggil sebelum ganti akun & pas app mau ke background. */
export const flushStore = tulisSekarang;

function jadwalTulis(scripts: Script[]) {
  if (!owner) return;
  // Pemilik berubah sebelum tulisan lama keluar: keluarin dulu yang lama.
  if (tundaOwner && tundaOwner !== owner) tulisSekarang();
  tundaOwner = owner;
  tundaData = scripts;
  if (tunda) clearTimeout(tunda);
  tunda = setTimeout(tulisSekarang, PERSIST_MS);
}

// App ke background = kesempatan terakhir yang dijamin buat nulis.
AppState.addEventListener('change', (s) => {
  if (s !== 'active') tulisSekarang();
});

/**
 * Yang dikabari tiap script diubah/dihapus LEWAT APP (bukan lewat data server
 * yang turun). sync.ts yang daftar di sini; store nggak import sync biar nggak
 * muter (sync butuh store, store nggak butuh sync).
 */
type Pengamat = (id: string, jenis: 'ubah' | 'hapus') => void;
let pengamat: Pengamat | null = null;
export function amatiPerubahan(fn: Pengamat | null) {
  pengamat = fn;
}
const kabari = (id: string, jenis: 'ubah' | 'hapus') => pengamat?.(id, jenis);

function set(scripts: Script[], persist = true) {
  // State di memori tetap seketika — ini yang dilihat user.
  state = { ready: true, scripts };
  listeners.forEach((l) => l());
  if (persist) jadwalTulis(scripts);
}

/**
 * Pasang store ke satu user. Dipanggil tiap sesi berubah; kalau userId null
 * (logout) store dikosongin tanpa nyentuh apa pun di disk.
 */
export async function openStore(userId: string | null) {
  // Simpanan yang masih nunggu punya pemilik LAMA — keluarin sebelum ganti.
  tulisSekarang();
  owner = userId;
  if (!userId) {
    state = { ready: true, scripts: [] };
    listeners.forEach((l) => l());
    return;
  }
  // getItem itu async, dan openStore dipanggil tiap sesi berubah. Tanpa penanda
  // ini, pembacaan user LAMA yang resolve belakangan bakal nimpa state user
  // baru — dan tulisan sesudahnya nyimpen script orang lain ke kunci dia.
  const token = ++bukaKe;
  try {
    const raw = await AsyncStorage.getItem(keyFor(userId));
    if (token !== bukaKe) return;
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    set(Array.isArray(parsed) ? (parsed as Script[]) : [], false);
  } catch {
    if (token !== bukaKe) return;
    set([], false);
  }
}

export function useStore(): State {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => state,
  );
}

const newId = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;

export function addScript(s: NewScript): Script {
  const script: Script = { ...s, id: newId(), shot: false, createdAt: Date.now() };
  set([script, ...state.scripts]);
  kabari(script.id, 'ubah');
  return script;
}

export function updateScript(id: string, patch: Partial<Script>) {
  set(
    state.scripts.map((s) => {
      if (s.id !== id) return s;
      const next = { ...s, ...patch };
      // shotAt diurus di sini, bukan di tiap pemanggil — quest harian & streak
      // baca stempel waktu ini, dan satu pemanggil yang lupa = streak salah.
      if (patch.shot === true && !next.shotAt) next.shotAt = Date.now();
      if (patch.shot === false) delete next.shotAt;
      return next;
    }),
  );
  kabari(id, 'ubah');
}

export function removeScript(id: string) {
  const buang = state.scripts.find((s) => s.id === id);
  const sisa = state.scripts.filter((s) => s.id !== id);
  set(sisa);
  kabari(id, 'hapus');
  // Foto dipakai bareng satu batch, jadi baru boleh dihapus kalau nggak ada
  // script lain yang megang. Tanpa ini foto numpuk di AsyncStorage selamanya.
  if (buang?.fotoId && !sisa.some((s) => s.fotoId === buang.fotoId)) {
    hapusFoto(buang.fotoId).catch(() => {});
  }
}

/** Daftar script user yang lagi kebuka sekarang. Dipakai sync.ts. */
export const scriptSekarang = () => state.scripts;
export const pemilikSekarang = () => owner;

/**
 * Pasang hasil gabungan dari server. Tetap disimpan ke disk, tapi NGGAK
 * ngabarin pengamat — ini data yang baru turun dari server, bukan editan user,
 * jadi nggak boleh ditandai buat dinaikin lagi.
 *
 * `untuk` dicek biar tarikan punya akun lama yang telat selesai nggak nimpa
 * daftar akun yang baru login.
 */
export function pasangDariServer(untuk: string, scripts: Script[]) {
  if (owner !== untuk) return;
  set(scripts);
}
