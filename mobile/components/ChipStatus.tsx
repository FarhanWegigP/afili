/**
 * Status satu jadwal syuting: udah direkam, kelewat, atau belum.
 *
 * Selalu ada kata + bentuknya, bukan warna doang (buta warna). Warna hijaunya
 * sama dengan lencana "semua udah direkam" di kalender — satu bahasa warna.
 */
import { StyleSheet, Text, View } from 'react-native';

import { CheckIcon } from './icons';
import type { StatusJadwal } from '../lib/dashboard';
import { FONT, TEKS, INK, RADIUS, S, WARNA } from '../theme';

const LABEL: Record<StatusJadwal, string> = { direkam: 'Direkam', kelewat: 'Kelewat', nanti: 'Belum' };

export default function ChipStatus({ status }: { status: StatusJadwal }) {
  return (
    <View style={[styles.chip, styles[status]]}>
      {status === 'direkam' ? <CheckIcon size={12} color={WARNA.sukses} /> : null}
      <Text style={[styles.teks, styles[`${status}Teks`]]} maxFontSizeMultiplier={1.4}>
        {LABEL[status]}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: S.sm,
    paddingVertical: 3,
    borderRadius: RADIUS.pill,
    flexShrink: 0,
  },
  teks: { fontFamily: FONT.bold, fontSize: TEKS.mikro, lineHeight: 16 },
  direkam: { backgroundColor: '#dcf3e4' },
  direkamTeks: { color: WARNA.sukses },
  kelewat: { backgroundColor: '#fbe8e3' },
  kelewatTeks: { color: WARNA.bahaya },
  nanti: { backgroundColor: '#eef2f7' },
  nantiTeks: { color: INK.muted },
});
