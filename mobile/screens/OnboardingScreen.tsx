/**
 * Onboarding: enam slide yang digeser, dari desain "Affili Onboarding".
 *
 * Slide terakhir nggak punya tombol Next, gantinya pil Login / Register yang
 * nganter ke layar masuk. Skip lompat ke slide terakhir, BUKAN langsung ke
 * layar masuk, persis kayak desainnya: yang nge-skip tetep lihat ajakannya.
 *
 * Geser pakai ScrollView horizontal ber-paging, bukan PanResponder bikinan
 * sendiri. Kecepatan lempar dan berhenti pas di tengah halaman itu udah
 * dikerjain iOS, dan versi bikinan sendiri selalu kerasa sedikit beda dari app
 * lain di HP yang sama.
 */
import { Image } from 'expo-image';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  PanResponder,
  type ScrollViewInstance,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import Tap from '../components/Tap';
import { getarPilih } from '../lib/getar';
import { useGerakPelan } from '../lib/gerakPelan';
import { FONT, TEKS, TRACKING_KAPITAL, INK, WARNA } from '../theme';

const BIRU = '#6f9edb';
const OREN = '#e8983f';
const KREM = '#fbf8f3';
const ABU_TITIK = 'rgba(120,110,95,.6)';
/** Seret titik sejauh ini (pt) = pindah satu slide. Sengaja lebih lebar dari
 *  jarak antartitik (15pt): titiknya kecil, jempol butuh ruang buat presisi. */
const LANGKAH_TITIK = 28;

type Slide = {
  bg: number;
  teks: number;
  /**
   * Isi gambar `teks`, ditulis ulang sebagai teks biasa buat VoiceOver.
   * Teks slide-nya berupa GAMBAR, jadi tanpa ini pembaca layar cuma ketemu
   * gambar tanpa nama, dan pengguna tunanetra nggak dapet isi onboarding-nya.
   * Kalau gambarnya diganti, ini ikut diganti.
   */
  bacaan: string;
  /** Rasio lebar:tinggi gambar teks, biar tingginya kepesen sebelum gambarnya kebuka. */
  rasioTeks: number;
  /** Lebar teks dalam pt dari desain (lebar layar acuan 390). */
  lebarTeks: number;
  /**
   * Batas lebar teks & karakter, dalam PERSEN KOTAK ISI (bukan persen layar).
   * Ini yang kelewat waktu pertama: `max-width:92%` di desain itu 92% dari lebar
   * sesudah dipotong padding, jadi 314pt, bukan 358pt. Salah acuan bikin semua
   * gambar 4 sampai 6 persen kegedean, dan di layar kelihatannya cuma "kok agak
   * beda ya".
   */
  maksTeks: number;
  padX: number;
  char?: {
    src: number;
    rasio: number;
    lebar: number;
    maks: number;
    durasi: number;
    /**
     * Geser karakter ke bawah, tanpa mindahin teksnya.
     *
     * Beberapa gambar punya ruang kosong di bawah badan karakternya, jadi walau
     * kotaknya udah ketengah, yang KELIHATAN tetap ngambang ke atas. Ini nutup
     * selisih itu, dan angkanya beda per gambar karena ruang kosongnya juga beda.
     */
    turun?: number;
  };
  /** Jarak karakter ke teks. */
  jarak?: number;
  /** Jarak isi ke tepi atas & bawah, angkanya langsung dari desain. */
  pad: [number, number];
  /**
   * Turunin SELURUH isi (karakter + teks) bareng-bareng, tanpa ngubah jarak
   * antar keduanya. Beda sama `char.turun` yang cuma mindahin karakternya.
   */
  turunIsi?: number;
};

