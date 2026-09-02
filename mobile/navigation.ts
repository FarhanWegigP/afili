export type Screen = 'home' | 'calendar' | 'create' | 'quest' | 'record';

export type Params = {
  /** 'YYYY-MM-DD' — kalender buka di tanggal ini, Create pakai ini jadi jadwal. */
  date?: string;
  /** id script yang mau langsung dibuka di kalender / direkam. */
  scriptId?: string;
};

export type Nav = {
  /** Buka layar di atas layar sekarang (back balik ke sini). */
  push: (s: Screen, p?: Params) => void;
  back: () => void;
  /** Pindah tab — ganti stack, bukan numpuk. */
  select: (s: Screen, p?: Params) => void;
  /** Ada layar di bawahnya? Dipakai buat nentuin arti tombol back. */
  canBack: boolean;
  params: Params;
};

/** Lebar zona tepi kiri (pt) yang nangkep swipe-back. */
export const EDGE = 28;

/**
 * Geseran ini layak dianggap swipe-back?
 *
 * Ditaruh di sini, bukan di App.tsx, biar bisa dites: salah dikit di sini nggak
 * bikin error, cuma bikin ScrollView di semua layar berhenti bisa di-scroll.
 * Tiga syaratnya wajib semua — mulai dari tepi kiri (moveX - dx = titik jari
 * waktu mulai), udah gerak cukup jauh biar tap nggak kebaca gesture, dan
 * geraknya dominan mendatar.
 */
export const swipeBack = (g: { moveX: number; dx: number; dy: number }) =>
  g.moveX - g.dx < EDGE && g.dx > 8 && Math.abs(g.dx) > Math.abs(g.dy) * 2;
