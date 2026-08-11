/**
 * Port dari generate.py. Prompt-nya sengaja dijaga identik sama versi Python —
 * kalau salah satu diubah, ubah dua-duanya, karena kualitas script udah dituning
 * di sana lewat 9 iterasi.
 */
import { CONTOH_EMAS, PLAYBOOK, TONE_CARDS } from './promptData';

/** [tag kategori, nama premis, sasaran penonton, durasi default, sapaan] */
type Premis = readonly [string, string, string, number, string];

// "umum" = premis PERILAKU BELI, jalan di kategori apa pun. Premis bertag
// kategori cuma dipakai kalau kategorinya cocok — premis "Ketiak Kuning"
// dipaksa ke blender bikin script ngawur.
export const PREMIS: Premis[] = [
  ['umum', 'Salah Beli Online', 'yang pernah ketipu foto produk', 30, 'lo/gue'],
  ['umum', 'Dikira Mahal', 'yang suka dinilai orang dari penampilan', 20, 'aku'],
  ['umum', 'Turun Dari Brand Mahal', 'yang biasa beli brand tapi lagi ngirit', 35, 'aku'],
  ['umum', 'Beliin Orang', 'yang mau ngasih tapi takut salah pilih', 25, 'aku'],
  ['umum', 'Ngitung Duit Yang Kebuang', 'yang sering beli murahan terus rusak', 35, 'lo/gue'],
  ['umum', 'Bagus Di Kamera', 'yang sering difoto atau bikin konten', 20, 'lo/gue'],
  ['fashion', 'Uji Cuci', 'yang bajunya cepet rusak abis dicuci', 25, 'aku'],
  ['fashion', 'Lemari Penuh Tapi Gak Ada Yang Dipake', 'yang ngerasa boros baju', 30, 'lo/gue'],
  ['fashion', 'Gak Jago Padu Padan', 'yang bingung mix and match', 25, 'netral'],
  ['fashion', 'Acara Mendadak', 'yang besok ada acara dan gak punya baju', 20, 'lo/gue'],
  ['fashion', 'Panas Kota', 'yang tiap hari naik motor kena terik', 25, 'lo/gue'],
  ['fashion', 'Ketiak Kuning', 'yang kaos lamanya udah melar dan nguning', 30, 'aku'],
  ['fashion', 'Kulit Gampang Gatel', 'yang sensitif sama bahan tertentu', 25, 'netral'],
  ['fashion', 'Badan Kurus', 'yang bajunya sering kedodoran', 30, 'lo/gue'],
  ['fashion', 'Rapi Cuma Dari Pinggang Ke Atas', 'yang sering video call kerja', 25, 'netral'],
  ['fashion', 'Langsung Beli Beberapa Warna', 'yang jarang nemu yang cocok', 20, 'aku'],

  ['skincare', 'Takut Breakout', 'yang pernah rusak mukanya gara-gara coba produk baru', 30, 'aku'],
  ['skincare', 'Skincare Numpuk Gak Kepake', 'yang beli banyak tapi berhenti di tengah', 30, 'lo/gue'],
  ['skincare', 'Bangun Tidur Muka Kusut', 'yang tidurnya kurang dan keliatan di muka', 25, 'aku'],
  ['skincare', 'Cowok Gak Ngerti Urutan', 'cowok yang baru mulai dan bingung dari mana', 30, 'lo/gue'],
  ['skincare', 'Males Ribet Tujuh Langkah', 'yang cuma sanggup rutinitas pendek', 20, 'netral'],
  ['skincare', 'Kena Panas Motor Tiap Hari', 'yang tiap hari kena terik dan debu jalanan', 25, 'lo/gue'],
  ['skincare', 'Ditanya Pakai Apa', 'yang mukanya mulai diperhatiin orang', 20, 'aku'],
  ['skincare', 'Kemakan Endorse Terus Nyesel', 'yang gampang percaya iklan', 30, 'lo/gue'],
  ['skincare', 'Ada Acara Besar', 'yang lagi persiapan nikahan atau wisuda', 25, 'aku'],
  ['skincare', 'Pindah Kota Muka Ngambek', 'yang kulitnya kaget sama air dan cuaca baru', 30, 'netral'],

  ['f&b', 'Laper Jam Sebelas Malem', 'anak kos yang warungnya udah tutup', 20, 'lo/gue'],
  ['f&b', 'Nemenin Kerja Depan Laptop', 'yang ngemil sambil ngerjain deadline', 25, 'aku'],
  ['f&b', 'Bosen Menu Yang Itu-Itu', 'yang tiap hari makan hal yang sama', 25, 'netral'],
  ['f&b', 'Kapok Jajan Online', 'yang pernah nerima makanan rusak di jalan', 30, 'lo/gue'],
  ['f&b', 'Ngecek Jajanan Anak', 'orang tua yang mikirin apa yang dimakan anaknya', 30, 'aku'],
  ['f&b', 'Pengen Pedes Tapi Lambung Protes', 'yang doyan pedes tapi gampang sakit perut', 25, 'lo/gue'],
  ['f&b', 'Bawaan Buat Anak Kantor', 'yang mau bagi-bagi ke temen kerja', 20, 'aku'],
  ['f&b', 'Kirim Ke Rumah Ortu', 'yang jauh dari keluarga', 35, 'aku'],
  ['f&b', 'Nyetok Buat Begadang', 'yang sering lembur atau nonton bola', 20, 'lo/gue'],
  ['f&b', 'Beli Banyak Malah Keburu Basi', 'yang suka nyetok tapi kebuang', 30, 'netral'],

  ['gadget', 'Baterai Abis Di Jalan', 'yang seharian di luar dan jauh dari colokan', 25, 'lo/gue'],
  ['gadget', 'Beli Murah Rusak Sebulan', 'yang kapok sama barang abal-abal', 30, 'lo/gue'],
  ['gadget', 'Kabel Numpuk Gak Jelas', 'yang mejanya berantakan sama kabel', 20, 'netral'],
  ['gadget', 'Kerja Pindah-Pindah Tempat', 'yang ngantornya di kafe, kos, mana aja', 30, 'aku'],
  ['gadget', 'Males Baca Manual', 'yang pengen langsung kepake tanpa setting ribet', 20, 'lo/gue'],
  ['gadget', 'Barang Lama Udah Sekarat', 'yang nunda upgrade sampe mentok', 30, 'aku'],
  ['gadget', 'Buat Bikin Konten Sendiri', 'yang rekam dan foto tanpa kru', 25, 'lo/gue'],
  ['gadget', 'Anak Minta Yang Mahal', 'orang tua yang nyari alternatif masuk akal', 35, 'aku'],
  ['gadget', 'Sering Ketinggalan', 'yang pelupa dan sering nyari-nyari barangnya', 20, 'netral'],
  ['gadget', 'Meja Sempit Barang Banyak', 'yang ruang kerjanya kecil', 25, 'aku'],

  ['home', 'Kontrakan Gak Boleh Ngebor', 'anak kos yang gak bisa pasang permanen', 25, 'lo/gue'],
  ['home', 'Kamar Sempit Barang Numpuk', 'yang ruangnya kecil tapi barangnya banyak', 30, 'aku'],
  ['home', 'Pulang Kerja Udah Capek', 'yang beberesnya selalu ketunda', 25, 'lo/gue'],
  ['home', 'Tamu Dateng Mendadak', 'yang rumahnya sering kedatangan orang tiba-tiba', 20, 'aku'],
  ['home', 'Dapur Cuma Segini', 'yang masak di ruang sempit', 25, 'netral'],
  ['home', 'Balita Berantakin Semua', 'orang tua anak kecil', 30, 'aku'],
  ['home', 'Males Ngurus Yang Ribet', 'yang butuh barang gampang dicuci dan dirawat', 25, 'netral'],
  ['home', 'Sering Pindah Kos', 'yang males bawa barang berat tiap pindahan', 30, 'lo/gue'],
  ['home', 'Kamar Gerah Tiap Siang', 'yang kamarnya panas dan pengap', 25, 'lo/gue'],
  ['home', 'Biar Betah Di Rumah', 'yang jarang keluar dan pengen rumahnya enak', 35, 'aku'],
];

