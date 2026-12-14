/**
 * Pilihan tunggal berderet dalam satu wadah (segmented control).
 *
 * Rupanya sengaja kembar sama `Pilihan segmen` di layar Akun — wadah abu,
 * pilihan aktif diisi biru — biar kontrol yang sama nggak ganti wajah tiap
 * pindah layar. Peran radio: VoiceOver bacain "terpilih".
 */
import { StyleSheet, Text, View } from 'react-native';

import Tap from './Tap';
import { FONT, TEKS, INK, RADIUS, S, SHADOW, TAP, WARNA } from '../theme';

export default function Segmen<T extends string>({
  opsi,
  nilai,
  onPilih,
  label,
  judul,
  kecil,
}: {
  opsi: readonly T[];
  nilai: T;
  /** Dipanggil juga kalau yang diketuk udah aktif — pemanggil yang mutusin artinya. */
  onPilih: (v: T) => void;
  label: (v: T) => string;
  /** Nama grupnya buat pembaca layar, mis. "Periode". */
  judul: string;
  /**
   * Versi ramping buat di dalam kartu. Tingginya di bawah 44pt, jadi area
   * sentuhnya dilebarin pakai hitSlop sampai lewat 44 lagi.
   */
  kecil?: boolean;
}) {
  return (
    <View style={styles.wadah} accessibilityRole="radiogroup" accessibilityLabel={judul}>
      {opsi.map((o) => {
        const on = o === nilai;
        return (
          <Tap
            key={o}
            style={[styles.seg, kecil && styles.segKecil, on && styles.segOn]}
            onPress={() => onPilih(o)}
            hitSlop={kecil ? { top: 6, bottom: 6 } : undefined}
            accessibilityRole="radio"
            accessibilityState={{ selected: on }}
          >
            <Text
              style={[styles.teks, kecil && styles.teksKecil, on && styles.teksOn]}
              numberOfLines={1}
              maxFontSizeMultiplier={1.4}
            >
              {label(o)}
            </Text>
          </Tap>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  // Radius sepusat: wadah 16 = isi 12 + padding 4.
  wadah: { flexDirection: 'row', backgroundColor: '#eef2f7', borderRadius: RADIUS.field, padding: S.xs },
  seg: {
    flex: 1,
    minHeight: TAP,
    borderRadius: RADIUS.chip,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: S.xs,
  },
  segKecil: { minHeight: 34 },
  segOn: { backgroundColor: WARNA.aksenIsi, boxShadow: SHADOW.sm },
  teks: { fontFamily: FONT.bold, fontSize: TEKS.kecil, color: INK.muted },
  teksKecil: { fontSize: TEKS.keterangan },
  teksOn: { color: '#fff' },
});
