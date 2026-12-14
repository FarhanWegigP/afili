import { Image } from 'expo-image';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import AngkaGulir from '../components/AngkaGulir';
import BackButton from '../components/BackButton';
import PudarAtas, { usePudarScroll } from '../components/PudarAtas';
import Tap from '../components/Tap';
import CentangGambar from '../components/CentangGambar';
import { CalendarIcon, CheckIcon, GiftIcon, GoalBoardIcon } from '../components/icons';
import {
  dailyQuest,
  STREAK_MILESTONE,
  streakOf,
  streakReward,
  useStore,
  weeklyQuest,
} from '../lib/store';
import type { Nav } from '../navigation';
import { FONT, TEKS, GUTTER, INK, RADIUS, S, TAP, WARNA } from '../theme';

/** Ungu Quest. #5a63e8 cuma 4.2:1 sebagai teks di chip-nya. */
const PURPLE = '#4d57e6';
/** Krem bukit — dan dasar layar, karena bukitnya nerusin ke situ. Satu tempat. */
const KREM = '#f9e1b5';
/** Hijau beres. Lebih gelap dari dulu: angka putih di atasnya butuh 4.5:1. */
const GREEN = '#28855a';

/** Tinggi panggung maskot. */
const HEADER = 290;
/** Ruang cadangan buat ditarik-mentok di atas — isinya warna langit yang sama. */
const ATAS = 260;

/**
 * Bukit krem tempat maskotnya berdiri — kubah, bukan bidang rata.
 *
 * `RADIUS` disetel PAS setengah lebar bentuknya (390 + 2x152 = 694), jadi dua
 * sudut atasnya ketemu di tengah dan jadi satu busur utuh — nggak ada bagian
 * datar nyempil yang bikin kubahnya kelihatan gepeng.
 *
 * Yang nentuin TUMPUL atau BUNDER itu radiusnya, bukan tingginya: makin gede
 * radius, makin landai busurnya. 240 kerasa kelewat bunder — tepinya nyemplung
 * 100pt dari puncak. 347 nurunin itu ke 60pt, dan sekalian bikin bentuknya jauh
 * lebih seragam antar ukuran HP (dulu 6-63pt, sekarang 25-56pt).
 *
 * `PUNCAK` = tinggi titik tengahnya di atas board; tepinya mendarat ~40pt di
 * atas board.
 *
 * `LEBIH_BAWAH` manjangin kotaknya ke bawah lewat batas header. Ini keharusan,
 * bukan hiasan: radius sudut dipangkas sistem kalau kotaknya lebih pendek dari
 * radiusnya sendiri — kotak setinggi 100 nggak akan pernah ngasih lengkung
 * beradius 347. Sisanya kepotong `overflow: hidden`, dan di bawah situ warnanya
 * sama persis, jadi nggak ada yang keliatan.
 */
const BUKIT = { PUNCAK: 100, LEBIH_BAWAH: 260, LEBAR_LEBIH: 152, RADIUS: 347 };

