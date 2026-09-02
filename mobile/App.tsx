import {
  PlusJakartaSans_400Regular,
  PlusJakartaSans_500Medium,
  PlusJakartaSans_600SemiBold,
  PlusJakartaSans_700Bold,
  PlusJakartaSans_800ExtraBold,
  useFonts,
} from '@expo-google-fonts/plus-jakarta-sans';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  BackHandler,
  Easing,
  PanResponder,
  Platform,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { loadAuth, useAuth } from './lib/auth';
import { syncReminders } from './lib/notify';
import { openStore, useStore } from './lib/store';
import { swipeBack, type Nav, type Params, type Screen } from './navigation';
import { PALET } from './theme';
import CalendarScreen from './screens/CalendarScreen';
import CreateScriptScreen from './screens/CreateScriptScreen';
import HomeScreen from './screens/HomeScreen';
import LoginScreen from './screens/LoginScreen';
import QuestScreen from './screens/QuestScreen';
import RecordScreen from './screens/RecordScreen';

const SCREENS: Record<Screen, (p: { nav: Nav }) => React.ReactNode> = {
  home: HomeScreen,
  calendar: CalendarScreen,
  create: CreateScriptScreen,
  quest: QuestScreen,
  record: RecordScreen,
};

type Entry = { screen: Screen; params: Params };
const HOME: Entry = { screen: 'home', params: {} };

/**
 * Tumpukan layar + arah perpindahan terakhir. Arahnya ditaruh di state yang
 * sama, bukan ditebak dari panjang tumpukan: pindah tab dan swipe-balik dari
 * layar tab dua-duanya nggak ngubah panjangnya, tapi rasanya beda.
 */
