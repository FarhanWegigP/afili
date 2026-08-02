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
