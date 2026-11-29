/**
 * Potong & sambung video beneran (AVFoundation, lihat ios/VideoTools.swift).
 *
 * Cuma ada di development build iOS. Di Expo Go / Android / web `tersedia`
 * false — pemanggil wajib punya jalur cadangan, jangan anggap modul ini ada.
 */
import Native from './src/VideoToolsModule';

export const tersedia = Native != null;

/** Ambil rentang [mulai, selesai] detik dari satu file. Balikin URI file baru. */
export function potong(uri: string, mulai: number, selesai: number): Promise<string> {
  if (!Native) return Promise.reject(new Error('Potong video belum tersedia di versi app ini.'));
  return Native.potong(uri, mulai, selesai);
}

/** Sambung beberapa file jadi satu, urut. Balikin URI file baru. */
export function sambung(uris: string[]): Promise<string> {
  if (!Native) return Promise.reject(new Error('Sambung video belum tersedia di versi app ini.'));
  return Native.sambung(uris);
}

/**
 * Tombol volume / remote Bluetooth jadi tombol rana selama `onTekan` dipasang.
 * Balikin fungsi buat melepas. iOS < 17.2 atau tanpa modul = nggak ngapa-ngapain
 * (tombol volume tetap ngatur volume, nggak ada yang rusak).
 */
export function dengarTombolFisik(onTekan: () => void): () => void {
  const modul = Native;
  if (!modul) return () => {};
  let ok = false;
  try {
    ok = modul.pasangTombolFisik();
  } catch {
    return () => {};
  }
  if (!ok) return () => {};
  const sub = modul.addListener('onTombolFisik', onTekan);
  return () => {
    sub.remove();
    modul.lepasTombolFisik();
  };
}
