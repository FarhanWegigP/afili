/**
 * Posisi & ukuran panel teleprompter, disimpan biar nggak diatur ulang tiap
 * kali buka kamera. Ini knob kalibrasi: jarak HP ke muka, tinggi tripod, dan
 * di mana lensa berada beda-beda tiap orang, jadi satu ukuran nggak akan pas
 * buat semua.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';

const KEY = 'affili.prompter.box.v1';

export type Box = { x: number; y: number; w: number; h: number };

export const MIN_W = 200;
export const MIN_H = 130;

/** Panel dijaga tetap di dalam panggung dan nggak lebih kecil dari batas baca. */
export function clampBox(b: Box, stage: { w: number; h: number }): Box {
  const w = Math.round(Math.min(Math.max(b.w, MIN_W), stage.w));
  const h = Math.round(Math.min(Math.max(b.h, MIN_H), stage.h));
  return {
    w,
    h,
    x: Math.round(Math.min(Math.max(b.x, 0), Math.max(0, stage.w - w))),
    y: Math.round(Math.min(Math.max(b.y, 0), Math.max(0, stage.h - h))),
  };
}

/** Default: selebar panggung, nempel atas. */
export const defaultBox = (stage: { w: number; h: number }): Box => ({
  x: 0,
  y: 0,
  w: stage.w,
  // 42%, bukan 72%: baris yang lagi dibaca harus dekat lensa (sepertiga atas),
  // biar mata nggak kelihatan nunduk di video. User masih bisa narik lebih panjang.
  h: Math.round(stage.h * 0.42),
});

export async function loadBox(): Promise<Box | null> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    if (!raw) return null;
    const b = JSON.parse(raw) as Partial<Box>;
    const ok = (['x', 'y', 'w', 'h'] as const).every((k) => Number.isFinite(b[k]));
    return ok ? (b as Box) : null;
  } catch {
    return null;
  }
}

export const saveBox = (b: Box) => AsyncStorage.setItem(KEY, JSON.stringify(b)).catch(() => {});
export const resetBox = () => AsyncStorage.removeItem(KEY).catch(() => {});

// --- kecepatan gulung ------------------------------------------------------
// Ditaruh di file yang sama karena alasannya sama persis kayak ukuran panel:
// ini knob kalibrasi personal. Kecepatan baca orang beda-beda, dan sekali nemu
// yang pas, ngulang nyetel tiap buka kamera itu pekerjaan yang nggak ada
// hasilnya.

const KEY_SPEED = 'affili.prompter.speed.v1';

export const SPEED_MIN = 0.5;
/** 5x itu udah lebih cepat dari orang bisa baca — tapi batasnya sengaja jauh:
 *  yang dipakai buat ngapalin naskah (dibaca sekilas, bukan diucapin) beda jauh
 *  sama yang dipakai buat ngomong. */
export const SPEED_MAX = 5;
/** Loncatan satu takik. 0.1 cukup halus buat kerasa, cukup kasar buat diinget. */
export const SPEED_STEP = 0.1;

/**
 * Semua takik yang bisa dipilih.
 *
 * Dibulatin ke satu desimal, dan itu WAJIB: 0.5 + 0.1*2 di floating point itu
 * 0.7000000000000001. Tanpa pembulatan, angka yang kesimpen ke disk beda tipis
 * sama yang ada di daftar, `indexOf` meleset, dan penggarisnya balik ke posisi
 * awal tiap kali dibuka.
 */
export const SPEEDS = Array.from(
  { length: Math.round((SPEED_MAX - SPEED_MIN) / SPEED_STEP) + 1 },
  (_, i) => Math.round((SPEED_MIN + i * SPEED_STEP) * 10) / 10,
);

/** Angka apa pun -> takik terdekat yang sah. */
export const clampSpeed = (v: number) => {
  if (!Number.isFinite(v)) return 1;
  const i = Math.round((v - SPEED_MIN) / SPEED_STEP);
  return SPEEDS[Math.min(SPEEDS.length - 1, Math.max(0, i))];
};

/** Posisi takik `v` di daftar. Dipakai penggaris buat nentuin titik gulungnya. */
export const speedIndex = (v: number) =>
  Math.min(SPEEDS.length - 1, Math.max(0, Math.round((v - SPEED_MIN) / SPEED_STEP)));

export async function loadSpeed(): Promise<number | null> {
  try {
    const raw = await AsyncStorage.getItem(KEY_SPEED);
    const v = raw === null ? NaN : Number(raw);
    return Number.isFinite(v) ? clampSpeed(v) : null;
  } catch {
    return null;
  }
}

export const saveSpeed = (v: number) =>
  AsyncStorage.setItem(KEY_SPEED, String(v)).catch(() => {});

/**
 * Posisi jari di layar -> takik kecepatan.
 *
 * Dipetakan ke LEBAR PENUH: tepi kiri paling pelan, tepi kanan paling cepat.
 * `tepi` itu sisa di kiri & kanan yang nggak ikut dihitung — jari nggak bisa
 * beneran nyentuh x=0 atau x=lebar, jadi tanpa sisa itu dua ujung rentangnya
 * secara praktis nggak pernah kejangkau.
 *
 * Ditaruh di sini, bukan di dalam handler-nya, biar bisa dites: salah tanda
 * atau salah bagi di sini nggak bikin error, cuma bikin kecepatannya kebalik
 * atau mentok sebelah — dan itu cuma ketauan kalau dicoba di HP.
 */
export const speedDariX = (x: number, lebar: number, tepi: number) => {
  const pakai = Math.max(1, lebar - tepi * 2);
  return clampSpeed(SPEED_MIN + ((x - tepi) / pakai) * (SPEED_MAX - SPEED_MIN));
};

// --- cermin (mirror) kamera depan -----------------------------------------

const KEY_CERMIN = 'affili.prompter.cermin.v1';

export async function loadCermin(): Promise<boolean | null> {
  try {
    const raw = await AsyncStorage.getItem(KEY_CERMIN);
    return raw === null ? null : raw === '1';
  } catch {
    return null;
  }
}

export const saveCermin = (v: boolean) =>
  AsyncStorage.setItem(KEY_CERMIN, v ? '1' : '0').catch(() => {});
