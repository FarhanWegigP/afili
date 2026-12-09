/**
 * Bentuk data script + semua turunannya. Sengaja dipisah dari store.ts: modul
 * ini nol dependensi React Native, jadi bisa dites langsung pakai node.
 */
import { QUEST, REMINDER } from './config';
import { addDays, menitJam, todayISO, toISO } from './date';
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
  /** 'HH:MM' jam mulai syuting. Kosong = ikut jam default di setelan. */
  jam?: string;
  /** 'HH:MM' jam selesai. Kosong = dianggap sejam setelah mulai. */
  jamSelesai?: string;
  /** id event di Kalender HP, kalau udah pernah dikirim ke sana. */
  eventId?: string;
  /** udah direkam belum */
  shot: boolean;
  /** id foto produk di lib/image.ts. Satu foto bisa dipakai banyak script. */
  fotoId?: string;
  /** true = ditulis tangan user, bukan dari AI. */
  manual?: boolean;
  /**
   * Script yang ditulis BEBAS, tanpa bagian hook/alur/reveal/cta.
   *
   * Field sendiri, bukan numpang di `hook`: semua penampil (prompter, detail
   * kalender, tombol Copy) ngasih LABEL per bagian, jadi script utuh yang
   * ditumpuk ke `hook` bakal muncul dengan judul "HOOK" di atasnya — persis
   * kerancuan yang bikin struktur ini kekunci di awal. Ada `teks` = tampilkan
   * apa adanya; nggak ada = tampilkan per bagian.
   */
  teks?: string;
  /** Caption + hashtag buat postingannya. Dibikin pas diminta, bukan otomatis. */
  caption?: string;
  hashtag?: string[];
  /**
   * File video di cache app. Umurnya pendek: iOS ngosongin folder cache sendiri
   * kalau storage menipis. Dipakai cuma buat rekaman lama yang belum sempat
   * punya `assetId`.
   */
  videoUri?: string;
  /**
   * Id video di Galeri HP. INI yang bikin rekaman bisa dibuka lagi berhari-hari
   * kemudian tanpa app nyimpen salinan sendiri: filenya cuma ada satu, di
   * galeri, dan yang disimpen di sini cuma alamatnya.
   */
  assetId?: string;
  /** kapan ditandai selesai direkam — dipakai quest harian & streak */
  shotAt?: number;
  /** potongan yang dipilih user di preview, dalam detik */
  trimStart?: number;
  trimEnd?: number;
  createdAt: number;
};

/**
 * Script tanpa isi: semua bagian (hook/body/reveal/cta) dan teks bebas kosong.
 * Visual doang bukan script. Dipakai buat nolak edit yang ngosongin script.
 */
export function isiKosong(s: Partial<Record<'hook' | 'body' | 'reveal' | 'cta' | 'teks', string | undefined>>): boolean {
  return (['hook', 'body', 'reveal', 'cta', 'teks'] as const).every((f) => !String(s[f] ?? '').trim());
}

export type NewScript = Omit<Script, 'id' | 'shot' | 'createdAt'>;

/** Urutan bagian script buat ditampilkan. */
export const SECTIONS = [
  ['Hook', 'hook'],
  ['Alur', 'body'],
  ['Product Reveal', 'reveal'],
  ['CTA', 'cta'],
] as const;

/**
 * Teks buat tombol Copy.
 *
 * Script yang ditulis bebas keluar APA ADANYA — tanpa label "HOOK"/"ALUR",
 * karena user nggak pernah nulis judul-judul itu dan nempelinnya ke kolom
 * caption TikTok bikin postingannya kelihatan hasil tempelan template.
 */
export const asPlainText = (s: Script) =>
  s.teks?.trim()
    ? s.teks.trim()
    : SECTIONS.map(([label, field]) => `${label.toUpperCase()}\n${s[field]}`).join('\n\n');

/**
 * Script di satu hari, urut JAM syuting lalu urutan dibikin.
 *
 * Yang belum punya jam dianggap ada di jam default — jadi dia nyelip di posisi
 * yang masuk akal, bukan ditumpuk di ujung daftar.
 */
export const byDate = (scripts: Script[], date: string) =>
  scripts
    .filter((s) => s.date === date)
    .sort(
      (a, b) =>
        (menitJam(a.jam) ?? REMINDER.shootHour * 60) - (menitJam(b.jam) ?? REMINDER.shootHour * 60) ||
        a.createdAt - b.createdAt,
    );

export const countsByDate = (scripts: Script[]) => {
  // Tanpa prototipe: kuncinya data (tanggal), `constructor`/`__proto__` nggak boleh nyangkut ke bawaan JS.
  const m: Record<string, number> = Object.create(null);
  for (const s of scripts) m[s.date] = (m[s.date] ?? 0) + 1;
  return m;
};

/**
 * Berapa yang UDAH direkam per tanggal. Pasangan `countsByDate`.
 *
 * Dipisah, bukan digabung jadi satu peta berisi objek: dua-duanya cuma dipakai
 * berdampingan di satu tempat (lencana kalender), dan peta angka biasa jauh
 * lebih enteng dibaca di sisi pemanggilnya.
 *
 * Yang dihitung `date` (tanggal jadwalnya), bukan `shotAt` — pertanyaannya
 * "PR tanggal ini udah kelar belum", bukan "hari itu ngerekam berapa".
 */
export const shotByDate = (scripts: Script[]) => {
  const m: Record<string, number> = Object.create(null);
  for (const s of scripts) if (s.shot) m[s.date] = (m[s.date] ?? 0) + 1;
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
    { index: '02', title: `Rekam ${n} konten`, now: direkam.length, target: n },
    { index: '03', title: `Jadwalin ${n} syuting`, now: terjadwal.length, target: n },
    {
      index: '04',
      title: `${STREAK_MILESTONE} hari beruntun`,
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
