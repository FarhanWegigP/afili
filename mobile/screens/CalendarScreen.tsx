import * as Clipboard from 'expo-clipboard';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Animated,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import BackButton from '../components/BackButton';
import PudarAtas, { usePudarScroll } from '../components/PudarAtas';
import Marquee from '../components/Marquee';
import Pop from '../components/Pop';
import JadwalPicker from '../components/JadwalPicker';
import ScriptSections, { CaptionBox } from '../components/ScriptSections';
import Tap from '../components/Tap';
import TabBar from '../components/TabBar';
import VideoBox from '../components/VideoBox';
import { CalendarIcon, CheckIcon, CopyIcon, StrokeIcon } from '../components/icons';
import { getarGagal, getarRingan, getarSukses } from '../lib/getar';
import {
  addDays,
  dayName,
  fmtJam,
  tambahJam,
  fmtLong,
  fromISO,
  monthGrid,
  monthLabel,
  todayISO,
  toISO,
  WEEKDAYS,
  weekOf,
} from '../lib/date';
import { useGerakPelan } from '../lib/gerakPelan';
import { captionPlainText } from '../lib/caption';
import { AgendaError, hapusAcara, keKalender } from '../lib/agenda';
import { REMINDER } from '../lib/config';
import { useFoto } from '../lib/image';
import { geserSamping } from '../lib/swipe';
import { kategoriIcon, toneIcon, toneLabel } from '../lib/options';
import {
  byDate,
  countsByDate,
  shotByDate,
  removeScript,
  scriptSekarang,
  updateScript,
  useStore,
  type Script,
} from '../lib/store';
import { useJagaIsi } from '../lib/jagaIsi';
import type { Nav } from '../navigation';
import {
  BLUE,
  BLUE_GRAD,
  CARD_GRAD as GRAD,
  DIAG,
  DIAG135,
  FONT, FONT_MIRING,
  GUTTER,
  INK,
  RADIUS,
  S,
  SHADOW,
  tabBarClearance,
  TAP,
  VERT,
  TEKS,
  WARNA,
} from '../theme';

const CARD_GRAD = GRAD;

/**
 * Seberapa jauh sheet naik menutupi banner. Dinaikin dari 26: dengan overlap
 * setipis itu, tepi bawah maskot berhenti di udara di atas latar sewarna, jadi
 * dia kelihatan "ngambang" dan badannya kayak kepotong separo. Sekarang bagian
 * bawahnya beneran keselip di balik kartu jadwalnya.
 */
const SHEET_OVERLAP = 56;

/** Tinggi banner di bawah status bar. Dinaikin dari 252 buat maskot yang lebih gede. */
const BANNER = 272;
/**
 * Ruang cadangan di ATAS banner, buat ditarik-mentok (overscroll).
 *
 * 900 = lebih tinggi dari layar HP mana pun, jadi praktis nggak ada batas:
 * seberapa kuat pun ditarik, yang keangkat tetap banner + watermark, bukan
 * warna polos. Marquee-nya ngisi sendiri setinggi ini (jumlah barisnya dihitung
 * dari tinggi induk), jadi angka ini bebas diubah tanpa ada yang bolong.
 */
const ATAS = 900;
/** Warna dasar banner, tempat maskot berdiri. */
const BANNER_ALAS = '#dfe9f4';

/**
 * Kartu detail sengaja BUKAN biru semua (lihat catatan desain): kepalanya kartu
 * berwarna, isinya kartu putih. Warna kepalanya ngikutin kategori produknya biar
 * dua script beda kategori nggak kelihatan kembar.
 */
const WARNA_KATEGORI: Record<
  string,
  { atas: readonly [string, string]; teks: string; aksen: string }
> = {
  // Kepalanya PASTEL, teksnya GELAP — perlakuan yang sama kayak kartu Quest &
  // News di Home. Versi sebelumnya ngegelapin latarnya biar teks putih lolos
  // kontras, dan hasilnya coklat/merah pekat yang nggak sekeluarga sama sisa
  // app. `teks` lolos 4.5:1 di dua ujung gradiennya; `aksen` = teks berwarna
  // di kartu putih di bawahnya, juga 4.5:1.
  Skincare: { atas: ['#7ad0c4', '#3fae9f'], teks: '#0c3c36', aksen: '#297f73' },
  Fashion: { atas: ['#6fb0f0', '#3a83d8'], teks: '#071a30', aksen: '#2e73c4' },
  'F&B': { atas: ['#f5b45f', '#e28f2c'], teks: '#4a2604', aksen: '#a46218' },
  Gadget: { atas: ['#9d9bf0', '#6a68d8'], teks: '#020208', aksen: '#5b59c9' },
  Home: { atas: ['#f09a9a', '#d96a6a'], teks: '#481212', aksen: '#c04c4c' },
};

// hasOwnProperty, bukan `[k] ??`: kategori kustom ketikan user kayak
// `constructor` / `__proto__` nemu fungsi bawaan JS, bukan undefined — dan
// app crash pas baca `.atas` (F1b).
const warnaKategori = (k: string) =>
  Object.prototype.hasOwnProperty.call(WARNA_KATEGORI, k) ? WARNA_KATEGORI[k] : WARNA_KATEGORI.Fashion;

/** Kartu yang datar atau ber-gradient, tergantung terpilih atau nggak. */
function Surface({
  colors,
  style,
  children,
}: {
  colors?: readonly [string, string];
  style?: ViewStyle | ViewStyle[];
  children: React.ReactNode;
}) {
  return colors ? (
    <LinearGradient {...DIAG135} colors={colors} style={style}>
      {children}
    </LinearGradient>
  ) : (
    <View style={style}>{children}</View>
  );
}

