/**
 * Satu-satunya tempat `process.env` dibaca. Semua angka yang bisa diatur user
 * ada di .env; modul lain import dari sini, bukan baca env sendiri-sendiri.
 *
 * Kenapa dipusatin: sebelumnya tiap file nulis `env.EXPO_PUBLIC_X || 'default'`
 * dan defaultnya beda-beda di dua tempat. Sekarang defaultnya cuma satu, dan
 * ketahuan semua cuma dengan baca file ini.
 *
 * WAJIB ditulis satu-satu sebagai `process.env.EXPO_PUBLIC_NAMA`. Expo cuma
 * NYISIPIN nilai .env ke build kalau aksesnya persis bentuk itu. Dulu di sini
 * `const env = process.env` lalu `env.EXPO_PUBLIC_…` — di Expo Go jalan (server
 * dev nyediain process.env pas runtime), tapi di build produksi SEMUANYA
 * kosong: tanpa Supabase, tanpa AI, tanpa satu pun error. Ketahuan dari build
 * web yang nggak punya URL Supabase sama sekali. Nambah variabel = nambah
 * baris di sini juga.
 */
const env: Record<string, string | undefined> = {
  EXPO_PUBLIC_DEFAULT_DURASI: process.env.EXPO_PUBLIC_DEFAULT_DURASI,
  EXPO_PUBLIC_DEFAULT_KATEGORI: process.env.EXPO_PUBLIC_DEFAULT_KATEGORI,
  EXPO_PUBLIC_DEFAULT_TONE: process.env.EXPO_PUBLIC_DEFAULT_TONE,
  EXPO_PUBLIC_DEFAULT_VARIASI: process.env.EXPO_PUBLIC_DEFAULT_VARIASI,
  EXPO_PUBLIC_DURASI_PILIHAN: process.env.EXPO_PUBLIC_DURASI_PILIHAN,
  EXPO_PUBLIC_IMAGE_MAX_SIDE: process.env.EXPO_PUBLIC_IMAGE_MAX_SIDE,
  EXPO_PUBLIC_IMAGE_QUALITY: process.env.EXPO_PUBLIC_IMAGE_QUALITY,
  EXPO_PUBLIC_JAM_MULAI: process.env.EXPO_PUBLIC_JAM_MULAI,
  EXPO_PUBLIC_KARTU_SEGERA: process.env.EXPO_PUBLIC_KARTU_SEGERA,
  EXPO_PUBLIC_LLM_MAX_RETRY: process.env.EXPO_PUBLIC_LLM_MAX_RETRY,
  EXPO_PUBLIC_LLM_PARALEL: process.env.EXPO_PUBLIC_LLM_PARALEL,
  EXPO_PUBLIC_LLM_TIMEOUT_MS: process.env.EXPO_PUBLIC_LLM_TIMEOUT_MS,
  EXPO_PUBLIC_LLM_TUNGGU_LIMIT: process.env.EXPO_PUBLIC_LLM_TUNGGU_LIMIT,
  EXPO_PUBLIC_PRIVACY_URL: process.env.EXPO_PUBLIC_PRIVACY_URL,
  EXPO_PUBLIC_QUEST_DAILY_RECORD: process.env.EXPO_PUBLIC_QUEST_DAILY_RECORD,
  EXPO_PUBLIC_QUEST_DAILY_SCRIPT: process.env.EXPO_PUBLIC_QUEST_DAILY_SCRIPT,
  EXPO_PUBLIC_QUEST_WEEKLY_TARGET: process.env.EXPO_PUBLIC_QUEST_WEEKLY_TARGET,
  EXPO_PUBLIC_REMINDER_LEAD_MINUTES: process.env.EXPO_PUBLIC_REMINDER_LEAD_MINUTES,
  EXPO_PUBLIC_SHOOT_HOUR: process.env.EXPO_PUBLIC_SHOOT_HOUR,
  EXPO_PUBLIC_STREAK_MILESTONE: process.env.EXPO_PUBLIC_STREAK_MILESTONE,
  EXPO_PUBLIC_SUPABASE_ANON_KEY: process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY,
  EXPO_PUBLIC_SUPABASE_URL: process.env.EXPO_PUBLIC_SUPABASE_URL,
  EXPO_PUBLIC_SUPPORT_EMAIL: process.env.EXPO_PUBLIC_SUPPORT_EMAIL,
  EXPO_PUBLIC_TERMS_URL: process.env.EXPO_PUBLIC_TERMS_URL,
  EXPO_PUBLIC_VARIASI_PILIHAN: process.env.EXPO_PUBLIC_VARIASI_PILIHAN,
};

