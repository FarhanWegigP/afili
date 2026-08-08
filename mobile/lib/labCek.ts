/**
 * Cek cepat jalur OpenAI: teks doang, lalu teks + gambar.
 * Jalanin: npm run cek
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

async function main() {
  console.log(`model=${LLM.model} vision=${LLM.visionModel} kunci=${LLM.keys.length}`);

  console.log('\n--- TAHAP 1 tanpa gambar ---');
  const p1 = await analyzeProduct('Kaos oversized katun combed 24s, 89rb', 'Fashion', 'adem, ga nerawang');
  console.log('jenis :', p1.jenis_produk);
  console.log('harga :', p1.atribut_diketahui.harga);
  console.log('tanya :', p1.pertanyaan_klarifikasi.slice(0, 2));

  console.log('\n--- TAHAP 1 DENGAN gambar (boneka biru baca koran) ---');
  const p2 = await analyzeProduct('boneka karakter', 'Home', '-', undefined, foto());
  console.log('jenis :', p2.jenis_produk);
  console.log('warna :', p2.atribut_diketahui.warna);
  console.log('unggul:', p2.atribut_diketahui.keunggulan);

  console.log('\n--- generate 1 script pakai gambar ---');
  const { scripts, gagal } = await generateScripts({
    produk: 'boneka karakter biru',
    kategori: 'Home',
    notes: '-',
    durasi: 15,
    gaya: 'fun',
    variasi: 1,
    gambar: foto(),
  });
  console.log('gagal :', gagal ?? '-');
  for (const s of scripts) {
    console.log(`premis: ${s.premis}\nhook  : ${s.hook}\nreveal: ${s.reveal}\ncta   : ${s.cta}`);
  }
}

main().catch((e) => {
  console.error('GAGAL:', e?.message ?? e);
  process.exit(1);
});
