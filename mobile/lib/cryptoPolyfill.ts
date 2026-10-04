/**
 * Tambalan WebCrypto buat React Native, khusus yang dipakai login Supabase.
 *
 * Login Google pakai PKCE: app bikin kode rahasia acak, kirim hash SHA-256-nya
 * ke server, lalu nunjukin kode aslinya pas nukar. supabase-js nyari
 * `crypto.subtle.digest` buat hash-nya — RN nggak punya, jadi dia diam-diam
 * turun ke mode `plain` (kode rahasianya dikirim mentah, pengamannya ilang).
 * Kalau `crypto` nggak ada sama sekali, kode acaknya malah dibikin pakai
 * Math.random, yang bisa ditebak.
 *
 * Cuma diisi kalau belum ada — runtime yang udah punya aslinya (web) nggak
 * ditimpa. Harus di-import sebelum Supabase dipakai; supabase.ts yang ngurus.
 */
import * as Crypto from 'expo-crypto';

type Wadah = {
  crypto?: {
    getRandomValues?: (a: ArrayBufferView) => ArrayBufferView;
    subtle?: { digest?: (algo: unknown, data: BufferSource) => Promise<ArrayBuffer> };
  };
};

const g = globalThis as unknown as Wadah;
g.crypto ??= {};

if (typeof g.crypto.getRandomValues !== 'function') {
  g.crypto.getRandomValues = (a) =>
    Crypto.getRandomValues(a as Parameters<typeof Crypto.getRandomValues>[0]);
}

if (typeof g.crypto.subtle?.digest !== 'function') {
  g.crypto.subtle = {
    ...g.crypto.subtle,
    digest: async (algo, data) => {
      // Web nerima 'SHA-256' atau { name: 'SHA-256' }. Yang dipakai Supabase
      // cuma SHA-256; selain itu ditolak, bukan diam-diam dihitung salah.
      const nama = typeof algo === 'string' ? algo : (algo as { name?: string })?.name;
      if (nama?.toUpperCase() !== 'SHA-256') {
        throw new Error(`digest ${String(nama)} nggak didukung tambalan ini`);
      }
      return Crypto.digest(Crypto.CryptoDigestAlgorithm.SHA256, data);
    },
  };
}