// Rasio diambil dari file webp hasil potong di assets/onboarding. Ganti
// gambarnya = ganti angkanya juga, kalau nggak gambarnya gepeng atau kepotong.
const SLIDES: Slide[] = [
  { bg: require('../assets/onboarding/bg1.webp'), teks: require('../assets/onboarding/text1.webp'), bacaan: 'Hai, selamat datang di Affili', rasioTeks: 960 / 86, lebarTeks: 302, maksTeks: 0.86, padX: 26, pad: [84, 210] },
  {
    bg: require('../assets/onboarding/bg2.webp'),
    teks: require('../assets/onboarding/text2.webp'),
    bacaan: 'Scripting. Nggak perlu jago nulis buat konten laku. Tinggal isi produknya, sisanya kita bantu.',
    rasioTeks: 960 / 253,
    maksTeks: 0.84,
    padX: 24,
    lebarTeks: 292,
    char: { src: require('../assets/onboarding/char2.webp'), rasio: 1050 / 780, maks: 0.92, lebar: 334, durasi: 6500 },
    jarak: 30,
    pad: [80, 206],
  },
  {
    bg: require('../assets/onboarding/bg3.webp'),
    teks: require('../assets/onboarding/text3.webp'),
    bacaan: 'Scheduling. Rapiin jadwal posting, biar cuan nggak numpuk di akhir bulan. Masa iya, 2026 masih ngonten pas lagi mood doang.',
    rasioTeks: 960 / 329,
    maksTeks: 0.84,
    padX: 24,
    lebarTeks: 292,
    char: { src: require('../assets/onboarding/char3.webp'), rasio: 1050 / 904, maks: 0.9, lebar: 322, durasi: 7000 },
    jarak: 26,
    pad: [80, 206],
  },
  {
    bg: require('../assets/onboarding/bg4.webp'),
    teks: require('../assets/onboarding/text4.webp'),
    bacaan: 'Record. Script udah di tangan, tinggal pencet rekam. Ada prompter juga, jadi nggak gagap lagi pas rekaman.',
    rasioTeks: 960 / 330,
    maksTeks: 0.84,
    padX: 24,
    lebarTeks: 292,
    char: { src: require('../assets/onboarding/char4.webp'), rasio: 1050 / 1109, maks: 0.78, lebar: 276, durasi: 6200, turun: 22 },
    jarak: 24,
    pad: [80, 206],
    turunIsi: 30,
  },
  { bg: require('../assets/onboarding/bg5.webp'), teks: require('../assets/onboarding/text5.webp'), bacaan: 'All in one app. Anytime, anywhere.', rasioTeks: 960 / 203, lebarTeks: 264, maksTeks: 0.76, padX: 26, pad: [84, 210] },
  {
    bg: require('../assets/onboarding/bg6.webp'),
    teks: require('../assets/onboarding/text6.webp'),
    bacaan: 'Mulai petualangan kalian',
    rasioTeks: 960 / 72,
    maksTeks: 0.7,
    padX: 24,
    lebarTeks: 236,
    char: { src: require('../assets/onboarding/char6.webp'), rasio: 1050 / 1114, maks: 0.78, lebar: 272, durasi: 6800, turun: 22 },
    jarak: 34,
    pad: [80, 218],
  },
];

/** Slide terakhir. Dipakai App.tsx buat balik dari layar masuk. */
export const AKHIR = SLIDES.length - 1;

/**
 * Semua gambar onboarding. App.tsx muat ini duluan selagi splash masih
 * kelihatan — kalau nggak, tiap slide baru ngunduh gambarnya PAS digeser
 * (di Expo Go: dari laptop lewat jaringan), dan yang kelihatan slide kosong.
 */
export const ASET_ONBOARDING: number[] = SLIDES.flatMap((s) => [s.bg, s.teks, ...(s.char ? [s.char.src] : [])]);

