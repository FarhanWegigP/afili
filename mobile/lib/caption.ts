/**
 * Merapikan caption + hashtag yang dibalikin model.
 *
 * Dulu ini punya prompt & panggilan API sendiri. Sekarang caption ikut sekali
 * jalan sama scriptnya (lihat skema JSON di prompt.ts) — satu panggilan lebih
 * sedikit, dan captionnya bisa diedit tangan kayak bagian script yang lain.
 */
export type Caption = { caption: string; hashtag: string[] };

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
