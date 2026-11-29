/**
 * Bacain pesan ke VoiceOver. Error & toast yang cuma muncul sebagai teks itu
 * nggak kedengeran sama sekali buat pengguna pembaca layar (WCAG 4.1.3):
 * formnya gagal, tapi yang dia denger cuma diam.
 */
import { AccessibilityInfo } from 'react-native';

export const umumkan = (pesan?: string | null) => {
  if (pesan) AccessibilityInfo.announceForAccessibility(pesan);
};
