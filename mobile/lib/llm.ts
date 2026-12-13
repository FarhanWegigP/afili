/**
 * Panggil AI. Dua jalur, satu bentuk jawaban:
 *   - App: lewat Edge Function `llm` (supabase/functions/llm). Kunci OpenAI,
 *     model, suhu, jatah harian, DAN prompt-nya semuanya di server — app cuma
 *     kirim isian form (lihat permintaanAI.ts) plus token sesi.
 *   - Skrip lab di terminal: langsung ke OpenAI pakai OPENAI_API_KEY (lihat
 *     LAB di config.ts), karena di Node nggak ada sesi Supabase.
 *
 * Angka sisi HP (timeout, ulangan, paralel) datang dari .env lewat config.ts.
 * Ganti provider = ganti Edge Function-nya; sisanya provider-agnostik.
 */
import { parsePaham, type Paham } from './analyze';
import { parseCaption } from './caption';
import { aiTersedia, LAB, LLM, SUPABASE } from './config';
import { catatKuota } from './kuotaAI';
import { PESAN_PERLU_LOGIN, PESAN_SESI_HABIS } from './pesanGagal';
import {
  bagiKelompok,
  BATAS_ISIAN,
  periksaJawaban,
  susunPesan,
  type Permintaan,
  type PermintaanBatch,
  type PermintaanScript,
} from './permintaanAI';
import { ambilScript, CTA_GAYA, ctaBuat, isValid, kataRobot, premisBuat, type Draft, type Message } from './prompt';
import { ambilV3, buildV3Messages, type V3Args } from './promptV3';

export { aiTersedia };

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
    /**
     * `perlu_login` = AI butuh akun Apple/Google; layar nawarin masuk.
     * `bentuk` = server nolak isian (mis. server lama belum kenal tugas 'batch').
     */
    readonly kode?: 'perlu_login' | 'bentuk',
  ) {
    super(message);
  }
}

/** Error ini artinya "masuk dulu", bukan "gagal"? Dipakai layar buat nampilin tombol masuk. */
export const perluLogin = (e: unknown) => e instanceof LlmError && e.kode === 'perlu_login';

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
async function kirim(url: string, init: RequestInit, signal?: AbortSignal) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), LLM.timeoutMs);
  const relay = () => ctrl.abort();
  signal?.addEventListener('abort', relay);
  try {
    return await fetch(url, { ...init, signal: ctrl.signal });
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', relay);
  }
}

/** Detik yang diminta lewat header retry-after, kalau dikasih tau. */
const retryAfter = (res: Response) => {
  const h = Number(res.headers.get('retry-after'));
  return Number.isFinite(h) && h > 0 ? Math.min(60_000, h * 1000) : 0;
};

const TIDAK_TERSEDIA = 'Bikin pakai AI lagi nggak tersedia. Coba lagi nanti, atau pakai Tulis sendiri.';

/**
 * Token sesi buat server. AI WAJIB akun (Apple/Google) — K-1/K-4: sesi anonim
 * gratis tanpa batas bikin jatah AI global habis dimakan akun buangan.
 * Tamu ("Lewati") atau sesi yang ilang = `perlu_login`, layar nawarin masuk.
 * Sesi anonim sisa versi lama juga ditolak di sini (server pun nolak).
 *
 * Dulu tamu dibikinin sesi ANONIM di sini, dan itu juga yang bikin sesi akun
 * bisa ketimpa diam-diam (K-5). Sekarang nggak pernah bikin sesi apa pun.
 *
 * `require` di dalam fungsi, bukan import di atas: supabase.ts narik React
 * Native, dan skrip lab di Node ikut import file ini. Metro tetap membundel
 * modulnya; Node cuma nyentuhnya kalau jalur server kepanggil — dan lab nggak
 * pernah lewat sini.
 */
async function tokenSesi(): Promise<{ token: string; uid: string }> {
  const { supabase } = require('./supabase') as typeof import('./supabase');
  if (!supabase) throw new LlmError(TIDAK_TERSEDIA);
  const { data } = await supabase.auth.getSession();
  const s = data.session;
  if (!s || s.user.is_anonymous) throw new LlmError(PESAN_PERLU_LOGIN, false, 0, 'perlu_login');
  return { token: s.access_token, uid: s.user.id };
}

