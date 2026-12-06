/**
 * Kirim jadwal shooting ke Kalender bawaan HP.
 *
 * Ditulis LANGSUNG, bukan lewat lembar "Add Event" bawaan iOS. Konsekuensinya
 * dua, dan dua-duanya diurus di sini:
 *   1. Perlu izin kalender dari user.
 *   2. Nggak ada layar konfirmasi yang natural nolak event dobel — jadi id
 *      event-nya disimpan di script (`eventId`). Pencet kedua kali =
 *      MEMPERBARUI event yang sama, bukan bikin baru.
 */
// WAJIB dari `/legacy`: di SDK 58, fungsi `...Async` yang di-import dari
// 'expo-calendar' sengaja langsung throw ("deprecated"). Itu yang bikin
// simpan ke Kalender HP selalu gagal di build 3–4.
import * as Calendar from 'expo-calendar/legacy';
import { Platform } from 'react-native';

import { menitJam, pada } from './date';
import { REMINDER } from './config';
import type { Script } from './script';

/** Lama sesi kalau user nggak ngisi jam selesai, dalam menit. */
const LAMA = 60;

export class AgendaError extends Error {}

/**
 * Kalender mana yang ditulisin.
 *
 * iOS punya "default calendar" yang emang maksudnya buat ini. Android nggak,
 * jadi diambil yang pertama yang boleh diubah — kalender akun Google-nya user.
 */
async function kalenderTujuan(): Promise<string> {
  if (Platform.OS === 'ios') {
    const def = await Calendar.getDefaultCalendarAsync();
    if (def?.id) return def.id;
  }
  const semua = await Calendar.getCalendarsAsync(Calendar.EntityTypes.EVENT);
  const bisa = semua.find((c) => c.allowsModifications);
  if (!bisa) throw new AgendaError('Nggak nemu kalender yang bisa ditulis di HP ini.');
  return bisa.id;
}

/** Isi event-nya. Dipisah biar bikin & memperbarui pakai bahan yang sama persis. */
function isiEvent(s: Script) {
  const mulai = pada(s.date, s.jam, REMINDER.shootHour);
  // Jam selesai yang lebih awal dari mulai (salah ketik, atau lewat tengah
  // malam) diabaikan — event dengan durasi minus ditolak sistem kalendernya.
  const habis = menitJam(s.jamSelesai);
  const awal = menitJam(s.jam) ?? REMINDER.shootHour * 60;
  const lama = habis !== null && habis > awal ? habis - awal : LAMA;
  return {
    title: `Syuting: ${s.produk}`,
    startDate: mulai,
    endDate: new Date(mulai.getTime() + lama * 60_000),
    // Hook-nya ikut ditaruh di catatan: kalau notifnya kebuka pas lagi di luar,
    // itu yang bikin kamu inget videonya soal apa tanpa buka app.
    notes: [s.premis, s.hook].filter(Boolean).join('\n\n'),
    alarms: [{ relativeOffset: -REMINDER.leadMinutes }],
  };
}

/**
 * Simpan/perbarui jadwal script ini di Kalender HP. Balikin id event-nya biar
 * pemanggil bisa nyimpen ke script.
 *
 * `eventId` yang udah nggak ada di HP (user hapus manual) nggak dianggap error:
 * dibikinin yang baru.
 */
export async function keKalender(s: Script): Promise<string> {
  const izin = await Calendar.requestCalendarPermissionsAsync();
  if (!izin.granted) {
    throw new AgendaError(
      izin.canAskAgain
        ? 'Butuh izin kalender buat nyimpen jadwalnya.'
        : 'Izin kalender ditolak permanen. Nyalain lagi lewat Pengaturan iPhone.',
    );
  }

  const isi = isiEvent(s);
  if (s.eventId) {
    try {
      await Calendar.updateEventAsync(s.eventId, isi);
      return s.eventId;
    } catch {
      // Event-nya udah dihapus user dari Kalender. Lanjut bikin baru.
    }
  }
  return Calendar.createEventAsync(await kalenderTujuan(), isi);
}

/**
 * Hapus acara Kalender HP milik script yang dihapus.
 *
 * Satu acara bisa dipakai BARENG beberapa script (variasi satu batch = satu
 * sesi syuting). Jadi acaranya cuma dihapus kalau udah nggak ada script lain
 * yang masih megang id itu — `sisa` = semua script SETELAH yang ini dibuang.
 *
 * Nggak pernah nanya izin (hapus script bukan momen buat pop-up izin) dan
 * gagalnya diam: acara yang udah dihapus manual itu bukan masalah.
 */
export async function hapusAcara(eventId: string | undefined, sisa: Script[]) {
  if (!eventId || sisa.some((x) => x.eventId === eventId)) return;
  try {
    const izin = await Calendar.getCalendarPermissionsAsync();
    if (!izin.granted) return;
    await Calendar.deleteEventAsync(eventId);
  } catch {
    // Udah nggak ada di HP — beres juga.
  }
}
