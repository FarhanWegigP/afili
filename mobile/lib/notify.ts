/**
 * Pengingat shooting. Board minta "sejam sebelum jadwal konten user".
 *
 * Script cuma nyimpen TANGGAL, bukan jam, jadi jam syutingnya diambil dari
 * satu setelan (default 19:00 — jam orang pulang dan sempat rekam), dan
 * notifnya dikirim sejam sebelum itu.
 */
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

import { REMINDER } from './config';
import { menitJam, pada } from './date';
import type { Script } from './script';

/** Jam syuting default (24h) dari .env. Diubah pas jalan lewat setShootHour(). */
let shootHour = REMINDER.shootHour;
export const getShootHour = () => shootHour;
export const setShootHour = (h: number) => {
  shootHour = Math.min(23, Math.max(1, Math.round(h)));
};

const LEAD_MINUTES = REMINDER.leadMinutes;

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

export async function ensurePermission(): Promise<boolean> {
  const current = await Notifications.getPermissionsAsync();
  if (current.granted) return true;
  if (!current.canAskAgain) return false;
  const asked = await Notifications.requestPermissionsAsync();
  return asked.granted;
}

/** Android wajib punya channel, kalau nggak notifnya diam-diam nggak bunyi. */
export async function setupAndroidChannel() {
  if (Platform.OS !== 'android') return;
  await Notifications.setNotificationChannelAsync('shoot', {
    name: 'Pengingat shooting',
    importance: Notifications.AndroidImportance.HIGH,
    vibrationPattern: [0, 250, 250, 250],
  });
}

/**
 * Kapan notif buat script ini seharusnya bunyi. null = jadwalnya udah lewat.
 *
 * Jamnya dari SCRIPT-nya, bukan satu jam yang sama buat semua. Dulu semua orang
 * dapet notif jam yang sama walau niat syutingnya pagi — setelan global cuma
 * jadi cadangan buat script yang jamnya belum diisi.
 */
export function reminderAt(script: Script, now = new Date()): Date | null {
  const at = new Date(pada(script.date, script.jam, shootHour).getTime() - LEAD_MINUTES * 60_000);
  return at.getTime() > now.getTime() ? at : null;
}

/**
 * Pasang ulang semua pengingat dari nol.
 *
 * ponytail: batal-semua-lalu-jadwal-ulang, bukan diff per script. Jumlah
 * script segini kecil, dan diff itu sumber bug "notif hantu" yang paling
 * sering. Ganti kalau udah ratusan script.
 */
/**
 * Antrean satu jalur. syncReminders dipanggil tiap daftar script berubah, dan
 * isinya "batalin semua lalu pasang ulang" yang pakai await di tengah. Dua
 * jalannya yang tumpang tindih bikin cancelAll milik yang kedua ngehapus notif
 * yang baru aja dipasang yang pertama — dan pengingatnya ilang tanpa jejak.
 */
let antre: Promise<unknown> = Promise.resolve();

export function syncReminders(scripts: Script[]) {
  const next = antre.then(
    () => syncSekarang(scripts),
    () => syncSekarang(scripts),
  );
  antre = next;
  return next;
}

async function syncSekarang(scripts: Script[]) {
  if (!(await ensurePermission())) return 0;
  await setupAndroidChannel();
  await Notifications.cancelAllScheduledNotificationsAsync();

  const now = new Date();
  // Satu notif per JAM SYUTING, bukan per script — 5 variasi satu produk di jam
  // yang sama nggak boleh jadi 5 dering beruntun. Dikelompokin sama tanggal DAN
  // jam: dua sesi di hari yang sama (pagi & sore) emang harusnya bunyi dua kali.
  const perSesi = new Map<string, Script[]>();
  for (const s of scripts) {
    if (s.shot) continue;
    if (!reminderAt(s, now)) continue;
    const kunci = `${s.date}|${menitJam(s.jam) ?? shootHour * 60}`;
    const list = perSesi.get(kunci) ?? [];
    list.push(s);
    perSesi.set(kunci, list);
  }

  let dipasang = 0;
  for (const [, list] of perSesi) {
    const at = reminderAt(list[0], now);
    if (!at) continue;
    const produk = [...new Set(list.map((s) => s.produk))];
    await Notifications.scheduleNotificationAsync({
      content: {
        title: 'Sejam lagi jadwal shooting 🎬',
        body:
          list.length === 1
            ? `${produk[0]} — ${list[0].durasi} detik. Script udah siap di app.`
            : `${list.length} script nunggu: ${produk.join(', ')}.`,
        data: { date: list[0].date },
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date: at,
        channelId: 'shoot',
      },
    });
    dipasang++;
  }
  return dipasang;
}

export const cancelAll = () => Notifications.cancelAllScheduledNotificationsAsync();
