/**
 * Pressable yang ngasih tanda pas ditekan.
 *
 * iOS bawaan SELALU ngasih umpan balik sentuh — tombol meredup, baris ke-highlight.
 * Tanpa itu ada jeda sepersekian detik di mana user nggak tau ketukannya kena atau
 * nggak, dan app langsung kerasa "web yang dibungkus". Satu komponen ini biar
 * redupnya sama persis di semua layar, bukan tiap tombol nebak sendiri.
 */
import { Pressable, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';

export default function Tap({
  style,
  dim = 0.55,
  ...rest
}: Omit<PressableProps, 'style'> & {
  style?: StyleProp<ViewStyle>;
  /** Opacity waktu ditekan. 1 = matiin efeknya (buat area yang isinya kotak isian). */
  dim?: number;
}) {
  return (
    <Pressable
      // Semua Tap itu tombol. Default di sini biar VoiceOver bilang "tombol" di
      // mana pun, tanpa tiap pemanggil inget nulisnya; yang beda boleh nimpa.
      accessibilityRole="button"
      {...rest}
      style={({ pressed }) => [style, pressed && !rest.disabled && { opacity: dim }]}
    />
  );
}
