/**
 * Adu GENERATOR v3 (satu call, N variasi) lawan pipeline sekarang
 * (satu call = satu script, PREMIS + CTA_GAYA per slot).
 *   npm run lab:v3
 *
 * Yang diukur cuma tiga, dan ketiganya yang jadi bahan keputusan di
 * iteration_log — bukan "kelihatan bagus":
 *   SERAGAM : seberapa mirip variasi satu sama lain. Ini risiko utama v3, karena
 *             FASE 3 nyimpulin minta N sekaligus = model bikin 1 pola diulang N.
 *   HALU    : angka & klaim yang user nggak pernah sebut.
 *   ROBOT   : kata tulisan/em-dash/"Anda" yang dilarang playbook & v3.
 * Makin kecil semuanya makin bagus.
 */
import { generateScripts, generateV3 } from './groq';
import { CONTOH_EMAS } from './promptData';
import type { Draft } from './prompt';

const KASUS = [
  {
    nama: 'kaos (notes sedang)',
    produk: 'kaos oversized jumbo pria',
    kategori: 'Fashion',
    notes: 'bahannya tebel 24s, adem, ga nerawang, muat sampe XXL, cocok buat yang badan gede, 89rb',
    boleh: ['24', 'xxl', '89'],
  },
  {
    nama: 'serum (notes kosong)',
    produk: 'serum muka',
    kategori: 'Skincare',
    notes: '',
    boleh: [],
  },
];

const KLAIM =
  /\b(komedo|jerawat|pori-?pori|flek|kerut|glowing|mencerahkan|memutihkan|anti[- ]?aging|kusam|kenyal|lembap|lembab)\b/gi;
// Daftar dari playbook ATURAN SUARA + v3, plus kata iklan yang kelolosan di run
// pertama ("Dapatkan ... sekarang juga", "nikmati kenyamanan"). Intinya satu:
// kata yang dipakai orang NULIS, bukan orang NGOMONG depan kamera.
const ROBOT =
  /\b(mengalami|membantu|merupakan|memberikan|memiliki|membuat|merasa|terlihat|dapatkan|nikmati|rasakan|hadir|kini|sangat|benar-benar|jawaban untuk|solusi|worth it|berkualitas|percaya diri|jangan lewatkan|kesempatan|Anda)\b|—/gi;

const isi = (s: string) =>
  s
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length >= 5);

/** Jaccard rata-rata antar pasangan variasi. 0 = nggak ada kata isi yang sama. */
function seragam(scripts: Draft[]) {
  const set = scripts.map((s) => new Set(isi([s.hook, s.body, s.reveal, s.cta].join(' '))));
  let total = 0;
  let n = 0;
  for (let i = 0; i < set.length; i++) {
    for (let j = i + 1; j < set.length; j++) {
      const irisan = [...set[i]].filter((w) => set[j].has(w)).length;
      const gabungan = new Set([...set[i], ...set[j]]).size;
      total += gabungan ? irisan / gabungan : 0;
      n++;
    }
  }
  return n ? total / n : 0;
}

function skor(scripts: Draft[], boleh: string[]) {
  const teks = scripts.map((s) => [s.hook, s.body, s.reveal, s.cta].join(' ')).join(' ');
  const lolos = (m: string) => !boleh.some((b) => m.toLowerCase().includes(b.toLowerCase()));
  const angka = [...new Set(teks.match(/\b\d[\d.,]*/g) ?? [])].filter(lolos);
  const klaim = [...new Set((teks.match(KLAIM) ?? []).map((x) => x.toLowerCase()))];
  const robot = [...new Set((teks.match(ROBOT) ?? []).map((x) => x.toLowerCase()))];
  return {
    seragam: seragam(scripts),
    halu: angka.length + klaim.length,
    haluDetail: [...angka, ...klaim],
    robot: robot.length,
    robotDetail: robot,
  };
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

const VARIASI = 3;

/**
 * Temperature 1.0 bikin skor goyang antar-run. Kejadian nyata: satu arm geser
 * 0.079 -> 0.111 TANPA ganti kode, dan itu hampir dibaca sebagai regresi.
 * Median dari beberapa run bikin geseran segitu nggak keliatan kayak sinyal.
 * 3 = kompromi sama kuota harian Groq; naikin kalau kuotanya lega.
 */
const ULANG = Number(process.env.LAB_ULANG ?? 3);

const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)];
};

async function main() {
  const ringkas: string[] = [];

  for (const k of KASUS) {
    console.log(`\n${'='.repeat(74)}\nKASUS: ${k.nama} — "${k.produk}"`);

    const varian: [string, () => Promise<Draft[]>][] = [
      ['v3 (contoh KOSONG, sesuai spek)', () =>
        generateV3({ ...k, gaya: 'fun', durasi: 30, variasi: VARIASI })],
      ['v3 + contoh_emas', () =>
        generateV3({ ...k, gaya: 'fun', durasi: 30, variasi: VARIASI, contohPemenang: CONTOH_EMAS })],
      ['pipeline sekarang', async () =>
        (await generateScripts({ ...k, gaya: 'fun', durasi: 30, variasi: VARIASI })).scripts],
    ];

    for (const [label, jalan] of varian) {
      const run: ReturnType<typeof skor>[] = [];
      for (let i = 0; i < ULANG; i++) {
        const scripts = await sabar(jalan);
        const s = skor(scripts, k.boleh);
        run.push(s);
        console.log(`\n[${label}] run ${i + 1}/${ULANG} — ${scripts.length} variasi`);
        console.log(
          `  seragam ${s.seragam.toFixed(3)} | halu ${s.halu} (${s.haluDetail.join(', ') || '-'})` +
            ` | robot ${s.robot} (${s.robotDetail.join(', ') || '-'})`,
        );
        // Run pertama aja yang dicetak utuh — sisanya cuma buat median.
        if (i === 0) {
          scripts.forEach((x, j) => {
            console.log(`  --- #${j + 1} [${x.premis}]`);
            console.log(`      hook  : ${x.hook}`);
            console.log(`      reveal: ${x.reveal}`);
            console.log(`      cta   : ${x.cta}`);
          });
        }
      }
      const sr = run.map((r) => r.seragam);
      ringkas.push(
        `${k.nama.padEnd(22)} | ${label.padEnd(32)} | seragam ${median(sr).toFixed(3)} ` +
          `(${Math.min(...sr).toFixed(3)}-${Math.max(...sr).toFixed(3)}) | ` +
          `halu ${String(median(run.map((r) => r.halu))).padStart(2)} | ` +
          `robot ${median(run.map((r) => r.robot))}`,
      );
    }
  }

  console.log(
    `\n${'='.repeat(74)}\nRINGKASAN — median dari ${ULANG} run (kecil = bagus).\n` +
      `Rentang min-max di kurung: kalau bedanya antar-arm lebih kecil dari rentang\n` +
      `sendiri, itu NOISE, bukan temuan.\n${ringkas.join('\n')}`,
  );
}

main().catch((e) => {
  console.error('GAGAL:', e?.message ?? e);
  process.exit(1);
});
