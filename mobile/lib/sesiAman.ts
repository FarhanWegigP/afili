/**
 * Penyimpanan sesi Supabase: kunci AES di Keychain (expo-secure-store), isi
 * terenkripsi AES-GCM (expo-crypto) di AsyncStorage. Logikanya di
 * sesiAmanInti.ts; file ini cuma nyambungin modul native-nya.
 *
 * BUTUH DEV CLIENT BARU: expo-secure-store itu modul native. Build lama yang
 * belum punya modulnya jatuh ke AsyncStorage polos (sama kayak sebelumnya) +
 * peringatan di log, bukan crash. Begitu build baru dipasang, sesi polos itu
 * otomatis dipindah ke penyimpanan terenkripsi pas pertama dibaca.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { requireOptionalNativeModule } from 'expo';
import { aesDecryptAsync, aesEncryptAsync, AESEncryptionKey, AESSealedData } from 'expo-crypto';
import { Platform } from 'react-native';

import { buatSesiAman, dariUtf8, keUtf8, type KV, type SesiAman } from './sesiAmanInti';

type ModulSecureStore = typeof import('expo-secure-store');

function muatSecureStore(): ModulSecureStore | null {
  if (Platform.OS === 'web') return null;
  if (!requireOptionalNativeModule('ExpoSecureStore')) return null;
  try {
    return require('expo-secure-store') as ModulSecureStore;
  } catch {
    return null;
  }
}

function buat(): SesiAman {
  const SS = muatSecureStore();
  if (!SS) {
    console.warn('sesiAman: expo-secure-store belum ada di build ini, sesi disimpan polos. Rebuild dev client.');
    return {
      getItem: (k) => AsyncStorage.getItem(k),
      setItem: (k, v) => AsyncStorage.setItem(k, v),
      removeItem: (k) => AsyncStorage.removeItem(k),
      hapusSemua: async (kunci) => {
        await AsyncStorage.multiRemove([...kunci]).catch(() => {});
      },
    };
  }
  // THIS_DEVICE_ONLY: kunci nggak ikut backup / pindah HP, jadi backup yang
  // bocor nggak bisa dipakai buka sesinya. AFTER_FIRST_UNLOCK: auto-refresh
  // token tetap bisa jalan pas layar kekunci.
  const opsi = { keychainAccessible: SS.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY };
  const rahasia: KV = {
    getItem: (k) => SS.getItemAsync(k, opsi),
    setItem: (k, v) => SS.setItemAsync(k, v, opsi),
    removeItem: (k) => SS.deleteItemAsync(k, opsi),
  };
  return buatSesiAman({
    polos: AsyncStorage,
    rahasia,
    sandi: {
      kunciBaru: async () => (await AESEncryptionKey.generate()).encoded('base64'),
      enkripsi: async (teks, kunci) => {
        const k = await AESEncryptionKey.import(kunci, 'base64');
        const sealed = await aesEncryptAsync(keUtf8(teks), k);
        return sealed.combined('base64');
      },
      dekripsi: async (isi, kunci) => {
        const k = await AESEncryptionKey.import(kunci, 'base64');
        const bytes = await aesDecryptAsync(AESSealedData.fromCombined(isi), k);
        return dariUtf8(bytes);
      },
    },
  });
}

export const sesiAman: SesiAman = buat();