// Dikasih MENU pilihan CTA, model tetep milih satu bentuk lalu dipake 6/8 kali.
// Jadi CTA ditugasin per-slot, mekanisme yang sama kayak premis.
export const CTA_GAYA = [
  'ajakan langsung dan pendek, maksimal 6 kata',
  'balikin pertanyaan ke penonton, biarin dia yang mutusin',
  'kasih info praktis dulu (ukuran/warna/varian yang ada), baru ajak',
  'nyeletuk santai kayak ngomong ke temen, bukan jualan',
  'peringatan halus: siapa yang JANGAN beli ini',
  'sebut apa yang bakal kejadian kalau dia nggak ambil sekarang, tanpa nakut-nakutin palsu',
  'ajak sambil ngaku kalau kamu juga awalnya ragu',
  'tutup dengan kalimat yang nyambung persis ke kalimat hook',
  'kasih saran spesifik: ambil ukuran/warna apa buat orang kayak dia',
  "ajakan santai tanpa kata 'cek' atau 'klik' sama sekali",
];

/** Ambil n elemen acak tanpa pengulangan (Fisher-Yates sebagian). */
function sample<T>(pool: readonly T[], n: number): T[] {
  const a = [...pool];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a.slice(0, Math.min(n, a.length));
}

/** Semua premis yang layak buat satu kategori. Dipakai juga buat pemilih Angle. */
export function premisKolam(kategori: string): Premis[] {
  const tag = kategori.trim().toLowerCase();
  return PREMIS.filter((p) => p[0] === 'umum' || tag.includes(p[0]));
}

