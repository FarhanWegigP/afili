/**
 * Panggil OpenAI langsung dari app (chat completions). Prototype: kunci ikut
 * ke-bundle lewat EXPO_PUBLIC_*, jadi jangan dipakai buat build yang disebar.
 *
 * Semua angka (model, suhu, timeout, jumlah ulangan) datang dari .env lewat
 * lib/config.ts — nggak ada yang di-hardcode di sini.
 *
 * Ganti provider = ganti `fetchKey` doang; sisanya provider-agnostik.
 */
import { buildAnalyzeMessages, groundingBlock, parsePaham, type Paham } from './analyze';
import { parseCaption } from './caption';
import { LLM } from './config';
import {
  ambilScript,
  buildMessages,
  ctaBuat,
  isValid,
  kataRobot,
  lampirGambar,
  premisBuat,
  type Draft,
  type Message,
} from './prompt';
import { ambilV3, buildV3Messages, type V3Args } from './promptV3';

export { hasApiKey } from './config';

const API = `${LLM.baseUrl}/chat/completions`;

export class LlmError extends Error {
  /**
   * `limit` = "coba lagi nanti", bukan "gagal" — cuma 429 yang layak ditungguin.
   * `tungguMs` = jeda yang DIMINTA OpenAI lewat header retry-after, 0 kalau dia
   * nggak ngasih tau. Tebakan sendiri nggak pernah lebih pinter dari itu.
   */
  constructor(
    message: string,
    readonly limit = false,
    readonly tungguMs = 0,
  ) {
    super(message);
  }
}

const tidur = (ms: number, signal?: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    const t = setTimeout(() => {
      signal?.removeEventListener('abort', batal);
      resolve();
    }, ms);
    function batal() {
      clearTimeout(t);
      reject(new LlmError('Dibatalin.'));
    }
    signal?.addEventListener('abort', batal, { once: true });
  });

/** Model bisa nggantung. Tanpa batas ini user cuma liat spinner selamanya. */
async function fetchKey(key: string, messages: Message[], vision: boolean, signal?: AbortSignal) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), LLM.timeoutMs);
  const relay = () => ctrl.abort();
  signal?.addEventListener('abort', relay);
  try {
    return await fetch(API, {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: vision ? LLM.visionModel : LLM.model,
        messages,
        temperature: LLM.temperature,
        response_format: { type: 'json_object' },
      }),
      signal: ctrl.signal,
    });
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', relay);
  }
}

/** Ada gambar di salah satu pesan? Nentuin model mana yang dipakai. */
const punyaGambar = (m: Message[]) =>
  m.some((x) => Array.isArray(x.content) && x.content.some((p) => p.type === 'image_url'));

/** Detik yang OpenAI minta lewat header, kalau dia ngasih tau. */
const retryAfter = (res: Response) => {
  const h = Number(res.headers.get('retry-after'));
  return Number.isFinite(h) && h > 0 ? Math.min(60_000, h * 1000) : 0;
};

