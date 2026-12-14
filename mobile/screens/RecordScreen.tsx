/**
 * Teleprompter + perekam.
 *
 * Board: prompter "bisa swipe right/left buat ke script selanjutnya", pilihan
 * durasi ala tiktok, dan bar bawah `saved video / record-pause / flip camera`.
 */
import {
  CameraView,
  useCameraPermissions,
  useMicrophonePermissions,
  type VideoQuality,
} from 'expo-camera';
import { LinearGradient } from 'expo-linear-gradient';
import * as MediaLibrary from 'expo-media-library';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Animated,
  Easing,
  FlatList,
  Keyboard,
  Linking,
  PanResponder,
  ScrollView,
  type ScrollViewInstance,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
  type ViewInstance,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import MonthGrid from '../components/MonthGrid';
import Preview, { type Trim } from '../components/Preview';
import ScriptSections from '../components/ScriptSections';
import AsyncStorage from '@react-native-async-storage/async-storage';

import Tap from '../components/Tap';
import { Coret, MERAH_REKAM, Shutter, TitikRec } from '../components/KameraUI';
import { StrokeIcon } from '../components/icons';
import { getarGagal, getarKuat, getarRingan, getarSukses } from '../lib/getar';
import { useGerakPelan } from '../lib/gerakPelan';
import { GERAK } from '../lib/motion';
import { fmtLong, fmtShort, fromISO, todayISO } from '../lib/date';
import { clampDurasi, DURASI, DURASI_MAX, DURASI_MIN, toneLabel } from '../lib/options';
import {
  clampBox,
  defaultBox,
  loadBox,
  loadCermin,
  loadSpeed,
  MIN_H,
  MIN_W,
  saveBox,
  saveCermin,
  saveSpeed,
  clampSpeed,
  speedDariX,
  speedIndex,
  SPEEDS,
  type Box,
} from '../lib/prompterBox';
import {
  byDate,
  countsByDate,
  nextToRecord,
  shotByDate,
  updateScript,
  useStore,
  type Script,
} from '../lib/store';
import { useJagaIsi } from '../lib/jagaIsi';
import * as videoTools from '../modules/video-tools';
import type { Nav } from '../navigation';
import { BLUE, FONT, FONT_MIRING, TEKS, TRACKING_KAPITAL, GUTTER, RADIUS, S } from '../theme';

/** Lebar satu takik di penggaris kecepatan. */
const TAKIK = 46;
/**
 * Sisa tepi kiri & kanan yang nggak ikut dipetakan waktu nge-scrub.
 *
 * Jari nggak bisa beneran nyentuh x=0 atau x=lebar layar — ada bezel, ada lebar
 * jarinya sendiri. Tanpa sisa ini, 0.5x dan 5.0x jadi dua nilai yang secara
 * praktis nggak pernah kejangkau.
 */
const TEPI = 22;

/** Tinggi baris setelan. Dipatok karena panel melayangnya diposisikan dari
 *  angka ini, dan karena tinggi apa pun di bawah panggung ngegeser tombol rekam. */
const BAR_H = 42;

/** Tebal garis progres di tepi atas layar. */
const GARIS = 4;
const KUNCI_HITUNG = 'affili.kamera.hitung';
/** Batas Dynamic Type buat teks di atas kamera: kotaknya tinggi tetap & numpuk
 *  di atas gambar; teks raksasa nutup frame & kepotong (laporan I, break-ui). */
const SKALA_OVERLAY = 1.4;
const PILIHAN_HITUNG = [0, 3, 5, 10];
/** Oren brand = jeda / lewat target. Dulu kuning #ffc63f DAN oren lain. */
const OREN_JEDA = '#F0A054';

/** Resolusi yang ditawarin, urut naik. Diputer, bukan dropdown: tiga pilihan
 *  nggak butuh menu, dan di depan kamera menu itu satu ketukan kebanyakan. */
const KUALITAS: VideoQuality[] = ['720p', '1080p', '2160p'];

const mmss = (d: number) =>
  `${String(Math.floor(d / 60)).padStart(2, '0')}:${String(Math.floor(d % 60)).padStart(2, '0')}`;

/**
 * Penggaris kecepatan. Dua cara make, dan dua-duanya nyetel nilai yang sama:
 *
 *   1. Digulung mendatar — nyantol per takik, teksnya langsung jalan beda
 *      sambil digulung. Ini buat nyari nilai yang pas sambil ngerasain.
 *   2. Ditap angkanya — langsung ke situ terus nutup. Ini buat yang udah tau
 *      mau ke berapa dan males nggulung 30 takik.
 *
 * Ada cara ketiga di luar komponen ini: tahan tombolnya terus geser (lihat
 * `speedPan`). Waktu itu yang jalan, `ikut` dinyalain biar penggarisnya ngintil
 * jarinya.
 */
function Penggaris({
  nilai,
  ikut,
  onGeser,
  onLepas,
  onPilih,
}: {
  nilai: number;
  /** Jarinya lagi di TOMBOL, bukan di penggaris — jadi penggarisnya yang ngikut. */
  ikut: boolean;
  /** Kepanggil terus selama jari gerak — buat pratinjau langsung. */
  onGeser: (v: number) => void;
  /** Kepanggil sekali pas gulungannya berhenti — nyimpen & nge-set ulang animasi. */
  onLepas: (v: number) => void;
  /** Satu angka ditap: pakai itu, terus tutup. */
  onPilih: (v: number) => void;
}) {
  const ref = useRef<ScrollViewInstance>(null);
  const [lebar, setLebar] = useState(0);
  /** Takik yang kepilih waktu penggarisnya DIBUKA — titik gulung awalnya. */
  const awal = useRef(speedIndex(nilai)).current;

  // Cuma pas discrub dari tombol. Kalau ini jalan terus, tiap gulungan sendiri
  // bakal ke-tarik balik ke tengah di frame berikutnya dan rasanya nyangkut.
  useEffect(() => {
    if (ikut) ref.current?.scrollTo({ x: speedIndex(nilai) * TAKIK, animated: false });
  }, [ikut, nilai]);

  const dari = (x: number) =>
    SPEEDS[Math.min(SPEEDS.length - 1, Math.max(0, Math.round(x / TAKIK)))];

  return (
    <View style={styles.garisWrap} onLayout={(e) => setLebar(e.nativeEvent.layout.width)}>
      {/* Penunjuk tengah, digambar di belakang: yang kepilih itu POSISI di
          layar, bukan angka tertentu. */}
      <View style={styles.garisTengah} pointerEvents="none" />
      {lebar ? (
        <ScrollView
          ref={ref}
          horizontal
          showsHorizontalScrollIndicator={false}
          snapToInterval={TAKIK}
          decelerationRate="fast"
          scrollEventThrottle={16}
          // Digulung dari luar (scrub di tombol) jangan dibaca balik jadi
          // pilihan — itu bikin nilainya bolak-balik lawan jarinya sendiri.
          onScroll={(e) => !ikut && onGeser(dari(e.nativeEvent.contentOffset.x))}
          onMomentumScrollEnd={(e) => !ikut && onLepas(dari(e.nativeEvent.contentOffset.x))}
          onScrollEndDrag={(e) => !ikut && onLepas(dari(e.nativeEvent.contentOffset.x))}
          // Separuh jendela di kiri & kanan: itu yang bikin takik pertama dan
          // terakhir masih bisa nyampe ke garis tengah.
          contentContainerStyle={{ paddingHorizontal: (lebar - TAKIK) / 2 }}
          // Loncat ke takik yang lagi kepilih, tanpa animasi. `contentOffset`
          // dipasang langsung, bukan lewat scrollTo di useEffect: scrollTo pas
          // mount kadang kebalap layout dan hasilnya nyangkut di nol.
          contentOffset={{ x: awal * TAKIK, y: 0 }}
        >
          {SPEEDS.map((v) => (
            <Tap key={v} style={styles.takik} onPress={() => onPilih(v)}>
              <Text style={[styles.takikText, v === nilai && styles.takikTextOn]}>
                {v.toFixed(1)}
              </Text>
            </Tap>
          ))}
        </ScrollView>
      ) : null}
    </View>
  );
}