/**
 * Premis 'umum' selalu kepake; premis kategori cuma kalau kategorinya cocok.
 *
 * `pilihan` = nama premis yang SENGAJA dipilih user. Yang dipilih dipakai duluan
 * dan urutannya dijaga; sisa slot diisi acak dari premis lain yang belum kepake.
 * Kenapa bisa dipilih: yang bikin omzet naik itu jumlah ANGLE yang diuji, bukan
 * jumlah video — dan angle acak bikin user nggak bisa nguji apa-apa dengan sengaja.
 */
export function premisBuat(kategori: string, n: number, pilihan: string[] = []): Premis[] {
  const kolam = premisKolam(kategori);
  const dipilih = pilihan
    .map((nama) => kolam.find((p) => p[1] === nama))
    .filter((p): p is Premis => !!p)
    .slice(0, n);
  const sisa = kolam.filter((p) => !dipilih.includes(p));
  const slot = [...dipilih, ...sample(sisa, n - dipilih.length)];
  // Minta lebih banyak dari isi kolam (16 per kategori): premisnya DIPUTER, bukan
  // dipotong diam-diam. Dulu minta 100 dapetnya 16 tanpa dibilangin apa-apa.
  // Perputarannya sengaja pakai urutan yang udah diacak di atas, biar angle yang
  // sama nggak numpuk berdempetan di kalender.
  for (let i = 0; slot.length < n && slot.length; i++) slot.push(slot[i % kolam.length]);
  return slot;
}

export function ctaBuat(n: number): string[] {
  return n <= CTA_GAYA.length
    ? sample(CTA_GAYA, n)
    : Array.from({ length: n }, () => CTA_GAYA[Math.floor(Math.random() * CTA_GAYA.length)]);
}

/**
 * Ambil blok gaya dari tone_cards.md (## <gaya> ... sampai ## berikutnya).
 * Split, bukan regex — nama gaya datang dari user, jadi nggak usah di-escape.
 */
