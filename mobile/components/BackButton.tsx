import { StyleSheet } from 'react-native';

import Tap from './Tap';
import { GUTTER } from '../theme';

import { StrokeIcon } from './icons';

/** `light` matches the blue Calendar/Create headers, `warm` the Quest header. */
export default function BackButton({
  onPress,
  variant = 'light',
  top = 8,
}: {
  onPress: () => void;
  variant?: 'light' | 'warm';
  /** Distance from the top of the positioned parent; pass insets.top + 8 when
   *  the banner runs under the status bar. */
  top?: number;
}) {
  const warm = variant === 'warm';
  return (
    <Tap
      onPress={onPress}
      accessibilityLabel="Kembali"
      hitSlop={8}
      style={[styles.base, warm ? styles.warm : styles.light, { top }]}
    >
      <StrokeIcon
        name="back"
        size={24}
        color={warm ? '#4a4a4a' : '#5a6b7a'}
        strokeWidth={2.6}
      />
    </Tap>
  );
}

const styles = StyleSheet.create({
  base: {
    position: 'absolute',
    zIndex: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // Dua varian dulu 48 vs 56 dan sama-sama left:18 — tombol yang sama persis
  // fungsinya pindah ukuran tiap ganti layar. Sekarang satu ukuran, sejajar
  // gutter (20) kayak konten di bawahnya.
  light: {
    top: 8,
    left: GUTTER,
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#fbfdff',
    boxShadow:
      '0 6px 16px -4px rgba(45,90,140,.28), inset 0 0 0 1px rgba(0,0,0,.02)',
  },
  warm: {
    top: 8,
    left: GUTTER,
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#fbfaf6',
    boxShadow: '0 6px 16px -4px rgba(120,100,70,.24)',
  },
});