export default function RecordScreen({ nav }: { nav: Nav }) {
  const insets = useSafeAreaInsets();
  const { width: lebarLayar } = useWindowDimensions();
  const { scripts } = useStore();

  /** Lencana kalender: berapa script per tanggal, dan berapa yang udah kelar. */
  const counts = useMemo(() => countsByDate(scripts), [scripts]);
  const selesai = useMemo(() => shotByDate(scripts), [scripts]);

  /**
   * Hari yang lagi dibuka. Prompter cuma nampilin script HARI INI SAJA — dulu
   * semua tanggal digabung jadi satu antrean panjang, dan pas syuting kamu
   * nggak pernah butuh script minggu depan nyempil di antara punya hari ini.
   */
  const [tanggal, setTanggal] = useState(() => {
    const pin = nav.params.scriptId ? scripts.find((s) => s.id === nav.params.scriptId) : undefined;
    return pin?.date ?? nextToRecord(scripts.filter((s) => !s.shot))?.date ?? todayISO();
  });
  const [pilihHari, setPilihHari] = useState(false);
  /** Mode ubah teks langsung di depan kamera. */
  const [ubah, setUbah] = useState(false);
  /** Rekaman lagi dijeda, dan apakah kameranya emang sanggup dijeda. */
  const [jeda, setJeda] = useState(false);
  const [bisaJeda, setBisaJeda] = useState(false);

  /**
   * Antrean = SEMUA script hari itu, yang belum direkam duluan.
   *
   * Dulu yang udah direkam dibuang dari sini, dan itu nyisain tiga lubang
   * sekaligus: nggak bisa take ulang tanpa keluar-masuk layar, hari yang udah
   * kelar ilang dari pemilih hari, dan layarnya jadi buntu tiap antreannya
   * habis — sampai butuh efek khusus buat maksa loncat ke hari lain.
   *
   * Yang dibuka lewat scriptId ditaruh paling depan biar swipe-nya masuk akal.
   */
  const antrean = useMemo(() => {
    const harian = scripts.filter((s) => s.date === tanggal);
    /**
     * DUA-DUANYA lewat `byDate` — urut jam syuting, lalu urutan dibikin.
     *
     * Dulu bagian yang belum direkam disusun lewat loop `nextToRecord`. Itu
     * masuk akal waktu antreannya nyampur banyak tanggal, tapi sekarang isinya
     * satu tanggal doang — dan dalam satu tanggal `nextToRecord` nggak nyortir
     * apa-apa, jadi urutannya jatuh ke urutan array store, yang TERBARU DULUAN.
     * Hasilnya script jam 19:00 nongol sebelum yang jam 09:00, sementara ekor
     * "udah direkam" di bawah tetep urut jam. Satu antrean, dua aturan urut.
     */
    const urut = [
      ...byDate(harian.filter((s) => !s.shot), tanggal),
      ...byDate(harian.filter((s) => s.shot), tanggal),
    ];

    const pinned = nav.params.scriptId
      ? harian.find((s) => s.id === nav.params.scriptId)
      : undefined;
    if (!pinned) return urut;
    return [pinned, ...urut.filter((s) => s.id !== pinned.id)];
  }, [scripts, tanggal, nav.params.scriptId]);

  const [index, setIndex] = useState(0);
  const listRef = useRef<FlatList<Script>>(null);
  // Ganti hari = balik ke script pertama. FlatList nggak reset sendiri waktu
  // datanya ganti — tanpa ini dia nyangkut di posisi gulir hari sebelumnya
  // sementara `index` udah 0, jadi teks dan titik posisinya beda cerita.
  useEffect(() => {
    setIndex(0);
    listRef.current?.scrollToOffset({ offset: 0, animated: false });
  }, [tanggal]);

  /**
   * `.at()`, bukan `antrean[i]`. Kelihatan sama, tapi indeks biasa dikasih tipe
   * `Script` polos — TypeScript nganggep dia nggak pernah kosong, padahal
   * tanggal tanpa script emang ngasih undefined. Jadi tiap pemakaian `script`
   * lolos pengecekan tanpa dijaga sama sekali.
   */
  const script = antrean.at(Math.min(index, antrean.length - 1));

  const [cameraPerm, requestCameraPerm] = useCameraPermissions();
  const [micPerm, requestMicPerm] = useMicrophonePermissions();
  const [mediaPerm, requestMediaPerm] = MediaLibrary.usePermissions({ writeOnly: true });

  const cameraRef = useRef<CameraView>(null);
  const [facing, setFacing] = useState<'front' | 'back'>('front');
  /** Lampu kamera. Cuma ada di lensa belakang — HP nggak punya LED di depan. */
  const [torch, setTorch] = useState(false);
  /**
   * Kamera depan dicerminin apa nggak.
   *
   * Default MATI, dan itu pilihan sadar buat app ini: kamu sering megang produk
   * yang ada tulisannya, dan cermin bikin tulisan itu kebalik di video jadinya.
   * Nyalain kalau kamu lebih nyaman ngeliat diri sendiri kayak di cermin.
   */
  const [cermin, setCermin] = useState(false);
  useEffect(() => {
    loadCermin().then((v) => v !== null && setCermin(v));
  }, []);
  /**
   * Resolusi rekaman. 1080p duluan, bukan 4K: TikTok nurunin uploadnya ke 1080p
   * juga, jadi 4K cuma bikin filenya 4x lebih gede tanpa nambah yang keliatan.
   * Tetap disediain buat yang mau ngedit dulu di luar.
   */
  const [kualitas, setKualitas] = useState<VideoQuality>('1080p');
  /**
   * Hitung mundur sebelum rekam (laporan G #1): waktu buat naruh HP, ambil
   * produk, tarik napas. Pilihan Mati/3/5/10, default 3 (Reels 3, TikTok
   * 3/10, BIGVU 5), disimpan per HP. `hitung` = angka yang lagi tampil.
   */
  const [lamaHitung, setLamaHitung] = useState<number>(3);
  const [hitung, setHitung] = useState<number | null>(null);
  const hitungTimer = useRef<ReturnType<typeof setInterval> | null>(null);
  useEffect(() => {
    AsyncStorage.getItem(KUNCI_HITUNG).then((v: string | null) => {
      const n = Number(v);
      if (v !== null && PILIHAN_HITUNG.includes(n)) setLamaHitung(n);
    });
    return () => {
      if (hitungTimer.current) clearInterval(hitungTimer.current);
    };
  }, []);
  const gantiLamaHitung = () => {
    const n = PILIHAN_HITUNG[(PILIHAN_HITUNG.indexOf(lamaHitung) + 1) % PILIHAN_HITUNG.length];
    setLamaHitung(n);
    AsyncStorage.setItem(KUNCI_HITUNG, String(n)).catch(() => {});
  };
  const [recording, setRecording] = useState(false);
  /**
   * Kontrol yang minggir selama merekam/hitung mundur MEMUDAR, bukan lenyap
   * (laporan G #8): keluar 150ms (dismissal), balik 220ms. Kurangi Gerakan =
   * langsung.
   */
  const krom = useRef(new Animated.Value(1)).current;
  const sembunyiKrom = recording || hitung !== null;
  const pelanKrom = useGerakPelan();
  useEffect(() => {
    if (pelanKrom) {
      krom.setValue(sembunyiKrom ? 0 : 1);
      return;
    }
    Animated.timing(krom, {
      toValue: sembunyiKrom ? 0 : 1,
      duration: sembunyiKrom ? 150 : 220,
      easing: GERAK.halus,
      useNativeDriver: true,
    }).start();
  }, [sembunyiKrom, pelanKrom, krom]);

  const [elapsed, setElapsed] = useState(0);
  /**
   * Pengali kecepatan gulung. Angka, bukan tiga label: "Cepat" nggak ngasih tau
   * seberapa cepat, jadi nggak bisa diinget dan nggak bisa dibandingin. 1.3
   * bisa.
   */
  const [speed, setSpeed] = useState(1);
  /** Penggaris kecepatan lagi dibuka? */
  const [aturSpeed, setAturSpeed] = useState(false);
  /** Jarinya lagi nahan tombol kecepatan sambil digeser. */
  const [scrub, setScrub] = useState(false);
  // Kecepatan yang kesimpen dari sesi sebelumnya. Sengaja nggak nunggu:
  // defaultnya 1x, dan kalau simpanannya beda dia keganti sepersekian detik
  // kemudian — jauh sebelum ada yang mencet rekam.
  useEffect(() => {
    loadSpeed().then((v) => v !== null && setSpeed(v));
  }, []);
  const [jumlahRekaman, setJumlahRekaman] = useState(0);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Edit yang berakhir kosong dibalikin ke isi lama (QA ISSUE-008).
  useJagaIsi(ubah ? antrean[index]?.id : null, setError);

  // Durasi take ini. Diambil dari script, tapi bisa diganti sebelum rekam —
  // sering kali pas di depan kamera baru kerasa 30 detik itu kependekan.
  const [durasi, setDurasi] = useState(0);
  const [customOn, setCustomOn] = useState(false);
  /**
   * Setelan mana yang lagi dibentangin. Defaultnya nggak ada: di depan kamera
   * yang mau dilihat itu wajah sama teksnya, bukan barisan tombol yang 90%
   * waktu nggak disentuh.
   */
  const [panel, setPanel] = useState<'durasi' | 'kualitas' | null>(null);
  const [customText, setCustomText] = useState('');
  /**
   * Seberapa jauh baris durasi digeser ke atas biar nggak ketutupan number-pad.
   * Tanpa ini user ngetik buta — angka yang lagi diisi ada di balik keyboard.
   *
   * Kenapa `translateY` di tempat, bukan dipindah ke lapisan lain atau dibungkus
   * KeyboardAvoidingView:
   * - Pindah parent bikin TextInput-nya REMOUNT. Dia pakai autoFocus, jadi
   *   siklusnya jadi: keyboard buka -> baris pindah -> input remount -> keyboard
   *   nutup -> baris balik -> autoFocus -> keyboard buka lagi. Kedap-kedip nggak
   *   ada habisnya.
   * - KeyboardAvoidingView nambah padding bawah, dan `stage` punya flex:1 — jadi
   *   panggung prompter nyusut. `clampBox` motong tinggi panel ke `stage.h`,
   *   jadi ukuran prompter yang udah diatur user bisa ikut kepotong.
   * translateY nggak ngutak-atik layout sama sekali: yang lain diem di tempat.
   */
  const [angkatY, setAngkatY] = useState(0);
  const barisRef = useRef<ViewInstance>(null);
  /**
   * Sama persis alasannya buat panel prompter waktu lagi mode ubah: kotak isian
   * yang lagi diketik nggak boleh ketutupan keyboard. Diukur, bukan ditebak —
   * panelnya bisa ditaruh user di mana aja, jadi seberapa dalam dia ketutupan
   * beda-beda tiap kali.
   */
  const [angkatPanel, setAngkatPanel] = useState(0);
  const panelRef = useRef<ViewInstance>(null);
  /** View panggungnya sendiri — diukur buat NGEREM angkatan panel. Beda dari
   *  `stageRef` di bawah, yang isinya ukuran panggung buat hitungan kotak. */
  const panggungRef = useRef<ViewInstance>(null);
  useEffect(() => {
    // Diukur, bukan dihitung dari tinggi keyboard: posisi baris ini gantung ke
    // safe area, tinggi hint di bawahnya, dan tinggi chip yang ikut ukuran font.
    // `screenY` = tepi ATAS keyboard, udah dalam koordinat layar.
    const naikPanel = (e: { endCoordinates: { screenY: number } }) => {
      if (!kini.current.ubah) return;
      panelRef.current?.measureInWindow((_x, y, _w, h) => {
        panggungRef.current?.measureInWindow((_sx, sy) => {
          setAngkatPanel((lama) => {
            // `lama` ditambahin balik di dua-duanya: yang keukur itu posisi
            // SEKARANG, yang udah kegeser sejauh itu.
            const bawah = y + h + lama;
            const atas = y + lama;
            // Seberapa jauh MAU naik biar tepi bawahnya lolos dari keyboard.
            const mau = bawah - e.endCoordinates.screenY + S.md;
            // Seberapa jauh BOLEH naik: mentok di atap panggung. Tanpa rem ini
            // panelnya nyelonong ke belakang bar atas — teksnya numpuk sama
            // judul & timer, dan itu yang keliatan kayak nabrak.
            //
            // Kalau remnya kepakai, kotak isiannya emang bisa tetep ketutupan
            // sebagian. Itu disengaja: teksnya masih bisa digulung pakai jari
            // (gulungPan jalan di mode ubah), sementara panel yang nembus
            // header nggak ada jalan keluarnya sama sekali.
            const maks = Math.max(0, atas - sy);
            return Math.max(0, Math.min(mau, maks));
          });
        });
      });
    };

    const naik = (e: { endCoordinates: { screenY: number } }) => {
      naikPanel(e);
      barisRef.current?.measureInWindow((_x, y, _w, h) => {
        // `lama` ditambahin balik karena yang keukur itu posisi SEKARANG, yang
        // udah kegeser sejauh itu. Di iOS 'Will' dan 'Did' dua-duanya nyala:
        // tanpa ini, ukuran kedua ngeliat baris yang udah naik lalu nurunin dia
        // lagi ke bawah keyboard. Dengan ini hasilnya sama berapa kali pun.
        setAngkatY((lama) => Math.max(0, y + h + lama - e.endCoordinates.screenY + S.md));
      });
    };
    // 'Will' di iOS biar geraknya barengan sama keyboardnya; Android nggak punya
    // event itu dan jatuh ke 'Did'.
    const ev = [
      Keyboard.addListener('keyboardWillShow', naik),
      Keyboard.addListener('keyboardDidShow', naik),
      Keyboard.addListener('keyboardWillHide', () => {
        setAngkatY(0);
        setAngkatPanel(0);
      }),
      Keyboard.addListener('keyboardDidHide', () => {
        setAngkatY(0);
        setAngkatPanel(0);
      }),
    ];
    return () => ev.forEach((e) => e.remove());
  }, []);

  // Hasil rekaman yang belum diputuskan: preview dulu, baru disimpan/diulang.
  const [pending, setPending] = useState<string | null>(null);
  const [menyimpan, setMenyimpan] = useState(false);

  // Tinggi teks DISIMPAN PER SCRIPT, bukan satu angka buat halaman aktif.
  // onLayout cuma nyala pas mount / pas ukurannya berubah — nempelin dia ke
  // halaman aktif doang bikin angka halaman lama kebawa pas user swipe, dan
  // gulungannya jadi salah jarak.
  const [tinggi, setTinggi] = useState<Record<string, number>>({});
  const [viewH, setViewH] = useState(0);
  const contentH = script ? (tinggi[script.id] ?? 0) : 0;
  const scroll = useRef(new Animated.Value(0)).current;
  /**
   * Isi garis progres, 0..1. Nilai SENDIRI, bukan diturunin dari `elapsed`:
   * `elapsed` cuma di-update tiap 250ms — cukup buat angka, patah-patah buat
   * busur yang muter.
   */
  const garis = useRef(new Animated.Value(0)).current;
  /** Posisi progres waktu dijeda, biar lanjutnya nerusin bukan ngulang. */
  const garisPos = useRef(0);
  /**
   * Detik-detik tempat rekaman pernah dijeda. Ini yang digambar jadi sekat di
   * garis progres — kayak TikTok, biar keliatan take-nya kepotong berapa bagian
   * dan panjang masing-masing. Filenya sendiri tetep SATU, jeda cuma nyambung.
   */
  const [potong, setPotong] = useState<number[]>([]);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);

  // --- Panel prompter: posisi & ukuran yang bisa diatur user ----------------
  // pos/size pakai Animated supaya gestur nggak nge-render ulang tiap frame.
  // `box` (state) baru di-commit pas jari dilepas — FlatList butuh lebar
  // berupa angka biasa buat paging.
  const [stage, setStage] = useState<{ w: number; h: number } | null>(null);
  const [box, setBox] = useState<Box>({ x: 0, y: 0, w: 0, h: 0 });
  const pos = useRef(new Animated.ValueXY({ x: 0, y: 0 })).current;
  const size = useRef(new Animated.ValueXY({ x: 0, y: 0 })).current;
  const start = useRef<Box>({ x: 0, y: 0, w: 0, h: 0 });
  const boxRef = useRef<Box>(box);
  boxRef.current = box;
  const stageRef = useRef(stage);
  stageRef.current = stage;

  const applyBox = (b: Box) => {
    setBox(b);
    pos.setValue({ x: b.x, y: b.y });
    size.setValue({ x: b.w, y: b.h });
  };

  // Panggung baru diketahui setelah layout. Pakai simpanan user kalau ada.
  useEffect(() => {
    if (!stage || box.w) return;
    let batal = false;
    loadBox().then((saved) => {
      if (batal) return;
      applyBox(clampBox(saved ?? defaultBox(stage), stage));
    });
    return () => {
      batal = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stage]);

  const commit = (b: Box) => {
    const s = stageRef.current;
    if (!s) return;
    const c = clampBox(b, s);
    applyBox(c);
    saveBox(c);
    // Lebar panel = lebar satu halaman FlatList. Begitu panelnya di-resize,
    // semua halaman ganti lebar TAPI posisi gulirnya nggak — jadi halaman yang
    // lagi dibuka kegeser dan yang keliatan separo script ini separo script
    // sebelahnya. Diluruskan ulang di sini, ke halaman yang sama.
    listRef.current?.scrollToOffset({ offset: index * c.w, animated: false });
  };

  const dragPan = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 2 || Math.abs(g.dy) > 2,
      onPanResponderGrant: () => {
        start.current = boxRef.current;
      },
      onPanResponderMove: (_, g) => {
        pos.setValue({ x: start.current.x + g.dx, y: start.current.y + g.dy });
      },
      onPanResponderRelease: (_, g) => {
        commit({ ...start.current, x: start.current.x + g.dx, y: start.current.y + g.dy });
      },
      onPanResponderTerminate: () => commit(start.current),
    }),
  ).current;

  const resizePan = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderGrant: () => {
        start.current = boxRef.current;
      },
      onPanResponderMove: (_, g) => {
        const s = stageRef.current;
        if (!s) return;
        size.setValue({
          x: Math.min(Math.max(start.current.w + g.dx, MIN_W), s.w - start.current.x),
          y: Math.min(Math.max(start.current.h + g.dy, MIN_H), s.h - start.current.y),
        });
      },
      onPanResponderRelease: (_, g) => {
        commit({ ...start.current, w: start.current.w + g.dx, h: start.current.h + g.dy });
      },
      onPanResponderTerminate: () => commit(start.current),
    }),
  ).current;

  const stopTimer = () => {
    if (timer.current) clearInterval(timer.current);
    timer.current = null;
  };

  /**
   * Jam rekaman dipecah jadi "yang udah kekumpul" + "yang lagi jalan". Versi
   * lama ngitung dari satu titik mulai, dan begitu ada jeda angkanya jalan terus
   * padahal videonya berhenti.
   */
  const terkumpul = useRef(0);
  /**
   * Mode SEGMEN (laporan G #12, disetujui): tiap jeda = file sendiri, selesai =
   * disambung lewat modul video-tools. Itu yang bikin "hapus segmen terakhir"
   * mungkin — salah ngomong satu kalimat, buang bagian itu aja, bukan ulang
   * semua. Tiap segmen nyatet titik akhirnya (detik, posisi gulungan, garis)
   * biar hapus = semuanya mundur ke ujung segmen sebelumnya.
   */
  const segmen = useRef<{ uri: string; sampai: number; posisi: number; garis: number }[]>([]);
  const [jumlahSegmen, setJumlahSegmen] = useState(0);
  const alasanStop = useRef<'jeda' | 'selesai' | null>(null);
  const ujungJeda = useRef({ posisi: 0, garis: 0 });
  const [menyambung, setMenyambung] = useState(false);
  /**
   * Tombol volume / remote Bluetooth = tombol rana (laporan G #17). Selama
   * layar kamera kebuka, tekan volume = sama persis kayak ngetuk tombol rekam
   * besar (mulai / stop / lanjut / batal hitung). Ref, karena aksinya
   * berubah tiap render tapi pendengarnya dipasang sekali.
   */
  const tekanRana = useRef<() => void>(() => {});
  useEffect(() => videoTools.dengarTombolFisik(() => tekanRana.current()), []);
  const sejak = useRef(0);
  const mulaiTimer = () => {
    // Bersihin dulu. Tanpa ini, dua kali nyalain (misal ketuk rekam dua kali
    // cepet) ninggalin interval lama yang jalan terus tanpa ada yang pegang
    // — `stopTimer` cuma tau satu, yang paling akhir.
    stopTimer();
    sejak.current = Date.now();
    timer.current = setInterval(
      () => setElapsed(terkumpul.current + (Date.now() - sejak.current) / 1000),
      250,
    );
  };
  const jedaTimer = () => {
    terkumpul.current += (Date.now() - sejak.current) / 1000;
    stopTimer();
    setElapsed(terkumpul.current);
  };

  /**
   * Nilai yang dibaca gesture & animasi. Lewat ref, bukan lewat deps: dua-duanya
   * dibikin sekali dan nggak boleh ke-rebuild di tengah jari nempel.
   */
  const kini = useRef({
    jarak: 0,
    rekam: false,
    jeda: false,
    ubah: false,
    durasi: 0,
    speed: 1,
    /** Lebar layar — scrub kecepatan metakan posisi jari ke rentang penuh. */
    lebar: 0,
  });
  /** Posisi gulungan sekarang (negatif = udah turun sejauh itu). */
  const posisi = useRef(0);
  const awal = useRef(0);

  /**
   * Terusin garis dari `dari` (0..1) sampai penuh.
   *
   * Driver NATIVE: yang dianimasiin `scaleX`, dan transform itu satu-satunya
   * yang boleh lewat driver native. Artinya garisnya jalan di luar thread JS —
   * tetep mulus walau layarnya lagi sibuk nge-render timer tiap 250ms.
   */
  const jalanGaris = (dari: number) => {
    garisPos.current = dari;
    const sisa = (1 - dari) * kini.current.durasi * 1000;
    if (sisa <= 0) return;
    Animated.timing(garis, {
      toValue: 1,
      duration: sisa,
      easing: Easing.linear,
      useNativeDriver: true,
    }).start();
  };

  /** Terusin gulungan otomatis dari posisi sekarang sampai habis. */
  const lanjutGulung = () => {
    const { jarak, durasi, speed } = kini.current;
    const sisa = jarak + posisi.current;
    if (jarak <= 0 || sisa <= 0) return;
    Animated.timing(scroll, {
      toValue: -jarak,
      // Sisa jarak dibagi jarak total: kecepatan bacanya tetap sama walau
      // gulungannya udah ditarik tangan ke tengah-tengah.
      duration: ((sisa / jarak) * durasi * 1000) / speed,
      easing: Easing.linear,
      useNativeDriver: true,
    }).start();
  };

  /**
   * Kecepatan baru dikunci pas jari dilepas — BUKAN tiap frame gulungan.
   *
   * Dua alasan. Satu, nulis ke disk 60x sedetik itu sia-sia. Dua, tiap
   * perubahan kecepatan sambil ngerekam nge-restart animasi gulungannya, dan
   * kalau itu kejadian tiap frame teksnya keliatan patah-patah.
   *
   * DITARUH DI SINI, di atas semua `return` awal, dan itu bukan selera:
   * `speedPan` di bawah dibikin sekali lewat `useRef`, jadi dia megang closure
   * dari render PERTAMA. Render pertama hampir selalu berhenti di gerbang izin
   * kamera — kalau fungsi ini dideklarasiin sesudah gerbang itu, binding-nya
   * nggak pernah keisi di scope yang kepegang closure, dan pas jari dilepas
   * hasilnya "undefined is not a function".
   */
  const kunciSpeed = (v: number) => {
    saveSpeed(v);
    // Ditulis LANGSUNG ke ref, nggak nunggu render berikutnya: `onScroll` tadi
    // baru manggil setSpeed, dan `kini.current` diisi ulang waktu render — pas
    // baris ini jalan angkanya masih yang lama.
    kini.current.speed = v;
    if (kini.current.rekam && !kini.current.jeda) lanjutGulung();
  };

  /**
   * Gulung teks pakai tangan. CAPTURE + syarat "geraknya dominan tegak" biar
   * nggak rebutan sama swipe kiri-kanan ganti script yang ada di area yang sama.
   *
   * MATI waktu mode ubah — di situ halamannya dibungkus ScrollView beneran
   * (lihat renderItem), dan dua mesin gulung di area yang sama cuma rebutan.
   */
  const gulungPan = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponderCapture: (_e, g) =>
        !kini.current.ubah && Math.abs(g.dy) > 8 && Math.abs(g.dy) > Math.abs(g.dx) * 2,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: () => {
        // stopAnimation ngasih posisi terakhir yang beneran kepasang di layar —
        // satu-satunya cara baca nilai animasi yang jalan di sisi native.
        scroll.stopAnimation((v) => {
          posisi.current = v;
          awal.current = v;
        });
      },
      onPanResponderMove: (_e, g) => {
        const v = Math.min(0, Math.max(-kini.current.jarak, awal.current + g.dy));
        posisi.current = v;
        scroll.setValue(v);
      },
      onPanResponderRelease: (_e, g) => {
        if (kini.current.rekam && !kini.current.jeda) {
          lanjutGulung();
          return;
        }
        // Di luar rekaman, lemparan jari diterusin kayak scroll iOS: teksnya
        // meluncur ke titik yang DIPROYEKSI dari kecepatan jari, bukan berhenti
        // mati di tempat jari lepas. Rumus proyeksinya punya Apple
        // (decelerationRate 0.998 = rasa scroll normal); vy dalam px/ms.
        const lempar = (g.vy * 0.998) / (1 - 0.998);
        const tujuan = Math.min(0, Math.max(-kini.current.jarak, posisi.current + lempar));
        const jauh = Math.abs(tujuan - posisi.current);
        const v = Math.abs(g.vy);
        if (jauh < 2 || v < 0.05) return;
        // Ease-out cubic mulai dengan kecepatan 3·jarak/durasi. Durasinya
        // dihitung biar kecepatan awal itu SAMA dengan kecepatan jari, jadi
        // nggak ada sambungan yang keliatan antara nyeret dan meluncur.
        const durasi = Math.min(1200, Math.max(220, (3 * jauh) / v));
        // Bisa dipegang lagi kapan aja: onPanResponderGrant di atas nge-stop
        // animasi ini dan baca posisi yang beneran kepasang di layar.
        Animated.timing(scroll, {
          toValue: tujuan,
          duration: durasi,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }).start(({ finished }) => {
          if (finished) posisi.current = tujuan;
        });
      },
    }),
  ).current;

  /**
   * Tahan tombol kecepatan lalu geser: kanan makin cepat, kiri makin pelan.
   *
   * CAPTURE, dan itu wajib: tombolnya `Pressable`, dan Pressable jadi responder
   * begitu jari NEMPEL. Fase biasa nggak akan pernah ditanya lagi sesudah itu.
   * Capture ditanya duluan tiap gerakan, jadi ketukan diem tetap jadi ketukan
   * (buka/tutup penggaris) sementara geseran 4pt langsung jadi scrub.
   */
  const speedPan = useRef(
    PanResponder.create({
      // Wajib mendatar. Tanpa syarat kedua ini, geseran tegak yang kebetulan
      // mulai di atas tombolnya ikut kebaca scrub — kecepatan berubah padahal
      // user cuma mau nggulung teks.
      onMoveShouldSetPanResponderCapture: (_e, g) =>
        Math.abs(g.dx) > 4 && Math.abs(g.dx) > Math.abs(g.dy),
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: () => {
        // Penggarisnya dibuka biar keliatan lagi di angka berapa.
        setAturSpeed(true);
        setScrub(true);
      },
      onPanResponderMove: (_e, g) => {
        // POSISI jari di layar, bukan jarak geserannya. Tepi kiri = paling
        // pelan, tepi kanan = paling cepat, dan tiap titik di antaranya selalu
        // ngasih angka yang sama — jadi kamu bisa apal "seperempat layar itu
        // sekitar 1.6x" dan nggak usah ngeliatin angkanya.
        //
        // Versi sebelumnya ngitung dari JARAK geseran, dan itu bikin nilainya
        // gantung ke titik mulai: geser 5cm dari 1.0x beda hasil sama geser 5cm
        // dari 3.0x, padahal jarinya berhenti di tempat yang sama.
        const v = speedDariX(g.moveX, kini.current.lebar, TEPI);
        // Ditulis ke ref JUGA, bukan cuma ke state: geseran terakhir sebelum
        // jari lepas belum tentu keburu ke-render, dan `onPanResponderRelease`
        // di bawah baca dari ref ini.
        kini.current.speed = v;
        setSpeed(v);
      },
      onPanResponderRelease: () => {
        kunciSpeed(kini.current.speed);
        setScrub(false);
        // Ditutup begitu jari lepas: satu gestur, satu urusan, beres. Penggaris
        // yang nyangkut kebuka bikin user mesti mencet lagi cuma buat nutup.
        setAturSpeed(false);
      },
      onPanResponderTerminate: () => {
        setScrub(false);
        setAturSpeed(false);
      },
    }),
  ).current;

  useEffect(
    () => () => {
      stopTimer();
      scroll.stopAnimation();
      cameraRef.current?.stopRecording();
    },
    [scroll],
  );

  // Durasi ngikut script yang lagi dibuka; begitu user ganti sendiri, pilihan
  // dia yang menang sampai keluar dari layar ini.
  const durasiDiubah = useRef(false);
  useEffect(() => {
    if (!durasiDiubah.current && script) setDurasi(script.durasi);
  }, [script]);

  const pilihDurasi = (n: number) => {
    durasiDiubah.current = true;
    setDurasi(clampDurasi(n));
  };

  /** Kunci angka custom. Ketikan kosong/ngawur = batal, bukan durasi 0. */
  const terapkanCustom = () => {
    const n = Number(customText);
    if (Number.isFinite(n) && n > 0) pilihDurasi(n);
    setCustomOn(false);
  };

  // Ganti script pas nggak lagi ngerekam = balikin gulungan ke atas.
  useEffect(() => {
    if (!recording) {
      scroll.stopAnimation();
      scroll.setValue(0);
      garis.stopAnimation();
      garis.setValue(0);
      garisPos.current = 0;
      setPotong([]);
      setElapsed(0);
      setSaved(false);
    }
  }, [index, recording, scroll, garis]);

  /**
   * Keluar dari layar CUMA kalau app-nya emang belum punya script sama sekali.
   *
   * Tanggal kosong nggak lagi ngelempar user keluar. Sekarang hari bisa dipilih
   * bebas lewat kalender, jadi nyasar ke tanggal kosong itu satu ketukan — dan
   * kalau itu nutup seluruh layar, kalendernya ikut ilang dan user mesti
   * masuk-keluar lagi cuma buat balik. Panggungnya dibiarin kosong, pemilih
   * harinya tetep di tempat.
   */
  if (!scripts.length) {
    return (
      <Kosong
        judul="Belum ada script buat direkam"
        pesan="Script yang kamu bikin bakal muncul di sini."
        aksi="Bikin script"
        onPress={() => nav.select('create')}
        onClose={() => nav.select('home')}
      />
    );
  }

  if (!cameraPerm?.granted || !micPerm?.granted) {
    const permanen = cameraPerm && !cameraPerm.canAskAgain;
    return (
      <Kosong
        judul="Butuh izin kamera & mikrofon"
        pesan={
          permanen
            ? 'Izin kamera atau mikrofon lagi dimatiin. Nyalain lagi di Pengaturan, lalu balik ke sini.'
            : 'Buat ngerekam video sambil baca script, app-nya perlu akses kamera dan mikrofon.'
        }
        aksi={permanen ? 'Buka Pengaturan' : 'Kasih izin'}
        onPress={async () => {
          // Ditolak permanen = iOS nggak mau nanya lagi. Satu-satunya jalan
          // tinggal Pengaturan, jadi dibukain langsung, bukan disuruh nyari.
          if (permanen) return Linking.openSettings();
          await requestCameraPerm();
          await requestMicPerm();
        }}
        onClose={() => (nav.canBack ? nav.back() : nav.select('home'))}
      />
    );
  }

  const jarak = Math.max(0, contentH - viewH);

  /**
   * Gerbang tombol rekam: script yang UDAH kerekam nanya dulu.
   *
   * Sekarang yang udah direkam tetep nongol di antrean, jadi salah swipe satu
   * halaman itu gampang — dan take ulang yang nggak disengaja berarti nimpa
   * hasil yang mungkin udah bagus. Yang belum direkam langsung jalan, nggak
   * ada dialog yang bikin alur normal jadi dua ketukan.
   */
  /** Hitung mundur dulu (kalau nyala), baru rekam. */
  const mulaiHitung = () => {
    if (!lamaHitung) return mulaiRekam();
    setPanel(null);
    setAturSpeed(false);
    setHitung(lamaHitung);
    getarRingan();
    let n = lamaHitung;
    hitungTimer.current = setInterval(() => {
      n -= 1;
      if (n <= 0) {
        if (hitungTimer.current) clearInterval(hitungTimer.current);
        hitungTimer.current = null;
        setHitung(null);
        // Prompter & rekaman mulai BARENG di nol (mulaiRekam ngurus dua-duanya).
        mulaiRekam();
        return;
      }
      setHitung(n);
      getarRingan();
    }, 1000);
  };
  /** Ketuk tombol rekam lagi saat hitung mundur = batal, nggak nyentuh take lama. */
  const batalHitung = () => {
    if (hitungTimer.current) clearInterval(hitungTimer.current);
    hitungTimer.current = null;
    setHitung(null);
  };

  const mulai = (langsung = false) => {
    if (!cameraRef.current || recording) return;
    if (hitung !== null) return batalHitung();
    const jalan = langsung ? mulaiRekam : mulaiHitung;
    if (!script?.shot) return jalan();
    Alert.alert(
      'Udah pernah direkam',
      `"${script.produk}" udah kerekam. Mau rekam ulang?`,
      [
        { text: 'Batal', style: 'cancel' },
        { text: 'Rekam ulang', style: 'destructive', onPress: jalan },
      ],
    );
  };

  const mulaiRekam = async () => {
    if (!cameraRef.current || recording) return;
    setPanel(null);
    setCustomOn(false);
    setAturSpeed(false);
    setError(null);
    setSaved(false);
    setElapsed(0);
    setRecording(true);
    getarKuat();

    terkumpul.current = 0;
    setJeda(false);
    mulaiTimer();

    garis.setValue(0);
    garisPos.current = 0;
    setPotong([]);
    jalanGaris(0);

    posisi.current = 0;
    scroll.setValue(0);
    if (jarak > 0) {
      Animated.timing(scroll, {
        toValue: -jarak,
        duration: (durasiTake * 1000) / speed,
        easing: Easing.linear,
        useNativeDriver: true,
      }).start();
    }

    if (modeSegmen) {
      segmen.current = [];
      setJumlahSegmen(0);
      alasanStop.current = null;
      return rekamSegmen();
    }

    try {
      // maxDuration = potongan sungguhan: filenya berhenti persis di detik itu.
      const video = await cameraRef.current.recordAsync({ maxDuration: durasiTake });
      if (video?.uri) {
        setPending(video.uri);
        getarSukses();
      }
      else setError('Rekaman batal, nggak ada file yang jadi.');
    } catch {
      setError('Gagal merekam. Coba tutup app lain yang lagi pakai kamera.');
    } finally {
      stopTimer();
      scroll.stopAnimation();
      garis.stopAnimation();
      setRecording(false);
      setJeda(false);
    }
  };

  /**
   * Tutup rekaman & lanjut ke Preview.
   *
   * Kalau lagi dijeda, dilanjutin sepersekian detik dulu sebelum ditutup.
   * Nutup file yang lagi berhenti itu jalur yang jarang dilewatin AVFoundation,
   * dan yang dipertaruhkan take yang udah jadi — dua baris ini ongkos murah
   * buat mastiin filenya kelar dengan rapi.
   */
  /** Rekam satu segmen sampai di-stop (jeda/selesai) atau sisa durasinya habis. */
  const rekamSegmen = async () => {
    const sisa = Math.max(1, durasiTake - terkumpul.current);
    let uri: string | undefined;
    try {
      uri = (await cameraRef.current?.recordAsync({ maxDuration: sisa }))?.uri;
    } catch {
      setError('Gagal merekam. Coba tutup app lain yang lagi pakai kamera.');
      alasanStop.current = 'selesai';
    }
    const alasan = alasanStop.current;
    alasanStop.current = null;
    if (uri) {
      if (alasan !== 'jeda') jedaTimer();
      segmen.current.push({
        uri,
        sampai: terkumpul.current,
        posisi: alasan === 'jeda' ? ujungJeda.current.posisi : posisi.current,
        garis: alasan === 'jeda' ? ujungJeda.current.garis : garisPos.current,
      });
      setJumlahSegmen(segmen.current.length);
    }
    // Dijeda = diem nunggu, kameranya udah lepas. Selain itu (selesai / durasi
    // habis / gagal) = tutup take.
    if (alasan === 'jeda') return;
    await tutupSegmen();
  };

  /** Sambung semua segmen jadi satu file, lalu ke Preview. */
  const tutupSegmen = async () => {
    stopTimer();
    scroll.stopAnimation();
    garis.stopAnimation();
    setRecording(false);
    setJeda(false);
    const uris = segmen.current.map((x) => x.uri);
    if (!uris.length) {
      setError('Rekaman batal, nggak ada file yang jadi.');
      return;
    }
    try {
      let jadi = uris[0];
      if (uris.length > 1) {
        setMenyambung(true);
        jadi = await videoTools.sambung(uris);
      }
      setPending(jadi);
      getarSukses();
    } catch (e) {
      console.warn('Gagal nyambung segmen:', e);
      // Nyambung gagal = jangan buang apa-apa: segmen pertama tetap dipakai.
      setPending(uris[0]);
      setError('Bagian rekamannya gagal disambung. Yang tampil cuma bagian pertama.');
    } finally {
      setMenyambung(false);
    }
  };

  /** Hapus segmen terakhir (cuma pas dijeda). Semuanya mundur ke ujung segmen sebelumnya. */
  const hapusSegmen = () => {
    if (!segmen.current.length) return;
    Alert.alert('Hapus bagian terakhir?', 'Bagian yang terakhir direkam dibuang. Kamu lanjut lagi dari ujung bagian sebelumnya.', [
      { text: 'Batal', style: 'cancel' },
      {
        text: 'Hapus bagian',
        style: 'destructive',
        onPress: () => {
          segmen.current.pop();
          const sebelum = segmen.current[segmen.current.length - 1] ?? { sampai: 0, posisi: 0, garis: 0 };
          terkumpul.current = sebelum.sampai;
          setElapsed(sebelum.sampai);
          posisi.current = sebelum.posisi;
          scroll.setValue(sebelum.posisi);
          garisPos.current = sebelum.garis;
          garis.setValue(sebelum.garis);
          setPotong((p) => p.slice(0, -1));
          setJumlahSegmen(segmen.current.length);
          getarRingan();
        },
      },
    ]);
  };

  const selesaiRekam = async () => {
    // Nggak getar di sini: selama sesi audio merekam, iOS membisukan haptic
    // app (dan kalau lolos, getarnya kerekam mic). Getarnya pindah ke saat
    // Preview muncul — lihat setPending di mulaiRekam.
    if (modeSegmen) {
      // Dijeda = kamera udah lepas, tinggal sambung. Jalan = stop, nanti
      // rekamSegmen yang nutup.
      if (kini.current.jeda) return tutupSegmen();
      alasanStop.current = 'selesai';
      cameraRef.current?.stopRecording();
      return;
    }
    if (kini.current.jeda) {
      await cameraRef.current?.toggleRecordingAsync().catch(() => {});
    }
    cameraRef.current?.stopRecording();
  };

  /**
   * Jeda/lanjut rekaman. `toggleRecordingAsync` cuma ada di sebagian HP (di iOS
   * baru dari iOS 18), makanya tombolnya nggak dipasang sebelum kameranya bilang
   * sanggup — lihat `onCameraReady`. Tombol yang keliatan tapi nggak ngapa-ngapain
   * lebih jelek daripada tombol yang nggak ada.
   */
  const toggleJeda = async () => {
    if (!recording || !bisaJedaEfektif) return;
    if (modeSegmen) {
      if (jeda) {
        setJeda(false);
        mulaiTimer();
        lanjutGulung();
        jalanGaris(garisPos.current);
        rekamSegmen();
      } else {
        jedaTimer();
        setPotong((p) => [...p, terkumpul.current]);
        garis.stopAnimation((v) => {
          garisPos.current = v;
          ujungJeda.current.garis = v;
        });
        scroll.stopAnimation((v) => {
          posisi.current = v;
          ujungJeda.current.posisi = v;
        });
        setJeda(true);
        alasanStop.current = 'jeda';
        cameraRef.current?.stopRecording();
      }
      return;
    }
    try {
      await cameraRef.current?.toggleRecordingAsync();
    } catch {
      setError('Kameranya nggak bisa dijeda di HP ini.');
      return;
    }
    // Umpan baliknya visual (pil & garis jadi oren), bukan getar: lagi merekam.
    if (jeda) {
      mulaiTimer();
      lanjutGulung();
      jalanGaris(garisPos.current);
      setJeda(false);
    } else {
      jedaTimer();
      // Dicatat di sini, bukan pas dilanjutin: kalau user berhenti total dari
      // keadaan jeda, sekat terakhirnya tetep kegambar.
      setPotong((p) => [...p, terkumpul.current]);
      garis.stopAnimation((v) => {
        garisPos.current = v;
      });
      // Gulungan ikut berhenti di tempat, dan posisinya dicatat biar pas
      // dilanjutin dia nerusin dari situ, bukan ngulang dari atas.
      scroll.stopAnimation((v) => {
        posisi.current = v;
      });
      setJeda(true);
    }
  };

  const simpan = async (uri: string, trim: Trim, dipotong: boolean) => {
    if (!script) return;
    setMenyimpan(true);
    setError(null);
    // Development build iOS punya modul potong: filenya dipotong BENERAN
    // sebelum masuk Galeri, jadi yang di-upload ke TikTok udah bersih. Expo Go
    // nggak punya — jatuh ke cara lama: file utuh, titik potongnya dicatat dan
    // dipakai waktu diputer di app.
    let file = uri;
    let potongFisik = false;
    if (dipotong && videoTools.tersedia) {
      try {
        file = await videoTools.potong(uri, trim.start, trim.end);
        potongFisik = true;
      } catch (e) {
        // Gagal motong ≠ gagal nyimpen. Take-nya tetap diselamatkan utuh.
        console.warn('Gagal motong video:', e);
      }
    }
    // Tandai selesai duluan: videonya udah ada walau nyimpen ke galeri gagal.
    updateScript(script.id, {
      shot: true,
      videoUri: file,
      // File yang udah kepotong nggak butuh titik potong lagi — kalau dicatat,
      // pemutar bakal motong DUA kali.
      trimStart: !potongFisik && trim.start > 0.05 ? trim.start : undefined,
      trimEnd: potongFisik ? undefined : trim.end,
    });
    setJumlahRekaman((n) => n + 1);
    try {
      if (!mediaPerm?.granted) {
        const r = await requestMediaPerm();
        if (!r.granted) {
          setError('Video kerekam, tapi nggak bisa disimpan ke galeri tanpa izin.');
          setMenyimpan(false);
          return;
        }
      }
      // `Asset.create`, BUKAN `saveToLibraryAsync`. Yang kedua itu API lama dan
      // di expo-media-library 57 dia dimatiin — badannya cuma `throw`, jadi tiap
      // simpan pasti gagal berapa kali pun dicoba.
      //
      // Untungnya penggantinya justru yang kita butuh: dia BALIKIN id asset-nya.
      // Id itu yang bikin videonya bisa dibuka lagi nanti dari dalam app, tanpa
      // app nyimpen salinan kedua.
      const asset = await MediaLibrary.Asset.create(file);
      updateScript(script.id, { assetId: asset.id });
      setSaved(true);
      getarSukses();
    } catch (e) {
      // Pesan aslinya ikut ditampilin. Versi sebelumnya nelen error mentah-mentah
      // dan cuma bilang "gagal disalin" — dan itu yang bikin API yang udah mati
      // di atas nggak ketauan berbulan-bulan.
      // Pesan aslinya ke log, bukan ke layar: teks teknis bahasa Inggris nggak
      // ngasih tau user harus ngapain. Yang perlu dia tau: rekamannya aman.
      console.warn('Gagal simpan ke galeri:', e);
      getarGagal();
      setError('Videonya kerekam, tapi gagal masuk Galeri. Rekamannya tetap bisa diputar dari jadwal. Cek ruang penyimpanan HP kalau ini kejadian lagi.');
    }
    setMenyimpan(false);
    setPending(null);
  };

  const durasiTake = durasi || script?.durasi || DURASI[1] || 30;
  // Disegerin tiap render buat gesture & animasi yang dibikin sekali di atas.
  kini.current = {
    jarak,
    rekam: recording,
    jeda,
    ubah,
    durasi: durasiTake,
    speed,
    lebar: lebarLayar,
  };
  const lewatTarget = elapsed > durasiTake;
  tekanRana.current = () => {
    if (pending || menyambung || !script) return;
    if (!recording) return mulai();
    if (jeda) return toggleJeda();
    selesaiRekam();
  };
  /** Mode segmen butuh modul sambung (development build / build EAS iOS). */
  const modeSegmen = videoTools.tersedia;
  const bisaJedaEfektif = bisaJeda || modeSegmen;
  /** Durasi sekarang bukan salah satu preset = hasil ketikan sendiri. */
  const bukanPreset = !DURASI.includes(durasiTake as (typeof DURASI)[number]);
  const labelSpeed = `${speed.toFixed(1)}×`;
  /** Lampu beneran nyala: state-nya on DAN lensanya yang punya lampu. */
  const lampu = torch && facing === 'back';
  /** Buka/tutup satu panel setelan. Nutup panel durasi sekalian batalin ketikan
   *  custom — kalau nggak, input-nya balik lagi pas panelnya dibuka ulang. */
  const bukaPanel = (yang: 'durasi' | 'kualitas') =>
    setPanel((p) => {
      if (p === 'durasi') setCustomOn(false);
      return p === yang ? null : yang;
    });
  /** Cuma diangkat pas emang lagi ngetik angka custom. */
  const angkat = customOn ? angkatY : 0;

  return (
    <View style={styles.screen}>
      {/*
        Cermin: dua setelan yang HARUS digerakin barengan.

        iOS mencerminin PRATINJAU kamera depan otomatis (biar kerasa kayak
        ngaca), tapi FILE-nya nggak — dan `mirror` di expo-camera cuma nyentuh
        file, nggak nyentuh pratinjaunya. Itu sumber "waktu rekam beda sama
        hasilnya": dua-duanya diurus terpisah dan nggak pernah disamain.

        Jadi di sini `mirror` ngatur filenya, dan `scaleX: -1` mbalikin
        pratinjaunya waktu cermin DIMATIIN — buat ngebatalin cerminan bawaan
        iOS. Hasilnya apa pun setelannya, yang kamu lihat = yang kerekam.

        Lensa belakang nggak pernah dicerminin di dua-duanya, jadi nggak
        disentuh sama sekali.
      */}
      <CameraView
        ref={cameraRef}
        style={[
          StyleSheet.absoluteFill,
          facing === 'front' && !cermin ? { transform: [{ scaleX: -1 }] } : null,
        ]}
        mode="video"
        facing={facing}
        mirror={cermin}
        videoQuality={kualitas}
        // Lensa depan nggak punya lampu, jadi jangan pernah dinyalain di situ —
        // sisa state `torch` yang kebawa dari lensa belakang bakal bikin tombol
        // keliatan nyala padahal nggak ngefek apa-apa.
        enableTorch={facing === 'back' && torch}
        onCameraReady={() =>
          setBisaJeda(!!cameraRef.current?.getSupportedFeatures().toggleRecordingAsyncAvailable)
        }
      />

      {/*
        Garis progres, nempel di tepi ATAS layar dan selebar layar penuh.

        Ditaruh di luar `overlay` biar nggak kena padding-nya — garis yang
        berhenti 20pt sebelum tepi kebaca sebagai elemen borang, bukan sebagai
        ukuran sisa waktu.

        Sekat putih tiap kali dijeda: itu yang bikin jeda ada BEKASNYA. Tanpa
        itu, take yang dijeda tiga kali keliatan sama persis kayak yang direkam
        sekali jalan, dan nggak ada cara tau udah kepotong di mana aja.
      */}
      {/*
        Gelap tipis di atas & bawah layar, di BELAKANG semua tombol & teks.

        Teks di sini numpang langsung di atas video kamera, dan isi videonya
        nggak bisa ditebak: tembok putih atau jendela terang bikin teks putih
        ilang (~1:1). Gradien ini yang ngejamin kontrasnya, apa pun yang lagi
        disorot — dan bagian tengah layar tetap bening buat lihat diri sendiri.
      */}
      <LinearGradient
        pointerEvents="none"
        colors={['rgba(0,0,0,.6)', 'rgba(0,0,0,0)']}
        style={[styles.scrimAtas, { height: insets.top + 96 }]}
      />
      <LinearGradient
        pointerEvents="none"
        colors={['rgba(0,0,0,0)', 'rgba(0,0,0,.65)']}
        locations={[0, 0.45]}
        style={styles.scrimBawah}
      />

      {recording ? (
        <View style={[styles.garisTrek, { top: insets.top }]} pointerEvents="none">
          <Animated.View
            style={[
              styles.garisIsi,
              // Kuning = lagi ditahan. Garis yang berhenti nggak bisa dibedain
              // dari garis yang jalan pelan — warnanya yang bikin keadaan
              // "dijeda" kebaca sekali lihat.
              jeda && styles.garisJeda,
              { transform: [{ scaleX: garis }] },
            ]}
          />
          {potong.map((t) => (
            <View
              key={t}
              style={[styles.garisSekat, { left: `${Math.min(100, (t / durasiTake) * 100)}%` }]}
            />
          ))}
        </View>
      ) : null}

      <View style={[styles.overlay, { paddingTop: insets.top + S.sm, paddingBottom: insets.bottom + S.md }]}>
        {/* Bar atas: back · sumber script · timer */}
        {/* Pas ngerekam yang ketinggalan cuma TIMER. Sisanya nggak sekadar
            dimatiin tapi diilangin: tombol abu-abu yang nggak bisa dipencet
            tetep makan perhatian, dan yang dibutuhin di detik itu cuma teksnya
            sama sisa waktunya. Semua yang keilangan punya jalan balik lewat
            tombol rekam — pencet lagi, semuanya nongol. */}
        <View style={styles.topBar}>
          <Animated.View style={{ opacity: krom }} pointerEvents={sembunyiKrom ? 'none' : 'auto'}>
          <Tap
            style={styles.roundBtn}
            hitSlop={8}
            disabled={sembunyiKrom}
            onPress={() => (nav.canBack ? nav.back() : nav.select('home'))}
            accessibilityLabel="Tutup kamera"
            accessibilityElementsHidden={sembunyiKrom}
          >
            <StrokeIcon name="close" size={20} color="#fff" />
          </Tap>
          </Animated.View>

          {/* Ketuk = ganti hari. Ditaruh di judul, bukan tombol terpisah:
              di depan kamera makin sedikit tombol makin bagus, dan yang lagi
              dilihat user emang barisan ini. */}
          <Animated.View style={{ flex: 1, opacity: krom }} pointerEvents={sembunyiKrom ? 'none' : 'auto'}>
          <Tap
            style={styles.source}
            hitSlop={6}
            disabled={sembunyiKrom}
            accessibilityElementsHidden={sembunyiKrom}
            onPress={() => setPilihHari((v) => !v)}
            accessibilityHint="Ganti hari"
          >
            <Text style={styles.sourceTitle} numberOfLines={1} maxFontSizeMultiplier={SKALA_OVERLAY}>
              {script?.produk ?? 'Nggak ada script'}
            </Text>
            <Text style={styles.sourceMeta} numberOfLines={1} maxFontSizeMultiplier={SKALA_OVERLAY}>
              {fmtShort(fromISO(tanggal))}
              {script ? ` · ${index + 1}/${antrean.length} · ${toneLabel(script.tone)}` : ''} · ganti
              hari
            </Text>
          </Tap>
          </Animated.View>

          {/* Diam: cuma target di kanan. Merekam: pil merah di tengah, titik
              berkedip 1 Hz (2.5.14: indikator rekam yang jelas). Dijeda atau
              lewat target: oren. */}
          <View style={recording ? styles.timerTengah : null} pointerEvents="none">
            <View
              style={[styles.timer, recording && styles.timerOn, (lewatTarget || jeda) && recording && styles.timerOver]}
              accessible
              accessibilityLiveRegion="polite"
              accessibilityLabel={recording ? `${jeda ? 'Dijeda' : 'Merekam'} ${mmss(elapsed)} dari ${mmss(durasiTake)}` : `Target ${mmss(durasiTake)}`}
            >
              {recording ? <TitikRec jalan={!jeda} /> : null}
              <Text style={[styles.timerText, (lewatTarget || jeda) && recording && styles.timerTeksGelap]} maxFontSizeMultiplier={SKALA_OVERLAY}>
                {recording ? `${mmss(elapsed)} / ${mmss(durasiTake)}` : mmss(durasiTake)}
              </Text>
            </View>
          </View>
        </View>

        {/* Pemilih hari = kalender yang sama persis kayak di layar Kalender &
            Buat Script. Dulu di sini daftar tanggal memanjang, dan daftar itu
            cuma bisa nunjukin hari yang PUNYA script — nggak ada gambaran
            posisinya di bulan, nggak ada tanda hari yang udah kelar.

            Kartunya hitam tembus pandang, sama persis kayak panel prompter di
            bawahnya — satu bahasa buat semua yang ngambang di atas kamera.
            Sebelumnya putih pekat, dan itu nyilaukan sekaligus kelihatan
            ketempel dari app lain. */}
        {pilihHari ? (
          <>
            {/* Ketuk di luar kartu = tutup. Tanpa ini satu-satunya jalan keluar
                cuma milih tanggal — dan kartunya gede, jadi user yang cuma mau
                ngintip kalender kepaksa mindahin hari. */}
            <Tap
              style={StyleSheet.absoluteFill}
              onPress={() => setPilihHari(false)}
              accessibilityLabel="Tutup kalender"
            />
            <View style={styles.hariSheet}>
              <MonthGrid
                selected={tanggal}
                onPick={(iso) => {
                  setTanggal(iso);
                  setPilihHari(false);
                }}
                counts={counts}
                selesai={selesai}
                gelap
              />
            </View>
          </>
        ) : null}

        {/* Panggung prompter: panel melayang di dalam sini, bisa digeser & di-resize */}
        <View
          ref={panggungRef}
          style={styles.stage}
          onLayout={(e) => {
            const { width, height } = e.nativeEvent.layout;
            setStage({ w: Math.round(width), h: Math.round(height) });
          }}
        >
          {stage ? (
            <Animated.View
              ref={panelRef}
              style={[
                styles.panel,
                { left: pos.x, top: pos.y, width: size.x, height: size.y },
                // translateY, bukan ngubah `top`: posisi panel yang diatur user
                // disimpan ke disk, dan angkatan gara-gara keyboard itu cuma
                // sementara — nggak boleh ikut ke-save.
                angkatPanel ? { transform: [{ translateY: -angkatPanel }] } : null,
              ]}
            >
              {/* Pegangan geser. Sengaja bar tersendiri, bukan seluruh panel:
                  badan panel dipakai swipe kiri/kanan buat ganti script, dan
                  dua gestur di area yang sama itu selalu rebutan. */}
              <View style={styles.grip} {...dragPan.panHandlers}>
                <View style={styles.gripBar} />
              </View>

              {/* Kecepatan gulung nempel DI PROMPTER, bukan di baris setelan
                  kamera. Ini yang ngatur seberapa cepat teks di panel ini jalan
                  — nggak ada hubungannya sama lampu atau resolusi, dan pas lagi
                  syuting yang kepikiran "kecepetan/kelambatan" itu sambil
                  ngeliatin teksnya, bukan sambil ngeliatin bar di bawah.

                  Ini SATU-SATUNYA tombol yang ketinggalan pas ngerekam. Sisanya
                  urusan sebelum mulai; yang ini justru baru ketauan salahnya
                  setelah teksnya jalan, dan ngulang take cuma gara-gara
                  kecepetan itu ongkos yang nggak perlu. */}
              <View style={[styles.speedBtnWrap, styles.speedBaris]}>
                {/* −/+ 0.1×: ketukan pasti buat koreksi kecil SAMBIL merekam
                    (BIGVU). Penggaris tetap ada buat lompatan jauh. */}
                <Tap
                  style={styles.speedBtn}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 2 }}
                  onPress={() => {
                    const v = clampSpeed(kini.current.speed - 0.1);
                    setSpeed(v);
                    kunciSpeed(v);
                  }}
                  accessibilityLabel="Pelanin gulungan"
                >
                  <Text style={styles.speedBtnText} maxFontSizeMultiplier={SKALA_OVERLAY}>−</Text>
                </Tap>
                {/* Cuma label kecepatan yang bisa di-scrub. −/+ di luar pan: ketukan
                    yang meleset dikit nggak boleh kebaca geser (dulu kecepatan
                    anjlok ke 0.5× gara-gara X absolut di pojok kiri). */}
                <View {...speedPan.panHandlers}>
                <Tap
                  style={[styles.speedBtn, aturSpeed && styles.speedBtnOn]}
                  hitSlop={8}
                  onPress={() => setAturSpeed((v) => !v)}
                  accessibilityLabel={`Kecepatan gulung ${labelSpeed}`}
                  accessibilityState={{ expanded: aturSpeed }}
                >
                  <Text style={styles.speedBtnText} maxFontSizeMultiplier={SKALA_OVERLAY}>{labelSpeed}</Text>
                </Tap>
                </View>
                <Tap
                  style={styles.speedBtn}
                  hitSlop={{ top: 8, bottom: 8, left: 2, right: 8 }}
                  onPress={() => {
                    const v = clampSpeed(kini.current.speed + 0.1);
                    setSpeed(v);
                    kunciSpeed(v);
                  }}
                  accessibilityLabel="Cepetin gulungan"
                >
                  <Text style={styles.speedBtnText} maxFontSizeMultiplier={SKALA_OVERLAY}>+</Text>
                </Tap>
              </View>

              {aturSpeed ? (
                <Penggaris
                  nilai={speed}
                  ikut={scrub}
                  onGeser={setSpeed}
                  onLepas={kunciSpeed}
                  onPilih={(v) => {
                    setSpeed(v);
                    kunciSpeed(v);
                    setAturSpeed(false);
                  }}
                />
              ) : null}

              {/* Tombol ubah teks. Di pojok kanan-ATAS, sejajar sama pegangan
                  ubah-ukuran di kanan-bawah — dua sudut yang sama-sama nggak
                  kepakai teks. Dikunci pas ngerekam. */}
              <Tap
                style={[styles.ubahBtn, ubah && styles.ubahBtnOn, (recording || hitung !== null) && styles.lenyap]}
                hitSlop={8}
                disabled={recording}
                accessibilityLabel={ubah ? 'Selesai ubah teks' : 'Ubah teks script'}
                onPress={() =>
                  setUbah((v) => {
                    if (v) {
                      Keyboard.dismiss();
                      setAngkatPanel(0);
                    }
                    return !v;
                  })
                }
              >
                <StrokeIcon
                  name={ubah ? 'check' : 'pencil'}
                  size={15}
                  color={recording ? '#8b8b8b' : '#fff'}
                  strokeWidth={2}
                />
              </Tap>

              <View
                style={styles.panelBody}
                onLayout={(e) => setViewH(e.nativeEvent.layout.height)}
                {...gulungPan.panHandlers}
              >
                {antrean.length === 0 ? (
                  <View style={styles.panelKosong}>
                    <Text style={styles.panelKosongText}>
                      Nggak ada script di {fmtLong(fromISO(tanggal))}.
                    </Text>
                    <Text style={styles.panelKosongSub}>
                      Ketuk judul buat ganti hari.
                    </Text>
                  </View>
                ) : null}
                <FlatList
                  ref={listRef}
                  data={antrean}
                  keyExtractor={(s) => s.id}
                  horizontal
                  pagingEnabled
                  scrollEnabled={!recording && !ubah}
                  showsHorizontalScrollIndicator={false}
                  getItemLayout={(_, i) => ({ length: box.w, offset: box.w * i, index: i })}
                  onMomentumScrollEnd={(e) => {
                    // box.w masih 0 sampai loadBox() resolve. Tanpa penjaga ini
                    // hasil baginya NaN, index jadi NaN, dan layarnya loncat ke
                    // "nggak ada script" padahal antreannya ada.
                    if (!box.w) return;
                    const i = Math.round(e.nativeEvent.contentOffset.x / box.w);
                    if (Number.isFinite(i)) setIndex(Math.min(Math.max(i, 0), antrean.length - 1));
                  }}
                  renderItem={({ item, index: i }) => {
                    const isi = (
                      <>
                        {/* Penanda "udah kerekam". Cuma lencana — teksnya
                            SENGAJA nggak diredupin: yang lagi dilihat di sini
                            justru naskah yang mau dibaca ulang, dan bikin dia
                            susah dibaca itu kebalikan dari gunanya. */}
                        {item.shot ? (
                          <View style={styles.kelarChip}>
                            <StrokeIcon name="check" size={11} color="#bff0d0" strokeWidth={2.6} />
                            <Text style={styles.kelarText}>Udah direkam</Text>
                          </View>
                        ) : null}

                        {/* Komponen yang sama dengan kartu hasil & detail —
                            bagian kosong (script tulis tangan) ikut ilang, jadi
                            nggak ada judul nyantol tanpa isi di depan kamera. */}
                        <ScriptSections
                          script={item}
                          // Cuma halaman yang lagi dilihat yang bisa diketik —
                          // halaman tetangga ikut ke-mount, dan kotak isian yang
                          // nggak keliatan cuma bikin rebutan fokus.
                          edit={ubah && i === index}
                          onChange={(field, value) => updateScript(item.id, { [field]: value })}
                          labelStyle={styles.blokLabel}
                          bodyStyle={styles.blokBody}
                          inputStyle={styles.blokInput}
                          visualStyle={styles.visual}
                          gap={S.xl}
                        />
                        <View style={{ height: 90 }} />
                      </>
                    );

                    /**
                     * MODE UBAH pakai ScrollView beneran; mode baca pakai
                     * translateY yang dianimasiin.
                     *
                     * Dua-duanya perlu, dan nggak bisa ditukar. Gulungan
                     * prompter waktu rekam itu ANIMASI berdurasi — ScrollView
                     * nggak bisa disuruh jalan pelan-pelan selama 30 detik.
                     * Sebaliknya, waktu ngetik yang dibutuhin gulungan yang
                     * ngerti kotak isian: kotak teks di iOS nyaut tarikan jari
                     * yang mulai di atasnya, dan cuma UIScrollView beneran yang
                     * bisa ngambil alih dari dia. Itu sebabnya sebelum ini
                     * teksnya cuma bisa digeser dari sela-sela kosong.
                     *
                     * Nggak pernah barengan: ngedit dikunci selama ngerekam.
                     */
                    if (ubah && i === index) {
                      return (
                        <View style={[styles.page, { width: box.w }]}>
                          <ScrollView
                            showsVerticalScrollIndicator={false}
                            keyboardShouldPersistTaps="handled"
                            keyboardDismissMode="none"
                          >
                            {isi}
                          </ScrollView>
                        </View>
                      );
                    }

                    return (
                      <View style={[styles.page, { width: box.w }]}>
                        {/* Cuma halaman aktif yang digulung; sisanya diam nunggu giliran */}
                        <Animated.View
                          style={i === index ? { transform: [{ translateY: scroll }] } : undefined}
                          onLayout={(e) => {
                            const h = e.nativeEvent.layout.height;
                            setTinggi((p) => (p[item.id] === h ? p : { ...p, [item.id]: h }));
                          }}
                        >
                          {isi}
                        </Animated.View>
                      </View>
                    );
                  }}
                />
              </View>

              {antrean.length > 1 ? (
                <View style={styles.dots}>
                  {antrean.map((s, i) => (
                    <View
                      key={s.id}
                      style={[
                        styles.dot,
                        // Hijau = udah kerekam. Bahasa warna yang sama kayak
                        // lencana di kalender, jadi nggak ada yang perlu
                        // dihapal dua kali.
                        s.shot && styles.dotKelar,
                        i === index && styles.dotOn,
                        i === index && s.shot && styles.dotOnKelar,
                      ]}
                    />
                  ))}
                </View>
              ) : null}

              {/* Pegangan resize di pojok kanan-bawah */}
              <View style={styles.resize} {...resizePan.panHandlers}>
                <View style={styles.resizeMark} />
                <View style={[styles.resizeMark, styles.resizeMark2]} />
              </View>
            </Animated.View>
          ) : null}
        </View>

        {error ? <Text style={styles.error}>{error}</Text> : null}
        {saved ? <Text style={styles.ok}>Tersimpan ke galeri, script ditandai selesai.</Text> : null}

        {/*
          Setelan: SATU baris nilai, pilihannya baru mekar pas dipencet.

          Dulu tiga baris kebentang terus (durasi, kecepatan, kamera) dan itu
          nutupin sepertiga bawah layar buat setelan yang disentuh sekali di
          awal sesi. Sekarang yang keliatan cuma nilainya sekarang.

          Panelnya MELAYANG di atas baris (`position: absolute`), bukan nambah
          baris. Ini bukan pilihan gaya: `stage` itu flex:1, jadi apa pun yang
          nambah tinggi di bawah panggung bikin tombol rekam naik-turun — dan
          tombol rekam nggak boleh gerak seujung piksel pun.
        */}
        <Animated.View
          ref={barisRef}
          style={[
            styles.setelan,
            { opacity: krom, transform: [{ translateY: -angkat }] },
          ]}
          pointerEvents={sembunyiKrom ? 'none' : 'auto'}
          accessibilityElementsHidden={sembunyiKrom}
        >
          {panel ? (
            <View style={styles.panelWrap} pointerEvents="box-none">
              <View style={[styles.bar, !!angkat && styles.barPekat]}>
                {panel === 'kualitas' ? (
                  KUALITAS.map((q) => (
                    <Tap
                      key={q}
                      onPress={() => {
                        setKualitas(q);
                        setPanel(null);
                      }}
                      style={[styles.chip, kualitas === q && styles.chipOn]}
                    >
                      <Text style={[styles.chipText, kualitas === q && styles.chipTextOn]}>{q}</Text>
                    </Tap>
                  ))
                ) : (
                  <>
                    {DURASI.map((d) => (
                      <Tap
                        key={d}
                        onPress={() => {
                          setCustomOn(false);
                          pilihDurasi(d);
                          setPanel(null);
                        }}
                        style={[styles.chip, durasiTake === d && !customOn && styles.chipOn]}
                      >
                        <Text
                          style={[
                            styles.chipText,
                            durasiTake === d && !customOn && styles.chipTextOn,
                          ]}
                        >
                          {d}s
                        </Text>
                      </Tap>
                    ))}
                    {customOn ? (
                      /* Input + tombol centang. Tanpa tombol konfirmasi, user
                         nggak tau kapan angkanya kepakai — dan chip-nya
                         keliatan ilang. */
                      <View style={styles.customBox}>
                        <TextInput
                          value={customText}
                          onChangeText={setCustomText}
                          keyboardType="number-pad"
                          autoFocus
                          maxLength={3}
                          placeholder="detik"
                          accessibilityLabel="Durasi lain, dalam detik"
                          placeholderTextColor="rgba(255,255,255,.5)"
                          style={styles.customInput}
                          onSubmitEditing={terapkanCustom}
                          returnKeyType="done"
                        />
                        <Tap style={styles.customOk} onPress={terapkanCustom} hitSlop={6} accessibilityLabel="Pakai durasi ini">
                          <StrokeIcon name="check" size={15} color="#fff" />
                        </Tap>
                      </View>
                    ) : (
                      <Tap
                        onPress={() => {
                          setCustomText(String(durasiTake));
                          setCustomOn(true);
                        }}
                        style={[styles.chip, bukanPreset && styles.chipOn]}
                      >
                        <Text style={[styles.chipText, bukanPreset && styles.chipTextOn]}>
                          Custom
                        </Text>
                      </Tap>
                    )}
                  </>
                )}
              </View>
            </View>
          ) : null}

          <View style={styles.bar}>
            <Tap
              onPress={() => bukaPanel('durasi')}
              style={[styles.chip, panel === 'durasi' && styles.chipBuka]}
            >
              <Text style={styles.chipText} maxFontSizeMultiplier={SKALA_OVERLAY}>{durasiTake}s</Text>
            </Tap>

            {/* Flash & cermin nggak punya panel: dua-duanya cuma nyala/mati,
                dan keadaannya kebaca dari warna chip-nya sendiri. Bikin panel
                isi dua pilihan cuma nambah satu ketukan tanpa nambah kejelasan. */}
            <Tap
              // Lensa depan nggak punya lampu. Dimatiin, bukan diilangin — biar
              // barisnya nggak gonjang-ganjing tiap kali flip dipencet.
              disabled={facing === 'front'}
              onPress={() => setTorch((v) => !v)}
              accessibilityLabel="Lampu"
              accessibilityState={{ selected: lampu, disabled: facing === 'front' }}
              style={[
                styles.chip,
                styles.chipIkon,
                lampu && styles.chipOn,
                facing === 'front' && styles.chipMati,
              ]}
            >
              <StrokeIcon name="bolt" size={15} color={lampu ? '#fff' : 'rgba(255,255,255,.85)'} />
              {/* Mati = dicoret (bolt.slash), bukan cuma lebih redup. */}
              {!lampu ? <Coret size={15} color="rgba(255,255,255,.85)" /> : null}
            </Tap>

            <Tap
              onPress={gantiLamaHitung}
              style={[styles.chip, lamaHitung > 0 && styles.chipOn]}
              accessibilityLabel={`Hitung mundur: ${lamaHitung ? `${lamaHitung} detik` : 'mati'}`}
              accessibilityHint="Ketuk buat ganti"
            >
              <StrokeIcon name="timer" size={14} color="#fff" />
              <Text style={styles.chipText} maxFontSizeMultiplier={SKALA_OVERLAY}>{lamaHitung ? `${lamaHitung}s` : 'Mati'}</Text>
            </Tap>

            <Tap
              onPress={() => bukaPanel('kualitas')}
              style={[styles.chip, panel === 'kualitas' && styles.chipBuka]}
            >
              <Text style={styles.chipText} maxFontSizeMultiplier={SKALA_OVERLAY}>{kualitas}</Text>
            </Tap>

          </View>
        </Animated.View>

        {/* Bar bawah: video terakhir · shutter · flip */}
        <View style={styles.bottomBar}>
          <View style={styles.side}>
            {/* Slot "saved video" dari board. Nggak nampilin thumbnail asli —
                bikin thumbnail video butuh dependensi sendiri; ini nunjukin
                jumlah rekaman sesi ini dan bawa ke jadwalnya. */}
            {/* Jalan  -> jeda. Dijeda -> selesai.
                Nggak pernah dua tombol yang artinya sama: begitu "lanjut"
                pindah ke tombol besar, slot ini kebagian "selesai". */}
            {/* Jalan: kiri = jeda. Dijeda (pola TikTok): kiri = hapus bagian
                terakhir, kanan = Selesai ✓ — tombol besar di tengah = lanjut. */}
            {recording && bisaJedaEfektif && !jeda ? (
              <TombolBerlabel label="Jeda">
                <Tap style={styles.roundBtn} hitSlop={8} onPress={toggleJeda} accessibilityLabel="Jeda rekaman">
                  <StrokeIcon name="pause" size={17} color="#fff" strokeWidth={2.6} />
                </Tap>
              </TombolBerlabel>
            ) : recording && jeda ? (
              modeSegmen && jumlahSegmen > 0 ? (
                <TombolBerlabel label="Hapus">
                  <Tap style={styles.roundBtn} hitSlop={8} onPress={hapusSegmen} accessibilityLabel="Hapus bagian terakhir">
                    <StrokeIcon name="trash" size={18} color="#fff" />
                  </Tap>
                </TombolBerlabel>
              ) : null
            ) : jumlahRekaman ? (
              <Tap
                style={styles.thumb}
                accessibilityLabel={`${jumlahRekaman} rekaman sesi ini, buka jadwal`}
                onPress={() =>
                  nav.select('calendar', script ? { date: script.date, scriptId: script.id } : {})
                }
              >
                <StrokeIcon name="check" size={18} color="#fff" />
                <Text style={styles.thumbCount}>{jumlahRekaman}</Text>
              </Tap>
            ) : null}
          </View>

          <Shutter
            merekam={recording && !jeda}
            disabled={!script}
            label={hitung !== null ? 'Batal hitung mundur' : !recording ? 'Mulai rekam' : jeda ? 'Lanjut rekam' : 'Berhenti rekam'}
            /*
              Tiga arti, satu tombol — dan tiap saat cuma ada satu yang masuk
              akal di bawah jempol:
                diam    -> mulai
                jalan   -> stop (kotak)
                dijeda  -> LANJUT (bunder lagi)
              Waktu dijeda, "selesai" pindah ke tombol samping. Dulu tombol ini
              tetep stop pas dijeda, jadi yang paling gampang kepencet justru
              yang nutup take — padahal yang dimau hampir selalu nerusin.
            */
            onPress={!recording ? () => mulai() : jeda ? toggleJeda : selesaiRekam}
            // Tahan = langsung rekam tanpa hitung mundur (buat yang udah siap).
            onLongPress={!recording && hitung === null ? () => mulai(true) : undefined}
          />

          {/* Cermin bersebelahan sama flip, bukan di baris setelan. Dua-duanya
              soal kameranya sendiri — yang satu milih lensa, yang satu ngatur
              gimana lensa itu kelihatan — sementara baris setelan isinya soal
              take-nya (durasi, resolusi). Flip tetep paling pinggir biar posisi
              yang udah biasa dipencet nggak pindah. */}
          <View style={styles.side}>
            {recording && jeda ? (
              <TombolBerlabel label="Selesai">
                <Tap
                  style={[styles.roundBtn, styles.roundBtnOn]}
                  hitSlop={8}
                  onPress={selesaiRekam}
                  accessibilityLabel="Selesai rekam"
                >
                  <StrokeIcon name="check" size={18} color="#16181c" strokeWidth={2.6} />
                </Tap>
              </TombolBerlabel>
            ) : (
            <>
            <Tap
              // Diredupin di lensa belakang, bukan diilangin: kalau di-unmount,
              // tinggi bar ini berubah tiap flip dan tombol rekam ikut geser.
              style={[
                styles.roundBtn,
                cermin && styles.roundBtnOn,
                (recording || facing === 'back') && styles.lenyap,
              ]}
              hitSlop={8}
              disabled={recording || facing === 'back'}
              accessibilityLabel="Cermin"
              accessibilityState={{ selected: cermin, disabled: recording || facing === 'back' }}
              onPress={() =>
                setCermin((v) => {
                  saveCermin(!v);
                  return !v;
                })
              }
            >
              <StrokeIcon
                name="mirror"
                size={19}
                color={cermin ? '#16181c' : '#fff'}
                strokeWidth={1.8}
              />
            </Tap>
            <Tap
              style={[styles.roundBtn, (recording || hitung !== null) && styles.lenyap]}
              hitSlop={8}
              disabled={recording}
              onPress={() => setFacing((f) => (f === 'front' ? 'back' : 'front'))}
              accessibilityLabel="Ganti kamera depan/belakang"
            >
              <StrokeIcon name="flip" size={20} color="#fff" strokeWidth={2} />
            </Tap>
            </>
            )}
          </View>
        </View>

        {/* Cuma ngomong kalau ada keadaan yang NGGAK kelihatan dari layarnya.
            Gagang, pojok resize, titik halaman, dan tombol jeda udah ngejelasin
            dirinya sendiri; kalimat panjang yang ngulang semua itu cuma bikin
            layar kamera rame. Barisnya tetap dirender (walau kosong) biar
            tombol rekam nggak naik-turun. */}
        <Text style={styles.hint} numberOfLines={1}>
          {jeda ? 'Dijeda' : ubah ? 'Lagi ngedit teks' : ' '}
        </Text>
      </View>

      {hitung !== null ? <AngkaHitung n={hitung} /> : null}
      {menyambung ? (
        <View style={styles.hitungLapis} accessibilityLiveRegion="polite">
          <ActivityIndicator color="#fff" />
          <Text style={styles.hitungBatal}>Nyambungin bagian rekaman…</Text>
        </View>
      ) : null}

      {pending ? (
        <Preview
          uri={pending}
          busy={menyimpan}
          error={error}
          onRetake={() => {
            setPending(null);
            setError(null);
          }}
          onSave={(trim, dipotong) => simpan(pending, trim, dipotong)}
        />
      ) : null}
    </View>
  );
}

