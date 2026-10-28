/**
 * Hitungan dashboard: kartu Dashboard di Home dan layar Dashboard penuh.
 *
 * Nol dependensi React Native (sama kayak script.ts), jadi bisa dites langsung
 * pakai node. Semua tanggal 'YYYY-MM-DD' waktu lokal — lihat catatan di date.ts.
 *
 * Tiga angka, tiga stempel waktu yang beda, dan ini yang paling gampang ketuker:
 *   dibuat  = `createdAt` jatuh di rentang   ("berapa script kutulis")
 *   direkam = `shotAt` jatuh di rentang      ("berapa video kurekam")
 *   jadwal  = `date` jatuh di rentang        ("berapa syuting kujadwalin")
 * Script yang dibuat Senin, dijadwal Kamis, direkam Jumat kehitung di tiga
 * hari yang beda — dan itu memang jawaban yang bener buat tiap pertanyaannya.
 */
import { REMINDER } from './config';
import { addDays, dayName, fmtJam, fmtLong, fmtShort, fromISO, monthLabel, monthShort, startOfWeek, todayISO, toISO, WEEKDAYS } from './date';
import { byDate, type Script } from './script';

export type Periode = 'hari' | 'minggu' | 'bulan' | 'rentang';
/** Periode yang rentangnya ngikut kalender, bukan dipilih user. */
export type PeriodePreset = Exclude<Periode, 'rentang'>;
export type Rentang = { awal: string; akhir: string };

/** Yang dipilih user. `geser` = mundur/maju berapa periode (−1 = sebelumnya). */
export type Pilihan = { periode: Periode; geser: number; kustom: Rentang };

export const PERIODE: readonly Periode[] = ['hari', 'minggu', 'bulan', 'rentang'];
export const LABEL_PERIODE: Record<Periode, string> = {
  hari: 'Hari',
  minggu: 'Minggu',
  bulan: 'Bulan',
  rentang: 'Rentang',
};
/** Pilihan di kartu Home. Rentang kustom butuh kalender — itu urusan layar penuh. */
export const PERIODE_RINGKAS: readonly PeriodePreset[] = ['hari', 'minggu', 'bulan'];

/**
 * Rentang kustom paling panjang. Lewat setahun, chart bulanannya udah 13 batang
 * berpasangan di layar HP — lebih panjang lagi batangnya jadi setipis rambut.
 */
export const RENTANG_MAKS = 366;

const MS_HARI = 86_400_000;
const hariDari = (ms: number) => toISO(new Date(ms));
const dalam = (iso: string, r: Rentang) => iso >= r.awal && iso <= r.akhir;

/** Banyaknya hari di rentang, dua ujungnya ikut. Dibulatkan biar pergantian DST nggak bikin meleset. */
export const jumlahHari = (r: Rentang) =>
  Math.round((fromISO(r.akhir).getTime() - fromISO(r.awal).getTime()) / MS_HARI) + 1;

/** Rentang preset, digeser `geser` periode dari yang sekarang. */
export function rentangPeriode(p: PeriodePreset, geser = 0, now = new Date()): Rentang {
  if (p === 'hari') {
    const d = toISO(addDays(now, geser));
    return { awal: d, akhir: d };
  }
  if (p === 'minggu') {
    const senin = addDays(startOfWeek(now), geser * 7);
    return { awal: toISO(senin), akhir: toISO(addDays(senin, 6)) };
  }
  // new Date(y, m, 0) = hari terakhir bulan sebelum m. Bulan di luar 0-11
  // dibenerin sendiri sama Date, jadi geser ke tahun lain aman.
  const awal = new Date(now.getFullYear(), now.getMonth() + geser, 1);
  const akhir = new Date(now.getFullYear(), now.getMonth() + geser + 1, 0);
  return { awal: toISO(awal), akhir: toISO(akhir) };
}

/** Rentang kustom dipindah selebar dirinya sendiri: 10 hari mundur jadi 10 hari sebelumnya. */
export function geserRentang(r: Rentang, arah: number): Rentang {
  const n = jumlahHari(r) * arah;
  return { awal: toISO(addDays(fromISO(r.awal), n)), akhir: toISO(addDays(fromISO(r.akhir), n)) };
}

