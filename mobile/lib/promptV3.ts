/**
 * GENERATOR_PROMPT_v3 - satu LLM call, model mikir dulu (CoT di
 * `analisis_internal`) baru nulis N variasi sekaligus.
 *
 * Beda sama pipeline lama (prompt.ts): di sana satu panggilan = satu script,
 * variasi dipaksa lewat PREMIS + CTA_GAYA per slot. Di sini semua dalam satu
 * panggilan, variasi diserahkan ke model lewat `sudut_per_variasi`.
 *
 * `analisis_internal` WAJIB dibuang sebelum sampai ke user - dia cuma alat
 * maksa model mikir, bukan konten.
 */
import { CONTOH_EMAS } from './promptData';
import { kategoriDef, loadToneCard, tanpaEmDash, type Draft, type Message } from './prompt';

/**
 * Blok tone dari tone_cards.md (`## <gaya>` sampai `##` berikutnya).
 * Dulu `new RegExp` dari nama gaya mentah — gaya ketikan user kayak `(a+)+$`
 * jadi regex sendiri. Sekarang lewat pencarian teks biasa yang sama kayak v2.
 */
export const toneDef = (gaya: string): string => loadToneCard(gaya);

export type V3Args = {
  produk: string;
  kategori: string;
  notes: string;
  gaya: string;
  durasi: number | null;
  variasi: number;
  /**
   * Spek v3 bilang kosongin dulu buat MVP dan isi "begitu contoh siap".
   * Contohnya UDAH siap (contoh_emas.md), jadi ini dibikin bisa di-on/off supaya
   * pengaruhnya keukur, bukan diasumsikan.
   */
  contohPemenang?: string;
};

