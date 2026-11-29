import {
  PlusJakartaSans_400Regular,
  PlusJakartaSans_500Medium,
  PlusJakartaSans_600SemiBold,
  PlusJakartaSans_700Bold,
  PlusJakartaSans_800ExtraBold,
  useFonts,
} from '@expo-google-fonts/plus-jakarta-sans';
import { Asset } from 'expo-asset';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Animated,
  BackHandler,
  Linking,
  PanResponder,
  Platform,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import GantiLayar from './components/GantiLayar';
import PasswordBaru from './components/PasswordBaru';
import { AuthError, bukaLinkReset, loadAuth, useAuth } from './lib/auth';
import { useGerakPelan, durasiGerak } from './lib/gerakPelan';
import { DURASI, GERAK, PEGAS } from './lib/motion';
import { sudahOnboarding, tandaiOnboarding } from './lib/onboarding';
import { syncReminders } from './lib/notify';
import { loadSetelan, useSetelan } from './lib/setelan';
import { openStore, useStore } from './lib/store';
import { hentikanSync, mulaiSync } from './lib/sync';
import { arahGeser, type Nav, type Params, type Screen } from './navigation';
import { PALET, WARNA } from './theme';
import AkunScreen from './screens/AkunScreen';
import CalendarScreen from './screens/CalendarScreen';
import CreateScriptScreen from './screens/CreateScriptScreen';
import DashboardScreen from './screens/DashboardScreen';
import HomeScreen from './screens/HomeScreen';
import LoginScreen, { type Mode as ModeMasuk } from './screens/LoginScreen';
import OnboardingScreen, { AKHIR as SLIDE_AKHIR, ASET_ONBOARDING } from './screens/OnboardingScreen';
import QuestScreen from './screens/QuestScreen';
import RecordScreen from './screens/RecordScreen';

const SCREENS: Record<Screen, (p: { nav: Nav }) => React.ReactNode> = {
  home: HomeScreen,
  calendar: CalendarScreen,
  create: CreateScriptScreen,
  quest: QuestScreen,
  record: RecordScreen,
  akun: AkunScreen,
  dashboard: DashboardScreen,
};

type Entry = { screen: Screen; params: Params };
const HOME: Entry = { screen: 'home', params: {} };

/**
 * Tumpukan layar + arah perpindahan terakhir. Arahnya ditaruh di state yang
 * sama, bukan ditebak dari panjang tumpukan: pindah tab dan swipe-balik dari
 * layar tab dua-duanya nggak ngubah panjangnya, tapi rasanya beda.
 *
 * `maju` = layar yang BARU AJA ditinggal pas back, disimpen biar bisa dibuka
 * lagi lewat swipe dari tepi kanan. Persis tombol maju di browser: keisi cuma
 * sama back, dan dibuang begitu user milih jalan lain (push / pindah tab).
 */
type Tumpuk = { entries: Entry[]; arah: number; maju: Entry[] };
const AWAL: Tumpuk = { entries: [HOME], arah: 0, maju: [] };

/**
 * Identitas satu layar = POSISINYA di tumpukan, bukan nomor urut render.
 *
 * Ini yang bikin swipe-nya mulus: layar tujuan udah ke-mount duluan di belakang
 * pas jari masih nempel, dan waktu geserannya kelar dia tinggal naik jadi layar
 * depan — kuncinya sama, jadi React makai instance yang itu juga. Kalau
 * kuncinya beda, dia bakal di-mount ULANG di detik terakhir, dan itu kelihatan
 * sebagai kedip.
 */
const kunci = (i: number, s: Screen) => `${i}-${s}`;

/** Seberapa jauh layar belakang mundur ke kiri waktu yang depan masih nutupin. */
const PARALLAX = 0.25;
/** Segelap apa layar belakang diredupin pas ketutupan penuh. */
const GELAP = 0.16;

