/**
 * Angka kecil yang bisa diketik ATAU dinaik-turunin pakai tombol: [−] 3 [+].
 *
 * Dipakai buat "Jumlah variasi" (1–10). Dulu pilihannya segmen 2/3/5/10, jadi
 * yang mau 4 atau 7 nggak bisa.
 *
 * Ketikan ditahan sebagai teks dulu dan baru dirapikan (dibatasi min–maks)
 * waktu kolomnya ditinggal — kalau tiap ketikan langsung dipaksa ke rentang,
 * hapus "3" buat ngetik "7" malah mental balik ke 1.
 */
import { useEffect, useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import { StrokeIcon } from './icons';
import Tap from './Tap';
import { FONT, TEKS, INK, RADIUS, S, TAP, WARNA } from '../theme';

export default function InputJumlah({
  nilai,
  min,
  maks,
  onUbah,
  label,
}: {
  nilai: number;
  min: number;
  maks: number;
  onUbah: (n: number) => void;
  /** buat pembaca layar, mis. "Jumlah variasi" */
  label: string;
}) {
  const [teks, setTeks] = useState(String(nilai));
  useEffect(() => setTeks(String(nilai)), [nilai]);

  const rapikan = (n: number) => Math.min(maks, Math.max(min, Math.round(n)));
  const simpan = () => {
    const n = parseInt(teks, 10);
    const jadi = Number.isFinite(n) ? rapikan(n) : nilai;
    setTeks(String(jadi));
    if (jadi !== nilai) onUbah(jadi);
  };
  const geser = (d: number) => onUbah(rapikan(nilai + d));

  return (
    <View style={styles.wadah}>
      <Tap
        style={styles.tombol}
        onPress={() => geser(-1)}
        disabled={nilai <= min}
        accessibilityRole="button"
        accessibilityLabel={`Kurangi ${label.toLowerCase()}`}
        accessibilityState={{ disabled: nilai <= min }}
        hitSlop={4}
      >
        <StrokeIcon name="minus" size={18} color={nilai <= min ? INK.faint : WARNA.aksen} />
      </Tap>
      <TextInput
        value={teks}
        onChangeText={(v) => setTeks(v.replace(/\D/g, '').slice(0, 2))}
        onBlur={simpan}
        onSubmitEditing={simpan}
        keyboardType="number-pad"
        returnKeyType="done"
        maxLength={2}
        selectTextOnFocus
        accessibilityLabel={`${label}, ${min} sampai ${maks}`}
        style={styles.angka}
      />
      <Tap
        style={styles.tombol}
        onPress={() => geser(1)}
        disabled={nilai >= maks}
        accessibilityRole="button"
        accessibilityLabel={`Tambah ${label.toLowerCase()}`}
        accessibilityState={{ disabled: nilai >= maks }}
        hitSlop={4}
      >
        <StrokeIcon name="plus" size={18} color={nilai >= maks ? INK.faint : WARNA.aksen} />
      </Tap>
    </View>
  );
}

const styles = StyleSheet.create({
  // Sama kayak segmen di sebelahnya (Durasi): latar abu muda, tinggi TAP.
  wadah: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#eef2f7',
    borderRadius: RADIUS.field,
    padding: S.xs,
  },
  tombol: {
    width: TAP,
    minHeight: TAP,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: RADIUS.chip,
    backgroundColor: '#fff',
  },
  angka: {
    flex: 1,
    minWidth: 0,
    minHeight: TAP,
    textAlign: 'center',
    fontFamily: FONT.bold,
    fontSize: TEKS.sub,
    color: INK.title,
    padding: 0,
  },
});