type Tumpuk = { entries: Entry[]; arah: number };
const AWAL: Tumpuk = { entries: [HOME], arah: 0 };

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
  geser,
  geserAktif,
  lebar,
  children,
}: {
  /** 1 = maju, -1 = mundur, 0 = pindah tab (sejajar, nggak ada arah). */
  arah: number;
  posisi: 'atas' | 'bawah';
  /** Sejauh mana jari udah narik layar depan ke kanan, 0..lebar. */
  geser: Animated.Value;
  /** Lagi ada gesture jalan? Kalau nggak, layar depan nggak baca `geser`. */
  geserAktif: boolean;
  lebar: number;
  children: React.ReactNode;
}) {
  const bawah = posisi === 'bawah';
  const anim = useRef(new Animated.Value(bawah ? 1 : 0)).current;

  useEffect(() => {
    if (bawah) return;
    Animated.timing(anim, {
      toValue: 1,
      // Geseran selebar layar butuh waktu lebih dari sekadar memudar di tempat;
      // 190 bikin kayak kedip, lebih dari 260 mulai kerasa lelet.
      duration: arah ? 260 : 190,
      easing: Easing.out(Easing.cubic),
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
    <View style={{ flex: 1, backgroundColor: '#f4f1ea', alignItems: 'center', justifyContent: 'center' }}>
      <ActivityIndicator color="#3b8ee0" />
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
  const { ready: storeReady, scripts } = useStore();
  const [{ entries: stack, arah }, setStack] = useState<Tumpuk>(AWAL);
  const { width } = useWindowDimensions();

  /** Posisi jari selama swipe balik. Dibaca layar depan DAN layar belakang. */
  const geser = useRef(new Animated.Value(0)).current;
  const [menggeser, setMenggeser] = useState(false);

  useEffect(() => {
    loadAuth();
  }, []);

  // Store selalu ngikut siapa yang login; logout ngosongin tanpa hapus disk.
  useEffect(() => {
    if (!auth.ready) return;
    openStore(auth.user?.id ?? null);
    setStack(AWAL);
  }, [auth.ready, auth.user?.id]);

  // Pengingat dipasang ulang tiap jadwal berubah. Sengaja nggak nunggu:
  // izin notif ditanya di sini, sekali, bukan bikin layar khusus.
  useEffect(() => {
    if (!auth.user || !storeReady) return;
    syncReminders(scripts).catch(() => {});
  }, [auth.user, storeReady, scripts]);

  const actions = useMemo(
    () => ({
      push: (screen: Screen, params: Params = {}) =>
        setStack((p) => ({ entries: [...p.entries, { screen, params }], arah: 1 })),
      back: () =>
        setStack((p) => (p.entries.length > 1 ? { entries: p.entries.slice(0, -1), arah: -1 } : p)),
      select: (screen: Screen, params: Params = {}) =>
        setStack({ entries: [{ screen, params }], arah: 0 }),
    }),
    [],
  );

  /** Balik ke Home dari layar tab: tumpukannya nggak berubah panjang, tapi ini
   *  MUNDUR — makanya nggak lewat `select` yang arahnya nol. */
  const keHome = useMemo(() => () => setStack({ entries: [HOME], arah: -1 }), []);

  // Tombol back Android harus mundur di stack, bukan nutup app.
  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (stack.length === 1) return false;
      actions.back();
      return true;
    });
    return () => sub.remove();
  }, [stack.length, actions]);

  const top = stack[stack.length - 1];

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

  // PanResponder dibikin sekali; yang berubah tiap render dibaca lewat ref biar
  // dia nggak megang nilai dari render pertama.
  const kini = useRef({ geserBalik, width });
  kini.current = { geserBalik, width };

  const balik = useMemo(
    () =>
      PanResponder.create({
        // CAPTURE, bukan yang biasa: tiap layar isinya ScrollView, dan begitu
        // ScrollView jadi responder induknya nggak pernah ditanya lagi. Fase
        // capture ditanya DULUAN, jadi cuma di sini gesture-nya kebagian.
        onMoveShouldSetPanResponderCapture: (_e, g) => !!kini.current.geserBalik && swipeBack(g),
        // Udah kepegang jangan dilepas ke ScrollView di tengah geseran.
        onPanResponderTerminationRequest: () => false,
        onPanResponderGrant: () => {
          // DIRESET DI SINI, bukan pas geseran kelar. Pas kelar, `geser` masih
          // nyangkut di angka lebar layar — dan yang baca dia (layar belakang)
          // udah nggak ada, jadi nggak ada ruginya. Kalau direset di situ, ada
          // satu frame di mana layar belakang balik ke posisi mundurnya dulu.
          geser.setValue(0);
          setMenggeser(true);
        },
        onPanResponderMove: (_e, g) => geser.setValue(Math.max(0, g.dx)),
        onPanResponderRelease: (_e, g) => {
          const { width: w, geserBalik: back } = kini.current;
          // Lempar cepat juga ngitung — nunggu jarak penuh bikin gesture kerasa
          // berat, dan itu persis keluhan "mobilitasnya kureng".
          const jadi = g.dx > w * 0.3 || g.vx > 0.5;
          Animated.timing(geser, {
            toValue: jadi ? w : 0,
            duration: jadi ? 220 : 180,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: true,
          }).start(() => {
            if (jadi) back?.();
            setMenggeser(false);
          });
        },
        // Gesture direbut sistem (notif, panggilan) — jangan ditinggal separo jalan.
        onPanResponderTerminate: () =>
          Animated.timing(geser, {
            toValue: 0,
            duration: 180,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: true,
          }).start(() => setMenggeser(false)),
      }),
    [geser],
  );

  if (!loaded || !auth.ready) {
    return (
      <SafeAreaProvider>
        <StatusBar style="dark" />
        <Splash />
      </SafeAreaProvider>
    );
  }

  if (!auth.user) {
    return (
      <SafeAreaProvider>
        <StatusBar style="dark" />
        <LoginScreen />
      </SafeAreaProvider>
    );
  }

  if (!storeReady) {
    return (
      <SafeAreaProvider>
        <StatusBar style="dark" />
        <Splash />
      </SafeAreaProvider>
    );
  }

  /**
   * Layar tujuan swipe, di-mount di BELAKANG selama jari masih nempel — biar
   * yang kelihatan waktu digeser itu halaman tujuannya, bukan latar kosong.
   * Dari layar tab tujuannya Home, dan Home selalu duduk di posisi 0.
   */
  const bawah = menggeser && geserBalik ? (stack.length > 1 ? stack[stack.length - 2] : HOME) : null;
  const bawahIdx = stack.length > 1 ? stack.length - 2 : 0;

  // SATU array ber-key: itu syarat React makai lagi instance layar belakang pas
  // dia naik jadi layar depan. Ditulis sebagai dua slot JSX terpisah, instance
  // itu bakal dibuang dan di-mount ulang di detik terakhir.
  const lapisan = [
    ...(bawah ? [{ key: kunci(bawahIdx, bawah.screen), entry: bawah, posisi: 'bawah' as const }] : []),
    { key: kunci(stack.length - 1, top.screen), entry: top, posisi: 'atas' as const },
  ];

  return (
    // Latar dikasih warna biar sela sepiksel pun nggak kebaca sebagai lubang.
    <SafeAreaProvider style={{ backgroundColor: PALET.bg }}>
      <StatusBar style={top.screen === 'record' ? 'light' : 'dark'} />
      <View style={{ flex: 1 }} {...balik.panHandlers}>
        {lapisan.map(({ key, entry, posisi }) => {
          const Comp = SCREENS[entry.screen];
          const dalam = posisi === 'bawah' ? bawahIdx > 0 : stack.length > 1;
          return (
            <Layar
              key={key}
              arah={arah}
              posisi={posisi}
              geser={geser}
              geserAktif={menggeser}
              lebar={width}
            >
              <Comp nav={{ ...actions, canBack: dalam, params: entry.params }} />
            </Layar>
          );
        })}
      </View>
    </SafeAreaProvider>
  );
}
