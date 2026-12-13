// Jembatan ke OpenAI. Kunci OpenAI CUMA ada di sini (secret OPENAI_API_KEY),
// nggak pernah di app — apa pun yang diawali EXPO_PUBLIC_ ikut ke-bundle dan
// bisa dibongkar dari file .ipa siapa aja yang install.
//
// Yang ditentuin server, bukan app: model, suhu, batas token keluaran, jatah
// harian, DAN prompt-nya. App cuma ngirim isian form (produk, kategori,
// catatan, gaya, ...) — lihat _shared/ai/permintaanAI.ts. Dulu app ngirim
// `messages` mentah, jadi siapa pun yang punya sesi bisa nyuruh model apa aja
// atas biaya kita (terbukti 2026-12-06: server mau nulisin kode Python).
// Jawaban model juga dicek bentuknya dulu; yang keluar cuma kotak-kotak script.
//
// Kode prompt di _shared/ai/ itu SALINAN dari mobile/lib — ubah di sana, lalu
// `npm run sync-prompt` di mobile/, baru deploy.
//
// Siapa yang boleh: CUMA akun yang login lewat Apple/Google (audit K-1/K-4).
// Tamu anonim (signInAnonymously) dan akun yang cuma punya identitas `email`
// ditolak dengan `perlu_login` — dua-duanya bisa dibikin massal pakai anon key
// publik, dan dulu 84 tamu cukup buat ngabisin rem global semua orang.
// Akun umur < 24 jam dapet jatah kecil + rem global sendiri (jenis 'baru'),
// jadi akun yang dibikin massal nggak bisa ngabisin jatah pengguna lama.
// Lihat migrasi 0005_ai_kuota.sql + 0009_ai_kuota_per_jenis.sql.
//
// Kode error ke app (lihat mobile/lib/llm.ts): unauthorized, perlu_login,
// bentuk, kuota_user, kuota_global, server, format, openai, billing, putus,
// limit, belum_siap. Detail error OpenAI cuma ditulis ke log server, nggak
// pernah ikut ke respons (L4).
//
// verify_jwt dimatiin (deploy pakai --no-verify-jwt), alasannya sama kayak
// hapus-akun: pengecekan bawaan platform cuma ngerti kunci lama. Token dicek
// sendiri di bawah lewat auth.getUser.
import { createClient, type User } from 'npm:@supabase/supabase-js@2.111.0';
import { bacaPermintaan, jumlahScript, periksaJawaban, susunPesan, type Permintaan } from '../_shared/ai/permintaanAI.ts';
import { kunciAdmin } from '../_shared/kunci.ts';

const angka = (nama: string, bawaan: number) => {
  const n = Number(Deno.env.get(nama));
  return Number.isFinite(n) && n > 0 ? n : bawaan;
};

// Satu batch 10 variasi ≈ 1 analisa + 10 script + ulangan "kata robot" ≈ 21
// panggilan. 200 = kira-kira 10 batch gede sehari, jauh di atas pemakaian wajar.
const BATAS = {
  akun: angka('AI_BATAS_AKUN', 200),
  /** akun umur < 24 jam: cukup buat nyoba 1-2 batch, nggak cukup buat nyedot */
  baru: angka('AI_BATAS_BARU', 40),
  /** rem global akun lama (>= 24 jam) */
  global: angka('AI_BATAS_GLOBAL', 5000),
  /** rem global terpisah buat SEMUA akun baru digabung */
  globalBaru: angka('AI_BATAS_GLOBAL_BARU', 1000),
};

const SEHARI_MS = 24 * 60 * 60 * 1000;

// deno-lint-ignore no-explicit-any
type Admin = ReturnType<typeof createClient<any>>;
type Kuota = { pakai: number; batas: number; reset: string };

/**
 * Jatah AI user hari ini, buat bar "Jatah AI" di app. Hari = tanggal UTC, sama
 * kayak `current_date` di pakai_ai (DB jalan di UTC) — reset jam 00.00 UTC.
 */
async function bacaKuota(admin: Admin, uid: string, batas: number): Promise<Kuota> {
  const kini = new Date();
  const hari = kini.toISOString().slice(0, 10);
  const besok = new Date(Date.UTC(kini.getUTCFullYear(), kini.getUTCMonth(), kini.getUTCDate() + 1));
  const { data } = await admin.from('ai_kuota').select('jumlah').eq('user_id', uid).eq('hari', hari).maybeSingle();
  const jumlah = Number((data as { jumlah?: number } | null)?.jumlah ?? 0);
  return { pakai: Math.min(batas, Math.max(0, jumlah)), batas, reset: besok.toISOString() };
}

