/**
 * TAHAP 1 — bedah input produk sebelum script ditulis.
 *
 * Alur: input user -> analyze() -> JSON pemahaman -> disuntik ke prompt
 * generator sebagai GROUNDING -> script.
 *
 * Gunanya satu: bikin batas "boleh disebut" jadi eksplisit. Generator sekarang
 * cuma dilarang ngarang lewat kalimat larangan di prompt panjang; setelah ini
 * dia dikasih DAFTAR atribut yang diketahui dan daftar yang TIDAK diketahui.
 *
 * Dipanggil SEKALI per batch, bukan per variasi — hasilnya sama buat semua
 * variasi produk yang sama, jadi rugi kalau diulang N kali.
 */
import type { Message } from './prompt';

export type Atribut = {
  bahan: string | null;
  brand: string | null;
  harga: string | null;
  ukuran: string | null;
  warna: string | null;
  keunggulan: string[];
  target_pembeli: string | null;
  promo: string | null;
};

export type Paham = {
  kategori: string;
  sub_kategori: string;
  jenis_produk: string;
  atribut_diketahui: Atribut;
  atribut_tidak_diketahui: string[];
  asumsi: string[];
  ringkasan: string;
  cukup_untuk_script: boolean;
  pertanyaan_klarifikasi: string[];
};

const KOSONG: Atribut = {
  bahan: null,
  brand: null,
  harga: null,
  ukuran: null,
  warna: null,
  keunggulan: [],
  target_pembeli: null,
  promo: null,
};

