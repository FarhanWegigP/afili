/**
 * Setelan yang bisa diatur USER sendiri dari layar Akun.
 *
 * Dulu semua ini cuma bisa diubah lewat .env — artinya cuma yang megang kode
 * yang bisa ngatur jam pengingat atau durasi default. Nilai di .env sekarang
 * jadi bawaan pabrik; begitu user ngubah di layar Akun, punya dia yang dipakai.
 *
 * Disimpan per HP (bukan per akun): pengingat itu urusan HP yang bunyi, dan
 * default borang itu kebiasaan di HP yang dipegang.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';

import { REMINDER } from './config';
import { migrasiKunci } from './migrasiKunci';
import { DEFAULT_DURASI, DEFAULT_TONE, DEFAULT_VARIASI, DURASI, TONE, VARIASI_MAX, VARIASI_MIN } from './options';

const KEY = 'affili.setelan.v1';

export type Setelan = {
  /** Kirim notif sebelum jadwal syuting. */
  pengingat: boolean;
  /** Berapa menit sebelum jam syuting notifnya bunyi. */
  menitSebelum: number;
  /** Nilai awal borang Buat Script. */
  durasi: number;
  tone: string;
  variasi: number;
  /**
   * Izin kirim isian formulir ke OpenAI (App Review 5.1.2(i)). Disimpan per HP,
   * BUKAN per akun: reviewer yang pasang ulang harus ketemu pertanyaannya lagi.
   */
  izinAI: boolean;
};

/** Pilihan "berapa lama sebelumnya". Di luar ini nggak kepake di lapangan. */
export const PILIHAN_MENIT = [15, 30, 60, 120] as const;

export const BAWAAN: Setelan = {
  pengingat: true,
  menitSebelum: REMINDER.leadMinutes,
  durasi: DEFAULT_DURASI,
  tone: DEFAULT_TONE,
  variasi: DEFAULT_VARIASI,
  izinAI: false,
};

let state: Setelan = BAWAAN;
const listeners = new Set<() => void>();

/**
 * Isi dari disk bisa basi: durasi yang udah dibuang dari daftar pilihan, tone
 * yang namanya diganti. Nilai yang nggak ada di pilihan bikin segmen kosong
 * tanpa yang kepilih, jadi yang nggak sah balik ke bawaan.
 */
function rapikan(x: Partial<Setelan>): Setelan {
  return {
    pengingat: typeof x.pengingat === 'boolean' ? x.pengingat : BAWAAN.pengingat,
    menitSebelum:
      typeof x.menitSebelum === 'number' && x.menitSebelum >= 0 ? x.menitSebelum : BAWAAN.menitSebelum,
    durasi: typeof x.durasi === 'number' && DURASI.includes(x.durasi) ? x.durasi : BAWAAN.durasi,
    tone: TONE.some((t) => t.id === x.tone) ? (x.tone as string) : BAWAAN.tone,
    variasi:
      typeof x.variasi === 'number' && Number.isInteger(x.variasi) && x.variasi >= VARIASI_MIN && x.variasi <= VARIASI_MAX
        ? x.variasi
        : BAWAAN.variasi,
    izinAI: x.izinAI === true,
  };
}

let loading: Promise<void> | null = null;
export function loadSetelan() {
  loading ??= (async () => {
    await migrasiKunci();
    try {
      const raw = await AsyncStorage.getItem(KEY);
      if (raw) state = rapikan(JSON.parse(raw));
    } catch {
      // Rusak = pakai bawaan. Setelan yang ilang jauh lebih ringan akibatnya
      // daripada app yang nggak mau kebuka.
    }
    listeners.forEach((l) => l());
  })();
  return loading;
}

export const getSetelan = () => state;

export function ubahSetelan(patch: Partial<Setelan>) {
  state = rapikan({ ...state, ...patch });
  listeners.forEach((l) => l());
  AsyncStorage.setItem(KEY, JSON.stringify(state)).catch(() => {});
}

export function useSetelan(): Setelan {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => state,
  );
}
