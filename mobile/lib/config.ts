/**
 * Satu-satunya tempat `process.env` dibaca. Semua angka yang bisa diatur user
 * ada di .env; modul lain import dari sini, bukan baca env sendiri-sendiri.
 *
 * Kenapa dipusatin: sebelumnya tiap file nulis `env.EXPO_PUBLIC_X || 'default'`
 * dan defaultnya beda-beda di dua tempat. Sekarang defaultnya cuma satu, dan
 * ketahuan semua cuma dengan baca file ini.
 *
 * expo-env.d.ts (yang ngetikin process.env) baru dibikin pas `expo start`,
 * jadi env dibaca lewat cast biar tsc bersih walau file itu belum ada.
 */
const env = process.env as Record<string, string | undefined>;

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

export const LLM = {
  baseUrl: str(env.EXPO_PUBLIC_OPENAI_BASE_URL, 'https://api.openai.com/v1').replace(/\/+$/, ''),
  keys: keys(env.EXPO_PUBLIC_OPENAI_API_KEY),
  model: str(env.EXPO_PUBLIC_OPENAI_MODEL, 'gpt-4.1'),
  /** Dipakai kalau ada foto produk. Boleh sama sama `model`. */
  visionModel: str(env.EXPO_PUBLIC_OPENAI_VISION_MODEL, str(env.EXPO_PUBLIC_OPENAI_MODEL, 'gpt-4.1')),
  temperature: num(env.EXPO_PUBLIC_LLM_TEMPERATURE, 1),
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

export const hasApiKey = LLM.keys.length > 0;

export const SUPABASE = {
  url: (env.EXPO_PUBLIC_SUPABASE_URL ?? '').trim(),
  anonKey: (env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? '').trim(),
} as const;

export const FORM = {
  kategori: str(env.EXPO_PUBLIC_DEFAULT_KATEGORI, 'Fashion'),
  tone: str(env.EXPO_PUBLIC_DEFAULT_TONE, 'fun'),
  durasi: num(env.EXPO_PUBLIC_DEFAULT_DURASI, 30),
  variasi: num(env.EXPO_PUBLIC_DEFAULT_VARIASI, 3),
  durasiPilihan: nums(env.EXPO_PUBLIC_DURASI_PILIHAN, [15, 30, 45, 60]),
  variasiPilihan: nums(env.EXPO_PUBLIC_VARIASI_PILIHAN, [2, 3, 5]),
  jadwalHari: Math.max(1, num(env.EXPO_PUBLIC_JADWAL_HARI, 7)),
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