/**
 * Dua tanggal ketukan user jadi rentang yang sah: dibalik kalau ketukan kedua
 * lebih awal, dipotong kalau lebih panjang dari RENTANG_MAKS.
 */
export function rapikanRentang(a: string, b: string): Rentang {
  const [awal, akhir] = a <= b ? [a, b] : [b, a];
  const batas = toISO(addDays(fromISO(awal), RENTANG_MAKS - 1));
  return { awal, akhir: akhir > batas ? batas : akhir };
}

export const rentangDari = (p: Pilihan, now = new Date()): Rentang =>
  p.periode === 'rentang' ? p.kustom : rentangPeriode(p.periode, p.geser, now);

/** Periode tepat sebelum yang dipilih — pembanding angka "+2 dari minggu sebelumnya". */
export const rentangSebelumnya = (p: Pilihan, now = new Date()): Rentang =>
  p.periode === 'rentang' ? geserRentang(p.kustom, -1) : rentangPeriode(p.periode, p.geser - 1, now);

/** Rentang kustom bawaan pas pertama milih "Rentang": 7 hari terakhir sampai hari ini. */
export const rentangAwal = (now = new Date()): Rentang => ({ awal: toISO(addDays(now, -6)), akhir: toISO(now) });

// ---------------------------------------------------------------------------
// Label
// ---------------------------------------------------------------------------

const NAMA_RELATIF: Record<PeriodePreset, [string, string, string]> = {
  hari: ['Kemarin', 'Hari ini', 'Besok'],
  minggu: ['Minggu lalu', 'Minggu ini', 'Minggu depan'],
  bulan: ['Bulan lalu', 'Bulan ini', 'Bulan depan'],
};

/** "Minggu ini" / "Bulan lalu". null kalau nggak ada nama pendeknya — tampilkan tanggalnya aja. */
export function namaPeriode(p: Pilihan): string | null {
  if (p.periode === 'rentang' || Math.abs(p.geser) > 1) return null;
  return NAMA_RELATIF[p.periode][p.geser + 1];
}

/** Rentang sebagai teks, sependek yang masih jelas. */
export function labelRentang(r: Rentang): string {
  const a = fromISO(r.awal);
  const b = fromISO(r.akhir);
  if (r.awal === r.akhir) return `${dayName(a)}, ${fmtLong(a)}`;
  const sebulanPenuh =
    a.getDate() === 1 &&
    a.getMonth() === b.getMonth() &&
    a.getFullYear() === b.getFullYear() &&
    addDays(b, 1).getDate() === 1;
  if (sebulanPenuh) return monthLabel(a.getFullYear(), a.getMonth());
  if (a.getFullYear() !== b.getFullYear()) return `${fmtLong(a)} – ${fmtLong(b)}`;
  if (a.getMonth() !== b.getMonth()) return `${fmtShort(a)} – ${fmtLong(b)}`;
  return `${a.getDate()}–${fmtLong(b)}`;
}

/** Ujung kalimat pembanding: "dari minggu sebelumnya", "dari 10 hari sebelumnya". */
export function labelPembanding(p: Pilihan): string {
  if (p.periode === 'rentang') return `dari ${jumlahHari(p.kustom)} hari sebelumnya`;
  return `dari ${p.periode} sebelumnya`;
}

/**
 * Rentang tanpa tahun, buat di tengah kalimat: "1–5 Sep", "Senin 28 Sep".
 * Tanggal & bulannya diiket spasi tak-putus: kalimat ini sering turun baris di
 * kartu sempit, dan "28" di ujung baris dengan "Sep" di baris bawah kebaca rusak.
 */
export function labelPendek(r: Rentang): string {
  const a = fromISO(r.awal);
  const b = fromISO(r.akhir);
  const tgl = (d: Date) => fmtShort(d).replace(' ', '\u00a0');
  if (r.awal === r.akhir) return `${dayName(a)} ${tgl(a)}`;
  if (a.getMonth() === b.getMonth() && a.getFullYear() === b.getFullYear()) return `${a.getDate()}–${tgl(b)}`;
  return `${tgl(a)} – ${tgl(b)}`;
}

