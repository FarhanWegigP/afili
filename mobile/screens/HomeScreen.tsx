import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import TabBar from '../components/TabBar';
import { SearchIcon } from '../components/icons';
import { signOut, useAuth } from '../lib/auth';
import { greeting, todayISO, toISO, WEEKDAYS, weekOf } from '../lib/date';
import { countsByDate, questPct, stats, useStore } from '../lib/store';
import type { Nav } from '../navigation';
import { DIAG, FONT, GUTTER, RADIUS, S, tabBarClearance } from '../theme';

/** Tinggi kartu PRO PLAN; dipakai juga buat lineHeight teksnya. */
const PRO_H = 84;

const PLAIN = { bg: '#ffffff', border: '#efe9dd', shadow: '0 5px 14px -6px rgba(90,80,60,.18)' };
const TODAY_STYLE = {
  bg: '#eef6f8',
  border: '#9fc6d2',
  shadow: '0 6px 16px -6px rgba(63,131,160,.35)',
};

export default function HomeScreen({ nav }: { nav: Nav }) {
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const { scripts } = useStore();
  const today = todayISO();
  const counts = countsByDate(scripts);
  const { dibuat, direkam } = stats(scripts);

  const pct = questPct(scripts);
  const terakhir = scripts[0];

  return (
    <View style={styles.screen}>
      <ScrollView
        contentContainerStyle={{ paddingTop: insets.top, paddingBottom: tabBarClearance(insets.bottom) }}
        showsVerticalScrollIndicator={false}
      >
        {/* Header */}
        <View style={styles.header}>
          <Pressable
            style={styles.avatarRing}
            onPress={() =>
              Alert.alert(user?.name ?? 'Akun', user?.email ?? '', [
                { text: 'Tutup', style: 'cancel' },
                { text: 'Keluar', style: 'destructive', onPress: () => signOut() },
              ])
            }
          >
            <View style={styles.avatar}>
              <Text style={styles.avatarText}>
                {(user?.name ?? 'K').trim().charAt(0).toUpperCase()}
              </Text>
            </View>
          </Pressable>
          <View style={styles.greeting}>
            <Text style={styles.hello} numberOfLines={1}>
              {greeting()}, {user?.name ?? 'Kreator'}
            </Text>
            <Text style={styles.helloSub} numberOfLines={1}>
              {dibuat ? `${dibuat} script kebuat, ${direkam} udah direkam` : 'yuk bikin script pertamamu'}
            </Text>
          </View>
          <Pressable style={styles.searchBtn} onPress={() => nav.push('create')}>
            <SearchIcon size={23} color="#2a2a2a" />
          </Pressable>
        </View>

        {/* Hero */}
        <LinearGradient {...DIAG} colors={['#4a90ac', '#37768f']} style={styles.hero}>
          <Image
            source={require('../assets/mascots/hero-char.webp')}
            style={styles.heroChar}
            contentFit="contain"
            contentPosition="bottom"
          />
          <Text style={styles.heroTitle}>Let’s go{'\n'}Scripting!</Text>
          <Pressable style={styles.heroSearch} onPress={() => nav.push('create')}>
            <SearchIcon size={18} color="#dbe8ed" />
            <Text style={styles.heroSearchText} numberOfLines={1}>
              {terakhir ? terakhir.produk : 'Bikin script baru'}
            </Text>
          </Pressable>
        </LinearGradient>

        {/* Schedule — minggu berjalan, angka dari script yang tersimpan */}
        <Text style={styles.sectionTitle}>Your Schedule</Text>
        <View style={styles.daysRow}>
          {weekOf(new Date()).map((d, i) => {
            const iso = toISO(d);
            const isToday = iso === today;
            const n = counts[iso] ?? 0;
            const look = isToday ? TODAY_STYLE : PLAIN;
            return (
              <Pressable
                key={iso}
                onPress={() => nav.select('calendar', { date: iso })}
                style={[
                  styles.day,
                  { backgroundColor: look.bg, borderColor: look.border, boxShadow: look.shadow },
                ]}
              >
                {isToday ? <View style={styles.dayDot} /> : null}
                {n ? (
                  <View style={styles.dayBadge}>
                    <Text style={styles.dayBadgeText}>{n}</Text>
                  </View>
                ) : null}
                <Text style={styles.dayName}>{WEEKDAYS[i]}</Text>
                <Text style={styles.dayNum}>{d.getDate()}</Text>
              </Pressable>
            );
          })}
        </View>

        {/* Quest + News/Pro */}
        <View style={styles.cardsRow}>
          <Pressable style={styles.questWrap} onPress={() => nav.push('quest')}>
            <LinearGradient {...DIAG} colors={['#f9edca', '#f3e0ac']} style={styles.quest}>
              <Text style={styles.questTitle}>Quest</Text>
              <Text style={styles.questSub} numberOfLines={2}>
                Selesaikan daily quest, kumpulin streak-nya!
              </Text>
              <View style={styles.progressTrack}>
                <View style={[styles.progressFill, { width: `${pct}%` }]} />
                <Text style={styles.progressText}>{pct}%</Text>
              </View>
              <View style={styles.questCharBox}>
                <Image
                  source={require('../assets/mascots/quest-char.webp')}
                  style={styles.questChar}
                  contentFit="contain"
                  contentPosition="bottom"
                />
              </View>
            </LinearGradient>
          </Pressable>

          <View style={styles.rightCol}>
            {/* ponytail: News & Pro belum punya isi — sengaja nggak dibikin
                pressable biar nggak ada tombol yang mati. */}
            <LinearGradient {...DIAG} colors={['#cbe9e0', '#b6ddd2']} style={styles.news}>
              <Text style={styles.newsTitle}>News</Text>
              <Text style={styles.newsSub} numberOfLines={2}>
                Berita seputar affiliate biar kamu up to date
              </Text>
              <View style={styles.newsCharBox}>
                <Image
                  source={require('../assets/mascots/news-char.webp')}
                  style={styles.newsChar}
                  contentFit="contain"
                  contentPosition="bottom"
                />
              </View>
              <Text style={styles.newsTag}>#AyoMembaca</Text>
            </LinearGradient>

            <LinearGradient {...DIAG} colors={['#f6ac48', '#ef9a2c']} style={styles.pro}>
              {/* lineHeight = tinggi kartu. Satu baris teks yang lineHeight-nya
                  setinggi kotaknya pasti ketengah di iOS maupun web — nggak
                  gantung ke perilaku flex si LinearGradient. */}
              <Text style={styles.proText}>PRO PLAN</Text>
            </LinearGradient>
          </View>
        </View>
      </ScrollView>

      <TabBar active="home" onSelect={nav.select} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#f4f1ea' },

  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: GUTTER,
    paddingTop: S.md,
    paddingBottom: S.sm,
  },
  avatarRing: { width: 54, height: 54, borderRadius: 27, padding: 2, backgroundColor: '#c7a15a' },
  avatar: {
    flex: 1,
    borderRadius: 25,
    backgroundColor: '#e7e3db',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { fontFamily: FONT.extrabold, fontSize: 20, color: '#8d7a4f' },
  greeting: { flex: 1, alignItems: 'center' },
  hello: {
    // Turun dari 23: sekarang ada nama user di belakangnya, dan di iPhone
    // kecil "Selamat malam, Nama" kepotong di ukuran lama.
    fontFamily: 'PlusJakartaSans_800ExtraBold',
    fontSize: 18,
    lineHeight: 22,
    color: '#111',
    letterSpacing: -0.3,
  },
  helloSub: { fontFamily: 'PlusJakartaSans_400Regular', fontSize: 12.5, color: '#6f6a60', marginTop: 1 },
  searchBtn: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: '#fbf9f4',
    alignItems: 'center',
    justifyContent: 'center',
    boxShadow: '0 4px 12px rgba(90,80,60,.1), inset 0 0 0 1px rgba(0,0,0,.03)',
  },

  hero: {
    marginTop: 12,
    marginHorizontal: GUTTER,
    borderRadius: 28,
    paddingTop: 26,
    paddingHorizontal: 24,
    paddingBottom: 24,
    minHeight: 176,
    boxShadow: '0 18px 34px -14px rgba(40,105,132,.6)',
  },
  heroTitle: {
    // 44 bikin "Scripting!" nabrak maskot di iPhone 390pt. 36 masih dominan
    // tapi ada ruang napas ke karakternya.
    fontFamily: 'PlusJakartaSans_800ExtraBold',
    fontSize: 36,
    lineHeight: 38,
    color: '#f3f0ea',
    letterSpacing: -0.5,
  },
  heroSearch: {
    marginTop: 22,
    backgroundColor: 'rgba(255,255,255,.18)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,.22)',
    borderRadius: 30,
    height: 52,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: S.lg,
    alignSelf: 'flex-start',
    maxWidth: '72%',
  },
  heroSearchText: {
    // minWidth:0 wajib, kalau nggak teksnya nembus keluar pill bukannya
    // dipotong pakai elipsis.
    flexShrink: 1,
    minWidth: 0,
    fontFamily: 'PlusJakartaSans_500Medium',
    fontStyle: 'italic',
    color: '#dbe8ed',
    fontSize: 14,
  },
  // Anchored to the card's bottom edge and taller than the card, so it rises
  // past the top — as in the source design.
  heroChar: { position: 'absolute', right: 2, bottom: 0, width: 142, height: 202 },

  sectionTitle: {
    fontFamily: 'PlusJakartaSans_800ExtraBold',
    fontSize: 31,
    color: '#1f5a6b',
    letterSpacing: -0.3,
    marginTop: S.xxl - 2,
    marginHorizontal: GUTTER,
    marginBottom: S.md + 2,
  },

  daysRow: { flexDirection: 'row', gap: S.xs + 2, paddingHorizontal: GUTTER },
  day: { flex: 1, borderWidth: 1.6, borderRadius: 22, paddingTop: 14, paddingBottom: 12, alignItems: 'center', gap: 7 },
  dayDot: { position: 'absolute', top: 8, width: 9, height: 9, borderRadius: 4.5, backgroundColor: '#3f83a0' },
  dayBadge: {
    position: 'absolute',
    top: -9,
    right: -4,
    minWidth: 26,
    height: 22,
    paddingHorizontal: 5,
    borderRadius: 11,
    backgroundColor: '#b8402f',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 2,
  },
  dayBadgeText: { fontFamily: 'PlusJakartaSans_700Bold', color: '#fff', fontSize: 12 },
  dayName: { fontFamily: 'PlusJakartaSans_700Bold', fontSize: 14, color: '#3b7d92' },
  dayNum: { fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 19, color: '#c59a3f' },

  cardsRow: {
    flexDirection: 'row',
    gap: S.md + 2,
    paddingHorizontal: GUTTER,
    marginTop: S.xl + 2,
    alignItems: 'stretch',
  },

  questWrap: { flex: 1 },
  quest: {
    flex: 1,
    borderRadius: RADIUS.card + 2,
    paddingTop: S.xl,
    paddingHorizontal: S.lg + 2,
    overflow: 'hidden',
    boxShadow: '0 12px 26px -12px rgba(196,150,40,.5)',
  },
  questTitle: {
    fontFamily: 'PlusJakartaSans_800ExtraBold',
    fontSize: 32,
    lineHeight: 34,
    color: '#e0a52f',
    letterSpacing: -0.8,
  },
  questSub: {
    fontFamily: 'PlusJakartaSans_600SemiBold',
    fontSize: 12,
    lineHeight: 16,
    color: '#dab863',
    marginTop: 8,
  },
  progressTrack: {
    marginTop: 14,
    backgroundColor: '#f0d99a',
    borderRadius: 20,
    height: 24,
    width: '78%',
    overflow: 'hidden',
    justifyContent: 'center',
  },
  progressFill: { position: 'absolute', top: 0, bottom: 0, left: 0, backgroundColor: '#eec24d', borderRadius: 20 },
  progressText: { fontFamily: 'PlusJakartaSans_700Bold', textAlign: 'center', color: '#fff', fontSize: 13 },
  questCharBox: { flex: 1, minHeight: 130, marginTop: S.sm, marginHorizontal: -(S.lg + 2) },
  questChar: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 180 },

  rightCol: { flex: 1, gap: 12 },
  news: {
    flex: 1,
    minHeight: 210,
    borderRadius: 24,
    paddingTop: 18,
    paddingHorizontal: 16,
    paddingBottom: 12,
    overflow: 'hidden',
    boxShadow: '0 12px 26px -12px rgba(30,120,138,.42)',
  },
  newsTitle: {
    fontFamily: 'PlusJakartaSans_800ExtraBold',
    fontSize: 32,
    lineHeight: 34,
    color: '#17708a',
    letterSpacing: -0.8,
  },
  newsSub: {
    fontFamily: 'PlusJakartaSans_600SemiBold',
    fontSize: 11.5,
    lineHeight: 15,
    color: '#3a7d8c',
    marginTop: 6,
  },
  newsCharBox: { flex: 1, minHeight: 120, marginTop: 6, marginHorizontal: -16 },
  newsChar: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 22 },
  newsTag: { fontFamily: 'PlusJakartaSans_700Bold', textAlign: 'center', fontSize: 13, color: '#276a7c' },

  pro: {
    borderRadius: 24,
    height: PRO_H,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    boxShadow: '0 12px 24px -12px rgba(230,150,40,.6)',
  },
  proText: {
    fontFamily: 'PlusJakartaSans_800ExtraBold',
    fontSize: 24,
    width: '100%',
    height: PRO_H,
    lineHeight: PRO_H,
    textAlign: 'center',
    color: '#f7f2e9',
    letterSpacing: 0.5,
    textShadowColor: 'rgba(0,0,0,.08)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 1,
  },
});
