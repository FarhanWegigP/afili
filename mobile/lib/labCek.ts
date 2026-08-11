/**
 * Cek cepat jalur OpenAI: teks doang, lalu teks + gambar.
 *
 * INI MANGGIL API BENERAN DAN KEBAYAR. Buat ngukur BIAYA atau token, pakai
 * `npm run bench -- <n>` — itu ngitung offline, nol panggilan, nol rupiah.
 *
 * Jalanin: npm run cek              (3 variasi, ~Rp 500)
 *          npm run cek -- 10        (10 variasi, ~Rp 1.700)
 *          npm run cek -- 100 paksa (100 variasi, ~Rp 16.000 — sengaja dipersulit)
 */
import fs from 'node:fs';
import path from 'node:path';

import { analyzeProduct, generateScripts } from './llm';
import { LLM } from './config';

const foto = () => {
  // __dirname-nya .testbuild/lib pas dijalanin, jadi dihitung dari cwd (mobile/).
  const f = path.join(process.cwd(), 'assets', 'mascots', 'news-char.webp');
  return `data:image/webp;base64,${fs.readFileSync(f).toString('base64')}`;
};

/**
 * Rem tangan, dipasang SEBELUM panggilan pertama — bukan di tengah main().
 * Batch gede di sini itu duit beneran yang kebakar, dan angkanya gampang kelewat
 * gede cuma gara-gara salah ketik satu nol. Yang mau ngukur batch gede hampir
 * selalu maunya `npm run bench` — itu ngitung offline, nol panggilan.
 */
const variasi = Number(process.argv[2]) || 3;
if (variasi > 10 && process.argv[3] !== 'paksa') {
  console.error(
    `${variasi} variasi = ${variasi + 1} panggilan API beneran (~Rp ${Math.round(variasi * 160)}).\n` +
      `  Cuma mau tau token/biayanya? -> npm run bench -- ${variasi}   (gratis, nol panggilan)\n` +
      `  Emang sengaja mau bakar?     -> npm run cek -- ${variasi} paksa`,
  );
  process.exit(1);
}

async function main() {
  console.log(`model=${LLM.model} vision=${LLM.visionModel} kunci=${LLM.keys.length}`);

  console.log('\n--- TAHAP 1 tanpa gambar ---');
  const p1 = await analyzeProduct('Kaos oversized katun combed 24s, 89rb', 'Fashion', 'adem, ga nerawang');
  console.log('jenis :', p1.jenis_produk);
  console.log('harga :', p1.atribut_diketahui.harga);

  console.log('\n--- TAHAP 1 DENGAN gambar (boneka biru baca koran) ---');
  const p2 = await analyzeProduct('boneka karakter', 'Home', '-', undefined, foto());
  console.log('jenis :', p2.jenis_produk);
  console.log('warna :', p2.atribut_diketahui.warna);
  console.log('unggul:', p2.atribut_diketahui.keunggulan);

  // Lebih dari 1 variasi: yang mau dilihat justru gelombangnya — berapa detik
  // sampai kartu PERTAMA nongol, dan berapa sampai semuanya beres.
  console.log(`\n--- generate ${variasi} script pakai gambar ---`);
  const t0 = Date.now();
  let pertama = 0;
  const { scripts, gagal } = await generateScripts({
    produk: 'boneka karakter biru',
    kategori: 'Home',
    notes: '-',
    durasi: 15,
    gaya: 'fun',
    variasi,
    gambar: foto(),
    onScript: () => {
      pertama = pertama || Date.now() - t0;
    },
  });
  console.log(`gagal : ${gagal ?? '-'}`);
  console.log(`waktu : kartu pertama ${(pertama / 1000).toFixed(1)}s, semua ${((Date.now() - t0) / 1000).toFixed(1)}s`);
  for (const s of scripts) {
    console.log(`\npremis : ${s.premis}\nhook   : ${s.hook}\nreveal : ${s.reveal}\ncta    : ${s.cta}`);
    // Caption ikut sekali jalan. Kosong di sini = model ngabaikan field barunya.
    console.log(`caption: ${s.caption ?? 'KOSONG (!)'}`);
    console.log(`hashtag: ${s.hashtag?.map((t) => `#${t}`).join(' ') ?? 'KOSONG (!)'}`);
  }
}

main().catch((e) => {
  console.error('GAGAL:', e?.message ?? e);
  process.exit(1);
});