async function sekaliJalan(
  messages: Message[],
  signal?: AbortSignal,
): Promise<{ data: unknown }> {
  const vision = punyaGambar(messages);
  let last = '';
  let putus = false;
  let saran = 0;
  for (const key of LLM.keys) {
    let res: Response;
    try {
      res = await fetchKey(key, messages, vision, signal);
    } catch (e) {
      if (signal?.aborted) throw e;
      // Timeout / jaringan putus: kunci berikutnya masih layak dicoba.
      putus = true;
      continue;
    }

    if (res.ok) {
      const json = await res.json();
      const isi = json?.choices?.[0]?.message?.content;
      if (typeof isi !== 'string') throw new LlmError('Jawaban OpenAI nggak sesuai format.');
      try {
        return { data: JSON.parse(isi) };
      } catch {
        throw new LlmError('Jawaban OpenAI bukan JSON yang valid.');
      }
    }

    last = await res.text().catch(() => '');
    if (res.status === 401) {
      throw new LlmError('Kunci OpenAI ditolak. Cek EXPO_PUBLIC_OPENAI_API_KEY di .env.');
    }
    if (res.status !== 429) {
      // Alasan aslinya ikut dibawa — "OpenAI error 400" doang bikin nggak bisa
      // diperbaiki, baik pas debug maupun pas user ngelapor.
      let sebab = '';
      try {
        sebab = JSON.parse(last)?.error?.message ?? '';
      } catch {
        sebab = last.slice(0, 200);
      }
      throw new LlmError(`OpenAI error ${res.status}${sebab ? `: ${sebab}` : ''}`);
    }
    // 429 → coba kunci berikutnya
    saran = saran || retryAfter(res);
  }
  if (putus && !last) throw new LlmError('Gagal nyambung ke OpenAI. Cek koneksi internet kamu.');
  // Kuota habis itu BUKAN 429 yang bisa ditungguin — nunggu 30 detik nggak bikin
  // billingnya keisi. Cuma rate-limit sesungguhnya yang ditandain `limit`.
  if (/insufficient_quota|exceeded your current quota/i.test(last)) {
    throw new LlmError('Kuota OpenAI-nya habis. Isi billing atau pakai kunci lain.');
  }
  throw new LlmError('OpenAI lagi kena rate-limit. Tunggu sebentar lalu coba lagi.', true, saran);
}

/**
 * 429 itu "coba lagi nanti", bukan "gagal" — dan batch gede PASTI kena, karena
 * yang kepentok itu token per menit, bukan jumlah panggilan. Nyerah di percobaan
 * pertama bikin setengah batch ilang gara-gara antrean yang sebenernya cuma
 * perlu ditungguin 20 detik.
 *
 * Jeda naik dua kali lipat tiap ulangan, plus jitter acak: tanpa itu semua
 * panggilan yang lagi jalan bareng bangun di detik yang sama dan kena 429 lagi
 * rame-rame. Kalau OpenAI ngasih header retry-after, itu yang dipakai.
 */
async function callJson(messages: Message[], signal?: AbortSignal): Promise<unknown> {
  for (let ke = 0; ; ke++) {
    try {
      return (await sekaliJalan(messages, signal)).data;
    } catch (e) {
      if (!(e instanceof LlmError) || !e.limit || ke >= LLM.tungguLimit || signal?.aborted) throw e;
      const naik = Math.min(30_000, 2 ** ke * 2_000);
      await tidur(Math.max(e.tungguMs, naik) + Math.random() * 1_000, signal);
    }
  }
}

const callOnce = async (m: Message[], signal?: AbortSignal): Promise<Partial<Draft>> =>
  ambilScript(JSON.stringify(await callJson(m, signal)));

const BELUM_ADA_KUNCI =
  'Belum ada kunci OpenAI. Isi EXPO_PUBLIC_OPENAI_API_KEY di mobile/.env, lalu restart Expo.';

/**
 * GENERATOR v3: satu panggilan, semua variasi sekaligus, CoT di
 * `analisis_internal` yang langsung dibuang di `ambilV3`.
 */
export async function generateV3(a: V3Args & { signal?: AbortSignal }): Promise<Draft[]> {
  if (!LLM.keys.length) throw new LlmError(BELUM_ADA_KUNCI);
  const msgs = buildV3Messages(a);
  // Retry sesuai spek: JSON valid tapi variasinya nggak kepakai, atau model
  // balik 400 karena skema bersarangnya kepanjangan.
  for (let coba = 0; coba < LLM.maxRetry; coba++) {
    try {
      const hasil = ambilV3(await callJson(msgs, a.signal));
      if (hasil.length) return hasil;
    } catch (e) {
      const gagalJson = e instanceof LlmError && /Failed to generate JSON/i.test(e.message);
      if (!gagalJson || coba === LLM.maxRetry - 1) throw e;
    }
    msgs.push({ role: 'user', content: 'Balas ulang. JSON valid saja, sesuai skema, tanpa teks lain.' });
  }
  throw new LlmError('Model balikin script yang nggak lengkap.');
}