const str = (v: string | undefined, fallback: string) => {
  const t = (v ?? '').trim();
  return t || fallback;
};

/**
 * Angka dari .env. Kosong / salah ketik jangan bikin app mati — pakai default.
 * Cek kosongnya HARUS duluan: Number('') itu 0, dan 0 lolos isFinite, jadi
 * variabel yang nggak diisi bakal jadi 0 diam-diam — streak milestone 0, target
 * quest 0, timeout 0.
 */
const num = (v: string | undefined, fallback: number) => {
  const t = (v ?? '').trim();
  if (!t) return fallback;
  const n = Number(t);
  return Number.isFinite(n) ? n : fallback;
};

const nums = (v: string | undefined, fallback: number[]) => {
  const out = (v ?? '')
    .split(',')
    .map((x) => x.trim())
    // Potongan kosong dibuang SEBELUM diangkakan — Number('') itu 0, dan tanpa
    // ini variabel yang nggak diisi balik jadi daftar [0].
    .filter(Boolean)
    .map(Number)
    .filter((x) => Number.isFinite(x));
  return out.length ? out : fallback;
};

const keys = (v: string | undefined) =>
  (v ?? '')
    .split(',')
    .map((k) => k.trim())
    .filter(Boolean);

/**
 * Dibuka cuma buat selftest. Pembacaan env itu tempat salah yang paling diam:
 * satu variabel kosong yang kebaca 0 nggak bikin error, cuma bikin angkanya
 * salah di layar berminggu-minggu.
 */
export const parse = { str, num, nums, keys };

/**
 * AI di app SELALU lewat server (Edge Function `llm`, lihat lib/llm.ts) —
 * kunci OpenAI nggak pernah ada di app. Model, suhu, dan batas token juga
 * ditentuin server. Yang tersisa di sini cuma perilaku sisi HP: timeout,
 * ulangan, dan seberapa banyak yang ditembak barengan.
 */
export const LLM = {
  timeoutMs: num(env.EXPO_PUBLIC_LLM_TIMEOUT_MS, 60_000),
  /** Minimal 1: 0 berarti nggak pernah manggil sama sekali. */
  maxRetry: Math.max(1, num(env.EXPO_PUBLIC_LLM_MAX_RETRY, 2)),
  /**
   * Berapa script ditulis barengan. Ini rem buat rate-limit: batch 10 aman
   * ditembak sekaligus, batch 100 nggak — kena TPM per menit, bukan RPM.
   */
  paralel: Math.max(1, num(env.EXPO_PUBLIC_LLM_PARALEL, 4)),
  /** Berapa kali nunggu-lalu-ulang waktu kena 429 sebelum beneran nyerah. */
  tungguLimit: Math.max(0, num(env.EXPO_PUBLIC_LLM_TUNGGU_LIMIT, 4)),
} as const;

export const SUPABASE = {
  url: (env.EXPO_PUBLIC_SUPABASE_URL ?? '').trim().replace(/\/+$/, ''),
  anonKey: (env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? '').trim(),
} as const;

/**
 * Jalur langsung ke OpenAI — KHUSUS skrip lab di terminal (`npm run lab`,
 * `cek`, `lab:v3`), yang jalan di Node tanpa sesi Supabase.
 *
 * Sengaja tanpa awalan EXPO_PUBLIC_: cuma variabel berawalan itu yang
 * disisipin Expo ke app, jadi kunci ini nggak pernah ikut ke-bundle. Dicek
 * `di Node` juga sebagai lapis kedua — di HP blok ini selalu kosong, apa pun
 * isi .env-nya.
 */
const DI_NODE = typeof process !== 'undefined' && !!process.versions?.node;
export const LAB = {
  keys: DI_NODE ? keys(process.env.OPENAI_API_KEY) : [],
  baseUrl: str(DI_NODE ? process.env.OPENAI_BASE_URL : '', 'https://api.openai.com/v1').replace(/\/+$/, ''),
  model: str(DI_NODE ? process.env.OPENAI_MODEL : '', 'gpt-4.1'),
  temperature: num(DI_NODE ? process.env.OPENAI_TEMPERATURE : '', 1),
} as const;

