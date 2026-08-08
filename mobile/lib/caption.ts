/**
 * Caption + hashtag buat postingannya.
 *
 * Kenapa panggilan TERPISAH, bukan nambah field di generator:
 * 1. Prompt generator udah dituning 9 iterasi (lihat iteration_log.md). Nambah
 *    satu field output di sana ngubah distribusi jawaban model buat SEMUA
 *    script — risiko regresi kualitas yang nggak sepadan sama fitur tempelan.
 * 2. Caption harus cocok sama script FINAL. Script bisa diedit user setelah
 *    digenerate; caption yang dibikin barengan bakal basi diam-diam.
 * 3. User yang belum butuh caption nggak ikut bayar tokennya.
 */
import type { Message } from './prompt';
import { asPlainText, type Script } from './script';

export type Caption = { caption: string; hashtag: string[] };

export function buildCaptionMessages(s: Script): Message[] {
  const system = `Kamu afiliator TikTok Shop Indonesia yang lagi nulis caption buat video
yang BARU SELESAI kamu rekam. Kamu bukan social media manager, bukan copywriter
brand. Caption TikTok yang jalan itu pendek, kayak nyeletuk, dan nambahin sesuatu
yang NGGAK ada di videonya.

ATURAN CAPTION:
- Maksimal 2 kalimat pendek. Lebih dari itu kepotong "selengkapnya" dan nggak dibaca.
- JANGAN ngulang kalimat hook. Video udah ngomong itu. Caption itu lapisan kedua:
  boleh nambah konteks, boleh nanya balik ke penonton, boleh ngaku sesuatu.
- Bahasa Indonesia sehari-hari, sama kayak gaya scriptnya. Boleh typo gaya
  ngobrol, jangan bahasa brosur.
- JANGAN nulis "link di bio" — di TikTok Shop barangnya nempel di keranjang kuning.
- JANGAN ngarang angka, diskon, atau klaim yang nggak ada di script.
- Nol emoji. Kalau butuh penekanan, pakai kata.

ATURAN HASHTAG:
- 4 sampai 6 tag, huruf kecil semua, tanpa tanda pagar (pagarnya ditambah app).
- Campuran: 1-2 tag luas (jangkauan), 2-3 tag niche produknya, 1 tag yang
  nyambung sama angle/masalah yang dibahas di video.
- Jangan nempelin tag yang nggak nyambung cuma karena lagi rame. Itu yang bikin
  video kesebar ke penonton salah dan malah nurunin ketuntasan nonton.
- Wajib ada tag yang nyebut BARANGNYA, bukan cuma tag generik.
- Tag luas harus yang beneran diketik orang di kolom cari ("kaospolos",
  "skincarepemula", "camilanpedas"). HARAM: singkatan atau istilah internal yang
  nggak ada yang nyari — "fnb", "ugc", "affiliate", nama kategori di aplikasi.

Balas HANYA JSON: {"caption":"...","hashtag":["...","..."]}`;

  const user = `PRODUK   : ${s.produk}
KATEGORI : ${s.kategori}
ANGLE    : ${s.premis}${s.sasaran ? ` (ngomong ke ${s.sasaran})` : ''}

SCRIPT VIDEONYA:
${asPlainText(s)}

Tulis caption + hashtag buat video ini.`;

  return [
    { role: 'system', content: system },
    { role: 'user', content: user },
  ];
}

/** Bentuk jawaban model nggak selalu rapi; dirapikan di sini. */
export function parseCaption(raw: unknown): Caption {
  const o = (raw ?? {}) as Record<string, unknown>;
  const caption = typeof o.caption === 'string' ? o.caption.trim() : '';
  const tags = Array.isArray(o.hashtag) ? o.hashtag : [];
  const hashtag = tags
    .map((t) => String(t).trim().toLowerCase())
    // Model kadang tetap nempelin '#' walau dilarang, kadang nulis "tag satu".
    .map((t) => t.replace(/^#+/, '').replace(/\s+/g, ''))
    .filter(Boolean)
    // Tag kembar itu sinyal spam buat TikTok, bukan cuma jelek dilihat.
    .filter((t, i, a) => a.indexOf(t) === i)
    .slice(0, 8);
  return { caption, hashtag };
}

/** Satu blok teks siap tempel ke kolom caption TikTok. */
export const captionPlainText = (c: Caption) =>
  [c.caption, c.hashtag.map((t) => `#${t}`).join(' ')].filter(Boolean).join('\n\n');
