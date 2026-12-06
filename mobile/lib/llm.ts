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
import { putusKoneksi } from './pesanGagal';
import { BATAS_ISIAN, periksaJawaban, susunPesan, type Permintaan, type PermintaanScript } from './permintaanAI';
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
 * Token sesi buat server. Akun beneran udah punya sesi. Tamu ("Lewati") nggak,
 * jadi dibikinin sesi ANONIM — cuma buat ngenalin dia ke server AI (jatahnya
 * dihitung per orang). Script tamu tetap di HP: sync.ts cuma jalan buat
 * `user.local === false`, dan loadAuth nggak nganggep sesi tanpa email sebagai
 * akun.
 *
 * `require` di dalam fungsi, bukan import di atas: supabase.ts narik React
 * Native, dan skrip lab di Node ikut import file ini. Metro tetap membundel
 * modulnya; Node cuma nyentuhnya kalau jalur server kepanggil — dan lab nggak
 * pernah lewat sini.
 */
let masukTamu: Promise<string> | null = null;
async function tokenSesi(): Promise<string> {
  const { supabase } = require('./supabase') as typeof import('./supabase');
  if (!supabase) throw new LlmError(TIDAK_TERSEDIA);
  const { data } = await supabase.auth.getSession();
  if (data.session) return data.session.access_token;
  // Ditahan satu janji: generator nembak beberapa panggilan barengan, dan
  // tanpa ini tamu yang baru pertama kali pakai AI dibikinin beberapa akun anonim.
  masukTamu ??= (async () => {
    try {
      const { data: d, error } = await supabase.auth.signInAnonymously().catch((e: unknown) => ({
        data: { session: null },
        error: e,
      }));
      // Offline = sesi tamu gagal dibikin. Itu masalah koneksi, bukan "butuh
      // akun" — tamu yang sama tadi bisa pakai AI.
      if (putusKoneksi(error)) throw new LlmError('Gagal nyambung ke server AI. Cek koneksi internet kamu.');
      if (error || !d.session) {
        throw new LlmError('Bikin pakai AI butuh akun dulu. Masuk atau daftar, gratis kok.');
      }
      return d.session.access_token;
    } finally {
      masukTamu = null;
    }
  })();
  return masukTamu;
}

/** Jalur app: Edge Function `llm`. Balikin isi jawaban model (string JSON). */
async function lewatServer(permintaan: Permintaan, signal?: AbortSignal): Promise<string> {
  if (!SUPABASE.url || !SUPABASE.anonKey) throw new LlmError(TIDAK_TERSEDIA);
  const token = await tokenSesi();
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
    case 'unauthorized':
      throw new LlmError('Sesi kamu udah habis. Keluar terus masuk lagi ya.');
    case 'bentuk':
      throw new LlmError('Isiannya nggak bisa dikirim ke AI. Cek lagi produk dan catatannya, lalu coba lagi.');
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
            temperature: LAB.temperature,
            response_format: { type: 'json_object' },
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

  // Ditaruh per indeks slot, bukan di-push: gelombang 2 selesai nggak berurutan,
  // dan urutan kartu hasil harus tetap ikut urutan slot, bukan siapa yang duluan
  // mendarat — kalau nggak, dua kali generate yang sama keluar urutannya beda.
  const out: (Draft | undefined)[] = new Array(slots.length).fill(undefined);
  let done = 0;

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
      sebelumnya: sebelumnya.map((x) => ({ hook: pendek(x.hook), reveal: pendek(x.reveal), cta: pendek(x.cta) })),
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
      // Teks koreksinya disusun server (pesanKoreksi); app cuma ngirim katanya.
      if (minta.koreksi.length < BATAS_ISIAN.koreksi) minta.koreksi = [...minta.koreksi, kena.slice(0, BATAS_ISIAN.kataPerKoreksi)];
    }
    throw new LlmError('Script yang ditulis AI kepotong. Coba lagi, ya.');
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
      e instanceof LlmError ? e.message : 'Sisanya bisa kamu coba lagi.'
    }`,
  };
}
