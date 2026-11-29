/**
 * Nyari file video hasil rekaman buat diputer di dalam app.
 *
 * App SENGAJA nggak nyimpen salinan videonya. Satu file, satu tempat: Galeri
 * HP. Yang disimpen di script cuma `assetId` — string ~40 karakter — dan tiap
 * mau nonton, id itu ditukerin ke alamat file yang bisa diputer. Konsekuensinya
 * ukuran app nggak nambah sama sekali berapa pun banyaknya rekaman, dan
 * videonya tetep ada di Foto kayak biasa buat di-share ke TikTok.
 *
 * Harganya: kalau user hapus dari galeri, kita nggak punya cadangan. Itu bukan
 * kelalaian, itu pilihan — 30 video 1080p ≈ 1,2 GB kalau app nyimpen sendiri.
 * Yang bisa dilakukan cuma ngasih tau dengan jelas, dan itu yang dilakuin di
 * sini.
 */
import * as MediaLibrary from 'expo-media-library';

import type { Script } from './script';

export type HasilVideo = { ok: true; uri: string } | { ok: false; alasan: string };

export async function cariVideo(s: Script): Promise<HasilVideo> {
  // Rekaman lama, dari sebelum `assetId` ada. Yang tersisa cuma file cache, dan
  // itu boleh udah dihapus iOS — kalau nggak bisa diputer, ya emang udah nggak
  // ada. Nggak ada yang bisa diperbuat selain jujur.
  if (!s.assetId) {
    return s.videoUri
      ? { ok: true, uri: s.videoUri }
      : { ok: false, alasan: 'Rekaman ini disimpan sebelum fitur pemutar ada, jadi nggak kelacak.' };
  }

  // Izin BACA, dan baru diminta di sini. Waktu ngerekam app cuma butuh izin
  // nulis; minta izin baca duluan berarti nanya sesuatu yang belum tentu
  // kepakai, di momen user lagi mau syuting.
  const izin = await MediaLibrary.requestPermissionsAsync();
  if (!izin.granted) {
    return {
      ok: false,
      alasan: izin.canAskAgain
        ? 'Butuh izin baca galeri buat muter videonya.'
        : 'Izin galeri ditolak permanen. Nyalain lagi lewat Pengaturan iPhone.',
    };
  }

  try {
    // Cuma buat MASTIIN asetnya masih ada. Kalau udah dihapus user dari Foto,
    // ini yang ngelempar — dan itu jauh lebih enak daripada pemutar hitam tanpa
    // penjelasan. Sengaja `getFilename`, bukan `getUri`: yang ini cuma baca satu
    // kolom di database Foto, nggak ngebongkar filenya.
    await new MediaLibrary.Asset(s.assetId).getFilename();
  } catch {
    return { ok: false, alasan: 'Videonya udah nggak ada di galeri, kayaknya kehapus.' };
  }

  /**
   * Id-nya DIPAKAI APA ADANYA, bukan ditukerin dulu lewat `getUri()`.
   *
   * `getUri()` ngasih alamat file mentah di dalam pustaka Foto
   * (`file:///var/mobile/Media/DCIM/…`), dan alamat itu cuma bisa dibuka lewat
   * objek AVAsset yang ngeluarinnya — dia bawa izin sandbox yang nggak ikut
   * kalau yang dioper cuma string. Diputer dari situ hasilnya
   * "you don't have permission to view it".
   *
   * `assetId` sendiri udah berupa URL yang dimengerti pemutarnya: `ph://…` di
   * iOS, `content://…` di Android. expo-video yang ngurus nuker itu jadi file
   * yang kebuka, lengkap sama izinnya — dan sekalian ngunduh dari iCloud kalau
   * videonya lagi nggak ada di HP.
   */
  return { ok: true, uri: s.assetId };
}