function Kosong({
  judul,
  pesan,
  aksi,
  onPress,
  onClose,
}: {
  judul: string;
  pesan: string;
  aksi?: string;
  onPress: () => void;
  onClose: () => void;
}) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.screen, styles.kosong, { paddingTop: insets.top + S.sm }]}>
      <Tap style={[styles.roundBtn, styles.kosongClose]} hitSlop={8} onPress={onClose} accessibilityLabel="Tutup">
        <StrokeIcon name="close" size={20} color="#fff" />
      </Tap>
      <ScrollView contentContainerStyle={styles.kosongBody}>
        <Text style={styles.kosongJudul}>{judul}</Text>
        <Text style={styles.kosongPesan}>{pesan}</Text>
        {aksi ? (
          <Tap style={styles.kosongBtn} onPress={onPress}>
            <Text style={styles.kosongBtnText}>{aksi}</Text>
          </Tap>
        ) : null}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#101215' },
  overlay: { flex: 1, paddingHorizontal: GUTTER },
  scrimAtas: { position: 'absolute', top: 0, left: 0, right: 0 },
  scrimBawah: { position: 'absolute', bottom: 0, left: 0, right: 0, height: 300 },

  garisTrek: {
    position: 'absolute',
    left: 0,
    right: 0,
    height: GARIS,
    backgroundColor: 'rgba(255,255,255,.22)',
    zIndex: 10,
  },
  /**
   * `scaleX` + `transformOrigin: 'left'`, BUKAN width yang dianimasiin.
   *
   * Transform itu satu-satunya yang bisa dijalanin driver native — lebar nggak
   * bisa. Bedanya kerasa: yang ini jalan di luar thread JS, jadi garisnya tetep
   * mulus walau layarnya lagi sibuk nge-render timer sama teks prompter.
   */
  garisIsi: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
    transformOrigin: 'left',
    backgroundColor: BLUE,
  },
  // Satu warna per arti: oren = berhenti sementara / lewat target.
  garisJeda: { backgroundColor: OREN_JEDA },
  /** Sekat jeda. Digambar DI ATAS isi, jadi tetep kelihatan waktu kelewatan. */
  garisSekat: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    width: 2,
    marginLeft: -1,
    backgroundColor: 'rgba(255,255,255,.9)',
  },

  topBar: { flexDirection: 'row', alignItems: 'center', gap: S.md },
  roundBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(0,0,0,.6)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  source: { flex: 1, alignItems: 'center' },
  sourceTitle: { fontFamily: FONT.extrabold, fontSize: TEKS.isi, color: '#fff' },
  sourceMeta: {
    fontFamily: FONT.medium,
    fontSize: TEKS.mikro,
    color: '#fff',
    marginTop: 1,
    // Di atas frame kamera yang terang, putih tanpa bayangan cuma 3:1.
    textShadowColor: 'rgba(0,0,0,.6)',
    textShadowRadius: 4,
  },
  /** Daftar hari, nempel persis di bawah bar atas. Absolut biar munculnya nggak
   *  ngedorong panggung prompter — ukuran panel yang udah diatur user harus tetap. */
  hariSheet: {
    position: 'absolute',
    top: 92,
    left: GUTTER,
    right: GUTTER,
    // Jauh lebih pekat dari `panel` (.45). Prompter cuma beberapa baris teks
    // gede, kalendernya 42 sel kecil — di .62 gambar kamera masih nembus dan
    // gridnya kebaca kayak ngambang, bukan kayak kartu.
    backgroundColor: 'rgba(0,0,0,.88)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,.14)',
    borderRadius: RADIUS.card,
    padding: S.lg,
    boxShadow: '0 24px 60px -20px rgba(0,0,0,.8)',
    zIndex: 5,
  },

  timer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: S.sm - 2,
    height: 34,
    paddingHorizontal: S.md,
    borderRadius: 17,
    backgroundColor: 'rgba(0,0,0,.6)',
  },
  timerOn: { backgroundColor: 'rgba(255,59,48,.92)' },
  timerOver: { backgroundColor: OREN_JEDA },
  timerTeksGelap: { color: '#3a1f00' },
  /** Saat merekam pil-nya pindah ke TENGAH atas (Apple Camera): titik paling
   *  kelihatan, nggak ketutup jempol. */
  timerTengah: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' },
  // Angka lebar-tetap: tanpa ini timernya goyang kiri-kanan tiap detik.
  timerText: { fontFamily: FONT.bold, fontSize: TEKS.keterangan, color: '#fff', fontVariant: ['tabular-nums'] },

  stage: { flex: 1, marginTop: S.md, marginBottom: S.md },
  // .6, bukan .45: teks putih di atasnya harus kebaca walau yang di belakang
  // panel itu tembok putih / jendela terang. .45 cuma 3.4:1 di kasus itu.
  panel: {
    position: 'absolute',
    borderRadius: RADIUS.card,
    backgroundColor: 'rgba(0,0,0,.6)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,.14)',
    overflow: 'hidden',
  },
  grip: { height: 26, alignItems: 'center', justifyContent: 'center' },
  gripBar: { width: 44, height: 4, borderRadius: 2, backgroundColor: 'rgba(255,255,255,.45)' },
  panelBody: { flex: 1 },
  page: { flex: 1, paddingHorizontal: S.lg + 2, paddingTop: S.sm },
  /** Tombol ubah teks: pojok kanan-atas panel, seukuran pegangan resize. */
  ubahBtn: {
    position: 'absolute',
    right: 6,
    top: 6,
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,.16)',
    zIndex: 3,
  },
  ubahBtnOn: { backgroundColor: 'rgba(90,190,120,.85)' },
  /** Pembungkus yang megang gestur tahan-geser. Posisi absolutnya pindah ke
   *  sini biar tombolnya sendiri tetep polos. */
  speedBtnWrap: { position: 'absolute', left: 6, top: 6, zIndex: 3 },
  speedBaris: { flexDirection: 'row', gap: 4 },
  /** Kecepatan gulung: pojok kiri-atas panel, kembaran `ubahBtn` di kanan. */
  speedBtn: {
    height: 30,
    paddingHorizontal: S.md,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,.16)',
  },
  speedBtnOn: { backgroundColor: 'rgba(255,255,255,.34)' },
  speedBtnText: { fontFamily: FONT.bold, fontSize: TEKS.keterangan, color: '#fff', fontVariant: ['tabular-nums'] },
  /** Penggaris nempel di bawah tombolnya dan MELAYANG di atas teks: dia numpang
   *  lewat sebentar, nggak boleh ngegeser satu baris pun. */
  garisWrap: {
    position: 'absolute',
    top: 42,
    left: 6,
    right: 6,
    height: 40,
    borderRadius: RADIUS.chip - 4,
    backgroundColor: 'rgba(0,0,0,.62)',
    justifyContent: 'center',
    zIndex: 4,
  },
  garisTengah: {
    position: 'absolute',
    alignSelf: 'center',
    width: TAKIK - 10,
    height: 28,
    borderRadius: 8,
    backgroundColor: 'rgba(255,255,255,.2)',
  },
  takik: { width: TAKIK, alignItems: 'center', justifyContent: 'center' },
  takikText: { fontFamily: FONT.bold, fontSize: TEKS.keterangan, color: 'rgba(255,255,255,.5)' },
  takikTextOn: { fontSize: TEKS.isi, color: '#fff' },
  /** Kotak isian pas mode ubah — tipis aja, teksnya tetap yang paling kebaca. */
  blokInput: {
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,.35)',
    borderRadius: RADIUS.chip - 6,
    backgroundColor: 'rgba(255,255,255,.08)',
    paddingHorizontal: S.sm,
    paddingVertical: S.xs,
  },
  /** Tombol bulat yang lagi aktif — dipakai jeda dan cermin. */
  roundBtnOn: { backgroundColor: 'rgba(255,255,255,.9)' },

  resize: {
    position: 'absolute',
    right: 0,
    bottom: 0,
    width: 40,
    height: 40,
    alignItems: 'flex-end',
    justifyContent: 'flex-end',
    padding: S.sm,
  },
  resizeMark: {
    position: 'absolute',
    right: 7,
    bottom: 7,
    width: 15,
    height: 2,
    borderRadius: 1,
    backgroundColor: 'rgba(255,255,255,.55)',
    transform: [{ rotate: '-45deg' }],
  },
  resizeMark2: { right: 5, bottom: 5, width: 8 },
  blokLabel: {
    fontFamily: FONT.extrabold,
    fontSize: TEKS.mikro,
    letterSpacing: TRACKING_KAPITAL,
    textTransform: 'uppercase',
    color: '#dcefff',
  },
  blokBody: { fontFamily: FONT.semibold, fontSize: TEKS.judulKartu, lineHeight: 34, color: '#fff', marginTop: S.xs + 2 },
  visual: {
    fontFamily: FONT_MIRING.regular,
    fontSize: TEKS.isi,
    lineHeight: 22,
    color: 'rgba(255,255,255,.85)',
  },
  dots: {
    position: 'absolute',
    bottom: S.sm,
    left: 0,
    right: 0,
    flexDirection: 'row',
    justifyContent: 'center',
    gap: S.sm - 2,
  },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: 'rgba(255,255,255,.35)' },
  dotKelar: { backgroundColor: 'rgba(120,220,160,.55)' },
  dotOn: { backgroundColor: '#fff', width: 18 },
  dotOnKelar: { backgroundColor: '#8ee5ae' },
  panelKosong: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: S.xl },
  panelKosongText: {
    fontFamily: FONT.bold,
    fontSize: TEKS.isi,
    color: 'rgba(255,255,255,.9)',
    textAlign: 'center',
  },
  panelKosongSub: {
    fontFamily: FONT.medium,
    fontSize: TEKS.keterangan,
    color: 'rgba(255,255,255,.85)',
    textAlign: 'center',
    marginTop: 4,
  },
  /** Lencana "udah kerekam" di atas naskah. */
  kelarChip: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 5,
    paddingHorizontal: S.sm,
    paddingVertical: 3,
    marginBottom: S.sm,
    borderRadius: RADIUS.chip - 6,
    backgroundColor: 'rgba(60,150,95,.4)',
  },
  kelarText: { fontFamily: FONT.bold, fontSize: TEKS.mikro, color: '#bff0d0' },

  error: {
    fontFamily: FONT.semibold,
    fontSize: TEKS.keterangan,
    lineHeight: 19,
    color: '#ffd9d3',
    backgroundColor: 'rgba(150,40,25,.78)',
    borderRadius: RADIUS.chip,
    padding: S.md,
    marginBottom: S.md,
  },
  ok: {
    fontFamily: FONT.semibold,
    fontSize: TEKS.keterangan,
    lineHeight: 19,
    color: '#d8f6e6',
    backgroundColor: 'rgba(25,120,80,.78)',
    borderRadius: RADIUS.chip,
    padding: S.md,
    marginBottom: S.md,
  },

  /** Pembungkus baris setelan: jadi jangkar buat panel yang melayang. */
  setelan: { alignSelf: 'center', alignItems: 'center' },
  /** Panel melayang tepat di atas baris. `bottom` DIPATOK, bukan '100%':
   *  tingginya bar juga dipatok, jadi dua angka ini nggak bisa lepas satu sama
   *  lain, dan nggak ada tebak-tebakan soal dukungan persen di posisi absolut. */
  panelWrap: {
    position: 'absolute',
    bottom: BAR_H + S.sm,
    left: 0,
    right: 0,
    alignItems: 'center',
  },
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    // Dipatok: tiap perubahan tinggi di bawah panggung ngegeser tombol rekam.
    height: BAR_H,
    gap: S.sm - 2,
    backgroundColor: 'rgba(0,0,0,.6)',
    borderRadius: RADIUS.chip,
    paddingHorizontal: S.xs,
    marginBottom: S.sm,
  },
  // Pas lagi naik, barisnya nimpa preview kamera — bukan lagi di zona kontrol
  // yang udah gelap. Latarnya dipekatin biar angkanya tetep kebaca walau yang
  // di belakangnya muka user yang lagi kena lampu.
  /** Pas keyboard kebuka panelnya dipekatin — di atas kamera yang terang,
   *  latar tipis bikin angka yang lagi diketik nyaris nggak kebaca. */
  barPekat: { backgroundColor: 'rgba(0,0,0,.78)' },
  chip: {
    paddingHorizontal: S.md + 2,
    height: BAR_H - S.sm,
    borderRadius: RADIUS.chip - 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  /** Chip yang isinya ikon doang — nggak perlu selebar chip berteks. */
  chipIkon: { paddingHorizontal: S.md - 2 },
  chipOn: { backgroundColor: BLUE },
  /** Panelnya lagi kebuka — beda dari `chipOn` yang artinya "nilai kepilih". */
  chipBuka: { backgroundColor: 'rgba(255,255,255,.22)' },
  chipMati: { opacity: 0.35 },
  chipText: { fontFamily: FONT.bold, fontSize: TEKS.keterangan, color: '#fff' },
  chipTextOn: { color: '#fff' },
  customBox: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: S.sm,
    paddingRight: S.xs,
    gap: S.xs,
    borderRadius: RADIUS.chip - 4,
    backgroundColor: BLUE,
  },
  customInput: {
    minWidth: 46,
    fontFamily: FONT.bold,
    fontSize: TEKS.keterangan,
    color: '#fff',
    textAlign: 'center',
    paddingVertical: S.sm,
  },
  customOk: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: 'rgba(255,255,255,.28)',
    alignItems: 'center',
    justifyContent: 'center',
  },

  /** Ilang tapi TETAP makan ruang. Tiap elemen di bawah panggung itu penahan
   *  tinggi: di-unmount = tombol rekam melorot ke tepi bawah. */
  lenyap: { opacity: 0 },
  berlabel: { alignItems: 'center' },
  berlabelTeks: {
    position: 'absolute',
    top: 48,
    fontFamily: FONT.semibold,
    fontSize: TEKS.mikro,
    color: '#fff',
    textShadowColor: 'rgba(0,0,0,.6)',
    textShadowRadius: 4,
  },
  hitungLapis: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,.25)',
  },
  hitungAngka: {
    fontFamily: FONT.extrabold,
    fontSize: TEKS.hitungMundur,
    lineHeight: 132,
    color: '#F5F2EC',
    fontVariant: ['tabular-nums'],
    textShadowColor: 'rgba(0,0,0,.45)',
    textShadowRadius: 12,
  },
  hitungBatal: { fontFamily: FONT.semibold, fontSize: TEKS.kecil, color: '#fff', marginTop: S.sm, textShadowColor: 'rgba(0,0,0,.6)', textShadowRadius: 4 },

  bottomBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: S.lg,
  },
  /**
   * Lebarnya dipatok SAMA di kiri & kanan, dan diukur dari sisi yang paling
   * penuh (kanan: cermin + flip). Kalau tiap sisi dibiarin selebar isinya,
   * tombol rekam di tengah ikut kegeser tiap kali salah satu sisi berubah isi
   * — dan itu tombol yang paling nggak boleh pindah di layar ini.
   */
  side: {
    width: 44 * 2 + S.sm,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: S.sm,
  },
  thumb: {
    width: 46,
    height: 46,
    borderRadius: RADIUS.chip - 2,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: 'rgba(255,255,255,.8)',
    backgroundColor: 'rgba(25,120,80,.85)',
  },
  thumbCount: { fontFamily: FONT.bold, fontSize: TEKS.mikro, color: '#fff', marginTop: 1 },
  shutterRing: {
    width: 76,
    height: 76,
    borderRadius: 38,
    borderWidth: 4,
    borderColor: 'rgba(255,255,255,.9)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  shutter: { width: 58, height: 58, borderRadius: 29, backgroundColor: '#ff4d4d' },
  shutterStop: { width: 28, height: 28, borderRadius: 7, backgroundColor: '#ff4d4d' },
  hint: {
    fontFamily: FONT.medium,
    fontSize: TEKS.keterangan,
    lineHeight: 18,
    // Tinggi DIPATOK satu baris. `stage` itu flex:1, jadi kalau baris ini
    // berubah tinggi, tombol rekam ikut naik-turun.
    height: 18,
    color: 'rgba(255,255,255,.95)',
    textAlign: 'center',
    marginTop: S.md,
  },

  kosong: { paddingHorizontal: S.xxl - 4 },
  kosongClose: { position: 'absolute', left: GUTTER, zIndex: 2 },
  kosongBody: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: S.md + 2,
    paddingVertical: 60,
  },
  kosongJudul: { fontFamily: FONT.extrabold, fontSize: TEKS.judulKartu, color: '#fff', textAlign: 'center' },
  kosongPesan: {
    fontFamily: FONT.regular,
    fontSize: TEKS.isi,
    lineHeight: 23,
    color: 'rgba(255,255,255,.85)',
    textAlign: 'center',
  },
  kosongBtn: {
    marginTop: S.sm,
    minHeight: 52,
    paddingHorizontal: S.xxl + 2,
    borderRadius: RADIUS.card,
    backgroundColor: BLUE,
    alignItems: 'center',
    justifyContent: 'center',
  },
  kosongBtnText: { fontFamily: FONT.extrabold, fontSize: TEKS.besar, color: '#fff' },
});

