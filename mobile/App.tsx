import {
  PlusJakartaSans_400Regular,
  PlusJakartaSans_500Medium,
  PlusJakartaSans_600SemiBold,
  PlusJakartaSans_700Bold,
  PlusJakartaSans_800ExtraBold,
  useFonts,
} from '@expo-google-fonts/plus-jakarta-sans';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, BackHandler, Platform, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { loadAuth, useAuth } from './lib/auth';
import { syncReminders } from './lib/notify';
import { openStore, useStore } from './lib/store';
import type { Nav, Params, Screen } from './navigation';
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
  const [stack, setStack] = useState<Entry[]>([HOME]);

  useEffect(() => {
    loadAuth();
  }, []);

  // Store selalu ngikut siapa yang login; logout ngosongin tanpa hapus disk.
  useEffect(() => {
    if (!auth.ready) return;
    openStore(auth.user?.id ?? null);
    setStack([HOME]);
  }, [auth.ready, auth.user?.id]);

  // Pengingat dipasang ulang tiap jadwal berubah. Sengaja nggak nunggu:
  // izin notif ditanya di sini, sekali, bukan bikin layar khusus.
  useEffect(() => {
    if (!auth.user || !storeReady) return;
    syncReminders(scripts).catch(() => {});
  }, [auth.user, storeReady, scripts]);

  const actions = useMemo(
    () => ({
      push: (screen: Screen, params: Params = {}) => setStack((p) => [...p, { screen, params }]),
      back: () => setStack((p) => (p.length > 1 ? p.slice(0, -1) : p)),
      select: (screen: Screen, params: Params = {}) => setStack([{ screen, params }]),
    }),
    [],
  );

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

  const top = stack[stack.length - 1];
  const Current = SCREENS[top.screen];
  const nav: Nav = { ...actions, canBack: stack.length > 1, params: top.params };

  return (
    <SafeAreaProvider>
      <StatusBar style={top.screen === 'record' ? 'light' : 'dark'} />
      {/* key = posisi di stack: layar sama di level beda tetap punya state sendiri */}
      <Current key={`${stack.length}-${top.screen}`} nav={nav} />
    </SafeAreaProvider>
  );
}
