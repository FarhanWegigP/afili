/**
 * Tanggal disimpan sebagai 'YYYY-MM-DD' waktu lokal. Sengaja nggak pakai
 * toISOString(): itu konversi ke UTC, dan di WIB (UTC+7) tanggal bisa mundur
 * sehari buat jam-jam pagi.
 */
export const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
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
export const monthGrid = (year: number, month: number) => {
  const first = startOfWeek(new Date(year, month, 1));
  return Array.from({ length: 42 }, (_, i) => addDays(first, i));
};

export const monthLabel = (year: number, month: number) => `${MONTHS[month]} ${year}`;

/** "5 May 2026" */
export const fmtLong = (d: Date) => `${d.getDate()} ${MONTHS[d.getMonth()].slice(0, 3)} ${d.getFullYear()}`;

/** "5 May" */
export const fmtShort = (d: Date) => `${d.getDate()} ${MONTHS[d.getMonth()].slice(0, 3)}`;

/** "Monday" */
export const dayName = (d: Date) => ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][d.getDay()];

export const greeting = (d = new Date()) => {
  const h = d.getHours();
  if (h < 11) return 'Selamat pagi';
  if (h < 15) return 'Selamat siang';
  if (h < 18) return 'Selamat sore';
  return 'Selamat malam';
};