/**
 * Pembanding angka "+2 dari ...". null = nggak ada yang adil buat dibandingin.
 *
 * Periode yang LAGI BERJALAN dibandingin sama potongan periode lalu yang
 * sepanjang bagian yang udah lewat: Senin minggu ini lawan Senin minggu lalu,
 * 1-5 Okt lawan 1-5 Sep. Dibandingin sama periode lalu yang utuh, Senin pagi
 * selalu kelihatan anjlok "-11 dari minggu sebelumnya" — padahal minggunya
 * baru jalan sehari.
 *
 * Periode yang belum mulai sama sekali (geser ke depan) nggak dibandingin:
 * script belum mungkin dibuat di sana, jadi angkanya pasti turun.
 *
 * Mode Hari tetap lawan kemarin yang utuh. Lebih halus dari sehari butuh
 * banding per jam, dan "dari kemarin" udah kebaca wajar.
 */
export function pembanding(p: Pilihan, today = todayISO(), now = new Date()): { rentang: Rentang; label: string } | null {
  const kini = rentangDari(p, now);
  if (kini.awal > today) return null;
  const lalu = rentangSebelumnya(p, now);
  if (kini.akhir <= today) return { rentang: lalu, label: labelPembanding(p) };
  const udahLewat = jumlahHari({ awal: kini.awal, akhir: today });
  const ujung = toISO(addDays(fromISO(lalu.awal), udahLewat - 1));
  const potong = { awal: lalu.awal, akhir: ujung < lalu.akhir ? ujung : lalu.akhir };
  return { rentang: potong, label: `dari ${labelPendek(potong)}` };
}

// ---------------------------------------------------------------------------
// Angka
// ---------------------------------------------------------------------------

export type Ringkasan = {
  dibuat: number;
  direkam: number;
  /** Jadwal syuting yang tanggalnya di rentang, udah direkam atau belum. */
  jadwal: number;
  /** Dari `jadwal`, yang udah direkam. */
  jadwalBeres: number;
  /** Dari `jadwal`, yang tanggalnya udah lewat tapi belum direkam. */
  kelewat: number;
};

export function ringkasan(scripts: Script[], r: Rentang, today = todayISO()): Ringkasan {
  const h: Ringkasan = { dibuat: 0, direkam: 0, jadwal: 0, jadwalBeres: 0, kelewat: 0 };
  for (const s of scripts) {
    if (dalam(hariDari(s.createdAt), r)) h.dibuat++;
    // Sama kayak quest: shot tanpa shotAt (data lama) nggak punya hari rekam.
    if (s.shot && s.shotAt && dalam(hariDari(s.shotAt), r)) h.direkam++;
    if (dalam(s.date, r)) {
      h.jadwal++;
      if (s.shot) h.jadwalBeres++;
      else if (s.date < today) h.kelewat++;
    }
  }
  return h;
}

// ---------------------------------------------------------------------------
// Chart
// ---------------------------------------------------------------------------

/** Satu batang = satu hari, satu minggu, atau satu bulan. */
export type Satuan = 'hari' | 'minggu' | 'bulan';
export const LABEL_SATUAN: Record<Satuan, string> = { hari: 'Per hari', minggu: 'Per minggu', bulan: 'Per bulan' };

export type Ember = {
  awal: string;
  akhir: string;
  /** Di bawah batang: "Sen", "12", "5–11", "Okt". */
  label: string;
  /** Buat pembaca layar & tabel rincian: "Senin, 5 Okt 2026". */
  labelPanjang: string;
  dibuat: number;
  direkam: number;
  adaHariIni: boolean;
};

/**
 * Seberapa kasar batangnya. Di HP ~300pt lebar plot, 14 pasang batang itu batas
 * yang masih kebaca; lebih dari itu dikelompokkan per minggu, lalu per bulan.
 */
export const satuanUntuk = (hari: number): Satuan => (hari <= 14 ? 'hari' : hari <= 98 ? 'minggu' : 'bulan');

