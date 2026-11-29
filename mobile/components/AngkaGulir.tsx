/**
 * Angka yang bergulir naik kalau nilainya nambah (F-library: number /
 * spinning counter, di-port ke RN Animated).
 *
 * Streak biasanya nambah di layar LAIN (habis rekam), jadi animasi yang cuma
 * jalan saat nilainya berubah di depan mata nggak pernah kelihatan. `ingat` =
 * kunci buat nyimpen angka terakhir yang DILIHAT user: begitu layarnya dibuka
 * dan angkanya udah lebih besar, angka lama naik keluar, yang baru naik masuk.
 * Turun (streak putus) nggak dirayain — langsung ganti.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useRef, useState } from 'react';
import { Animated, type StyleProp, type TextStyle, View } from 'react-native';

import { getarSukses } from '../lib/getar';
import { useGerakPelan } from '../lib/gerakPelan';
import { DURASI, GERAK } from '../lib/motion';

export default function AngkaGulir({
  nilai,
  ingat,
  style,
  getar = false,
}: {
  nilai: number;
  ingat?: string;
  /** Getar sukses pas naik. Cukup satu layar yang getar, biar nggak dobel. */
  getar?: boolean;
  style?: StyleProp<TextStyle>;
}) {
  const pelan = useGerakPelan();
  const [lama, setLama] = useState<number | null>(null);
  const a = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    let batal = false;
    (async () => {
      const simpan = ingat ? Number(await AsyncStorage.getItem(ingat).catch(() => null)) : NaN;
      if (ingat) AsyncStorage.setItem(ingat, String(nilai)).catch(() => {});
      if (batal || pelan || !Number.isFinite(simpan) || simpan >= nilai) return;
      setLama(simpan);
      a.setValue(0);
      Animated.timing(a, {
        toValue: 1,
        duration: DURASI.panjang,
        easing: GERAK.halus,
        useNativeDriver: true,
      }).start(({ finished }) => {
        if (finished) setLama(null);
      });
      if (getar) getarSukses();
    })();
    return () => {
      batal = true;
    };
  }, [nilai, ingat, pelan, a, getar]);

  // Satu baris tinggi teks; dua angka ditumpuk, yang lama naik keluar.
  const geser = (dari: number, ke: number) => ({
    transform: [{ translateY: a.interpolate({ inputRange: [0, 1], outputRange: [dari, ke] }) }],
  });
  return (
    <View style={{ overflow: 'hidden' }} accessible accessibilityLabel={String(nilai)}>
      {lama !== null ? (
        <Animated.Text style={[style, { position: 'absolute', opacity: a.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }) }, geser(0, -18)]}>
          {lama}
        </Animated.Text>
      ) : null}
      <Animated.Text style={[style, lama !== null ? [{ opacity: a }, geser(18, 0)] : null]}>{nilai}</Animated.Text>
    </View>
  );
}
