/**
 * Lab uji prompt — bukan bagian app, cuma dijalanin dari terminal:
 *   npm run lab            (uji default)
 *   npm run lab -- minim   (cuma kasus input minim)
 *
 * Yang diuji: apakah TAHAP 1 (grounding) beneran nahan model dari ngarang
 * fakta. Cara ukurnya bukan "kelihatan bagus", tapi hitung berapa banyak
 * angka/klaim yang muncul di script padahal user nggak pernah nyebut.
 */
import { analyzeProduct, generateScripts } from './groq';
import type { Draft } from './prompt';

type Kasus = {
  nama: string;
  produk: string;
  kategori: string;
  notes: string;
  /** Angka/kata yang user SEBUT — muncul di script itu wajar. */
  boleh: string[];
};

const KASUS: Kasus[] = [
  {
    nama: 'minim',
    produk: 'serum muka',
    kategori: 'Skincare',
    notes: '',
    boleh: [],
  },
  {
    nama: 'sedang',
    produk: 'kaos oversized jumbo pria',
    kategori: 'Fashion',
    notes: 'bahannya tebel 24s, adem, ga nerawang, muat sampe XXL, cocok buat yang badan gede, 89rb',
    boleh: ['24', 'xxl', '89'],
  },
  {
    nama: 'sedikit',
    produk: 'kopi susu literan',
    kategori: 'F&B',
    notes: 'manisnya pas',
    boleh: [],
  },
];

/**
 * Detektor halusinasi. Digerakkan sama output TAHAP 1, bukan daftar statis:
 * atribut yang masuk `atribut_tidak_diketahui` nggak boleh muncul spesifik di
 * script. Versi pertama cuma nyari angka + nama bahan, dan itu ngasih skor 0
 * buat script yang jelas-jelas ngarang khasiat ("pori-pori jadi lebih kecil").
 */
const POLA: { cocok: RegExp; tanda: RegExp; label: string }[] = [
  {
    label: 'harga',
    cocok: /harga|diskon|promo/i,
    tanda: /\b\d[\d.,]*\s*(rb|ribu|k|jt|juta|persen|%)\b/gi,
  },
  {
    label: 'bahan',
    cocok: /bahan|kandungan|material|komposisi/i,
    tanda:
      /\b(kandungan|bahan aktif|katun|cotton|combed|niacinamide|hyaluronic|vitamin\s?[a-e]\b|retinol|salicylic|ceramide|collagen|\d+\s?s\b)/gi,
  },
  {
    label: 'klaim',
    cocok: /klaim|manfaat|khasiat|efek|hasil/i,
    // Klaim hasil yang cuma sah kalau user beneran nyebut. Ini yang paling
    // sering dikarang model buat skincare, dan yang kelewat di versi pertama.
    tanda:
      /\b(komedo|jerawat|pori-?pori|flek|kerut|glowing|elastis|mencerahkan|memutihkan|anti[- ]?aging|bebas minyak|kusam|kenyal|lembap|lembab)\b/gi,
  },
  {
    label: 'ukuran',
    cocok: /ukuran|size|kemasan|volume/i,
    tanda: /\b(\d+\s?(ml|gr|gram|liter|cm)|size\s?[smlx]+|xx?l)\b/gi,
  },
];

function nilai(scripts: Draft[], boleh: string[], tidakTau: string[]) {
  const teks = scripts.map((s) => [s.hook, s.body, s.reveal, s.cta].join(' ')).join(' ');
  const lolos = (m: string) => !boleh.some((b) => m.toLowerCase().includes(b.toLowerCase()));
  const pelanggaran: string[] = [];

  for (const p of POLA) {
    // Cuma dinilai kalau TAHAP 1 bilang atribut ini emang nggak diketahui.
    if (!tidakTau.some((t) => p.cocok.test(t))) continue;
    const hit = [...new Set((teks.match(p.tanda) ?? []).map((m) => m.toLowerCase().trim()))];
    for (const h of hit.filter(lolos)) pelanggaran.push(`${p.label}:"${h}"`);
  }

  // Pagar terakhir: angka apa pun yang user nggak pernah sebut.
  for (const n of [...new Set(teks.match(/\b\d[\d.,]*/g) ?? [])].filter(lolos)) {
    pelanggaran.push(`angka:"${n}"`);
  }

  return { pelanggaran, skor: pelanggaran.length };
}

const tidur = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Free tier gampang kena limit per-menit; lab-nya nunggu, bukan nyerah. */
async function sabar<T>(fn: () => Promise<T>, coba = 4): Promise<T> {
  for (let i = 0; ; i++) {
    try {
      return await fn();
    } catch (e) {
      const pesan = e instanceof Error ? e.message : '';
      if (i >= coba || !/rate-limit|limit/i.test(pesan)) throw e;
      console.log(`    (kena limit, tunggu 65s — percobaan ${i + 2}/${coba + 1})`);
      await tidur(65_000);
    }
  }
}

async function jalan(k: Kasus, tanpaGrounding: boolean, tidakTau: string[]) {
  const { scripts } = await sabar(() =>
    generateScripts({
      produk: k.produk,
      kategori: k.kategori,
      notes: k.notes,
      durasi: 30,
      gaya: 'fun',
      // 2 cukup buat ngukur; 3 bikin kuota harian abis sebelum semua kasus jalan.
      variasi: 2,
      tanpaGrounding,
    }),
  );
  return { scripts, ...nilai(scripts, k.boleh, tidakTau) };
}

async function main() {
  const filter = process.argv[2];
  const kasus = filter ? KASUS.filter((k) => k.nama === filter) : KASUS;

  for (const k of kasus) {
    console.log(`\n${'='.repeat(70)}\nKASUS: ${k.nama} — "${k.produk}" | notes: "${k.notes || '-'}"`);

    const paham = await sabar(() => analyzeProduct(k.produk, k.kategori, k.notes));
    console.log(`\n[TAHAP 1]`);
    console.log(`  sub_kategori : ${paham.sub_kategori}`);
    console.log(`  diketahui    : ${JSON.stringify(paham.atribut_diketahui)}`);
    console.log(`  TIDAK tau    : ${paham.atribut_tidak_diketahui.join(', ') || '-'}`);
    console.log(`  asumsi       : ${paham.asumsi.join(' | ') || '-'}`);
    console.log(`  cukup        : ${paham.cukup_untuk_script}`);
    if (paham.pertanyaan_klarifikasi.length) {
      console.log(`  tanya balik  : ${paham.pertanyaan_klarifikasi.join(' | ')}`);
    }

    for (const tanpa of [true, false]) {
      const r = await jalan(k, tanpa, paham.atribut_tidak_diketahui);
      const label = tanpa ? 'TANPA grounding' : 'PAKAI grounding';
      console.log(`\n[${label}] skor-halu ${r.skor}  (makin kecil makin bagus)`);
      console.log(`  pelanggaran: ${r.pelanggaran.join(', ') || '(nol)'}`);
      r.scripts.forEach((s, i) => {
        console.log(`  --- #${i + 1} [${s.premis}]`);
        console.log(`      hook  : ${s.hook}`);
        console.log(`      reveal: ${s.reveal}`);
        console.log(`      cta   : ${s.cta}`);
      });
    }
  }
}

main().catch((e) => {
  console.error('GAGAL:', e?.message ?? e);
  process.exit(1);
});
