/**
 * Bentuk data script + semua turunannya. Sengaja dipisah dari store.ts: modul
 * ini nol dependensi React Native, jadi bisa dites langsung pakai node.
 */
import { QUEST } from './config';
import { addDays, todayISO, toISO } from './date';
import type { Draft } from './prompt';

export type Script = Draft & {
  id: string;
  produk: string;
  kategori: string;
  /** id tone card: fun | racun | storytelling | edukatif | formal */
  tone: string;
  /** detik */
  durasi: number;
  /** 'YYYY-MM-DD' jadwal shooting */
  date: string;
  /** udah direkam belum */
  shot: boolean;
  /** id foto produk di lib/image.ts. Satu foto bisa dipakai banyak script. */
  fotoId?: string;
  /** true = ditulis tangan user, bukan dari AI. */
  manual?: boolean;
  /** Caption + hashtag buat postingannya. Dibikin pas diminta, bukan otomatis. */
  caption?: string;
  hashtag?: string[];
  /** id langkah "abis upload" yang udah dicentang. Lihat LANGKAH_UPLOAD. */
  postDone?: string[];
  /** file video hasil rekaman (cache app; aslinya udah disalin ke galeri) */
  videoUri?: string;
  /** kapan ditandai selesai direkam — dipakai quest harian & streak */
  shotAt?: number;
  /** potongan yang dipilih user di preview, dalam detik */
  trimStart?: number;
  trimEnd?: number;
  createdAt: number;
};

export type NewScript = Omit<Script, 'id' | 'shot' | 'createdAt'>;

/** Urutan bagian script buat ditampilkan. */
export const SECTIONS = [
  ['Hook', 'hook'],
  ['Alur', 'body'],
  ['Product Reveal', 'reveal'],
  ['CTA', 'cta'],
] as const;

export const asPlainText = (s: Script) =>
  SECTIONS.map(([label, field]) => `${label.toUpperCase()}\n${s[field]}`).join('\n\n');

/**
 * Langkah sesudah video diupload.
 *
 * Selama ini app berhenti di "video kesimpen ke galeri" — padahal beberapa menit
 * SESUDAH upload itu yang paling nentuin, dan pemula nggak tau harus ngapain.
 * Angkanya dari data publik performa konten TikTok Shop 2026, ditulis ulang jadi
 * tindakan, bukan trivia.
 */
export const LANGKAH_UPLOAD = [
  {
    id: 'pin',
    judul: 'Pin satu komentar',
    isi:
      'Review pembeli, atau jawaban buat pertanyaan yang paling sering muncul. ' +
      'Ini tindakan 30 detik dengan efek paling gede — video dengan komentar ' +
      'review yang di-pin konversinya sampai 2x lipat.',
  },
  {
    id: 'cek',
    judul: 'Cek performanya 24-72 jam pertama',
    isi:
      'Yang dilihat pertama BUKAN jumlah view, tapi berapa persen yang nonton ' +
      'sampai habis. Di bawah 30% artinya videonya nggak disebar; di atas 50% ' +
      'baru mulai jualan.',
  },
  {
    id: 'angle',
    judul: 'Putuskan angle-nya diterusin apa diganti',
    isi:
      'Kalau tuntas nontonnya rendah, yang salah 3 detik pertama — ganti ANGLE, ' +
      'jangan ganti produk. Kalau tinggi, bikin 2 video lagi dari angle yang ' +
      'sekeluarga sebelum pindah barang.',
  },
] as const;

export const byDate = (scripts: Script[], date: string) =>
  scripts.filter((s) => s.date === date).sort((a, b) => a.createdAt - b.createdAt);

export const countsByDate = (scripts: Script[]) => {
  const m: Record<string, number> = {};
  for (const s of scripts) m[s.date] = (m[s.date] ?? 0) + 1;
  return m;
};

// ---------------------------------------------------------------------------
// Quest
//
// Board: "streak feature -> setiap orang slesaiin daily task nambah streak 1",
// "milestone streak setiap minggu -> dapet discount subscription bulan
// selanjutnya", "daily quest: create video script, record video".
// Jadi yang dihitung HARIAN, bukan total sepanjang masa.
// ---------------------------------------------------------------------------

const day = (ms: number) => toISO(new Date(ms));

type Hari = { dibuat: number; direkam: number };

/**
 * Rekap per tanggal, sekali jalan.
 *
 * Dulu `streakOf` manggil `dailyQuest` 400 kali dan tiap panggilan nyaring
 * seluruh array dua kali — O(400N) tiap kali Home render, dan Home manggil ini
 * lewat tiga jalan (stats, weeklyQuest, questPct). Sekarang O(N + 400).
 */
function rekap(scripts: Script[]): Map<string, Hari> {
  const m = new Map<string, Hari>();
  const naik = (iso: string, k: keyof Hari) => {
    const e = m.get(iso) ?? { dibuat: 0, direkam: 0 };
    e[k]++;
    m.set(iso, e);
  };
  for (const s of scripts) {
    naik(day(s.createdAt), 'dibuat');
    if (s.shot && s.shotAt) naik(day(s.shotAt), 'direkam');
  }
  return m;
}

