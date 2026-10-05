/**
 * Foto produk: ambil dari galeri/kamera, kecilin, lalu simpan.
 *
 * Kenapa fotonya disimpan di kunci AsyncStorage SENDIRI dan script cuma nyimpen
 * id-nya: satu batch bisa 5 script dari satu foto yang sama. Kalau base64-nya
 * ikut nempel di tiap script, satu array script bisa lewat batas ukuran satu
 * baris AsyncStorage dan SEMUA script ilang sekaligus — bukan cuma fotonya.
 *
 * Ukuran & mutu kompresi diatur dari .env (EXPO_PUBLIC_IMAGE_*).
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { useEffect, useState } from 'react';

import { IMAGE } from './config';

const KEY = (id: string) => `affili.foto.v1.${id}`;
/** Dibuka buat hapus akun: foto ikut dibersihin dari HP. */
export const kunciFoto = KEY;

/**
 * Cache sesi: Image nggak perlu nunggu baca disk tiap kali layar dibuka.
 *
 * DIBATASI. Satu foto ~100 KB dalam bentuk base64; tanpa batas, scroll kalender
 * yang isinya 50 script bakal narik semuanya ke memori dan nggak pernah
 * ngelepas. Map di JS urut sesuai urutan masuk, jadi entri terlama = entri
 * pertama — cukup buang yang depan.
 */
const CACHE_MAX = 12;
const cache = new Map<string, string>();

function simpanCache(id: string, dataUrl: string) {
  // Dihapus dulu biar kalau dipakai lagi dia pindah ke belakang antrean.
  cache.delete(id);
  cache.set(id, dataUrl);
  while (cache.size > CACHE_MAX) cache.delete(cache.keys().next().value as string);
}

const newId = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;

/**
 * Kecilin foto lalu balikin sebagai data URL.
 *
 * Dikecilin di sini, bukan di server: foto HP 4000px itu ~5MB, dan yang dibayar
 * ke OpenAI itu jumlah piksel. 768px udah cukup buat model ngeliat warna,
 * potongan, sama tulisan di label.
 */
async function siapkan(uri: string, w: number, h: number): Promise<string> {
  const ctx = ImageManipulator.manipulate(uri);
  const besar = Math.max(w, h);
  // Cuma dikecilin, nggak pernah digedein — upscale nambah byte tanpa nambah detail.
  if (besar > IMAGE.maxSide) {
    const skala = IMAGE.maxSide / besar;
    ctx.resize({ width: Math.round(w * skala), height: Math.round(h * skala) });
  }
  const img = await ctx.renderAsync();
  const out = await img.saveAsync({
    format: SaveFormat.JPEG,
    compress: IMAGE.quality,
    base64: true,
  });
  if (!out.base64) throw new Error('Gagal baca fotonya.');
  return `data:image/jpeg;base64,${out.base64}`;
}

const pakai = async (hasil: ImagePicker.ImagePickerResult): Promise<string | null> => {
  const a = hasil.canceled ? null : hasil.assets[0];
  if (!a) return null;
  // width/height kadang 0 di web; anggap aja nggak usah dikecilin daripada
  // ngitung skala dari nol dan bikin gambar 0px.
  return siapkan(a.uri, a.width || IMAGE.maxSide, a.height || IMAGE.maxSide);
};

export async function pilihDariGaleri(): Promise<string | null> {
  const izin = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!izin.granted) throw new Error('Affili butuh izin buka galeri buat ambil foto produknya.');
  return pakai(
    await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: 1,
    }),
  );
}

export async function ambilDariKamera(): Promise<string | null> {
  const izin = await ImagePicker.requestCameraPermissionsAsync();
  if (!izin.granted) throw new Error('Affili butuh izin kamera buat motret produknya.');
  return pakai(
    await ImagePicker.launchCameraAsync({
      mediaTypes: ['images'],
      quality: 1,
    }),
  );
}

/** Simpan sekali, dipakai banyak script. Balikin id buat ditaruh di Script. */
export async function simpanFoto(dataUrl: string): Promise<string> {
  const id = newId();
  simpanCache(id, dataUrl);
  await AsyncStorage.setItem(KEY(id), dataUrl);
  return id;
}

export async function hapusFoto(id: string) {
  cache.delete(id);
  await AsyncStorage.removeItem(KEY(id)).catch(() => {});
}

export async function bacaFoto(id: string): Promise<string | null> {
  const ada = cache.get(id);
  if (ada) return ada;
  const raw = await AsyncStorage.getItem(KEY(id)).catch(() => null);
  if (raw) simpanCache(id, raw);
  return raw;
}

/** Foto buat ditampilin. null selama masih dibaca dari disk. */
export function useFoto(id?: string | null): string | null {
  const [uri, setUri] = useState<string | null>(() => (id ? (cache.get(id) ?? null) : null));
  useEffect(() => {
    if (!id) {
      setUri(null);
      return;
    }
    const dariCache = cache.get(id);
    if (dariCache) {
      setUri(dariCache);
      return;
    }
    // Layar bisa ditutup sebelum disk-nya kebaca; jangan setState ke yang udah copot.
    let hidup = true;
    bacaFoto(id).then((v) => hidup && setUri(v));
    return () => {
      hidup = false;
    };
  }, [id]);
  return uri;
}
