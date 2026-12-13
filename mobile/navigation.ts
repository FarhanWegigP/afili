import type { Periode } from './lib/dashboard';

export type Screen = 'home' | 'calendar' | 'create' | 'quest' | 'record' | 'akun' | 'dashboard';

export type Params = {
  /** 'YYYY-MM-DD' — kalender buka di tanggal ini, Create pakai ini jadi jadwal. */
  date?: string;
  /** id script yang mau langsung dibuka di kalender / direkam. */
  scriptId?: string;
  /** Dashboard buka di periode yang tadi dipilih di kartu Home. */
  periode?: Periode;
  /** Akun langsung gulir ke bagian ini (mis. dari peringatan jatah AI di Create). */
  bagian?: 'jatahAI';
};

export type Nav = {
  /** Buka layar di atas layar sekarang (back balik ke sini). */
  push: (s: Screen, p?: Params) => void;
  /** Mundur dengan animasi keluar. Dari layar tab (tumpukan 1) = balik ke Home. */
  back: () => void;
  /** Pindah tab — ganti stack, bukan numpuk. */
  select: (s: Screen, p?: Params) => void;
  /** Ada layar di bawahnya? Dipakai buat nentuin arti tombol back. */
  canBack: boolean;
  params: Params;
};

/** Lebar zona tepi (pt) yang nangkep swipe navigasi — kiri buat balik, kanan buat maju. */
export const EDGE = 28;

/**
 * Syarat yang sama buat dua arah: udah gerak cukup jauh biar tap nggak kebaca
 * gesture, dan geraknya dominan mendatar biar scroll tegak nggak kecolongan.
 */
const layak = (dx: number, dy: number) => Math.abs(dx) > 8 && Math.abs(dx) > Math.abs(dy) * 2;

/**
 * Geseran ini layak dianggap swipe-back?
 *
 * Ditaruh di sini, bukan di App.tsx, biar bisa dites: salah dikit di sini nggak
 * bikin error, cuma bikin ScrollView di semua layar berhenti bisa di-scroll.
 * `moveX - dx` = titik jari waktu mulai; harus di zona tepi KIRI.
 */
export const swipeBack = (g: { moveX: number; dx: number; dy: number }) =>
  g.moveX - g.dx < EDGE && g.dx > 0 && layak(g.dx, g.dy);

/**
 * Kebalikannya: dari tepi KANAN ditarik ke kiri = maju lagi ke layar yang tadi
 * ditinggal pas swipe-back. Butuh `lebar` layar karena tepi kanan itu posisi,
 * bukan angka tetap kayak tepi kiri.
 */
export const swipeMaju = (g: { moveX: number; dx: number; dy: number }, lebar: number) =>
  g.moveX - g.dx > lebar - EDGE && g.dx < 0 && layak(g.dx, g.dy);

/**
 * Geseran ini artinya apa: balik, maju, atau bukan gesture navigasi.
 *
 * Wajib dipanggil di fase CAPTURE, bukan di `onPanResponderGrant`. RN nge-NOL-in
 * `dx` waktu grant (PanResponder.js, onResponderGrant), jadi arahnya nggak bisa
 * dibaca lagi di situ — semua geseran bakal kebaca satu arah yang sama.
 */
export const arahGeser = (
  g: { moveX: number; dx: number; dy: number },
  lebar: number,
  bisaBalik: boolean,
  bisaMaju: boolean,
): 'balik' | 'maju' | null =>
  bisaBalik && swipeBack(g) ? 'balik' : bisaMaju && swipeMaju(g, lebar) ? 'maju' : null;
