/**
 * Teleprompter + perekam.
 *
 * Board: prompter "bisa swipe right/left buat ke script selanjutnya", pilihan
 * durasi ala tiktok, dan bar bawah `saved video / record-pause / flip camera`.
 */
import { CameraView, useCameraPermissions, useMicrophonePermissions } from 'expo-camera';
import * as MediaLibrary from 'expo-media-library';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  FlatList,
  Keyboard,
  PanResponder,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import Preview, { type Trim } from '../components/Preview';
import ScriptSections from '../components/ScriptSections';
import { StrokeIcon } from '../components/icons';
import { fmtLong, fmtShort, fromISO, todayISO } from '../lib/date';
import { clampDurasi, DURASI, DURASI_MAX, DURASI_MIN, toneLabel } from '../lib/options';
import {
  clampBox,
  defaultBox,
  loadBox,
  MIN_H,
  MIN_W,
  saveBox,
  type Box,
} from '../lib/prompterBox';
import { nextToRecord, updateScript, useStore, type Script } from '../lib/store';
import type { Nav } from '../navigation';
import { FONT, GUTTER, RADIUS, S, TAP } from '../theme';

/** Knob kalibrasi: durasi script itu target, kecepatan baca orang beda-beda. */
const KECEPATAN = [
  { label: 'Pelan', v: 0.75 },
  { label: 'Normal', v: 1 },
  { label: 'Cepat', v: 1.35 },
];

const mmss = (d: number) =>
  `${String(Math.floor(d / 60)).padStart(2, '0')}:${String(Math.floor(d % 60)).padStart(2, '0')}`;

