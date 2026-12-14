import * as Clipboard from 'expo-clipboard';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Linking,
  Platform,
  ScrollView,
  type ScrollViewInstance,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { umumkan } from '../lib/umumkan';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import BackButton from '../components/BackButton';
import PudarAtas, { usePudarScroll } from '../components/PudarAtas';
import Marquee from '../components/Marquee';
import JadwalPicker from '../components/JadwalPicker';
import ScriptSections, { CaptionBox, type Field } from '../components/ScriptSections';
import CentangGambar from '../components/CentangGambar';
import IzinAI from '../components/IzinAI';
import { KerangkaScript, Muncul } from '../components/Kerangka';
import Tap from '../components/Tap';
import InputJumlah from '../components/InputJumlah';
import {
  CalendarIcon,
  CheckIcon,
  CameraIcon,
  CopyIcon,
  SparkleIcon,
  StrokeIcon,
  type IconName,
} from '../components/icons';
import { FORM, LINK } from '../lib/config';
import { fmtJam, fmtShort, fromISO, tambahJam, todayISO } from '../lib/date';
import { ambilDariKamera, pilihDariGaleri, simpanFoto } from '../lib/image';
import { AgendaError, hapusAcara, keKalender } from '../lib/agenda';
import { jamReset, sisaKuota, tingkatKuota, useKuotaAI } from '../lib/kuotaAI';
import { aiTersedia, generateScripts, LlmError, muatKuota, perluLogin } from '../lib/llm';
import { daftarDariTamu, signOut, useAuth } from '../lib/auth';
import { PESAN_PERLU_LOGIN } from '../lib/pesanGagal';
import {
  DEFAULT_TONE,
  DURASI,
  KATEGORI,
  TONE,
  VARIASI_MAX,
  VARIASI_MIN,
  clampVariasi,
} from '../lib/options';
import { hapusDraf, muatDraf, simpanDraf, type DrafBikin } from '../lib/drafBikin';
import {
  addScript,
  asPlainText,
  countsByDate,
  removeScript,
  pemilikSekarang,
  scriptSekarang,
  shotByDate,
  updateScript,
  useStore,
  type Script,
} from '../lib/store';
import { useJagaIsi } from '../lib/jagaIsi';
import type { Nav } from '../navigation';
import { getarGagal, getarRingan, getarSukses } from '../lib/getar';
import { getSetelan, ubahSetelan } from '../lib/setelan';
import { tawarkanPengingat } from '../lib/notify';
import { BLUE_GRAD, BLUE_SOFT, DIAG135, FONT, FONT_MIRING, TEKS, TRACKING_KAPITAL, GUTTER, INK, RADIUS, S, SHADOW, TAP, VERT, WARNA } from '../theme';

const GRAD = BLUE_SOFT;

function Pill({
  label,
  icon,
  active,
  onPress,
}: {
  label: string;
  icon: IconName;
  active: boolean;
  onPress: () => void;
}) {
  const body = (
    <>
      <StrokeIcon name={icon} size={18} color={active ? '#fff' : '#3a4653'} />
      <Text style={[styles.pillText, active && styles.pillTextOn]}>{label}</Text>
    </>
  );
  return (
    // Bukan `disabled`: yang kepilih jadi dibacain "redup" sama VoiceOver.
    <Tap
      onPress={() => !active && onPress()}
      accessibilityRole="radio"
      accessibilityState={{ selected: active }}
      accessibilityLabel={label}
    >
      {active ? (
        <LinearGradient {...DIAG135} colors={GRAD} style={[styles.pill, styles.pillOn]}>
          {body}
        </LinearGradient>
      ) : (
        <View style={[styles.pill, styles.pillOff]}>{body}</View>
      )}
    </Tap>
  );
}

function Segmented<T extends string | number>({
  options,
  value,
  format = String,
  onChange,
}: {
  options: readonly T[];
  value: T;
  format?: (v: T) => string;
  onChange: (v: T) => void;
}) {
  return (
    <View style={styles.segment}>
      {options.map((o) =>
        o === value ? (
          <LinearGradient key={String(o)} {...DIAG135} colors={GRAD} style={[styles.seg, styles.segOn]}>
            <Text style={[styles.segText, styles.segTextOn]}>{format(o)}</Text>
          </LinearGradient>
        ) : (
          <Tap key={String(o)} style={styles.seg} onPress={() => onChange(o)}>
            <Text style={styles.segText}>{format(o)}</Text>
          </Tap>
        ),
      )}
    </View>
  );
}

const DRAFT_KOSONG = { premis: '', teks: '' };

/** Tinggi banner di bawah status bar. */
const BANNER = 232;
/**
 * Ruang cadangan di ATAS banner, buat ditarik-mentok (overscroll).
 *
 * 900 = lebih tinggi dari layar HP mana pun, jadi praktis nggak ada batas:
 * seberapa kuat pun ditarik, yang keangkat tetap banner + watermark, bukan
 * warna polos. Marquee-nya ngisi sendiri setinggi ini (jumlah barisnya dihitung
 * dari tinggi induk), jadi angka ini bebas diubah tanpa ada yang bolong.
 */
const ATAS = 900;

/** Pesan validasi kolom kosong. Ditaruh di satu tempat biar bisa dikenali lagi pas kolomnya diisi. */
const KOSONG = {
  produkAI: 'Isi dulu produknya. Itu bahan utama scriptnya.',
  produkManual: 'Isi dulu produknya biar gampang dicari di kalender.',
  teks: 'Scriptnya masih kosong.',
  kategori: 'Pilih kategori produknya dulu.',
  kategoriKustom: 'Tulis kategorinya dulu, misal: stik golf.',
};

