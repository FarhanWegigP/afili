/**
 * Tes perbaikan audit keamanan (laporan M, K-5..K-9, SE-21). Dipanggil dari
 * selftest.ts. Bagian async dijalanin lewat janji; gagal = exit code 1.
 */
import assert from 'node:assert/strict';

import { buatSesiAman, dariUtf8, keUtf8, AWALAN_SESI, namaRahasia, type KV } from './sesiAmanInti';

const kvPalsu = (): KV & { isi: Map<string, string> } => {
  const isi = new Map<string, string>();
  return {
    isi,
    getItem: async (k) => isi.get(k) ?? null,
    setItem: async (k, v) => {
      isi.set(k, v);
    },
    removeItem: async (k) => {
      isi.delete(k);
    },
  };
};

// Sandi palsu yang tetap ngecek kunci (kayak tag GCM): kunci salah = lempar.
let nomorKunci = 0;
const sandiPalsu = {
  kunciBaru: async () => `k${++nomorKunci}`,
  enkripsi: async (teks: string, kunci: string) => `${kunci}|${Buffer.from(teks).toString('base64')}`,
  dekripsi: async (isi: string, kunci: string) => {
    const [k, b] = isi.split('|');
    if (k !== kunci) throw new Error('tag');
    return Buffer.from(b, 'base64').toString();
  },
};

// --- UTF-8 manual (nama user bisa emoji) ------------------------------------
{
  for (const s of ['', 'abc', 'Siti 👩🏽‍🍳 ñ 日本', '{"a":"é"}']) {
    assert.equal(dariUtf8(keUtf8(s)), s);
    assert.deepEqual([...keUtf8(s)], [...Buffer.from(s, 'utf8')]);
  }
}

const tesAsync: (() => Promise<void>)[] = [];

// --- K-7: sesi terenkripsi + migrasi sesi polos -------------------------------
tesAsync.push(async () => {
  const polos = kvPalsu();
  const rahasia = kvPalsu();
  const s = buatSesiAman({ polos, rahasia, sandi: sandiPalsu });
  const K = 'sb-abc-auth-token';

  // Sesi lama polos dipindah begitu dibaca, salinan polosnya dihapus.
  polos.isi.set(K, '{"access_token":"rahasia"}');
  assert.equal(await s.getItem(K), '{"access_token":"rahasia"}');
  assert.equal(polos.isi.has(K), false, 'sesi polos harus dihapus setelah migrasi');
  assert.ok(polos.isi.has(AWALAN_SESI + K));
  assert.ok(!polos.isi.get(AWALAN_SESI + K)!.includes('rahasia'), 'AsyncStorage nggak boleh nyimpen token polos');
  assert.ok(rahasia.isi.has(namaRahasia(K)));
  assert.equal(await s.getItem(K), '{"access_token":"rahasia"}');

  // Tulisan barengan nggak boleh ninggalin pasangan kunci/sandi yang nyilang.
  await Promise.all([s.setItem(K, 'A'), s.setItem(K, 'B'), s.setItem(K, 'C')]);
  assert.equal(await s.getItem(K), 'C');

  // Keychain kosong (dipulihin dari backup) = sesi dibuang, bukan error.
  rahasia.isi.clear();
  assert.equal(await s.getItem(K), null);
  assert.equal(polos.isi.has(AWALAN_SESI + K), false);

  // hapusSemua bersihin terenkripsi + sisa polos.
  await s.setItem(K, 'X');
  polos.isi.set(`${K}-user`, 'polos');
  await s.hapusSemua([K, `${K}-user`]);
  assert.equal(polos.isi.size, 0);
  assert.equal(rahasia.isi.size, 0);
  assert.equal(await s.getItem(K), null);

  // Nama kunci Keychain cuma karakter yang diterima SecureStore.
  assert.match(namaRahasia('sb-x-auth-token-flow-a/b:c-code-verifier'), /^[A-Za-z0-9._-]+$/);
});

export function jalankanTesAsync(): Promise<void> {
  return tesAsync.reduce((p, t) => p.then(t), Promise.resolve());
}

export { tesAsync };
