import { Image } from 'expo-image';
import { useMemo, useRef, useState } from 'react';
import { Animated, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import AngkaGulir from '../components/AngkaGulir';
import ChartBatang, { tinggiChart, WARNA_SERI } from '../components/ChartBatang';
import ChipStatus from '../components/ChipStatus';
import Segmen from '../components/Segmen';
import TabBar from '../components/TabBar';
import Tap from '../components/Tap';
import { KartuMasterClass, KartuNews, KartuPro } from '../components/KartuSegera';
import { CalendarIcon, StrokeIcon } from '../components/icons';
import { useAuth } from '../lib/auth';
import { FITUR } from '../lib/config';
import {
  emberChart,
  jadwalHari,
  jamTampil,
  LABEL_PERIODE,
  labelRentang,
  namaPeriode,
  PERIODE_RINGKAS,
  rentangPeriode,
  ringkasan,
  type PeriodePreset,
} from '../lib/dashboard';
import { addDays, fmtShort, fromISO, greeting, todayISO, toISO, WEEKDAYS, weekOf } from '../lib/date';
import { countsByDate, nextToRecord, questPct, stats, useStore } from '../lib/store';
import { useGerakPelan } from '../lib/gerakPelan';
import { geserSamping } from '../lib/swipe';
import type { Nav } from '../navigation';
import { CARD_RADIUS, FONT, GUTTER, INK, PALET, RADIUS, S, SHADOW, tabBarClearance, TAP, WARNA } from '../theme';

/** Tinggi kartu pendek di kolom kanan (Streak). */
const PENDEK_H = 84;

/**
 * Tinggi area isi kartu Dashboard — chart ATAU daftar jadwal hari ini. Dipatok,
 * bukan ngikut isi: ganti Hari/Minggu/Bulan nggak boleh bikin kartunya
 * mengkerut-memanjang di bawah jempol.
 */
const AREA_DASH = 116;
/** Area batang di dalamnya; sisanya pita label & ruang atas chart. */
const PLOT_DASH = AREA_DASH - tinggiChart(0);
/** Baris jadwal hari ini yang muat di AREA_DASH. Sisanya jadi "+N lagi". */
const MAKS_SESI = 3;

const PLAIN = { bg: '#ffffff', border: '#eae3d6', shadow: SHADOW.sm };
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
  const { dibuat, direkam, streak } = stats(scripts);

  // Kartu "Rekam": script berikutnya. nextToRecord ngutamain yang jadwalnya
  // udah lewat tapi belum direkam, baru yang terdekat ke depan.
  const berikut = nextToRecord(scripts);
  const kelewat = !!berikut && berikut.date < today;
  const besok = toISO(addDays(new Date(), 1));
  const hariBerikut = !berikut
    ? ''
    : berikut.date === today
      ? 'Hari ini'
      : berikut.date === besok
        ? 'Besok'
        : fmtShort(fromISO(berikut.date));
  const jadwalBerikut = berikut
    ? kelewat
      ? `Kelewat · ${hariBerikut}`
      : berikut.jam
        ? `${hariBerikut} · ${berikut.jam}`
        : hariBerikut
    : '';

  // Kartu Dashboard: ringkasan periode yang dipilih, versi pendek dari layar
  // Dashboard. Rentang kustom cuma ada di layar penuhnya.
  const [periode, setPeriode] = useState<PeriodePreset>('minggu');
  const rentangDash = rentangPeriode(periode);
  const dash = ringkasan(scripts, rentangDash, today);
  const chartDash = periode === 'hari' ? null : emberChart(scripts, rentangDash, today);
  const sesiHariIni = periode === 'hari' ? jadwalHari(scripts, today, today) : [];
  const namaDash = namaPeriode({ periode, geser: 0, kustom: rentangDash }) ?? '';
  const bukaDash = () => nav.push('dashboard', { periode });

  const pct = questPct(scripts);

  /** 0 = minggu ini, -1 = minggu lalu, 1 = minggu depan. */
  const [minggu, setMinggu] = useState(0);
  const hari = weekOf(addDays(new Date(), minggu * 7));

  const xStrip = useRef(new Animated.Value(0)).current;
  const pelanRef = useRef(false);
  pelanRef.current = useGerakPelan();
  const geserStrip = useMemo(
    () => geserSamping((arah) => setMinggu((m) => m + arah), xStrip, () => pelanRef.current),
    [xStrip],
  );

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
            accessibilityLabel={`Akun ${user?.name ?? ''}`.trim()}
            accessibilityHint="Buka akun & setelan"
            onPress={() => nav.push('akun')}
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
          {/* Plus, BUKAN kaca pembesar: tombol ini bikin script baru. Ikon cari
              janjiin fitur pencarian yang nggak ada, dan user bakal nyari terus. */}
          <Tap
            style={styles.searchBtn}
            onPress={() => nav.push('create')}
            accessibilityLabel="Bikin script baru"
          >
            <StrokeIcon name="plus" size={24} color="#2a2a2a" strokeWidth={2.2} />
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
          {/* Labelnya selalu nama aksinya. Dulu diisi nama produk terakhir, dan
              bareng ikon kaca pembesar dia kebaca kayak kolom pencarian. */}
          <Tap style={styles.heroSearch} onPress={() => nav.push('create')}>
            <StrokeIcon name="pencil" size={17} color="#ffffff" />
            <Text style={styles.heroSearchText} numberOfLines={1}>
              Bikin script baru
            </Text>
          </Tap>
        </View>

        {/* Schedule — bisa digeser ke minggu sebelum/sesudahnya. Angka lencananya
            dari script yang tersimpan, jadi minggu mana pun tetep kebaca. */}
        <View style={styles.schedHead}>
          <Text style={styles.sectionTitle}>Jadwalmu</Text>
          {/* Panah, bukan cuma swipe: gesture nggak keliatan, dan yang baru buka
              app nggak bakal nemu sendiri kalau nggak ada yang nunjukin. */}
          <View style={styles.weekNav}>
            <Tap
              style={styles.weekBtn}
              onPress={() => setMinggu((m) => m - 1)}
              hitSlop={6}
              accessibilityLabel="Minggu sebelumnya"
            >
              <StrokeIcon name="back" size={20} color="#3b7d92" />
            </Tap>
            {/* Diapit dua panah: satu kelompok tombol yang semuanya soal
                "pindah waktu", dan yang tengah ini lompat ke kalender penuh. */}
            <Tap
              style={[styles.weekBtn, styles.weekBtnUtama]}
              onPress={() => nav.select('calendar', { date: toISO(hari[0]) })}
              hitSlop={6}
              accessibilityLabel="Buka kalender"
            >
              <CalendarIcon size={19} color="#fff" />
            </Tap>
            <Tap
              style={styles.weekBtn}
              onPress={() => setMinggu((m) => m + 1)}
              hitSlop={6}
              accessibilityLabel="Minggu berikutnya"
            >
              {/* Ikon yang sama dibalik: nggak usah nambah path baru cuma buat
                  panah kanan. */}
              <View style={styles.balik}>
                <StrokeIcon name="back" size={20} color="#3b7d92" />
              </View>
            </Tap>
          </View>
        </View>
        <Animated.View
          style={[styles.daysRow, { transform: [{ translateX: xStrip }] }]}
          {...geserStrip.panHandlers}
        >
          {hari.map((d, i) => {
            const iso = toISO(d);
            const isToday = iso === today;
            const n = counts[iso] ?? 0;
            const look = isToday ? TODAY_STYLE : PLAIN;
            return (
              <Tap
                key={iso}
                onPress={() => nav.select('calendar', { date: iso })}
                accessibilityLabel={`${isToday ? 'Hari ini, ' : ''}${WEEKDAYS[i]} ${d.getDate()}${n ? `, ${n} script` : ''}`}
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
        </Animated.View>


        {/* Bento: Quest tinggi di kiri, Rekam + Streak numpuk di kanan, terus
            Dashboard ngebentang selebar dua-duanya di bawah. Kartu "segera
            hadir" yang lama ada di components/KartuSegera.tsx (FITUR.kartuSegera). */}
        <View style={styles.cardsRow}>
          <Tap style={styles.questWrap} onPress={() => nav.push('quest')}>
            <View style={styles.quest}>
              <Text style={styles.questTitle}>Quest</Text>
              <Text style={styles.questSub} numberOfLines={2}>
                Beresin quest harian, kumpulin streak-nya!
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
            {FITUR.kartuSegera ? (
              <>
                <KartuNews />
                <KartuPro />
              </>
            ) : (
              <>
                {/* Script berikutnya yang nunggu direkam. Kartu paling sering
                    kepake: buka app -> "habis ini rekam apa?" -> satu ketukan. */}
                <Tap
                  style={styles.rekam}
                  onPress={() =>
                    berikut ? nav.push('record', { scriptId: berikut.id }) : nav.push('create')
                  }
                  accessibilityLabel={
                    berikut
                      ? `Rekam berikutnya: ${berikut.produk}, ${jadwalBerikut}`
                      : 'Belum ada script buat direkam. Bikin script'
                  }
                >
                  <Text style={styles.rekamTitle}>Rekam</Text>
                  <Text style={styles.rekamProduk} numberOfLines={2}>
                    {berikut ? berikut.produk : 'Belum ada script'}
                  </Text>
                  {/* Karakter yang sama dengan layar Quest & onboarding (kru syuting
                      lengkap). Karakter baca koran yang lama tetap ada di
                      assets/mascots/news-char.webp, dipakai kartu News. */}
                  <View style={styles.rekamCharBox}>
                    <Image
                      source={require('../assets/mascots/rekam-char.webp')}
                      style={styles.rekamChar}
                      contentFit="contain"
                      contentPosition="bottom"
                    />
                  </View>
                  <Text style={[styles.pil, kelewat && styles.pilKelewat]} numberOfLines={1}>
                    {berikut ? jadwalBerikut : 'Bikin dulu'}
                  </Text>
                </Tap>

                <Tap
                  style={styles.streak}
                  onPress={() => nav.push('quest')}
                  accessibilityLabel={streak ? `Streak ${streak} hari beruntun` : 'Belum ada streak. Buka quest'}
                >
                  <AngkaGulir nilai={streak} ingat="affili.streak.home" getar style={styles.streakAngka} />
                  <Text style={styles.streakLabel}>{streak ? 'hari\nberuntun' : 'mulai\nstreak'}</Text>
                </Tap>
              </>
            )}
          </View>
        </View>

        {FITUR.kartuSegera ? (
          <KartuMasterClass />
        ) : (
          // Dashboard ringkas. Sengaja BUKAN satu tombol besar: VoiceOver nggak
          // bisa masuk ke pilihan periode di dalam tombol. Jadi yang bisa
          // diketuk buat buka layar penuhnya: tombol "Detail" dan area angka.
          <View style={styles.dash}>
            <View style={styles.dashKepala}>
              <View style={styles.dashJudulBox}>
                <Text style={styles.dashJudul} accessibilityRole="header">
                  Dashboard
                </Text>
                <Text style={styles.dashSub} numberOfLines={1}>
                  {labelRentang(rentangDash)}
                </Text>
              </View>
              <Tap style={styles.dashBuka} onPress={bukaDash} accessibilityLabel="Buka dashboard lengkap">
                <Text style={styles.dashBukaTeks}>Detail</Text>
                <View style={styles.balik}>
                  <StrokeIcon name="back" size={16} color={WARNA.aksen} strokeWidth={2.4} />
                </View>
              </Tap>
            </View>

            <View style={styles.dashSegmen}>
              <Segmen
                kecil
                judul="Periode dashboard"
                opsi={PERIODE_RINGKAS}
                nilai={periode}
                onPilih={setPeriode}
                label={(p) => LABEL_PERIODE[p]}
              />
            </View>

            <Tap
              style={styles.dashIsi}
              onPress={bukaDash}
              accessibilityLabel={`${namaDash}: ${dash.dibuat} script dibuat, ${dash.direkam} video direkam, ${dash.jadwal} jadwal syuting`}
              accessibilityHint="Buka dashboard lengkap"
            >
              <View style={styles.dashAngka}>
                {(
                  [
                    [dash.dibuat, 'dibuat', WARNA_SERI.dibuat],
                    [dash.direkam, 'direkam', WARNA_SERI.direkam],
                    [dash.jadwal, 'jadwal', null],
                  ] as const
                ).map(([n, label, warna]) => (
                  <View key={label} style={styles.dashKolom}>
                    <Text style={styles.dashNum}>{n}</Text>
                    <View style={styles.dashLabelBaris}>
                      {/* Kotak warna = legenda chart di bawahnya. "jadwal"
                          nggak punya batang, jadi nggak dikasih kotak. */}
                      {warna ? <View style={[styles.dashKotak, { backgroundColor: warna }]} /> : null}
                      <Text style={styles.dashLabel}>{label}</Text>
                    </View>
                  </View>
                ))}
              </View>

              <View style={styles.dashArea}>
                {chartDash ? (
                  <ChartBatang ember={chartDash.ember} tinggi={PLOT_DASH} kosong="Belum ada aktivitas" />
                ) : sesiHariIni.length ? (
                  <>
                    {sesiHariIni.slice(0, MAKS_SESI).map(({ script, status }) => (
                      <View key={script.id} style={styles.dashSesi}>
                        <Text style={styles.dashJam}>{jamTampil(script)}</Text>
                        <Text style={styles.dashProduk} numberOfLines={1}>
                          {script.produk}
                        </Text>
                        <ChipStatus status={status} />
                      </View>
                    ))}
                    {sesiHariIni.length > MAKS_SESI ? (
                      <Text style={styles.dashLagi}>+{sesiHariIni.length - MAKS_SESI} jadwal lagi</Text>
                    ) : null}
                  </>
                ) : (
                  <Text style={styles.dashKosong}>Belum ada jadwal syuting hari ini</Text>
                )}
              </View>
            </Tap>
          </View>
        )}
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
    fontFamily: FONT.extrabold,
    fontSize: 18,
    lineHeight: 22,
    color: '#111',
    letterSpacing: -0.3,
  },
  helloSub: { fontFamily: FONT.regular, fontSize: 12.5, lineHeight: 17, color: '#67625a', marginTop: 2 },
  searchBtn: {
    width: 52,
    height: 52,
    borderRadius: 26,
    flexShrink: 0,
    backgroundColor: '#fbf9f4',
    alignItems: 'center',
    justifyContent: 'center',
    boxShadow: SHADOW.sm,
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
    fontFamily: FONT.extrabold,
    fontSize: 36,
    lineHeight: 38,
    color: '#ffffff',
    letterSpacing: -0.5,
  },
  heroSearch: {
    marginTop: 20,
    // Navy tembus 29%, bukan putih 20%: teks putih di atas putih-tembus cuma
    // 2:1. Gelapnya pas 4.5:1 dan masih kebaca sebagai pil kaca.
    backgroundColor: 'rgba(11,42,85,.29)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,.3)',
    borderRadius: RADIUS.pill,
    // 46 & 58%, bukan 52 & 66%: di acuan, pil-nya jelas lebih ramping dari
    // judulnya. Yang gede sendiri bikin kartunya kebaca penuh sesak.
    minHeight: 46,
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
    fontFamily: FONT.medium,
    fontStyle: 'italic',
    color: '#ffffff',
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
    fontFamily: FONT.extrabold,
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
    boxShadow: SHADOW.sm,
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
  dayBadgeText: { fontFamily: FONT.bold, color: '#fff', fontSize: 11, lineHeight: 14 },
  dayName: { fontFamily: FONT.bold, fontSize: 14, color: '#377689' },
  dayNum: { fontFamily: FONT.semibold, fontSize: 19, color: '#8e6724' },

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
    fontFamily: FONT.extrabold,
    fontSize: 32,
    lineHeight: 34,
    color: '#ab7722',
    letterSpacing: -0.8,
  },
  // #bd9450 di atas #f6e0ba cuma ~2:1 — kebaca "clean" di Figma, nggak kebaca
  // di tangan. Digelapin sampai lewat 4.5:1.
  questSub: {
    fontFamily: FONT.semibold,
    fontSize: 12,
    lineHeight: 17,
    color: '#7e6028',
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
  progressText: { fontFamily: FONT.bold, textAlign: 'center', color: '#5f410c', fontSize: 13, fontVariant: ['tabular-nums'] },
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
  rightCol: { flex: 1, gap: S.md },
  // Kartu kanan atas (slot News lama). Ukuran & letak maskot sama persis,
  // jadi bento-nya nggak geser sedikit pun.
  rekam: {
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
  rekamTitle: { fontFamily: FONT.extrabold, fontSize: 32, lineHeight: 34, color: '#17708a', letterSpacing: -0.8 },
  rekamProduk: { fontFamily: FONT.bold, fontSize: 15, lineHeight: 19, color: '#0f4f57', marginTop: S.xs },
  rekamCharBox: { flex: 1, minHeight: 96, marginTop: 6, marginHorizontal: -16 },
  /**
   * Kakinya mendarat di tepi BAWAH kartu, bukan di dasar kotaknya: `bottom`
   * minus = tinggi pil jadwal (22) + padding bawah kartu (12). Pilnya numpuk di
   * atas kaki, sama kayak susunan kartu sebelumnya. Asetnya udah dipangkas
   * pas badan (rekam-char.webp), jadi nggak ada ruang kosong yang mesti diakalin.
   */
  rekamChar: {
    position: 'absolute',
    left: 4,
    right: 4,
    top: 0,
    bottom: -34,
  },
  /**
   * Jadwal script berikutnya, nempel di dasar kartu. zIndex wajib: maskotnya
   * `absolute` dan di web elemen absolute digambar DI ATAS saudara biasa —
   * tanpa ini sepatunya nutupin pil.
   */
  pil: {
    position: 'relative',
    zIndex: 1,
    alignSelf: 'center',
    maxWidth: '100%',
    fontFamily: FONT.bold,
    fontSize: 12,
    lineHeight: 16,
    color: '#1d5f66',
    // .85, bukan .7: pilnya numpuk di atas kaki maskot, dan sepatu pink yang
    // tembus pandang di belakang teks bikin pilnya kelihatan kotor.
    backgroundColor: 'rgba(255,255,255,.85)',
    paddingHorizontal: S.sm + 2,
    paddingVertical: 3,
    borderRadius: RADIUS.pill,
    overflow: 'hidden',
    fontVariant: ['tabular-nums'],
  },
  /** Jadwalnya udah lewat tapi belum direkam: merah, biar kebaca PR yang telat. */
  pilKelewat: { color: '#a33a24' },

  // Kartu kanan bawah (slot PRO PLAN lama): angka besar + label dua baris.
  streak: {
    height: PENDEK_H,
    backgroundColor: PALET.pro,
    borderRadius: CARD_RADIUS,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: S.sm + 2,
    overflow: 'hidden',
    boxShadow: '0 12px 24px -12px rgba(230,150,40,.55)',
  },
  // Teks GELAP di oren: putih di #eba562 cuma 2.1:1.
  streakAngka: {
    fontFamily: FONT.extrabold,
    fontSize: 36,
    lineHeight: 40,
    color: WARNA.labelDiOren,
    letterSpacing: -1,
    fontVariant: ['tabular-nums'],
  },
  streakLabel: { fontFamily: FONT.bold, fontSize: 13, lineHeight: 16, color: WARNA.labelDiOren },

  /**
   * Kartu lebar (slot Master Class lama). PUTIH, bukan pastel kayak kartu
   * bento di atasnya: warna batang chart diuji cuma lolos kontras di atas putih
   * — oren "direkam" jatuh ke 2.2:1 di biru muda. Datanya yang berwarna,
   * kartunya diem.
   */
  dash: {
    marginTop: S.md,
    marginHorizontal: GUTTER,
    padding: S.lg + 2,
    backgroundColor: '#ffffff',
    borderRadius: CARD_RADIUS,
    boxShadow: SHADOW.md,
  },
  dashKepala: { flexDirection: 'row', alignItems: 'center', gap: S.md },
  dashJudulBox: { flex: 1, minWidth: 0 },
  dashJudul: { fontFamily: FONT.extrabold, fontSize: 24, lineHeight: 30, color: '#1c5893', letterSpacing: -0.5 },
  dashSub: { fontFamily: FONT.semibold, fontSize: 13, lineHeight: 18, color: INK.muted },
  // Tombol teks, tapi area sentuhnya tetap 44pt.
  dashBuka: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    minHeight: TAP,
    paddingLeft: S.md,
    paddingRight: S.sm,
    marginRight: -S.sm,
    borderRadius: RADIUS.pill,
  },
  dashBukaTeks: { fontFamily: FONT.bold, fontSize: 14, color: WARNA.aksen },
  dashSegmen: { marginTop: S.md },
  dashIsi: { marginTop: S.lg },
  dashAngka: { flexDirection: 'row' },
  dashKolom: { flex: 1, alignItems: 'center' },
  // Angka proporsional (bawaan font), bukan tabular: angka besar yang berdiri
  // sendiri kelihatan renggang kalau tiap digitnya dipaksa selebar "0".
  dashNum: { fontFamily: FONT.extrabold, fontSize: 28, lineHeight: 32, color: INK.title },
  dashLabelBaris: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 2 },
  dashKotak: { width: 9, height: 9, borderRadius: 2.5 },
  dashLabel: { fontFamily: FONT.semibold, fontSize: 13, lineHeight: 18, color: INK.body },
  dashArea: { height: AREA_DASH, marginTop: S.lg, justifyContent: 'center' },
  dashSesi: { flexDirection: 'row', alignItems: 'center', gap: S.md, height: 32 },
  dashJam: { fontFamily: FONT.bold, fontSize: 14, color: INK.title, fontVariant: ['tabular-nums'] },
  dashProduk: { flex: 1, minWidth: 0, fontFamily: FONT.semibold, fontSize: 14, color: INK.body },
  dashLagi: { fontFamily: FONT.semibold, fontSize: 13, lineHeight: 18, color: INK.muted, marginTop: 2 },
  dashKosong: { fontFamily: FONT.semibold, fontSize: 14, lineHeight: 20, color: INK.muted, textAlign: 'center' },
});
