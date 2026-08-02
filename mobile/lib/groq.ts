/**
 * Panggil Groq langsung dari app. Prototype: kunci ikut ke-bundle lewat
 * EXPO_PUBLIC_*, jadi jangan dipakai buat build yang disebar.
 * Ganti provider (Claude/OpenAI) = ganti `callOnce` doang; sisanya provider-agnostik.
 */
import {
  bersihJawaban,
  buildAnalyzeMessages,
  groundingBlock,
  parsePaham,
  type Jawaban,
  type Paham,
} from './analyze';
import {
  ambilScript,
  buildMessages,
  ctaBuat,
  isValid,
  kataRobot,
  premisBuat,
  type Draft,
  type Message,
} from './prompt';
import { ambilV3, buildV3Messages, type V3Args } from './promptV3';

const API = 'https://api.groq.com/openai/v1/chat/completions';
// expo-env.d.ts (yang ngetikin process.env) baru dibikin pas `expo start`,
// jadi dibaca lewat cast biar tsc bersih walau file itu belum ada.
const env = process.env as Record<string, string | undefined>;
const MODEL = env.EXPO_PUBLIC_GROQ_MODEL || 'llama-3.3-70b-versatile';

/** Kuota harian free tier cekak, jadi kunci kedua dipakai kalau yang pertama abis. */
const KEYS = (env.EXPO_PUBLIC_GROQ_API_KEY || '')
  .split(',')
  .map((k: string) => k.trim())
  .filter(Boolean);

export const hasApiKey = KEYS.length > 0;

export class GroqError extends Error {}

/** Groq kadang nggantung. Tanpa batas ini user cuma liat spinner selamanya. */
const TIMEOUT_MS = 60_000;

/** fetch dengan batas waktu sendiri, tapi tetep ikut kalau user yang batalin. */
async function fetchKey(key: string, messages: Message[], signal?: AbortSignal) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  const relay = () => ctrl.abort();
  signal?.addEventListener('abort', relay);
  try {
    return await fetch(API, {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: MODEL,
        messages,
        temperature: 1.0,
        response_format: { type: 'json_object' },
      }),
      signal: ctrl.signal,
    });
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', relay);
  }
}

async function callJson(messages: Message[], signal?: AbortSignal): Promise<unknown> {
  let last = '';
  let putus = false;
  for (const key of KEYS) {
    let res: Response;
    try {
      res = await fetchKey(key, messages, signal);
    } catch (e) {
      if (signal?.aborted) throw e;
      // Timeout / jaringan putus: kunci berikutnya masih layak dicoba — satu
      // endpoint Groq bisa nggantung sementara yang lain jalan.
      putus = true;
      continue;
    }

    if (res.ok) {
      const json = await res.json();
      const isi = json?.choices?.[0]?.message?.content;
      if (typeof isi !== 'string') throw new GroqError('Jawaban Groq nggak sesuai format.');
      try {
        return JSON.parse(isi);
      } catch {
        throw new GroqError('Jawaban Groq bukan JSON yang valid.');
      }
    }

    last = await res.text().catch(() => '');
    if (res.status === 401) throw new GroqError('Kunci Groq ditolak. Cek EXPO_PUBLIC_GROQ_API_KEY di .env.');
    if (res.status !== 429) {
      // Alasan aslinya ikut dibawa — "Groq error 400" doang bikin nggak bisa
      // diperbaiki, baik pas debug maupun pas user ngelapor.
      let sebab = '';
      try {
        sebab = JSON.parse(last)?.error?.message ?? '';
      } catch {
        sebab = last.slice(0, 200);
      }
      throw new GroqError(`Groq error ${res.status}${sebab ? `: ${sebab}` : ''}`);
    }
    // 429 → coba kunci berikutnya
  }
  if (putus && !last) throw new GroqError('Gagal nyambung ke Groq. Cek koneksi internet kamu.');
  throw new GroqError(
    last.includes('tokens per day')
      ? 'Kuota harian Groq habis. Pakai kunci lain atau tunggu besok.'
      : 'Semua kunci Groq lagi kena rate-limit. Tunggu sebentar lalu coba lagi.',
  );
}