/** AI bisa dipakai: lab punya kunci, atau app punya Supabase buat nyampe ke server. */
export const aiTersedia = LAB.keys.length > 0 || Boolean(SUPABASE.url && SUPABASE.anonKey);

export const FORM = {
  kategori: str(env.EXPO_PUBLIC_DEFAULT_KATEGORI, 'Fashion'),
  tone: str(env.EXPO_PUBLIC_DEFAULT_TONE, 'fun'),
  durasi: num(env.EXPO_PUBLIC_DEFAULT_DURASI, 30),
  variasi: num(env.EXPO_PUBLIC_DEFAULT_VARIASI, 3),
  durasiPilihan: nums(env.EXPO_PUBLIC_DURASI_PILIHAN, [15, 30, 45, 60]),
  variasiPilihan: nums(env.EXPO_PUBLIC_VARIASI_PILIHAN, [2, 3, 5]),
  /** Jam mulai bawaan waktu form dibuka. */
  jamMulai: str(env.EXPO_PUBLIC_JAM_MULAI, '19:00'),
} as const;

/**
 * Tautan di layar Akun. Kosong = barisnya tampil "Segera" dan nggak bisa
 * dipencet — lebih jujur daripada tautan yang buka halaman kosong.
 * App Store minta kebijakan privasi & kontak support sebelum submit.
 */
// Cadangan kalau env build kosong. Halaman legal & email support WAJIB ada di
// build App Store (5.1.1(i)); env yang lupa diisi di EAS dulu bikin barisnya
// jadi "Segera" — persis yang ditolak reviewer.
export const LINK = {
  privasi: str(env.EXPO_PUBLIC_PRIVACY_URL, 'https://farhanwegigp.github.io/afili/kebijakan-privasi.html'),
  syarat: str(env.EXPO_PUBLIC_TERMS_URL, 'https://farhanwegigp.github.io/afili/syarat-ketentuan.html'),
  /** Email support. Dibuka lewat mailto:. */
  support: str(env.EXPO_PUBLIC_SUPPORT_EMAIL, 'affili.app.id@gmail.com'),
} as const;

/**
 * Saklar fitur. `kartuSegera` = kartu News / PRO PLAN / Master Class versi
 * "segera hadir" di Home (components/KartuSegera.tsx). Mati secara bawaan:
 * App Store nolak fitur placeholder. Nyalain cuma buat ngecek tampilannya
 * atau begitu fiturnya beneran jalan.
 */
/**
 * Login Google NATIVE (lembar Google, bukan browser ke domain Supabase).
 * Client ID OAuth itu bukan rahasia — memang ikut tertanam di app. Yang rahasia
 * (client secret) cuma ada di dashboard Supabase.
 *   ios: client tipe iOS (bundle com.affili.app). Kosong = jatuh ke login web lama.
 *   web: client tipe Web yang dipasang di Supabase; jadi audience id token.
 */
export const GOOGLE = {
  ios: '713491150973-jeqjtqnmn911mltag5octa3q216mlkl4.apps.googleusercontent.com',
  web: '713491150973-gcmrrjvhl7j344186pdtavba8hr58ol2.apps.googleusercontent.com',
} as const;

export const FITUR = {
  kartuSegera: (env.EXPO_PUBLIC_KARTU_SEGERA ?? '').trim() === '1',
} as const;

export const IMAGE = {
  maxSide: Math.max(128, num(env.EXPO_PUBLIC_IMAGE_MAX_SIDE, 768)),
  /** expo-image-picker minta 0-1. */
  quality: Math.min(1, Math.max(0.1, num(env.EXPO_PUBLIC_IMAGE_QUALITY, 0.7))),
} as const;

export const QUEST = {
  dailyScript: Math.max(1, num(env.EXPO_PUBLIC_QUEST_DAILY_SCRIPT, 1)),
  dailyRecord: Math.max(1, num(env.EXPO_PUBLIC_QUEST_DAILY_RECORD, 1)),
  weeklyTarget: Math.max(1, num(env.EXPO_PUBLIC_QUEST_WEEKLY_TARGET, 5)),
  streakMilestone: Math.max(1, num(env.EXPO_PUBLIC_STREAK_MILESTONE, 7)),
} as const;

export const REMINDER = {
  shootHour: Math.min(23, Math.max(1, num(env.EXPO_PUBLIC_SHOOT_HOUR, 19))),
  leadMinutes: Math.max(0, num(env.EXPO_PUBLIC_REMINDER_LEAD_MINUTES, 60)),
} as const;