export default function CalendarScreen({ nav }: { nav: Nav }) {
  const insets = useSafeAreaInsets();
  const pudar = usePudarScroll(120);
  const { scripts } = useStore();
  const today = todayISO();

  const [selected, setSelected] = useState(nav.params.date ?? today);
  /**
   * Cuma DUA layar: daftar (kalender + script hari itu) dan detail satu script.
   *
   * Dulu ada tiga — 'month' dan 'day' itu layar terpisah, jadi begitu tanggalnya
   * dipencet grid sebulannya ILANG diganti baris seminggu. Kalender yang lenyap
   * tepat pas dipakai itu yang bikin alurnya kerasa salah: kamu kehilangan
   * tempat, dan mesti ada tombol khusus buat balik ke sesuatu yang nggak pernah
   * kamu niat tinggalin. Sekarang kalendernya nggak ke mana-mana, cuma MENGECIL.
   */
  const [view, setView] = useState<'agenda' | 'detail'>(
    nav.params.scriptId ? 'detail' : 'agenda',
  );
  /** Kalendernya lagi sebulan penuh (true) atau menyusut jadi sebaris (false). */
  const [bulanBuka, setBulanBuka] = useState(!nav.params.date && !nav.params.scriptId);
  const [activeId, setActiveId] = useState<string | null>(nav.params.scriptId ?? null);
  const [cursor, setCursor] = useState(() => {
    const d = fromISO(nav.params.date ?? today);
    return { year: d.getFullYear(), month: d.getMonth() };
  });

  /**
   * Draf jadwal yang lagi diubah lewat popup. null = popupnya ketutup.
   *
   * Disimpan sebagai SALINAN, bukan langsung nulis ke script tiap ketukan:
   * user harus bisa mundur (tombol Batal) tanpa ninggalin jadwal setengah jadi.
   */
  const [jadwalDraf, setJadwalDraf] = useState<
    { id: string; date: string; jam: string; jamSelesai: string } | null
  >(null);

  /** Mode edit isi script di layar detail. */
  const [edit, setEdit] = useState(false);
  const [captionCopied, setCaptionCopied] = useState(false);

  const counts = countsByDate(scripts);
  const selesai = shotByDate(scripts);
  /** Script yang rekamannya lagi dibuka di pemutar. */
  const [nonton, setNonton] = useState<Script | null>(null);
  /** Kabar buruk yang harus keliatan — sekarang cuma dipakai sinkron Kalender HP. */
  const [error, setError] = useState<string | null>(null);
  /** Lagi nyimpen ke Kalender HP dari tombol di detail. */
  const [keHp, setKeHp] = useState(false);
  const hariIni = byDate(scripts, selected);
  const active = hariIni.find((s) => s.id === activeId) ?? hariIni[0] ?? null;
  // Edit yang berakhir kosong dibalikin ke isi lama (QA ISSUE-008).
  useJagaIsi(edit ? active?.id : null, setError);
  const warna = warnaKategori(active?.kategori ?? '');
  const fotoAktif = useFoto(active?.fotoId);

  const goBack = () => {
    // Keluar dari detail = keluar dari mode edit. Kalau nggak, script berikutnya
    // yang dibuka langsung ke-buka dalam keadaan bisa diketik.
    if (view === 'detail') {
      setEdit(false);
      setCaptionCopied(false);
      setView('agenda');
    } else nav.back(); // tab tanpa tumpukan juga: App.tsx menggeser balik ke Home
  };

  /**
   * Pilih tanggal dari grid.
   *
   * Ukuran kalendernya SENGAJA nggak diapa-apain. Dulu tiap ketukan tanggal
   * ikut nutup grid sebulan, dan itu bikin ngintip beberapa tanggal berturut-
   * turut mustahil: tiap kali mau lihat tanggal berikutnya, kalendernya udah
   * keburu ilang dan harus dibuka lagi. Yang manjangin/mendekin cuma tombol
   * Sebulan/Perkecil — satu-satunya tempat user emang minta itu.
   */
  const openDay = (iso: string) => {
    // Tanggal dari bulan sebelah: gridnya ikut pindah ke bulan itu. Tanpa ini
    // kamu mencet "2" di baris terakhir Juli, yang kepilih 2 Agustus, tapi
    // judulnya masih "July 2026" — dan nggak ada petunjuk kamu lagi lihat apa.
    const d = fromISO(iso);
    if (d.getMonth() !== cursor.month || d.getFullYear() !== cursor.year) {
      setCursor({ year: d.getFullYear(), month: d.getMonth() });
    }
    setSelected(iso);
    setActiveId(null);
    setEdit(false);
    setCaptionCopied(false);
  };

  /** Buka/tutup kalender. Pas dibuka, bulannya lompat ke tanggal yang kepilih —
   *  kalau nggak, dia nampilin bulan terakhir yang dilihat dan itu bikin bingung. */
  const toggleBulan = () => {
    setBulanBuka((buka) => {
      if (!buka) {
        const d = fromISO(selected);
        setCursor({ year: d.getFullYear(), month: d.getMonth() });
      }
      return !buka;
    });
  };

  /** Simpan jadwal dari popup: tanggal, jam mulai, jam selesai, sekaligus. */
  const simpanJadwal = () => {
    if (!jadwalDraf) return;
    setError(null);
    const { id, date, jam, jamSelesai } = jadwalDraf;
    const isi = { date, jam: fmtJam(jam) || undefined, jamSelesai: fmtJam(jamSelesai) || undefined };
    updateScript(id, isi);
    // Yang udah nyantol di Kalender HP ikut pindah. Tanpa ini, ganti jadwal di
    // app bikin dua versi kebenaran: app bilang Rabu, HP masih bilang Senin.
    const s = scripts.find((x) => x.id === id);
    // Gagalnya DILAPORIN, bukan ditelen. Kalau diam-diam, yang tersisa persis
    // keadaan yang mau dicegah komentar di atas — dan user nggak punya cara tau
    // kalau HP-nya masih megang jadwal lama.
    if (s?.eventId) {
      keKalender({ ...s, ...isi }).catch((e) =>
        setError(
          e instanceof AgendaError
            ? `Jadwal di app udah pindah, tapi acara di Kalender HP gagal diubah: ${e.message}`
            : 'Jadwal di app udah pindah, tapi acara di Kalender HP gagal diubah.',
        ),
      );
    }
    setSelected(date);
    setActiveId(id);
    setJadwalDraf(null);
  };


  /**
   * Kartu detail digeser = pindah ke script lain di HARI YANG SAMA, muter kayak
   * korsel. Isinya dibaca lewat ref, bukan lewat deps: PanResponder-nya dibikin
   * sekali, dan kalau dibikin ulang tiap kali daftarnya berubah, geseran yang
   * lagi jalan bisa keputus di tengah.
   */
  const kini = useRef({ list: hariIni, id: activeId });
  kini.current = { list: hariIni, id: activeId };

  const geserScript = useMemo(
    () =>
      geserSamping((arah) => {
        const { list, id } = kini.current;
        if (list.length < 2) return;
        const i = list.findIndex((s) => s.id === id);
        const next = list[((i < 0 ? 0 : i) + arah + list.length) % list.length];
        setActiveId(next.id);
        // Pindah script = keluar dari mode edit. Kalau nggak, script berikutnya
        // kebuka dalam keadaan bisa diketik padahal user cuma mau ngintip.
        setEdit(false);
        setCaptionCopied(false);
      }),
    [],
  );

  /** Baris tanggal digeser = pindah minggu. Hari yang kepilih ikut geser 7 hari,
   *  jadi hari yang sama minggu depan — sama kayak mencet tanggalnya sendiri. */
  const xStrip = useRef(new Animated.Value(0)).current;
  const xGrid = useRef(new Animated.Value(0)).current;
  const pelanRef = useRef(false);
  pelanRef.current = useGerakPelan();
  const geserStrip = useMemo(
    () =>
      geserSamping(
        (arah) => setSelected((iso) => toISO(addDays(fromISO(iso), arah * 7))),
        xStrip,
        () => pelanRef.current,
      ),
    [xStrip],
  );

  const geserBulan = (n: number) => {
    const d = new Date(cursor.year, cursor.month + n, 1);
    setCursor({ year: d.getFullYear(), month: d.getMonth() });
  };

  /** Grid sebulan digeser = ganti bulan. Kembaran `geserStrip` yang di atas,
   *  cuma langkahnya sebulan bukan seminggu. */
  const geserGrid = useMemo(
    () =>
      geserSamping((arah) =>
        setCursor((c) => {
          const d = new Date(c.year, c.month + arah, 1);
          return { year: d.getFullYear(), month: d.getMonth() };
        }),
        xGrid,
        () => pelanRef.current,
      ),
    [xGrid],
  );

  const tambahKeHp = async () => {
    if (!active || keHp) return;
    setKeHp(true);
    setError(null);
    try {
      const eventId = await keKalender(active);
      updateScript(active.id, { eventId });
      getarSukses();
    } catch (e) {
      getarGagal();
      setError(e instanceof AgendaError ? e.message : 'Gagal masuk Kalender HP. Coba lagi.');
    } finally {
      setKeHp(false);
    }
  };

  const hapus = (s: Script) =>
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
          setActiveId(null);
          setView('agenda');
        },
      },
    ]);

  return (
    <View style={styles.screen}>
      <ScrollView
        // Keyboard nggak boleh nutupin kotak isian (Ubah nama / edit script).
        automaticallyAdjustKeyboardInsets
        keyboardShouldPersistTaps="handled"
        // flexGrow bikin sheet ngisi sisa layar pas isinya pendek; tanpa ini
        // ada pita warna latar di bawah sheet yang kebaca kayak kepotong.
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
        onScroll={pudar.onScroll}
        scrollEventThrottle={16}
        // SENGAJA nggak dikasih latar sendiri — lihat catatan yang sama di layar
        // Buat Script. Ujung atas dipegang banner (marginTop: -ATAS), ujung
        // bawah dipegang `screen` yang warnanya disamain sama sheet.
      >
        {/* Header banner. Diterusin ATAS px ke atas lewat margin negatif, sama
            kayak layar Buat Script: gradien + watermark ikut ngisi ruang
            tarik-mentok, jadi "Jangan lupa Shooting"-nya nggak putus di ujung. */}
        <LinearGradient
          {...VERT}
          colors={['#eaf1f8', '#eaf1f8', BANNER_ALAS]}
          locations={[0, ATAS / (ATAS + BANNER + insets.top), 1]}
          style={[styles.header, { height: ATAS + BANNER + insets.top, marginTop: -ATAS }]}
        >
          <Marquee phrase="Jangan lupa Shooting " angle={-20} speed={26} style={styles.watermark} />
          {/* Scrim: teksnya dipudarin ke arah sheet, biar maskot punya alas
              bersih dan banner nggak nabrak sheet dengan garis keras. */}
          <LinearGradient
            {...VERT}
            colors={['rgba(223,233,244,0)', 'rgba(223,233,244,0.72)', BANNER_ALAS]}
            locations={[0, 0.55, 1]}
            style={styles.scrim}
          />
          <Image
            source={require('../assets/mascots/cal-mascot.webp')}
            style={styles.mascot}
            contentFit="contain"
          />
        </LinearGradient>

        {/* Sheet */}
        <View style={[styles.sheet, { paddingBottom: tabBarClearance(insets.bottom) }]}>
          <Text style={styles.sheetTitle}>Jadwalmu</Text>
          {/* Subjudulnya ngikut apa yang LAGI DILIHAT, bukan selalu hari ini.
              Dulu tulisannya "Today, 2 Sep" padahal barisnya nunjukin 14-20 Sep —
              dua angka beda di satu layar, dan itu yang bikin kerasa janggal
              tanpa keliatan salahnya di mana. */}
          <Text style={styles.sheetSub}>
            {!bulanBuka && selected !== today
                ? `${dayName(fromISO(selected))}, ${fmtLong(fromISO(selected))}`
                : `Hari ini, ${fmtLong(new Date())}`}
          </Text>

          {view === 'agenda' ? (
            <View style={styles.panelDay}>
              {/* Kepala kalender: bulan+tahun di kiri, tombol buka/tutup di
                  kanan. Bulan ditulis karena baris mingguan cuma nampilin ANGKA
                  hari — lewat batas bulan, nggak ada petunjuk lain di layar. */}
              <View style={styles.stripHead}>
                <Text style={styles.stripBulan} numberOfLines={1}>
                  {bulanBuka
                    ? monthLabel(cursor.year, cursor.month)
                    : monthLabel(fromISO(selected).getFullYear(), fromISO(selected).getMonth())}
                </Text>

                {/* Panah ganti bulan ditaruh di KANAN, nempel sama tombol
                    buka/tutup — bukan di belakang nama bulan. Nama bulan
                    panjangnya beda-beda ("Mei" vs "September"), jadi kalau
                    panahnya nempel di situ posisinya loncat tiap ganti bulan,
                    dan yang mau dipencet dua kali berturut-turut jadi meleset. */}
                <View style={styles.stripKanan}>
                  {bulanBuka ? (
                    <>
                      <Tap hitSlop={10} onPress={() => geserBulan(-1)} style={styles.monthArrow} accessibilityLabel="Bulan sebelumnya">
                        <StrokeIcon name="back" size={18} color="#5a6b7a" />
                      </Tap>
                      <Tap hitSlop={10} onPress={() => geserBulan(1)} style={styles.monthArrowFlip} accessibilityLabel="Bulan berikutnya">
                        <StrokeIcon name="back" size={18} color="#5a6b7a" />
                      </Tap>
                    </>
                  ) : null}

                  <Tap style={styles.buka} onPress={toggleBulan} hitSlop={8}>
                  <Text style={styles.bukaText}>{bulanBuka ? 'Perkecil' : 'Sebulan'}</Text>
                  <View style={bulanBuka ? styles.bukaPanahAtas : styles.bukaPanah}>
                    <StrokeIcon name="back" size={14} color={BLUE} strokeWidth={2.4} />
                  </View>
                  </Tap>
                </View>
              </View>

              {bulanBuka ? (
                <>
                  <View style={styles.weekdayRow}>
                    {WEEKDAYS.map((w) => (
                      <Text key={w} style={styles.weekday}>
                        {w}
                      </Text>
                    ))}
                  </View>
                  <Animated.View style={[styles.grid, { transform: [{ translateX: xGrid }] }]} {...geserGrid.panHandlers}>
                    {monthGrid(cursor.year, cursor.month).map((d) => {
                      const iso = toISO(d);
                      const luar = d.getMonth() !== cursor.month;
                      const isToday = iso === today;
                      const sel = iso === selected;
                      const n = counts[iso] ?? 0;
                      const kelar = n > 0 && (selesai[iso] ?? 0) >= n;
                      return (
                        <Tap
                          key={iso}
                          style={styles.gridCell}
                          onPress={() => openDay(iso)}
                          accessibilityLabel={`${fmtLong(d)}${n ? `, ${n} script${kelar ? ', semua udah direkam' : ''}` : ''}`}
                          accessibilityState={{ selected: sel }}
                        >
                          <View
                            style={[
                              styles.dateBubble,
                              isToday && styles.dateBubbleOn,
                              sel && !isToday && styles.dateBubbleSel,
                            ]}
                          >
                            <Text
                              style={[
                                styles.dateText,
                                isToday && styles.dateTextOn,
                                !isToday && luar && styles.dateTextMuted,
                              ]}
                            >
                              {d.getDate()}
                            </Text>
                          </View>
                          {n ? (
                            <View style={[styles.countPill, kelar && styles.countPillKelar]}>
                              <Text style={[styles.countText, kelar && styles.countTextKelar]}>
                                {/* Centang, bukan cuma ganti warna: hijau vs biru
                                    nggak kebedain sama yang buta warna. */}
                                {kelar ? `✓${n}` : n}
                              </Text>
                            </View>
                          ) : (
                            <View style={styles.dateDot} />
                          )}
                        </Tap>
                      );
                    })}
                  </Animated.View>
                </>
              ) : (
              <Animated.View style={[styles.stripRow, { transform: [{ translateX: xStrip }] }]} {...geserStrip.panHandlers}>
                {weekOf(fromISO(selected)).map((d, i) => {
                  const iso = toISO(d);
                  const sel = iso === selected;
                  const isToday = iso === today;
                  return (
                    <Tap
                      key={iso}
                      style={styles.stripCell}
                      onPress={() => {
                        setSelected(iso);
                        setActiveId(null);
                      }}
                      accessibilityLabel={`${fmtLong(d)}${(counts[iso] ?? 0) > 0 ? `, ${counts[iso]} script${(selesai[iso] ?? 0) >= (counts[iso] ?? 0) ? ', semua udah direkam' : ''}` : ''}`}
                      accessibilityState={{ selected: sel }}
                    >
                      <Text style={styles.weekday}>{WEEKDAYS[i]}</Text>
                      <View style={[styles.stripBubble, sel && styles.stripBubbleOn]}>
                        <Text
                          style={[styles.stripText, sel && styles.dateTextOn, !sel && isToday && styles.stripTextToday]}
                        >
                          {d.getDate()}
                        </Text>
                      </View>
                      {/* Titik biru = masih ada PR. Hari yang udah kelar dapet
                          CENTANG, bukan titik hijau: beda warna doang nggak
                          kebaca sama yang buta warna merah-hijau. */}
                      {(counts[iso] ?? 0) > 0 && (selesai[iso] ?? 0) >= (counts[iso] ?? 0) ? (
                        <View style={styles.stripCek}>
                          <CheckIcon size={10} color={WARNA.sukses} />
                        </View>
                      ) : (
                        <View style={[styles.stripDot, (counts[iso] ?? 0) > 0 && styles.dateDotOn]} />
                      )}
                    </Tap>
                  );
                })}
              </Animated.View>
              )}

              {hariIni.length ? (
                <View style={styles.timeline}>
                  {hariIni.map((it, i) => {
                    const isActive = active?.id === it.id;
                    const last = i === hariIni.length - 1;
                    return (
                      <View key={it.id} style={styles.timelineRow}>
                        <View style={styles.rail}>
                          <View
                            style={[
                              styles.railLine,
                              { top: i === 0 ? 30 : 0 },
                              last ? { height: 30 } : { bottom: 0 },
                            ]}
                          />
                          <View style={isActive ? styles.nodeOn : styles.node} />
                        </View>
                        <Tap
                          style={styles.timelineCardWrap}
                          onPress={() => {
                            setEdit(false);
                            setCaptionCopied(false);
                            if (isActive) setView('detail');
                            else setActiveId(it.id);
                          }}
                        >
                          <Surface
                            colors={isActive ? CARD_GRAD : undefined}
                            style={[
                              styles.timelineCard,
                              isActive ? styles.timelineCardOn : styles.timelineCardOff,
                            ]}
                          >
                            <View style={styles.rowBetween}>
                              <Text style={[styles.tlTitle, isActive && styles.tlTitleOn]} numberOfLines={1}>
                                {it.produk}
                              </Text>
                              {it.shot ? (
                                <View style={[styles.shotTag, isActive && styles.shotTagOn]}>
                                  <CheckIcon size={12} color={isActive ? '#fff' : WARNA.sukses} />
                                  <Text style={[styles.shotText, isActive && styles.shotTextOn]}>Direkam</Text>
                                </View>
                              ) : null}
                            </View>
                            <Text style={[styles.tlMeta, isActive && styles.tlMetaOn]}>
                              {it.durasi} detik · {toneLabel(it.tone)}
                            </Text>
                            {isActive ? (
                              <>
                                <Text style={styles.tlHookLabel}>Hook</Text>
                                <Text style={styles.tlHook}>{it.hook}</Text>
                              </>
                            ) : null}
                          </Surface>
                        </Tap>
                      </View>
                    );
                  })}
                </View>
              ) : (
                <Text style={styles.empty}>Belum ada jadwal syuting.</Text>
              )}

              {/* Hari kosong: SATU tombol yang jelas, bukan "Rekam" redup yang nggak
                  bisa dipencet di sebelah "+" tanpa label — itu jalan buntu. */}
              {!active ? (
                <Tap tekan onPress={() => nav.push('create', { date: selected })}>
                  <LinearGradient {...DIAG135} colors={BLUE_GRAD} style={styles.bikinBtn}>
                    <Text style={styles.bikinText}>+ Bikin script buat tanggal ini</Text>
                  </LinearGradient>
                </Tap>
              ) : (
              <View style={styles.actionRow}>
                <Tap
                  style={[
                    styles.recordBtn,
                    active.shot && styles.recordBtnDone,
                  ]}
                  onPress={() => nav.push('record', { scriptId: active.id })}
                >
                  <Text style={[styles.recordText, active.shot && styles.recordTextDone]}>
                    {active.shot ? 'Rekam ulang' : 'Rekam'}
                  </Text>
                </Tap>
                <Tap
                  onPress={() => nav.push('create', { date: selected })}
                  accessibilityLabel="Bikin script di tanggal ini"
                >
                  <LinearGradient {...DIAG135} colors={BLUE_GRAD} style={styles.addBtn}>
                    <Text style={styles.addText}>+</Text>
                  </LinearGradient>
                </Tap>
              </View>
              )}
            </View>
          ) : null}

          {view === 'detail' && active ? (
            <View style={styles.detail}>
              <LinearGradient
                {...DIAG}
                colors={warna.atas}
                style={styles.detailHead}
                {...geserScript.panHandlers}
              >
                <Text style={[styles.detailTitle, { color: warna.teks }]}>{active.produk}</Text>
                <Text style={[styles.detailPremis, { color: warna.teks }]}>{active.premis}</Text>
                {active.sasaran ? (
                  <Text style={[styles.detailSasaran, { color: warna.teks }]}>buat {active.sasaran}</Text>
                ) : null}

                {/* Foto produk + fakta-fakta, sejajar kayak di desain. Tanpa
                    foto, faktanya ngambil lebar penuh biar nggak ada lubang. */}
                <View style={styles.detailTop}>
                  {fotoAktif ? (
                    <Image source={{ uri: fotoAktif }} style={styles.detailFoto} contentFit="cover" />
                  ) : null}
                  {/* Tanpa numberOfLines: chip-nya melebar ngikutin isinya, jadi
                      "Storytelling" nggak pernah kepotong jadi "Storytelli…". */}
                  <View style={[styles.detailFacts, !fotoAktif && styles.detailFactsWide]}>
                    <View style={styles.fact}>
                      <StrokeIcon name={kategoriIcon(active.kategori)} size={18} color="#2b3440" />
                      <Text style={styles.factText}>{active.kategori}</Text>
                    </View>
                    <View style={styles.fact}>
                      <StrokeIcon name={toneIcon(active.tone)} size={18} color="#2b3440" />
                      <Text style={styles.factText}>{toneLabel(active.tone)}</Text>
                    </View>
                    <View style={styles.fact}>
                      <StrokeIcon name="clock" size={18} color="#2b3440" />
                      <Text style={[styles.factDuration, { color: warna.aksen }]}>{active.durasi}s</Text>
                    </View>
                  </View>
                </View>
                {/* Dipencet = popup jadwal. Dulu ini lompat ke tampilan bulanan
                    dan bikin kamu keluar dari script yang lagi dibaca; sekarang
                    kalender + jamnya dateng ke kamu, bukan sebaliknya. */}
                <Tap
                  hitSlop={8}
                  onPress={() => {
                    setEdit(false);
                    const mulai = fmtJam(active.jam) || `${REMINDER.shootHour}:00`;
                    setJadwalDraf({
                      id: active.id,
                      date: active.date,
                      jam: mulai,
                      jamSelesai: fmtJam(active.jamSelesai) || tambahJam(mulai, 60),
                    });
                  }}
                >
                  <Text style={[styles.detailDate, { color: warna.teks }]}>
                    {fmtLong(fromISO(active.date))} ·{' '}
                    {fmtJam(active.jam) || `${REMINDER.shootHour}:00`}
                    {fmtJam(active.jamSelesai) ? `–${fmtJam(active.jamSelesai)}` : ''}{' '}
                    <Text style={[styles.detailDateAksi, { color: warna.teks }]}>· ubah</Text>
                  </Text>
                </Tap>

                {/* Titik posisi: tanpa ini nggak ada yang nyangka kartunya bisa
                    digeser, dan nggak ketahuan lagi liat yang ke berapa. */}
                {hariIni.length > 1 ? (
                  <View style={styles.dots}>
                    {hariIni.map((s) => (
                      <View
                        key={s.id}
                        style={[
                          styles.dot,
                          { backgroundColor: warna.teks },
                          s.id === active.id && styles.dotOn,
                        ]}
                      />
                    ))}
                  </View>
                ) : null}
              </LinearGradient>

              {/* Isi script di kartu putih: kontrasnya jauh lebih enak dibaca
                  daripada teks putih di atas biru, dan pas mode edit kotak
                  isiannya kelihatan. */}
              <View style={styles.detailScript}>
                <View style={styles.detailScriptHead}>
                  <Text style={styles.detailScriptTitle}>Isi script</Text>
                  <Tap
                    style={[styles.editBtn, edit && { backgroundColor: warna.aksen, borderColor: warna.aksen }]}
                    onPress={() => setEdit((v) => !v)}
                  >
                    <StrokeIcon name="pencil" size={15} color={edit ? '#fff' : warna.aksen} />
                    <Text style={[styles.editText, { color: edit ? '#fff' : warna.aksen }]}>
                      {edit ? 'Selesai' : 'Edit'}
                    </Text>
                  </Tap>
                </View>
                <ScriptSections
                  script={active}
                  edit={edit}
                  onChange={(field, value) => updateScript(active.id, { [field]: value })}
                  labelStyle={[styles.detailSecLabel, { color: warna.aksen }]}
                  bodyStyle={styles.detailSecBody}
                  inputStyle={styles.detailSecInput}
                  visualStyle={styles.detailVisual}
                  gap={16}
                />
              </View>

              {/* Caption & hashtag. Ditaruh di sini karena ini layar yang
                  dibuka user tepat sebelum syuting dan tepat sesudahnya —
                  langkah terakhir sebelum diposting, yang dulu nggak ditemenin. */}
              <View style={styles.caption}>
                <View style={styles.captionHead}>
                  <Text style={styles.captionJudul}>Caption & hashtag</Text>
                  {active.caption ? (
                    <Tap
                      style={styles.captionCopy}
                      onPress={() => {
                        Clipboard.setStringAsync(
                          captionPlainText({ caption: active.caption ?? '', hashtag: active.hashtag ?? [] }),
                        );
                        setCaptionCopied(true);
                        getarRingan();
                      }}
                    >
                      <CopyIcon size={16} color={warna.aksen} />
                      <Text style={[styles.captionCopyText, { color: warna.aksen }]}>
                        {captionCopied ? 'Tersalin' : 'Salin'}
                      </Text>
                    </Tap>
                  ) : null}
                </View>

                {/* Ikut tombol Edit yang sama kayak isi script di atas: caption
                    udah ikut kegenerate, jadi yang dibutuhin itu benerin satu
                    kata, bukan minta model nulis ulang dari nol. */}
                <CaptionBox
                  // Layar detail cuma punya SATU CaptionBox buat semua script.
                  // Tanpa key, pindah script nggak nge-remount dia, dan teks
                  // hashtag yang dipegang mentah di dalemnya masih punya script
                  // sebelumnya — keliatan bener, tapi isinya punya orang lain.
                  key={active.id}
                  caption={active.caption}
                  hashtag={active.hashtag}
                  edit={edit}
                  onCaption={(v) => updateScript(active.id, { caption: v })}
                  onHashtag={(tags) => updateScript(active.id, { hashtag: tags })}
                  labelStyle={[styles.detailSecLabel, { color: warna.aksen }]}
                  bodyStyle={styles.captionIsi}
                  inputStyle={styles.detailSecInput}
                  tagStyle={styles.captionTag}
                  gap={14}
                />
                {!edit && !active.caption?.trim() && !active.hashtag?.length ? (
                  <Text style={styles.captionKosong}>
                    Belum ada caption.
                  </Text>
                ) : null}
              </View>

              {/* Dulu ada "Copy" dan "Geser +1 hari" di sini. Dua-duanya kalah
                  sama yang lebih baru: nyalin udah dipegang tombol Salin di kartu
                  caption tepat di atasnya, dan geser sehari kegantiin popup Ubah
                  jadwal yang bisa milih tanggal DAN jam sekalian. Tombol yang
                  cuma bisa ngelakuin sebagian dari tombol sebelahnya itu bukan
                  jalan pintas, cuma satu pilihan lagi buat dipikirin. */}
              {error ? <Text style={styles.error}>{error}</Text> : null}

              <View style={styles.detailTools}>
                {/* Buat yang syutingnya di app lain — Quest baca flag ini. */}
                <Tap style={styles.toolBtn} onPress={() => updateScript(active.id, { shot: !active.shot })}>
                  <CheckIcon size={16} color={active.shot ? INK.muted : WARNA.sukses} />
                  <Text style={[styles.toolText, { color: active.shot ? INK.muted : WARNA.sukses }]}>
                    {active.shot ? 'Batal tandai' : 'Tandai udah direkam'}
                  </Text>
                </Tap>
                {/* Cuma nongol kalau emang ada rekamannya. Videonya sendiri
                    nggak dicari sekarang — nyari alamat file itu manggil sistem,
                    dan daftar ini bisa isi puluhan script. Baru dicari pas
                    tombolnya dipencet. */}
                {active.shot && (active.assetId || active.videoUri) ? (
                  <Tap style={styles.toolBtn} onPress={() => setNonton(active)}>
                    <StrokeIcon name="camera" size={17} color={warna.aksen} strokeWidth={2} />
                    <Text style={[styles.toolText, { color: warna.aksen }]}>Lihat rekaman</Text>
                  </Tap>
                ) : null}
                {/* Script yang dulu nggak dicentang "Simpan ke Kalender HP" bisa
                    dimasukin belakangan. Yang udah ada cuma ngasih tanda. */}
                <Tap
                  style={styles.toolBtn}
                  disabled={!!active.eventId || keHp}
                  onPress={tambahKeHp}
                  accessibilityState={{ disabled: !!active.eventId, busy: keHp }}
                >
                  {keHp ? (
                    <ActivityIndicator size="small" color={warna.aksen} />
                  ) : (
                    <CalendarIcon size={16} color={active.eventId ? WARNA.sukses : warna.aksen} />
                  )}
                  <Text style={[styles.toolText, { color: active.eventId ? WARNA.sukses : warna.aksen }]}>
                    {active.eventId ? 'Ada di Kalender HP' : 'Tambah ke Kalender HP'}
                  </Text>
                </Tap>
                <Tap style={styles.toolBtn} onPress={() => hapus(active)}>
                  <StrokeIcon name="trash" size={17} color={WARNA.bahaya} strokeWidth={2} />
                  <Text style={[styles.toolText, { color: WARNA.bahaya }]}>Hapus</Text>
                </Tap>
              </View>

              <View style={styles.actionRow}>
                <Tap
                  style={[styles.recordBtn, active.shot && styles.recordBtnDone]}
                  onPress={() => nav.push('record', { scriptId: active.id })}
                >
                  <Text style={[styles.recordText, active.shot && styles.recordTextDone]}>
                    {active.shot ? 'Rekam ulang' : 'Rekam'}
                  </Text>
                </Tap>
                <Tap
                  onPress={() => nav.push('create', { date: active.date })}
                  accessibilityLabel="Bikin script di tanggal ini"
                >
                  <LinearGradient {...DIAG135} colors={BLUE_GRAD} style={styles.addBtn}>
                    <Text style={styles.addText}>+</Text>
                  </LinearGradient>
                </Tap>
              </View>
            </View>
          ) : null}

          {view === 'detail' && !active ? (
            <Text style={styles.empty}>Script ini udah dihapus.</Text>
          ) : null}
        </View>
      </ScrollView>

      {/* Back DI LUAR ScrollView, bukan nempel di banner. Waktu masih di dalem
          dia ikut ketarik turun pas halaman di-bounce, dan tombol keluar yang
          posisinya pindah-pindah itu yang paling bikin ragu. */}
      <PudarAtas warna="#f4f6f9" tinggi={insets.top + 76} tampil={pudar.tampil} />
      <BackButton onPress={goBack} top={insets.top + S.sm} />

      {/* Popup jadwal: kalender + jam mulai/selesai, sekali beres. Isinya
          disalin ke `jadwalDraf` dulu — Batal harus bener-bener nggak ninggalin
          jejak, dan kalau ditulis langsung tiap ketukan, script-nya udah keburu
          pindah sebelum user mutusin. */}
      <Modal
        visible={!!jadwalDraf}
        transparent
        animationType="fade"
        onRequestClose={() => setJadwalDraf(null)}
      >
        <View style={styles.tirai}>
          {jadwalDraf ? (
            <Pop style={{ width: '100%', maxWidth: 400, flexShrink: 1, alignItems: 'center' }}>
            <ScrollView
              style={styles.popup}
              contentContainerStyle={styles.popupIsi}
              bounces={false}
            >
              <Text style={styles.popupJudul}>Ubah jadwal</Text>

              <JadwalPicker
                tanggal={jadwalDraf.date}
                jam={jadwalDraf.jam}
                jamSelesai={jadwalDraf.jamSelesai}
                onTanggal={(iso) => setJadwalDraf((d) => (d ? { ...d, date: iso } : d))}
                onJam={(v) =>
                  setJadwalDraf((d) => (d ? { ...d, jam: v, jamSelesai: tambahJam(v, 60) } : d))
                }
                onSelesai={(v) => setJadwalDraf((d) => (d ? { ...d, jamSelesai: v } : d))}
                counts={counts}
                selesai={selesai}
              />

              <View style={styles.popupAksi}>
                <Tap style={styles.popupBatal} onPress={() => setJadwalDraf(null)}>
                  <Text style={styles.popupBatalText}>Batal</Text>
                </Tap>
                <Tap onPress={simpanJadwal}>
                  <LinearGradient {...DIAG135} colors={BLUE_GRAD} style={styles.popupSimpan}>
                    <Text style={styles.popupSimpanText}>Simpan</Text>
                  </LinearGradient>
                </Tap>
              </View>
            </ScrollView>
            </Pop>
          ) : null}
        </View>
      </Modal>

      {nonton ? <VideoBox script={nonton} onClose={() => setNonton(null)} /> : null}

      <TabBar active="calendar" onSelect={nav.select} />
    </View>
  );
}