const callOnce = async (m: Message[], signal?: AbortSignal): Promise<Partial<Draft>> =>
  ambilScript(JSON.stringify(await callJson(m, signal)));

/**
 * GENERATOR v3: satu panggilan, semua variasi sekaligus, CoT di
 * `analisis_internal` yang langsung dibuang di `ambilV3`.
 */
export async function generateV3(a: V3Args & { signal?: AbortSignal }): Promise<Draft[]> {
  if (!hasApiKey) {
    throw new GroqError('Belum ada kunci Groq. Copy .env.example jadi .env, isi kuncimu, lalu restart Expo.');
  }
  const msgs = buildV3Messages(a);
  // Retry sekali sesuai spek. Dua mode gagal yang beneran kejadian di lab:
  // (a) JSON valid tapi variasinya nggak kepakai, (b) Groq balik 400 "Failed to
  // generate JSON" — skema bersarang v3 kadang bikin json_object mode nyerah.
  for (let coba = 0; coba < 2; coba++) {
    try {
      const hasil = ambilV3(await callJson(msgs, a.signal));
      if (hasil.length) return hasil;
    } catch (e) {
      const gagalJson = e instanceof GroqError && /Failed to generate JSON/i.test(e.message);
      if (!gagalJson || coba === 1) throw e;
    }
    msgs.push({ role: 'user', content: 'Balas ulang. JSON valid saja, sesuai skema, tanpa teks lain.' });
  }
  throw new GroqError('Groq balikin script yang nggak lengkap.');
}

/** TAHAP 1: sekali per batch, hasilnya dipakai semua variasi. */
export async function analyzeProduct(
  produk: string,
  kategori: string,
  notes: string,
  signal?: AbortSignal,
): Promise<Paham> {
  const raw = await callJson(buildAnalyzeMessages(produk, kategori, notes), signal);
  return parsePaham(raw, kategori);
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
}: GenerateArgs): Promise<{ scripts: Draft[]; gagal?: string; paham?: Paham }> {
  if (!hasApiKey) {
    throw new GroqError('Belum ada kunci Groq. Copy .env.example jadi .env, isi kuncimu, lalu restart Expo.');
  }
  const slots = premisBuat(kategori, variasi);
  if (!slots.length) throw new GroqError('Nggak ada premis buat kategori ini.');
  const ctas = ctaBuat(slots.length);

  // TAHAP 1 sekali di depan. Kalau gagal, generate tetep jalan tanpa grounding —
  // rugi kualitas, tapi jangan sampai satu panggilan tambahan bikin fitur mati.
  let paham: Paham | undefined = pahamAwal;
  let grounding: string | undefined;
  if (!tanpaGrounding) {
    try {
      paham = paham ?? (await analyzeProduct(produk, kategori, notes, signal));
      grounding = groundingBlock(paham, bersihJawaban(jawaban ?? []));
    } catch (e) {
      if (signal?.aborted) throw e;
    }
  }

  const hasil: Draft[] = [];
  for (let i = 0; i < slots.length; i++) {
    onProgress?.(i, slots.length);
    try {
      const msgs = buildMessages({
        produk,
        kategori,
        notes,
        durasi,
        gaya,
        slot: slots[i],
        sebelumnya: hasil,
        ctaGaya: ctas[i],
        grounding,
      });
      // Sekali ulang kalau field kosong ATAU register-nya ketahuan nulis.
      // Percobaan kedua nggak nolak apa-apa: yang kena tetep dipakai (lihat
      // catatan di kataRobot) — biar satu kata nggak bikin generate gagal.
      for (let coba = 0; coba < 2; coba++) {
        const draft = await callOnce(msgs, signal);
        if (!isValid(draft)) {
          if (coba === 1) throw new GroqError('Groq balikin script yang nggak lengkap.');
          continue;
        }
        const kena = kataRobot(draft, gaya);
        if (!kena.length || coba === 1) {
          hasil.push(draft);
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
      const pesan = e instanceof GroqError ? e.message : 'Gagal generate.';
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
