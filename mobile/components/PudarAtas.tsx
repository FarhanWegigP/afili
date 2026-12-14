import { LinearGradient } from 'expo-linear-gradient';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, StyleSheet, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';

/**
 * Lapisan pudar di tepi atas layar, di bawah tombol Kembali yang melayang.
 * Tanpa ini, judul yang di-scroll ke atas lewat persis di belakang tombol dan
 * kebaca kepotong ("est minggu ini"). Layar yang atasnya banner ilustrasi
 * cuma nampilin ini setelah di-scroll, biar maskotnya nggak ikut dipudarin.
 */
export default function PudarAtas({
  warna,
  tinggi,
  tampil = true,
}: {
  /** Warna latar layar, format #rrggbb. */
  warna: string;
  tinggi: number;
  tampil?: boolean;
}) {
  const nilai = useRef(new Animated.Value(tampil ? 1 : 0)).current;
  useEffect(() => {
    Animated.timing(nilai, { toValue: tampil ? 1 : 0, duration: 150, useNativeDriver: true }).start();
  }, [tampil, nilai]);
  const r = parseInt(warna.slice(1, 3), 16);
  const g = parseInt(warna.slice(3, 5), 16);
  const b = parseInt(warna.slice(5, 7), 16);
  return (
    <Animated.View pointerEvents="none" style={[styles.pudar, { height: tinggi, opacity: nilai }]}>
      <LinearGradient
        colors={[warna, `rgba(${r},${g},${b},0.92)`, `rgba(${r},${g},${b},0)`]}
        locations={[0, 0.6, 1]}
        style={StyleSheet.absoluteFill}
      />
    </Animated.View>
  );
}

/** `tampil` jadi true setelah halaman di-scroll lewat `batas` piksel. */
export function usePudarScroll(batas = 60) {
  const [tampil, setTampil] = useState(false);
  const sekarang = useRef(false);
  const onScroll = useCallback(
    (e: NativeSyntheticEvent<NativeScrollEvent>) => {
      const lewat = e.nativeEvent.contentOffset.y > batas;
      if (lewat !== sekarang.current) {
        sekarang.current = lewat;
        setTampil(lewat);
      }
    },
    [batas],
  );
  return { tampil, onScroll };
}

const styles = StyleSheet.create({
  pudar: { position: 'absolute', top: 0, left: 0, right: 0, zIndex: 3 },
});