/**
 * Angka hitung mundur di tengah layar: 120pt krem, tiap angka "pop" masuk
 * (skala 1.15 -> 1 + pudar, 250ms halus). Kurangi Gerakan = pudar aja.
 */
function AngkaHitung({ n }: { n: number }) {
  const pelan = useGerakPelan();
  const a = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    a.setValue(0);
    Animated.timing(a, { toValue: 1, duration: 250, easing: GERAK.halus, useNativeDriver: true }).start();
  }, [n, a]);
  return (
    <View style={styles.hitungLapis} pointerEvents="none">
      <Animated.Text
        style={[
          styles.hitungAngka,
          {
            opacity: a,
            transform: pelan ? [] : [{ scale: a.interpolate({ inputRange: [0, 1], outputRange: [1.15, 1] }) }],
          },
        ]}
        accessibilityLiveRegion="assertive"
        allowFontScaling={false}
      >
        {n}
      </Animated.Text>
      <Text style={styles.hitungBatal}>Ketuk tombol rekam buat batal</Text>
    </View>
  );
}

/** Tombol bulat + label 11pt di bawahnya (laporan G #11) — tanpa label, ikon
 *  jeda/hapus/centang di kamera gampang ketuker. */
function TombolBerlabel({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <View style={styles.berlabel}>
      {children}
      <Text style={styles.berlabelTeks} importantForAccessibility="no" accessibilityElementsHidden maxFontSizeMultiplier={SKALA_OVERLAY}>
        {label}
      </Text>
    </View>
  );
}
