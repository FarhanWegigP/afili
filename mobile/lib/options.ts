import type { IconName } from '../components/icons';
import { FORM } from './config';

export const KATEGORI: { label: string; icon: IconName }[] = [
  { label: 'Skincare', icon: 'skincare' },
  { label: 'Fashion', icon: 'tag' },
  { label: 'F&B', icon: 'cup' },
  { label: 'Gadget', icon: 'gadget' },
  { label: 'Home', icon: 'house' },
];

/**
 * `id` wajib sama persis sama heading di tone_cards.md — itu yang dicari
 * loadToneCard(). Nambah gaya = tambah blok di tone_cards.md + satu baris di sini.
 */
export const TONE: { id: string; label: string; icon: IconName }[] = [
  { id: 'fun', label: 'Fun', icon: 'smiley' },
  { id: 'racun', label: 'Hard-sell', icon: 'fire' },
  { id: 'storytelling', label: 'Storytelling', icon: 'book' },
  { id: 'edukatif', label: 'Edukatif', icon: 'chat' },
  { id: 'formal', label: 'Formal', icon: 'tie' },
];

export const toneLabel = (id: string) => TONE.find((t) => t.id === id)?.label ?? id;
export const toneIcon = (id: string): IconName => TONE.find((t) => t.id === id)?.icon ?? 'smiley';
export const kategoriIcon = (label: string): IconName =>
  KATEGORI.find((k) => k.label === label)?.icon ?? 'tag';

/** Detik. Sama di layar Create dan di kamera biar nggak ada dua daftar. */
export const DURASI: readonly number[] = FORM.durasiPilihan;

/** Batas durasi custom di kamera. */
export const DURASI_MIN = 5;
export const DURASI_MAX = 600;

export const clampDurasi = (n: number) =>
  Math.min(DURASI_MAX, Math.max(DURASI_MIN, Math.round(n)));
/** Jumlah script sekali bikin pakai AI. Diketik bebas di rentang ini. */
export const VARIASI_MIN = 1;
export const VARIASI_MAX = 10;
export const clampVariasi = (n: number) =>
  Math.min(VARIASI_MAX, Math.max(VARIASI_MIN, Math.round(n)));

/** Nilai awal form Buat Script. Dari .env, jadi bisa diubah tanpa nyentuh kode. */
export const DEFAULT_TONE = TONE.find((t) => t.id === FORM.tone)?.id ?? TONE[0].id;
/** Default yang nggak ada di daftar pilihan bikin segmented control kosong. */
export const DEFAULT_DURASI = DURASI.includes(FORM.durasi) ? FORM.durasi : DURASI[0];
export const DEFAULT_VARIASI = clampVariasi(FORM.variasi);