/**
 * TAHAP 1: sekali per batch, hasilnya dipakai semua variasi.
 * `gambar` = data URL foto produk (opsional).
 */
export async function analyzeProduct(
  produk: string,
  kategori: string,
  notes: string,
  signal?: AbortSignal,
  gambar?: string | null,
): Promise<Paham> {
  const msgs = lampirGambar(buildAnalyzeMessages(produk, kategori, notes, !!gambar), gambar);
  return parsePaham(await callJson(msgs, signal), kategori);
}

export type GenerateArgs = {
  produk: string;
  kategori: string;
  notes: string;
  /** detik; null = ikut durasi bawaan premis */
  durasi: number | null;
  gaya: string;
  variasi: number;
  onProgress?: (done: number, total: number) => void;
  /** Dipanggil tiap satu script mendarat, biar kartunya muncul duluan. */
  onScript?: (d: Draft) => void;
  signal?: AbortSignal;
  /** Matiin TAHAP 1 (buat A/B di prompt-lab). Default: nyala. */
  tanpaGrounding?: boolean;
  /** Hasil analyze yang udah dipanggil duluan sama layar — biar nggak dobel. */
  paham?: Paham;
  /** Foto produk sebagai data URL (`data:image/jpeg;base64,...`). */
  gambar?: string | null;
  /** Nama premis yang sengaja dipilih user. Kosong = biar diacak. */
  angle?: string[];
};

/**
 * Satu panggilan = satu script. Minta N sekaligus bikin model ngulang satu pola,
 * jadi itu tetap nggak dilakukan.
 *
 * DUA GELOMBANG, bukan berurutan penuh: script #1 sendirian, sisanya barengan.
 * Tiga hal kebeli sekaligus, dan ketiganya butuh urutan ini:
 * 1. Waktu. Berurutan penuh itu ~10 detik x N — 50 detik buat 5 script, dan user
 *    cuma liat spinner. Dua gelombang = ~2 x 10 detik, berapa pun N-nya.
 * 2. Biaya. System prompt (~1800 token) baru masuk cache OpenAI SETELAH satu
 *    panggilan selesai. Nembak semuanya barengan bikin N-nya cache miss semua.
 *    Gelombang 1 yang manasin cachenya buat gelombang 2.
 * 3. Mutu. Gelombang 2 tetap dikasih script #1 sebagai "jangan ngulang ini".
 *    Lebih lemah dari rantai penuh, tapi pembeda utamanya emang bukan itu:
 *    premis, sasaran, dan gaya CTA udah ditugasin beda per slot sejak awal.
 *
 * ponytail: kalau ternyata gelombang 2 masih kembar-kembar, naikin jadi tiga
 * gelombang (1 -> 2 -> sisanya) sebelum balik ke berurutan penuh.
 */