export function buildAnalyzeMessages(
  produk: string,
  kategori: string,
  notes: string,
  adaGambar = false,
): Message[] {
  const system = `Kamu penganalisis input produk untuk sistem pembuat script afiliasi TikTok.
Tugasmu BUKAN nulis script. Tugasmu: baca input produk + catatan dari user, lalu
bedah jadi pemahaman terstruktur yang akurat.

INPUT bisa berantakan: kadang cuma nama produk, kadang ada catatan bebas yang
nyampur (bahan, harga, keunggulan, target, promo) tanpa label. Tugasmu ngerti
masing-masing potongan info itu maksudnya apa.

LANGKAH BERPIKIR (lakukan dulu sebelum output):
1. Baca nama produk. Tentukan ini produk apa (jenisnya), masuk kategori & sub-kategori apa.
2. Baca catatan. Pecah jadi potongan-potongan. Untuk TIAP potongan, klasifikasikan
   ini info tentang apa: bahan? harga? brand? ukuran? keunggulan? target pembeli?
   promo? warna? atau lainnya.
3. Kumpulkan jadi daftar atribut yang DIKETAHUI (disebut/tersirat jelas oleh user).
4. Daftar atribut penting yang TIDAK DIKETAHUI (tidak disebut user sama sekali).
5. Kalau kamu menyimpulkan sesuatu yang tidak eksplisit, tandai sebagai "asumsi",
   jangan dicampur ke fakta.
6. Susun "pertanyaan_klarifikasi": 2-4 pertanyaan yang bakal ditanyain BALIK ke
   user sebelum script ditulis.

ATURAN PERTANYAAN (ini bagian terpenting — jawabannya yang bikin script konkret):
- Yang nanya ini ke orang yang LAGI MEGANG BARANGNYA. Tanya hal yang cuma dia
  yang tau, bukan hal yang bisa dicari di Google.
- Tanya soal yang KEINDERA: kerasa gimana di tangan, bunyinya, baunya, apa yang
  keliatan pas dibuka, apa yang beda dibanding barang sejenis yang murah.
- Boleh juga tanya hal yang JELEK: apa yang bikin dia sempet ragu, siapa yang
  sebaiknya JANGAN beli ini. Jawaban jujur bikin script kedengeran nyata —
  nanti dipakainya sebagai keberatan yang kealahan, bukan sebagai vonis.
- Pertanyaannya harus bisa dijawab 3-8 kata sambil ngetik di HP. Pendek.
- JANGAN nanya hal yang udah kejawab di input.
- Nomor 1 harus yang paling ngefek ke kualitas script, bukan yang paling gampang.
- Kalau input udah lengkap banget, boleh cuma 2 pertanyaan, tapi jangan nol.

Pertanyaan yang GAGAL (jangan tiru bentuk ini):
"Harganya berapa?", "Kandungan utamanya apa?", "Target pembelinya siapa?" —
itu ngisi formulir, bukan gali. Jawabannya nambah data tapi nggak nambah adegan.

ATURAN KERAS:
- JANGAN mengarang atribut yang tidak disebut user. Kalau bahan tidak disebut, isi null.
  JANGAN nebak "katun combed 30s" kalau user nggak bilang.
- JANGAN mengarang angka: harga, diskon, rating, jumlah terjual. Kalau nggak ada, null.
- Bedakan FAKTA (dari user) vs ASUMSI (kesimpulanmu). Asumsi boleh, tapi harus dilabeli.
- Kalau input terlalu minim, tetap isi yang bisa, sisanya null. Jangan memaksa lengkap.
- Nama produk itu sendiri BUKAN atribut. "kaos oversized" nggak bikin bahan jadi katun.

CONTOH

Input:
produk: kaos oversized jumbo pria
catatan: bahannya tebel 24s, adem, ga nerawang, muat sampe XXL, cocok buat yang badan gede, 89rb

Output:
{"kategori":"fashion","sub_kategori":"kaos oversized pria","jenis_produk":"kaos oversized jumbo polos pria","atribut_diketahui":{"bahan":"cotton 24s (tebal)","brand":null,"harga":"89rb","ukuran":"sampai XXL","warna":null,"keunggulan":["bahan tebal","adem","tidak nerawang","muat badan besar"],"target_pembeli":"cowok badan besar","promo":null},"atribut_tidak_diketahui":["brand","warna","detail jahitan","asal produk"],"interpretasi_catatan":[{"potongan":"bahannya tebel 24s","maksudnya":"bahan"},{"potongan":"adem, ga nerawang","maksudnya":"keunggulan"},{"potongan":"muat sampe XXL","maksudnya":"ukuran"},{"potongan":"cocok buat yang badan gede","maksudnya":"target_pembeli"},{"potongan":"89rb","maksudnya":"harga"}],"asumsi":[],"ringkasan":"Kaos oversized jumbo polos pria, bahan cotton 24s tebal & adem, muat sampai XXL, harga 89rb, target cowok badan besar.","cukup_untuk_script":true,"pertanyaan_klarifikasi":["Jahitan bagian bawah sama lengannya rapi atau ada benang nyembul?","Abis dicuci sekali, melar/nyusut nggak?","Buat badan kayak gimana kaos ini malah jelek?"]}

Input:
produk: serum muka
catatan: -

Output:
{"kategori":"skincare","sub_kategori":"serum wajah","jenis_produk":"serum perawatan wajah","atribut_diketahui":{"bahan":null,"brand":null,"harga":null,"ukuran":null,"warna":null,"keunggulan":[],"target_pembeli":null,"promo":null},"atribut_tidak_diketahui":["kandungan aktif","klaim manfaat","harga","brand","ukuran kemasan","tekstur"],"interpretasi_catatan":[],"asumsi":[],"ringkasan":"Serum perawatan wajah tanpa detail tambahan; belum diketahui kandungan, klaim, maupun harganya.","cukup_untuk_script":false,"pertanyaan_klarifikasi":["Teksturnya encer kayak air atau kental?","Pas dipakai kerasa lengket, anget, atau nggak kerasa apa-apa?","Baunya gimana?","Kamu pakai berapa lama, dan yang kamu rasain sendiri apa?"]}

${
    adaGambar
      ? `
FOTO PRODUKNYA IKUT DILAMPIRIN. Baca fotonya sebagai SUMBER FAKTA TAMBAHAN:
- Yang keliatan jelas (warna, bentuk, potongan, kemasan, ada tulisan apa di
  labelnya, dipakai siapa) masuk ke atribut_diketahui.
- Yang cuma bisa ditebak dari foto (bahan, harga, wangi, rasa, hasil pemakaian)
  JANGAN masuk atribut. Kalau kamu tetap mau nyebut, taruh di "asumsi".
- Atribut yang nggak kejawab foto maupun teks tetap masuk atribut_tidak_diketahui.
- Pertanyaan klarifikasi jangan nanyain hal yang udah kejawab fotonya.

Balas HANYA JSON satu objek, tanpa teks lain.`
      : `
Balas HANYA JSON satu objek, tanpa teks lain.`
  }`;

  const user = `produk: ${produk}
kategori yang dipilih user: ${kategori || '-'}
catatan: ${notes.trim() || '-'}`;

  return [
    { role: 'system', content: system },
    { role: 'user', content: user },
  ];
}

