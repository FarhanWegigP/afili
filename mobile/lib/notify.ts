/**
 * Pengingat shooting. Board minta "sejam sebelum jadwal konten user".
 *
 * Script cuma nyimpen TANGGAL, bukan jam, jadi jam syutingnya diambil dari
 * satu setelan (default 19:00 — jam orang pulang dan sempat rekam), dan
 * notifnya dikirim sejam sebelum itu.
 */
import * as Notifications from 'expo-notifications';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Alert, Linking, Platform } from 'react-native';

import { REMINDER } from './config';
import { menitJam, pada } from './date';
import type { Script } from './script';
import { getSetelan, ubahSetelan } from './setelan';

/** Jam syuting default (24h) dari .env. Diubah pas jalan lewat setShootHour(). */
let shootHour = REMINDER.shootHour;
export const getShootHour = () => shootHour;
export const setShootHour = (h: number) => {
  shootHour = Math.min(23, Math.max(1, Math.round(h)));
};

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
    name: 'Pengingat syuting',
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
  // Dibaca tiap kali, bukan dikunci pas modul kebuka: user bisa ngubahnya
  // dari layar Akun kapan aja.
  const menit = getSetelan().menitSebelum;
  const at = new Date(pada(script.date, script.jam, shootHour).getTime() - menit * 60_000);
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

/** 60 -> "Sejam", 120 -> "2 jam", 30 -> "30 menit". Judul notif ikut setelan. */
export const jedaTeks = (menit: number) =>
  menit === 60 ? 'Sejam' : menit % 60 === 0 ? `${menit / 60} jam` : `${menit} menit`;

export function syncReminders(scripts: Script[]) {
  const next = antre.then(
    () => syncSekarang(scripts),
    () => syncSekarang(scripts),
  );
  antre = next;
  return next;
}

async function syncSekarang(scripts: Script[]) {
  // Dimatiin dari layar Akun = sapu bersih. Tanpa ini notif yang udah
  // kepasang sebelumnya tetap bunyi walau saklarnya udah mati.
  if (!getSetelan().pengingat) {
    await Notifications.cancelAllScheduledNotificationsAsync();
    return 0;
  }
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

  // Izin baru ditanya kalau emang ada yang mau diingetin. Dulu ditanya begitu
  // login, sebelum user punya jadwal apa pun — pop-up izin tanpa konteks itu
  // yang bikin orang refleks mencet "Jangan Izinkan".
  if (!perSesi.size) {
    await Notifications.cancelAllScheduledNotificationsAsync();
    return 0;
  }
  // NGGAK nanya di sini. Fungsi ini jalan dari efek global (tiap jadwal
  // berubah), jadi kalau dia yang nanya, pop-up izinnya nongol tanpa konteks
  // di layar mana pun user lagi berada. Yang nanya: `tawarkanPengingat`.
  if (!(await Notifications.getPermissionsAsync()).granted) return 0;
  await setupAndroidChannel();
  await Notifications.cancelAllScheduledNotificationsAsync();

  let dipasang = 0;
  for (const [, list] of perSesi) {
    const at = reminderAt(list[0], now);
    if (!at) continue;
    const produk = [...new Set(list.map((s) => s.produk))];
    await Notifications.scheduleNotificationAsync({
      content: {
        title: `${jedaTeks(getSetelan().menitSebelum)} lagi jadwal syuting 🎬`,
        body:
          list.length === 1
            ? `${produk[0]}, ${list[0].durasi} detik. Script udah siap di app.`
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

/**
 * Sapu semua pengingat — dipanggil waktu keluar & hapus akun (K-9). Tanpa
 * ini nama produk punya user sebelumnya tetap nongol di layar kunci.
 * Lewat antrean yang sama kayak syncReminders, biar pemasangan yang lagi
 * jalan nggak masang balik notif setelah disapu.
 */
export function batalSemuaPengingat() {
  const next = antre.then(cancelAll, cancelAll);
  antre = next.catch(() => {});
  return next;
}

const KUNCI_TAWAR = 'affili.notif.ditawarkan';

/**
 * Tawaran pengingat, SEKALI, tepat setelah user nyimpen script yang punya
 * jadwal — momen di mana "diingetin sebelum syuting" langsung masuk akal (HIG:
 * minta izin pas fiturnya dipakai). Penjelasan duluan, baru dialog sistem:
 * dialog sistem cuma bisa ditolak sekali, dan setelah itu jalannya lewat
 * Pengaturan.
 */
export async function tawarkanPengingat(scripts: Script[]) {
  if (!getSetelan().pengingat) return;
  const izin = await Notifications.getPermissionsAsync();
  if (izin.granted || !izin.canAskAgain) return;
  if (await AsyncStorage.getItem(KUNCI_TAWAR)) return;
  await AsyncStorage.setItem(KUNCI_TAWAR, '1');
  Alert.alert(
    'Mau diingetin sebelum syuting?',
    `Affili kirim notif ${jedaTeks(getSetelan().menitSebelum)} sebelum jadwal syutingmu, biar nggak kelewat.`,
    [
      { text: 'Nanti aja', style: 'cancel', onPress: () => ubahSetelan({ pengingat: false }) },
      {
        text: 'Ingetin aku',
        onPress: async () => {
          if ((await Notifications.requestPermissionsAsync()).granted) await syncReminders(scripts);
          else ubahSetelan({ pengingat: false });
        },
      },
    ],
  );
}

/**
 * Saklar pengingat di Akun dinyalain. Belum pernah ditanya = tanya sekarang;
 * udah pernah ditolak = cuma Pengaturan iOS yang bisa ngebuka lagi, jadi
 * diarahkan ke sana, bukan saklar yang nyala tapi diam.
 */
export async function nyalakanPengingat(scripts: Script[]) {
  ubahSetelan({ pengingat: true });
  if (await ensurePermission()) {
    await syncReminders(scripts);
    return;
  }
  ubahSetelan({ pengingat: false });
  Alert.alert('Notifikasi Affili mati', 'Nyalain dulu di Pengaturan iPhone, lalu balik ke sini.', [
    { text: 'Batal', style: 'cancel' },
    { text: 'Buka Pengaturan', onPress: () => Linking.openSettings() },
  ]);
}