/** Jalur app: Edge Function `llm`. Balikin isi jawaban model (string JSON). */
async function lewatServer(permintaan: Permintaan, signal?: AbortSignal): Promise<string> {
  if (!SUPABASE.url || !SUPABASE.anonKey) throw new LlmError(TIDAK_TERSEDIA);
  const { token, uid } = await tokenSesi();
  let res: Response;
  try {
    res = await kirim(
      `${SUPABASE.url}/functions/v1/llm`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          apikey: SUPABASE.anonKey,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(permintaan),
      },
      signal,
    );
  } catch (e) {
    if (signal?.aborted) throw e;
    throw new LlmError('Gagal nyambung ke server AI. Cek koneksi internet kamu.');
  }

  const body = (await res.json().catch(() => null)) as Record<string, unknown> | null;
  // Sisa jatah ikut tiap jawaban (sukses maupun "jatah habis") — buat bar Jatah AI.
  if (body?.kuota) catatKuota(uid, body.kuota);
  if (res.ok && typeof body?.content === 'string') return body.content;

  // Kode error dari supabase/functions/llm/index.ts.
  switch (body?.error) {
    case 'limit':
      throw new LlmError(
        'AI-nya lagi rame. Tunggu sebentar lalu coba lagi.',
        true,
        Math.max(retryAfter(res), Math.min(60_000, Number(body.retryAfter) * 1000 || 0)),
      );
    case 'kuota_user':
      throw new LlmError(
        body.tamu
          ? 'Jatah AI harian buat tamu udah habis. Daftar akun gratis buat jatah lebih banyak, atau coba lagi besok.'
          : 'Jatah AI kamu hari ini udah habis. Coba lagi besok ya.',
      );
    case 'perlu_login':
      // Server nolak sesi anonim & akun email-only: AI cuma buat Apple/Google.
      throw new LlmError(PESAN_PERLU_LOGIN, false, 0, 'perlu_login');
    case 'unauthorized':
      throw new LlmError(PESAN_SESI_HABIS, false, 0, 'perlu_login');
    case 'bentuk':
      throw new LlmError('Isiannya nggak bisa dikirim ke AI. Cek lagi produk dan catatannya, lalu coba lagi.', false, 0, 'bentuk');
    case 'putus':
      throw new LlmError('Server AI lagi lambat. Coba lagi sebentar lagi.');
    case 'openai':
      // Alasan asli ikut dibawa — generateV3 juga nyari "Failed to generate
      // JSON" di sini buat mutusin perlu ulang atau nggak.
      // Kode & sebab mentah cuma buat log — user dapet kalimat yang bisa ditindaklanjuti.
      console.warn('llm', body.status ?? res.status, body.sebab);
      throw new LlmError('Script belum jadi. Coba lagi sebentar, atau pakai Tulis sendiri.');
    case 'kuota_global':
    case 'billing':
    case 'belum_siap':
      throw new LlmError(TIDAK_TERSEDIA);
    default:
      console.warn('llm http', res.status);
      throw new LlmError('Script belum jadi. Coba lagi sebentar, atau pakai Tulis sendiri.');
  }
}

/**
 * Ngintip sisa jatah AI hari ini (nggak makan jatah, nggak ke OpenAI). Hasilnya
 * masuk ke kuotaAI.ts; layar baca lewat useKuotaAI. Gagal = diam aja, bar-nya
 * nampilin "belum bisa dicek" — ini info, bukan fitur yang boleh bikin error.
 */
export async function muatKuota(signal?: AbortSignal): Promise<boolean> {
  if (!SUPABASE.url || !SUPABASE.anonKey) return false;
  try {
    const { token, uid } = await tokenSesi();
    const res = await kirim(
      `${SUPABASE.url}/functions/v1/llm`,
      {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, apikey: SUPABASE.anonKey, 'Content-Type': 'application/json' },
        body: JSON.stringify({ tugas: 'kuota' }),
      },
      signal,
    );
    const body = (await res.json().catch(() => null)) as Record<string, unknown> | null;
    if (!res.ok || !body?.kuota) return false;
    catatKuota(uid, body.kuota);
    return true;
  } catch {
    return false;
  }
}

