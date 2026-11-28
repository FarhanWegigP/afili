/**
 * Jalan pintas KHUSUS DEV buat screenshot & uji tampilan dari luar app:
 *
 *   xcrun simctl openurl booted "affili://dev/layar/calendar"
 *
 * Dipanggil cuma di balik `__DEV__`. Di build produksi `__DEV__` = false dan
 * bundler membuang cabangnya, jadi reviewer/user nggak pernah bisa memicu ini.
 *
 *   dev/tamu                 masuk sebagai tamu (lokal, tanpa jaringan)
 *   dev/keluar               keluar
 *   dev/onb/<n>              onboarding slide ke-n (harus keluar dulu)
 *   dev/masuk/<masuk|daftar> layar Masuk / Daftar
 *   dev/layar/<screen>?…     pindah tab (param: date, scriptId)
 *   dev/push/<screen>?…      buka di atas layar sekarang
 *   dev/contoh               isi script contoh
 *   dev/kosong               hapus semua script
 *   dev/panjang              script contoh dengan teks super panjang (break-ui)
 */
import { signInLocal, signOut, ubahNama } from './auth';
import { addDays, todayISO, toISO } from './date';
import { addScript, removeScript, scriptSekarang, updateScript } from './store';
import type { Params, Screen } from '../navigation';

export type DevAksi = {
  pintu: (p: { layar: 'onboarding'; slide: number } | { layar: 'masuk'; mode: 'masuk' | 'daftar' }) => void;
  select: (s: Screen, p?: Params) => void;
  push: (s: Screen, p?: Params) => void;
};

const hari = (n: number) => toISO(addDays(new Date(), n));

const CONTOH = [
  {
    produk: 'Serum Vitamin C Glowing',
    kategori: 'Kecantikan',
    tone: 'racun',
    premis: 'Kulit kusam gara-gara begadang',
    hook: 'Begadang 3 malam, muka kayak kertas buram. Ini yang nolong aku.',
    body: 'Aku pakai dua tetes tiap pagi sebelum sunscreen. Teksturnya cair, cepet meresap, nggak lengket.',
    reveal: 'Serum Vitamin C 20ml, botolnya kecil jadi gampang dibawa.',
    cta: 'Klik keranjang kuning, lagi diskon sampai Minggu.',
    durasi: 30,
    date: todayISO(),
    jam: '10:00',
  },
  {
    produk: 'Tumbler Stainless 1 Liter',
    kategori: 'Rumah Tangga',
    tone: 'fun',
    premis: 'Es batu yang awet seharian',
    hook: 'Es batu jam 7 pagi, masih ada jam 5 sore. Serius.',
    body: 'Aku tes di mobil yang kepanasan. Dinding dobelnya bikin dingin tahan lama.',
    reveal: 'Tumbler 1 liter, ada sedotan dan tali gantung.',
    cta: 'Cek keranjang kuning ya, warnanya ada enam.',
    durasi: 20,
    date: todayISO(),
    jam: '15:30',
  },
  {
    produk: 'Sepatu Lari Ringan',
    kategori: 'Fashion',
    tone: 'edukatif',
    premis: 'Kaki pegal habis lari pagi',
    hook: 'Kalau kakimu pegal tiap habis lari, mungkin bukan salah kakinya.',
    body: 'Sol empuk yang kepadatan pas nahan benturan di tumit. Beratnya cuma 210 gram.',
    reveal: 'Sepatu lari ini ukurannya 38 sampai 44.',
    cta: 'Link di keranjang kuning.',
    durasi: 45,
    date: hari(1),
    jam: '07:00',
  },
  {
    produk: 'Lampu Tidur Bulan',
    kategori: 'Dekorasi',
    tone: 'storytelling',
    premis: 'Anak takut gelap',
    hook: 'Anakku dulu nangis tiap lampu dimatiin.',
    body: 'Sekarang dia yang minta matiin lampu, karena bulannya bisa ganti 16 warna.',
    reveal: 'Lampu bulan 15 cm, pakai remote.',
    cta: 'Keranjang kuning, ya.',
    durasi: 30,
    date: hari(3),
  },
  {
    produk: 'Kopi Susu Botol',
    kategori: 'Makanan & Minuman',
    tone: 'fun',
    premis: 'Ngantuk jam 2 siang',
    hook: 'Jam 2 siang, mata tinggal 5 watt.',
    body: 'Satu botol ini manisnya pas, nggak bikin eneg.',
    reveal: 'Kopi susu 250ml, isi 6 botol.',
    cta: 'Klik keranjang kuning.',
    durasi: 15,
    date: hari(-1),
  },
];