export async function generateScripts({
  produk,
  kategori,
  notes,
  durasi,
  gaya,
  variasi,
  onProgress,
  onScript,
  signal,
  tanpaGrounding,
  paham: pahamAwal,
  gambar,
  angle,
}: GenerateArgs): Promise<{ scripts: Draft[]; gagal?: string; paham?: Paham }> {
  if (!LLM.keys.length) throw new LlmError(BELUM_ADA_KUNCI);
  const slots = premisBuat(kategori, variasi, angle ?? []);
  if (!slots.length) throw new LlmError('Nggak ada premis buat kategori ini.');
  const ctas = ctaBuat(slots.length);

  // TAHAP 1 sekali di depan. Kalau gagal, generate tetep jalan tanpa grounding —
  // rugi kualitas, tapi jangan sampai satu panggilan tambahan bikin fitur mati.
  let paham: Paham | undefined = pahamAwal;
  let grounding: string | undefined;
  if (!tanpaGrounding) {
    try {
      paham = paham ?? (await analyzeProduct(produk, kategori, notes, signal, gambar));
      grounding = groundingBlock(paham);
    } catch (e) {
      if (signal?.aborted) throw e;
    }
  }

  // Ditaruh per indeks slot, bukan di-push: gelombang 2 selesai nggak berurutan,
  // dan kartu hasil harus tetap ikut urutan angle yang dipilih user.
  const out: (Draft | undefined)[] = new Array(slots.length).fill(undefined);
  let done = 0;

  const satu = async (i: number, sebelumnya: Draft[]) => {
    const msgs = lampirGambar(
      buildMessages({
        produk,
        kategori,
        notes,
        durasi,
        gaya,
        slot: slots[i],
        sebelumnya,
        ctaGaya: ctas[i],
        grounding,
        adaGambar: !!gambar,
      }),
      gambar,
    );
    // Sekali ulang kalau field kosong ATAU register-nya ketahuan nulis.
    // Percobaan terakhir nggak nolak apa-apa: yang kena tetep dipakai (lihat
    // catatan di kataRobot) — biar satu kata nggak bikin generate gagal.
    for (let coba = 0; coba < LLM.maxRetry; coba++) {
      const akhir = coba === LLM.maxRetry - 1;
      const draft = await callOnce(msgs, signal);
      if (!isValid(draft)) {
        if (akhir) break;
        continue;
      }
      const kena = kataRobot(draft, gaya);
      if (!kena.length || akhir) {
        // Sasaran ditempel dari slot, bukan dari jawaban model — biar kartunya
        // bisa nunjukin "angle ini ngomong ke siapa" tanpa bisa dikarang model.
        // Hashtag lewat parseCaption yang sama kayak jalur "bikin versi lain":
        // model tetep sesekali nempelin '#' dan tag kembar walau dilarang.
        const c = parseCaption(draft);
        const jadi: Draft = {
          ...draft,
          sasaran: slots[i][2],
          caption: c.caption || undefined,
          hashtag: c.hashtag.length ? c.hashtag : undefined,
        };
        out[i] = jadi;
        onScript?.(jadi);
        onProgress?.(++done, slots.length);
        return;
      }
      msgs.push({
        role: 'user',
        content:
          `Draftmu barusan pakai kata tulisan: ${kena.join(', ')}. Itu bunyi orang ` +
          `NGETIK, bukan orang NGOMONG depan kamera. Tulis ulang script yang sama ` +
          `tanpa kata-kata itu. Jangan diganti sinonim yang sama kakunya — ganti ` +
          `kalimatnya jadi kejadian yang bisa dilihat. Balas JSON dengan bentuk yang sama.`,
      });
    }
    throw new LlmError('Model balikin script yang nggak lengkap.');
  };

  onProgress?.(0, slots.length);
  // Gelombang 1 gagal = nol script, nggak ada yang bisa diselamatkan.
  await satu(0, []);

  // Sisanya dikeroyok, tapi `LLM.paralel` sekali angkut. Nembak 99 sekaligus itu
  // yang bikin 429 beneran: yang kepentok token PER MENIT, dan 99 panggilan x
  // ~3.500 token nembus jatah menit mana pun. Rem ini yang bikin batch gede
  // selesai pelan-pelan, bukan gagal setengah jalan.
  const meleset: unknown[] = [];
  for (let i = 1; i < slots.length; i += LLM.paralel) {
    const angkut = slots.slice(i, i + LLM.paralel);
    const hasil = await Promise.allSettled(angkut.map((_, k) => satu(i + k, [out[0] as Draft])));
    if (signal?.aborted) throw new LlmError('Dibatalin.');
    for (const r of hasil) if (r.status === 'rejected') meleset.push(r.reason);
  }

  const scripts = out.filter((d): d is Draft => !!d);
  if (!meleset.length) return { scripts, paham };
  // Rate-limit sering kena di tengah batch. Yang udah jadi jangan dibuang.
  const e = meleset[0];
  return {
    scripts,
    paham,
    gagal: `Baru ${scripts.length} dari ${slots.length} script yang jadi. ${
      e instanceof LlmError ? e.message : 'Gagal generate.'
    }`,
  };
}