/** Provider login yang boleh pakai AI. Default apple + google (bukan email, bukan anonim). */
const PROVIDER_BOLEH = new Set(
  (Deno.env.get('AI_PROVIDER_BOLEH') || 'apple,google')
    .split(',')
    .map((p) => p.trim().toLowerCase())
    .filter(Boolean),
);

/** Semua provider yang nempel di user: app_metadata + identities. */
function providerUser(u: User): string[] {
  const out = new Set<string>();
  const am = (u.app_metadata ?? {}) as Record<string, unknown>;
  if (typeof am.provider === 'string') out.add(am.provider.toLowerCase());
  if (Array.isArray(am.providers)) for (const p of am.providers) if (typeof p === 'string') out.add(p.toLowerCase());
  for (const i of u.identities ?? []) if (typeof i?.provider === 'string') out.add(i.provider.toLowerCase());
  return [...out];
}

/** Boleh pakai AI? Tamu & akun yang cuma punya identitas email/anonim: nggak. */
function bolehPakaiAI(u: User): boolean {
  if (u.is_anonymous) return false;
  return providerUser(u).some((p) => PROVIDER_BOLEH.has(p));
}

/** 'baru' kalau akunnya dibikin < 24 jam lalu (atau umurnya nggak kebaca). */
function jenisAkun(u: User): 'akun' | 'baru' {
  const lahir = Date.parse(u.created_at ?? '');
  return Number.isFinite(lahir) && Date.now() - lahir >= SEHARI_MS ? 'akun' : 'baru';
}

const OPENAI = {
  baseUrl: (Deno.env.get('OPENAI_BASE_URL') || 'https://api.openai.com/v1').replace(/\/+$/, ''),
  keys: (Deno.env.get('OPENAI_API_KEY') ?? '')
    .split(',')
    .map((k) => k.trim())
    .filter(Boolean),
  model: Deno.env.get('OPENAI_MODEL') || 'gpt-5.4-mini',
  temperature: angka('OPENAI_TEMPERATURE', 1),
  /**
   * Model "mikir dulu" (gpt-5.x, o-series): seberapa lama mikirnya. 'low' cukup
   * buat nulis script (diuji 2026-12-13) dan jauh lebih murah dari bawaan.
   * Model ini nolak `temperature` selain 1, jadi suhu nggak dikirim ke mereka.
   */
  reasoning: Deno.env.get('OPENAI_REASONING') || 'low',
  // Batas token keluaran PER SCRIPT (±300 token tulisan + token mikir); tugas
  // 'batch' dapet kelipatannya. Yang ditagih cuma yang beneran ditulis.
  maxTokens: angka('OPENAI_MAX_TOKENS', 2500),
  timeoutMs: angka('OPENAI_TIMEOUT_MS', 60_000),
};

/** Badan permintaan maksimal segini. Isian form + hasil analisa jauh di bawahnya. */
const MAKS_BADAN = 32_000;

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const json = (body: unknown, status = 200, extra: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', ...CORS, ...extra },
  });

type Pesan = { role: string; content: string };

/** Satu kunci, dengan batas waktu sendiri. */
const modelNalar = /^(gpt-5|o\d)/i.test(OPENAI.model);

