/**
 * Semua script yang disimpan user, di AsyncStorage. Satu modul store dengan
 * useSyncExternalStore — nggak perlu Provider, nggak perlu reducer.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';

import { hapusFoto } from './image';
import type { NewScript, Script } from './script';

export * from './script';

/** Data dipisah per user — ganti akun nggak boleh kebawa script akun lama. */
const keyFor = (userId: string) => `afili.scripts.v1.${userId}`;

type State = { ready: boolean; scripts: Script[] };

let owner: string | null = null;
/** Nomor urut pembukaan store — cuma yang terakhir yang boleh nulis ke state. */
let bukaKe = 0;
let state: State = { ready: false, scripts: [] };
const listeners = new Set<() => void>();

function set(scripts: Script[], persist = true) {
  state = { ready: true, scripts };
  listeners.forEach((l) => l());
  if (persist && owner) AsyncStorage.setItem(keyFor(owner), JSON.stringify(scripts)).catch(() => {});
}

/**
 * Pasang store ke satu user. Dipanggil tiap sesi berubah; kalau userId null
 * (logout) store dikosongin tanpa nyentuh apa pun di disk.
 */
export async function openStore(userId: string | null) {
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
}

export function removeScript(id: string) {
  const buang = state.scripts.find((s) => s.id === id);
  const sisa = state.scripts.filter((s) => s.id !== id);
  set(sisa);
  // Foto dipakai bareng satu batch, jadi baru boleh dihapus kalau nggak ada
  // script lain yang megang. Tanpa ini foto numpuk di AsyncStorage selamanya.
  if (buang?.fotoId && !sisa.some((s) => s.fotoId === buang.fotoId)) {
    hapusFoto(buang.fotoId).catch(() => {});
  }
}