const PANJANG = {
  produk:
    'Paket Bundling Skincare Lengkap Serum Toner Moisturizer Sunscreen SPF50 PA++++ Edisi Terbatas Akhir Tahun Super Hemat',
  kategori: 'Kecantikan & Perawatan Diri Profesional',
  tone: 'edukatif',
  premis: 'Rutinitas skincare yang kebanyakan langkah bikin malas',
  hook: 'Kamu tahu nggak kalau kebanyakan orang pakai skincare dengan urutan yang salah dan itu bikin produk mahal yang kamu beli nggak bekerja sama sekali di kulit?',
  body: 'Urutan yang benar itu dari yang paling cair ke yang paling kental. Toner dulu, lalu serum, lalu moisturizer, terakhir sunscreen. Kalau dibalik, lapisan yang kental nutup pori dan yang cair nggak bisa masuk. Aku sudah coba dua minggu dan bedanya kerasa banget, apalagi di bagian pipi yang biasanya kering dan mengelupas.',
  reveal: 'Paket ini isinya empat langkah sekaligus dan semuanya dari satu merek, jadi kandungannya sudah dirancang saling cocok.',
  cta: 'Klik keranjang kuning sekarang sebelum stok promonya habis, karena ini edisi terbatas.',
  durasi: 60,
  date: todayISO(),
  jam: '09:00',
};

export async function jalanDev(url: string, aksi: DevAksi): Promise<boolean> {
  // Diurai sendiri: Linking.parse membaca `dev` di affili://dev/... sebagai host.
  const m = url.match(/^affili:\/\/dev\/([^?]*)(?:\?(.*))?$/);
  if (!m) return false;
  const [cmd, arg] = m[1].split('/');
  const queryParams = Object.fromEntries(new URLSearchParams(m[2] ?? ''));
  const params: Params = {};
  if (typeof queryParams?.date === 'string') params.date = queryParams.date;
  if (typeof queryParams?.scriptId === 'string') params.scriptId = queryParams.scriptId;
  if (params.scriptId === 'pertama') params.scriptId = scriptSekarang()[0]?.id;

  switch (cmd) {
    case 'tamu':
      await signInLocal(arg ? decodeURIComponent(arg) : 'Kreator');
      break;
    case 'nama':
      await ubahNama(decodeURIComponent(arg ?? 'Kreator'));
      break;
    case 'keluar':
      await signOut();
      break;
    case 'onb':
      aksi.pintu({ layar: 'onboarding', slide: Number(arg) || 0 });
      break;
    case 'masuk':
      aksi.pintu({ layar: 'masuk', mode: arg === 'daftar' ? 'daftar' : 'masuk' });
      break;
    case 'layar':
      aksi.select(arg as Screen, params);
      break;
    case 'push':
      aksi.push(arg as Screen, params);
      break;
    case 'contoh':
      for (const c of CONTOH) addScript(c);
      // Satu yang udah direkam, biar quest/dashboard ada isinya.
      {
        const s = scriptSekarang().find((x) => x.date === hari(-1));
        if (s) updateScript(s.id, { shot: true, shotAt: Date.now() - 86400000 });
      }
      break;
    case 'panjang':
      addScript(PANJANG);
      break;
    case 'kosong':
      for (const s of scriptSekarang()) removeScript(s.id);
      break;
    default:
      return false;
  }
  return true;
}
