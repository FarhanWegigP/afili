/**
 * Inti penyimpanan sesi Supabase yang terenkripsi (pola "LargeSecureStore"
 * dari dokumentasi Supabase). Dipisah dari sesiAman.ts biar nggak narik
 * modul native, jadi bisa dites di selftest pakai penyimpanan palsu.
 *
 * Kenapa nggak langsung Keychain: sesi Supabase (JSON berisi access + refresh
 * token + data user) sering lewat 2 KB, dan Keychain/SecureStore nggak cocok
 * buat isi segede itu. Jadi:
 *   - kunci AES acak per entri  -> Keychain (nggak ikut backup Finder/iTunes)
 *   - isi terenkripsi AES-GCM   -> AsyncStorage
 * Backup yang bocor cuma berisi sandi tanpa kuncinya.
 *
 * Migrasi sekali jalan: sesi lama yang masih polos di AsyncStorage (kunci
 * `sb-…-auth-token` dkk.) dipindah ke sini begitu pertama kali dibaca, lalu
 * salinan polosnya dihapus.
 */

/** Bentuk minimal AsyncStorage / SecureStore yang dipakai di sini. */
export type KV = {
  getItem(k: string): Promise<string | null>;
  setItem(k: string, v: string): Promise<void>;
  removeItem(k: string): Promise<void>;
};

export type Sandi = {
  /** Kunci acak baru, sudah dalam bentuk teks. */
  kunciBaru(): Promise<string>;
  enkripsi(teks: string, kunci: string): Promise<string>;
  /** Wajib melempar kalau sandi/kuncinya nggak cocok (GCM ngecek tag). */
  dekripsi(sandi: string, kunci: string): Promise<string>;
};

/** Awalan isi terenkripsi di AsyncStorage (dan nama kunci di Keychain). */
export const AWALAN_SESI = 'affili.sesi.v1.';

/** SecureStore cuma nerima huruf, angka, `.`, `-`, `_` sebagai nama kunci. */
export const namaRahasia = (k: string) => AWALAN_SESI + k.replace(/[^A-Za-z0-9._-]/g, '_');

export type SesiAman = KV & {
  /** Hapus semua entri sesi (terenkripsi & sisa polos) yang namanya dikasih. */
  hapusSemua(kunci: readonly string[]): Promise<void>;
};

export function buatSesiAman(o: { polos: KV; rahasia: KV; sandi: Sandi }): SesiAman {
  const { polos, rahasia, sandi } = o;

  // Satu antrean per kunci. supabase-js di RN nggak punya kunci lintas proses,
  // dan tulis = dua langkah (Keychain lalu AsyncStorage). Dua tulisan yang
  // nyelip bisa ninggalin kunci punya A dengan sandi punya B -> sesi rusak.
  const antre = new Map<string, Promise<unknown>>();
  const urut = <T>(k: string, f: () => Promise<T>): Promise<T> => {
    const sebelum = antre.get(k) ?? Promise.resolve();
    const jalan = sebelum.then(f, f);
    const ekor = jalan.catch(() => {});
    antre.set(k, ekor);
    ekor.then(() => {
      if (antre.get(k) === ekor) antre.delete(k);
    });
    return jalan;
  };

  const tulis = async (k: string, v: string) => {
    const kunci = await sandi.kunciBaru();
    const isi = await sandi.enkripsi(v, kunci);
    await rahasia.setItem(namaRahasia(k), kunci);
    await polos.setItem(AWALAN_SESI + k, isi);
  };

  const buang = async (k: string) => {
    await polos.removeItem(AWALAN_SESI + k).catch(() => {});
    await rahasia.removeItem(namaRahasia(k)).catch(() => {});
    // Sisa sesi polos dari versi app sebelum enkripsi.
    await polos.removeItem(k).catch(() => {});
  };

  const baca = async (k: string): Promise<string | null> => {
    const isi = await polos.getItem(AWALAN_SESI + k);
    if (isi != null) {
      const kunci = await rahasia.getItem(namaRahasia(k));
      if (!kunci) {
        // Keychain kosong (misal HP dipulihkan dari backup) = sandinya nggak
        // bisa dibuka lagi. Dibuang, user tinggal masuk ulang.
        await buang(k);
        return null;
      }
      try {
        return await sandi.dekripsi(isi, kunci);
      } catch {
        await buang(k);
        return null;
      }
    }
    // Migrasi: sesi lama masih polos di AsyncStorage.
    const lama = await polos.getItem(k);
    if (lama == null) return null;
    await tulis(k, lama);
    // Dihapus SETELAH salinan terenkripsinya pasti ketulis.
    await polos.removeItem(k);
    return lama;
  };

  return {
    getItem: (k) => urut(k, () => baca(k)),
    setItem: (k, v) => urut(k, () => tulis(k, v)),
    removeItem: (k) => urut(k, () => buang(k)),
    hapusSemua: async (kunci) => {
      await Promise.all(kunci.map((k) => urut(k, () => buang(k))));
    },
  };
}

/**
 * UTF-8 tanpa TextEncoder/TextDecoder: Hermes versi lama belum punya
 * TextDecoder, dan nama user di metadata sesi bisa berisi emoji.
 */
export function keUtf8(s: string): Uint8Array {
  const out: number[] = [];
  for (let i = 0; i < s.length; i++) {
    let c = s.charCodeAt(i);
    if (c >= 0xd800 && c <= 0xdbff && i + 1 < s.length) {
      const d = s.charCodeAt(i + 1);
      if (d >= 0xdc00 && d <= 0xdfff) {
        c = 0x10000 + ((c - 0xd800) << 10) + (d - 0xdc00);
        i++;
      }
    }
    if (c < 0x80) out.push(c);
    else if (c < 0x800) out.push(0xc0 | (c >> 6), 0x80 | (c & 63));
    else if (c < 0x10000) out.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
    else out.push(0xf0 | (c >> 18), 0x80 | ((c >> 12) & 63), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
  }
  return Uint8Array.from(out);
}

export function dariUtf8(b: Uint8Array): string {
  let s = '';
  for (let i = 0; i < b.length; ) {
    const x = b[i++];
    let c: number;
    if (x < 0x80) c = x;
    else if (x < 0xe0) c = ((x & 31) << 6) | (b[i++] & 63);
    else if (x < 0xf0) c = ((x & 15) << 12) | ((b[i++] & 63) << 6) | (b[i++] & 63);
    else c = ((x & 7) << 18) | ((b[i++] & 63) << 12) | ((b[i++] & 63) << 6) | (b[i++] & 63);
    s += String.fromCodePoint(c);
  }
  return s;
}
