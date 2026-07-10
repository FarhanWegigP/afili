// Opsi form & metadata app. Copy Bahasa Indonesia apa adanya dari DESIGN_BRIEF.md.

export const APP_NAME = "Skripin";
export const APP_TAGLINE = "Bikin script jualan TikTok tanpa mikir dari nol.";

export const API_URL =
  process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

// value = enum backend; label = tampilan; emoji buat chip playful.
export const KATEGORI = [
  { value: "skincare", label: "Skincare", emoji: "🧴" },
  { value: "fashion", label: "Fashion", emoji: "👗" },
  { value: "fnb", label: "F&B", emoji: "🍟" },
  { value: "gadget", label: "Gadget", emoji: "🎧" },
  { value: "home", label: "Home", emoji: "🏠" },
] as const;

export const TONE = [
  { value: "fun", label: "Fun", emoji: "😎" },
  { value: "profesional", label: "Profesional", emoji: "💼" },
  { value: "formal", label: "Formal", emoji: "🎩" },
  { value: "edukatif", label: "Edukatif", emoji: "🧠" },
  { value: "hardsell", label: "Hard-sell", emoji: "🔥" },
  { value: "storytelling", label: "Storytelling", emoji: "📖" },
] as const;

export const ANGLE = [
  { value: "auto", label: "Auto" },
  { value: "review", label: "Review Jujur" },
  { value: "before_after", label: "Before/After" },
  { value: "problem_solution", label: "Problem-Solution" },
  { value: "racun", label: "Racun" },
  { value: "storytelling", label: "Storytelling" },
] as const;

export const DURASI = [15, 30, 60] as const;
export const JUMLAH_VARIASI = [2, 3] as const;

// Teks acak buat skeleton loading.
export const LOADING_TEKS = [
  "Nyusun hook yang nampol...",
  "Ngeracik CTA biar checkout...",
  "Nyari angle paling nyantol...",
  "Bikin scriptnya nggak cringe...",
];
