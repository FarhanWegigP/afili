/**
 * Posisi & ukuran panel teleprompter, disimpan biar nggak diatur ulang tiap
 * kali buka kamera. Ini knob kalibrasi: jarak HP ke muka, tinggi tripod, dan
 * di mana lensa berada beda-beda tiap orang, jadi satu ukuran nggak akan pas
 * buat semua.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';

const KEY = 'afili.prompter.box.v1';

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
  h: Math.round(stage.h * 0.72),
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
