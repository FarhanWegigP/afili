/**
 * Pindahin data di HP dari kunci lama `afili.*` ke `affili.*`.
 *
 * Nama brand-nya dibenerin jadi Affili (dua f), dan semua kunci AsyncStorage
 * ikut ganti awalan. Tanpa pemindahan ini, user yang update app bakal buka
 * app-nya dalam keadaan kosong: script, sesi, setelan prompter, foto produk,
 * catatan sinkron — semuanya masih ada di disk, tapi di bawah nama yang udah
 * nggak dibaca siapa pun.
 *
 * Jalan sekali per sesi app, dan aman diulang: yang udah pindah nggak ketemu
 * lagi di awalan lama. Kalau di awalan baru udah ada isinya, yang baru menang
 * (itu data yang ditulis SETELAH update, jadi lebih segar).
 *
 * Wajib ditunggu sebelum apa pun baca disk. auth.ts & onboarding.ts nunggu
 * ini; pembaca lain (store, sync, foto, prompter) baru jalan setelah sesi
 * kebuka, jadi otomatis udah lewat.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';

const LAMA = 'afili.';
const BARU = 'affili.';

let jalan: Promise<void> | null = null;

export function migrasiKunci(): Promise<void> {
  jalan ??= (async () => {
    try {
      const semua = await AsyncStorage.getAllKeys();
      const lama = semua.filter((k) => k.startsWith(LAMA));
      if (!lama.length) return;
      const ada = new Set(semua);
      const isi = await AsyncStorage.multiGet(lama);
      const pindah = isi
        .filter(([k, v]) => v !== null && !ada.has(BARU + k.slice(LAMA.length)))
        .map(([k, v]) => [BARU + k.slice(LAMA.length), v as string] as [string, string]);
      if (pindah.length) await AsyncStorage.multiSet(pindah);
      // Dihapus SETELAH salinannya pasti ketulis. Kebalik urutannya = satu
      // crash di tengah jalan ngilangin datanya beneran.
      await AsyncStorage.multiRemove(lama);
    } catch {
      // Gagal = coba lagi pas app dibuka berikutnya. Kunci lama nggak dihapus
      // kalau salinannya gagal, jadi nggak ada yang ilang.
      jalan = null;
    }
  })();
  return jalan;
}