export default function OnboardingScreen({
  mulai = 0,
  onMasuk,
}: {
  /** Slide pembuka. Balik dari layar masuk = langsung ke slide terakhir. */
  mulai?: number;
  onMasuk: (mode: 'masuk' | 'daftar') => void;
}) {
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const pelan = useGerakPelan();
  const [ke, setKe] = useState(mulai);
  const keRef = useRef(mulai);
  keRef.current = ke;
  const gulung = useRef<ScrollViewInstance>(null);
  /**
   * Posisi geser dalam pt, dibaca LANGSUNG dari ScrollView tiap frame. Titik,
   * tombol, dan "Lewati" ikut jari, bukan nunggu lemparannya berhenti terus
   * loncat — itu yang dulu kerasa patah. JS driver karena lebar titik nggak
   * bisa dianimasiin native; cuma 6 titik + 3 opacity, enteng.
   */
  const x = useRef(new Animated.Value(mulai * width)).current;

  // Layar acuan desain 390pt. Di HP yang lebih sempit semuanya ikut mengecil,
  // di HP lebih lebar dibatasi biar karakternya nggak raksasa.
  const skala = Math.min(1, width / 390);

  // `contentOffset` sendirian nggak selalu dipatuhi (di web diabaikan, dan di
  // native bisa kalah sama layout pertama). Tanpa ini, balik dari layar masuk
  // nampilin slide 1 padahal titiknya nunjuk slide terakhir.
  useEffect(() => {
    if (!mulai) return;
    const t = setTimeout(() => gulung.current?.scrollTo({ x: mulai * width, animated: false }), 0);
    return () => clearTimeout(t);
    // Sengaja cuma sekali pas kebuka. Lebar yang berubah belakangan (rotasi)
    // udah diurus paging-nya sendiri.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const pindah = (n: number) => {
    const i = Math.max(0, Math.min(AKHIR, n));
    gulung.current?.scrollTo({ x: i * width, animated: !pelan });
    ganti(i);
  };

  const ganti = (i: number) => {
    if (i !== keRef.current) setKe(i);
  };

  /**
   * Titik bisa diseret (kayak page control iOS): geser jari di baris titik =
   * slide-nya ikut ngegulung 1:1, ada tik tiap lewat satu slide, lepas = nempel
   * ke slide terdekat. Ketukan biasa tetap ke-handle sama Tap tiap titik —
   * seretan baru direbut setelah jari gerak 4pt.
   */
  const tarik = useRef({ awal: 0, tik: 0 });
  const seretTitik = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponderCapture: (_e, g) => Math.abs(g.dx) > 4 && Math.abs(g.dx) > Math.abs(g.dy),
        onPanResponderTerminationRequest: () => false,
        onPanResponderGrant: () => {
          tarik.current = { awal: keRef.current, tik: keRef.current };
        },
        onPanResponderMove: (_e, g) => {
          const p = Math.max(0, Math.min(AKHIR, tarik.current.awal + g.dx / LANGKAH_TITIK));
          gulung.current?.scrollTo({ x: p * width, animated: false });
          const r = Math.round(p);
          if (r !== tarik.current.tik) {
            tarik.current.tik = r;
            getarPilih();
          }
        },
        onPanResponderRelease: (_e, g) => {
          const p = tarik.current.awal + g.dx / LANGKAH_TITIK;
          pindah(Math.round(p));
        },
        onPanResponderTerminate: () => pindah(tarik.current.tik),
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [width],
  );

  /** 0 = di slide sebelum terakhir, 1 = di slide terakhir. Buat tukar tombol. */
  const keAkhir = x.interpolate({
    inputRange: [(AKHIR - 1) * width, AKHIR * width],
    outputRange: [0, 1],
    extrapolate: 'clamp',
  });

  return (
    <View style={styles.screen}>
      <Animated.ScrollView
        ref={gulung}
        onScroll={Animated.event([{ nativeEvent: { contentOffset: { x } } }], { useNativeDriver: false })}
        scrollEventThrottle={16}
        horizontal
        pagingEnabled
        /**
         * Pantulan di ujung DIMATIIN, dan ini bukan soal selera.
         *
         * Enam background itu satu gambar panjang yang dipotong enam, jadi garis
         * gelombangnya nyambung antarhalaman. Waktu slide pertama ditarik ke
         * kanan (atau slide terakhir ke kiri), yang kebuka di sebelahnya bukan
         * lanjutan gambarnya, tapi ruang kosong. Garis yang tadinya mulus jadi
         * kelihatan putus tepat di ujung.
         *
         * `overScrollMode` itu kembarannya di Android; iOS baca `bounces`.
         */
        bounces={false}
        overScrollMode="never"
        showsHorizontalScrollIndicator={false}
        contentOffset={{ x: mulai * width, y: 0 }}
        // Diupdate pas lemparannya BERHENTI, bukan tiap geser: titik & tombol
        // yang ganti-ganti di tengah jari masih nahan kerasa kayak kedip.
        onMomentumScrollEnd={(e) => ganti(Math.round(e.nativeEvent.contentOffset.x / width))}
      >
        {SLIDES.map((s, i) => (
          <View key={i} style={{ width, height }}>
            {/* "fill", BUKAN "cover".
                Enam background ini satu gambar panjang yang dipotong enam: tepi
                kanan bg1 sama persis sama tepi kiri bg2, dan seterusnya. `cover`
                gedein gambarnya sampai nutup tinggi layar terus BUANG sekitar 42pt
                di kiri-kanan, dan yang kebuang itu justru sambungannya, jadi garis
                gelombangnya patah tiap pindah halaman. `fill` maksa gambarnya pas
                selebar halaman, jadi tepinya ketemu lagi. Harganya gambarnya
                kemampetan sekitar 18% mendatar, dan di gelombang selembut ini
                nggak kelihatan. */}
            <Image source={s.bg} style={StyleSheet.absoluteFill} contentFit="fill" />
            <View
              style={[
                styles.isi,
                {
                  // Angka desain dipakai apa adanya. Safe area cuma DITAMBAHIN,
                  // bukan diganti: di HP tanpa poni hasilnya persis desain, di
                  // HP berponi isinya mundur secukupnya biar nggak ketiban.
                  paddingTop: Math.max(s.pad[0], insets.top + 24),
                  paddingBottom: s.pad[1] + insets.bottom,
                  paddingHorizontal: s.padX,
                  gap: (s.jarak ?? 0) * skala,
                  transform: [{ translateY: s.turunIsi ?? 0 }],
                },
              ]}
            >
              {s.char ? (
                <Melayang durasi={s.char.durasi} aktif={!pelan} turun={s.char.turun}>
                  <Image
                    source={s.char.src}
                    style={{
                      width: Math.min(s.char.lebar * skala, (width - s.padX * 2) * s.char.maks),
                      aspectRatio: s.char.rasio,
                      // Di HP pendek karakternya yang ngalah, bukan teksnya.
                      maxHeight: height * 0.42,
                    }}
                    contentFit="contain"
                  />
                </Melayang>
              ) : null}
              <Image
                source={s.teks}
                accessible
                accessibilityRole="header"
                accessibilityLabel={s.bacaan}
                style={{
                  width: Math.min(s.lebarTeks * skala, (width - s.padX * 2) * s.maksTeks),
                  aspectRatio: s.rasioTeks,
                }}
                contentFit="contain"
              />
            </View>
          </View>
        ))}
      </Animated.ScrollView>

      <Animated.View
        style={[styles.skip, { top: insets.top + 28, opacity: Animated.subtract(1, keAkhir) }]}
        pointerEvents={ke < AKHIR ? 'auto' : 'none'}
      >
        <Tap onPress={() => pindah(AKHIR)} hitSlop={12} accessibilityElementsHidden={ke >= AKHIR}>
          <Text style={styles.skipText}>Lewati</Text>
          <View style={styles.skipGaris} />
        </Tap>
      </Animated.View>

      <View style={[styles.bawah, { paddingBottom: insets.bottom + 42 }]}>
        {/* Buat VoiceOver satu kontrol "adjustable" kayak UIPageControl: usap
            atas/bawah = slide berikut/sebelumnya. Titik satu-satu disembunyiin. */}
        <View
          style={styles.titikBaris}
          {...seretTitik.panHandlers}
          accessible
          accessibilityRole="adjustable"
          accessibilityLabel="Halaman"
          accessibilityValue={{ text: `${ke + 1} dari ${SLIDES.length}` }}
          accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
          onAccessibilityAction={(e) => pindah(ke + (e.nativeEvent.actionName === 'increment' ? 1 : -1))}
        >
          {SLIDES.map((_, i) => {
            // Lebar & warna tiap titik ngikutin posisi geser, jadi titik aktif
            // "ngalir" dari satu ke yang lain bareng jari.
            const dekat = [(i - 1) * width, i * width, (i + 1) * width];
            return (
              <Tap key={i} onPress={() => pindah(i)} hitSlop={8} accessible={false}>
                <Animated.View
                  style={[
                    styles.titik,
                    {
                      width: x.interpolate({ inputRange: dekat, outputRange: [8, 24, 8], extrapolate: 'clamp' }),
                      backgroundColor: x.interpolate({ inputRange: dekat, outputRange: [ABU_TITIK, OREN, ABU_TITIK], extrapolate: 'clamp' }),
                    },
                  ]}
                />
              </Tap>
            );
          })}
        </View>

        {/* Lanjut & pil Masuk/Daftar ditumpuk, opacity-nya ngikutin geser ke
            slide terakhir: tukarannya pudar silang, bukan ganti mendadak. */}
        <View style={styles.barisTombol}>
          <Animated.View
            style={[StyleSheet.absoluteFill, styles.tengah, styles.nextWrap, { opacity: Animated.subtract(1, keAkhir) }]}
            pointerEvents={ke < AKHIR ? 'auto' : 'none'}
            accessibilityElementsHidden={ke >= AKHIR}
          >
            <Tap tekan style={styles.next} onPress={() => pindah(ke + 1)}>
              <Text style={styles.nextText}>Lanjut</Text>
            </Tap>
          </Animated.View>
          <Animated.View
            style={[StyleSheet.absoluteFill, styles.tengah, styles.pilWrap, { opacity: keAkhir }]}
            pointerEvents={ke >= AKHIR ? 'auto' : 'none'}
            accessibilityElementsHidden={ke < AKHIR}
          >
            <View style={styles.pil}>
              <Tap style={styles.pilLogin} onPress={() => onMasuk('masuk')}>
                <Text style={styles.pilText}>Masuk</Text>
              </Tap>
              <Tap style={styles.pilRegister} onPress={() => onMasuk('daftar')}>
                <Text style={[styles.pilText, styles.pilTextOren]}>Daftar</Text>
              </Tap>
            </View>
          </Animated.View>
        </View>
      </View>
    </View>
  );
}

