// SALINAN dari mobile/lib — jangan diedit di sini. Ubah di mobile/lib, lalu `npm run sync-prompt`.
/**
 * Kontrak app ↔ server AI (supabase/functions/llm).
 *
 * Dulu app ngirim `messages` mentah dan server tinggal neruskan ke OpenAI.
 * Akibatnya siapa pun yang punya sesi (termasuk tamu anonim) bisa nyuruh model
 * apa aja atas biaya kita. Sekarang app cuma ngirim ISIAN FORM; prompt-nya
 * disusun di server dari isian yang udah dicek di sini, dan jawabannya juga
 * dicek bentuknya sebelum dibalikin.
 *
 * File ini dipakai DUA tempat: app/lab (Node) dan Edge Function (Deno).
 * Server dapet salinannya lewat `npm run sync-prompt` — jangan import apa pun
 * di sini selain prompt.ts / analyze.ts, dan jangan pakai API Node/RN.
 */
import { buildAnalyzeMessages, groundingBlock, parsePaham, type Paham } from './analyze.ts';
import {
  ambilScript,
  buildBatchMessages,
  buildMessages,
  CTA_GAYA,
  gayaSah,
  isValid,
  kataRobotSah,
  premisKolam,
  type Draft,
  type Message,
} from './prompt.ts';

/** Batas isian. Disamain sama maxLength di form (CreateScriptScreen). */
export const BATAS_ISIAN = {
  produk: 300,
  kategori: 40,
  notes: 1000,
  gaya: 40,
  /** satu field script sebelumnya yang ditunjukin ke model */
  sebelumnya: 600,
  /** satu teks di hasil analisa produk */
  paham: 300,
  pahamDaftar: 15,
  /** berapa kali "kata robot" boleh dikoreksi dalam satu permintaan */
  koreksi: 3,
  kataPerKoreksi: 20,
  /** script per panggilan di tugas 'batch' (lihat bagiKelompok) */
  perBatch: 3,
  /** script sebelumnya yang boleh ditunjukin ke model, per jalur */
  sebelumnyaScript: 1,
  sebelumnyaBatch: 3,
};

export type PermintaanAnalisis = {
  tugas: 'analisis';
  produk: string;
  kategori: string;
  notes: string;
};

export type PermintaanScript = {
  tugas: 'script';
  produk: string;
  kategori: string;
  notes: string;
  /** detik; null = ikut durasi bawaan premis */
  durasi: number | null;
  gaya: string;
  /** NAMA premis — harus salah satu premis yang layak buat kategorinya */
  premis: string;
  /** indeks ke CTA_GAYA */
  cta: number;
  /** script yang udah jadi di batch ini; cuma hook/reveal/cta yang kepake */
  sebelumnya: Pick<Draft, 'hook' | 'reveal' | 'cta'>[];
  /** hasil TAHAP 1; tanpa ini script ditulis tanpa grounding */
  paham?: Paham;
  /** kata robot yang ketahuan per percobaan sebelumnya */
  koreksi: string[][];
};

/**
 * 2-3 script sekali panggil. Nggak ada `koreksi`: script yang kena kata robot
 * atau rusak diulang SENDIRIAN lewat tugas 'script' (lihat llm.ts).
 */
export type PermintaanBatch = Omit<PermintaanScript, 'tugas' | 'premis' | 'cta' | 'koreksi'> & {
  tugas: 'batch';
  slot: { premis: string; cta: number }[];
};

export type Permintaan = PermintaanAnalisis | PermintaanScript | PermintaanBatch;

/** Berapa script yang ditulis permintaan ini — jatah AI dihitung segini. */
export const jumlahScript = (p: Permintaan) => (p.tugas === 'batch' ? p.slot.length : 1);

/**
 * N script dibagi ke kelompok maks `perBatch`, serata mungkin: 4 -> 2+2 (bukan
 * 3+1), 5 -> 3+2, 7 -> 3+2+2, 10 -> 3+3+2+2. Kelompok 1 script = jalur biasa.
 */
