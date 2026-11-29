/**
 * Pressable yang ngasih tanda pas ditekan.
 *
 * iOS bawaan SELALU ngasih umpan balik sentuh — tombol meredup, baris ke-highlight.
 * Tanpa itu ada jeda sepersekian detik di mana user nggak tau ketukannya kena atau
 * nggak, dan app langsung kerasa "web yang dibungkus". Satu komponen ini biar
 * redupnya sama persis di semua layar, bukan tiap tombol nebak sendiri.
 *
 * `tekan` = tombol utama (CTA) ikut mengecil ke 0.96 waktu ditekan. Cuma buat
 * tombol yang sifatnya "aksi" — baris daftar & ikon kecil cukup redup.
 */
import { useRef } from 'react';
import { PEGAS } from '../lib/motion';
import { Animated, Pressable, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';

const PEGAS_TEKAN = { ...PEGAS, useNativeDriver: true } as const;

export default function Tap({
  style,
  dim = 0.55,
  tekan = false,
  ...rest
}: Omit<PressableProps, 'style'> & {
  style?: StyleProp<ViewStyle>;
  /** Opacity waktu ditekan. 1 = matiin efeknya (buat area yang isinya kotak isian). */
  dim?: number;
  /** true = tombol utama: mengecil ke 0.96 waktu ditekan, selain meredup. */
  tekan?: boolean;
}) {
  const skala = useRef(new Animated.Value(1)).current;
  const ke = (v: number) => Animated.spring(skala, { toValue: v, ...PEGAS_TEKAN }).start();

  const tombol = (
    <Pressable
      // Semua Tap itu tombol. Default di sini biar VoiceOver bilang "tombol" di
      // mana pun, tanpa tiap pemanggil inget nulisnya; yang beda boleh nimpa.
      accessibilityRole="button"
      {...rest}
      onPressIn={(e) => {
        if (tekan && !rest.disabled) ke(0.96);
        rest.onPressIn?.(e);
      }}
      onPressOut={(e) => {
        if (tekan) ke(1);
        rest.onPressOut?.(e);
      }}
      style={({ pressed }) => [style, pressed && !rest.disabled && { opacity: dim }]}
    />
  );

  if (!tekan) return tombol;
  return <Animated.View style={{ transform: [{ scale: skala }] }}>{tombol}</Animated.View>;
}