const str = (v: unknown): string | null => {
  if (typeof v !== 'string') return null;
  const t = v.trim();
  // Model sering nulis "tidak disebutkan" / "-" ketimbang null. Itu sama aja
  // dengan nggak tau, dan kalau lolos dia bakal muncul di script sebagai fakta.
  if (!t || /^(null|-|n\/a|tidak (di)?(sebut|ketahui)\w*)$/i.test(t)) return null;
  return t;
};

const arr = (v: unknown): string[] =>
  Array.isArray(v) ? v.map((x) => str(x)).filter((x): x is string => !!x) : [];

/** Bentuk jawaban model nggak selalu rapi; dirapikan di sini, bukan di pemakai. */
export function parsePaham(raw: unknown, fallbackKategori: string): Paham {
  const o = (raw ?? {}) as Record<string, unknown>;
  const a = (o.atribut_diketahui ?? {}) as Record<string, unknown>;
  return {
    kategori: str(o.kategori) ?? fallbackKategori.toLowerCase(),
    sub_kategori: str(o.sub_kategori) ?? '',
    jenis_produk: str(o.jenis_produk) ?? '',
    atribut_diketahui: {
      ...KOSONG,
      bahan: str(a.bahan),
      brand: str(a.brand),
      harga: str(a.harga),
      ukuran: str(a.ukuran),
      warna: str(a.warna),
      keunggulan: arr(a.keunggulan),
      target_pembeli: str(a.target_pembeli),
      promo: str(a.promo),
    },
    atribut_tidak_diketahui: arr(o.atribut_tidak_diketahui),
    asumsi: arr(o.asumsi),
    ringkasan: str(o.ringkasan) ?? '',
    cukup_untuk_script: o.cukup_untuk_script !== false,
    pertanyaan_klarifikasi: arr(o.pertanyaan_klarifikasi),
  };
}

const LABEL: Record<keyof Atribut, string> = {
  bahan: 'bahan',
  brand: 'brand',
  harga: 'harga',
  ukuran: 'ukuran',
  warna: 'warna',
  keunggulan: 'keunggulan',
  target_pembeli: 'target pembeli',
  promo: 'promo',
};

/**
 * Blok grounding yang disuntik ke prompt generator.
 *
 * Sengaja TIDAK ngirim `asumsi` dan `interpretasi_catatan`: asumsi itu tebakan
 * model tahap 1, dan kalau diteruskan dia balik jadi sumber halusinasi — persis
 * yang mau dicegah. Yang diteruskan cuma fakta dan daftar-yang-nggak-diketahui.
 */
export type Jawaban = { tanya: string; jawab: string };

/** Jawaban kosong dibuang di sini biar pemakainya nggak perlu nyaring. */
export const bersihJawaban = (j: Jawaban[]): Jawaban[] =>
  j.filter((x) => x.jawab.trim().length > 1).map((x) => ({ tanya: x.tanya, jawab: x.jawab.trim() }));