export function bagiKelompok(n: number, maks = BATAS_ISIAN.perBatch): number[] {
  if (!Number.isInteger(n) || n < 1) return [];
  const k = Math.ceil(n / maks);
  const dasar = Math.floor(n / k);
  const lebih = n % k;
  return Array.from({ length: k }, (_, i) => dasar + (i < lebih ? 1 : 0));
}

const teks = (v: unknown, maks: number, wajib = false): string | null => {
  if (typeof v !== 'string') return wajib ? null : v == null ? '' : null;
  const t = v.trim();
  if (t.length > maks || (wajib && !t)) return null;
  return t;
};

/**
 * Teks analisa yang datang dari app itu data mentah, bukan hasil server yang
 * bisa dipercaya: baris baru diratakan jadi spasi (biar nggak bisa bikin
 * "heading" atau aturan palsu di prompt), lalu dipotong.
 */
const potong = (s: string) => s.replace(/[\r\n\t\u2028\u2029]+/g, ' ').slice(0, BATAS_ISIAN.paham);

/** Hasil analisa dari app dirapikan ulang + dipotong; app bisa aja dibongkar. */
function rapikanPaham(raw: unknown, kategori: string): Paham {
  const p = parsePaham(raw, kategori);
  const daftar = (a: string[]) => a.slice(0, BATAS_ISIAN.pahamDaftar).map(potong);
  const at = p.atribut_diketahui;
  const opsi = (s: string | null) => (s == null ? null : potong(s));
  return {
    kategori: potong(p.kategori),
    sub_kategori: potong(p.sub_kategori),
    jenis_produk: potong(p.jenis_produk),
    atribut_diketahui: {
      bahan: opsi(at.bahan),
      brand: opsi(at.brand),
      harga: opsi(at.harga),
      ukuran: opsi(at.ukuran),
      warna: opsi(at.warna),
      keunggulan: daftar(at.keunggulan),
      target_pembeli: opsi(at.target_pembeli),
      promo: opsi(at.promo),
    },
    atribut_tidak_diketahui: daftar(p.atribut_tidak_diketahui),
    asumsi: daftar(p.asumsi),
    ringkasan: potong(p.ringkasan),
    cukup_untuk_script: p.cukup_untuk_script,
  };
}

/**
 * Satu-satunya pintu input dari luar. Balikin null kalau ada yang nggak cocok —
 * nggak ada "dibenerin diam-diam" buat isian user, biar app yang salah ketahuan.
 */
