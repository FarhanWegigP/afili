import { Image } from 'expo-image';
import { Alert, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import TabBar from '../components/TabBar';
import Tap from '../components/Tap';
import { SearchIcon } from '../components/icons';
import { signOut, useAuth } from '../lib/auth';
import { greeting, todayISO, toISO, WEEKDAYS, weekOf } from '../lib/date';
import { countsByDate, questPct, stats, useStore } from '../lib/store';
import type { Nav } from '../navigation';
import { CARD_RADIUS, FONT, GUTTER, PALET, RADIUS, S, tabBarClearance } from '../theme';

/** Tinggi kartu PRO PLAN; dipakai juga buat lineHeight teksnya. */
const PRO_H = 84;

const PLAIN = { bg: '#ffffff', border: '#eae3d6', shadow: '0 5px 14px -6px rgba(90,80,60,.18)' };
const TODAY_STYLE = {
  bg: '#eaf3f9',
  border: '#8fb9d8',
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
          <Tap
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
          </Tap>
          <View style={styles.greeting}>
            <Text style={styles.hello} numberOfLines={1}>
              {greeting()}, {user?.name ?? 'Kreator'}
            </Text>
            <Text style={styles.helloSub} numberOfLines={1}>
              {dibuat ? `${dibuat} script kebuat, ${direkam} udah direkam` : 'yuk bikin script pertamamu'}
            </Text>
          </View>
          <Tap style={styles.searchBtn} onPress={() => nav.push('create')}>
            <SearchIcon size={23} color="#2a2a2a" />
          </Tap>
        </View>

        {/* Hero. Maskot sengaja di luar kartu (nggak di-clip) biar kepalanya
            nongol di atas tepi kartu, persis kayak desainnya. */}
        <View style={styles.hero}>
          <Image
            source={require('../assets/mascots/hero-char.webp')}
            style={styles.heroChar}
            contentFit="contain"
            contentPosition="bottom"
          />
          <Text style={styles.heroTitle}>Let’s go{'\n'}Scripting!</Text>
          <Tap style={styles.heroSearch} onPress={() => nav.push('create')}>
            <SearchIcon size={18} color="#eaf2fb" />
            <Text style={styles.heroSearchText} numberOfLines={1}>
              {terakhir ? terakhir.produk : 'Bikin script baru'}
            </Text>
          </Tap>
        </View>

        {/* Schedule — minggu berjalan, angka dari script yang tersimpan */}
        <Text style={styles.sectionTitle}>Your Schedule</Text>
        <View style={styles.daysRow}>
          {weekOf(new Date()).map((d, i) => {
            const iso = toISO(d);
            const isToday = iso === today;
            const n = counts[iso] ?? 0;
            const look = isToday ? TODAY_STYLE : PLAIN;
            return (
              <Tap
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
              </Tap>
            );
          })}
        </View>

        {/* Quest + News/Pro */}
        <View style={styles.cardsRow}>
          <Tap style={styles.questWrap} onPress={() => nav.push('quest')}>
            <View style={styles.quest}>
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
            </View>
          </Tap>

          <View style={styles.rightCol}>
            {/* ponytail: News & Pro belum punya isi — sengaja nggak dibikin
                pressable biar nggak ada tombol yang mati. */}
            <View style={styles.news}>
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
            </View>

            <View style={styles.pro}>
              {/* lineHeight = tinggi kartu. Satu baris teks yang lineHeight-nya
                  setinggi kotaknya pasti ketengah di iOS maupun web. */}
              <Text style={styles.proText}>PRO PLAN</Text>
            </View>
          </View>
        </View>
      </ScrollView>

      <TabBar active="home" onSelect={nav.select} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: PALET.bg },

  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: GUTTER,
    paddingTop: S.md,
    paddingBottom: S.sm,
  },
  // Avatar & tombol cari sengaja SAMA persis ukurannya (52): dua lingkaran yang
  // ngapit judul, beda 2px doang udah bikin barisnya kelihatan miring.
  avatarRing: { width: 52, height: 52, borderRadius: 26, padding: 2, backgroundColor: '#c7a15a', zIndex: 2 },
  avatar: {
    flex: 1,
    borderRadius: 24,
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
  helloSub: { fontFamily: 'PlusJakartaSans_400Regular', fontSize: 12.5, lineHeight: 17, color: '#67625a', marginTop: 2 },
  searchBtn: {
    width: 52,
    height: 52,
    borderRadius: 26,
    flexShrink: 0,
    backgroundColor: '#fbf9f4',
    alignItems: 'center',
    justifyContent: 'center',
    boxShadow: '0 4px 12px rgba(90,80,60,.1), inset 0 0 0 1px rgba(0,0,0,.03)',
  },

  hero: {
    // marginTop segini biar kepala maskot yang nongol di atas kartu masih
    // punya ruang ke baris sapaan.
    marginTop: 26,
    marginHorizontal: GUTTER,
    backgroundColor: PALET.biru,
    borderRadius: CARD_RADIUS,
    paddingTop: 26,
    paddingHorizontal: 24,
    paddingBottom: 24,
    minHeight: 186,
    boxShadow: '0 18px 34px -14px rgba(58,110,175,.55)',
  },
  heroTitle: {
    // 44 bikin "Scripting!" nabrak maskot di iPhone 390pt. 36 masih dominan
    // tapi ada ruang napas ke karakternya.
    fontFamily: 'PlusJakartaSans_800ExtraBold',
    fontSize: 36,
    lineHeight: 38,
    color: '#ffffff',
    letterSpacing: -0.5,
  },
  heroSearch: {
    marginTop: 22,
    backgroundColor: 'rgba(255,255,255,.2)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,.3)',
    borderRadius: RADIUS.pill,
    height: 52,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: S.lg,
    alignSelf: 'flex-start',
    maxWidth: '66%',
  },
  heroSearchText: {
    // minWidth:0 wajib, kalau nggak teksnya nembus keluar pill bukannya
    // dipotong pakai elipsis.
    flexShrink: 1,
    minWidth: 0,
    fontFamily: 'PlusJakartaSans_500Medium',
    fontStyle: 'italic',
    color: '#eaf2fb',
    fontSize: 14,
  },
  // Nempel ke tepi bawah kartu dan lebih tinggi dari kartunya, jadi kepala &
  // gelasnya naik lewat tepi atas — sama kayak desain acuan.
  heroChar: { position: 'absolute', right: -8, bottom: 0, width: 206, height: 275 },

  // Irama vertikal: 28 antar section, 12 dari judul ke isinya. Dulu 26/14/22 —
  // beda tipis begini nggak bisa dijelasin matanya, tapi kebaca sebagai miring.
  sectionTitle: {
    fontFamily: 'PlusJakartaSans_800ExtraBold',
    fontSize: 31,
    color: '#2f5f70',
    letterSpacing: -0.3,
    marginTop: S.xxl,
    marginHorizontal: GUTTER,
    marginBottom: S.md,
  },

  daysRow: { flexDirection: 'row', gap: S.xs + 2, paddingHorizontal: GUTTER },
  day: {
    flex: 1,
    borderWidth: 1.5,
    borderRadius: RADIUS.panel,
    paddingTop: S.md,
    paddingBottom: S.md,
    alignItems: 'center',
    gap: S.sm - 1,
  },
  dayDot: { position: 'absolute', top: 6, width: 6, height: 6, borderRadius: 3, backgroundColor: '#3f83a0' },
  // Lencana ditarik keluar chip: sebelumnya dia duduk di atas huruf "Sat" dan
  // rebutan tempat sama titik penanda hari ini.
  dayBadge: {
    position: 'absolute',
    top: -9,
    right: -7,
    minWidth: 20,
    height: 20,
    paddingHorizontal: 5,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: PALET.bg,
    backgroundColor: '#b8402f',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 2,
  },
  dayBadgeText: { fontFamily: 'PlusJakartaSans_700Bold', color: '#fff', fontSize: 11, lineHeight: 14 },
  dayName: { fontFamily: 'PlusJakartaSans_700Bold', fontSize: 14, color: '#3b7d92' },
  dayNum: { fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 19, color: '#b8862f' },

  cardsRow: {
    flexDirection: 'row',
    gap: S.md,
    paddingHorizontal: GUTTER,
    marginTop: S.xxl,
    alignItems: 'stretch',
  },

  questWrap: { flex: 1 },
  quest: {
    flex: 1,
    backgroundColor: PALET.oren,
    borderRadius: CARD_RADIUS,
    paddingTop: S.xl,
    paddingHorizontal: S.lg + 2,
    // overflow hidden = maskot ikut kepotong rapi ngikutin sudut membulatnya.
    overflow: 'hidden',
    boxShadow: '0 12px 26px -12px rgba(196,150,40,.45)',
  },
  questTitle: {
    fontFamily: 'PlusJakartaSans_800ExtraBold',
    fontSize: 32,
    lineHeight: 34,
    color: '#d0912a',
    letterSpacing: -0.8,
  },
  // #bd9450 di atas #f6e0ba cuma ~2:1 — kebaca "clean" di Figma, nggak kebaca
  // di tangan. Digelapin sampai lewat 4.5:1.
  questSub: {
    fontFamily: 'PlusJakartaSans_600SemiBold',
    fontSize: 12,
    lineHeight: 17,
    color: '#8a6a2c',
    marginTop: S.sm,
  },
  progressTrack: {
    marginTop: S.md + 2,
    backgroundColor: '#ecd3a0',
    borderRadius: RADIUS.pill,
    height: 24,
    width: '78%',
    overflow: 'hidden',
    justifyContent: 'center',
  },
  progressFill: { position: 'absolute', top: 0, bottom: 0, left: 0, backgroundColor: '#e5ac3c', borderRadius: RADIUS.pill },
  // Angkanya coklat tua, bukan putih: dia duduk pas di batas isi vs sisa bar,
  // dan putih cuma kebaca di separuhnya.
  progressText: { fontFamily: 'PlusJakartaSans_700Bold', textAlign: 'center', color: '#7a5410', fontSize: 13 },
  questCharBox: { flex: 1, minHeight: 132, marginTop: S.sm, marginHorizontal: -(S.lg + 2) },
  // Lebih tinggi dari kotaknya: maskotnya sengaja kepotong tepi bawah kartu,
  // sama kayak desain. Kotaknya yang nentuin lebar, tingginya yang nentuin skala.
  // Asetnya punya ruang kosong di bawah karakternya, jadi bottom-nya ditarik
  // minus — kalau nggak, maskotnya keliatan ngambang di tengah kartu.
  questChar: { position: 'absolute', left: -18, right: -18, bottom: -46, height: 300 },

  rightCol: { flex: 1, gap: S.md },
  news: {
    flex: 1,
    minHeight: 236,
    backgroundColor: PALET.ijo,
    borderRadius: CARD_RADIUS,
    paddingTop: 18,
    paddingHorizontal: 16,
    paddingBottom: 12,
    overflow: 'hidden',
    boxShadow: '0 12px 26px -12px rgba(30,120,138,.38)',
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
    lineHeight: 16,
    color: '#276d74',
    marginTop: S.sm - 2,
  },
  newsCharBox: { flex: 1, minHeight: 132, marginTop: 6, marginHorizontal: -16 },
  newsChar: { position: 'absolute', left: -4, right: -4, bottom: 0, height: 196 },
  newsTag: { fontFamily: 'PlusJakartaSans_700Bold', textAlign: 'center', fontSize: 13, color: '#2b7a80' },

  pro: {
    backgroundColor: PALET.pro,
    borderRadius: CARD_RADIUS,
    height: PRO_H,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    boxShadow: '0 12px 24px -12px rgba(230,150,40,.55)',
  },
  proText: {
    fontFamily: 'PlusJakartaSans_800ExtraBold',
    fontSize: 24,
    width: '100%',
    height: PRO_H,
    lineHeight: PRO_H,
    textAlign: 'center',
    color: '#ffffff',
    letterSpacing: 0.5,
    textShadowColor: 'rgba(0,0,0,.1)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 1,
  },
});
