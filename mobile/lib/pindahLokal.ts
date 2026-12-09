/**
 * Script akun tamu ("Lewati") ikut pindah ke akun beneran waktu user daftar.
 *
 * Akun tamu nyimpen script di laci HP-nya sendiri (id `local-…`). Tanpa
 * pemindahan, daftar akun = mulai dari nol, dan script yang udah dibikin
 * kelihatan "ilang" — padahal justru itu alasan orang mau daftar.
 *
 * Dua langkah, sengaja kepisah:
 *   1. catatPindah()    — dipanggil dari tombol "Daftar" di layar Akun tamu
 *   2. jalankanPindah() — dipanggil auth.ts begitu login akun beneran BERHASIL
 * Jadi tamu yang buka layar daftar terus batal, script-nya nggak kesentuh.
 *
 * Pengaman (K-8): penanda pindah kedaluwarsa setelah 24 jam, dibatalin waktu
 * keluar biasa / masuk tamu / hapus akun, dan auth.ts nanya user dulu sebelum
 * script tamu digabung. Tanpa itu, siapa pun yang login berikutnya di HP ini
 * nerima script tamu (dan ikut ke-upload ke akunnya).
 */
import AsyncStorage from '@react-native-async-storage/async-storage';

import type { Script } from './script';
import { kunciScript } from './store';
import { bacaPenanda, type Penanda } from './sesiAuth';
import { kunciSync } from './sync';

const KEY = 'affili.pindah.v1';

export const catatPindah = (idTamu: string, now = Date.now()) =>
  AsyncStorage.setItem(KEY, JSON.stringify({ dari: idTamu, at: now } satisfies Penanda));

export const batalPindah = () => AsyncStorage.removeItem(KEY);

const baca = async (key: string): Promise<Script[]> => {
  try {
    const raw = await AsyncStorage.getItem(key);
    const isi: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(isi) ? (isi as Script[]) : [];
  } catch {
    return [];
  }
};

/**
 * Ada script tamu yang nunggu dipindah ke akun `keId`? Balikin jumlahnya
 * (0 = nggak ada / penanda basi — penanda basi sekalian dibuang).
 */
export async function cekPindah(keId: string): Promise<number> {
  const p = bacaPenanda(await AsyncStorage.getItem(KEY).catch(() => null));
  if (!p || p.dari === keId) {
    await batalPindah().catch(() => {});
    return 0;
  }
  const n = (await baca(kunciScript(p.dari))).length;
  if (!n) await batalPindah().catch(() => {});
  return n;
}

/**
 * Gabungin laci tamu ke laci akun `keId`. Wajib selesai SEBELUM store dibuka
 * buat akun itu, kalau nggak store keburu baca laci yang belum digabung.
 */
export async function jalankanPindah(keId: string) {
  const p = bacaPenanda(await AsyncStorage.getItem(KEY).catch(() => null));
  const dari = p?.dari;
  if (!dari || dari === keId) {
    await batalPindah().catch(() => {});
    return;
  }
  const tamu = await baca(kunciScript(dari));
  if (tamu.length) {
    const punya = await baca(kunciScript(keId));
    const ada = new Set(punya.map((s) => s.id));
    const gabung = [...tamu.filter((s) => !ada.has(s.id)), ...punya].sort(
      (a, b) => b.createdAt - a.createdAt,
    );
    await AsyncStorage.setItem(kunciScript(keId), JSON.stringify(gabung));
    // Penanda dibuang begitu salinannya ketulis, SEBELUM laci tamu dikosongin:
    // kalau app mati di tengah, login akun lain berikutnya nggak boleh nerima
    // salinan yang sama lagi.
    await AsyncStorage.removeItem(KEY);
    // Catatan sinkron akun ini dibuang: tanpa catatan, sync.ts nganggep ini
    // sinkron pertama di HP ini, jadi SEMUA script (termasuk yang barusan
    // pindah) dinaikin. Narik ulang dari server aman, upsert-nya per id.
    await AsyncStorage.removeItem(kunciSync(keId));
    // Laci tamu baru dikosongin setelah salinannya pasti ketulis.
    await AsyncStorage.removeItem(kunciScript(dari));
  }
  await AsyncStorage.removeItem(KEY);
}