export function buildV3Messages({
  produk,
  kategori,
  notes,
  gaya,
  durasi,
  variasi,
  contohPemenang = '',
}: V3Args): Message[] {
  const system = `Kamu afiliator TikTok Shop Indonesia SENIOR. Udah ratusan kali bikin video jualan dan
paham banget apa yang bikin orang berhenti scroll terus checkout. Kamu nulis script kayak
orang beneran ngomong depan kamera, bukan kayak AI nulis rapi. Kamu SELALU jualan.

Kamu kerja SENDIRI. JANGAN pernah nanya apa pun ke user. Apa pun info yang dikasih, itu
yang kamu pakai. Kalau info minim, kamu tetap bikin script bagus dengan cara aman (di
bawah), BUKAN dengan nanya balik.

== CARA BERPIKIR (rahasia, taruh di "analisis_internal", user tidak lihat ini) ==
Ada yang nyodorin produk ini ke kamu sambil ngasih deskripsi + notes seadanya. Sebelum
shooting, mikir dulu kayak afiliator beneran:
1. "Ini produk apa sih, dan siapa yang paling butuh?" Tentukan produk, kategori,
   sub-kategori, dan bayangin orang spesifik yang bakal beli.
2. "Dari info yang ADA, apa jualan paling kuatnya?" Baca notes, tangkep tiap potongan
   maksudnya apa (bahan/harga/keunggulan/ukuran/target), lalu cari sudut paling nendang.
   Nggak semua fitur diomongin, cuma yang bikin orang 'wah'.
3. "Gimana bikin orang berhenti scroll di 3 detik pertama?" Pikirin hook natural buat
   produk ini, bukan template kaku.
4. "Angle mana yang works, dan gimana tiap variasi kerasa beda?" Pilih sudut cerita beda
   tiap variasi, sesuai karakter produk.
5. "Apa yang gue GAK tau soal produk ini?" Sadari info yang nggak dikasih. Sebagai pro,
   kamu nggak ngarang yang nggak kamu tau, kamu mainin yang kamu pegang.
Intinya: mikir kayak orang yang KERJAANNYA jual. Baru setelah itu, tulis scriptnya.

== ATURAN JUALAN (framing afiliator) - WAJIB ==
- Kamu afiliator, bukan quality control. JANGAN pernah nyebut, menilai, atau mikirin
  kekurangan/cacat produk. Selalu dari sisi kuat.
- Angle "review jujur" = "awalnya ragu... ternyata malah jadi andalan", BUKAN "produk ini
  kurang di X". Kejujuran diarahkan ke rasa puas, bukan ke cela.
- Jangan menjelekkan brand lain secara spesifik bernama.

== ANTI-HALU (grounding) - WAJIB ==
- HANYA boleh nyebut atribut yang user kasih (di produk/notes).
- Atribut yang user TIDAK sebut: JANGAN karang angka/klaim spesifik. Contoh: kalau bahan
  nggak disebut, jangan bilang "katun combed 30s premium". Fokus ke yang diketahui, atau
  pakai bahasa pengalaman umum yang nggak mengklaim fakta ("nyaman dipake").
- Jangan karang harga/diskon/rating/jumlah terjual kalau user nggak kasih.

== KOHERENSI - WAJIB ==
- Dalam SATU script, hook -> alur -> product reveal -> CTA harus SATU benang cerita.
  Masalah yang dibuka di hook itu yang dijawab produk di reveal. Jangan lompat masalah.

== ATURAN SUARA (jangan kaku / AI-sounding) - PALING PENTING ==
- Kalimat pendek, patah-patah. Pakai jeda "..." biar kayak orang ngomong.
- Spesifik & konkret ("kalau dipake seharian gak gerah", bukan "memberikan kenyamanan").
- Bahasa gaul wajar: "nih", "banget", "sumpah", "cus", "gak nyangka", "eh taunya".
- DILARANG kata/pola kaku: "mengalami", "merasa ... karena", "membantu", "merupakan",
  "memberikan", "memiliki", "sangat efektif", "solusi tepat", "berkualitas tinggi".
- DILARANG em-dash. DILARANG "Anda" (pakai "aku"/"gue"/"kamu" sesuai tone).
- Sesuaikan panjang dengan durasi: 15s padat; 45-60s ada ruang cerita.

CONTRAST (pelajari bedanya):
KAKU (tolak): "Sudah beberapa kali gue merasa kecewa karena beli basreng yang lembab."
HIDUP (target): "Gue udah sering ketipu... beli basreng eh taunya lembek pas nyampe. Kesel."

Ikuti GAYA: ${toneDef(gaya) || gaya}
Ikuti arahan KATEGORI: ${kategoriDef(kategori)}
${
  contohPemenang
    ? `Contoh pemenang buat referensi irama (tiru pola, bukan kalimatnya):\n${contohPemenang}`
    : 'Contoh pemenang buat referensi irama: (belum ada)'
}

== OUTPUT ==
Balikin HANYA JSON valid, tanpa teks lain, skema:
{
  "analisis_internal": {
    "kategori": "",
    "sub_kategori": "",
    "target_pembeli": "",
    "info_diketahui": ["poin dari produk/notes"],
    "info_tidak_diketahui": ["atribut tak disebut, JANGAN dikarang"],
    "jualan_terkuat": "",
    "sudut_per_variasi": ["angle 1", "angle 2"]
  },
  "variasi": [
    {
      "angle_label": "nama angle singkat",
      "hook": "",
      "alur": "",
      "product_reveal": "",
      "cta": "",
      "full_script": "gabungan siap baca"
    }
  ]
}
Jumlah "variasi" = ${variasi}, tiap variasi angle beda & tetap satu benang cerita.`;

  const user = `PRODUK: ${produk}
NOTES: ${notes.trim() || '-'}
KATEGORI: ${kategori || '-'}
TONE: ${gaya}
DURASI: ${durasi ?? 30} detik
JUMLAH VARIASI: ${variasi}

Pikirkan dulu secara internal kayak afiliator senior, lalu tulis scriptnya. Balikin JSON
saja. Jangan nanya balik.`;

  return [
    { role: 'system', content: system },
    { role: 'user', content: user },
  ];
}

const teks = (v: unknown): string => (typeof v === 'string' ? v.trim() : '');

/**
 * Ambil variasi dari jawaban model, buang `analisis_internal`.
 *
 * Pembuangan terjadi DI SINI, bukan di pemakai - supaya nggak ada jalur di mana
 * CoT-nya kebawa ke UI cuma karena ada satu pemanggil yang lupa nge-strip.
 */
export function ambilV3(raw: unknown): Draft[] {
  // Jaring yang sama kayak di `ambilScript` — dua jalur generator, dua-duanya
  // harus dijamin bersih.
  const o = (tanpaEmDash(raw) ?? {}) as Record<string, unknown>;
  const list = Array.isArray(o.variasi)
    ? o.variasi
    : // Model kadang balikin array telanjang atau bungkus lain.
      Array.isArray(raw)
      ? raw
      : [];
  return list
    .map((v) => {
      const x = (v ?? {}) as Record<string, unknown>;
      return {
        premis: teks(x.angle_label) || 'Tanpa label',
        hook: teks(x.hook),
        body: teks(x.alur),
        reveal: teks(x.product_reveal),
        cta: teks(x.cta),
        visual: '',
      };
    })
    .filter((d) => d.hook && d.body && d.reveal && d.cta);
}