/**
 * Karakter naik-turun pelan, TERUS-MENERUS di semua slide.
 *
 * Dulu cuma jalan di slide aktif: pindah slide = loop di-stop di tengah jalan
 * (karakternya beku di posisi acak), lalu pas balik dinyalain lagi dari posisi
 * beku itu — kelihatan patah. Plus karakter slide baru baru mulai gerak
 * SETELAH geseran berhenti. Loop native driver jalan di thread UI, jadi
 * empat-empatnya hidup terus itu murah.
 */
function Melayang({
  durasi,
  aktif,
  turun = 0,
  children,
}: {
  durasi: number;
  aktif: boolean;
  turun?: number;
  children: React.ReactNode;
}) {
  const y = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!aktif) return;
    const naik = (v: number) =>
      Animated.timing(y, {
        toValue: v,
        duration: durasi / 2,
        // Sengaja TETAP sin, bukan token. Ini gerakan ambient yang muter
        // terus, bukan buka-tutup, dan skill-nya sendiri bilang: nilai yang
        // kegunaannya nggak ada di daftar token, jangan dipaksa diganti.
        easing: Easing.inOut(Easing.sin),
        useNativeDriver: true,
      });
    const loop = Animated.loop(Animated.sequence([naik(-13), naik(0)]));
    loop.start();
    return () => loop.stop();
  }, [aktif, durasi, y]);

  // `turun` ditumpuk ke transform, BUKAN ke margin: margin bakal ngubah tinggi
  // kotaknya, dan karena isinya ketengah, teksnya ikut kegeser.
  return (
    <Animated.View style={{ transform: [{ translateY: y }, { translateY: turun }] }}>
      {children}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: KREM },
  isi: { flex: 1, alignItems: 'center', justifyContent: 'center' },

  skip: { position: 'absolute', right: 26, paddingVertical: 6, paddingHorizontal: 2 },
  skipText: {
    fontFamily: FONT.medium,
    fontSize: TEKS.keterangan,
    letterSpacing: TRACKING_KAPITAL,
    color: INK.muted,
    textTransform: 'uppercase',
  },
  skipGaris: { height: 1, marginTop: 4, backgroundColor: INK.muted, opacity: 0.4 },

  bawah: { position: 'absolute', left: 0, right: 0, bottom: 0, alignItems: 'center', gap: 24 },
  // Tinggi 44 = area seret yang enak buat jempol; titiknya sendiri tetap 8.
  titikBaris: { flexDirection: 'row', alignItems: 'center', gap: 7, height: 44, paddingHorizontal: 24 },
  titik: { height: 8, borderRadius: 4 },

  /**
   * Tinggi dikunci 62, sama kayak pil Login/Register di halaman terakhir.
   * Tombol Next cuma 56, dan tanpa ini halaman terakhir jadi 6pt lebih tinggi,
   * jadi titik dan tombolnya keliatan loncat pas pindah ke halaman itu.
   */
  barisTombol: { width: '100%', maxWidth: 390, height: 62 },
  tengah: { justifyContent: 'center' },
  nextWrap: { paddingHorizontal: 62 },
  next: {
    minHeight: 56,
    borderRadius: 999,
    backgroundColor: WARNA.aksenIsi,
    alignItems: 'center',
    justifyContent: 'center',
    boxShadow: '0 12px 26px -12px rgba(32,119,208,.7)',
  },
  // Biru solid + label putih: kebaca jelas sebagai aksi utama. Label gelap di
  // biru pucat (#6f9edb) lolos kontras tapi kelihatan kayak tombol mati.
  nextText: { fontFamily: FONT.semibold, fontSize: TEKS.sub, letterSpacing: 0.3, color: '#ffffff' },

  pilWrap: { paddingHorizontal: 28 },
  pil: {
    height: 62,
    borderRadius: 999,
    backgroundColor: WARNA.aksenIsi,
    flexDirection: 'row',
    boxShadow: '0 12px 22px -6px rgba(120,90,40,.32)',
  },
  pilLogin: { width: '44%', alignItems: 'center', justifyContent: 'center' },
  pilRegister: {
    width: '56%',
    borderRadius: 999,
    backgroundColor: '#ec9a4b',
    alignItems: 'center',
    justifyContent: 'center',
  },
  pilText: { fontFamily: FONT.semibold, fontSize: TEKS.judulKecil, letterSpacing: 0.2, color: '#ffffff' },
  pilTextOren: { color: WARNA.labelDiOren },
});
