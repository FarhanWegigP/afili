import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import BackButton from '../components/BackButton';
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
import { FONT, GUTTER, INK, RADIUS, S, VERT } from '../theme';

const PURPLE = '#5a63e8';

/** Warna per baris weekly quest — urutannya ngikutin weeklyQuest(). */
const LOOK = [
  { accent: '#3f6fe0', bar: ['#5b8def', '#3f6fe0'] as const, tagBg: '#e3ecfb' },
  { accent: '#4b54dd', bar: ['#6b73ee', '#4b54dd'] as const, tagBg: '#e7e8fb' },
  { accent: '#ef8f1f', bar: ['#f5a623', '#ef8f1f'] as const, tagBg: '#fdefd8' },
  { accent: '#28a8e6', bar: ['#39c0f0', '#28a8e6'] as const, tagBg: '#dff2fb' },
];

export default function QuestScreen({ nav }: { nav: Nav }) {
  const insets = useSafeAreaInsets();
  const { scripts } = useStore();

  const daily = dailyQuest(scripts);
  const streak = streakOf(scripts);
  const reward = streakReward(streak);
  const weekly = weeklyQuest(scripts).map((g, i) => ({ ...g, ...LOOK[i] }));

  return (
    <ScrollView
      style={styles.screen}
      // flexGrow: board putih ngisi sisa layar, biar nggak ada pita krem
      // nyangkut di bawahnya waktu progresnya masih sedikit.
      contentContainerStyle={[styles.scroll, { paddingTop: insets.top }]}
      showsVerticalScrollIndicator={false}
    >
      {/* Bounce bawah: board putih diterusin ke bawah layar. */}
      <View style={styles.bounceBottom} />

      {/* Panggung maskot */}
      <View style={styles.header}>
        <BackButton variant="warm" onPress={nav.canBack ? nav.back : () => nav.select('home')} />
        {/* ponytail: gradient vertikal jadi pengganti glow radial di desain —
            expo-linear-gradient nggak punya mode radial, dan di ukuran segini
            jatuhnya kebaca sama. */}
        <LinearGradient
          {...VERT}
          colors={['rgba(246,236,218,0)', '#eddaad', '#e9d29a']}
          locations={[0, 0.55, 1]}
          style={styles.glow}
        />
        <Image
          source={require('../assets/mascots/quest-mascot.webp')}
          style={styles.mascot}
          contentFit="contain"
          contentPosition="bottom"
        />
        <View style={styles.streakBadge}>
          <Text style={styles.streakNum}>{streak}</Text>
          <Text style={styles.streakLabel}>hari{'\n'}beruntun</Text>
        </View>
      </View>

      <View style={[styles.board, { paddingBottom: insets.bottom + S.xxxl }]}>
        <View style={styles.boardHead}>
          <View style={styles.boardTitleRow}>
            <Text style={styles.boardTitle}>Goal board</Text>
            <GoalBoardIcon />
          </View>
          <Pressable style={styles.calBtn} onPress={() => nav.select('calendar')}>
            <CalendarIcon size={19} color={PURPLE} />
            <Text style={styles.calBtnText}>Calendar</Text>
          </Pressable>
        </View>

        {/* Daily quest — inti sistemnya, jadi ditaruh paling atas */}
        <View style={[styles.section, daily.done && styles.sectionDone]}>
          <View style={styles.sectionHead}>
            <Text style={styles.sectionTitle}>Daily quest</Text>
            <Text style={[styles.sectionTag, daily.done && styles.sectionTagDone]}>
              {daily.done ? 'BERES' : `${daily.items.filter((i) => i.now >= i.target).length}/2`}
            </Text>
          </View>
          {daily.items.map((i) => {
            const ok = i.now >= i.target;
            return (
              <Pressable
                key={i.id}
                style={styles.task}
                onPress={() => nav.select(i.id === 'script' ? 'create' : 'record')}
              >
                <View style={[styles.tick, ok && styles.tickOn]}>
                  {ok ? <CheckIcon size={14} color="#fff" /> : null}
                </View>
                <Text style={[styles.taskText, ok && styles.taskTextOn]}>{i.title}</Text>
                <Text style={styles.taskCount}>
                  {Math.min(i.now, i.target)}/{i.target}
                </Text>
              </Pressable>
            );
          })}
          <Text style={styles.dailyNote}>
            {daily.done
              ? `Aman. Streak jalan terus — ${reward.sisa === STREAK_MILESTONE ? STREAK_MILESTONE : reward.sisa} hari lagi ke hadiah.`
              : 'Beresin dua-duanya hari ini biar streak nambah 1.'}
          </Text>
        </View>

        {/* Progres ke hadiah mingguan */}
        <View style={styles.section}>
          <View style={styles.sectionHead}>
            <Text style={styles.sectionTitle}>Hadiah streak</Text>
            <Text style={styles.sectionSub}>
              {reward.tercapai > 0 ? `${reward.tercapai} kupon kekumpul` : 'belum ada kupon'}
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
              {STREAK_MILESTONE} hari beruntun = diskon subscription bulan depan.
            </Text>
          </View>
        </View>

        {/* Weekly quest */}
        <Text style={styles.weeklyHead}>Quest minggu ini</Text>
        <View style={styles.goals}>
          {weekly.map((g) => {
            const pct = Math.min(100, Math.round((g.now / g.target) * 100));
            const selesai = g.now >= g.target;
            return (
              <View key={g.index} style={[styles.goal, selesai ? styles.goalFilled : styles.goalOutlined]}>
                <View style={styles.goalHead}>
                  <View style={styles.goalTitleRow}>
                    <Text style={[styles.goalIndex, { color: g.accent }]}>{g.index}</Text>
                    <Text style={styles.goalTitle} numberOfLines={1}>
                      {g.title}
                    </Text>
                  </View>
                  <Text style={[styles.goalTag, { color: g.accent, backgroundColor: g.tagBg }]}>
                    {selesai ? 'DONE' : `${pct}%`}
                  </Text>
                </View>
                <View style={styles.goalBarRow}>
                  <View style={styles.goalTrack}>
                    <LinearGradient
                      colors={g.bar}
                      start={{ x: 0, y: 0.5 }}
                      end={{ x: 1, y: 0.5 }}
                      style={[styles.goalFill, { width: `${pct}%` }]}
                    />
                  </View>
                  <Text style={styles.goalValue}>
                    {g.now} / {g.target}
                  </Text>
                </View>
              </View>
            );
          })}
        </View>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#f6ecda' },
  scroll: { flexGrow: 1 },
  bounceBottom: {
    position: 'absolute',
    left: 14,
    right: 14,
    bottom: -600,
    height: 600,
    backgroundColor: '#fff',
  },

  header: { height: 290 },
  glow: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 120 },
  mascot: { position: 'absolute', alignSelf: 'center', top: -4, width: 265, height: 285, zIndex: 2 },
  streakBadge: {
    position: 'absolute',
    right: GUTTER,
    top: S.sm,
    zIndex: 3,
    minWidth: 76,
    alignItems: 'center',
    paddingVertical: S.md,
    paddingHorizontal: S.md,
    borderRadius: RADIUS.card,
    backgroundColor: '#fffdf8',
    boxShadow: '0 8px 18px -8px rgba(120,100,70,.35)',
  },
  streakNum: { fontFamily: FONT.extrabold, fontSize: 30, lineHeight: 32, color: '#e0932f' },
  streakLabel: {
    fontFamily: FONT.bold,
    fontSize: 10.5,
    lineHeight: 13,
    color: '#a08a63',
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
  boardTitle: { fontFamily: FONT.extrabold, fontSize: 26, color: '#2c2f5a', letterSpacing: -0.4 },
  calBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: S.sm - 1,
    height: 40,
    paddingHorizontal: S.md + 3,
    borderWidth: 1.5,
    borderColor: '#e7e9f5',
    borderRadius: RADIUS.chip,
    backgroundColor: '#fff',
    boxShadow: '0 3px 10px -5px rgba(90,80,120,.3)',
  },
  calBtnText: { fontFamily: FONT.bold, fontSize: 15, color: '#3f3f4d' },

  section: {
    marginTop: S.xl,
    borderRadius: RADIUS.card,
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
  sectionTitle: { fontFamily: FONT.extrabold, fontSize: 18, color: '#26262e' },
  sectionSub: { fontFamily: FONT.semibold, fontSize: 13, color: INK.muted },
  sectionTag: {
    fontFamily: FONT.extrabold,
    fontSize: 12,
    letterSpacing: 0.4,
    color: PURPLE,
    backgroundColor: '#eceefb',
    paddingHorizontal: S.md - 2,
    paddingVertical: S.xs + 1,
    borderRadius: RADIUS.chip - 4,
    overflow: 'hidden',
  },
  sectionTagDone: { color: '#2f9e6b', backgroundColor: '#dff3e9' },

  task: { flexDirection: 'row', alignItems: 'center', gap: S.md, paddingVertical: S.md - 2 },
  tick: {
    width: 26,
    height: 26,
    borderRadius: 13,
    borderWidth: 2,
    borderColor: '#dcdfe9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  tickOn: { backgroundColor: '#2f9e6b', borderColor: '#2f9e6b' },
  taskText: { flex: 1, fontFamily: FONT.bold, fontSize: 15.5, color: '#3a3f45' },
  taskTextOn: { color: '#7c8a83', textDecorationLine: 'line-through' },
  taskCount: { fontFamily: FONT.bold, fontSize: 13, color: INK.muted },
  dailyNote: {
    fontFamily: FONT.regular,
    fontSize: 12.5,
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
    fontSize: 12.5,
    lineHeight: 18,
    color: INK.muted,
    marginTop: S.md,
  },

  weeklyHead: {
    fontFamily: FONT.extrabold,
    fontSize: 18,
    color: '#26262e',
    marginTop: S.xxl,
    marginBottom: S.md,
  },
  goals: { gap: S.md },
  goal: { borderRadius: RADIUS.card, paddingHorizontal: S.xl, paddingVertical: S.lg + 2 },
  // Sama kayak kartu timeline: tanpa garis tepi, sudutnya nggak kebaca.
  goalFilled: { backgroundColor: '#f7f8fc', borderWidth: 1, borderColor: '#e8eaf1' },
  goalOutlined: { backgroundColor: '#fff', borderWidth: 1, borderColor: '#e8eaf1' },
  goalHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: S.md },
  goalTitleRow: { flexDirection: 'row', alignItems: 'baseline', gap: S.md - 1, flexShrink: 1 },
  goalIndex: { fontFamily: FONT.extrabold, fontSize: 14, letterSpacing: 0.5 },
  goalTitle: { fontFamily: FONT.extrabold, fontSize: 19, color: '#26262e', letterSpacing: -0.3, flexShrink: 1 },
  goalTag: {
    fontFamily: FONT.extrabold,
    fontSize: 12.5,
    letterSpacing: 0.4,
    paddingHorizontal: S.md - 1,
    paddingVertical: S.xs + 1,
    borderRadius: RADIUS.chip - 3,
    overflow: 'hidden',
  },
  goalBarRow: { flexDirection: 'row', alignItems: 'center', gap: S.md, marginTop: S.md + 2 },
  goalTrack: { flex: 1, height: 8, borderRadius: 6, backgroundColor: '#eceef4', overflow: 'hidden' },
  goalFill: { height: 8, borderRadius: 6 },
  goalValue: { fontFamily: FONT.bold, fontSize: 13, color: INK.muted },
});