const styles = StyleSheet.create({
  // Warna layar = warna sheet, biar bounce BAWAH nyambung. Bounce ATAS udah
  // dipegang bannernya sendiri (lihat marginTop negatif di header).
  screen: { flex: 1, backgroundColor: '#f4f6f9' },
  scroll: { flexGrow: 1 },

  header: { overflow: 'hidden' },
  scrim: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 132 },
  // Persis sama angkanya kayak watermark SCRIPT di layar Buat Script. Dulu
  // dikecilin (22/41) dengan alasan frasenya lebih panjang — hasilnya malah
  // kelihatan beda sendiri, padahal dua banner ini duduk bersebelahan di alur
  // yang sama. Kalau salah satu diubah, ubah dua-duanya.
  watermark: {
    fontFamily: FONT_MIRING.extrabold,
    fontSize: TEKS.judul,
    lineHeight: 40,
    letterSpacing: 1,
    color: '#9cc4ec',
    opacity: 0.45,
  },
  // contentFit "contain" nggak pernah motong, jadi skalanya diatur lewat TINGGI
  // kotak (aset maskotnya 3:4). Digedein dari 300x272.
  //
  // Aset ini SATU-SATUNYA yang nol padding bawah (badannya mentok tepi aset,
  // diukur dari alphanya) — jadi `bottom` minus di sini langsung nyelipin BADAN
  // ke balik sheet, bukan cuma buang ruang kosong kayak di maskot lain.
  /**
   * Kotaknya diikatin ke BANNER, bukan diukur sendiri: selebar banner, 130%
   * setinggi banner, ditarik 20pt ke atas. Gambarnya sendiri diposisiin di
   * dalam kotak itu lewat `contentPosition` — jadi tinggal dua angka yang
   * ngatur ("berapa persen tinggi kotak" & "berapa jauh dari dasar kotak"),
   * dan dua-duanya nggak berubah artinya waktu tinggi banner atau HP-nya beda.
   */
  /**
   * Diikat ke tepi BAWAH banner, bukan ke tinggi totalnya.
   *
   * Dulu kotaknya `top: -19, height: 130%` — persen dari tinggi banner. Begitu
   * ruang tarik-mentok (ATAS) dinaikin jadi 900, tinggi banner naik dua kali
   * lipat dan maskotnya ikut tenggelam ratusan piksel ke balik sheet. Sekarang
   * ukurannya pasti dan posisinya dihitung dari bawah, jadi ATAS boleh diubah
   * sesuka hati tanpa mindahin dia.
   *
   * 292x390 = rasio aset (3:4) persis, jadi `contain` ngisi penuh — nggak ada
   * pita kosong, dan angka di sini = ukuran yang beneran kelihatan.
   * `bottom` INI knob naik-turunnya: minus = tenggelam, plus = naik.
   */
  mascot: {
    position: 'absolute', pointerEvents: 'none',
    alignSelf: 'center',
    width: 292,
    height: 390,
    bottom: -78,
  },

  sheet: {
    marginTop: -SHEET_OVERLAP,
    backgroundColor: '#f4f6f9',
    borderTopLeftRadius: RADIUS.sheet,
    borderTopRightRadius: RADIUS.sheet,
    paddingTop: S.xxl,
    paddingHorizontal: GUTTER,
    flexGrow: 1,
    // INI obat "maskotnya ngambang" yang sebenernya. Dulu warna sheet dan dasar
    // banner sama persis (#f4f6f9 vs #eef3f9), jadi tepi atas sheet nggak ada
    // yang kebaca selain bayangan tipis — badan maskot keliatan berhenti di
    // udara, bukan keselip di balik kartu. Sekarang dasar bannernya diturunin
    // ke BANNER_ALAS yang lebih gelap, jadi sheet-nya beneran kebaca sebagai
    // permukaan yang naik di depan maskot. Bayangannya tetep, buat mempertegas.
    boxShadow: '0 -10px 26px -14px rgba(60,90,130,.45)',
  },
  sheetTitle: {
    fontFamily: FONT.extrabold,
    fontSize: TEKS.raksasa,
    lineHeight: 46,
    color: '#3a3f45',
    letterSpacing: -1,
    textAlign: 'center',
  },
  sheetSub: { fontFamily: FONT.medium, fontSize: TEKS.isi, color: INK.muted, textAlign: 'center', marginTop: S.sm },

  panelDay: {
    backgroundColor: '#fff',
    borderRadius: RADIUS.card,
    paddingTop: 22,
    paddingHorizontal: 16,
    paddingBottom: 20,
    marginTop: 20,
    boxShadow: SHADOW.md,
  },

  monthArrow: { width: TAP, height: TAP, alignItems: 'center', justifyContent: 'center' },
  monthArrowFlip: {
    width: TAP,
    height: TAP,
    alignItems: 'center',
    justifyContent: 'center',
    transform: [{ rotate: '180deg' }],
  },

  weekdayRow: { flexDirection: 'row', marginBottom: 6 },
  weekday: { flex: 1, textAlign: 'center', fontFamily: FONT.semibold, fontSize: TEKS.kecil, color: INK.muted },
  grid: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 6 },
  gridCell: { width: `${100 / 7}%`, height: 44, alignItems: 'center', justifyContent: 'center', gap: 3 },
  dateBubble: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  dateBubbleOn: { backgroundColor: BLUE, boxShadow: '0 6px 14px -4px rgba(59,142,224,.6)' },
  dateText: { fontFamily: FONT.semibold, fontSize: TEKS.besar, color: '#2b3440' },
  dateTextOn: { fontFamily: FONT.extrabold, color: '#fff' },
  // Tanggal bulan lain masih BISA dipencet — jadi warnanya teks, bukan 'mati' (#c4c9d0 = 1.66:1).
  dateTextMuted: { color: INK.muted },
  dateDot: { width: 5, height: 5, borderRadius: 2.5, backgroundColor: 'transparent' },
  dateDotOn: { backgroundColor: BLUE },
  dateDotKelar: { backgroundColor: '#3aa86b' },
  countPill: {
    minWidth: 18,
    height: 16,
    paddingHorizontal: 4,
    borderRadius: 8,
    backgroundColor: '#e3eefb',
    alignItems: 'center',
    justifyContent: 'center',
  },
  countText: { fontFamily: FONT.bold, fontSize: TEKS.mikro, color: WARNA.aksen },
  /**
   * Hijau = semua script tanggal ini udah direkam.
   *
   * Angkanya WARNANYA yang ganti, bukan angkanya — "2 script" itu fakta
   * tanggalnya, statusnya urusan warna. Aturan yang sama persis dipakai
   * components/MonthGrid.tsx (`pillKelar`); dua grid ini sengaja dipisah karena
   * ukurannya beda — yang di sini layar utama, yang di sana nyempil di borang.
   * Kalau salah satu warnanya diubah, ubah dua-duanya.
   */
  countPillKelar: { backgroundColor: '#dcf3e4' },
  countTextKelar: { color: WARNA.sukses },

  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },

  empty: {
    fontFamily: FONT.medium,
    fontSize: TEKS.kecil,
    lineHeight: 21,
    color: INK.muted,
    textAlign: 'center',
    marginTop: 26,
    marginBottom: 6,
    paddingHorizontal: 20,
  },

  stripHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: -4,
    marginBottom: 14,
  },
  /** Kelompok kanan: panah bulan + tombol buka/tutup. Posisinya dihitung dari
   *  tepi KANAN, jadi nggak ikut geser waktu nama bulannya ganti panjang. */
  stripKanan: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  stripBulan: { flexShrink: 1, fontFamily: FONT.extrabold, fontSize: TEKS.isi, color: '#3a3f45' },
  /** Tanggal yang lagi kepilih tapi bukan hari ini — di grid sebulan. */
  dateBubbleSel: { borderWidth: 2, borderColor: BLUE },
  bukaPanahAtas: { transform: [{ rotate: '90deg' }] },
  /** Ikonnya panah `back` diputar -90 derajat = panah ke bawah, artinya "buka". */
  buka: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingVertical: 4, paddingLeft: S.sm },
  bukaText: { fontFamily: FONT.bold, fontSize: TEKS.keterangan, color: BLUE },
  bukaPanah: { transform: [{ rotate: '-90deg' }] },

  stripRow: { flexDirection: 'row' },
  stripCell: { flex: 1, alignItems: 'center', gap: 8 },
  stripBubble: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  stripBubbleOn: { backgroundColor: BLUE, boxShadow: '0 6px 14px -4px rgba(59,142,224,.6)' },
  stripText: { fontFamily: FONT.semibold, fontSize: TEKS.sub, color: '#2b3440' },
  stripTextToday: { fontFamily: FONT.extrabold, color: BLUE },
  stripDot: { width: 5, height: 5, borderRadius: 2.5, marginTop: -4, backgroundColor: 'transparent' },
  /** Kembaran stripDot buat hari yang udah kelar: tinggi yang dipakai sama,
   *  jadi barisnya nggak loncat waktu titik berubah jadi centang. */
  stripCek: { height: 5, marginTop: -4, alignItems: 'center', justifyContent: 'center', overflow: 'visible' },

  timeline: { marginTop: 24 },
  timelineRow: { flexDirection: 'row', gap: 14 },
  rail: { width: 18 },
  railLine: { position: 'absolute', left: 8, width: 2, backgroundColor: '#cfe0f2' },
  node: {
    position: 'absolute',
    left: 1.5,
    top: 22.5,
    width: 15,
    height: 15,
    borderRadius: 7.5,
    backgroundColor: '#fff',
    borderWidth: 2.5,
    borderColor: '#a9cef0',
    zIndex: 2,
  },
  nodeOn: {
    position: 'absolute',
    left: 0,
    top: 21,
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: BLUE,
    borderWidth: 4,
    borderColor: '#d3e6f8',
    zIndex: 2,
  },
  timelineCardWrap: { flex: 1, marginBottom: 14 },
  timelineCard: { borderRadius: RADIUS.panel, paddingHorizontal: S.lg + 2, paddingVertical: S.lg },
  // Isiannya nyaris sama sama panel putihnya, jadi sudut membulatnya nggak
  // kebaca dan kartunya keliatan kotak. Garis tepi tipis yang bikin bentuknya
  // kelihatan — bukan radius yang kurang.
  timelineCardOff: {
    backgroundColor: '#f7f9fc',
    borderWidth: 1,
    borderColor: '#e4ebf3',
  },
  timelineCardOn: { boxShadow: '0 14px 28px -10px rgba(59,142,224,.6)' },
  tlTitle: { flexShrink: 1, fontFamily: FONT.extrabold, fontSize: TEKS.judulKecil, color: '#3a3f45', letterSpacing: -0.2 },
  tlTitleOn: { color: '#fff' },
  shotTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 10,
    backgroundColor: '#e2f4ec',
  },
  // Gelap tembus, bukan putih tembus: teks putih di putih-tembus cuma 3:1.
  shotTagOn: { backgroundColor: 'rgba(0,0,0,.18)' },
  shotText: { fontFamily: FONT.bold, fontSize: TEKS.mikro, color: WARNA.sukses },
  shotTextOn: { color: '#fff' },
  tlMeta: {
    fontFamily: FONT_MIRING.regular,
    fontSize: TEKS.kecil,
    lineHeight: 20,
    color: INK.muted,
    marginTop: 8,
  },
  tlMetaOn: { color: '#ffffff' },
  tlHookLabel: { fontFamily: FONT.bold, fontSize: TEKS.kecil, color: '#fff', marginTop: 14 },
  tlHook: { fontFamily: FONT.regular, fontSize: TEKS.kecil, lineHeight: 20, color: '#ffffff', marginTop: 4 },

  actionRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: S.lg, marginTop: S.lg },
  // recordBtn 24 vs addBtnWide 26 — dua tombol sebaris, radius beda 2px.
  // Dua-duanya emang bentuk pil, jadi dinyatain sebagai pil, bukan angka.
  recordBtn: {
    minHeight: 52,
    paddingHorizontal: S.xxl + 2,
    borderRadius: RADIUS.pill,
    borderWidth: 1.5,
    borderColor: '#cdd5de',
    backgroundColor: '#fff',
    justifyContent: 'center',
  },
  recordBtnDone: { borderColor: '#b6e0cd', backgroundColor: '#eefaf4' },
  recordBtnOff: { opacity: 0.45 },
  recordText: { fontFamily: FONT.bold, fontSize: TEKS.besar, color: '#4a5560' },
  recordTextDone: { color: WARNA.sukses },
  addBtn: {
    width: 52,
    height: 52,
    borderRadius: 26,
    alignItems: 'center',
    justifyContent: 'center',
    boxShadow: '0 10px 20px -6px rgba(43,131,222,.6)',
  },
  addText: { fontFamily: FONT.regular, fontSize: TEKS.judulKartu, lineHeight: 30, color: '#fff' },

  detail: { marginTop: 20 },
  detailHead: {
    borderRadius: RADIUS.sheet,
    paddingHorizontal: 20,
    paddingTop: 22,
    paddingBottom: 20,
    boxShadow: '0 18px 36px -16px rgba(45,90,140,.55)',
  },
  detailTitle: {
    fontFamily: FONT.extrabold,
    fontSize: TEKS.judul,
    lineHeight: 34,
    color: '#fff',
    textAlign: 'center',
    letterSpacing: -0.8,
    // Tombol back mengambang (48pt, di gutter kiri) numpuk sama baris pertama
    // judul yang panjang (QA ISSUE-010). Kiri-kanan sama biar tetap di tengah.
    paddingHorizontal: 36,
  },
  detailPremis: {
    fontFamily: FONT_MIRING.semibold,
    fontSize: TEKS.kecil,
    lineHeight: 19,
    color: '#ffffff',
    textAlign: 'center',
    marginTop: 6,
  },
  detailSasaran: {
    fontFamily: FONT.regular,
    fontSize: TEKS.keterangan,
    lineHeight: 18,
    color: '#ffffff',
    textAlign: 'center',
    marginTop: 3,
  },
  detailTop: { flexDirection: 'row', gap: S.md, marginTop: S.lg + 2 },
  // Garis tipis hitam 10% biar foto produk berlatar putih tetap punya tepi.
  detailFoto: {
    width: 126,
    height: 156,
    borderRadius: RADIUS.field,
    backgroundColor: 'rgba(255,255,255,.35)',
    outlineWidth: 1,
    outlineColor: 'rgba(0,0,0,0.1)',
    outlineOffset: -1,
  },
  // Ada foto = fakta ditumpuk ke bawah di sebelahnya; nggak ada foto = berjajar.
  detailFacts: { flex: 1, gap: 8 },
  // Tanpa foto: berjajar dan boleh turun ke baris kedua kalau labelnya panjang.
  detailFactsWide: { flexDirection: 'row', flexWrap: 'wrap' },
  fact: {
    // flexGrow tanpa flexBasis tetap: lebar dasarnya ngikut isi, sisanya baru
    // dibagi rata. Chip nggak pernah lebih sempit dari tulisannya.
    flexGrow: 1,
    backgroundColor: '#fff',
    borderRadius: RADIUS.field,
    minHeight: 46,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    paddingHorizontal: 14,
    paddingVertical: 8,
    boxShadow: '0 6px 14px -8px rgba(0,0,0,.32)',
  },
  factText: { fontFamily: FONT.bold, fontSize: TEKS.kecil, color: '#2b3440' },
  factDuration: { fontFamily: FONT_MIRING.extrabold, fontSize: TEKS.sub },
  dots: { flexDirection: 'row', alignSelf: 'center', gap: 6, marginTop: 12 },
  dot: { width: 6, height: 6, borderRadius: 3, opacity: 0.3 },
  dotOn: { width: 18, opacity: 1 },

  /** Tirai gelap di belakang popup — nutup layar, dan ngasih tau yang di
   *  belakang lagi nggak bisa disentuh. */
  tirai: {
    flex: 1,
    backgroundColor: 'rgba(20,30,45,.45)',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: GUTTER,
    // Roda jam nambah ~170pt waktu dibuka, dan di HP pendek itu cukup buat
    // ngedorong tombol Simpan keluar layar. Popup-nya dibatesin lalu digulung,
    // bukan isinya yang dikecilin.
    paddingVertical: S.xxl,
  },
  popup: {
    width: '100%',
    maxWidth: 400,
    // flexGrow 0 + flexShrink 1: setinggi isinya, TAPI berhenti di tepi layar
    // dan sisanya digulung. Tanpa flexShrink, ScrollView yang ditaruh di kotak
    // ter-center malah melar setinggi layar.
    flexGrow: 0,
    flexShrink: 1,
    backgroundColor: '#fff',
    borderRadius: RADIUS.card,
    boxShadow: SHADOW.lg,
  },
  /** Padding pindah ke sini: di ScrollView, padding di `style` motong isinya. */
  popupIsi: { padding: S.xl },
  popupJudul: { fontFamily: FONT.extrabold, fontSize: TEKS.judulKecil, color: '#1f2937', marginBottom: S.lg },
  popupAksi: { flexDirection: 'row', justifyContent: 'flex-end', alignItems: 'center', gap: S.sm, marginTop: S.xl },
  popupBatal: { paddingHorizontal: S.lg, minHeight: TAP, justifyContent: 'center' },
  popupBatalText: { fontFamily: FONT.bold, fontSize: TEKS.isi, color: INK.muted },
  popupSimpan: { paddingHorizontal: S.xxl, minHeight: TAP, borderRadius: RADIUS.pill, alignItems: 'center', justifyContent: 'center' },
  popupSimpanText: { fontFamily: FONT.extrabold, fontSize: TEKS.isi, color: '#fff' },

  detailDate: { fontFamily: FONT.extrabold, fontSize: TEKS.isi, color: '#fff', textAlign: 'center', marginTop: 16 },
  /** Penanda kalau tanggalnya bisa dipencet. Tanpa ini nggak ada yang nyangka. */
  detailDateAksi: { fontFamily: FONT.bold, fontSize: TEKS.kecil, color: '#ffffff', textDecorationLine: 'underline' },

  detailScript: {
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#e7edf4',
    borderRadius: RADIUS.card,
    paddingHorizontal: 18,
    paddingVertical: 18,
    // Naik nutupin tepi bawah kepala kartu — dua bagian jadi satu badan.
    // TANPA inset kiri-kanan: dulu 6px, dan tepinya jadi nggak lurus sama baris
    // tombol di bawahnya. Beda 6px begitu justru yang kebaca "kurang rapi".
    marginTop: -14,
    boxShadow: SHADOW.md,
  },
  detailScriptHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  detailScriptTitle: { fontFamily: FONT.extrabold, fontSize: TEKS.besar, color: '#2b3440' },
  editBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: S.sm - 2,
    height: TAP,
    paddingHorizontal: S.lg,
    borderRadius: RADIUS.control,
    borderWidth: 1.5,
    borderColor: '#dbe6f2',
    backgroundColor: '#fff',
  },
  editText: { fontFamily: FONT.bold, fontSize: TEKS.keterangan },
  detailSecLabel: { fontFamily: FONT.extrabold, fontSize: TEKS.isi },
  detailSecBody: { fontFamily: FONT.regular, fontSize: TEKS.kecil, lineHeight: 21, color: INK.body, marginTop: 3 },
  detailSecInput: { borderWidth: 1, borderColor: '#dbe6f2', backgroundColor: '#fbfdff', borderRadius: RADIUS.control },
  detailVisual: {
    fontFamily: FONT_MIRING.regular,
    fontSize: TEKS.keterangan,
    lineHeight: 19,
    color: INK.muted,
  },

  caption: {
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#e7edf4',
    borderRadius: RADIUS.card,
    paddingHorizontal: S.lg + 2,
    paddingVertical: S.lg,
    marginTop: S.md,
    boxShadow: SHADOW.md,
  },
  captionHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: TAP,
  },
  captionJudul: { fontFamily: FONT.extrabold, fontSize: TEKS.besar, color: '#2b3440' },
  captionCopy: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: S.sm - 2,
    minHeight: TAP,
    paddingHorizontal: S.md,
    borderRadius: RADIUS.control,
  },
  captionCopyText: { fontFamily: FONT.bold, fontSize: TEKS.kecil },
  captionKosong: { fontFamily: FONT.regular, fontSize: TEKS.keterangan, lineHeight: 19, color: INK.muted },
  captionIsi: { fontFamily: FONT.regular, fontSize: TEKS.isi, lineHeight: 22, color: INK.body },
  captionTag: {
    fontFamily: FONT.semibold,
    fontSize: TEKS.kecil,
    lineHeight: 21,
    color: '#2f76c9',
    marginTop: S.sm,
  },


  // 4 tombol, dua per baris — muat tanpa teksnya kepotong.
  error: {
    fontFamily: FONT.semibold,
    fontSize: TEKS.keterangan,
    lineHeight: 19,
    color: '#b4472f',
    backgroundColor: '#fdeae5',
    borderRadius: RADIUS.chip,
    paddingHorizontal: S.md,
    paddingVertical: S.sm,
    marginTop: S.lg,
  },
  bikinBtn: {
    minHeight: 52,
    marginTop: S.lg,
    borderRadius: RADIUS.pill,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: S.lg,
  },
  bikinText: { fontFamily: FONT.bold, fontSize: TEKS.besar, color: '#fff' },
  detailTools: { flexDirection: 'row', flexWrap: 'wrap', gap: S.sm, marginTop: S.lg },
  toolBtn: {
    flexGrow: 1,
    flexBasis: '46%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: TAP,
    paddingHorizontal: S.sm - 2,
    borderRadius: RADIUS.control,
    borderWidth: 1.5,
    borderColor: '#e2e9f1',
    backgroundColor: '#fff',
  },
  toolText: { fontFamily: FONT.bold, fontSize: TEKS.keterangan },
});