export default function QuestScreen({ nav }: { nav: Nav }) {
  const insets = useSafeAreaInsets();
  const { scripts } = useStore();

  const daily = dailyQuest(scripts);
  const streak = streakOf(scripts);
  const reward = streakReward(streak);
  const weekly = weeklyQuest(scripts);
  const pudar = usePudarScroll(120);

  return (
    <View style={styles.screen}>
    <ScrollView
      style={styles.screen}
      // flexGrow: board putih ngisi sisa layar, biar nggak ada pita krem
      // nyangkut di bawahnya waktu progresnya masih sedikit.
      contentContainerStyle={[styles.scroll, { paddingTop: insets.top }]}
      showsVerticalScrollIndicator={false}
      onScroll={pudar.onScroll}
      scrollEventThrottle={16}
    >
      {/* Bounce bawah: board putih diterusin ke bawah layar. */}
      <View style={styles.bounceBottom} />

      {/* Panggung maskot: langit polos + bukit krem berpunggung bulat.
          Dulu ini satu gradien vertikal dari krem pucat ke krem tua. Kelemahan
          gradien di sini bukan warnanya, tapi nggak adanya BENTUK — maskotnya
          kelihatan ngambang di kabut, bukan berdiri di atas sesuatu. Dua bidang
          rata plus satu lengkung ngasih pijakan yang jelas, dan warna bukitnya
          sama persis sama dasar layar, jadi pita 14px di kiri-kanan board
          nyambung tanpa batas.
          Headernya diterusin ATAS px ke atas biar ditarik mentok nggak nongol
          pita warna lain. */}
      <View style={[styles.header, { height: ATAS + HEADER, marginTop: -ATAS }]}>
        <View style={styles.langit} />
        <View
          style={[
            styles.bukit,
            {
              top: ATAS + HEADER - BUKIT.PUNCAK,
              bottom: -BUKIT.LEBIH_BAWAH,
              left: -BUKIT.LEBAR_LEBIH,
              right: -BUKIT.LEBAR_LEBIH,
              borderTopLeftRadius: BUKIT.RADIUS,
              borderTopRightRadius: BUKIT.RADIUS,
            },
          ]}
        />
        <Image
          source={require('../assets/mascots/quest-mascot.webp')}
          style={[styles.mascot, { top: ATAS - 4 }]}
          contentFit="contain"
          contentPosition="bottom"
        />
        <View style={[styles.streakBadge, { top: ATAS + S.sm }]}>
          <AngkaGulir nilai={streak} ingat="affili.streak.quest" style={styles.streakNum} />
          <Text style={styles.streakLabel}>hari{'\n'}beruntun</Text>
        </View>
      </View>

      <View style={[styles.board, { paddingBottom: insets.bottom + S.xxxl }]}>
        <View style={styles.boardHead}>
          <View style={styles.boardTitleRow}>
            <Text style={styles.boardTitle}>Papan target</Text>
            <GoalBoardIcon />
          </View>
          <Tap style={styles.calBtn} onPress={() => nav.select('calendar')}>
            <CalendarIcon size={19} color={PURPLE} />
            <Text style={styles.calBtnText}>Kalender</Text>
          </Tap>
        </View>

        {/* Daily quest — inti sistemnya, jadi ditaruh paling atas */}
        <View style={[styles.section, daily.done && styles.sectionDone]}>
          <View style={styles.sectionHead}>
            <Text style={styles.sectionTitle}>Quest harian</Text>
            <Text style={[styles.sectionTag, daily.done && styles.sectionTagDone]}>
              {daily.done ? 'Beres' : `${daily.items.filter((i) => i.now >= i.target).length}/2`}
            </Text>
          </View>
          {daily.items.map((i) => {
            const ok = i.now >= i.target;
            return (
              <Tap
                key={i.id}
                style={styles.task}
                // PUSH, bukan select: tugasnya dibuka DARI Quest, jadi baliknya
                // harus ke Quest juga. `select` ganti tumpukannya, dan back-nya
                // nyasar ke Home — kelihatan kayak progres questnya kelewat.
                onPress={() => nav.push(i.id === 'script' ? 'create' : 'record')}
                accessibilityLabel={`${i.title}, ${Math.min(i.now, i.target)} dari ${i.target}${ok ? ', beres' : ''}`}
              >
                <View style={[styles.tick, ok && styles.tickOn]}>
                  <CentangGambar aktif={ok} size={14} />
                </View>
                <Text style={[styles.taskText, ok && styles.taskTextOn]}>{i.title}</Text>
                <Text style={styles.taskCount}>
                  {Math.min(i.now, i.target)}/{i.target}
                </Text>
              </Tap>
            );
          })}
          <Text style={styles.dailyNote}>
            {daily.done
              ? `${reward.sisa === STREAK_MILESTONE ? STREAK_MILESTONE : reward.sisa} hari lagi ke lencana berikutnya`
              : 'Beresin dua-duanya biar streak nambah'}
          </Text>
        </View>

        {/* Progres ke hadiah mingguan */}
        <View style={styles.section}>
          <View style={styles.sectionHead}>
            <Text style={styles.sectionTitle}>Lencana streak</Text>
            <Text style={styles.sectionSub}>
              {reward.tercapai > 0 ? `${reward.tercapai} lencana kekumpul` : 'belum ada lencana'}
            </Text>
          </View>
          <View style={styles.stepper}>
            <View style={styles.stepRow}>
              <View style={styles.track} />
              <View style={styles.trackFillWrap}>
                <View style={[styles.trackFill, { width: `${reward.pct}%` }]} />
              </View>
              {Array.from({ length: STREAK_MILESTONE }, (_, i) => {
                const done = i < reward.kePos || (reward.tercapai > 0 && reward.kePos === 0);
                const last = i === STREAK_MILESTONE - 1;
                return (
                  <View key={i} style={[styles.step, done ? styles.stepDone : styles.stepTodo]}>
                    {last ? (
                      <GiftIcon size={16} color={done ? '#fff' : '#c3c7d2'} />
                    ) : done ? (
                      <CheckIcon size={13} color="#fff" />
                    ) : null}
                  </View>
                );
              })}
            </View>
            <Text style={styles.rewardNote}>
              {/* Lencana, bukan kupon: janji hadiah dari paket berbayar yang belum
                  rilis = 2.1/3.1.1, alasan klasik ditolak App Store. */}
              Tiap {STREAK_MILESTONE} hari beruntun, kamu dapet 1 lencana.
            </Text>
          </View>
        </View>

        {/* Weekly quest — satu baris = judul, bar progres, sama tanda beres.
            Sengaja nggak pakai ikon/emot per baris dan nggak pakai empat warna
            beda: yang dibaca user cuma "udah berapa dari berapa". */}
        <Text style={styles.weeklyHead}>Quest minggu ini</Text>
        <View style={styles.goals}>
          {weekly.map((g) => {
            const pct = Math.min(100, Math.round((g.now / g.target) * 100));
            const selesai = g.now >= g.target;
            return (
              <View key={g.index} style={styles.goal}>
                <View style={styles.goalMain}>
                  {/* Angka di sebelah judul, bukan di dalam bar: di dalam, teksnya
                      numpuk di batas isian dan kontrasnya jatuh ke 1.1:1. */}
                  <View style={styles.goalHead}>
                    <Text style={styles.goalTitle} numberOfLines={1}>
                      {g.title}
                    </Text>
                    <Text style={styles.goalValue}>
                      {Math.min(g.now, g.target)}/{g.target}
                    </Text>
                  </View>
                  <View style={styles.goalTrack}>
                    <View
                      style={[
                        styles.goalFill,
                        { width: `${pct}%`, backgroundColor: selesai ? GREEN : PURPLE },
                      ]}
                    />
                  </View>
                </View>
                <View style={[styles.goalTick, selesai && styles.goalTickOn]}>
                  <CheckIcon size={14} color={selesai ? '#fff' : '#cdd2de'} />
                </View>
              </View>
            );
          })}
        </View>
      </View>
    </ScrollView>

    {/* Di luar ScrollView biar nggak ikut ketarik pas halaman di-bounce.
        Lihat catatan kembarannya di CalendarScreen. */}
    <PudarAtas warna="#ffffff" tinggi={insets.top + 76} tampil={pudar.tampil} />
    <BackButton
      variant="warm"
      top={insets.top + S.sm}
      onPress={nav.back}
    />
    </View>
  );
}

