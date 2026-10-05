/**
 * Onboarding cuma muncul sekali per HP.
 *
 * Tandanya dipasang waktu user sampai di layar masuk/daftar, bukan waktu slide
 * pertama kebuka: yang nutup app di tengah geser-geser belum lihat semuanya,
 * jadi wajar kalau ketemu lagi. Yang udah logout nggak perlu disuruh nonton
 * ulang, dia langsung ke layar masuk.
 *
 * Nggak per akun, karena isinya ngenalin APP, bukan ngenalin akun.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';

import { migrasiKunci } from './migrasiKunci';

const KEY = 'affili.onboarding.v1';

export async function sudahOnboarding(): Promise<boolean> {
  await migrasiKunci();
  try {
    return (await AsyncStorage.getItem(KEY)) === '1';
  } catch {
    // Gagal baca = anggap belum. Lihat onboarding sekali lagi itu jauh lebih
    // ringan akibatnya daripada user baru yang langsung dilempar ke borang.
    return false;
  }
}

export const tandaiOnboarding = () => AsyncStorage.setItem(KEY, '1').catch(() => {});