/**
 * Satu layar di tumpukan, plus animasi masuk & geserannya.
 *
 * Arah masuknya ngikutin apa yang terjadi, bukan satu animasi buat semua:
 *   maju (push)   -> masuk dari KANAN, nutupin yang lama.
 *   mundur (back) -> ditarik balik dari kiri, cuma seperempat layar.
 *   pindah tab    -> nggak ada arah, jadi naik-sambil-muncul kayak dulu.
 *
 * Animasi masuk cuma jalan SEKALI pas mount, dan itu cukup: key-nya = posisi di
 * tumpukan, jadi layar yang beda selalu instance yang beda. Layar yang lagi
 * nunggu di belakang (`posisi='bawah'`) nggak animasi masuk sama sekali — dia
 * emang udah di tempatnya, cuma lagi ketutupan.
 */
function Layar({
  arah,
  posisi,
  diam,
  geser,
  geserAktif,
  lebar,
  children,
}: {
  /** 1 = maju, -1 = mundur, 0 = pindah tab (sejajar, nggak ada arah). */
  arah: number;
  posisi: 'atas' | 'bawah';
  /**
   * Lewatin animasi masuk: layar ini muncul karena JARI yang narik, posisinya
   * udah diurus `geser`. Kalau animasi masuknya ikut jalan, dua-duanya
   * dijumlah dan layarnya mulai dari dua kali lebar layar.
   */
  diam: boolean;
  /** Sejauh mana jari udah narik layar depan ke kanan, 0..lebar. */
  geser: Animated.Value;
  /** Lagi ada gesture jalan? Kalau nggak, layar depan nggak baca `geser`. */
  geserAktif: boolean;
  lebar: number;
  children: React.ReactNode;
}) {
  const bawah = posisi === 'bawah';
  // Mulai di 1 = udah "selesai masuk". `masuk` jadi 0 terus, jadi yang nentuin
  // posisi cuma `geser`. Nilai ini nempel di instance-nya: pas geserannya kelar
  // dan `diam` jadi false, animasinya nggak diputer ulang.
  // Pindah tab (arah 0) langsung tampil, kayak UITabBarController: gerakan
  // yang dipencet puluhan kali sehari cuma jadi jeda (remove-animations).
  const anim = useRef(new Animated.Value(bawah || diam || arah === 0 ? 1 : 0)).current;
  const pelan = useGerakPelan();

  useEffect(() => {
    if (bawah || diam) return;
    Animated.timing(anim, {
      toValue: 1,
      // Pindah halaman, geser maupun pudar di tempat, pakai satu angka. Dulu
      // 260 vs 190 tergantung arah, dan bedanya kerasa kayak dua app.
      duration: durasiGerak(pelan, DURASI.sedang),
      easing: GERAK.halus,
      useNativeDriver: true,
    }).start();
    // Sekali pas mount doang. Layar lain = key lain = instance lain, jadi efek
    // ini jalan lagi dengan sendirinya buat layar berikutnya.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /** Titik mulai layar ini waktu dia masuk. */
  const masuk = anim.interpolate({
    inputRange: [0, 1],
    outputRange: [arah === 1 ? lebar : arah === -1 ? -lebar * PARALLAX : 0, 0],
  });

  /**
   * Dua rumus yang KETEMU DI ANGKA YANG SAMA pas serah terima.
   *
   * Layar belakang: -lebar*PARALLAX waktu ketutupan penuh -> 0 waktu geserannya
   * kelar. Pas dia naik jadi layar depan, rumusnya ganti ke `masuk`, yang
   * nilainya juga udah 0 (animasi masuknya emang nggak pernah jalan). Karena
   * dua-duanya 0 di detik pertukaran, nggak ada lompatan satu frame pun — itu
   * bagian yang paling gampang salah di transisi model begini.
   */
  const x = bawah
    ? geser.interpolate({
        inputRange: [0, lebar],
        outputRange: [-lebar * PARALLAX, 0],
        extrapolate: 'clamp',
      })
    : geserAktif
      ? Animated.add(masuk, geser)
      : masuk;

  return (
    <Animated.View
      style={[
        StyleSheet.absoluteFill,
        // Layar depan dikasih bayangan di sisi kiri — itu yang bikin kebaca
        // sebagai lembaran yang numpuk, bukan dua gambar yang tukeran.
        bawah
          ? null
          : {
              // Latar wajib ada: tanpa itu iOS ngitung bayangan dari alpha isi
              // tiap frame (offscreen render) — mahal di tiap geser.
              backgroundColor: PALET.bg,
              shadowColor: '#000',
              shadowOpacity: 0.18,
              shadowRadius: 12,
              shadowOffset: { width: -4, height: 0 },
            },
        {
          // Yang GESER nggak usah dipudarin — kartu padat yang jalan itu yang
          // bikin kerasa benda. Yang memudar cuma perpindahan tab.
          opacity: bawah || arah !== 0 ? 1 : anim,
          transform: [
            { translateX: x },
            {
              translateY:
                arah || bawah
                  ? 0
                  : anim.interpolate({ inputRange: [0, 1], outputRange: [10, 0] }),
            },
          ],
        },
      ]}
    >
      {children}
      {/* Bayangan layar yang nutupin, ikut ilang seiring jari narik. */}
      {bawah ? (
        <Animated.View
          pointerEvents="none"
          style={[
            StyleSheet.absoluteFill,
            {
              backgroundColor: '#000',
              opacity: geser.interpolate({
                inputRange: [0, lebar],
                outputRange: [GELAP, 0],
                extrapolate: 'clamp',
              }),
            },
          ]}
        />
      ) : null}
    </Animated.View>
  );
}

function Splash() {
  return (
    // Warna sama persis dengan splash native (app.json) — serah terimanya nggak kedip.
    <View style={{ flex: 1, backgroundColor: PALET.bg, alignItems: 'center', justifyContent: 'center' }}>
      <ActivityIndicator color={WARNA.aksen} />
    </View>
  );
}

export default function App() {
  const [loaded] = useFonts({
    PlusJakartaSans_400Regular,
    PlusJakartaSans_500Medium,
    PlusJakartaSans_600SemiBold,
    PlusJakartaSans_700Bold,
    PlusJakartaSans_800ExtraBold,
  });

  const auth = useAuth();
  const setelan = useSetelan();
  const pelan = useGerakPelan();
  /**
   * Pintu sebelum masuk: onboarding atau layar masuk. `null` = tanda
   * onboarding-nya belum kebaca dari disk, dan selama itu layar tetap splash.
   * Tanpa nunggu, user lama bakal lihat onboarding kedip sekejap sebelum
   * dilempar ke layar masuk.
   */
  const [pintu, setPintu] = useState<
    { layar: 'onboarding'; slide: number } | { layar: 'masuk'; mode: ModeMasuk } | null
  >(null);
  useEffect(() => {
    sudahOnboarding().then(async (udah) => {
      if (!udah) {
        // User baru: gambar onboarding dimuat dulu selagi splash, biar nggak
        // ada slide kosong pas digeser. Dibatesin 5 detik — jaringan lemot
        // nggak boleh bikin app nyangkut di splash; sisanya nyusul sendiri.
        await Promise.race([
          Asset.loadAsync(ASET_ONBOARDING).catch(() => {}),
          new Promise((r) => setTimeout(r, 5000)),
        ]);
      }
      setPintu(udah ? { layar: 'masuk', mode: 'masuk' } : { layar: 'onboarding', slide: 0 });
    });
  }, []);
  const { ready: storeReady, scripts } = useStore();
  const pintuTerakhir = useRef('splash');
  const [{ entries: stack, arah, maju: antre }, setStack] = useState<Tumpuk>(AWAL);
  const { width } = useWindowDimensions();

  /**
   * Posisi layar depan, 0..lebar. Dibaca layar depan DAN layar belakang.
   *
   * Satu nilai buat dua arah, dan itu bukan penghematan — dua arahnya emang
   * cermin persis. Balik: mulai 0, ditarik ke lebar. Maju: mulai di lebar
   * (layar tujuan masih di luar kanan), ditarik ke 0. Rumus di `Layar` nggak
   * usah tau yang mana.
   */
  const geser = useRef(new Animated.Value(0)).current;
  const [menggeser, setMenggeser] = useState<'balik' | 'maju' | null>(null);
  /** Arah yang lagi jalan, versi sinkron — callback PanResponder nggak bisa
   *  nunggu state ke-render. */
  const sedang = useRef<'balik' | 'maju' | null>(null);

  useEffect(() => {
    loadAuth();
    loadSetelan();
    // Link reset password dari email. Dua jalan masuk: app ketutup terus
    // kebuka GARA-GARA link-nya (initial URL), atau app udah kebuka (event).
    // Ditunggu sampai sesi lama kebaca, biar sesi dari link nggak ketimpa.
    const urus = (url?: string | null) => {
      if (!url) return;
      loadAuth().then(() =>
        bukaLinkReset(url).catch((e) =>
          Alert.alert('Reset password gagal', e instanceof AuthError ? e.message : 'Coba minta link baru.'),
        ),
      );
    };
    Linking.getInitialURL().then(urus);
    const dengar = Linking.addEventListener('url', ({ url }) => urus(url));
    return () => dengar.remove();
  }, []);

  // Store selalu ngikut siapa yang login; logout ngosongin tanpa hapus disk.
  // Sinkron baru nyala SETELAH store kebuka — dia butuh script yang udah ada
  // di HP buat tau apa yang perlu dinaikin.
  useEffect(() => {
    if (!auth.ready) return;
    let batal = false;
    openStore(auth.user?.id ?? null).then(() => {
      if (!batal) mulaiSync(auth.user);
    });
    setStack(AWAL);
    return () => {
      batal = true;
      hentikanSync();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- ganti user = ganti id
  }, [auth.ready, auth.user?.id]);

  // Pengingat dipasang ulang tiap jadwal berubah. Sengaja nggak nunggu:
  // izin notif ditanya di sini, sekali, bukan bikin layar khusus.
  useEffect(() => {
    if (!auth.user || !storeReady) return;
    syncReminders(scripts).catch(() => {});
  }, [auth.user, storeReady, scripts, setelan]);

  // Tamu yang mencet "Daftar" di layar Akun: keluar, lalu langsung ke borang
  // Daftar — bukan ke layar Masuk yang bikin dia nyari tombolnya lagi.
  useEffect(() => {
    if (!auth.user && auth.keDaftar) setPintu({ layar: 'masuk', mode: 'daftar' });
  }, [auth.user, auth.keDaftar]);

  const actions = useMemo(
    () => ({
      push: (screen: Screen, params: Params = {}) =>
        setStack((p) => ({ entries: [...p.entries, { screen, params }], arah: 1, maju: [] })),
      back: () =>
        setStack((p) =>
          p.entries.length > 1
            ? {
                entries: p.entries.slice(0, -1),
                arah: -1,
                maju: [...p.maju, p.entries[p.entries.length - 1]],
              }
            : p,
        ),
      select: (screen: Screen, params: Params = {}) =>
        setStack({ entries: [{ screen, params }], arah: 0, maju: [] }),
    }),
    [],
  );

  // Jalan pintas screenshot/uji tampilan. Cuma ada di DEV — lihat lib/devJalan.ts.
  useEffect(() => {
    if (!__DEV__) return;
    const { jalanDev } = require('./lib/devJalan') as typeof import('./lib/devJalan');
    const aksi = { pintu: setPintu, select: actions.select, push: actions.push };
    const sub = Linking.addEventListener('url', ({ url }) => {
      jalanDev(url, aksi).catch((e) => console.warn('dev', e));
    });
    // Simulator tanpa jendela nggak bisa mencet dialog "Open in Affili?", jadi
    // perintahnya juga bisa diambil dari server kecil di Mac (port 8099).
    const t = setInterval(() => {
      fetch('http://localhost:8099/cmd')
        .then((r) => (r.status === 200 ? r.text() : ''))
        .then((cmd) => (cmd ? jalanDev(`affili://dev/${cmd}`, aksi) : false))
        .catch(() => {});
    }, 500);
    return () => {
      sub.remove();
      clearInterval(t);
    };
  }, [actions]);

  /** Balik ke Home dari layar tab: tumpukannya nggak berubah panjang, tapi ini
   *  MUNDUR — makanya nggak lewat `select` yang arahnya nol. */
  const keHome = useMemo(
    () => () =>
      setStack((p) => ({
        entries: [HOME],
        arah: -1,
        maju: [...p.maju, p.entries[p.entries.length - 1]],
      })),
    [],
  );

  /** Buka lagi layar yang tadi ditinggal. Ditumpuk DI ATAS yang sekarang, jadi
   *  swipe-balik dari situ balik lagi ke sini — bolak-balik nyambung. */
  const majuLagi = useMemo(
    () => () =>
      setStack((p) =>
        p.maju.length
          ? {
              entries: [...p.entries, p.maju[p.maju.length - 1]],
              arah: 1,
              maju: p.maju.slice(0, -1),
            }
          : p,
      ),
    [],
  );

  const top = stack[stack.length - 1];

  /**
   * Tombol back Android = swipe-balik, aturannya HARUS sama.
   *
   * Dulu di sini cuma `stack.length === 1 -> return false`, jadi back dari layar
   * tab (Calendar/Quest/Create yang dibuka lewat tab bar) langsung nutup app —
   * padahal swipe-balik dari layar yang sama persis balik ke Home. Dua gestur
   * "mundur", dua hasil beda, dan yang satu keluar dari app tanpa peringatan.
   *
   * `false` cuma dibalikin dari Home paling dasar, tempat keluar app emang
   * jawaban yang bener.
   */
  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (stack.length > 1) {
        actions.back();
        return true;
      }
      if (top.screen === 'home') return false;
      keHome();
      return true;
    });
    return () => sub.remove();
  }, [stack.length, actions, top.screen, keHome]);

  /**
   * Arti swipe balik di layar ini — aturannya sama persis sama tombol back di
   * tiap layar: mundur di stack kalau ada isinya, kalau nggak balik ke Home.
   *
   * Tanpa cabang kedua itu swipe-nya mati di separuh app: pindah tab pakai
   * `select` yang GANTI stack, jadi Calendar/Create/Quest yang dibuka lewat tab
   * kedalamannya tetap 1. Dua yang nggak dikasih: Home (nggak ada tujuannya)
   * dan kamera (swipe kiri/kanan di situ udah dipakai pindah script).
   */
  const geserBalik =
    top.screen === 'record' || (top.screen === 'home' && stack.length === 1)
      ? undefined
      : stack.length > 1
        ? actions.back
        : keHome;

  /** Swipe dari tepi kanan cuma hidup kalau emang ada yang tadi ditinggal. */
  const bisaMaju = antre.length > 0 && top.screen !== 'record';

  // PanResponder dibikin sekali; yang berubah tiap render dibaca lewat ref biar
  // dia nggak megang nilai dari render pertama.
  const kini = useRef({ geserBalik, bisaMaju, width, pelan: false });
  kini.current = { geserBalik, bisaMaju, width, pelan };

  /** Posisi `geser` waktu jari mulai nempel — 0/lebar, atau di tengah jalan
   *  kalau jarinya nangkep layar yang lagi meluncur. */
  const basis = useRef(0);
  /** Ada animasi lepas yang lagi jalan? Kalau iya, jari baru NERUSIN, bukan reset. */
  const lagiJalan = useRef(false);

  const navGeser = useMemo(() => {
    /**
     * Lepas jari = pegas yang mulai dari KECEPATAN jari (apple-design: velocity
     * handoff). Dulu durasi tetap 250ms: dilepas di 90% malah merayap, dilempar
     * kencang tiba-tiba ngerem. Pegasnya critically damped + clamp — halaman
     * penuh nggak boleh mantul lewat tepi, nanti kelihatan celah.
     *
     * `finished` dicek: animasi yang disela jari baru nggak boleh tetap
     * navigasi di belakang layar.
     */
    const lepas = (toValue: number, vx: number, selesai: () => void) => {
      lagiJalan.current = true;
      const a = kini.current.pelan
        ? Animated.timing(geser, { toValue, duration: 0, useNativeDriver: true })
        : Animated.spring(geser, {
            toValue,
            // vx = px/ms, pegas RN ngitung per detik.
            velocity: vx * 1000,
            ...PEGAS,
            overshootClamping: true,
            restDisplacementThreshold: 0.5,
            restSpeedThreshold: 5,
            useNativeDriver: true,
          });
      a.start(({ finished }) => {
        lagiJalan.current = false;
        if (finished) selesai();
      });
    };
    const beres = () => {
      sedang.current = null;
      setMenggeser(null);
    };
    /** Balikin `geser` ke titik awal arah yang lagi jalan, lalu lepas. */
    const batal = (ke: 'balik' | 'maju' | null, vx = 0) =>
      lepas(ke === 'maju' ? kini.current.width : 0, vx, beres);

    return PanResponder.create({
      // CAPTURE, bukan yang biasa: tiap layar isinya ScrollView, dan begitu
      // ScrollView jadi responder induknya nggak pernah ditanya lagi. Fase
      // capture ditanya DULUAN, jadi cuma di sini gesture-nya kebagian.
      onMoveShouldSetPanResponderCapture: (_e, g) => {
        const { geserBalik: b, bisaMaju: m, width: w } = kini.current;
        const ke = arahGeser(g, w, !!b, m);
        // Arahnya DICATAT DI SINI, bukan di grant: di grant `dx` udah di-nol-in
        // RN, jadi tandanya nggak bisa dipercaya lagi. Return true = view ini
        // yang jadi responder, jadi yang kecatat pasti geseran yang kepakai.
        if (ke) sedang.current = ke;
        return !!ke;
      },
      // Udah kepegang jangan dilepas ke ScrollView di tengah geseran.
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: () => {
        const ke = sedang.current;
        if (lagiJalan.current) {
          // Jari nangkep layar yang masih meluncur: lanjut dari posisi yang
          // kelihatan, bukan loncat balik ke tepi.
          geser.stopAnimation((v) => (basis.current = v));
        } else {
          // DISETEL DI SINI, bukan pas geseran kelar. Pas kelar, `geser` masih
          // nyangkut di ujung — dan yang baca dia (layar belakang) udah nggak
          // ada. Kalau disetel di situ, ada satu frame di mana layar belakang
          // balik ke posisi mundurnya dulu.
          basis.current = ke === 'balik' ? 0 : kini.current.width;
          geser.setValue(basis.current);
        }
        setMenggeser(ke);
      },
      onPanResponderMove: (_e, g) => {
        const w = kini.current.width;
        geser.setValue(Math.min(w, Math.max(0, basis.current + g.dx)));
      },
      onPanResponderRelease: (_e, g) => {
        const { width: w, geserBalik: back } = kini.current;
        const ke = sedang.current;
        const kini_ = Math.min(w, Math.max(0, basis.current + g.dx));
        // Diproyeksikan ke mana layarnya berhenti kalau dibiarin meluncur
        // (decay 0.99/ms, sama kayak lib/swipe.ts). Lempar cepat ngitung,
        // dan tarik jauh-lalu-lempar-balik = batal — arah lemparan yang menang.
        const proyeksi = kini_ + (g.vx * 0.99) / (1 - 0.99);
        const jadi = ke === 'balik' ? proyeksi > w / 2 : proyeksi < w / 2;
        if (!jadi) return batal(ke, g.vx);
        lepas(ke === 'balik' ? w : 0, g.vx, () => {
          if (ke === 'balik') back?.();
          else majuLagi();
          beres();
        });
      },
      // Gesture direbut sistem (notif, panggilan) — jangan ditinggal separo jalan.
      onPanResponderTerminate: () => batal(sedang.current),
    });
  }, [geser, majuLagi]);

  /**
   * Tombol back = swipe-back yang dijalanin sendiri. Dulu cuma pop tumpukan:
   * layar atas lenyap dalam satu frame, padahal masuknya geser dari kanan
   * (choreograph: keluar harus cermin masuk). Pakai dua lapis yang sama persis
   * kayak gesture, jadi serah terimanya juga sama mulusnya.
   */
  const backHalus = useMemo(
    () => () => {
      const b = kini.current.geserBalik;
      // Kamera nggak punya swipe-back (geserBalik kosong); Kurangi Gerakan
      // atau lagi ada geseran jalan = pindah langsung.
      if (!b || kini.current.pelan || sedang.current) return (b ?? actions.back)();
      sedang.current = 'balik';
      lagiJalan.current = true;
      basis.current = 0;
      geser.setValue(0);
      setMenggeser('balik');
      Animated.timing(geser, {
        toValue: kini.current.width,
        duration: DURASI.sedang,
        easing: GERAK.halus,
        useNativeDriver: true,
      }).start(({ finished }) => {
        lagiJalan.current = false;
        if (!finished) return;
        b();
        sedang.current = null;
        setMenggeser(null);
      });
    },
    [geser, actions],
  );

  /**
   * Pintu yang lagi kebuka. Semua cabang dulu `return` sendiri-sendiri dan
   * ganti layarnya mendadak; sekarang lewat GantiLayar biar ada transisinya.
   */
  let pintuKunci: string;
  let isiPintu: React.ReactNode = null;
  if (!loaded || !auth.ready || (!auth.user && !pintu)) {
    pintuKunci = 'splash';
    isiPintu = <Splash />;
  } else if (auth.user && !storeReady && !pintuTerakhir.current.startsWith('masuk')) {
    // Buka app dengan sesi tersimpan: splash sampai laci script kebuka.
    pintuKunci = 'splash';
    isiPintu = <Splash />;
  } else if (!auth.user || !storeReady) {
    // `!storeReady` di sini = baru aja berhasil masuk: layar Masuk DITAHAN
    // (kunci sama = instansi sama) sampai laci kebuka, lalu pudar sekali ke
    // Home. Dulu: pudar ke splash, terus potong keras ke Home.
    if (pintu?.layar === 'onboarding') {
      pintuKunci = `onb-${pintu.slide}`;
      isiPintu = (
        <OnboardingScreen
          mulai={pintu.slide}
          onMasuk={(mode) => {
            tandaiOnboarding();
            setPintu({ layar: 'masuk', mode });
          }}
        />
      );
    } else {
      const mode = pintu?.layar === 'masuk' ? pintu.mode : 'masuk';
      pintuKunci = `masuk-${mode}`;
      isiPintu = (
        <LoginScreen mode={mode} onKembali={() => setPintu({ layar: 'onboarding', slide: SLIDE_AKHIR })} />
      );
    }
  } else {
    pintuKunci = 'app';
  }
  // Onboarding -> Masuk = maju (geser kayak push), baliknya mundur, sisanya pudar.
  const jenis = (k: string) => (k.startsWith('onb') ? 'onb' : k.startsWith('masuk') ? 'masuk' : k);
  const dari = jenis(pintuTerakhir.current);
  const tuju = jenis(pintuKunci);
  const arahPintu: -1 | 0 | 1 = dari === 'onb' && tuju === 'masuk' ? 1 : dari === 'masuk' && tuju === 'onb' ? -1 : 0;
  // Dicatat SETELAH commit, bukan di tengah render: render yang diulang
  // (StrictMode, concurrent) nggak boleh ngilangin arahnya.
  useEffect(() => {
    pintuTerakhir.current = pintuKunci;
  });

  /**
   * Dua lapis selama jari nempel — biar yang kelihatan waktu digeser itu
   * halaman tujuannya, bukan latar kosong. Siapa yang di depan tergantung arah:
   *
   *   balik -> yang di belakang TUJUANNYA (layar bawahnya, atau Home dari tab),
   *            yang di depan layar sekarang, dan dia yang digeser ke kanan.
   *   maju  -> yang di belakang layar SEKARANG, yang di depan layar yang tadi
   *            ditinggal, masuk lagi dari luar kanan.
   */
  const majuKe = pintuKunci === 'app' && menggeser === 'maju' ? antre[antre.length - 1] : null;
  const bawah = majuKe
    ? top
    : menggeser === 'balik' && geserBalik
      ? stack.length > 1
        ? stack[stack.length - 2]
        : HOME
      : null;
  // Home selalu duduk di posisi 0, jadi tujuan dari layar tab indeksnya 0.
  const bawahIdx = majuKe ? stack.length - 1 : stack.length > 1 ? stack.length - 2 : 0;
  // Layar maju di-key di posisi yang bakal DIA TEMPATI habis geserannya kelar,
  // jadi kuncinya nggak berubah pas dia resmi masuk tumpukan.
  const depan = majuKe ?? top;
  const depanIdx = majuKe ? stack.length : stack.length - 1;

  // SATU array ber-key: itu syarat React makai lagi instance layar belakang pas
  // dia naik jadi layar depan. Ditulis sebagai dua slot JSX terpisah, instance
  // itu bakal dibuang dan di-mount ulang di detik terakhir.
  const lapisan = [
    ...(bawah ? [{ key: kunci(bawahIdx, bawah.screen), entry: bawah, posisi: 'bawah' as const }] : []),
    { key: kunci(depanIdx, depan.screen), entry: depan, posisi: 'atas' as const },
  ];

  if (pintuKunci === 'app') {
    isiPintu = (
      <View style={{ flex: 1 }} {...navGeser.panHandlers}>
        {lapisan.map(({ key, entry, posisi }) => {
          const Comp = SCREENS[entry.screen];
          const dalam = posisi === 'bawah' ? bawahIdx > 0 : depanIdx > 0;
          return (
            <Layar
              key={key}
              arah={arah}
              posisi={posisi}
              diam={posisi === 'atas' && !!majuKe}
              geser={geser}
              geserAktif={!!menggeser}
              lebar={width}
            >
              <Comp nav={{ ...actions, back: backHalus, canBack: dalam, params: entry.params }} />
            </Layar>
          );
        })}
      </View>
    );
  }

  return (
    <SafeAreaProvider style={{ backgroundColor: PALET.bg }}>
      <StatusBar style={pintuKunci === 'app' && top.screen === 'record' ? 'light' : 'dark'} />
      <GantiLayar
        kunci={pintuKunci}
        arah={arahPintu}
        latar={PALET.bg}
        // Layar app yang ditinggal keluar-akun baca user yang udah null.
        buangLama={(k) => k === 'app'}
      >
        {isiPintu}
      </GantiLayar>
      {auth.user && auth.pulih ? <PasswordBaru /> : null}
    </SafeAreaProvider>
  );
}
