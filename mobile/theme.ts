export const FONT = {
  regular: 'PlusJakartaSans_400Regular',
  medium: 'PlusJakartaSans_500Medium',
  semibold: 'PlusJakartaSans_600SemiBold',
  bold: 'PlusJakartaSans_700Bold',
  extrabold: 'PlusJakartaSans_800ExtraBold',
} as const;

/**
 * Skala 4pt. Sebelumnya tiap layar milih angkanya sendiri (20 / 22 / 14 / 26)
 * dan jadi keliatan miring pas dua layar ditempel. Semua jarak baru pakai ini.
 */
export const S = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 28,
  xxxl: 40,
} as const;

/** Padding kiri-kanan yang sama di SEMUA layar. Jangan dioverride per layar. */
export const GUTTER = S.xl;

/**
 * Sudut membulat. Satu tangga, dari elemen paling besar ke paling kecil —
 * dulu tiap layar milih angkanya sendiri (30/28/26/24/22/20/18/16/14/12/11)
 * dan kartu sejenis di dua layar jadi beda bentuk.
 *
 *   sheet  : panel yang nempel ke tepi layar
 *   card   : kartu besar (kartu Home, kartu hasil, panel kalender)
 *   panel  : kotak di DALAM kartu
 *   field  : kotak isian & tombol besar
 *   control: tombol kecil / ikon
 *   chip   : label kecil
 */
export const RADIUS = {
  pill: 999,
  sheet: 30,
  card: 24,
  panel: 20,
  field: 16,
  control: 14,
  chip: 12,
} as const;

/** Tinggi & lebar minimum area yang bisa ditekan — HIG minta 44pt. */
export const TAP = 44;

/** Ukuran TabBar melayang. Satu sumber angka: dipakai TabBar dan jarak aman konten. */
export const TABBAR = { height: 72, gap: 22 } as const;

/**
 * Ruang bawah yang harus dikosongkan layar ber-TabBar. Sebelumnya tiap layar
 * nebak angkanya sendiri (140 / insets+130), jadi di HP tanpa home indicator
 * kelebihan dan di HP dengan home indicator mepet.
 */
export const tabBarClearance = (insetBottom: number) =>
  insetBottom + TABBAR.gap + TABBAR.height + S.lg;

/** The designs use 158–162deg gradients: vertical with a slight rightward lean. */
export const DIAG = { start: { x: 0.15, y: 0 }, end: { x: 0.85, y: 1 } } as const;
/** 135deg — corner to corner. */
export const DIAG135 = { start: { x: 0, y: 0 }, end: { x: 1, y: 1 } } as const;
/** 180deg — straight down. */
export const VERT = { start: { x: 0.5, y: 0 }, end: { x: 0.5, y: 1 } } as const;

/**
 * Palet dari desain (hex-nya dikasih langsung, jangan diubah-ubah sendiri).
 * Kartu-kartu Home pakai warna DATAR — desainnya emang datar, dan gradient
 * bikin hex yang diminta cuma kelihatan di setengah kartu.
 */
export const PALET = {
  bg: '#f5f2ec',
  biru: '#689adf',
  /**
   * Biru muda buat kartu Master Class. Sekeluarga sama `ijo` & `oren` —
   * pastel yang teksnya gelap — bukan sama `biru` yang teksnya putih.
   *
   * Dipisah karena `biru` udah kepakai kartu sapaan paling atas, dan dua kartu
   * warnanya kembar persis bikin yang bawah kebaca kayak pengulangan, bukan
   * bagian baru.
   */
  biruMuda: '#bcd9f6',
  oren: '#f6e0ba',
  ijo: '#b5e8dd',
  pro: '#eba562',
} as const;

/** Sudut membulat kartu-kartu Home. Satu angka biar semuanya sekeluarga. */
export const CARD_RADIUS = 28;

export const BLUE = '#3b8ee0';
export const BLUE_GRAD = ['#5cb0f4', '#2b83de'] as const;
export const BLUE_SOFT = ['#54abf2', '#2f88e0'] as const;
export const CARD_GRAD = ['#5cb0f4', '#3287df'] as const;

/**
 * Abu-abu teks. `muted` dulu #8a93a0 = 3.1:1 di atas putih — lolos "kelihatan
 * clean" di layar Figma, gagal kebaca di HP di bawah matahari. Sekarang semua
 * lewat 4.5:1.
 */
export const INK = {
  title: '#1f2937',
  body: '#3b4553',
  muted: '#6b7482',
  faint: '#79828d',
} as const;
