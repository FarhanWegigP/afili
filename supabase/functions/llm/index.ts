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
// Siapa yang boleh: semua yang punya sesi Supabase — akun beneran ATAU tamu
// (sesi anonim, dibikin otomatis waktu tamu pertama kali pakai AI). Jatahnya
// beda; lihat BATAS di bawah dan migrasi 0005_ai_kuota.sql.
//
// verify_jwt dimatiin (deploy pakai --no-verify-jwt), alasannya sama kayak
// hapus-akun: pengecekan bawaan platform cuma ngerti kunci lama. Token dicek
// sendiri di bawah lewat auth.getUser.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { bacaPermintaan, periksaJawaban, susunPesan, type Permintaan } from '../_shared/ai/permintaanAI.ts';

const kunciAdmin = () => {
  const baru = Deno.env.get('SUPABASE_SECRET_KEYS');
  if (baru) {
    try {
      const k = JSON.parse(baru)?.default;
      if (k) return k as string;
    } catch {
      // jatuh ke kunci lama
    }
  }
  return Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
};

const angka = (nama: string, bawaan: number) => {
  const n = Number(Deno.env.get(nama));
  return Number.isFinite(n) && n > 0 ? n : bawaan;
};

// Satu batch 10 variasi ≈ 1 analisa + 10 script + ulangan "kata robot" ≈ 21
// panggilan. 200 = kira-kira 10 batch gede sehari, jauh di atas pemakaian wajar.
const BATAS = {
  akun: angka('AI_BATAS_AKUN', 200),
  tamu: angka('AI_BATAS_TAMU', 60),
  global: angka('AI_BATAS_GLOBAL', 5000),
};

const OPENAI = {
  baseUrl: (Deno.env.get('OPENAI_BASE_URL') || 'https://api.openai.com/v1').replace(/\/+$/, ''),
  keys: (Deno.env.get('OPENAI_API_KEY') ?? '')
    .split(',')
    .map((k) => k.trim())
    .filter(Boolean),
  model: Deno.env.get('OPENAI_MODEL') || 'gpt-4.1',
  temperature: angka('OPENAI_TEMPERATURE', 1),
  // Satu panggilan = satu script (±600 token) atau satu analisa produk; 2500 biar
  // lega — yang ditagih cuma yang beneran ditulis, bukan batasnya. Generator
  // v3 (semua variasi sekaligus) cuma jalan di lab, nggak lewat sini lagi.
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
async function tembak(key: string, messages: Pesan[]) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), OPENAI.timeoutMs);
  try {
    return await fetch(`${OPENAI.baseUrl}/chat/completions`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: OPENAI.model,
        messages,
        temperature: OPENAI.temperature,
        max_completion_tokens: OPENAI.maxTokens,
        response_format: { type: 'json_object' },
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

  // Isian dicek ketat — ini satu-satunya input dari luar. `messages` mentah
  // (app versi lama / orang iseng) ditolak di sini, sebelum makan jatah.
  let permintaan: Permintaan | null = null;
  try {
    const mentah = await req.text();
    if (mentah.length <= MAKS_BADAN) permintaan = bacaPermintaan(JSON.parse(mentah));
  } catch {
    // jatuh ke 'bentuk'
  }
  if (!permintaan) return json({ error: 'bentuk' }, 400);
  const messages: Pesan[] = susunPesan(permintaan);

  // Jatah dicek SEBELUM OpenAI dipanggil — yang dihitung itu percobaan, jadi
  // permintaan yang ditolak OpenAI pun tetap makan jatah. Sengaja: kalau nggak,
  // permintaan yang sengaja dibikin gagal bisa dipakai buat nembak gratis.
  const batas = data.user.is_anonymous ? BATAS.tamu : BATAS.akun;
  const { data: status, error: errKuota } = await admin.rpc('pakai_ai', {
    uid: data.user.id,
    batas,
    batas_global: BATAS.global,
  });
  if (errKuota) return json({ error: 'server' }, 500);
  if (status === 'user') return json({ error: 'kuota_user', tamu: !!data.user.is_anonymous }, 429);
  if (status === 'global') return json({ error: 'kuota_global' }, 503);

  // Sesekali, bukan tiap panggilan: nyapu baris lama nggak perlu tiap detik.
  if (Math.random() < 0.01) admin.rpc('sapu_ai').then(() => {}, () => {});

  // Kunci dirotasi kalau kena rate-limit; error lain langsung dibalikin.
  let retryAfter = 0;
  let putus = false;
  let kuotaOpenAI = false;
  for (const key of OPENAI.keys) {
    let res: Response;
    try {
      res = await tembak(key, messages);
    } catch {
      putus = true;
      continue;
    }
    if (res.ok) {
      const isi = (await res.json())?.choices?.[0]?.message?.content;
      if (typeof isi !== 'string') return json({ error: 'format' }, 502);
      return json({ content: periksaJawaban(permintaan, isi) });
    }
    const teks = await res.text().catch(() => '');
    if (res.status === 429) {
      if (/insufficient_quota|exceeded your current quota/i.test(teks)) kuotaOpenAI = true;
      const h = Number(res.headers.get('retry-after'));
      if (Number.isFinite(h) && h > 0) retryAfter = Math.max(retryAfter, h);
      continue;
    }
    // Pesan OpenAI ikut dibawa (tanpa kuncinya) biar error bisa dilacak.
    let sebab = '';
    try {
      sebab = JSON.parse(teks)?.error?.message ?? '';
    } catch {
      sebab = teks.slice(0, 200);
    }
    console.error('openai', res.status, sebab);
    return json({ error: 'openai', status: res.status, sebab }, 502);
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