/** Jalur lab: langsung ke OpenAI, kunci dirotasi kalau kena 429. */
async function langsung(messages: Message[], signal?: AbortSignal): Promise<string> {
  let last = '';
  let putus = false;
  let saran = 0;
  for (const key of LAB.keys) {
    let res: Response;
    try {
      res = await kirim(
        `${LAB.baseUrl}/chat/completions`,
        {
          method: 'POST',
          headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            model: LAB.model,
            messages,
            response_format: { type: 'json_object' },
            // Model "mikir dulu" (gpt-5.x / o-series) nolak suhu selain 1 — samain server.
            ...(/^(gpt-5|o\d)/i.test(LAB.model) ? { reasoning_effort: LAB.reasoning } : { temperature: LAB.temperature }),
          }),
        },
        signal,
      );
    } catch (e) {
      if (signal?.aborted) throw e;
      // Timeout / jaringan putus: kunci berikutnya masih layak dicoba.
      putus = true;
      continue;
    }

    if (res.ok) {
      const isi = (await res.json())?.choices?.[0]?.message?.content;
      if (typeof isi !== 'string') throw new LlmError('Jawaban OpenAI nggak sesuai format.');
      return isi;
    }

    last = await res.text().catch(() => '');
    if (res.status === 401) {
      throw new LlmError('Kunci OpenAI ditolak. Cek OPENAI_API_KEY di mobile/.env.');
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
 * `Permintaan` = jalur normal (app lewat server, lab langsung tapi disusun &
 * dicek pakai kode yang sama kayak server). `Message[]` mentah cuma buat lab
 * (generator v3) — server udah nggak nerima prompt dari luar.
 */
type Kiriman = Permintaan | Message[];

async function sekaliJalan(k: Kiriman, signal?: AbortSignal): Promise<{ data: unknown }> {
  let isi: string;
  if (Array.isArray(k)) {
    if (!LAB.keys.length) throw new LlmError(TIDAK_TERSEDIA);
    isi = await langsung(k, signal);
  } else {
    isi = LAB.keys.length ? periksaJawaban(k, await langsung(susunPesan(k), signal)) : await lewatServer(k, signal);
  }
  try {
    return { data: JSON.parse(isi) };
  } catch {
    throw new LlmError('Script belum jadi. Coba lagi sebentar, atau pakai Tulis sendiri.');
  }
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
async function callJson(k: Kiriman, signal?: AbortSignal): Promise<unknown> {
  for (let ke = 0; ; ke++) {
    try {
      return (await sekaliJalan(k, signal)).data;
    } catch (e) {
      if (!(e instanceof LlmError) || !e.limit || ke >= LLM.tungguLimit || signal?.aborted) throw e;
      const naik = Math.min(30_000, 2 ** ke * 2_000);
      await tidur(Math.max(e.tungguMs, naik) + Math.random() * 1_000, signal);
    }
  }
}

const pendek = (t: string | undefined) => String(t ?? '').slice(0, BATAS_ISIAN.sebelumnya);

const callOnce = async (p: PermintaanScript, signal?: AbortSignal): Promise<Partial<Draft>> =>
  ambilScript(JSON.stringify(await callJson(p, signal)));

/**
 * GENERATOR v3: satu panggilan, semua variasi sekaligus, CoT di
 * `analisis_internal` yang langsung dibuang di `ambilV3`.
 */
export async function generateV3(a: V3Args & { signal?: AbortSignal }): Promise<Draft[]> {
  if (!aiTersedia) throw new LlmError(TIDAK_TERSEDIA);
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
  throw new LlmError('Script yang ditulis AI kepotong. Coba lagi, ya.');
}

/** TAHAP 1: sekali per batch, hasilnya dipakai semua variasi. */
export async function analyzeProduct(
  produk: string,
  kategori: string,
  notes: string,
  signal?: AbortSignal,
): Promise<Paham> {
  return parsePaham(await callJson({ tugas: 'analisis', produk, kategori, notes }, signal), kategori);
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
};

/**
 * Script dibikin per KELOMPOK 2-3 script sekali panggilan (tugas 'batch'),
 * dibagi serata mungkin lewat `bagiKelompok`: 4 -> 2+2, 5 -> 3+2, 10 -> 3+3+2+2.
 * Diuji 2026-12-13 (gpt-5.4-mini): biaya per script ±50% lebih murah dari
 * satu-satu, fakta tetap nempel ke catatan. Lebih dari 3 sekaligus nggak
 * dipakai: script belakang makin malas dan makin sering ngarang.
 *
 * DUA GELOMBANG: kelompok #1 sendirian, sisanya barengan.
 * 1. Waktu. Berurutan penuh bikin user nunggu lama; dua gelombang = ~2 x 5 detik.
 * 2. Biaya. System prompt baru masuk cache OpenAI SETELAH satu panggilan
 *    selesai. Kelompok 1 yang manasin cachenya buat gelombang 2.
 * 3. Mutu. Gelombang 2 dikasih hasil kelompok #1 sebagai "jangan ngulang ini";
 *    di dalam satu kelompok, modelnya sendiri yang ngejaga biar beda.
 *
 * Script yang rusak / kena kata robot diulang SENDIRIAN (tugas 'script'), jadi
 * yang udah bagus nggak ikut dibayar ulang.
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
}: GenerateArgs): Promise<{ scripts: Draft[]; gagal?: string; paham?: Paham }> {
  if (!aiTersedia) throw new LlmError(TIDAK_TERSEDIA);
  const slots = premisBuat(kategori, variasi);
  if (!slots.length) throw new LlmError('Kategori ini belum bisa dibikinin pakai AI. Coba kategori lain.');
  const ctas = ctaBuat(slots.length);

  // TAHAP 1 sekali di depan. Kalau gagal, generate tetep jalan tanpa grounding —
  // rugi kualitas, tapi jangan sampai satu panggilan tambahan bikin fitur mati.
  let paham: Paham | undefined = pahamAwal;
  let grounding: Paham | undefined;
  if (!tanpaGrounding) {
    try {
      paham = paham ?? (await analyzeProduct(produk, kategori, notes, signal));
      grounding = paham;
    } catch (e) {
      if (signal?.aborted) throw e;
    }
  }

  // Ditaruh per indeks slot, bukan di-push: kelompok selesai nggak berurutan,
  // dan urutan kartu hasil harus tetap ikut urutan slot, bukan siapa yang duluan
  // mendarat — kalau nggak, dua kali generate yang sama keluar urutannya beda.
  const out: (Draft | undefined)[] = new Array(slots.length).fill(undefined);
  let done = 0;
  const ringkas = (x: Draft) => ({ hook: pendek(x.hook), reveal: pendek(x.reveal), cta: pendek(x.cta) });

  /** Script jadi: rapikan, taruh di slotnya, kabarin layar. */
  const pasang = (i: number, draft: Draft) => {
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
  };

  /** SATU script per panggilan. Dipakai buat kelompok isi 1 & buat ngulang yang gagal di kelompok. */
  const satu = async (i: number, sebelumnya: Draft[]) => {
    const minta: PermintaanScript = {
      tugas: 'script',
      produk,
      kategori,
      notes,
      durasi,
      gaya,
      premis: slots[i][1],
      cta: Math.max(0, CTA_GAYA.indexOf(ctas[i])),
      // Dipotong di sini, bukan ditolak server: ini teks buatan model, bukan user.
      sebelumnya: sebelumnya.slice(0, BATAS_ISIAN.sebelumnyaScript).map(ringkas),
      paham: grounding,
      koreksi: [],
    };
    // Sekali ulang kalau field kosong ATAU register-nya ketahuan nulis.
    // Percobaan terakhir nggak nolak apa-apa: yang kena tetep dipakai (lihat
    // catatan di kataRobot) — biar satu kata nggak bikin generate gagal.
    for (let coba = 0; coba < LLM.maxRetry; coba++) {
      const akhir = coba === LLM.maxRetry - 1;
      const draft = await callOnce(minta, signal);
      if (!isValid(draft)) {
        if (akhir) break;
        continue;
      }
      const kena = kataRobot(draft, gaya);
      if (!kena.length || akhir) return pasang(i, draft);
      // Teks koreksinya disusun server (pesanKoreksi); app cuma ngirim katanya.
      if (minta.koreksi.length < BATAS_ISIAN.koreksi) minta.koreksi = [...minta.koreksi, kena.slice(0, BATAS_ISIAN.kataPerKoreksi)];
    }
    throw new LlmError('Script yang ditulis AI kepotong. Coba lagi, ya.');
  };

  /**
   * 2-3 script SEKALI panggilan (tugas 'batch'). Script yang rusak atau kena
   * kata robot diulang SENDIRIAN lewat `satu` — bukan sekelompok, biar yang
   * udah bagus nggak ikut dibayar ulang. Server lama yang belum kenal 'batch'
   * (kode `bentuk`) = semua slot kelompok ini jatuh ke jalur satu-satu.
   */
  const kelompok = async (mulai: number, isi: number, sebelumnya: Draft[]) => {
    const idx = Array.from({ length: isi }, (_, k) => mulai + k);
    if (isi === 1) return satu(mulai, sebelumnya);
    const minta: PermintaanBatch = {
      tugas: 'batch',
      produk,
      kategori,
      notes,
      durasi,
      gaya,
      slot: idx.map((i) => ({ premis: slots[i][1], cta: Math.max(0, CTA_GAYA.indexOf(ctas[i])) })),
      sebelumnya: sebelumnya.slice(0, BATAS_ISIAN.sebelumnyaBatch).map(ringkas),
      paham: grounding,
    };
    let daftar: unknown[] = [];
    try {
      const data = (await callJson(minta, signal)) as { scripts?: unknown };
      if (Array.isArray(data?.scripts)) daftar = data.scripts;
    } catch (e) {
      if (!(e instanceof LlmError) || e.kode !== 'bentuk') throw e;
    }
    const ulang: number[] = [];
    idx.forEach((i, k) => {
      const draft = ambilScript(JSON.stringify(daftar[k] ?? {}));
      if (isValid(draft) && !kataRobot(draft, gaya).length) pasang(i, draft);
      else ulang.push(i);
    });
    const contoh = sebelumnya.length ? sebelumnya : idx.map((i) => out[i]).filter((d): d is Draft => !!d);
    const hasil = await Promise.allSettled(ulang.map((i) => satu(i, contoh)));
    const gagal = hasil.find((r) => r.status === 'rejected');
    if (gagal) throw (gagal as PromiseRejectedResult).reason;
  };

  onProgress?.(0, slots.length);
  const ukuran = bagiKelompok(slots.length);
  const awal = ukuran.map((_, k) => ukuran.slice(0, k).reduce((a, b) => a + b, 0));

  // Kelompok 1 sendirian dulu: dia yang manasin cache OpenAI & jadi contoh
  // "jangan ngulang ini". Gagal TOTAL (nol script) = error; gagal sebagian =
  // yang jadi tetap dipakai.
  const meleset: unknown[] = [];
  try {
    await kelompok(0, ukuran[0], []);
  } catch (e) {
    if (!out.some(Boolean)) throw e;
    meleset.push(e);
  }
  const contoh = out.filter((d): d is Draft => !!d);

  // Sisanya barengan, tapi `LLM.paralel` panggilan sekali angkut — nembak semua
  // sekaligus itu yang bikin 429 (token PER MENIT). Rem ini bikin batch gede
  // selesai pelan-pelan, bukan gagal setengah jalan.
  for (let k = 1; k < ukuran.length; k += LLM.paralel) {
    const angkut = ukuran.slice(k, k + LLM.paralel).map((isi, j) => kelompok(awal[k + j], isi, contoh));
    const hasil = await Promise.allSettled(angkut);
    if (signal?.aborted) throw new LlmError('Dibatalin.');
    for (const r of hasil) if (r.status === 'rejected') meleset.push(r.reason);
  }

  const scripts = out.filter((d): d is Draft => !!d);
  if (!meleset.length && scripts.length === slots.length) return { scripts, paham };
  // Rate-limit sering kena di tengah batch. Yang udah jadi jangan dibuang.
  const e = meleset[0];
  return {
    scripts,
    paham,
    gagal: `Baru ${scripts.length} dari ${slots.length} script yang jadi. ${
      e instanceof LlmError ? e.message : 'Sisanya bisa kamu coba lagi.'
    }`,
  };
}