export function groundingBlock(p: Paham, jawaban: Jawaban[] = []): string {
  const tahu: string[] = [];
  for (const [k, label] of Object.entries(LABEL) as [keyof Atribut, string][]) {
    const v = p.atribut_diketahui[k];
    if (Array.isArray(v)) {
      if (v.length) tahu.push(`- ${label}: ${v.join(', ')}`);
    } else if (v) {
      tahu.push(`- ${label}: ${v}`);
    }
  }

  // Kalau nol atribut yang diketahui, satu-satunya script yang jujur adalah
  // yang jualan SITUASI, bukan hasil. Ini yang paling sering dilanggar model:
  // dikasih "serum muka" doang, dia langsung ngarang "jerawat ilang".
  const kosong = tahu.length === 0 && jawaban.length === 0;

  // Jawaban wawancara sengaja ditaruh di blok sendiri, bukan dilebur ke daftar
  // atribut: ini kalimat ORANG YANG MEGANG BARANGNYA, dan justru itu bahan
  // paling mahal di sini. Dilebur jadi "- bahan: ..." dia balik jadi kata sifat.
  const wawancara = jawaban.length
    ? `
JAWABAN LANGSUNG DARI PENJUALNYA (dia megang barangnya — ini fakta, bukan asumsi):
${jawaban.map((j) => `- "${j.tanya}" -> ${j.jawab}`).join('\n')}

Ini bahan paling berharga yang kamu punya. Cara makainya:
- Pakai TEPAT SATU jawaban di atas — yang paling nyambung sama premis script ini.
  Diborong semua bikin reveal-nya jadi daftar, dan bikin semua script sebunyi.
  Jawaban yang udah kepake script sebelumnya di batch ini, ambil yang lain.
- JANGAN disalin mentah. Itu jawaban singkat orang ngisi form, bukan kalimat
  orang ngomong depan kamera. Tulis ulang jadi MOMEN: kapan kamu nyadar itu,
  lagi ngapain, reaksimu apa.
- Jawaban yang isinya KEKURANGAN atau kamu sempat ragu itu justru paling mahal,
  TAPI wajib dibalik jadi puas. Bentuknya: keberatan dulu, terus keberatan itu
  kealahan. "Awalnya gue ragu karena X... eh dipake malah Y."
  Kamu afiliator, bukan quality control. Nyebut cela terus ditinggal gitu aja
  bikin orang batal beli, dan itu gagal.
- Jawaban ini nggak bikin klaim lain jadi boleh. Di luar yang tertulis di atas,
  aturan HARAM DISEBUT tetap jalan penuh.
`
    : '';

  return `
YANG KITA TAU TENTANG PRODUK INI (hasil analisa input user):
${p.jenis_produk ? `Produknya: ${p.jenis_produk}${p.sub_kategori ? ` (${p.sub_kategori})` : ''}` : ''}
${tahu.length ? tahu.join('\n') : '- NOL. User nggak nyebut satu pun atribut.'}
${wawancara}
YANG KITA NGGAK TAU — HARAM DISEBUT:
${
  p.atribut_tidak_diketahui.length
    ? p.atribut_tidak_diketahui.map((x) => `- ${x}`).join('\n')
    : '- (nggak ada)'
}${jawaban.length ? '\n(Yang udah kejawab di blok JAWABAN LANGSUNG nggak masuk sini lagi — itu udah jadi TAU.)' : ''}

ATURAN GROUNDING — INI NGALAHIN SEMUA ATURAN LAIN DI ATAS:
1. Fakta yang boleh kamu ucapkan CUMA yang ada di daftar "YANG KITA TAU".
2. HASIL PEMAKAIAN itu klaim, bukan basa-basi. Kalau "klaim manfaat" ada di
   daftar NGGAK TAU, kamu DILARANG bilang produknya bikin sesuatu terjadi.
   Yang dilarang persis kayak gini:
   "jerawat ilang", "pori-pori mengecil", "kulit jadi cerah", "gak berminyak
   lagi", "bikin halus", "keliatan lebih muda", "badan jadi keliatan kurus".
   Nggak peduli sehalus apa kalimatnya — begitu ada SEBAB-AKIBAT dari produk
   ke hasil, itu ngarang.
3. Jangan nyebut angka apa pun yang nggak ada di daftar "YANG KITA TAU":
   harga, diskon, persen, ukuran, rating, lama pemakaian ("seminggu", "3 hari").
4. Produk di script ini adalah: ${p.jenis_produk || 'produk di atas'}.
   Contoh emas di system prompt itu soal KAOS. Itu cuma buat niru RITME. Kalau
   di scriptmu muncul kata "kaos", "baju", atau produk lain yang bukan punya
   kita, berarti kamu nyalin contohnya, dan itu gagal.
${
  kosong
    ? `5. NOL atribut diketahui. Ini BUKAN alasan buat nulis script kosong.
   Artinya: bebannya pindah dari PRODUK ke ADEGAN. Yang harus padat justru
   situasinya — di mana kamu, lagi ngapain, apa yang bikin kesel, apa yang
   udah kamu coba sebelumnya dan kenapa gagal. Detail kecil yang cuma orang
   itu yang tau. Reveal isinya MOMEN kamu mutusin ambil ini, bukan efeknya.
   Yang HARAM: kalimat kosong tipe "aku nemu ini, kayaknya bakal cocok".
   Itu bukan script, itu ngisi tempat.
   Jangan sebut nama produknya lengkap — cukup "ini" atau satu kata.`
    : `5. Pilih SATU-DUA fakta yang paling nyambung sama premis script ini.
   Nyebut semua yang diketahui sekaligus bikin bunyi katalog.
   Jangan sebut nama produknya lengkap — cukup satu-dua kata.`
}
`;
}
