/**
 * Lab wawancara — `npm run lab:wawancara`.
 *
 * Yang diuji: apakah nanya balik ke user bikin REVEAL jadi konkret. Ini jurang
 * yang ketinggalan di iteration_log FASE 3 ("bahannya enak" vs "gak ada benang
 * nyembul") — dan itu bukan masalah prompt, tapi masalah model nggak punya info.
 *
 * Jawaban di bawah disimulasikan (user beneran yang ngisi di app). Skornya:
 * berapa banyak isi jawaban yang beneran nyangkut di script.
 */
import { analyzeProduct, generateScripts } from './groq';
import type { Jawaban } from './analyze';

/** Jawaban simulasi per kasus, dicocokin ke pertanyaan lewat urutan. */
const KASUS = [
  {
    produk: 'kaos oversized jumbo pria',
    kategori: 'Fashion',
    notes: 'bahannya tebel 24s, muat sampe XXL, 89rb',
    // Sengaja spesifik & sebagian JELEK — itu yang bikin script kedengeran nyata.
    jawaban: [
      'jahitan lengannya rapi, tapi label dalemnya gatel jadi aku gunting',
      'dicuci 3x warnanya nggak luntur, cuma agak melar di leher',
      'buat yang badannya kurus banget malah kaya pinjem baju bapaknya',
      'awalnya ragu karena fotonya keliatan tipis, padahal aslinya tebel',
    ],
  },
  {
    produk: 'serum muka',
    kategori: 'Skincare',
    notes: '',
    jawaban: [
      'encer banget kaya air, cepet nyerep',
      'awal dipakai perih dikit terus ilang',
      'baunya kaya alkohol tipis',
      'aku pakai 2 minggu, yang kerasa cuma mukanya nggak seret pas bangun tidur',
    ],
  },
];

/** Kata isi (bukan kata sambung) dari jawaban, buat ngecek nyangkut apa nggak. */
const kata = (s: string) =>
  s
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length >= 5);

function nyangkut(teks: string, jawaban: Jawaban[]) {
  const t = teks.toLowerCase();
  const semua = [...new Set(jawaban.flatMap((j) => kata(j.jawab)))];
  return semua.filter((w) => t.includes(w));
}

const tidur = (ms: number) => new Promise((r) => setTimeout(r, ms));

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

async function main() {
  for (const k of KASUS) {
    console.log(`\n${'='.repeat(72)}\nKASUS: "${k.produk}" | notes: "${k.notes || '-'}"`);

    const paham = await sabar(() => analyzeProduct(k.produk, k.kategori, k.notes));
    console.log('\n[PERTANYAAN yang disusun TAHAP 1]');
    paham.pertanyaan_klarifikasi.forEach((q, i) => console.log(`  ${i + 1}. ${q}`));

    const jawaban: Jawaban[] = paham.pertanyaan_klarifikasi
      .slice(0, k.jawaban.length)
      .map((t, i) => ({ tanya: t, jawab: k.jawaban[i] }));
    console.log('\n[JAWABAN simulasi]');
    jawaban.forEach((j) => console.log(`  - ${j.jawab}`));

    for (const pakai of [false, true]) {
      const { scripts } = await sabar(() =>
        generateScripts({
          produk: k.produk,
          kategori: k.kategori,
          notes: k.notes,
          durasi: 30,
          gaya: 'fun',
          variasi: 2,
          paham,
          jawaban: pakai ? jawaban : [],
        }),
      );
      const teks = scripts.map((s) => [s.hook, s.body, s.reveal, s.cta].join(' ')).join(' ');
      const hit = nyangkut(teks, jawaban);
      console.log(
        `\n[${pakai ? 'PAKAI wawancara' : 'TANPA wawancara'}] detail jawaban yang nyangkut: ` +
          `${hit.length} (${hit.join(', ') || '-'})`,
      );
      scripts.forEach((s, i) => {
        console.log(`  --- #${i + 1} [${s.premis}]`);
        console.log(`      hook  : ${s.hook}`);
        console.log(`      reveal: ${s.reveal}`);
      });
    }
  }
}

main().catch((e) => {
  console.error('GAGAL:', e?.message ?? e);
  process.exit(1);
});
