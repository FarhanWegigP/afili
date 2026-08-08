/**
 * Panggil OpenAI langsung dari app (chat completions). Prototype: kunci ikut
 * ke-bundle lewat EXPO_PUBLIC_*, jadi jangan dipakai buat build yang disebar.
 *
 * Semua angka (model, suhu, timeout, jumlah ulangan) datang dari .env lewat
 * lib/config.ts — nggak ada yang di-hardcode di sini.
 *
 * Ganti provider = ganti `fetchKey` doang; sisanya provider-agnostik.
 */
import {
  bersihJawaban,
  buildAnalyzeMessages,
  groundingBlock,
  parsePaham,
  type Jawaban,
  type Paham,
} from './analyze';
import { buildCaptionMessages, parseCaption, type Caption } from './caption';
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
import type { Script } from './script';

export { hasApiKey } from './config';

const API = `${LLM.baseUrl}/chat/completions`;

export class LlmError extends Error {}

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

async function callJson(messages: Message[], signal?: AbortSignal): Promise<unknown> {
  const vision = punyaGambar(messages);
  let last = '';
  let putus = false;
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
        return JSON.parse(isi);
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
  }
  if (putus && !last) throw new LlmError('Gagal nyambung ke OpenAI. Cek koneksi internet kamu.');
  throw new LlmError(
    /insufficient_quota|exceeded your current quota/i.test(last)
      ? 'Kuota OpenAI-nya habis. Isi billing atau pakai kunci lain.'
      : 'OpenAI lagi kena rate-limit. Tunggu sebentar lalu coba lagi.',
  );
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

/**
 * Caption + hashtag buat satu script. Panggilan sendiri, dipanggil pas user
 * minta — lihat alasannya di lib/caption.ts.
 */
export async function buatCaption(s: Script, signal?: AbortSignal): Promise<Caption> {
  if (!LLM.keys.length) throw new LlmError(BELUM_ADA_KUNCI);
  const hasil = parseCaption(await callJson(buildCaptionMessages(s), signal));
  if (!hasil.caption) throw new LlmError('Captionnya balik kosong. Coba lagi.');
  return hasil;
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
  signal?: AbortSignal;
  /** Matiin TAHAP 1 (buat A/B di prompt-lab). Default: nyala. */
  tanpaGrounding?: boolean;
  /** Hasil analyze yang udah dipanggil duluan sama layar — biar nggak dobel. */
  paham?: Paham;
  /** Jawaban user atas pertanyaan TAHAP 1. Ini bahan terbaik yang kita punya. */
  jawaban?: Jawaban[];
  /** Foto produk sebagai data URL (`data:image/jpeg;base64,...`). */
  gambar?: string | null;
  /** Nama premis yang sengaja dipilih user. Kosong = biar diacak. */
  angle?: string[];
};

/**
 * Satu panggilan = satu script, berurutan, tiap script dikasih tau script
 * sebelumnya biar sengaja beda. Minta N sekaligus bikin model ngulang satu pola.
 */
export async function generateScripts({
  produk,
  kategori,
  notes,
  durasi,
  gaya,
  variasi,
  onProgress,
  signal,
  tanpaGrounding,
  paham: pahamAwal,
  jawaban,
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
      grounding = groundingBlock(paham, bersihJawaban(jawaban ?? []));
    } catch (e) {
      if (signal?.aborted) throw e;
    }
  }

  const hasil: Draft[] = [];
  for (let i = 0; i < slots.length; i++) {
    onProgress?.(i, slots.length);
    try {
      const msgs = lampirGambar(
        buildMessages({
          produk,
          kategori,
          notes,
          durasi,
          gaya,
          slot: slots[i],
          sebelumnya: hasil,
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
          if (akhir) throw new LlmError('Model balikin script yang nggak lengkap.');
          continue;
        }
        const kena = kataRobot(draft, gaya);
        if (!kena.length || akhir) {
          // Sasaran ditempel dari slot, bukan dari jawaban model — biar kartunya
          // bisa nunjukin "angle ini ngomong ke siapa" tanpa bisa dikarang model.
          hasil.push({ ...draft, sasaran: slots[i][2] });
          break;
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
    } catch (e) {
      // Rate-limit sering kena di tengah batch. Yang udah jadi jangan dibuang.
      if (signal?.aborted || !hasil.length) throw e;
      const pesan = e instanceof LlmError ? e.message : 'Gagal generate.';
      onProgress?.(hasil.length, slots.length);
      return {
        scripts: hasil,
        paham,
        gagal: `Baru ${hasil.length} dari ${slots.length} script yang jadi. ${pesan}`,
      };
    }
  }
  onProgress?.(slots.length, slots.length);
  return { scripts: hasil, paham };
}
