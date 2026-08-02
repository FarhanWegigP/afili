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

export const RADIUS = {
  pill: 999,
  card: 22,
  sheet: 30,
  field: 18,
  chip: 14,
} as const;

/** Tinggi minimum area yang bisa ditekan — HIG minta 44pt. */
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

export const BLUE = '#3b8ee0';
export const BLUE_GRAD = ['#5cb0f4', '#2b83de'] as const;
export const BLUE_SOFT = ['#54abf2', '#2f88e0'] as const;
export const CARD_GRAD = ['#5cb0f4', '#3287df'] as const;

export const INK = {
  title: '#1f2937',
  body: '#3b4553',
  muted: '#8a93a0',
  faint: '#9aa2ab',
} as const;
