/**
 * Cek mutu caption + hashtag ke API beneran. Jalanin: npm run cek:caption
 *
 * Yang dilihat manual: captionnya ngulang hook apa nggak, panjangnya wajar,
 * tagnya nyambung sama produknya, dan nggak ada emoji / "link di bio".
 */
import { captionPlainText } from './caption';
import { LLM } from './config';
import { buatCaption } from './llm';
import type { Script } from './script';

const mk = (o: Partial<Script>): Script =>
  ({
    id: 'x',
    premis: 'Uji Cuci',
    sasaran: 'yang bajunya cepet rusak abis dicuci',
    hook: 'Kaos yang gue beli bulan lalu udah melar semua, yang ini belum.',
    body: 'Gue emang sengaja cuci mesin terus, gak dipisah, biar ketauan bohong apa nggak.',
    reveal: 'Udah masuk cucian keenam, lehernya masih rapet, warnanya belum belang.',
    cta: 'Kalo lo capek beli kaos tiap dua bulan, cek etalase.',
    visual: '(nunjukin leher kaos, tarik dikit)',
    produk: 'Kaos polos oversized',
    kategori: 'Fashion',
    tone: 'fun',
    durasi: 30,
    date: '2026-08-08',
    shot: false,
    createdAt: Date.now(),
    ...o,
  }) as Script;

const CONTOH: Script[] = [
  mk({}),
  mk({
    produk: 'Serum niacinamide 10%',
    kategori: 'Skincare',
    premis: 'Takut Breakout',
    sasaran: 'yang pernah rusak mukanya gara-gara coba produk baru',
    hook: 'Gue tunda beli serum ini tiga bulan karena takut mukanya tambah parah.',
    body: 'Dulu pernah coba yang lain, tiga hari langsung beruntusan sekitar dagu.',
    reveal: 'Yang ini gue pakai malam doang dulu, dua minggu, dan nggak ada yang muncul.',
    cta: 'Buat yang kulitnya gampang ngambek kayak gue, mending mulai pelan. Cek keranjang kuning.',
    tone: 'storytelling',
  }),
  mk({
    produk: 'Keripik singkong pedas level 5',
    kategori: 'F&B',
    premis: 'Laper Jam Sebelas Malem',
    sasaran: 'anak kos yang warungnya udah tutup',
    hook: 'Jam sebelas malem, warung tutup, dan lo cuma punya ini di laci.',
    body: 'Gue stok tiga bungkus tiap belanja bulanan, khusus buat jam-jam segini.',
    reveal: 'Pedesnya nyampe belakang lidah, tapi nggak yang bikin perut ngamuk besoknya.',
    cta: 'Yang sering begadang, stok satu aja dulu. Cek etalase.',
    tone: 'racun',
  }),
];

async function main() {
  console.log(`model=${LLM.model}\n`);
  for (const s of CONTOH) {
    const c = await buatCaption(s);
    const hookKata = new Set(s.hook.toLowerCase().split(/\W+/).filter((w) => w.length > 4));
    const capKata = c.caption.toLowerCase().split(/\W+/).filter((w) => w.length > 4);
    const tumpang = capKata.filter((w) => hookKata.has(w));
    console.log(`--- ${s.produk} (${s.kategori}) ---`);
    console.log(captionPlainText(c));
    console.log(
      `  [cek] panjang=${c.caption.length} tag=${c.hashtag.length}` +
        ` nyalinHook=${tumpang.length} emoji=${/\p{Extended_Pictographic}/u.test(c.caption)}` +
        ` linkDiBio=${/link di bio/i.test(c.caption)}\n`,
    );
  }
}

main().catch((e) => {
  console.error('GAGAL:', e?.message ?? e);
  process.exit(1);
});