function labelEmber(satuan: Satuan, a: Date, b: Date, totalHari: number): [string, string] {
  if (satuan === 'hari') {
    // Seminggu ke bawah: nama hari ("Sen"). Lebih dari itu nama hari berulang
    // dan nggak bisa dibedain — pakai tanggalnya.
    const pendek = totalHari <= 7 ? WEEKDAYS[(a.getDay() + 6) % 7] : String(a.getDate());
    return [pendek, `${dayName(a)}, ${fmtLong(a)}`];
  }
  const r = { awal: toISO(a), akhir: toISO(b) };
  if (satuan === 'minggu') {
    const pendek = a.getTime() === b.getTime() ? String(a.getDate()) : `${a.getDate()}–${b.getDate()}`;
    return [pendek, labelRentang(r)];
  }
  return [monthShort(a.getMonth()), labelRentang(r)];
}

export function emberChart(scripts: Script[], r: Rentang, today = todayISO()): { satuan: Satuan; ember: Ember[] } {
  const total = jumlahHari(r);
  const satuan = satuanUntuk(total);
  const ember: Ember[] = [];
  const akhir = fromISO(r.akhir);
  // Batas putaran = jaring pengaman: rentang rusak (NaN) atau kepanjangan
  // nggak boleh bikin loop jalan terus.
  for (let cur = fromISO(r.awal), i = 0; cur <= akhir && i < 400; i++) {
    let ujung =
      satuan === 'hari'
        ? cur
        : satuan === 'minggu'
          ? addDays(startOfWeek(cur), 6)
          : new Date(cur.getFullYear(), cur.getMonth() + 1, 0);
    if (ujung > akhir) ujung = akhir;
    const [label, labelPanjang] = labelEmber(satuan, cur, ujung, total);
    const awalIso = toISO(cur);
    const akhirIso = toISO(ujung);
    ember.push({
      awal: awalIso,
      akhir: akhirIso,
      label,
      labelPanjang,
      dibuat: 0,
      direkam: 0,
      adaHariIni: today >= awalIso && today <= akhirIso,
    });
    cur = addDays(ujung, 1);
  }

  const cari = (iso: string) => ember.find((e) => iso >= e.awal && iso <= e.akhir);
  for (const s of scripts) {
    const dibuat = cari(hariDari(s.createdAt));
    if (dibuat) dibuat.dibuat++;
    if (s.shot && s.shotAt) {
      const direkam = cari(hariDari(s.shotAt));
      if (direkam) direkam.direkam++;
    }
  }
  return { satuan, ember };
}

/**
 * Skala sumbu-Y yang angkanya bulat: 0, 1, 2, 3 — bukan 0, 1.33, 2.67.
 * Paling banyak 4 langkah di atas nol, biar garis bantunya nggak rame.
 */
export function skalaY(maks: number): { atas: number; langkah: number } {
  const m = Math.max(1, Math.ceil(maks));
  for (const langkah of [1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500, 1000]) {
    const n = Math.ceil(m / langkah);
    if (n <= 4) return { atas: n * langkah, langkah };
  }
  const langkah = 10 ** Math.ceil(Math.log10(m / 4));
  return { atas: Math.ceil(m / langkah) * langkah, langkah };
}

// ---------------------------------------------------------------------------
// Sehari
// ---------------------------------------------------------------------------

export type StatusJadwal = 'direkam' | 'kelewat' | 'nanti';

/**
 * Jam mulai buat ditampilkan. Script tanpa jam ikut jam syuting default —
 * sama kayak kalender & pengingatnya, jadi tiga tempat itu nunjukin jam yang sama.
 */
export const jamTampil = (s: Pick<Script, 'jam'>) => fmtJam(s.jam) || fmtJam(`${REMINDER.shootHour}:00`);

/** Jadwal syuting satu hari, urut jam — dipakai pas rentangnya cuma sehari. */
export function jadwalHari(scripts: Script[], iso: string, today = todayISO()) {
  return byDate(scripts, iso).map((s) => ({
    script: s,
    status: (s.shot ? 'direkam' : s.date < today ? 'kelewat' : 'nanti') as StatusJadwal,
  }));
}
