import { Image } from 'expo-image';
import { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import TabBar from '../components/TabBar';
import Tap from '../components/Tap';
import { KartuMasterClass, KartuNews, KartuPro } from '../components/KartuSegera';
import { CalendarIcon, StrokeIcon } from '../components/icons';
import { useAuth } from '../lib/auth';
import { FITUR } from '../lib/config';
import { addDays, fmtShort, fromISO, greeting, todayISO, toISO, WEEKDAYS, weekOf } from '../lib/date';
import { countsByDate, nextToRecord, questPct, stats, useStore, weeklyQuest } from '../lib/store';
import { geserSamping } from '../lib/swipe';
import type { Nav } from '../navigation';
import { CARD_RADIUS, FONT, GUTTER, PALET, RADIUS, S, SHADOW, tabBarClearance, WARNA } from '../theme';

/** Tinggi kartu pendek di kolom kanan (Streak). */
const PENDEK_H = 84;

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

  // Kartu "Minggu ini": angka yang sama dengan quest mingguan (Senin-Minggu).
  const [qDibuat, qDirekam, qTerjadwal] = weeklyQuest(scripts);
  const rekapMinggu = { dibuat: qDibuat.now, direkam: qDirekam.now, terjadwal: qTerjadwal.now };

  const pct = questPct(scripts);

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
        </View>


        {/* Bento: Quest tinggi di kiri, Rekam + Streak numpuk di kanan, terus
            Minggu ini ngebentang selebar dua-duanya di bawah. Kartu "segera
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
                  <View style={styles.rekamCharBox}>
                    <Image
                      source={require('../assets/mascots/news-char.webp')}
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
                  <Text style={styles.streakAngka}>{streak}</Text>
                  <Text style={styles.streakLabel}>{streak ? 'hari\nberuntun' : 'mulai\nstreak'}</Text>
                </Tap>
              </>
            )}
          </View>
        </View>

        {FITUR.kartuSegera ? (
          <KartuMasterClass />
        ) : (
          // Rekap minggu ini: tiga angka yang sama kayak quest mingguan, biar
          // kerasa gerak tanpa harus buka layar Quest.
          <Tap
            style={styles.minggu}
            onPress={() => nav.select('calendar')}
            accessibilityLabel={`Minggu ini: ${rekapMinggu.dibuat} script dibuat, ${rekapMinggu.direkam} direkam, ${rekapMinggu.terjadwal} terjadwal`}
          >
            <Text style={styles.mingguTitle}>Minggu ini</Text>
            <View style={styles.mingguAngka}>
              {(
                [
                  [rekapMinggu.dibuat, 'dibuat'],
                  [rekapMinggu.direkam, 'direkam'],
                  [rekapMinggu.terjadwal, 'terjadwal'],
                ] as const
              ).map(([n, label]) => (
                <View key={label} style={styles.mingguKolom}>
                  <Text style={styles.mingguNum}>{n}</Text>
                  <Text style={styles.mingguLabel}>{label}</Text>
                </View>
              ))}
            </View>
            <Image
              source={require('../assets/mascots/master-char.webp')}
              style={styles.mingguChar}
              contentFit="contain"
            />
          </Tap>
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
  rekamChar: {
    position: 'absolute',
    left: -4,
    right: -4,
    bottom: -36,
    height: 196,
    transform: [{ scale: 0.85 }],
    transformOrigin: 'bottom center',
  },
  /** Jadwal script berikutnya, nempel di dasar kartu. */
  pil: {
    alignSelf: 'center',
    maxWidth: '100%',
    fontFamily: FONT.bold,
    fontSize: 12,
    lineHeight: 16,
    color: '#1d5f66',
    backgroundColor: 'rgba(255,255,255,.7)',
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

  // Kartu lebar (slot Master Class lama): judul, tiga angka, ilustrasi.
  minggu: {
    alignItems: 'center',
    marginTop: S.md,
    marginHorizontal: GUTTER,
    paddingTop: S.xl + 2,
    paddingBottom: S.xl,
    paddingHorizontal: S.xl + 6,
    backgroundColor: PALET.biruMuda,
    borderRadius: CARD_RADIUS,
    overflow: 'hidden',
    boxShadow: '0 12px 24px -12px rgba(78,130,190,.42)',
  },
  mingguTitle: {
    fontFamily: FONT.extrabold,
    fontSize: 30,
    lineHeight: 36,
    color: '#1c5893',
    letterSpacing: -0.6,
    textAlign: 'center',
  },
  mingguAngka: { flexDirection: 'row', alignSelf: 'stretch', marginTop: S.md },
  mingguKolom: { flex: 1, alignItems: 'center' },
  mingguNum: {
    fontFamily: FONT.extrabold,
    fontSize: 28,
    lineHeight: 32,
    color: '#1c5893',
    fontVariant: ['tabular-nums'],
  },
  mingguLabel: { fontFamily: FONT.semibold, fontSize: 13, lineHeight: 18, color: '#2a6091' },
  // Sama kayak ilustrasi Master Class: rasio dari lebar kartu, digeser dikit
  // ke kanan karena isi gambarnya condong ke kiri.
  mingguChar: {
    alignSelf: 'stretch',
    marginTop: S.lg,
    aspectRatio: 700 / 410,
    transform: [{ translateX: 12 }],
  },
});
