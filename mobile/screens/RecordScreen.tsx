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
import { fmtShort, fromISO } from '../lib/date';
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
import { FONT, GUTTER, RADIUS, S } from '../theme';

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

  // Antrean = semua yang belum direkam, diurut sama logika "paling mendesak".
  // Yang dibuka lewat scriptId ditaruh paling depan biar swipe-nya masuk akal.
  const antrean = useMemo(() => {
    const belum = scripts.filter((s) => !s.shot);
    const urut: Script[] = [];
    let sisa = [...belum];
    while (sisa.length) {
      const next = nextToRecord(sisa);
      if (!next) break;
      urut.push(next);
      sisa = sisa.filter((s) => s.id !== next.id);
    }
    const pinned = nav.params.scriptId
      ? scripts.find((s) => s.id === nav.params.scriptId)
      : undefined;
    if (!pinned) return urut;
    return [pinned, ...urut.filter((s) => s.id !== pinned.id)];
  }, [scripts, nav.params.scriptId]);

  const [index, setIndex] = useState(0);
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
  useEffect(() => {
    // Diukur, bukan dihitung dari tinggi keyboard: posisi baris ini gantung ke
    // safe area, tinggi hint di bawahnya, dan tinggi chip yang ikut ukuran font.
    // `screenY` = tepi ATAS keyboard, udah dalam koordinat layar.
    const naik = (e: { endCoordinates: { screenY: number } }) =>
      barisRef.current?.measureInWindow((_x, y, _w, h) => {
        // `lama` ditambahin balik karena yang keukur itu posisi SEKARANG, yang
        // udah kegeser sejauh itu. Di iOS 'Will' dan 'Did' dua-duanya nyala:
        // tanpa ini, ukuran kedua ngeliat baris yang udah naik lalu nurunin dia
        // lagi ke bawah keyboard. Dengan ini hasilnya sama berapa kali pun.
        setAngkatY((lama) => Math.max(0, y + h + lama - e.endCoordinates.screenY + S.md));
      });
    // 'Will' di iOS biar geraknya barengan sama keyboardnya; Android nggak punya
    // event itu dan jatuh ke 'Did'.
    const ev = [
      Keyboard.addListener('keyboardWillShow', naik),
      Keyboard.addListener('keyboardDidShow', naik),
      Keyboard.addListener('keyboardWillHide', () => setAngkatY(0)),
      Keyboard.addListener('keyboardDidHide', () => setAngkatY(0)),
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

    const t0 = Date.now();
    timer.current = setInterval(() => setElapsed((Date.now() - t0) / 1000), 250);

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
  const lewatTarget = elapsed > durasiTake;
  /** Cuma diangkat pas emang lagi ngetik angka custom. */
  const angkat = customOn ? angkatY : 0;

  return (
    <View style={styles.screen}>
      <CameraView ref={cameraRef} style={StyleSheet.absoluteFill} mode="video" facing={facing} />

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

          <View style={styles.source}>
            <Text style={styles.sourceTitle} numberOfLines={1}>
              {script.produk}
            </Text>
            <Text style={styles.sourceMeta} numberOfLines={1}>
              {script.premis} · {toneLabel(script.tone)} · {fmtShort(fromISO(script.date))}
            </Text>
          </View>

          <View style={[styles.timer, recording && styles.timerOn, lewatTarget && styles.timerOver]}>
            {recording ? <View style={styles.recDot} /> : null}
            <Text style={styles.timerText}>
              {mmss(elapsed)}/{mmss(durasiTake)}
            </Text>
          </View>
        </View>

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
              style={[
                styles.panel,
                { left: pos.x, top: pos.y, width: size.x, height: size.y },
              ]}
            >
              {/* Pegangan geser. Sengaja bar tersendiri, bukan seluruh panel:
                  badan panel dipakai swipe kiri/kanan buat ganti script, dan
                  dua gestur di area yang sama itu selalu rebutan. */}
              <View style={styles.grip} {...dragPan.panHandlers}>
                <View style={styles.gripBar} />
              </View>

              <View style={styles.panelBody} onLayout={(e) => setViewH(e.nativeEvent.layout.height)}>
                <FlatList
                  data={antrean}
                  keyExtractor={(s) => s.id}
                  horizontal
                  pagingEnabled
                  scrollEnabled={!recording}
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
                          labelStyle={styles.blokLabel}
                          bodyStyle={styles.blokBody}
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
            {jumlahRekaman ? (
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
          {recording
            ? `Otomatis berhenti di ${durasiTake} detik. Tekan lagi buat stop lebih awal.`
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
