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
 */
import AsyncStorage from '@react-native-async-storage/async-storage';

import type { Script } from './script';
import { kunciScript } from './store';
import { kunciSync } from './sync';

const KEY = 'affili.pindah.v1';

export const catatPindah = (idTamu: string) => AsyncStorage.setItem(KEY, idTamu);

/** Lupain niat pindah — misal tamunya login akun lain lewat jalur biasa. */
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
 * Gabungin laci tamu ke laci akun `keId`. Wajib selesai SEBELUM store dibuka
 * buat akun itu, kalau nggak store keburu baca laci yang belum digabung.
 */
export async function jalankanPindah(keId: string) {
  const dari = await AsyncStorage.getItem(KEY).catch(() => null);
  if (!dari || dari === keId) return;
  const tamu = await baca(kunciScript(dari));
  if (tamu.length) {
    const punya = await baca(kunciScript(keId));
    const ada = new Set(punya.map((s) => s.id));
    const gabung = [...tamu.filter((s) => !ada.has(s.id)), ...punya].sort(
      (a, b) => b.createdAt - a.createdAt,
    );
    await AsyncStorage.setItem(kunciScript(keId), JSON.stringify(gabung));
    // Catatan sinkron akun ini dibuang: tanpa catatan, sync.ts nganggep ini
    // sinkron pertama di HP ini, jadi SEMUA script (termasuk yang barusan
    // pindah) dinaikin. Narik ulang dari server aman, upsert-nya per id.
    await AsyncStorage.removeItem(kunciSync(keId));
    // Laci tamu baru dikosongin setelah salinannya pasti ketulis.
    await AsyncStorage.removeItem(kunciScript(dari));
  }
  await AsyncStorage.removeItem(KEY);
}