export function loadToneCard(gaya: string): string {
  const want = gaya.trim().toLowerCase();
  for (const blok of TONE_CARDS.split(/^## /m).slice(1)) {
    const nl = blok.indexOf('\n');
    if (blok.slice(0, nl < 0 ? blok.length : nl).trim().toLowerCase() === want) {
      return nl < 0 ? '' : blok.slice(nl + 1).trim();
    }
  }
  return '';
}

export type Draft = {
  premis: string;
  /** "ngomong ke siapa" dari premis — ditempel dari slot, bukan dari model. */
  sasaran?: string;
  hook: string;
  body: string;
  reveal: string;
  visual?: string;
  cta: string;
  /**
   * Caption + hashtag buat kolom upload. Ikut sekali jalan sama scriptnya —
   * panggilan sendiri dulu bikin user bayar dua kali buat satu video.
   */
  caption?: string;
  hashtag?: string[];
};

/**
 * Bentuk pesan chat-completions. `content` boleh string biasa, atau daftar
 * bagian kalau ada gambar yang ikut dikirim (lihat lampirGambar).
 */
export type Part =
  | { type: 'text'; text: string }
  | { type: 'image_url'; image_url: { url: string } };

export type Message = { role: 'system' | 'user'; content: string | Part[] };

/**
 * Tempelin foto produk ke pesan user TERAKHIR.
 *
 * Sengaja nempel ke pesan yang udah ada, bukan bikin pesan baru: model baca
 * gambar sebagai bagian dari instruksi yang sama, dan urutan teks-lalu-gambar
 * bikin dia tau gambar itu buat apa. Pesan gambar terpisah gampang diabaikan.
 */
export function lampirGambar(messages: Message[], dataUrl?: string | null): Message[] {
  if (!dataUrl) return messages;
  const i = messages.map((m) => m.role).lastIndexOf('user');
  if (i < 0) return messages;
  const asli = messages[i];
  const teks: Part[] =
    typeof asli.content === 'string' ? [{ type: 'text', text: asli.content }] : asli.content;
  const salin = [...messages];
  salin[i] = { role: 'user', content: [...teks, { type: 'image_url', image_url: { url: dataUrl } }] };
  return salin;
}

/** Blok instruksi yang nempel di prompt kalau user ngasih foto produknya. */
export const BLOK_GAMBAR = `
FOTO PRODUKNYA IKUT DILAMPIRIN DI PESAN INI. Lihat dulu sebelum nulis.
- Yang KELIATAN di foto itu fakta: warna, bentuk, potongan, jahitan, tekstur,
  kemasan, ukuran relatif, siapa yang make. Boleh disebut.
- Yang NGGAK keliatan tetap haram: bahan, harga, wangi, rasa, hasil pemakaian.
  Foto nggak bisa ngasih tau kain itu adem atau serumnya lengket.
- Pakai SATU detail visual yang paling nyambung sama premis script ini, dan
  omongin kayak orang yang lagi megang barangnya, bukan kayak orang yang lagi
  mendeskripsikan foto. "yang bagian bawahnya nggak ngegantung" itu ngomong;
  "terlihat pada gambar" itu ngetik.
- Jangan nyebut kata "foto ini" atau "gambar ini". Penonton nggak liat fotonya.
`;

export type BuildArgs = {
  produk: string;
  kategori: string;
  notes: string;
  /** detik; kalau null ikut durasi bawaan premis */
  durasi: number | null;
  gaya: string;
  slot: Premis;
  /** script yang udah jadi di batch ini, dikasih balik biar model ngehindar */
  sebelumnya: Draft[];
  ctaGaya: string;
  /** hasil TAHAP 1 (lihat analyze.ts). Kosong = jalan tanpa grounding. */
  grounding?: string;
  /** true = ada foto produk yang ikut dikirim, jadi aturannya ditambahin. */
  adaGambar?: boolean;
};

/**
 * Prompt buat SATU script. Minta 8 sekaligus selalu bikin model ngulang satu
 * pola 8x, jadi satu panggilan = satu script.
 */
/**
 * Arahan per kategori — diambil dari GENERATOR_PROMPT_v3 (satu-satunya bagian
 * v3 yang nambah sinyal, lihat iteration_log FASE 5). Gunanya ngarahin SISI MANA
 * dari produk yang layak diomongin, karena tiap kategori beda titik jualnya.
 * Key harus sama persis sama label di options.ts KATEGORI.
 */
export const KATEGORI_DEF: Record<string, string> = {
  Skincare:
    'Yang dibeli itu rasa aman, bukan janji hasil. Ngomongin tekstur, bau, gimana ' +
    'rasanya di kulit, kapan dipakenya. Klaim hasil paling gampang bikin halu di sini.',
  Fashion:
    'Yang dibeli itu gimana keliatannya dan gimana rasanya dipake seharian. Bahan, ' +
    'jatuhnya di badan, ukuran, dipake ke mana. Detail jahitan & cucian bikin percaya.',
  'F&B':
    'Yang dibeli itu rasa dan momen makannya. Tekstur, tingkat pedas/manis, kapan ' +
    'dimakan, sama siapa. Jangan jualan gizi kalau user nggak nyebut.',
  Gadget:
    'Yang dibeli itu masalah yang selesai. Dipake buat apa sehari-hari, apa yang dulu ' +
    'bikin repot. Spek disebut cuma kalau user ngasih angkanya.',
  Home:
    'Yang dibeli itu rumah yang lebih enak ditinggalin. Ditaruh di mana, ngerapiin apa, ' +
    'seberapa ribet dipasang/dibersihin.',
};

export const kategoriDef = (k: string) =>
  KATEGORI_DEF[k] ?? 'Fokus ke masalah nyata yang diselesaikan produk ini buat pemakainya.';

export function buildMessages({
  produk,
  kategori,
  notes,
  durasi,
  gaya,
  slot,
  sebelumnya,
  ctaGaya,
  grounding,
  adaGambar,
}: BuildArgs): Message[] {
  const [, nama, sasaran, dur, sapaan] = slot;
  const tone = loadToneCard(gaya);

  const system =
    'Kamu afiliator TikTok Shop Indonesia yang lagi ngomong depan kamera ' +
    'sambil megang barangnya. Kamu BUKAN copywriter yang lagi nulis. Bedanya: ' +
    'orang ngomong itu kalimatnya kepotong, mikir di tengah, kadang ralat ' +
    'sendiri. Penulis bikin kalimat utuh dan seimbang, dan itu ketahuan.\n\n' +
    `${PLAYBOOK}\n\n---\n\n${CONTOH_EMAS}\n\n---\n` +
    `## GAYA BAHASA YANG DIPILIH: ${gaya}\n${tone}`;

  // Cuma NAMPILIN hook/cta sebelumnya apa adanya biar model ngehindar sendiri.
  let hindari = '';
  if (sebelumnya.length) {
    const baris = sebelumnya
      .map(
        (x, i) =>
          `  ${i + 1}. hook  : "${x.hook ?? ''}"\n     reveal: "${x.reveal ?? ''}"\n     cta   : "${x.cta ?? ''}"`,
      )
      .join('\n');
    hindari = `
SCRIPT YANG UDAH JADI DI BATCH INI (jangan diulang polanya):
${baris}

Punyamu yang sekarang HARUS kedengeran beda dari semua di atas:
- Kalau di atas hook-nya pakai arahan akting dalam kurung, punyamu JANGAN.
- Kalau di atas CTA-nya pakai rumus "kalau lo ..., cek keranjang kuning",
  punyamu WAJIB rumus lain. Ajakan boleh pendek, boleh nyeletuk, boleh nanya.
- Jangan pakai kata sifat yang udah kepake di atas. Cari yang lain, atau
  jangan bahas sisi itu sama sekali.
- LIHAT reveal di atas: fakta mana yang UDAH kesebut (harga? ukuran? bahan?).
  Yang udah kepake JANGAN diulang. Kalau harga udah disebut dua script di atas,
  punyamu jangan nyebut harga lagi, pindah ke sisi lain atau nggak usah ada
  angka sama sekali. Delapan script nyebut harga semua itu bunyi katalog.
`;
  }

  let notesBlok = '';
  if (notes.trim()) {
    notesBlok = `
CATATAN DARI USER: "${notes}"
Ini mengikat. Kalau isinya sikap/emosi, itu nada dasarnya. Kalau isinya siapa
penontonnya, itu yang nentuin adegannya.
FAKTA DARI CATATAN (harga, spek, ukuran): pakai SATU yang paling nyambung sama
premis script ini, dan sebut dengan luwes kayak orang ngomong. Premis soal duit
ya sebut harganya. Premis soal ukuran ya sebut sizenya. Jangan diborong semua ke
satu script, tapi jangan juga nol fakta, nanti script-nya jadi kosong dan cuma
muter di kata sifat. Fakta yang udah kepake script sebelumnya, cari yang lain.
Kalau catatannya nyebut KEKURANGAN atau hal yang bikin dia sempat ragu, itu bahan
paling mahal — TAPI wajib dibalik jadi puas: keberatan dulu, terus keberatan itu
kealahan. "Awalnya gue ragu karena X... eh dipake malah Y." Kamu afiliator, bukan
quality control; nyebut cela terus ditinggal gitu aja bikin orang batal beli.
`;
  }

  const user = `Tulis SATU script afiliasi TikTok Shop. Cuma satu, jangan lebih.

PRODUK   : ${produk}
KATEGORI : ${kategori || '-'} — ${kategoriDef(kategori)}
GAYA     : ${gaya}

PREMIS       : ${nama}
NGOMONG KE   : ${sasaran}
PANJANG      : ~${durasi ?? dur} detik
SAPAAN       : ${sapaan} (pakai ini konsisten sepanjang script)

Premis itu jantungnya. Bayangin dulu orangnya: lagi di mana, lagi kesel sama apa,
kenapa dia berhenti scroll. Baru nulis. Kalau script ini bisa dipindah ke sasaran
lain tanpa diubah, berarti gagal.

Yang ~15-20 detik memang harus pendek: 3-4 kalimat total. Jangan dipanjangin.
${grounding ?? ''}${adaGambar ? BLOK_GAMBAR : ''}${notesBlok}${hindari}
BAGIAN:
- hook   : 0-3 detik. SITUASI atau RISIKO, bukan klaim produk.
- body   : konteks. Boleh dibuka dengan ngaku ragu/gagal/nyerah dulu.
- reveal : produknya, pakai kosakata orang yang ngerti barang.
- visual : arahan kamera singkat.
- cta    : GAYA WAJIB: ${ctaGaya}. Ikuti gaya itu.
           WAJIB ngajak beli beneran. Ini konten jualan, bukan curhat. Yang
           divariasikan itu CARA ngajaknya, bukan ada-nggaknya. Boleh nyebut
           keranjang kuning, checkout, link, etalase, atau nyuruh cek sendiri.
           Yang dilarang: CTA yang cuma nasihat umum ("jangan asal pilih",
           "cari yang sesuai deskripsi") tanpa ngarahin ke barangnya. Kalau
           penonton nggak tau harus ngapain abis nonton, CTA-nya gagal.

Arahan akting dalam kurung di hook itu BOLEH TAPI JARANG. Cuma pakai kalau
adegannya emang butuh. Jangan jadiin kebiasaan.

CONTOH EMAS di system prompt itu patokan RASA, bukan bahan salinan. Tiru
ritmenya, JANGAN salin frasanya.
FRASA INI MILIK CONTOH, HARAM KAMU PAKAI: "jatuhnya di badan", "gak ada benang
nyembul", "gramasinya", "keranjang kuning" boleh tapi jangan tiap script,
"bahannya adem", "potongannya pas", "warnanya solid".
Kalau mau muji bahan atau potongan, cari cara ngomong yang beda. Deskripsikan
apa yang KEJADIAN, bukan nempel kata sifat: gimana rasanya pas dipake duduk,
pas kena angin, pas dicuci, pas ketemu orang.

YANG BIKIN GAGAL:
- Ngarang fakta: angka penjualan, rating, persen, stok. Haram.
- Scarcity palsu: "stok tinggal 3", "promo hari ini doang". Haram.
- NYEBUT NAMA PRODUK LENGKAP. Ini paling sering kamu langgar. Nama produk di
  atas itu buat KAMU tau barangnya apa, BUKAN buat diucapin. Di script sebut
  paling banyak DUA KATA: "kaosnya", "ini", "yang ini". Sekali aja, dan cuma
  kalau perlu. Nyebut "kaos polos oversized katun combed 24s" itu bunyi katalog.
- Kata sifat kosong: nyaman, bagus, berkualitas, keren, worth it.
- KATA TULISAN, bukan kata omongan. Ini bikin script langsung ketahuan AI:
  "membuat", "membuatku", "merasa", "terlihat", "benar-benar", "ternyata tidak
  ada yang", "sesuatu yang bisa". Orang ngomong bilang "bikin", "kayaknya",
  "keliatan". Kalau nemu kata-kata itu di draftmu, tulis ulang kalimatnya.
- Body ngulang kalimat hook.

CAPTION + HASHTAG (ditulis SETELAH scriptnya jadi, buat kolom upload):
- Caption maksimal 2 kalimat pendek. HARAM ngulang kalimat hook — videonya udah
  ngomong itu. Caption itu lapisan kedua: nambah konteks, nanya balik ke
  penonton, atau ngaku sesuatu. Nol emoji.
- Jangan nulis "link di bio". Di TikTok Shop barangnya nempel di keranjang kuning.
- Jangan ngarang angka atau klaim yang nggak ada di scriptmu barusan.
- hashtag: 4-6 tag, huruf kecil, TANPA tanda pagar (pagarnya ditambah app).
  Campur 1-2 tag luas + 2-3 tag niche produknya + 1 tag yang nyambung sama premis.
  Wajib ada tag yang nyebut BARANGNYA. HARAM tag yang nggak ada yang nyari:
  "fnb", "ugc", "affiliate", "review", nama kategori di aplikasi.

Balas HANYA JSON satu objek:
{"premis":"${nama}","hook":"...","body":"...","reveal":"...",
  "visual":"...","cta":"...","caption":"...","hashtag":["...","..."]}`;

  return [
    { role: 'system', content: system },
    { role: 'user', content: user },
  ];
}

/** JSON dari model bisa objek tunggal atau kebungkus list/dict. Ambil satu. */
export function ambilScript(teks: string): Partial<Draft> {
  const data: unknown = JSON.parse(teks);
  if (Array.isArray(data)) return (data[0] as Partial<Draft>) ?? {};
  if (data && typeof data === 'object') {
    for (const v of Object.values(data as Record<string, unknown>)) {
      if (Array.isArray(v) && v.length && typeof v[0] === 'object') return v[0] as Partial<Draft>;
    }
    return data as Partial<Draft>;
  }
  return {};
}

const WAJIB = ['hook', 'body', 'reveal', 'cta', 'premis'] as const;

/** Cek struktur aja: tiap script wajib punya 4 bagian + premis. */
export function isValid(s: Partial<Draft>): s is Draft {
  return WAJIB.every((f) => String(s[f] ?? '').trim() !== '');
}

/**
 * Kata yang dipakai orang NULIS, bukan orang NGOMONG depan kamera. Playbook udah
 * ngelarang, tapi steering doang nggak cukup — masih bocor sesekali.
 *
 * Ini SENGAJA bukan gerbang: script yang kena tetap dipakai kalau percobaan
 * kedua juga kena. Keputusan lama di repo ini tetap berlaku — larangan kata itu
 * steering, bukan penolak. Yang ditambah cuma: modelnya dikasih tau kata mana
 * yang kena, sekali, lalu disuruh tulis ulang.
 *
 * Gaya formal & edukatif dilonggarkan, sama kayak di playbook.
 */
const ROBOT =
  /\b(mengalami|merupakan|memberikan|memiliki|membuat|merasa|terlihat|dapatkan|nikmati|rasakan bedanya|sangat efektif|solusi tepat|berkualitas tinggi|benar-benar|Anda)\b|—/gi;

const LONGGAR = new Set(['formal', 'edukatif']);

export function kataRobot(s: Partial<Draft>, gaya: string): string[] {
  if (LONGGAR.has(gaya.toLowerCase())) return [];
  const teks = WAJIB.map((f) => String(s[f] ?? '')).join(' ');
  return [...new Set((teks.match(ROBOT) ?? []).map((x) => x.toLowerCase()))];
}