async function tembak(key: string, messages: Pesan[], kali: number) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), OPENAI.timeoutMs);
  try {
    return await fetch(`${OPENAI.baseUrl}/chat/completions`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: OPENAI.model,
        messages,
        max_completion_tokens: OPENAI.maxTokens * kali,
        response_format: { type: 'json_object' },
        ...(modelNalar ? { reasoning_effort: OPENAI.reasoning } : { temperature: OPENAI.temperature }),
      }),
      signal: ctrl.signal,
    });
  } finally {
    clearTimeout(timer);
  }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json({ error: 'method' }, 405);
  if (!OPENAI.keys.length) return json({ error: 'belum_siap' }, 503);

  const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
  if (!token) return json({ error: 'unauthorized' }, 401);

  const admin = createClient(Deno.env.get('SUPABASE_URL')!, kunciAdmin(), {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data, error } = await admin.auth.getUser(token);
  if (error || !data.user) return json({ error: 'unauthorized' }, 401);
  // Gerbang K-1/K-4: dicek SEBELUM baca isian & sebelum makan jatah.
  if (!bolehPakaiAI(data.user)) return json({ error: 'perlu_login' }, 403);

  // Isian dicek ketat — ini satu-satunya input dari luar. `messages` mentah
  // (app versi lama / orang iseng) ditolak di sini, sebelum makan jatah.
  const jenis = jenisAkun(data.user);
  const batasUser = jenis === 'baru' ? BATAS.baru : BATAS.akun;

  let permintaan: Permintaan | null = null;
  try {
    const mentah = await req.text();
    const isi = mentah.length <= MAKS_BADAN ? JSON.parse(mentah) : null;
    // Cuma ngintip sisa jatah (bar "Jatah AI" di app): nggak makan jatah, nggak ke OpenAI.
    if (isi && typeof isi === 'object' && (isi as { tugas?: unknown }).tugas === 'kuota') {
      return json({ kuota: await bacaKuota(admin, data.user.id, batasUser) });
    }
    if (isi) permintaan = bacaPermintaan(isi);
  } catch {
    // jatuh ke 'bentuk'
  }
  if (!permintaan) return json({ error: 'bentuk' }, 400);
  let messages: Pesan[];
  try {
    messages = susunPesan(permintaan);
  } catch (e) {
    console.error('susunPesan', e instanceof Error ? e.message : e);
    return json({ error: 'bentuk' }, 400);
  }

  // Jatah dicek SEBELUM OpenAI dipanggil — yang dihitung itu percobaan, jadi
  // permintaan yang ditolak OpenAI pun tetap makan jatah. Sengaja: kalau nggak,
  // permintaan yang sengaja dibikin gagal bisa dipakai buat nembak gratis.
  // Jatah dihitung PER SCRIPT, bukan per panggilan: tugas 'batch' (2-3 script
  // sekali jalan) makan jatah sebanyak script-nya. Analisa produk = 1.
  const kali = jumlahScript(permintaan);
  for (let k = 0; k < kali; k++) {
    const { data: status, error: errKuota } = await admin.rpc('pakai_ai', {
      uid: data.user.id,
      jenis_akun: jenis,
      batas: batasUser,
      batas_global: jenis === 'baru' ? BATAS.globalBaru : BATAS.global,
    });
    if (errKuota) {
      console.error('pakai_ai', errKuota.message);
      return json({ error: 'server' }, 500);
    }
    // `tamu` tetap dikirim (selalu false sekarang) biar app lama nggak salah baca.
    if (status === 'user') {
      return json(
        { error: 'kuota_user', tamu: false, akunBaru: jenis === 'baru', kuota: await bacaKuota(admin, data.user.id, batasUser) },
        429,
      );
    }
    if (status === 'global') return json({ error: 'kuota_global' }, 503);
    if (status !== 'ok') {
      console.error('pakai_ai status aneh', status);
      return json({ error: 'server' }, 500);
    }
  }

  // Sesekali, bukan tiap panggilan: nyapu baris lama nggak perlu tiap detik.
  if (Math.random() < 0.01) admin.rpc('sapu_ai').then(() => {}, () => {});

  // Kunci dirotasi kalau kena rate-limit; error lain langsung dibalikin.
  let retryAfter = 0;
  let putus = false;
  let kuotaOpenAI = false;
  for (const key of OPENAI.keys) {
    let res: Response;
    try {
      res = await tembak(key, messages, kali);
    } catch {
      putus = true;
      continue;
    }
    if (res.ok) {
      // Jawaban rusak (bukan JSON, bentuk aneh) = 'format', bukan exception
      // yang jadi 500 tanpa header CORS (SE-19 / F2).
      try {
        const isi = (await res.json())?.choices?.[0]?.message?.content;
        if (typeof isi !== 'string') return json({ error: 'format' }, 502);
        // Sisa jatah ikut dibalikin: app nampilin peringatan "jatah mau habis".
        // App lama cuma baca `content`, field tambahan ini nggak ganggu.
        const kuota = await bacaKuota(admin, data.user.id, batasUser).catch(() => undefined);
        return json({ content: periksaJawaban(permintaan, isi), kuota });
      } catch (e) {
        console.error('openai jawaban rusak', e instanceof Error ? e.message : e);
        return json({ error: 'format' }, 502);
      }
    }
    const teks = await res.text().catch(() => '');
    if (res.status === 429) {
      if (/insufficient_quota|exceeded your current quota/i.test(teks)) kuotaOpenAI = true;
      const h = Number(res.headers.get('retry-after'));
      if (Number.isFinite(h) && h > 0) retryAfter = Math.max(retryAfter, h);
      continue;
    }
    // Detail OpenAI CUMA ke log server (L4). Ke app: kode opak.
    let sebab = '';
    try {
      sebab = String(JSON.parse(teks)?.error?.message ?? '');
    } catch {
      sebab = teks.slice(0, 200);
    }
    console.error('openai', res.status, sebab.slice(0, 500));
    return json({ error: 'openai' }, 502);
  }

  if (kuotaOpenAI) {
    console.error('openai: kuota/billing habis');
    return json({ error: 'billing' }, 503);
  }
  if (putus && !retryAfter) return json({ error: 'putus' }, 504);
  return json(
    { error: 'limit', retryAfter },
    429,
    retryAfter ? { 'Retry-After': String(Math.ceil(retryAfter)) } : {},
  );
});
