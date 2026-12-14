export const FONT = {
  regular: 'PlusJakartaSans_400Regular',
  medium: 'PlusJakartaSans_500Medium',
  semibold: 'PlusJakartaSans_600SemiBold',
  bold: 'PlusJakartaSans_700Bold',
  extrabold: 'PlusJakartaSans_800ExtraBold',
} as const;

/**
 * Wajah MIRING asli. `fontStyle: 'italic'` di atas font kustom bikin iPhone
 * memiringkan huruf tegak (keliatan ketarik) — pakai wajah ini, tanpa fontStyle.
 */
export const FONT_MIRING = {
  regular: 'PlusJakartaSans_400Regular_Italic',
  medium: 'PlusJakartaSans_500Medium_Italic',
  semibold: 'PlusJakartaSans_600SemiBold_Italic',
  extrabold: 'PlusJakartaSans_800ExtraBold_Italic',
} as const;

/**
 * Skala ukuran huruf. Dulu ada 26 ukuran (termasuk 12.5 / 13.5 / 14.5 / 15.5)
 * dan judul layar sejenis beda-beda (26 / 30 / 32) — kebaca nggak rapi tanpa
 * ketahuan kenapa. Pakai nama PERAN, bukan angka; kalau butuh ukuran baru,
 * tambah di sini dulu.
 */
export const TEKS = {
  /** Badge, sumbu chart, label HURUF BESAR. Batas bawah: jangan di bawah 12. */
  mikro: 12,
  /** Keterangan, status, teks kecil di bawah isian. */
  keterangan: 13,
  /** Isi sekunder, chip, label tombol kecil. */
  kecil: 14,
  /** Isi utama, kotak isian, label tombol. */
  isi: 15,
  /** Tombol utama, baris setelan. */
  besar: 16,
  /** Subjudul kartu & nama. */
  sub: 17,
  /** Judul bagian, angka di pemilih. */
  judulKecil: 20,
  /** Judul kartu & dialog. */
  judulKartu: 24,
  /** Judul layar & judul kartu Home, angka besar. */
  judul: 30,
  /** Judul hero. */
  display: 36,
  /** Judul hero paling besar (Kalender). */
  raksasa: 44,
  /** Angka hitung mundur rekam. */
  hitungMundur: 120,
} as const;

/** Jarak huruf label HURUF BESAR kecil (nama seksi, Lewati, label blok). */
export const TRACKING_KAPITAL = 0.6;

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
  /** Kartu hero Home. Judul putih 36px butuh 3:1 — #689adf cuma 2.9:1. */
  biru: '#5d93dc',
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

/**
 * Biru isian (tombol, tanggal terpilih) yang ditimpa teks/ikon PUTIH. Dulu
 * #3b8ee0 = 3.4:1 sama putih; angka tanggal & label tombol di atasnya gagal
 * kebaca. Hue-nya sama, cuma kecerahannya diturunin sampai lewat 4.5:1.
 */
export const BLUE = '#2178ce';
/**
 * Gradien tombol utama. Ujung TERANG-nya yang nentuin: label putih harus lewat
 * 4.5:1 di titik paling terang, bukan cuma di ujung gelapnya. Dulu ujung
 * terangnya #5cb0f4 = 2.3:1.
 */
export const BLUE_GRAD = ['#0e79d0', '#1c66b8'] as const;
export const BLUE_SOFT = ['#1079ce', '#1c6cbb'] as const;
/** Ujung terang dulu #2178d2 = 4.49:1 sama putih — gagal tipis. */
export const CARD_GRAD = ['#0c72c6', '#1f74c9'] as const;

/**
 * Abu-abu teks. Diukur bukan cuma di atas putih, tapi di SEMUA latar terang
 * yang dipakai app (#f4f6f9, #f6faff, krem #f5f2ec, dll.) — #6b7482 lolos di
 * putih tapi jatuh ke 4.2:1 di latar abu-abu muda. `faint` disamain: dua abu
 * yang beda tipis nggak ngasih hierarki, cuma ngasih satu yang gagal kontras.
 */
export const INK = {
  title: '#1f2937',
  body: '#3b4553',
  muted: '#636b74',
  faint: '#636b74',
} as const;

/**
 * Warna PERAN, bukan warna rupa. Layar ngambil dari sini, bukan nulis hex
 * sendiri — dulu ada lima biru beda tipis (#2f88e0, #3f8fd8, #3b8ee0, #4a89c9,
 * #2470b8) dan semuanya gagal kontras dengan cara yang sedikit beda.
 *
 * Semua nilai teks di sini lolos 4.5:1 di atas setiap latar terang app.
 */
export const WARNA = {
  /** Teks & ikon aksen (tautan, label bagian, tombol garis) di latar terang. */
  aksen: '#1c6bba',
  /** Isian aksen yang ditimpa teks putih. */
  aksenIsi: '#2077d0',
  /** Status beres / berhasil, sebagai teks. */
  sukses: '#237750',
  /** Aksi merusak & pesan error, sebagai teks. */
  bahaya: '#b5452c',
  /** Peringatan yang belum bahaya (jatah AI tinggal sedikit), sebagai teks & isian bar. */
  waspada: '#935e15',
  /** Tautan di layar krem (Masuk/Daftar). */
  tautan: '#935e15',
  /** Label gelap di atas isian terang (biru muda / oren) — warna isiannya tetap. */
  labelDiTerang: '#1d2b3a',
  labelDiOren: '#4a2a08',
  /**
   * Tepi kontrol KOSONG yang bentuknya sendiri nandain bisa dipencet: kotak
   * centang, lingkaran centang. ≥3:1 di semua latar terang (WCAG 1.4.11):
   * 3.59 putih, 3.42 #f6faff, 3.24 #f7f3ea. Garis pemisah tetap abu muda.
   */
  garisKontrol: '#7f8894',
} as const;

/**
 * Bayangan NETRAL berlapis (beautiful-shadows), buat permukaan putih: kartu,
 * panel, popup, kotak isian. Bayangan berwarna (rgba biru/emas) dulu dipakai di
 * mana-mana dan kebaca kayak glow, bukan kedalaman. Tombol berwarna boleh tetap
 * punya bayangan sewarna — itu cahaya tombolnya sendiri, bukan permukaan.
 */
export const SHADOW = {
  sm: '0px 2px 3px -1px rgba(0,0,0,0.1), 0px 1px 0px 0px rgba(25,28,33,0.02), 0px 0px 0px 1px rgba(25,28,33,0.08)',
  md: '0px 0px 0px 1px rgba(0,0,0,0.06), 0px 1px 1px -0.5px rgba(0,0,0,0.06), 0px 3px 3px -1.5px rgba(0,0,0,0.06), 0px 6px 6px -3px rgba(0,0,0,0.06), 0px 12px 12px -6px rgba(0,0,0,0.06), 0px 24px 24px -12px rgba(0,0,0,0.06)',
  lg: '0 2.8px 2.2px rgba(0,0,0,0.034), 0 6.7px 5.3px rgba(0,0,0,0.048), 0 12.5px 10px rgba(0,0,0,0.06), 0 22.3px 17.9px rgba(0,0,0,0.072), 0 41.8px 33.4px rgba(0,0,0,0.086), 0 100px 80px rgba(0,0,0,0.12)',
} as const;
