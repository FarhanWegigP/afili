/**
 * Isian form Bikin Script yang belum jadi script, disimpan di HP.
 *
 * Dulu app ketutup / ke-refresh di tengah ngetik = isian ilang semua (QA
 * ISSUE-015). Sekarang tiap perubahan dicatat (ditunda sebentar biar nggak
 * nulis tiap huruf), dibalikin waktu form dibuka lagi, dan dihapus begitu
 * scriptnya jadi.
 *
 * Per akun: kuncinya pakai id pemilik, biar isian akun A nggak nongol di akun B
 * yang masuk di HP yang sama. Foto & jadwal nggak ikut — foto kegedean buat
 * disimpan di sini, jadwal ikut tanggal yang dipilih waktu form dibuka.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';

export type DrafBikin = {
  mode: 'ai' | 'manual';
  produk: string;
  notes: string;
  kategori: string;
  kustom: boolean;
  tone: string;
  toneKustom: boolean;
  durasi: number;
  variasi: number;
  premis: string;
  teks: string;
};

export const kunciDraf = (pemilik: string) => `affili.drafBikin.v1:${pemilik}`;

/** Ada yang beneran diketik? Draf yang cuma setelan bawaan nggak perlu disimpan. */
export const adaIsi = (d: DrafBikin) =>
  !!(d.produk.trim() || d.notes.trim() || d.kategori.trim() || d.premis.trim() || d.teks.trim());

export async function muatDraf(pemilik: string): Promise<DrafBikin | null> {
  try {
    const raw = await AsyncStorage.getItem(kunciDraf(pemilik));
    if (!raw) return null;
    const d = JSON.parse(raw) as Partial<DrafBikin>;
    const str = (v: unknown) => (typeof v === 'string' ? v : '');
    const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : NaN);
    return {
      mode: d.mode === 'manual' ? 'manual' : 'ai',
      produk: str(d.produk),
      notes: str(d.notes),
      kategori: str(d.kategori),
      kustom: d.kustom === true,
      tone: str(d.tone),
      toneKustom: d.toneKustom === true,
      durasi: num(d.durasi),
      variasi: num(d.variasi),
      premis: str(d.premis),
      teks: str(d.teks),
    };
  } catch {
    return null;
  }
}

export async function simpanDraf(pemilik: string, d: DrafBikin) {
  try {
    if (adaIsi(d)) await AsyncStorage.setItem(kunciDraf(pemilik), JSON.stringify(d));
    else await AsyncStorage.removeItem(kunciDraf(pemilik));
  } catch {
    // Gagal nyimpen draf bukan alasan buat ganggu orang yang lagi ngetik.
  }
}

export async function hapusDraf(pemilik: string) {
  await AsyncStorage.removeItem(kunciDraf(pemilik)).catch(() => {});
}