export default function CreateScriptScreen({ nav }: { nav: Nav }) {
  const insets = useSafeAreaInsets();
  const pudar = usePudarScroll(120);
  /** ai = digenerate, manual = user ngetik sendiri. */
  const [mode, setMode] = useState<'ai' | 'manual'>('ai');
  const [produk, setProduk] = useState('');
  const [notes, setNotes] = useState('');
  // Sengaja kosong: dulu keisi Fashion, dan yang lupa ganti dapet script soal
  // baju buat botol minum (QA 2026-12-06). User wajib milih sendiri.
  const [kategori, setKategori] = useState('');
  /**
   * Kategori diketik sendiri. Lima pilihan bawaan nggak akan pernah nutupin
   * semua barang di TikTok Shop — "stik golf" nggak masuk satu pun, dan maksa
   * milih yang paling mirip bikin arahan kategori di prompt jadi ngaco.
   *
   * State sendiri, bukan ditebak dari "kategorinya nggak ada di daftar":
   * kalau ditebak, ngetik "Fashion" huruf per huruf bikin kotaknya ilang di
   * tengah jalan.
   */
  const [kustom, setKustom] = useState(false);
  const [tone, setTone] = useState(() => getSetelan().tone);
  /** Pil "Lainnya" di Tone lagi jadi kotak isian? Kembaran `kustom` buat kategori. */
  const [toneKustom, setToneKustom] = useState(false);
  /**
   * Gaya yang BENERAN dipakai — prompt dan kartu yang kesimpen baca ini, bukan
   * `tone` mentah. Pil "Lainnya" yang dibuka tapi nggak diketik ninggalin string
   * kosong; tanpa jaring ini prompt-nya dapet "GAYA: " kosong dan kartunya
   * kesimpen tanpa tone. Jatuh ke bawaan, dan yang dipakai sama di dua tempat.
   */
  const tonePakai = tone.trim() || DEFAULT_TONE;
  const [durasi, setDurasi] = useState<number>(() => getSetelan().durasi);
  const [variasi, setVariasi] = useState<number>(() => getSetelan().variasi);
  const [tanggal, setTanggal] = useState(nav.params.date ?? todayISO());
  /**
   * Jam syuting 'HH:MM'. Bukan cuma buat rapi: pengingat sebelum syuting
   * dihitung dari sini, dan dulu semua orang dapet jam yang sama dari setelan.
   */
  const [jam, setJam] = useState(FORM.jamMulai);
  const [jamSelesai, setJamSelesai] = useState(() => tambahJam(FORM.jamMulai, 60));
  /** User udah nyentuh jam selesai? Kalau belum, dia ngikut jam mulai. */
  const selesaiDiubah = useRef(false);
  /** Ikut disimpan ke Kalender HP? Default mati — biar app nggak tiba-tiba
   *  minta izin kalender di percobaan pertama tanpa diminta. */
  const [sinkron, setSinkron] = useState(false);

  /** Ganti jam mulai. Jam selesai ikut geser selama user belum ngatur sendiri. */
  const pilihJam = (v: string) => {
    setJam(v);
    if (!selesaiDiubah.current) setJamSelesai(tambahJam(v, 60));
  };
  /** Foto produk sebagai data URL. Ikut dikirim ke AI dan disimpan ke script. */
  const [foto, setFoto] = useState<string | null>(null);
  const [ambilFoto, setAmbilFoto] = useState(false);
  /** Isi script yang diketik sendiri (mode manual). */
  const [draft, setDraft] = useState(DRAFT_KOSONG);
  /** Berapa script per tanggal — jadi lencana angka di kalender formnya. */
  const semuaScript = useStore().scripts;
  const counts = countsByDate(semuaScript);
  const selesai = shotByDate(semuaScript);

  const [busy, setBusy] = useState<'analisa' | 'nulis' | null>(null);
  /** Sheet izin AI (5.1.2(i)) — muncul sekali sebelum data pertama ke OpenAI. */
  const [tanyaIzin, setTanyaIzin] = useState(false);
  const [progress, setProgress] = useState({ done: 0, total: 0 });
  const [error, setError] = useState<string | null>(null);
  /** Error terakhir artinya "AI butuh akun": tombol masuk ditampilin di bawahnya. */
  const [ajakMasuk, setAjakMasuk] = useState(false);
  const { user } = useAuth();
  /**
   * Jatah AI hari ini. Diintip sekali pas layar dibuka (nggak makan jatah);
   * sesudah itu angkanya ikut tiap jawaban AI. Tamu nggak bisa pakai AI.
   */
  const kuota = useKuotaAI(user && !user.local ? user.id : undefined);
  useEffect(() => {
    if (user && !user.local) muatKuota();
  }, [user?.id, user?.local]);
  const tingkat = kuota ? tingkatKuota(kuota, variasi) : 'aman';
  /** Pesan "masih kosong" ilang begitu kolomnya diisi, bukan nunggu tombol dipencet lagi. */
  const lepasKosong = (pesan: string[], v: string) => {
    if (v.trim()) setError((e) => (e && pesan.includes(e) ? null : e));
  };
  // Error dibacain VoiceOver begitu muncul.
  useEffect(() => umumkan(error), [error]);
  const [hasil, setHasil] = useState<Script[]>([]);
  const [copied, setCopied] = useState<string | null>(null);
  /** Kartu yang lagi dibuka: cuma dia yang nampilin tombol-tombolnya. */
  const [aktif, setAktif] = useState<string | null>(null);
  const [editId, setEditId] = useState<string | null>(null);
  useJagaIsi(editId, setError);

  /*
   * Isian yang belum jadi script disimpan di HP (QA ISSUE-015): app ketutup /
   * refresh di tengah ngetik dulu = isian ilang semua. Lihat lib/drafBikin.ts.
   */
  const pemilik = useRef(pemilikSekarang()).current;
  const drafKini: DrafBikin = {
    mode, produk, notes, kategori, kustom, tone, toneKustom, durasi, variasi,
    premis: draft.premis, teks: draft.teks,
  };
  /** Draf baru boleh ditulis setelah draf lama selesai dibaca — kalau nggak, form kosong nimpa duluan. */
  const [drafSiap, setDrafSiap] = useState(false);
  /** User udah ngetik sebelum draf lama kebaca? Kalau iya, ketikannya yang menang. */
  const disentuh = useRef(false);
  /** Isian persis waktu script jadi. Selama belum diubah lagi, nggak disimpan ulang. */
  const jadi = useRef<string | null>(null);
  useEffect(() => {
    if (!pemilik) return setDrafSiap(true);
    let batal = false;
    muatDraf(pemilik).then((d) => {
      if (batal) return;
      if (d && !disentuh.current) {
        setMode(d.mode);
        setProduk(d.produk);
        setNotes(d.notes);
        setKategori(d.kategori);
        setKustom(d.kustom);
        if (d.tone) setTone(d.tone);
        setToneKustom(d.toneKustom);
        if (DURASI.includes(d.durasi)) setDurasi(d.durasi);
        if (Number.isFinite(d.variasi)) setVariasi(clampVariasi(d.variasi));
        setDraft({ premis: d.premis, teks: d.teks });
      }
      setDrafSiap(true);
    });
    return () => {
      batal = true;
    };
  }, [pemilik]);
  const drafJson = JSON.stringify(drafKini);
  const drafAwal = useRef(drafJson).current;
  useEffect(() => {
    if (!drafSiap && drafJson !== drafAwal) disentuh.current = true;
  }, [drafJson, drafSiap, drafAwal]);
  const drafTerakhir = useRef<string | null>(null);
  useEffect(() => {
    if (!pemilik || !drafSiap || drafJson === jadi.current) return;
    drafTerakhir.current = drafJson;
    const t = setTimeout(() => {
      drafTerakhir.current = null;
      simpanDraf(pemilik, JSON.parse(drafJson));
    }, 400);
    return () => clearTimeout(t);
  }, [drafJson, drafSiap, pemilik]);
  // Layar ditutup sebelum jeda 400ms lewat: yang ketunda ditulis sekarang.
  useEffect(
    () => () => {
      if (pemilik && drafTerakhir.current) simpanDraf(pemilik, JSON.parse(drafTerakhir.current));
    },
    [pemilik],
  );
  /** Script udah jadi: draf dibuang. `sisa` = isian yang masih nongol di form. */
  const drafSelesai = (sisa: DrafBikin) => {
    jadi.current = JSON.stringify(sisa);
    drafTerakhir.current = null;
    if (pemilik) hapusDraf(pemilik);
  };

  /*
   * Script udah jadi & isian belum diubah: pencet tombol lagi bakal bikin batch
   * yang sama persis (dan makan kuota). Jadi tombolnya ganti peran: "Buat script
   * baru" = kosongin isian produk buat mulai lagi. Begitu isian diubah, balik
   * jadi "Buat script" (user sengaja mau versi lain).
   */
  const sudahJadi = mode === 'ai' && !busy && hasil.length > 0 && drafJson === jadi.current;
  const mulaiBaru = () => {
    setProduk('');
    setNotes('');
    setFoto(null);
    setHasil([]);
    setAktif(null);
    setEditId(null);
    setCopied(null);
    setError(null);
    setAjakMasuk(false);
    jadi.current = null;
    scroller.current?.scrollTo({ y: 0, animated: true });
  };

  // Batalin panggilan yang masih jalan kalau layar ditutup di tengah generate.
  const abort = useRef<AbortController | null>(null);
  useEffect(() => () => abort.current?.abort(), []);

  // Wawancara & hasil sama-sama muncul di bawah lipatan — tanpa ini user cuma
  // liat tombolnya berhenti loading dan ngira nggak kejadian apa-apa.
  const scroller = useRef<ScrollViewInstance>(null);
  // onLayout ngasih y relatif ke induk, jadi dua-duanya dicatat lalu dijumlah.
  const bodyTop = useRef(0);
  const anchor = useRef(0);
  const keHasil = () =>
    requestAnimationFrame(() =>
      scroller.current?.scrollTo({
        y: Math.max(0, bodyTop.current + anchor.current - 80),
        animated: true,
      }),
    );

  const pakaiFoto = async (dari: 'galeri' | 'kamera') => {
    if (ambilFoto) return;
    setAmbilFoto(true);
    try {
      const dapat = dari === 'galeri' ? await pilihDariGaleri() : await ambilDariKamera();
      if (dapat) {
        setFoto(dapat);
        setError(null);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Gagal ambil fotonya.');
    } finally {
      setAmbilFoto(false);
    }
  };

  /**
   * Pencet tombol = langsung nulis. Nggak ada tanya-jawab di tengah: satu layar
   * form yang berhenti buat nanya lagi itu langkah yang gampang ditinggal, dan
   * yang mau dia gali sekarang muat di kolom Notes.
   */
  const generate = async () => {
    if (busy) return;
    if (!produk.trim()) {
      setError(KOSONG.produkAI);
      return;
    }
    // Kategori nyetir dua hal di prompt: arahan sisi mana yang layak dijual, dan
    // kolam angle. Dikosongin bikin dua-duanya jatuh ke yang paling umum.
    if (!kategori.trim()) {
      setError(kustom ? KOSONG.kategoriKustom : KOSONG.kategori);
      return;
    }
    setAjakMasuk(false);
    // AI cuma buat akun Apple/Google (K-1). Tamu langsung diajak masuk, nggak
    // usah nunggu ditolak server.
    if (user?.local) {
      setError(PESAN_PERLU_LOGIN);
      setAjakMasuk(true);
      getarGagal();
      return;
    }
    // Belum pernah setuju = belum boleh ada satu byte pun yang berangkat.
    if (!getSetelan().izinAI) {
      setTanyaIzin(true);
      return;
    }
    setError(null);
    setCopied(null);
    setHasil([]);
    setAktif(null);
    setEditId(null);
    setBusy('analisa');
    setProgress({ done: 0, total: variasi });
    // Hasil muncul di bawah lipatan. Digulung DULUAN, bukan pas selesai, biar
    // yang keliatan sambil nunggu itu progresnya, bukan tombol yang diem.
    keHasil();
    const ctrl = new AbortController();
    abort.current = ctrl;
    const dibuat: Script[] = [];
    try {
      // Satu foto dipakai bareng semua variasi di batch ini — disimpan sekali,
      // dan di depan: kartunya nongol satu-satu, jadi nggak bisa nunggu beres.
      const fotoId = foto ? await simpanFoto(foto) : undefined;
      const { gagal } = await generateScripts({
        produk: produk.trim(),
        kategori,
        notes: notes.trim(),
        durasi,
        gaya: tonePakai,
        variasi,
        signal: ctrl.signal,
        onProgress: (done, total) => {
          // Panggilan pertamanya nandain TAHAP 1 udah kelar.
          setBusy('nulis');
          setProgress({ done, total });
        },
        // Kartunya dipasang begitu mendarat, bukan pas satu batch beres — yang
        // pertama nyampe ~10 detik, sisanya nyusul barengan.
        onScript: (d) => {
          if (ctrl.signal.aborted) return;
          const s = addScript({
            ...d,
            produk: produk.trim(),
            kategori,
            tone: tonePakai,
            durasi,
            date: tanggal,
            jam: fmtJam(jam) || undefined,
            jamSelesai: fmtJam(jamSelesai) || undefined,
            fotoId,
          });
          dibuat.push(s);
          setHasil((p) => [...p, s]);
        },
      });
      if (gagal) setError(gagal);
      if (dibuat.length) getarSukses();
      else if (gagal) getarGagal();
      if (sinkron && !ctrl.signal.aborted) await keKalenderHp(dibuat);
      if (dibuat.length && !ctrl.signal.aborted) tawarkanPengingat(scriptSekarang());
      if (dibuat.length) drafSelesai(drafKini);
    } catch (e) {
      if (ctrl.signal.aborted) return;
      setError(e instanceof LlmError ? e.message : 'Gagal generate. Coba lagi.');
      setAjakMasuk(perluLogin(e));
    } finally {
      if (!ctrl.signal.aborted) setBusy(null);
      abort.current = null;
    }
  };

  /** Mode manual: nggak manggil AI sama sekali, langsung disimpan. */
  const simpanManual = async () => {
    if (busy) return;
    if (!produk.trim()) {
      setError(KOSONG.produkManual);
      return;
    }
    if (!draft.teks.trim()) {
      setError(KOSONG.teks);
      return;
    }
    if (!kategori.trim()) {
      setError(kustom ? KOSONG.kategoriKustom : KOSONG.kategori);
      return;
    }
    setError(null);
    setBusy('nulis');
    try {
      const fotoId = foto ? await simpanFoto(foto) : undefined;
      const s = addScript({
        premis: draft.premis.trim() || produk.trim(),
        teks: draft.teks.trim(),
        // Bagian-bagiannya dikosongin, BUKAN dihapus dari tipe: script lama yang
        // udah kesimpen per bagian tetap harus kebaca sama penampil yang sama.
        hook: '',
        body: '',
        reveal: '',
        cta: '',
        produk: produk.trim(),
        kategori,
        tone: tonePakai,
        durasi,
        date: tanggal,
        jam: fmtJam(jam) || undefined,
        jamSelesai: fmtJam(jamSelesai) || undefined,
        fotoId,
        manual: true,
      });
      setHasil([s]);
      getarSukses();
      tawarkanPengingat(scriptSekarang());
      if (sinkron) await keKalenderHp([s]);
      setAktif(null);
      setEditId(null);
      setDraft(DRAFT_KOSONG);
      drafSelesai({ ...drafKini, premis: DRAFT_KOSONG.premis, teks: DRAFT_KOSONG.teks });
      keHasil();
    } catch {
      setError('Gagal nyimpen scriptnya. Coba lagi.');
    } finally {
      setBusy(null);
    }
  };

  /**
   * SATU acara buat SATU sesi, bukan satu per script: 3 variasi di jam yang
   * sama itu sekali syuting, bukan tiga janji beruntun di kalender. Id acaranya
   * ditempel ke semua script batch ini, jadi ganti jadwal dari mana pun tetap
   * ngubah acara yang itu juga.
   *
   * Gagalnya nggak ngebatalin apa-apa — scriptnya udah kesimpen duluan.
   */
  const keKalenderHp = async (list: Script[]) => {
    if (!list.length) return;
    try {
      const eventId = await keKalender(list[0]);
      for (const x of list) updateScript(x.id, { eventId });
    } catch (e) {
      setError(e instanceof AgendaError ? e.message : 'Scriptnya kesimpen, tapi gagal masuk Kalender HP.');
    }
  };

  const copy = async (s: Script) => {
    await Clipboard.setStringAsync(asPlainText(s));
    setCopied(s.id);
    getarRingan();
  };

  const hapus = (s: Script) => {
    Alert.alert(`Hapus script "${s.produk}"?`, s.eventId
      ? 'Script ini hilang permanen, acaranya di Kalender HP juga dihapus. Video di Galeri tetap ada.'
      : 'Script ini hilang permanen. Video di Galeri tetap ada.', [
      { text: 'Batal', style: 'cancel' },
      {
        text: 'Hapus script',
        style: 'destructive',
        onPress: () => {
          removeScript(s.id);
          hapusAcara(s.eventId, scriptSekarang());
          setHasil((p) => p.filter((x) => x.id !== s.id));
        },
      },
    ]);
  };

  /**
   * Lapor hasil AI (App Review 1.2: app pembuat konten AI wajib punya cara
   * melaporkan konten yang nggak pantas). Lewat email support — isi scriptnya
   * ikut, jadi bisa dicek — lalu scriptnya disingkirkan dari jadwal.
   */
  const lapor = (s: Script) => {
    Alert.alert(
      'Laporkan script ini?',
      'Kalau isinya nggak pantas, menyesatkan, atau ngawur, kabari kami biar AI-nya dibenerin. Script ini juga dihapus dari jadwalmu.',
      [
        { text: 'Batal', style: 'cancel' },
        {
          text: 'Laporkan',
          style: 'destructive',
          onPress: async () => {
            const isi = `Script yang dilaporkan:\n\n${asPlainText(s)}\n\nAlasan (opsional):\n`;
            const url = `mailto:${LINK.support}?subject=${encodeURIComponent('Lapor hasil AI Affili')}&body=${encodeURIComponent(isi)}`;
            removeScript(s.id);
            hapusAcara(s.eventId, scriptSekarang());
            setHasil((p) => p.filter((x) => x.id !== s.id));
            await Linking.openURL(url).catch(() =>
              Alert.alert('Script udah dihapus', `Kirim laporanmu ke ${LINK.support}, ya.`),
            );
          },
        },
      ],
    );
  };

  /**
   * Edit ditulis langsung ke store, bukan ditahan sampai tombol "simpan".
   * Layar ini gampang ditinggal (pindah tab, buka kalender), dan edit yang cuma
   * ada di state lokal bakal ilang tanpa peringatan.
   */
  const editIsi = (id: string, field: Field | 'caption', value: string) => {
    setHasil((p) => p.map((x) => (x.id === id ? { ...x, [field]: value } : x)));
    updateScript(id, { [field]: value });
  };

  return (
    <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView
        ref={scroller}
        contentContainerStyle={styles.isi}
        onScroll={pudar.onScroll}
        scrollEventThrottle={16}
        showsVerticalScrollIndicator={false}
        // SENGAJA nggak dikasih latar sendiri. Tarik-mentok nampilin latar
        // ScrollView, dan satu warna nggak bisa bener buat dua ujung: yang ATAS
        // butuh warna banner, yang BAWAH butuh warna borang. Ujung atas udah
        // dipegang bannernya sendiri (marginTop: -ATAS, 900px), jadi yang tersisa
        // cuma ujung bawah — dan itu diladenin `screen` yang warnanya sama
        // persis sama `body`.
        keyboardShouldPersistTaps="handled"
      >
        {/* Header banner.
            Bannernya SENDIRI yang diterusin ke atas sejauh ATAS lewat margin
            negatif — bukan lagi ditambal View polos. Tambalan warna doang bikin
            polanya berhenti mendadak pas layarnya ditarik mentok ke atas: warnanya
            nyambung, "SCRIPT"-nya putus. Sekarang gradien + watermark isi ruang
            itu juga, jadi ditarik sejauh apa pun keliatannya nyambung terus. */}
        <LinearGradient
          {...VERT}
          colors={['#e5f0fa', '#e5f0fa', '#eef5fc']}
          // Ruang cadangan atas dikunci rata #e5f0fa; gradien aslinya baru mulai
          // di batas banner, jadi warna yang keliatan pas diam persis kayak dulu.
          locations={[0, ATAS / (ATAS + BANNER + insets.top), 1]}
          style={[styles.header, { height: ATAS + BANNER + insets.top, marginTop: -ATAS }]}
        >
          <Marquee phrase="SCRIPT   " angle={-20} speed={26} style={styles.watermark} />
          {/* Scrim: bagian bawah banner dipudarin ke warna body, biar maskot
              punya alas bersih dan sambungannya nggak berupa garis keras. */}
          <LinearGradient
            {...VERT}
            colors={['rgba(246,250,255,0)', 'rgba(246,250,255,0.7)', '#f6faff']}
            locations={[0, 0.55, 1]}
            style={styles.scrim}
          />
          <Image
            source={require('../assets/mascots/cs-mascot.webp')}
            // INI knob naik-turunnya. Balik lagi ke 30 setelah bolak-balik
            // turun 16 lalu naik 8 dua kali.
            style={[styles.mascot, { top: ATAS + insets.top + -18 }]}
            contentFit="contain"
            contentPosition="top"
          />
        </LinearGradient>

        <View
          style={[styles.body, { paddingBottom: insets.bottom + 40 }]}
          onLayout={(e) => (bodyTop.current = e.nativeEvent.layout.y)}
        >
          {/* Pilih cara bikinnya dulu — sisa formnya nyesuain. */}
          <View style={styles.modeRow}>
            {(
              [
                ['ai', 'Bikin pakai AI'],
                ['manual', 'Tulis sendiri'],
              ] as const
            ).map(([id, judul]) => {
              const on = mode === id;
              return (
                <Tap
                  key={id}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: on }}
                  style={[styles.modeCard, on && styles.modeCardOn]}
                  onPress={() => {
                    setMode(id);
                    setError(null);
                  }}
                >
                  <Text style={[styles.modeTitle, on && styles.modeTitleOn]}>{judul}</Text>
                </Tap>
              );
            })}
          </View>

          {/*
            Mode TULIS SENDIRI naruh scriptnya PALING ATAS, di atas Produk dkk.

            Urutan borang itu urutan mikir. Di mode AI, produk & kategori emang
            bahan yang harus ada duluan — AI-nya nggak bisa nulis tanpa itu. Di
            mode tulis sendiri kebalikannya: scriptnya udah ada di kepala (atau
            udah kesalin dari tempat lain), dan yang mau dilakuin pertama itu
            NUANGIN, bukan ngisi label. Sisa borangnya jadi pelengkap — dan
            emang cuma buat nyari lagi di kalender nanti.

            Judul dulu, baru isinya — urutan yang sama kayak nulis di mana pun.

            Nggak ada logika posisi di sini: bloknya cuma ada di mode manual,
            jadi mindahin JSX-nya ke atas udah cukup. Mode AI nggak keganggu.
          */}
          {mode === 'manual' ? (
            <>
              <Text style={[styles.label, styles.labelSpaced]}>Judul script</Text>
              <TextInput
                value={draft.premis}
                onChangeText={(v) => setDraft((p) => ({ ...p, premis: v }))}
                placeholder="Opsional"
                accessibilityLabel="Judul script"
                maxLength={120}
                placeholderTextColor={INK.muted}
                style={[styles.input, styles.textfield]}
                editable={!busy}
              />

              <Text style={[styles.label, styles.labelSpaced]}>Isi script</Text>
              {/* Satu kotak bebas, BUKAN empat bagian berlabel. Struktur
                  hook/alur/reveal/cta itu punya script AI — prompt, validator,
                  dan aturan rasanya semua nyantol ke situ. Buat yang ngetik
                  sendiri, struktur yang sama cuma jadi kotak yang harus diisi
                  walau cara mikirnya beda. */}
              <TextInput
                value={draft.teks}
                onChangeText={(v) => {
                  setDraft((p) => ({ ...p, teks: v }));
                  lepasKosong([KOSONG.teks], v);
                }}
                multiline
                placeholder="Tulis scriptmu…"
                accessibilityLabel="Isi script"
                maxLength={10000}
                placeholderTextColor={INK.muted}
                style={[styles.input, styles.textarea, styles.manualTeks]}
                editable={!busy}
              />
            </>
          ) : null}

          <Text style={[styles.label, styles.labelSpaced]}>Produk</Text>
          <TextInput
            value={produk}
            onChangeText={(v) => {
              setProduk(v);
              lepasKosong([KOSONG.produkAI, KOSONG.produkManual], v);
            }}
            multiline
            placeholder="Kaos oversized katun, 89rb"
            accessibilityLabel="Produk"
            maxLength={300}
            placeholderTextColor={INK.muted}
            style={[styles.input, styles.textarea]}
            editable={!busy}
          />

          {/* Foto produk — dibaca AI, dan nempel di script biar kelihatan pas
              mau syuting. */}
          <Text style={[styles.label, styles.labelSpaced]}>
            Foto produk <Text style={styles.optional}>opsional</Text>
          </Text>
          {foto ? (
            <View style={styles.fotoWrap}>
              <Image source={{ uri: foto }} style={styles.fotoPreview} contentFit="cover" />
              <View style={styles.fotoSide}>
                <Text style={styles.fotoNote}>Buat pengingat pas syuting.</Text>
                <View style={styles.fotoAksi}>
                  <Tap onPress={() => pakaiFoto('galeri')} disabled={ambilFoto}>
                    <Text style={styles.fotoGantiText}>Ganti</Text>
                  </Tap>
                  <Tap
                    onPress={() =>
                      Alert.alert('Hapus foto produk?', 'Fotonya dilepas dari script ini.', [
                        { text: 'Batal', style: 'cancel' },
                        { text: 'Hapus foto', style: 'destructive', onPress: () => setFoto(null) },
                      ])
                    }
                  >
                    <Text style={styles.fotoHapusText}>Hapus foto</Text>
                  </Tap>
                </View>
              </View>
            </View>
          ) : (
            <View style={styles.fotoRow}>
              <Tap style={styles.fotoBtn} disabled={ambilFoto} onPress={() => pakaiFoto('galeri')}>
                <StrokeIcon name="image" size={19} color={WARNA.aksen} />
                <Text style={styles.fotoBtnText}>Dari galeri</Text>
              </Tap>
              <Tap style={styles.fotoBtn} disabled={ambilFoto} onPress={() => pakaiFoto('kamera')}>
                <StrokeIcon name="camera" size={19} color={WARNA.aksen} />
                <Text style={styles.fotoBtnText}>Motret</Text>
              </Tap>
            </View>
          )}

          <Text style={[styles.label, styles.labelSpaced]}>Kategori</Text>
          <View style={styles.pillRow}>
            {KATEGORI.map((k) => (
              <Pill
                key={k.label}
                {...k}
                active={!kustom && kategori === k.label}
                onPress={() => {
                  setKustom(false);
                  setKategori(k.label);
                  lepasKosong([KOSONG.kategori, KOSONG.kategoriKustom], k.label);
                }}
              />
            ))}
            {/* Pil "Lainnya" yang ditekan BERUBAH jadi kotak isiannya, bukan
                munculin kotak baru di bawah barisan. Satu elemen, bentuknya tetep
                pil, jadi barisan pilihannya nggak keliatan patah. */}
            {kustom ? (
              <LinearGradient
                {...DIAG135}
                colors={GRAD}
                style={[styles.pill, styles.pillOn, styles.pillKustom]}
              >
                <StrokeIcon name="pencil" size={18} color="#fff" />
                <TextInput
                  value={kategori}
                  onChangeText={(v) => {
                    setKategori(v);
                    lepasKosong([KOSONG.kategori, KOSONG.kategoriKustom], v);
                  }}
                  placeholder="Tulis kategorinya"
                  accessibilityLabel="Kategori lain"
                  maxLength={40}
                  placeholderTextColor="#ffffff"
                  style={styles.pillInput}
                  editable={!busy}
                  autoFocus
                  returnKeyType="done"
                />
              </LinearGradient>
            ) : (
              <Pill
                label="Lainnya"
                icon="pencil"
                active={false}
                onPress={() => {
                  setKustom(true);
                  // Dikosongin, bukan mewarisi kategori lama: pilnya kebuka dalam
                  // keadaan siap diketik.
                  setKategori('');
                }}
              />
            )}
          </View>

          <Text style={[styles.label, styles.labelSpaced]}>Tone</Text>
          <View style={styles.pillRow}>
            {TONE.map((t) => (
              <Pill
                key={t.id}
                label={t.label}
                icon={t.icon}
                active={!toneKustom && tone === t.id}
                onPress={() => {
                  setToneKustom(false);
                  setTone(t.id);
                }}
              />
            ))}
            {/* Pola yang sama persis kayak "Lainnya" di Kategori: pilnya BERUBAH
                jadi kotak isian, bukan munculin kotak baru di bawah barisan.
                Lima tone bawaan nggak nutup semua cara orang ngomong — dan yang
                diketik di sini nyampe ke prompt apa adanya sebagai nama gaya. */}
            {toneKustom ? (
              <LinearGradient
                {...DIAG135}
                colors={GRAD}
                style={[styles.pill, styles.pillOn, styles.pillKustom]}
              >
                <StrokeIcon name="pencil" size={18} color="#fff" />
                <TextInput
                  value={tone}
                  onChangeText={setTone}
                  placeholder="Tulis tone-nya"
                  accessibilityLabel="Tone lain"
                  maxLength={40}
                  placeholderTextColor="#ffffff"
                  style={styles.pillInput}
                  editable={!busy}
                  autoFocus
                  returnKeyType="done"
                />
              </LinearGradient>
            ) : (
              <Pill
                label="Lainnya"
                icon="pencil"
                active={false}
                onPress={() => {
                  setToneKustom(true);
                  // Dikosongin, bukan mewarisi tone lama: pilnya kebuka dalam
                  // keadaan siap diketik.
                  setTone('');
                }}
              />
            )}
          </View>

          {mode === 'ai' ? (
            <>
              {/* Satu-satunya jalan masuk buat hal yang cuma orang yang MEGANG
                  barangnya tau — dulu digali lewat tanya-jawab sebelum generate.
                  Ajakannya ditaruh di sub-label, BUKAN di placeholder: placeholder
                  panjang bikin kotaknya melar enam baris dan tetep nggak dibaca. */}
              <Text style={[styles.label, styles.labelSpaced]}>
                Catatan <Text style={styles.optional}>opsional</Text>
              </Text>
              <TextInput
                value={notes}
                onChangeText={setNotes}
                multiline
                placeholder="Bahan, ukuran, yang bikin beda"
                accessibilityLabel="Catatan produk"
                maxLength={1000}
                placeholderTextColor={INK.muted}
                style={[styles.input, styles.textarea]}
                editable={!busy}
              />
            </>
          ) : null}

          <View style={styles.twoCol}>
            <View style={styles.col}>
              <Text style={[styles.label, styles.labelTight]}>Durasi</Text>
              <Segmented options={DURASI} value={durasi} format={(d) => `${d}s`} onChange={setDurasi} />
            </View>
            {/* Mode manual nggak punya "jumlah variasi" — kolomnya dibuang,
                bukan dikosongin, biar segmen Durasi dapet lebar penuh dan tiap
                pilihan lewat 44pt. */}
            {mode === 'ai' ? (
              <View style={styles.col}>
                <Text style={[styles.label, styles.labelTight]}>Jumlah variasi</Text>
                <InputJumlah label="Jumlah variasi" nilai={variasi} min={VARIASI_MIN} maks={VARIASI_MAX} onUbah={setVariasi} />
              </View>
            ) : null}
          </View>

          <Text style={[styles.label, styles.labelSpaced]}>Jadwal syuting</Text>
          <View style={styles.jadwal}>
            <JadwalPicker
              tanggal={tanggal}
              jam={jam}
              jamSelesai={jamSelesai}
              onTanggal={setTanggal}
              onJam={pilihJam}
              onSelesai={(v) => {
                selesaiDiubah.current = true;
                setJamSelesai(v);
              }}
              counts={counts}
              selesai={selesai}
              minIso={todayISO()}
              disabled={!!busy}
            />

            {/* Ceklis di sini, bukan tombol di detail script: waktu milih tanggal
                & jam itu satu-satunya momen kamu emang lagi mikirin jadwal. */}
            <Tap
              style={styles.sinkron}
              onPress={() => setSinkron((v) => !v)}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: sinkron }}
            >
              <View style={[styles.kotakCek, sinkron && styles.kotakCekOn]}>
                {sinkron ? <CheckIcon size={13} color="#fff" /> : null}
              </View>
              <View style={styles.sinkronTeks}>
                <Text style={styles.sinkronJudul}>Simpan ke Kalender HP</Text>
              </View>
            </Tap>
          </View>

          {mode === 'ai' && !aiTersedia ? (
            // Bahasa user, bukan instruksi developer. Soal .env & API key cuma
            // berguna buat yang megang kodenya, dan itu bukan user app ini.
            <Text style={styles.warn}>
              Bikin pakai AI lagi nggak tersedia. Kamu masih bisa pakai{' '}
              <Text style={styles.mono}>Tulis sendiri</Text> di atas.
            </Text>
          ) : null}
          {mode === 'ai' && kuota && tingkat !== 'aman' && !busy ? (
            // Peringatan SEBELUM mencet, bukan cuma error setelah ditolak server.
            <View style={[styles.jatah, tingkat === 'habis' && styles.jatahHabis]} accessibilityRole="alert">
              <Text style={[styles.jatahTeks, tingkat === 'habis' && styles.jatahTeksHabis]}>
                {tingkat === 'habis'
                  ? `Jatah AI hari ini udah habis. Balik penuh jam ${jamReset(kuota)}. Kamu masih bisa pakai Tulis sendiri.`
                  : sisaKuota(kuota) <= variasi
                    ? `Jatah AI tinggal ${sisaKuota(kuota)}, cukup buat ${Math.max(0, sisaKuota(kuota) - 1)} script lagi. Kurangi jumlah variasi, atau lanjut besok jam ${jamReset(kuota)}.`
                    : `Jatah AI hari ini tinggal ${sisaKuota(kuota)}.`}
              </Text>
              <Tap
                onPress={() => nav.push('akun', { bagian: 'jatahAI' })}
                hitSlop={8}
                style={styles.jatahLink}
                accessibilityRole="button"
              >
                <Text style={[styles.jatahLinkTeks, tingkat === 'habis' && styles.jatahTeksHabis]}>Lihat sisa</Text>
              </Tap>
            </View>
          ) : null}
          {/* Pesan "jatah habis" dari server dobel sama peringatan di atas. */}
          {error && !(tingkat === 'habis' && error.startsWith('Jatah AI')) ? <Text style={styles.error}>{error}</Text> : null}
          {error && ajakMasuk && mode === 'ai' ? (
            // Tamu: alur "Daftar" yang sama kayak di layar Akun (script tamu
            // ditawarin pindah setelah masuk). Akun yang sesinya habis: keluar
            // ke layar masuk, script di HP nggak kesentuh.
            <Tap
              style={styles.masukBtn}
              onPress={() => (user?.local ? daftarDariTamu() : signOut())}
              accessibilityRole="button"
            >
              <Text style={styles.masukBtnText}>{user?.local ? 'Masuk atau daftar' : 'Masuk lagi'}</Text>
            </Tap>
          ) : null}

          <View onLayout={(e) => (anchor.current = e.nativeEvent.layout.y)} />
          <Tap
            tekan
            onPress={sudahJadi ? mulaiBaru : mode === 'ai' ? generate : simpanManual}
            disabled={!!busy}
          >
            <LinearGradient {...DIAG135} colors={BLUE_GRAD} style={[styles.cta, !!busy && styles.ctaBusy]}>
              {busy ? <ActivityIndicator color="#fff" /> : <SparkleIcon />}
              <Text style={styles.ctaText}>
                {mode === 'manual'
                  ? busy
                    ? 'Nyimpen…'
                    : 'Simpan script'
                  : busy === 'analisa'
                    ? 'Baca produknya…'
                    : busy === 'nulis'
                      ? `Nulis script ${progress.done}/${progress.total}…`
                      : sudahJadi
                        ? 'Bikin script baru'
                        : 'Bikin script'}
              </Text>
            </LinearGradient>
          </Tap>

          {hasil.length || (busy && mode === 'ai') ? (
            <View style={styles.results}>
              {hasil.length ? (
                <Text style={styles.savedNote}>
                  {hasil.length} script masuk jadwal {fmtShort(fromISO(tanggal))}
                </Text>
              ) : null}

              {hasil.map((s) => {
                const buka = aktif === s.id;
                const edit = editId === s.id;
                return (
                  <Muncul key={s.id}>
                  <Tap
                    dim={1}
                    // Pas lagi ngedit, pencetan di luar kotak isian jangan nutup
                    // kartunya — user masih di tengah ngetik.
                    onPress={() => !edit && setAktif(buka ? null : s.id)}
                    style={[styles.card, buka && styles.cardOn]}
                    // Kartu sepencet buat mata, tapi buat VoiceOver satu Pressable
                    // = satu elemen, dan tombol + kotak isian di dalamnya nggak
                    // kejangkau. Jadi kartunya dibuka; buka-tutupnya dipegang judul.
                    accessible={false}
                  >
                    <View
                      accessible
                      accessibilityRole="button"
                      accessibilityLabel={`${s.premis}${s.sasaran ? `, buat ${s.sasaran}` : ''}`}
                      accessibilityHint={buka ? 'Tutup script' : 'Buka script'}
                      accessibilityState={{ expanded: buka }}
                      onAccessibilityTap={() => !edit && setAktif(buka ? null : s.id)}
                    >
                      {/* Judul di baris sendiri: dulu dia diapit tombol-tombol,
                          kotaknya jadi sempit banget, dan kata panjang kepotong di
                          tengah. Sekarang selebar kartu, maksimal dua baris. */}
                      <View style={styles.tag}>
                        <Text style={styles.tagText} numberOfLines={2}>
                          {s.premis}
                        </Text>
                      </View>
                      {/* Angle ini ngomong ke siapa. Ditampilin biar user tau apa
                          yang lagi dia uji, bukan cuma dapet teks jadi. */}
                      {s.sasaran ? <Text style={styles.tagSasaran}>buat {s.sasaran}</Text> : null}
                    </View>

                    {buka ? (
                      <View style={styles.cardActions}>
                        <Tap
                          style={styles.iconBtn}
                          onPress={() => nav.select('calendar', { date: s.date, scriptId: s.id })}
                          accessibilityLabel="Buka di kalender"
                        >
                          <CalendarIcon size={18} color={WARNA.aksen} />
                        </Tap>
                        <Tap
                          style={styles.iconBtn}
                          onPress={() => nav.push('record', { scriptId: s.id })}
                          accessibilityLabel="Rekam script ini"
                        >
                          <CameraIcon size={18} color={WARNA.aksen} />
                        </Tap>
                        <Tap
                          style={[styles.iconBtn, edit && styles.iconBtnOn]}
                          onPress={() => setEditId(edit ? null : s.id)}
                          accessibilityLabel={edit ? 'Selesai edit' : 'Edit isi script'}
                          accessibilityState={{ selected: edit }}
                        >
                          <StrokeIcon
                            name="pencil"
                            size={17}
                            color={edit ? '#fff' : WARNA.aksen}
                          />
                        </Tap>
                        <Tap style={styles.iconBtn} onPress={() => hapus(s)} accessibilityLabel="Hapus script">
                          <StrokeIcon name="trash" size={18} color={WARNA.bahaya} />
                        </Tap>
                        <Tap style={styles.copyBtn} onPress={() => copy(s)}>
                          {copied === s.id ? (
                            <CentangGambar aktif gambarSaatMuncul size={16} color={WARNA.sukses} />
                          ) : (
                            <CopyIcon />
                          )}
                          <Text style={styles.copyText}>{copied === s.id ? 'Tersalin' : 'Salin'}</Text>
                        </Tap>
                      </View>
                    ) : null}

                    <View style={styles.cardBody}>
                      <ScriptSections
                        script={s}
                        edit={edit}
                        onChange={(field, value) => editIsi(s.id, field, value)}
                        labelStyle={styles.secLabel}
                        bodyStyle={styles.secBody}
                        inputStyle={styles.secInput}
                        visualStyle={styles.visual}
                        gap={16}
                      />
                      {/* Caption ikut kegenerate bareng scriptnya, jadi bisa
                          dibenerin di sini juga — bukan cuma di detail. */}
                      <View style={styles.capWrap}>
                        <CaptionBox
                          caption={s.caption}
                          hashtag={s.hashtag}
                          edit={edit}
                          onCaption={(v) => editIsi(s.id, 'caption', v)}
                          onHashtag={(tags) => {
                            setHasil((p) => p.map((x) => (x.id === s.id ? { ...x, hashtag: tags } : x)));
                            updateScript(s.id, { hashtag: tags });
                          }}
                          labelStyle={styles.secLabel}
                          bodyStyle={styles.secBody}
                          inputStyle={styles.secInput}
                          tagStyle={styles.capTag}
                          gap={16}
                        />
                      </View>
                      {!s.manual ? (
                        <Tap
                          style={styles.lapor}
                          onPress={() => lapor(s)}
                          accessibilityLabel="Laporkan hasil AI ini"
                        >
                          <Text style={styles.laporText}>Laporkan hasil AI</Text>
                        </Tap>
                      ) : null}
                    </View>

                    {edit ? (
                      <Tap style={styles.doneBtn} onPress={() => setEditId(null)}>
                        <Text style={styles.doneText}>Selesai ngedit</Text>
                      </Tap>
                    ) : null}
                  </Tap>
                  </Muncul>
                );
              })}
              {busy && mode === 'ai'
                ? Array.from({ length: Math.max(0, Math.min(3, progress.total - hasil.length)) }, (_, k) => (
                    <KerangkaScript key={`k${k}`} />
                  ))
                : null}
            </View>
          ) : null}
        </View>
      </ScrollView>

      {/* Di luar ScrollView biar nggak ikut ketarik pas halaman di-bounce.
          Lihat catatan kembarannya di CalendarScreen. */}
      <IzinAI
        visible={tanyaIzin}
        onSetuju={() => {
          ubahSetelan({ izinAI: true });
          setTanyaIzin(false);
          generate();
        }}
        onTolak={() => {
          setTanyaIzin(false);
          setMode('manual');
          setError(null);
        }}
      />
      <PudarAtas warna="#f6faff" tinggi={insets.top + 76} tampil={pudar.tampil} />
      <BackButton
        onPress={nav.back}
        top={insets.top + S.sm}
      />
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#f6faff' },

  header: { overflow: 'hidden' },
  scrim: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 120 },
  watermark: {
    fontFamily: FONT_MIRING.extrabold,
    fontSize: TEKS.judul,
    lineHeight: 40,
    letterSpacing: 1,
    color: '#9cc4ec',
    opacity: 0.45,
  },
  // Digedein ~27% dari 192x329 — di ukuran lama dia ilang ketelen banner yang
  // lebar. Bannernya ikut ditinggiin (200 -> 232) biar bagian yang keliatan
  // tetap ~200px: kepala sampai pinggang, kakinya kepotong tepi bawah.
  /**
   * +45%, berporos di tepi ATAS kotak. Gambarnya nempel ke tepi itu
   * (`contentPosition="top"`), jadi yang digedein numbuh KE BAWAH sementara
   * kepalanya tetap di garis yang sama — sisi bawahnya emang udah kepotong tepi
   * banner, jadi nggak ada yang ilang. Naik-turunnya diatur dari `top` di JSX,
   * bukan dari sini.
   */
  /**
   * 244x418 yang udah dikali 1.45 (hasil setelan tangan), ditulis LANGSUNG di
   * width/height, bukan lewat `transform: scale`.
   *
   * Bedanya ketajaman: `scale` ngegedein hasil render yang udah jadi — gambar
   * dirender seukuran kotak dulu, baru layernya ditarik 1.45x, jadi detail yang
   * ada di file kebuang duluan. Ditulis di ukuran kotaknya, gambarnya diresample
   * sekali langsung ke ukuran akhir.
   *
   * Ini SEMPAT dicoba waktu asetnya masih 315px dan nggak kelihatan bedanya —
   * wajar, dua jalur sama-sama kehabisan piksel. Sekarang asetnya 1102px, jadi
   * jalur mana yang dipakai baru ngefek.
   *
   * Rasio kotak dijaga sama persis (0.584) supaya `contain` ngasih hasil yang
   * identik: kepala nempel tepi atas, naik-turun tetap dari `top` di JSX.
   */
  mascot: { position: 'absolute', pointerEvents: 'none', alignSelf: 'center', width: 389, height: 667 },

  /** Isi ScrollView minimal setinggi layar — lihat `body`. */
  isi: { flexGrow: 1 },
  // Warnanya dipasang di sini, bukan diwarisin dari layar: latar ScrollView
  // sekarang kepakai buat nutup area tarik-mentok.
  //
  // `flexGrow` biar dia mekar ngisi sisa layar waktu borangnya pendek. Tanpa
  // itu latarnya berhenti tepat di bawah tombol dan sisanya nampilin warna
  // tarik-mentok — kelihatan sebagai garis sambungan yang melintang.
  body: {
    flexGrow: 1,
    paddingHorizontal: GUTTER,
    paddingTop: S.xl + 2,
    backgroundColor: '#f6faff',
  },
  label: { fontFamily: FONT.extrabold, fontSize: TEKS.besar, color: '#1f2937' },
  optional: { fontFamily: FONT.medium, fontSize: TEKS.keterangan, color: INK.muted },
  labelSpaced: { marginTop: S.xxl - 4, marginBottom: S.md },
  labelTight: { marginBottom: S.md },

  modeRow: { flexDirection: 'row', gap: S.md },
  modeCard: {
    flex: 1,
    borderRadius: RADIUS.panel,
    borderWidth: 1.5,
    borderColor: '#e4ebf2',
    backgroundColor: '#fff',
    paddingHorizontal: S.lg,
    paddingVertical: S.lg - 2,
    // Isinya tinggal judul, jadi ditengahin: kebaca sebagai dua pilihan
    // setara, bukan kartu yang isinya kurang.
    alignItems: 'center',
  },
  modeCardOn: {
    borderColor: WARNA.aksenIsi,
    backgroundColor: '#eef6ff',
    boxShadow: SHADOW.sm,
  },
  modeTitle: { fontFamily: FONT.extrabold, fontSize: TEKS.isi, color: '#3a4653' },
  modeTitleOn: { color: '#1e6cbb' },

  input: {
    marginTop: S.md,
    borderRadius: RADIUS.field,
    borderWidth: 1,
    borderColor: '#e8eef5',
    backgroundColor: '#fff',
    fontFamily: FONT.regular,
    fontSize: TEKS.isi,
    color: '#2b3440',
    boxShadow: SHADOW.sm,
  },
  /**
   * Pil "Lainnya" waktu jadi kotak isian. flexGrow bikin dia makan sisa lebar
   * baris; minWidth bikin dia pindah ke baris sendiri kalau sisanya kesempitan —
   * kotak ketik selebar 60pt nggak ada gunanya.
   */
  pillKustom: { flexGrow: 1, minWidth: 190 },

  /** Lebih tinggi dari textarea biasa: ini seluruh script, bukan catatan. */
  /**
   * Numpang `textarea` — yang beda cuma tingginya.
   *
   * Dulu gaya ini berdiri sendiri dan cuma punya `paddingTop`, jadi teksnya
   * nempel ke tepi kiri kotaknya sementara kotak isian lain di borang yang sama
   * punya sisipan 16 di semua sisi. Sekarang sisipan kotak isian cuma ditulis
   * di SATU tempat, dan yang di sini nggak bisa lagi ketinggalan sendirian.
   */
  manualTeks: { minHeight: 260 },

  /** Panel jadwal: kalender + rentang jam, satu kotak biar kebaca satu urusan. */
  jadwal: {
    backgroundColor: '#fff',
    borderWidth: 1.5,
    borderColor: '#e4ebf2',
    borderRadius: RADIUS.panel,
    padding: S.lg,
  },
  sinkron: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: S.md,
    marginTop: S.lg,
    paddingTop: S.lg,
    borderTopWidth: 1,
    borderTopColor: '#eef2f7',
  },
  kotakCek: {
    width: 22,
    height: 22,
    borderRadius: 7,
    borderWidth: 1.8,
    borderColor: WARNA.garisKontrol,
    alignItems: 'center',
    justifyContent: 'center',
  },
  kotakCekOn: { backgroundColor: WARNA.aksenIsi, borderColor: WARNA.aksenIsi },
  sinkronTeks: { flex: 1 },
  sinkronJudul: { fontFamily: FONT.bold, fontSize: TEKS.isi, color: '#1f2937' },
  pillInput: {
    flex: 1,
    // minWidth:0 wajib, kalau nggak teks panjang nembus keluar pilnya.
    minWidth: 0,
    // padding 0: TextInput bawaan iOS punya sisipan sendiri, dan itu bikin
    // pilnya lebih jangkung dari pil sebelahnya.
    padding: 0,
    fontFamily: FONT.bold,
    fontSize: TEKS.isi,
    color: '#fff',
  },
  textarea: { padding: 16, minHeight: 96, lineHeight: 22, textAlignVertical: 'top' },
  textfield: { marginTop: 0, minHeight: 56, paddingHorizontal: 16, paddingVertical: 16 },

  fotoRow: { flexDirection: 'row', gap: S.md },
  fotoBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: S.sm,
    minHeight: 52,
    borderRadius: RADIUS.field,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: '#c6ddf2',
    backgroundColor: '#fff',
  },
  fotoBtnText: { fontFamily: FONT.bold, fontSize: TEKS.kecil, color: WARNA.aksen },
  fotoWrap: {
    flexDirection: 'row',
    gap: S.md + 2,
    padding: S.md,
    borderRadius: RADIUS.panel,
    borderWidth: 1,
    borderColor: '#e8eef5',
    backgroundColor: '#fff',
  },
  // Garis tipis hitam 10% biar foto produk berlatar putih tetap punya tepi.
  fotoPreview: {
    width: 92,
    height: 92,
    borderRadius: RADIUS.control,
    backgroundColor: '#eef2f7',
    outlineWidth: 1,
    outlineColor: 'rgba(0,0,0,0.1)',
    outlineOffset: -1,
  },
  fotoSide: { flex: 1, justifyContent: 'center', gap: S.sm },
  fotoNote: { fontFamily: FONT.regular, fontSize: TEKS.mikro, lineHeight: 17, color: INK.muted },
  fotoAksi: { flexDirection: 'row', alignItems: 'center', gap: S.lg },
  fotoGantiText: { fontFamily: FONT.bold, fontSize: TEKS.keterangan, color: WARNA.aksen },
  lapor: { alignSelf: 'flex-start', minHeight: TAP, justifyContent: 'center' },
  laporText: { fontFamily: FONT.semibold, fontSize: TEKS.keterangan, color: INK.muted, textDecorationLine: 'underline' },
  fotoHapusText: { fontFamily: FONT.bold, fontSize: TEKS.keterangan, color: WARNA.bahaya },


  pillRow: { flexDirection: 'row', flexWrap: 'wrap', gap: S.md },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: S.lg + 2,
    paddingVertical: S.md,
    minHeight: TAP,
    borderRadius: RADIUS.pill,
  },
  pillOff: { borderWidth: 1.5, borderColor: '#e4ebf2', backgroundColor: '#fff' },
  pillOn: {
    borderWidth: 1.5,
    borderColor: 'transparent',
    boxShadow: '0 6px 14px rgba(47,136,224,.32)',
  },
  pillText: { fontFamily: FONT.bold, fontSize: TEKS.isi, color: '#3a4653' },
  pillTextOn: { color: '#fff' },

  twoCol: { flexDirection: 'row', gap: S.lg + 2, marginTop: S.xxl - 4 },
  col: { flex: 1 },
  segment: { flexDirection: 'row', backgroundColor: '#eef2f7', borderRadius: RADIUS.field, padding: S.xs },
  seg: { flex: 1, alignItems: 'center', justifyContent: 'center', minHeight: TAP, borderRadius: RADIUS.chip },
  segOn: { boxShadow: '0 4px 10px rgba(47,136,224,.3)' },
  segText: { fontFamily: FONT.bold, fontSize: TEKS.isi, color: INK.muted },
  segTextOn: { color: '#fff' },



  warn: {
    marginTop: S.xl + 2,
    fontFamily: FONT.medium,
    fontSize: TEKS.kecil,
    lineHeight: 20,
    color: '#946719',
    backgroundColor: '#fdf4e2',
    borderRadius: RADIUS.control,
    padding: S.lg - 2,
  },
  mono: { fontFamily: FONT.bold },
  jatah: {
    marginTop: S.xl,
    flexDirection: 'row',
    alignItems: 'center',
    gap: S.md,
    backgroundColor: '#fbf3e4',
    borderRadius: RADIUS.control,
    paddingVertical: S.sm,
    paddingLeft: S.lg - 2,
    paddingRight: S.sm,
  },
  jatahHabis: { backgroundColor: '#fdeceb' },
  jatahTeks: { flex: 1, fontFamily: FONT.medium, fontSize: TEKS.kecil, lineHeight: 20, color: WARNA.waspada },
  jatahTeksHabis: { color: WARNA.bahaya },
  jatahLink: { minHeight: TAP, justifyContent: 'center', paddingHorizontal: S.sm },
  jatahLinkTeks: { fontFamily: FONT.bold, fontSize: TEKS.kecil, color: WARNA.waspada, textDecorationLine: 'underline' },
  masukBtn: {
    marginTop: S.md,
    alignSelf: 'flex-start',
    minHeight: TAP,
    justifyContent: 'center',
    paddingHorizontal: S.lg,
    borderRadius: RADIUS.control,
    backgroundColor: INK.title,
  },
  masukBtnText: {
    fontFamily: FONT.semibold,
    fontSize: TEKS.kecil,
    color: '#fff',
  },
  error: {
    marginTop: S.xl + 2,
    fontFamily: FONT.medium,
    fontSize: TEKS.kecil,
    lineHeight: 20,
    color: '#b0402c',
    backgroundColor: '#fdeceb',
    borderRadius: RADIUS.control,
    padding: S.lg - 2,
  },

  cta: {
    marginTop: S.xxl,
    minHeight: 58,
    borderRadius: RADIUS.field,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    boxShadow: '0 14px 28px -8px rgba(43,131,222,.6), inset 0 1px 0 rgba(255,255,255,.3)',
  },
  ctaBusy: { opacity: 0.75 },
  ctaText: { fontFamily: FONT.extrabold, fontSize: TEKS.judulKecil, color: '#fff', letterSpacing: 0.2 },

  results: { marginTop: S.xxl, gap: S.lg + 2 },
  savedNote: { fontFamily: FONT.semibold, fontSize: TEKS.kecil, color: WARNA.aksen, textAlign: 'center' },
  card: {
    backgroundColor: '#fff',
    borderRadius: RADIUS.card,
    paddingHorizontal: 18,
    paddingTop: 18,
    paddingBottom: 20,
    borderWidth: 1.5,
    borderColor: '#e7eef6',
    boxShadow: SHADOW.sm,
  },
  // Kartu yang lagi dibuka dikasih tanda jelas — bukan cuma tombolnya muncul.
  cardOn: {
    borderColor: '#7cb6ea',
    backgroundColor: '#f7fbff',
    boxShadow: SHADOW.md,
  },
  tag: {
    alignSelf: 'flex-start',
    maxWidth: '100%',
    backgroundColor: '#e8f2fd',
    borderWidth: 1,
    borderColor: '#cfe3f8',
    paddingHorizontal: S.md + 2,
    paddingVertical: S.sm,
    borderRadius: RADIUS.chip,
  },
  tagText: { fontFamily: FONT.bold, fontSize: TEKS.kecil, lineHeight: 19, color: '#2470b8' },
  tagSasaran: { fontFamily: FONT.regular, fontSize: TEKS.mikro, lineHeight: 17, color: INK.muted, marginTop: S.sm - 2 },
  cardActions: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: S.sm, marginTop: S.md },
  // 44x44 = batas minimum HIG. Sebelumnya 40x36 — kecil banget buat jempol,
  // dan tombol hapus yang meleset itu mahal.
  iconBtn: {
    width: TAP,
    height: TAP,
    borderWidth: 1.5,
    borderColor: '#cfe0f2',
    borderRadius: RADIUS.control,
    backgroundColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconBtnOn: { backgroundColor: WARNA.aksenIsi, borderColor: WARNA.aksenIsi },
  copyBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: S.sm - 2,
    height: TAP,
    paddingHorizontal: S.md + 2,
    borderWidth: 1.5,
    borderColor: '#cfe0f2',
    borderRadius: RADIUS.control,
    backgroundColor: '#fff',
  },
  copyText: { fontFamily: FONT.bold, fontSize: TEKS.keterangan, color: WARNA.aksen },
  cardBody: { marginTop: S.md },
  secLabel: {
    fontFamily: FONT.extrabold,
    fontSize: TEKS.mikro,
    letterSpacing: TRACKING_KAPITAL,
    textTransform: 'uppercase',
    color: WARNA.aksen,
    marginBottom: 6,
  },
  secBody: { fontFamily: FONT.regular, fontSize: TEKS.kecil, lineHeight: 22, color: '#3b4553' },
  secInput: { borderWidth: 1, borderColor: '#cfe0f2', backgroundColor: '#fff' },
  visual: {
    fontFamily: FONT_MIRING.regular,
    fontSize: TEKS.keterangan,
    lineHeight: 20,
    color: INK.muted,
  },
  // Garis pemisah: caption itu buat kolom upload, bukan buat diucapin — beda
  // urusan sama empat bagian di atasnya, jadi dikasih jarak yang keliatan.
  capWrap: { marginTop: S.lg, paddingTop: S.lg, borderTopWidth: 1, borderTopColor: '#e6eef7' },
  capTag: { fontFamily: FONT.bold, fontSize: TEKS.kecil, lineHeight: 21, color: WARNA.aksen },
  doneBtn: {
    marginTop: S.lg,
    height: TAP,
    borderRadius: RADIUS.control,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#eaf3fd',
    borderWidth: 1.5,
    borderColor: '#cfe0f2',
  },
  doneText: { fontFamily: FONT.bold, fontSize: TEKS.isi, color: '#2470b8' },
});