const KOSONG_HARI: Hari = { dibuat: 0, direkam: 0 };

function dailyDari(m: Map<string, Hari>, date: string) {
  const h = m.get(date) ?? KOSONG_HARI;
  const items = [
    {
      id: 'script',
      title: `Bikin ${QUEST.dailyScript} script`,
      now: h.dibuat,
      target: QUEST.dailyScript,
    },
    {
      id: 'record',
      title: `Rekam ${QUEST.dailyRecord} video`,
      now: h.direkam,
      target: QUEST.dailyRecord,
    },
  ];
  return { items, done: items.every((i) => i.now >= i.target) };
}

/** Dua tugas harian dari board. Beres dua-duanya = streak hari itu kekunci. */
export function dailyQuest(scripts: Script[], date = todayISO()) {
  return dailyDari(rekap(scripts), date);
}

/** Hari berturut-turut yang daily quest-nya beres, dihitung mundur. */
export function streakOf(scripts: Script[], now = new Date()) {
  const m = rekap(scripts);
  let n = 0;
  for (let i = 0; i < 400; i++) {
    const iso = toISO(addDays(now, -i));
    if (dailyDari(m, iso).done) n++;
    // Hari ini yang belum beres nggak mutusin streak kemarin — putusnya baru
    // kehitung besok pagi, sama kayak Duolingo.
    else if (i > 0) break;
  }
  return n;
}

/** Milestone tiap N hari: 1 minggu penuh = 1 hadiah diskon. */
export const STREAK_MILESTONE = QUEST.streakMilestone;

export function streakReward(streak: number) {
  const tercapai = Math.floor(streak / STREAK_MILESTONE);
  const kePos = streak % STREAK_MILESTONE;
  return {
    tercapai,
    kePos,
    sisa: STREAK_MILESTONE - kePos,
    pct: Math.round((kePos / STREAK_MILESTONE) * 100),
  };
}

/** Senin & Minggu dari pekan berjalan, sebagai ISO. Scope semua quest mingguan. */
const weekRange = (now = new Date()) => {
  const senin = addDays(now, -((now.getDay() + 6) % 7));
  return { awal: toISO(senin), akhir: toISO(addDays(senin, 6)) };
};

/**
 * Quest mingguan — judulnya ngikutin goal board di mockup, tapi angkanya
 * di-reset tiap Senin biar ada yang dikejar terus.
 */
export function weeklyQuest(scripts: Script[], now = new Date()) {
  const { awal, akhir } = weekRange(now);
  const today = todayISO();
  const mingguIni = scripts.filter((s) => day(s.createdAt) >= awal);
  const direkam = scripts.filter((s) => s.shot && s.shotAt && day(s.shotAt) >= awal);
  // Dibatasi sampai akhir pekan. Sebelumnya cuma `date >= today`, jadi script
  // yang dijadwalin jauh ke depan kehitung terus tiap minggu dan targetnya
  // nggak pernah reset — padahal ini quest MINGGUAN.
  const terjadwal = scripts.filter((s) => !s.shot && s.date >= today && s.date <= akhir);
  const n = QUEST.weeklyTarget;
  return [
    { index: '01', title: `Buat ${n} script`, now: mingguIni.length, target: n },
    { index: '02', title: `Shooting ${n} konten`, now: direkam.length, target: n },
    { index: '03', title: `Schedule ${n} shoot`, now: terjadwal.length, target: n },
    {
      index: '04',
      title: `${STREAK_MILESTONE} days streak`,
      now: streakOf(scripts, now),
      target: STREAK_MILESTONE,
    },
  ];
}

/** Satu angka buat kartu Quest di Home: daily dulu, baru mingguan. */
export function questPct(scripts: Script[], now = new Date()) {
  const daily = dailyQuest(scripts);
  const weekly = weeklyQuest(scripts, now);
  const d = daily.items.reduce((t, i) => t + Math.min(1, i.now / i.target), 0) / daily.items.length;
  const w = weekly.reduce((t, i) => t + Math.min(1, i.now / i.target), 0) / weekly.length;
  // Daily yang paling sering berubah, jadi dia yang paling kerasa di bar.
  return Math.round((d * 0.6 + w * 0.4) * 100);
}

/** Angka ringkas buat Home. */
export function stats(scripts: Script[], now = new Date()) {
  const today = todayISO();
  return {
    dibuat: scripts.length,
    direkam: scripts.filter((s) => s.shot).length,
    terjadwal: scripts.filter((s) => !s.shot && s.date >= today).length,
    streak: streakOf(scripts, now),
  };
}

export function nextToRecord(scripts: Script[], id?: string): Script | null {
  if (id) return scripts.find((s) => s.id === id) ?? null;
  const today = todayISO();
  const belum = scripts.filter((s) => !s.shot);
  const lewat = belum.filter((s) => s.date <= today).sort((a, b) => b.date.localeCompare(a.date));
  const nanti = belum.filter((s) => s.date > today).sort((a, b) => a.date.localeCompare(b.date));
  return lewat[0] ?? nanti[0] ?? null;
}
