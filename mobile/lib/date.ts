/**
 * Tanggal disimpan sebagai 'YYYY-MM-DD' waktu lokal. Sengaja nggak pakai
 * toISOString(): itu konversi ke UTC, dan di WIB (UTC+7) tanggal bisa mundur
 * sehari buat jam-jam pagi.
 */
/**
 * Bahasa Indonesia, sama kayak sisa app. Dulu Mon/Tue dan "July 2026" nongol
 * di tengah teks Indonesia — satu layar dua bahasa. Singkatan 3 huruf bulan
 * (fmtLong) juga baku: Jan Feb Mar Apr Mei Jun Jul Agu Sep Okt Nov Des.
 */
export const WEEKDAYS = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'];
const MONTHS = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
];

const pad = (n: number) => String(n).padStart(2, '0');

export const toISO = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

export const fromISO = (s: string) => {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
};

export const todayISO = () => toISO(new Date());

export const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);

/** Senin sebagai hari pertama — getDay() bikin Minggu = 0, jadi digeser. */
export const startOfWeek = (d: Date) => addDays(d, -((d.getDay() + 6) % 7));

/** 7 tanggal Senin–Minggu dari minggu yang memuat `d`. */
export const weekOf = (d: Date) => {
  const s = startOfWeek(d);
  return Array.from({ length: 7 }, (_, i) => addDays(s, i));
};

/** 6 baris x 7 kolom mulai Senin, termasuk ekor bulan sebelah biar grid rata. */
/**
 * Kotak tanggal sebulan, mulai Senin, PANJANGNYA NGIKUT ISI — 35 atau 42.
 *
 * Dulu selalu 42 (6 baris), dan itu bikin baris terakhirnya sering isinya bulan
 * berikutnya SEMUA. Baris campuran nggak apa-apa: `29 30` Juni yang nemenin
 * `1..5` Juli itu sisa baris, dibuang pun kotaknya tetep harus kosong. Tapi
 * baris yang nol tanggal bulan berjalan cuma makan ~40pt tanpa ngasih apa pun.
 *
 * Dan itu bukan kasus langka — di 2026 kejadian di 9 dari 12 bulan.
 */
export const monthGrid = (year: number, month: number) => {
  const first = startOfWeek(new Date(year, month, 1));
  const semua = Array.from({ length: 42 }, (_, i) => addDays(first, i));
  // Baris terakhir dibuang kalau nggak nyimpen satu pun tanggal bulan ini.
  const pakaiBaris6 = semua.slice(35).some((d) => d.getMonth() === month);
  return pakaiBaris6 ? semua : semua.slice(0, 35);
};

export const monthLabel = (year: number, month: number) => `${MONTHS[month]} ${year}`;

/** "Okt" — singkatan 3 huruf yang sama dengan fmtShort/fmtLong. */
export const monthShort = (month: number) => MONTHS[month].slice(0, 3);

/** "5 May 2026" */
export const fmtLong = (d: Date) => `${d.getDate()} ${MONTHS[d.getMonth()].slice(0, 3)} ${d.getFullYear()}`;

/** "5 May" */
export const fmtShort = (d: Date) => `${d.getDate()} ${MONTHS[d.getMonth()].slice(0, 3)}`;

/** "Monday" */
export const dayName = (d: Date) => ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'][d.getDay()];

/**
 * 'HH:MM' -> menit sejak tengah malam. null = formatnya nggak kebaca.
 *
 * Sengaja nolak yang ngawur ketimbang balikin 0: 0 itu tengah malam, dan
 * jadwal yang diam-diam pindah ke jam 00:00 lebih jelek daripada jadwal yang
 * jelas-jelas kosong.
 */
export const menitJam = (jam?: string | null): number | null => {
  const m = /^(\d{1,2}):(\d{2})$/.exec((jam ?? '').trim());
  if (!m) return null;
  const h = Number(m[1]);
  const i = Number(m[2]);
  return h < 24 && i < 60 ? h * 60 + i : null;
};

/** Tanggal + jam jadi satu Date waktu lokal. Tanpa jam, jatuh ke `jamDefault`. */
export const pada = (iso: string, jam: string | undefined | null, jamDefault: number) => {
  const d = fromISO(iso);
  const m = menitJam(jam);
  if (m === null) d.setHours(jamDefault, 0, 0, 0);
  else d.setHours(Math.floor(m / 60), m % 60, 0, 0);
  return d;
};

/** "9:00" -> "09:00". Kosong kalau jamnya nggak kebaca. */
export const fmtJam = (jam?: string | null) => {
  const m = menitJam(jam);
  return m === null ? '' : `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;
};

/** 'HH:MM' + n menit, muter di tengah malam. Kosong kalau jamnya nggak kebaca. */
export const tambahJam = (jam: string | undefined | null, menit: number) => {
  const m = menitJam(jam);
  if (m === null) return '';
  const t = (m + menit + 1440) % 1440;
  return `${pad(Math.floor(t / 60))}:${pad(t % 60)}`;
};

export const greeting = (d = new Date()) => {
  const h = d.getHours();
  if (h < 11) return 'Selamat pagi';
  if (h < 15) return 'Selamat siang';
  if (h < 18) return 'Selamat sore';
  return 'Selamat malam';
};
