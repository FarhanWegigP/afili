/**
 * Tes perbaikan audit keamanan (laporan M, K-5..K-9, SE-21). Dipanggil dari
 * selftest.ts. Bagian async dijalanin lewat janji; gagal = exit code 1.
 */
import assert from 'node:assert/strict';

import { bacaPenanda, putuskanSesi, sesiMilik, UMUR_PINDAH_MS } from './sesiAuth';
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

// --- K-5: user app ikut sesi supabase-js -------------------------------------
{
  const akun = { id: 'A', email: 'a@x.id', name: 'Ani', local: false };
  const sesiA = { user: { id: 'A', email: 'a@x.id', user_metadata: { name: 'Ani' } } };
  assert.deepEqual(putuskanSesi(akun, 'SIGNED_OUT', null), { aksi: 'keluar' });
  assert.deepEqual(putuskanSesi(akun, 'TOKEN_REFRESHED', null), { aksi: 'keluar' });
  assert.deepEqual(putuskanSesi(akun, 'TOKEN_REFRESHED', sesiA), { aksi: 'biarkan' });
  // Sesi orang lain / anonim nyelip = bukan akun ini.
  assert.deepEqual(putuskanSesi(akun, 'TOKEN_REFRESHED', { user: { id: 'B' } }), { aksi: 'tidakCocok' });
  assert.deepEqual(putuskanSesi(akun, 'SIGNED_IN', { user: { id: 'A', is_anonymous: true } }), { aksi: 'tidakCocok' });
  assert.deepEqual(putuskanSesi(akun, 'USER_UPDATED', { user: { id: 'A', email: 'a@x.id', user_metadata: { name: 'Ani B' } } }), {
    aksi: 'perbarui',
    email: 'a@x.id',
    name: 'Ani B',
  });
  // INITIAL_SESSION diurus loadAuth; tamu & layar masuk nggak disentuh.
  assert.deepEqual(putuskanSesi(akun, 'INITIAL_SESSION', null), { aksi: 'biarkan' });
  assert.deepEqual(putuskanSesi({ ...akun, local: true }, 'SIGNED_OUT', null), { aksi: 'biarkan' });
  assert.deepEqual(putuskanSesi(null, 'SIGNED_IN', sesiA), { aksi: 'biarkan' });
  // Gerbang hapus akun.
  assert.equal(sesiMilik(sesiA, 'A'), true);
  assert.equal(sesiMilik(sesiA, 'B'), false);
  assert.equal(sesiMilik({ user: { id: 'A', is_anonymous: true } }, 'A'), false);
  assert.equal(sesiMilik(null, 'A'), false);
}

// --- K-8: penanda pindah script tamu kedaluwarsa -----------------------------
{
  const t = 1_000_000_000_000;
  assert.deepEqual(bacaPenanda(JSON.stringify({ dari: 'local-x', at: t }), t + 1000), { dari: 'local-x', at: t });
  assert.equal(bacaPenanda(JSON.stringify({ dari: 'local-x', at: t }), t + UMUR_PINDAH_MS + 1), null);
  assert.equal(bacaPenanda(JSON.stringify({ dari: 'local-x', at: t + 5000 }), t), null, 'waktu dari masa depan = basi');
  assert.equal(bacaPenanda('local-x', t), null, 'format lama tanpa waktu = basi');
  assert.equal(bacaPenanda('null', t), null);
  assert.equal(bacaPenanda(null, t), null);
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