const styles = StyleSheet.create({
  // Dasar layar = warna PALING BAWAH gradien header, bukan yang paling atas.
  // Ini yang keliatan di pita 14px kiri-kanan board sepanjang halaman; kalau
  // diisi krem pucat, dia beda sama oren tepat di atasnya dan sambungannya
  // kebaca sebagai garis.
  screen: { flex: 1, backgroundColor: KREM },
  scroll: { flexGrow: 1 },
  bounceBottom: {
    position: 'absolute',
    left: 14,
    right: 14,
    bottom: -600,
    height: 600,
    backgroundColor: '#fff',
  },

  header: { overflow: 'hidden' },
  /** Warna di atas bukit. Ini juga yang nongol waktu ditarik-mentok ke atas. */
  langit: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: '#fdf6e7' },
  /** Warnanya WAJIB sama persis sama `screen` — bukitnya nerusin ke dasar layar
   *  yang ngapit board putih, dan beda setipis apa pun kebaca sebagai garis. */
  bukit: { position: 'absolute', backgroundColor: KREM },
  mascot: { position: 'absolute', alignSelf: 'center', width: 265, height: 285, zIndex: 2 },
  streakBadge: {
    position: 'absolute',
    right: GUTTER,
    zIndex: 3,
    minWidth: 76,
    alignItems: 'center',
    paddingVertical: S.md,
    paddingHorizontal: S.md,
    borderRadius: RADIUS.panel,
    backgroundColor: '#fffdf8',
    boxShadow: '0 8px 18px -8px rgba(120,100,70,.35)',
  },
  streakNum: { fontFamily: FONT.extrabold, fontSize: TEKS.judul, lineHeight: 32, color: '#ce821f' },
  streakLabel: {
    fontFamily: FONT.bold,
    fontSize: TEKS.mikro,
    lineHeight: 15,
    color: '#857251',
    textAlign: 'center',
    marginTop: 2,
  },

  board: {
    zIndex: 3,
    marginTop: -4,
    marginHorizontal: 14,
    backgroundColor: '#fff',
    borderTopLeftRadius: 34,
    borderTopRightRadius: 34,
    paddingTop: S.xxl,
    paddingHorizontal: S.xl,
    flexGrow: 1,
    boxShadow: '0 -8px 30px -12px rgba(90,70,40,.14)',
  },
  boardHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  boardTitleRow: { flexDirection: 'row', alignItems: 'center', gap: S.sm },
  boardTitle: { fontFamily: FONT.extrabold, fontSize: TEKS.judulKartu, color: '#2c2f5a', letterSpacing: -0.4 },
  calBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: S.sm - 1,
    height: TAP,
    paddingHorizontal: S.lg,
    borderWidth: 1.5,
    borderColor: '#e7e9f5',
    borderRadius: RADIUS.control,
    backgroundColor: '#fff',
    boxShadow: '0 3px 10px -5px rgba(90,80,120,.3)',
  },
  calBtnText: { fontFamily: FONT.bold, fontSize: TEKS.isi, color: '#3f3f4d' },

  section: {
    marginTop: S.xl,
    borderRadius: RADIUS.panel,
    borderWidth: 1,
    borderColor: '#e8eaf1',
    padding: S.lg,
  },
  sectionDone: { borderColor: '#cfe4d8', backgroundColor: '#f4fbf7' },
  sectionHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: S.md,
  },
  sectionTitle: { fontFamily: FONT.extrabold, fontSize: TEKS.sub, color: '#26262e' },
  sectionSub: { fontFamily: FONT.semibold, fontSize: TEKS.keterangan, color: INK.muted },
  sectionTag: {
    fontFamily: FONT.extrabold,
    fontSize: TEKS.mikro,
    letterSpacing: 0.4,
    color: PURPLE,
    backgroundColor: '#eceefb',
    paddingHorizontal: S.md - 2,
    paddingVertical: S.xs + 1,
    borderRadius: RADIUS.chip - 4,
    overflow: 'hidden',
  },
  sectionTagDone: { color: WARNA.sukses, backgroundColor: '#dff3e9' },

  task: { flexDirection: 'row', alignItems: 'center', gap: S.md, minHeight: TAP, paddingVertical: S.sm },
  tick: {
    width: 26,
    height: 26,
    borderRadius: 13,
    borderWidth: 2,
    borderColor: WARNA.garisKontrol,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tickOn: { backgroundColor: GREEN, borderColor: GREEN },
  taskText: { flex: 1, fontFamily: FONT.bold, fontSize: TEKS.besar, color: '#3a3f45' },
  taskTextOn: { color: INK.muted, textDecorationLine: 'line-through' },
  taskCount: { fontFamily: FONT.bold, fontSize: TEKS.keterangan, color: INK.muted },
  dailyNote: {
    fontFamily: FONT.regular,
    fontSize: TEKS.keterangan,
    lineHeight: 18,
    color: INK.muted,
    marginTop: S.sm,
  },

  stepper: { marginTop: S.xs },
  stepRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  track: { position: 'absolute', left: 16, right: 16, height: 8, borderRadius: 4, backgroundColor: '#e4e6ee' },
  trackFillWrap: { position: 'absolute', left: 16, right: 16, height: 8 },
  trackFill: { height: 8, borderRadius: 4, backgroundColor: PURPLE },
  step: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  stepDone: { backgroundColor: PURPLE, boxShadow: '0 5px 10px -4px rgba(90,99,232,.5)' },
  stepTodo: { backgroundColor: '#fff', borderWidth: 2, borderColor: '#e4e6ee' },
  rewardNote: {
    fontFamily: FONT.regular,
    fontSize: TEKS.keterangan,
    lineHeight: 18,
    color: INK.muted,
    marginTop: S.md,
  },

  weeklyHead: {
    fontFamily: FONT.extrabold,
    fontSize: TEKS.sub,
    color: '#26262e',
    marginTop: S.xxl,
    marginBottom: S.md,
  },
  goals: { gap: S.md },
  goal: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: S.lg,
    borderRadius: RADIUS.panel,
    backgroundColor: '#f8f9fc',
    borderWidth: 1,
    borderColor: '#ecedf4',
    paddingHorizontal: S.xl - 2,
    paddingVertical: S.lg,
  },
  goalMain: { flex: 1 },
  goalHead: { flexDirection: 'row', alignItems: 'baseline', gap: S.sm },
  goalTitle: { flex: 1, fontFamily: FONT.extrabold, fontSize: TEKS.sub, color: '#26262e', letterSpacing: -0.3 },
  goalTrack: {
    marginTop: S.sm + 2,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#e8eaf2',
    overflow: 'hidden',
    justifyContent: 'center',
  },
  goalFill: { position: 'absolute', left: 0, top: 0, bottom: 0, borderRadius: 4 },
  goalValue: { fontFamily: FONT.bold, fontSize: TEKS.keterangan, color: '#5b6376', textAlign: 'center', fontVariant: ['tabular-nums'] },
  goalTick: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#eef0f6',
    alignItems: 'center',
    justifyContent: 'center',
  },
  goalTickOn: { backgroundColor: GREEN },
});