export default function RecordScreen({ nav }: { nav: Nav }) {
  const insets = useSafeAreaInsets();
  const { scripts } = useStore();

  const belumSemua = useMemo(() => scripts.filter((s) => !s.shot), [scripts]);

  /** Tanggal yang masih punya script belum direkam + jumlahnya, urut maju. */
  const hariAda = useMemo(() => {
    const n: Record<string, number> = {};
    for (const s of belumSemua) n[s.date] = (n[s.date] ?? 0) + 1;
    return Object.entries(n).sort(([a], [b]) => a.localeCompare(b));
  }, [belumSemua]);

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

  // Antrean = yang belum direkam DI HARI ITU, diurut sama logika "paling
  // mendesak". Yang dibuka lewat scriptId ditaruh paling depan biar swipe-nya
  // masuk akal.
  const antrean = useMemo(() => {
    const belum = belumSemua.filter((s) => s.date === tanggal);
    const urut: Script[] = [];
    let sisa = [...belum];
    while (sisa.length) {
      const next = nextToRecord(sisa);
      if (!next) break;
      urut.push(next);
      sisa = sisa.filter((s) => s.id !== next.id);
    }
    const pinned = nav.params.scriptId
      ? belum.find((s) => s.id === nav.params.scriptId)
      : undefined;
    if (!pinned) return urut;
    return [pinned, ...urut.filter((s) => s.id !== pinned.id)];
  }, [belumSemua, tanggal, nav.params.scriptId]);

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
   * Hari yang lagi dibuka udah habis direkam? Pindah ke hari berikutnya yang
   * masih ada isinya.
   *
   * Tanpa ini layarnya jadi buntu: begitu antreannya kosong, seluruh layar
   * diganti "nggak ada script" — pemilih harinya ikut ilang, padahal hari lain
   * masih ada. Mesti keluar-masuk lagi cuma buat lanjut.
   */
  useEffect(() => {
    if (antrean.length || !belumSemua.length) return;
    const lanjut = nextToRecord(belumSemua)?.date;
    if (lanjut && lanjut !== tanggal) setTanggal(lanjut);
  }, [antrean.length, belumSemua, tanggal]);
  const script: Script | undefined = antrean[Math.min(index, antrean.length - 1)];

  const [cameraPerm, requestCameraPerm] = useCameraPermissions();
  const [micPerm, requestMicPerm] = useMicrophonePermissions();
  const [mediaPerm, requestMediaPerm] = MediaLibrary.usePermissions({ writeOnly: true });

  const cameraRef = useRef<CameraView>(null);
  const [facing, setFacing] = useState<'front' | 'back'>('front');
  const [recording, setRecording] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [speed, setSpeed] = useState(1);
  const [jumlahRekaman, setJumlahRekaman] = useState(0);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Durasi take ini. Diambil dari script, tapi bisa diganti sebelum rekam —
  // sering kali pas di depan kamera baru kerasa 30 detik itu kependekan.
  const [durasi, setDurasi] = useState(0);
  const [customOn, setCustomOn] = useState(false);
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
  const barisRef = useRef<View>(null);
  /**
   * Sama persis alasannya buat panel prompter waktu lagi mode ubah: kotak isian
   * yang lagi diketik nggak boleh ketutupan keyboard. Diukur, bukan ditebak —
   * panelnya bisa ditaruh user di mana aja, jadi seberapa dalam dia ketutupan
   * beda-beda tiap kali.
   */
  const [angkatPanel, setAngkatPanel] = useState(0);
  const panelRef = useRef<View>(null);
  useEffect(() => {
    // Diukur, bukan dihitung dari tinggi keyboard: posisi baris ini gantung ke
    // safe area, tinggi hint di bawahnya, dan tinggi chip yang ikut ukuran font.
    // `screenY` = tepi ATAS keyboard, udah dalam koordinat layar.
    const naikPanel = (e: { endCoordinates: { screenY: number } }) => {
      if (!kini.current.ubah) return;
      panelRef.current?.measureInWindow((_x, y, _w, h) => {
        setAngkatPanel((lama) =>
          Math.max(0, y + h + lama - e.endCoordinates.screenY + S.md),
        );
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
  const sejak = useRef(0);
  const mulaiTimer = () => {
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
  const kini = useRef({ jarak: 0, rekam: false, jeda: false, ubah: false, durasi: 0, speed: 1 });
  /** Posisi gulungan sekarang (negatif = udah turun sejauh itu). */
  const posisi = useRef(0);
  const awal = useRef(0);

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
   * Gulung teks pakai tangan. CAPTURE + syarat "geraknya dominan tegak" biar
   * nggak rebutan sama swipe kiri-kanan ganti script yang ada di area yang sama.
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
      onPanResponderRelease: () => {
        if (kini.current.rekam && !kini.current.jeda) lanjutGulung();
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
      setElapsed(0);
      setSaved(false);
    }
  }, [index, recording, scroll]);

  if (!script) {
    return (
      <Kosong
        judul="Nggak ada script yang nunggu direkam"
        pesan="Semua script udah ditandai selesai, atau kamu belum bikin satu pun."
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
            ? 'Izinnya ditolak permanen. Nyalain lagi lewat Settings HP kamu, di bagian izin aplikasi ini.'
            : 'Buat ngerekam video sambil baca script, app-nya perlu akses kamera dan mikrofon.'
        }
        aksi={permanen ? undefined : 'Kasih izin'}
        onPress={async () => {
          await requestCameraPerm();
          await requestMicPerm();
        }}
        onClose={() => (nav.canBack ? nav.back() : nav.select('home'))}
      />
    );
  }

  const jarak = Math.max(0, contentH - viewH);

  const mulai = async () => {
    if (!cameraRef.current || recording) return;
    setError(null);
    setSaved(false);
    setElapsed(0);
    setRecording(true);

    terkumpul.current = 0;
    setJeda(false);
    mulaiTimer();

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

    try {
      // maxDuration = potongan sungguhan: filenya berhenti persis di detik itu.
      const video = await cameraRef.current.recordAsync({ maxDuration: durasiTake });
      if (video?.uri) setPending(video.uri);
      else setError('Rekaman batal, nggak ada file yang jadi.');
    } catch {
      setError('Gagal merekam. Coba tutup app lain yang lagi pakai kamera.');
    } finally {
      stopTimer();
      scroll.stopAnimation();
      setRecording(false);
      setJeda(false);
    }
  };

  /**
   * Jeda/lanjut rekaman. `toggleRecordingAsync` cuma ada di sebagian HP (di iOS
   * baru dari iOS 18), makanya tombolnya nggak dipasang sebelum kameranya bilang
   * sanggup — lihat `onCameraReady`. Tombol yang keliatan tapi nggak ngapa-ngapain
   * lebih jelek daripada tombol yang nggak ada.
   */
  const toggleJeda = async () => {
    if (!recording || !bisaJeda) return;
    try {
      await cameraRef.current?.toggleRecordingAsync();
    } catch {
      setError('Kameranya nggak bisa dijeda di HP ini.');
      return;
    }
    if (jeda) {
      mulaiTimer();
      lanjutGulung();
      setJeda(false);
    } else {
      jedaTimer();
      // Gulungan ikut berhenti di tempat, dan posisinya dicatat biar pas
      // dilanjutin dia nerusin dari situ, bukan ngulang dari atas.
      scroll.stopAnimation((v) => {
        posisi.current = v;
      });
      setJeda(true);
    }
  };

  const simpan = async (uri: string, trim: Trim) => {
    setMenyimpan(true);
    setError(null);
    // Tandai selesai duluan: videonya udah ada walau nyimpen ke galeri gagal.
    updateScript(script.id, {
      shot: true,
      videoUri: uri,
      trimStart: trim.start > 0.05 ? trim.start : undefined,
      trimEnd: trim.end,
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
      await MediaLibrary.saveToLibraryAsync(uri);
      setSaved(true);
    } catch {
      setError('Video kerekam, tapi gagal disalin ke galeri.');
    }
    setMenyimpan(false);
    setPending(null);
  };

  const durasiTake = durasi || script.durasi;
  // Disegerin tiap render buat gesture & animasi yang dibikin sekali di atas.
  kini.current = { jarak, rekam: recording, jeda, ubah, durasi: durasiTake, speed };
  const lewatTarget = elapsed > durasiTake;
  /** Cuma diangkat pas emang lagi ngetik angka custom. */
  const angkat = customOn ? angkatY : 0;

  return (
    <View style={styles.screen}>
      <CameraView
        ref={cameraRef}
        style={StyleSheet.absoluteFill}
        mode="video"
        facing={facing}
        onCameraReady={() =>
          setBisaJeda(!!cameraRef.current?.getSupportedFeatures().toggleRecordingAsyncAvailable)
        }
      />

      <View style={[styles.overlay, { paddingTop: insets.top + S.sm, paddingBottom: insets.bottom + S.md }]}>
        {/* Bar atas: back · sumber script · timer */}
        <View style={styles.topBar}>
          <Pressable
            style={styles.roundBtn}
            hitSlop={8}
            onPress={() => (nav.canBack ? nav.back() : nav.select('home'))}
          >
            <StrokeIcon name="close" size={20} color="#fff" />
          </Pressable>

          {/* Ketuk = ganti hari. Ditaruh di judul, bukan tombol terpisah:
              di depan kamera makin sedikit tombol makin bagus, dan yang lagi
              dilihat user emang barisan ini. Dikunci pas lagi ngerekam. */}
          <Pressable
            style={styles.source}
            hitSlop={6}
            disabled={recording}
            onPress={() => setPilihHari((v) => !v)}
          >
            <Text style={styles.sourceTitle} numberOfLines={1}>
              {script.produk}
            </Text>
            <Text style={styles.sourceMeta} numberOfLines={1}>
              {fmtShort(fromISO(tanggal))} · {index + 1}/{antrean.length} ·{' '}
              {toneLabel(script.tone)}
              {recording ? '' : ' · ganti hari'}
            </Text>
          </Pressable>

          <View style={[styles.timer, recording && styles.timerOn, lewatTarget && styles.timerOver]}>
            {recording ? <View style={styles.recDot} /> : null}
            <Text style={styles.timerText}>
              {mmss(elapsed)}/{mmss(durasiTake)}
            </Text>
          </View>
        </View>

        {pilihHari ? (
          <View style={styles.hariSheet}>
            {hariAda.length ? (
              hariAda.map(([iso, n]) => (
                <Pressable
                  key={iso}
                  style={[styles.hariItem, iso === tanggal && styles.hariItemOn]}
                  onPress={() => {
                    setTanggal(iso);
                    setPilihHari(false);
                  }}
                >
                  <Text style={styles.hariText}>{fmtLong(fromISO(iso))}</Text>
                  <Text style={styles.hariCount}>{n} script</Text>
                </Pressable>
              ))
            ) : (
              <Text style={styles.hariKosong}>Semua script udah direkam.</Text>
            )}
          </View>
        ) : null}

        {/* Panggung prompter: panel melayang di dalam sini, bisa digeser & di-resize */}
        <View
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

              {/* Tombol ubah teks. Di pojok kanan-ATAS, sejajar sama pegangan
                  ubah-ukuran di kanan-bawah — dua sudut yang sama-sama nggak
                  kepakai teks. Dikunci pas ngerekam. */}
              <Pressable
                style={[styles.ubahBtn, ubah && styles.ubahBtnOn]}
                hitSlop={8}
                disabled={recording}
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
              </Pressable>

              <View
                style={styles.panelBody}
                onLayout={(e) => setViewH(e.nativeEvent.layout.height)}
                {...gulungPan.panHandlers}
              >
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
                  renderItem={({ item, index: i }) => (
                    <View style={[styles.page, { width: box.w }]}>
                      {/* Cuma halaman aktif yang digulung; sisanya diam nunggu giliran */}
                      <Animated.View
                        style={i === index ? { transform: [{ translateY: scroll }] } : undefined}
                        onLayout={(e) => {
                          const h = e.nativeEvent.layout.height;
                          setTinggi((p) => (p[item.id] === h ? p : { ...p, [item.id]: h }));
                        }}
                      >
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
                      </Animated.View>
                    </View>
                  )}
                />
              </View>

              {antrean.length > 1 ? (
                <View style={styles.dots}>
                  {antrean.map((s, i) => (
                    <View key={s.id} style={[styles.dot, i === index && styles.dotOn]} />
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

        {/* Durasi take ini — preset + custom. Nentuin maxDuration rekaman
            sekaligus lama gulungan prompter.
            Digeser ke atas pas number-pad kebuka. translateY nggak ngubah
            layout, jadi tombol rekam di bawahnya tetep diem di tempat. */}
        <View
          ref={barisRef}
          style={[styles.durasiRow, !!angkat && styles.durasiAngkat, { transform: [{ translateY: -angkat }] }]}
        >
          {DURASI.map((d) => (
            <Pressable
              key={d}
              disabled={recording}
              onPress={() => {
                setCustomOn(false);
                pilihDurasi(d);
              }}
              style={[
                styles.chip,
                durasiTake === d && !customOn && styles.chipOn,
                recording && styles.chipOff,
              ]}
            >
              <Text style={[styles.chipText, durasiTake === d && !customOn && styles.chipTextOn]}>
                {d}s
              </Text>
            </Pressable>
          ))}
          {customOn ? (
            /* Input + tombol centang. Tanpa tombol konfirmasi, user nggak
               tau kapan angkanya kepakai — dan chip-nya keliatan ilang. */
            <View style={styles.customBox}>
              <TextInput
                value={customText}
                onChangeText={setCustomText}
                keyboardType="number-pad"
                autoFocus
                maxLength={3}
                placeholder="detik"
                placeholderTextColor="rgba(255,255,255,.5)"
                style={styles.customInput}
                onSubmitEditing={terapkanCustom}
                returnKeyType="done"
              />
              <Pressable style={styles.customOk} onPress={terapkanCustom} hitSlop={6}>
                <StrokeIcon name="check" size={15} color="#fff" />
              </Pressable>
            </View>
          ) : (
            <Pressable
              disabled={recording}
              onPress={() => {
                setCustomText(String(durasiTake));
                setCustomOn(true);
              }}
              style={[
                styles.chip,
                !DURASI.includes(durasiTake as (typeof DURASI)[number]) && styles.chipOn,
                recording && styles.chipOff,
              ]}
            >
              <Text
                style={[
                  styles.chipText,
                  !DURASI.includes(durasiTake as (typeof DURASI)[number]) && styles.chipTextOn,
                ]}
              >
                {DURASI.includes(durasiTake as (typeof DURASI)[number]) ? 'Custom' : `${durasiTake}s`}
              </Text>
            </Pressable>
          )}
        </View>

        {/* Kecepatan gulung */}
        <View style={styles.speedRow}>
          {KECEPATAN.map((k) => (
            <Pressable
              key={k.label}
              disabled={recording}
              onPress={() => setSpeed(k.v)}
              style={[styles.speed, speed === k.v && styles.speedOn, recording && styles.speedOff]}
            >
              <Text style={[styles.speedText, speed === k.v && styles.speedTextOn]}>{k.label}</Text>
            </Pressable>
          ))}
        </View>

        {/* Bar bawah: video terakhir · shutter · flip */}
        <View style={styles.bottomBar}>
          <View style={styles.side}>
            {/* Slot "saved video" dari board. Nggak nampilin thumbnail asli —
                bikin thumbnail video butuh dependensi sendiri; ini nunjukin
                jumlah rekaman sesi ini dan bawa ke jadwalnya. */}
            {recording && bisaJeda ? (
              <Pressable style={[styles.roundBtn, jeda && styles.jedaOn]} hitSlop={8} onPress={toggleJeda}>
                <Text style={[styles.jedaText, jeda && styles.jedaTextOn]}>{jeda ? '▶' : 'II'}</Text>
              </Pressable>
            ) : jumlahRekaman ? (
              <Pressable
                style={styles.thumb}
                onPress={() => nav.select('calendar', { date: script.date, scriptId: script.id })}
              >
                <StrokeIcon name="check" size={18} color="#fff" />
                <Text style={styles.thumbCount}>{jumlahRekaman}</Text>
              </Pressable>
            ) : null}
          </View>

          <Pressable style={styles.shutterRing} onPress={recording ? () => cameraRef.current?.stopRecording() : mulai}>
            <View style={recording ? styles.shutterStop : styles.shutter} />
          </Pressable>

          <View style={styles.side}>
            <Pressable
              style={styles.roundBtn}
              hitSlop={8}
              disabled={recording}
              onPress={() => setFacing((f) => (f === 'front' ? 'back' : 'front'))}
            >
              <StrokeIcon name="flip" size={20} color={recording ? '#8b8b8b' : '#fff'} strokeWidth={2} />
            </Pressable>
          </View>
        </View>

        <Text style={styles.hint}>
          {jeda
            ? 'Dijeda. Tekan ▶ buat lanjut — videonya nyambung jadi satu file.'
            : recording
            ? `Otomatis berhenti di ${durasiTake} detik. Tekan lagi buat stop lebih awal.${
                bisaJeda ? ' Tombol II buat jeda.' : ''
              }`
            : ubah
            ? 'Lagi mode ubah: ketik langsung di teksnya, tersimpan otomatis. Tekan ✓ buat selesai.'
            : antrean.length > 1
              ? `Swipe teks = ganti script (${index + 1}/${antrean.length}) · tarik gagang atas buat geser, pojok kanan-bawah buat ubah ukuran`
              : 'Tarik gagang atas buat geser panelnya, pojok kanan-bawah buat ubah ukuran.'}
        </Text>
      </View>

      {pending ? (
        <Preview
          uri={pending}
          busy={menyimpan}
          error={error}
          onRetake={() => {
            setPending(null);
            setError(null);
          }}
          onSave={(trim) => simpan(pending, trim)}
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
      <Pressable style={[styles.roundBtn, styles.kosongClose]} hitSlop={8} onPress={onClose}>
        <StrokeIcon name="close" size={20} color="#fff" />
      </Pressable>
      <ScrollView contentContainerStyle={styles.kosongBody}>
        <Text style={styles.kosongJudul}>{judul}</Text>
        <Text style={styles.kosongPesan}>{pesan}</Text>
        {aksi ? (
          <Pressable style={styles.kosongBtn} onPress={onPress}>
            <Text style={styles.kosongBtnText}>{aksi}</Text>
          </Pressable>
        ) : null}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#101215' },
  overlay: { flex: 1, paddingHorizontal: GUTTER },

  topBar: { flexDirection: 'row', alignItems: 'center', gap: S.md },
  roundBtn: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: 'rgba(0,0,0,.45)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  source: { flex: 1, alignItems: 'center' },
  sourceTitle: { fontFamily: FONT.extrabold, fontSize: 15, color: '#fff' },
  sourceMeta: { fontFamily: FONT.medium, fontSize: 11, color: 'rgba(255,255,255,.65)', marginTop: 1 },
  /** Daftar hari, nempel persis di bawah bar atas. Absolut biar munculnya nggak
   *  ngedorong panggung prompter — ukuran panel yang udah diatur user harus tetap. */
  hariSheet: {
    position: 'absolute',
    top: 92,
    alignSelf: 'center',
    minWidth: 220,
    maxWidth: '86%',
    backgroundColor: 'rgba(20,20,22,.94)',
    borderRadius: RADIUS.panel,
    paddingVertical: S.sm,
    paddingHorizontal: S.sm,
    gap: 2,
    zIndex: 5,
  },
  hariItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: S.lg,
    minHeight: TAP,
    paddingHorizontal: S.md,
    borderRadius: RADIUS.chip,
  },
  hariItemOn: { backgroundColor: 'rgba(255,255,255,.16)' },
  hariText: { fontFamily: FONT.bold, fontSize: 14.5, color: '#fff' },
  hariCount: { fontFamily: FONT.medium, fontSize: 12.5, color: 'rgba(255,255,255,.6)' },
  hariKosong: {
    fontFamily: FONT.medium,
    fontSize: 13,
    color: 'rgba(255,255,255,.7)',
    paddingHorizontal: S.md,
    paddingVertical: S.sm,
  },

  timer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: S.sm - 2,
    height: 34,
    paddingHorizontal: S.md,
    borderRadius: 17,
    backgroundColor: 'rgba(0,0,0,.45)',
  },
  timerOn: { backgroundColor: 'rgba(200,40,40,.65)' },
  timerOver: { backgroundColor: 'rgba(220,120,20,.78)' },
  recDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#ff4d4d' },
  timerText: { fontFamily: FONT.bold, fontSize: 12.5, color: '#fff' },

  stage: { flex: 1, marginTop: S.md, marginBottom: S.md },
  panel: {
    position: 'absolute',
    borderRadius: RADIUS.card,
    backgroundColor: 'rgba(0,0,0,.45)',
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
  /** Kotak isian pas mode ubah — tipis aja, teksnya tetap yang paling kebaca. */
  blokInput: {
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,.35)',
    borderRadius: RADIUS.chip - 6,
    backgroundColor: 'rgba(255,255,255,.08)',
    paddingHorizontal: S.sm,
    paddingVertical: S.xs,
  },
  jedaOn: { backgroundColor: 'rgba(255,255,255,.9)' },
  jedaText: { fontFamily: FONT.extrabold, fontSize: 14, letterSpacing: 1, color: '#fff' },
  jedaTextOn: { color: '#16181c', letterSpacing: 0 },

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
    fontSize: 11.5,
    letterSpacing: 1,
    textTransform: 'uppercase',
    color: '#6fc0ff',
  },
  blokBody: { fontFamily: FONT.semibold, fontSize: 22, lineHeight: 32, color: '#fff', marginTop: S.xs + 2 },
  visual: {
    fontFamily: FONT.regular,
    fontStyle: 'italic',
    fontSize: 15,
    lineHeight: 22,
    color: 'rgba(255,255,255,.7)',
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
  dotOn: { backgroundColor: '#fff', width: 18 },

  error: {
    fontFamily: FONT.semibold,
    fontSize: 13,
    lineHeight: 19,
    color: '#ffd9d3',
    backgroundColor: 'rgba(150,40,25,.78)',
    borderRadius: RADIUS.chip,
    padding: S.md,
    marginBottom: S.md,
  },
  ok: {
    fontFamily: FONT.semibold,
    fontSize: 13,
    lineHeight: 19,
    color: '#d8f6e6',
    backgroundColor: 'rgba(25,120,80,.78)',
    borderRadius: RADIUS.chip,
    padding: S.md,
    marginBottom: S.md,
  },

  durasiRow: {
    flexDirection: 'row',
    alignSelf: 'center',
    gap: S.sm - 2,
    backgroundColor: 'rgba(0,0,0,.4)',
    borderRadius: RADIUS.chip,
    padding: S.xs,
    marginBottom: S.sm,
  },
  // Pas lagi naik, barisnya nimpa preview kamera — bukan lagi di zona kontrol
  // yang udah gelap. Latarnya dipekatin biar angkanya tetep kebaca walau yang
  // di belakangnya muka user yang lagi kena lampu.
  durasiAngkat: { backgroundColor: 'rgba(0,0,0,.72)', zIndex: 10 },
  chip: { paddingHorizontal: S.md + 2, paddingVertical: S.sm, borderRadius: RADIUS.chip - 4 },
  chipOn: { backgroundColor: '#3b8ee0' },
  chipOff: { opacity: 0.4 },
  chipText: { fontFamily: FONT.bold, fontSize: 13, color: 'rgba(255,255,255,.85)' },
  chipTextOn: { color: '#fff' },
  customBox: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: S.sm,
    paddingRight: S.xs,
    gap: S.xs,
    borderRadius: RADIUS.chip - 4,
    backgroundColor: '#3b8ee0',
  },
  customInput: {
    minWidth: 46,
    fontFamily: FONT.bold,
    fontSize: 13,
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

  speedRow: {
    flexDirection: 'row',
    alignSelf: 'center',
    gap: S.sm,
    backgroundColor: 'rgba(0,0,0,.4)',
    borderRadius: RADIUS.chip,
    padding: S.xs,
  },
  speed: { paddingHorizontal: S.lg, paddingVertical: S.sm, borderRadius: RADIUS.chip - 4 },
  speedOn: { backgroundColor: 'rgba(255,255,255,.92)' },
  speedOff: { opacity: 0.4 },
  speedText: { fontFamily: FONT.bold, fontSize: 13.5, color: 'rgba(255,255,255,.85)' },
  speedTextOn: { color: '#16181c' },

  bottomBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: S.lg,
  },
  side: { width: 56, alignItems: 'center' },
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
  thumbCount: { fontFamily: FONT.bold, fontSize: 10, color: '#fff', marginTop: 1 },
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
    fontSize: 12.5,
    lineHeight: 18,
    color: 'rgba(255,255,255,.75)',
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
  kosongJudul: { fontFamily: FONT.extrabold, fontSize: 24, color: '#fff', textAlign: 'center' },
  kosongPesan: {
    fontFamily: FONT.regular,
    fontSize: 15,
    lineHeight: 23,
    color: 'rgba(255,255,255,.7)',
    textAlign: 'center',
  },
  kosongBtn: {
    marginTop: S.sm,
    height: 52,
    paddingHorizontal: S.xxl + 2,
    borderRadius: RADIUS.card,
    backgroundColor: '#3b8ee0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  kosongBtnText: { fontFamily: FONT.extrabold, fontSize: 16, color: '#fff' },
});
