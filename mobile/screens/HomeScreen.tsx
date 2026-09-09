import { Image } from 'expo-image';
import { useMemo, useState } from 'react';
import { Alert, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import TabBar from '../components/TabBar';
import Tap from '../components/Tap';
import { CalendarIcon, SearchIcon, StrokeIcon } from '../components/icons';
import { signOut, useAuth } from '../lib/auth';
import { addDays, greeting, todayISO, toISO, WEEKDAYS, weekOf } from '../lib/date';
import { countsByDate, questPct, stats, useStore } from '../lib/store';
import { geserSamping } from '../lib/swipe';
import type { Nav } from '../navigation';
import { CARD_RADIUS, FONT, GUTTER, PALET, RADIUS, S, tabBarClearance } from '../theme';

/**
 * Tinggi kartu pendek: PRO PLAN dan bar Master Class. Satu angka buat dua-duanya
 * biar sekeluarga. Dipakai juga buat lineHeight teks PRO PLAN.
 */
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

  /** 0 = minggu ini, -1 = minggu lalu, 1 = minggu depan. */
  const [minggu, setMinggu] = useState(0);
  const hari = weekOf(addDays(new Date(), minggu * 7));

  const geserStrip = useMemo(() => geserSamping((arah) => setMinggu((m) => m + arah)), []);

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

        {/* Hero. Maskotnya DI DALAM kartu — kaki nempel tepi bawah, kepala
            masih di bawah tepi atas — sesuai acuan desain. Dulu dia sengaja
            dibikin nongol ke atas; itu bikin dia jadi separo kartu dan
            proporsinya meleset. */}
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

        {/* Schedule — bisa digeser ke minggu sebelum/sesudahnya. Angka lencananya
            dari script yang tersimpan, jadi minggu mana pun tetep kebaca. */}
        <View style={styles.schedHead}>
          <Text style={styles.sectionTitle}>Your Schedule</Text>
          {/* Panah, bukan cuma swipe: gesture nggak keliatan, dan yang baru buka
              app nggak bakal nemu sendiri kalau nggak ada yang nunjukin. */}
          <View style={styles.weekNav}>
            <Tap style={styles.weekBtn} onPress={() => setMinggu((m) => m - 1)} hitSlop={6}>
              <StrokeIcon name="back" size={20} color="#3b7d92" />
            </Tap>
            {/* Diapit dua panah: satu kelompok tombol yang semuanya soal
                "pindah waktu", dan yang tengah ini lompat ke kalender penuh. */}
            <Tap
              style={[styles.weekBtn, styles.weekBtnUtama]}
              onPress={() => nav.select('calendar', { date: toISO(hari[0]) })}
              hitSlop={6}
            >
              <CalendarIcon size={19} color="#fff" />
            </Tap>
            <Tap style={styles.weekBtn} onPress={() => setMinggu((m) => m + 1)} hitSlop={6}>
              {/* Ikon yang sama dibalik: nggak usah nambah path baru cuma buat
                  panah kanan. */}
              <View style={styles.balik}>
                <StrokeIcon name="back" size={20} color="#3b7d92" />
              </View>
            </Tap>
          </View>
        </View>
        <View style={styles.daysRow} {...geserStrip.panHandlers}>
          {hari.map((d, i) => {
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


        {/* Bento: Quest tinggi di kiri, News + PRO PLAN numpuk di kanan, terus
            Master Class ngebentang selebar dua-duanya di bawah. */}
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
            {/* ponytail: News, Master Class & Pro belum punya isi — sengaja
                nggak dibikin pressable biar nggak ada tombol yang mati. */}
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
              <Text style={[styles.soon, styles.soonGelap]}>COMING SOON</Text>
            </View>

            <View style={styles.pro}>
              {/* lineHeight = tinggi kartu. Satu baris teks yang lineHeight-nya
                  setinggi kotaknya pasti ketengah di iOS maupun web. */}
              <Text style={styles.proText}>PRO PLAN</Text>
            </View>
          </View>
        </View>

        <View style={styles.master}>
          <Text style={styles.masterTitle}>Master Class</Text>
          <Text style={styles.masterSub}>Belajar bikin konten yang laku, dari nol</Text>
          <Text style={[styles.soon, styles.soonBiru, styles.soonKiri]}>COMING SOON</Text>
          <Image
            source={require('../assets/mascots/master-char.webp')}
            style={styles.masterChar}
            contentFit="contain"
          />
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
    marginTop: 26,
    marginHorizontal: GUTTER,
    backgroundColor: PALET.biru,
    borderRadius: CARD_RADIUS,
    paddingTop: 26,
    paddingHorizontal: 24,
    paddingBottom: 22,
    // Acuan desainnya kartu lebar-rendah (tinggi ~0.53 x lebar). Isinya yang
    // nentuin tinggi beneran; angka ini cuma lantai buat layar sempit.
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
    marginTop: 20,
    backgroundColor: 'rgba(255,255,255,.2)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,.3)',
    borderRadius: RADIUS.pill,
    // 46 & 58%, bukan 52 & 66%: di acuan, pil-nya jelas lebih ramping dari
    // judulnya. Yang gede sendiri bikin kartunya kebaca penuh sesak.
    height: 46,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: S.lg,
    alignSelf: 'flex-start',
    maxWidth: '58%',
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
  /**
   * Kotaknya tetap 136x180 di right:8/bottom:0 — itu yang nentuin di mana
   * KAKINYA mendarat, dan posisi itu udah pas. Yang digedein cuma skalanya,
   * dengan origin di bawah-tengah, jadi dia numbuh KE ATAS doang: titik x & y-nya
   * nggak geser sedikit pun. 1.52 x 136x180 = ~206x275, ukuran semula.
   *
   * Kalau mau diubah lagi, ini satu angka: naikin buat lebih jangkung, turunin
   * buat lebih kecil. Jangan otak-atik width/height — begitu itu diubah, kakinya
   * ikut pindah dan mesti dicari lagi.
   */
  heroChar: {
    position: 'absolute',
    // right & bottom = di mana KAKINYA mendarat. Geser dua angka ini buat
    // mindahin maskotnya; skalanya nggak usah disentuh.
    right: 12,
    bottom: -12,
    width: 136,
    height: 180,
    transform: [{ scale: 1.52 }],
    transformOrigin: 'bottom center',
  },

  // Irama vertikal: 28 antar section, 12 dari judul ke isinya. Dulu 26/14/22 —
  // beda tipis begini nggak bisa dijelasin matanya, tapi kebaca sebagai miring.
  schedHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: S.xxl,
    marginHorizontal: GUTTER,
    marginBottom: S.md,
  },
  sectionTitle: {
    fontFamily: 'PlusJakartaSans_800ExtraBold',
    fontSize: 31,
    color: '#2f5f70',
    letterSpacing: -0.3,
  },
  weekNav: { flexDirection: 'row', gap: S.sm },
  weekBtnUtama: { backgroundColor: '#3b7d92', borderColor: '#3b7d92' },
  weekBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#ffffff',
    borderWidth: 1.5,
    borderColor: '#cfe0ea',
    boxShadow: '0 4px 10px -5px rgba(63,131,160,.45)',
  },
  balik: { transform: [{ rotate: '180deg' }] },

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
    // Tanpa `width`, dia manjang sepenuh isi kartu — dan jarak kiri-kanannya
    // ikut padding kartunya (18pt), bukan angka baru yang mesti dijaga sendiri.
    overflow: 'hidden',
    justifyContent: 'center',
  },
  progressFill: { position: 'absolute', top: 0, bottom: 0, left: 0, backgroundColor: '#e5ac3c', borderRadius: RADIUS.pill },
  // Angkanya coklat tua, bukan putih: dia duduk pas di batas isi vs sisa bar,
  // dan putih cuma kebaca di separuhnya.
  progressText: { fontFamily: 'PlusJakartaSans_700Bold', textAlign: 'center', color: '#7a5410', fontSize: 13 },
  // Ruang yang dijatah buat maskot. INI knob tinggi kartunya: dua kolom saling
  // ngunci tinggi, jadi angka ini + minHeight `news` yang nentuin seberapa
  // jangkung baris bento-nya. Turunin bareng-bareng kalau mau lebih pendek lagi.
  questCharBox: { flex: 1, minHeight: 96, marginTop: S.sm, marginHorizontal: -(S.lg + 2) },
  // Lebih tinggi dari kotaknya: maskotnya sengaja kepotong tepi bawah kartu,
  // sama kayak desain. Kotaknya yang nentuin lebar, tingginya yang nentuin skala.
  // Asetnya punya ruang kosong di bawah karakternya, jadi bottom-nya ditarik
  // minus — kalau nggak, maskotnya keliatan ngambang di tengah kartu.
  // Dikecilin lewat scale, bukan lewat `height`: fotonya `contain`, dan yang
  // ngunci ukurannya di kolom sesempit ini LEBARNYA — nurunin height doang bisa
  // nggak ngefek sama sekali. transformOrigin bawah biar dia tetep duduk di
  // garis potong yang sama, cuma jadi lebih kecil.
  questChar: {
    position: 'absolute',
    left: -18,
    right: -18,
    bottom: -46,
    height: 300,
    transform: [{ scale: 0.85 }],
    transformOrigin: 'bottom center',
  },

  // Ngebentang selebar dua kolom di atasnya. Isinya sebaris: judul di kiri,
  // penanda di kanan — kalau ditumpuk ke tengah, bar selebar ini jadi banyak
  // ruang kosong di kiri-kanannya.
  /**
   * Ditumpuk ke bawah, bukan sebelah-sebelahan: ilustrasinya isinya tiga
   * karakter, dan dijejer di samping teks dia mengecil sampai nggak kebaca lagi
   * ngapain. Di bawah, dia dapet lebar penuh kartunya.
   */
  master: {
    // Semuanya rata tengah: judul, subjudul, pil, sama ilustrasinya. Kartu ini
    // satu-satunya yang selebar layar penuh — isinya nempel kiri bikin sisi
    // kanannya kelihatan bolong.
    alignItems: 'center',
    marginTop: S.md,
    marginHorizontal: GUTTER,
    paddingTop: S.xl + 2,
    paddingBottom: S.xl,
    paddingHorizontal: S.xl + 6,
    backgroundColor: PALET.biruMuda,
    borderRadius: CARD_RADIUS,
    // overflow hidden = ilustrasinya kepotong rapi ngikutin sudut membulatnya.
    overflow: 'hidden',
    boxShadow: '0 12px 24px -12px rgba(78,130,190,.42)',
  },
  masterTitle: {
    fontFamily: 'PlusJakartaSans_800ExtraBold',
    // Selebar kartu sekarang, jadi bisa segede judul kartu lain: sekelas
    // "Quest" & "News" di bento atasnya.
    fontSize: 30,
    lineHeight: 36,
    // Teks GELAP, bukan putih. Latar pastel bikin putih cuma 2:1 kontrasnya —
    // kebaca di Figma, ilang di HP di bawah matahari. Angka biru tua ini
    // perlakuan yang sama persis kayak kartu News di bento atasnya.
    color: '#1c5893',
    letterSpacing: -0.6,
    textAlign: 'center',
  },
  masterSub: {
    fontFamily: 'PlusJakartaSans_600SemiBold',
    fontSize: 13,
    lineHeight: 18,
    color: '#2c6497',
    marginTop: 4,
    textAlign: 'center',
  },
  /**
   * Jarak ke kiri & kanan ngikut padding kartu (jadi otomatis sama), bawahnya
   * dari `paddingBottom` kartu. Nggak ada angka posisi sendiri yang mesti
   * dijaga biar tetap seimbang.
   *
   * Pakai `aspectRatio`, bukan tinggi yang dipatok — tingginya ngitung sendiri
   * dari lebar layar. Di HP yang lebih lebar gambarnya ikut membesar, tanpa
   * kepotong atau nyisain pita kosong.
   */
  masterChar: {
    alignSelf: 'stretch',
    marginTop: S.lg,
    aspectRatio: 700 / 410,
    /**
     * Geseran mata, bukan geseran ukuran. Kotaknya udah persis di tengah
     * (padding kartu kiri & kanan sama), tapi ISI gambarnya nggak simetris —
     * sisi kiri ada meja utuh, sisi kanan cuma lengan sama headphone — jadi
     * kelompoknya kebaca condong ke kiri walau kotaknya nggak.
     *
     * INI satu-satunya angka yang perlu disetel kalau masih kerasa miring:
     * naikin = geser ke kanan, minus = ke kiri. `transform` sengaja, biar
     * ukurannya nggak ikut berubah kayak kalau pakai margin.
     */
    transform: [{ translateX: 12 }],
  },

  /** Penanda fitur yang belum jalan. Satu bentuk buat News & Master Class —
   *  dua rupa yang beda bikin kebaca kayak dua hal yang beda. */
  soon: {
    fontFamily: 'PlusJakartaSans_700Bold',
    fontSize: 9.5,
    lineHeight: 13,
    letterSpacing: 0.8,
    textAlign: 'center',
    alignSelf: 'center',
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: RADIUS.pill,
    overflow: 'hidden',
  },
  /** Di kartu Master Class pil-nya cuma butuh jarak ke subjudul di atasnya. */
  soonKiri: { marginTop: S.sm },
  soonGelap: { backgroundColor: 'rgba(255,255,255,.65)', color: '#2b7a80' },
  /** Versi biru dari `soonGelap` — buat kartu Master Class yang latarnya pastel. */
  soonBiru: { backgroundColor: 'rgba(255,255,255,.7)', color: '#1c5893' },

  rightCol: { flex: 1, gap: S.md },
  news: {
    flex: 1,
    minHeight: 200,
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
  newsCharBox: { flex: 1, minHeight: 96, marginTop: 6, marginHorizontal: -16 },
  // bottom minus = maskotnya turun, sisanya kepotong rapi sama overflow hidden.
  // Dikecilin lewat scale dengan origin bawah, sama kayak maskot Quest: `height`
  // nggak bisa dipakai karena yang ngunci ukurannya di kolom sesempit ini lebar.
  newsChar: {
    position: 'absolute',
    left: -4,
    right: -4,
    bottom: -36,
    height: 196,
    transform: [{ scale: 0.85 }],
    transformOrigin: 'bottom center',
  },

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