export function bacaPermintaan(raw: unknown): Permintaan | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const o = raw as Record<string, unknown>;
  const produk = teks(o.produk, BATAS_ISIAN.produk, true);
  const kategori = teks(o.kategori, BATAS_ISIAN.kategori, true);
  const notes = teks(o.notes, BATAS_ISIAN.notes);
  if (produk == null || kategori == null || notes == null) return null;

  if (o.tugas === 'analisis') return { tugas: 'analisis', produk, kategori, notes };
  if (o.tugas !== 'script' && o.tugas !== 'batch') return null;

  // Allowlist: nama tone card, atau gaya ketikan yang lolos saringan karakter.
  const gaya = teks(o.gaya, BATAS_ISIAN.gaya, true);
  if (gaya == null || !gayaSah(gaya)) return null;

  let durasi: number | null = null;
  if (o.durasi != null) {
    if (typeof o.durasi !== 'number' || !Number.isInteger(o.durasi) || o.durasi < 5 || o.durasi > 600) return null;
    durasi = o.durasi;
  }

  const premisSah = (v: unknown): v is string =>
    typeof v === 'string' && premisKolam(kategori).some((p) => p[1] === v);
  const ctaSah = (v: unknown): v is number =>
    typeof v === 'number' && Number.isInteger(v) && v >= 0 && v < CTA_GAYA.length;

  const batch = o.tugas === 'batch';
  const sb = o.sebelumnya ?? [];
  if (!Array.isArray(sb) || sb.length > (batch ? BATAS_ISIAN.sebelumnyaBatch : BATAS_ISIAN.sebelumnyaScript)) return null;
  const sebelumnya: PermintaanScript['sebelumnya'] = [];
  for (const x of sb) {
    if (!x || typeof x !== 'object') return null;
    const d = x as Record<string, unknown>;
    const hook = teks(d.hook, BATAS_ISIAN.sebelumnya);
    const reveal = teks(d.reveal, BATAS_ISIAN.sebelumnya);
    const cta = teks(d.cta, BATAS_ISIAN.sebelumnya);
    if (hook == null || reveal == null || cta == null) return null;
    sebelumnya.push({ hook, reveal, cta });
  }

  const paham = o.paham == null ? undefined : rapikanPaham(o.paham, kategori);

  if (batch) {
    const sl = o.slot;
    if (!Array.isArray(sl) || sl.length < 2 || sl.length > BATAS_ISIAN.perBatch) return null;
    const slot: PermintaanBatch['slot'] = [];
    for (const x of sl) {
      if (!x || typeof x !== 'object') return null;
      const { premis, cta } = x as Record<string, unknown>;
      if (!premisSah(premis) || !ctaSah(cta)) return null;
      if (slot.some((y) => y.premis === premis)) return null;
      slot.push({ premis, cta });
    }
    return { tugas: 'batch', produk, kategori, notes, durasi, gaya, slot, sebelumnya, paham };
  }

  if (!premisSah(o.premis) || !ctaSah(o.cta)) return null;
  const premis = o.premis;

  const kr = o.koreksi ?? [];
  if (!Array.isArray(kr) || kr.length > BATAS_ISIAN.koreksi) return null;
  const koreksi: string[][] = [];
  for (const putaran of kr) {
    if (!Array.isArray(putaran) || !putaran.length || putaran.length > BATAS_ISIAN.kataPerKoreksi) return null;
    // Cuma kata dari daftar ROBOT yang boleh lewat — ini teks yang masuk prompt.
    if (!putaran.every((k) => typeof k === 'string' && kataRobotSah(k))) return null;
    koreksi.push(putaran as string[]);
  }

  return { tugas: 'script', produk, kategori, notes, durasi, gaya, premis, cta: o.cta, sebelumnya, paham, koreksi };
}

/** Prompt lengkap buat satu permintaan. Dipanggil di server (dan jalur lab). */
export function susunPesan(p: Permintaan): Message[] {
  if (p.tugas === 'analisis') return buildAnalyzeMessages(p.produk, p.kategori, p.notes);
  if (p.tugas === 'batch') {
    const kolam = premisKolam(p.kategori);
    return buildBatchMessages({
      produk: p.produk,
      kategori: p.kategori,
      notes: p.notes,
      durasi: p.durasi,
      gaya: p.gaya,
      slots: p.slot.map(({ premis, cta }) => {
        const slot = kolam.find((x) => x[1] === premis);
        if (!slot) throw new Error('premis nggak dikenal');
        return { slot, ctaGaya: CTA_GAYA[cta] };
      }),
      sebelumnya: p.sebelumnya,
      grounding: p.paham ? groundingBlock(p.paham) : undefined,
    });
  }
  const slot = premisKolam(p.kategori).find((x) => x[1] === p.premis);
  if (!slot) throw new Error('premis nggak dikenal');
  const msgs = buildMessages({
    produk: p.produk,
    kategori: p.kategori,
    notes: p.notes,
    durasi: p.durasi,
    gaya: p.gaya,
    slot,
    sebelumnya: p.sebelumnya as Draft[],
    ctaGaya: CTA_GAYA[p.cta],
    grounding: p.paham ? groundingBlock(p.paham) : undefined,
  });
  for (const kena of p.koreksi) msgs.push(pesanKoreksi(kena));
  return msgs;
}

