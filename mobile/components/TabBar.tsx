import { LinearGradient } from 'expo-linear-gradient';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import Tap from './Tap';
import type { Screen } from '../navigation';
import { VERT } from '../theme';
import { CalendarIcon, CameraIcon, HomeIcon } from './icons';

/** `label` = yang dibacain VoiceOver. Tab-nya cuma ikon, jadi tanpa ini
 *  tiga tombol paling sering dipencet itu kebaca "tombol" doang. */
type Tab = { key: Screen; Icon: typeof HomeIcon; label: string };

const TABS: Tab[] = [
  { key: 'calendar', Icon: CalendarIcon, label: 'Kalender' },
  { key: 'home', Icon: HomeIcon, label: 'Beranda' },
  { key: 'record', Icon: CameraIcon, label: 'Rekam' },
];

export default function TabBar({
  active,
  onSelect,
}: {
  active: Screen;
  onSelect: (s: Screen) => void;
}) {
  const insets = useSafeAreaInsets();

  return (
    <LinearGradient
      {...VERT}
      colors={['#242424', '#151515']}
      style={[styles.bar, { bottom: insets.bottom + 22 }]}
    >
      {TABS.map(({ key, Icon, label }) =>
        key === active ? (
          <View
            key={key}
            style={styles.activeCell}
            accessible
            accessibilityRole="tab"
            accessibilityLabel={label}
            accessibilityState={{ selected: true }}
          >
            <Icon size={26} color="#1c1c1c" />
          </View>
        ) : (
          <Tap
            key={key}
            style={styles.cell}
            onPress={() => onSelect(key)}
            accessibilityRole="tab"
            accessibilityLabel={label}
          >
            <Icon size={27} color="#f2f2f2" />
          </Tap>
        ),
      )}
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  bar: {
    position: 'absolute',
    alignSelf: 'center',
    borderRadius: 44,
    height: 72,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingHorizontal: 16,
    boxShadow:
      '0 16px 30px -8px rgba(0,0,0,.4), inset 0 1px 0 rgba(255,255,255,.06)',
  },
  cell: { width: 56, height: 56, alignItems: 'center', justifyContent: 'center' },
  activeCell: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: '#f0eee7',
    alignItems: 'center',
    justifyContent: 'center',
    boxShadow: '0 4px 10px rgba(0,0,0,.3)',
  },
});
