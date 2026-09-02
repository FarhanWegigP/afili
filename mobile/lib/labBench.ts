/**
 * Pengukuran biaya: hitungan tiap render, ukuran simpanan, dan token per batch.
 * Jalanin: npm run bench
 *
 * Gunanya buat MUTUSIN mana yang layak dioptimasi. Angka pertama dari file ini
 * yang bikin optimasi "hitungan Home" dibatalin — 0.2 ms itu nggak kelihatan.
 */
import fs from 'node:fs';
import path from 'node:path';

import { buildAnalyzeMessages } from './analyze';
import { buildMessages, ctaBuat, premisBuat, type Message } from './prompt';
import { countsByDate, questPct, stats, type Script } from './script';

const pad = (n: number) => String(n).padStart(2, '0');
const iso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

const buat = (n: number): Script[] =>
  Array.from({ length: n }, (_, i) => {
    const t = Date.now() - i * 3_600_000;
    return {
      id: String(i),
      premis: 'Rapi Cuma Dari Pinggang Ke Atas',
      sasaran: 'yang sering video call kerja',
      hook: 'Gue baru sadar kalo dari pinggang ke atas doang yang keliatan pas video call.',
      body: 'Awalnya gue ragu karena kamera aja yang emang bagus, tapi pas gue pake ini beda.',
      reveal: 'Bikin kulit gue keliatan lebih rileks, terutama pas foto di luar ruangan.',
      cta: 'Siapa yang pengen tampil bagus di kamera juga? Cek etalase sekarang!',
      visual: '(megang kamera, memotret diri sendiri)',
      caption: 'Ada yang ngerasa gitu juga ga sih? Gue kaget sendiri hasil fotonya beda banget.',
      hashtag: ['kaospolos', 'kaosoversized', 'bajucowok', 'kaosawet', 'fashionpria'],
      produk: 'Kaos Polos Oversized',
      kategori: 'Fashion',
      tone: 'fun',
      durasi: 30,
      date: iso(new Date(t)),
      shot: i % 2 === 0,
      shotAt: i % 2 === 0 ? t : undefined,
      createdAt: t,
    } as Script;
  });

console.log('=== hitungan tiap render Home (countsByDate + stats + questPct) ===');
for (const n of [50, 200, 1000]) {
  const s = buat(n);
  const putaran = 300;
  const mulai = performance.now();
  for (let i = 0; i < putaran; i++) {
    countsByDate(s);
    stats(s);
    questPct(s);
  }
  console.log(`  n=${String(n).padStart(4)} -> ${((performance.now() - mulai) / putaran).toFixed(3)} ms`);
}

console.log('\n=== ukuran simpanan (ditulis ulang tiap kali daftar berubah) ===');
for (const n of [20, 100, 400]) {
  console.log(`  n=${String(n).padStart(3)} -> ${(JSON.stringify(buat(n)).length / 1024).toFixed(0)} KB`);
}

// --- token per batch --------------------------------------------------------
/** ~4 karakter per token buat teks campur Indonesia/Inggris. Kasar tapi cukup. */
const tok = (m: Message[]) => Math.round(m.reduce((n, x) => n + x.content.length, 0) / 4);

// Jumlah variasi bisa dikasih dari baris perintah: `npm run bench -- 100`.
// Ini SATU-SATUNYA cara ngukur biaya batch gede yang aman — nol panggilan API.
const variasi = Number(process.argv[2]) || 3;
const slots = premisBuat('Fashion', variasi);
const ctas = ctaBuat(variasi);

// Foto produk SENGAJA nggak ikut ke prompt (cuma dokumentasi buat user), jadi
// nggak ada lagi arm "pakai foto" di sini. Dulu arm itu ~50% lebih mahal:
// fotonya kekirim ulang di tiap variasi, bukan sekali per batch.
console.log(`
=== token input per batch (${variasi} variasi) ===`);
let total = tok(buildAnalyzeMessages('Kaos oversized', 'Fashion', 'adem, 89rb'));
for (let i = 0; i < variasi; i++) {
  total += tok(
    buildMessages({
      produk: 'Kaos oversized',
      kategori: 'Fashion',
      notes: 'adem, 89rb',
      durasi: 30,
      gaya: 'fun',
      slot: slots[i],
      sebelumnya: [],
      ctaGaya: ctas[i],
      grounding: 'x'.repeat(1200),
    }),
  );
}
console.log(`  ~${total} token`);

// System prompt identik antar variasi = prompt caching OpenAI otomatis jalan
// buat panggilan ke-2 dst. Kalau assertion ini jebol, biaya batch naik ~50%.
const a = buildMessages({ produk: 'K', kategori: 'Fashion', notes: '', durasi: 30, gaya: 'fun', slot: slots[0], sebelumnya: [], ctaGaya: ctas[0] });
const b = buildMessages({ produk: 'K', kategori: 'Fashion', notes: '', durasi: 30, gaya: 'fun', slot: slots[1], sebelumnya: [], ctaGaya: ctas[1] });
const sysTok = Math.round(String(a[0].content).length / 4);
console.log(
  `\n  system prompt identik antar variasi: ${String(a[0].content) === String(b[0].content)}` +
    ` (~${sysTok} token, kena prompt caching)`,
);