export function pesanKoreksi(kena: string[]): Message {
  return {
    role: 'user',
    content:
      `Draftmu barusan pakai kata tulisan: ${kena.join(', ')}. Itu bunyi orang ` +
      `NGETIK, bukan orang NGOMONG depan kamera. Tulis ulang script yang sama ` +
      `tanpa kata-kata itu. Jangan diganti sinonim yang sama kakunya, ganti ` +
      `kalimatnya jadi kejadian yang bisa dilihat. Balas JSON dengan bentuk yang sama.`,
  };
}

/** Batas panjang tiap bagian script dari model. Script 60 detik ±150 kata. */
const MAKS_FIELD = 2000;
const MAKS_HASHTAG = 10;

/**
 * Jawaban model dicek bentuknya sebelum keluar dari server. Yang dibalikin
 * cuma field yang dikenal, dipotong — jadi walau ada yang berhasil ngebelokin
 * modelnya, keluarannya tetap cuma "kotak-kotak script", bukan jawaban bebas.
 *
 * Script yang nggak lengkap dibalikin sebagai `{}`: app nganggep itu gagal
 * dan ngulang, sama persis kayak dulu waktu ngeceknya di app.
 */
export function periksaJawaban(p: Permintaan, isi: string): string {
  let data: unknown;
  try {
    data = JSON.parse(isi);
  } catch {
    return p.tugas === 'batch' ? JSON.stringify({ scripts: p.slot.map(() => ({})) }) : '{}';
  }
  // Semua yang nyentuh jawaban model dibungkus: jawaban aneh = '{}' (app
  // ngulang), bukan exception yang jadi 500 tanpa CORS (SE-19 / F2).
  if (p.tugas === 'analisis') {
    try {
      return JSON.stringify(rapikanPaham(data, p.kategori));
    } catch {
      return '{}';
    }
  }

  if (p.tugas === 'batch') {
    // {"scripts":[...]} atau langsung array. Panjangnya DIPAKSA sama dengan
    // permintaan: yang hilang/rusak jadi {} di posisinya, biar app tau script
    // mana yang perlu diulang sendirian.
    const o = data as Record<string, unknown> | unknown[] | null;
    const daftar = Array.isArray(o) ? o : Array.isArray(o?.scripts) ? (o.scripts as unknown[]) : [];
    const scripts = p.slot.map((_, i) => bersihkanScript(daftar[i]) ?? {});
    return JSON.stringify({ scripts });
  }
  const bersih = bersihkanScript(data);
  return bersih ? JSON.stringify(bersih) : '{}';
}

/** Hashtag: satu kata, tanpa '#' dan spasi ("sepatu lari pria" -> "sepatularipria"). */
const rapikanTag = (x: string) => x.replace(/[#\s]+/g, '').slice(0, 60);

/** Satu script dari model -> cuma field yang dikenal, dipotong. Rusak = null. */
function bersihkanScript(data: unknown): Partial<Draft> | null {
  let d: Partial<Draft>;
  try {
    d = ambilScript(JSON.stringify(data));
  } catch {
    return null;
  }
  if (!d || typeof d !== 'object' || Array.isArray(d)) return null;
  const s = (v: unknown) => (typeof v === 'string' ? v.slice(0, MAKS_FIELD) : undefined);
  const bersih: Partial<Draft> = {
    premis: s(d.premis),
    hook: s(d.hook),
    body: s(d.body),
    reveal: s(d.reveal),
    visual: s(d.visual),
    cta: s(d.cta),
    caption: s(d.caption),
    hashtag: Array.isArray(d.hashtag)
      ? d.hashtag
          .filter((x): x is string => typeof x === 'string')
          .map(rapikanTag)
          .filter(Boolean)
          .slice(0, MAKS_HASHTAG)
      : undefined,
  };
  return isValid(bersih) ? bersih : null;
}
