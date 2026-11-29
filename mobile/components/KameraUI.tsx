/**
 * Potongan UI kamera (laporan G-kamera): tombol rekam yang BERUBAH BENTUK dan
 * titik REC yang berkedip.
 *
 * Tombol rekam ala Apple Camera: satu bentuk merah yang menyusut jadi kotak
 * membulat waktu merekam, bukan dua view yang ditukar — mata ngikutin satu
 * benda yang berubah, jadi keadaannya kebaca tanpa mikir. Ditekan = mengecil
 * (Tap tekan, 0.96) TANPA meredup (dulu meredup ke .55 dan kelihatan kayak tombol mati
 * persis di momen terpenting).
 */
import { useEffect, useRef } from 'react';
import { Animated, StyleSheet, View } from 'react-native';

import Tap from './Tap';
import { useGerakPelan } from '../lib/gerakPelan';
import { PEGAS } from '../lib/motion';

export const MERAH_REKAM = '#FF3B30';
const LUAR = 78;
const DALAM = 62;
/** Kotak saat merekam: 30pt, sudut 8 — sebagai skala & radius dari bulatan 62. */
const SKALA_KOTAK = 30 / DALAM;
const RADIUS_KOTAK = 8 / SKALA_KOTAK;

export function Shutter({
  merekam,
  disabled,
  onPress,
  onLongPress,
  label,
}: {
  /** true = lagi jalan (kotak). Dijeda = bulat lagi (artinya "lanjut"). */
  merekam: boolean;
  disabled?: boolean;
  onPress: () => void;
  onLongPress?: () => void;
  label: string;
}) {
  const pelan = useGerakPelan();
  // JS driver: borderRadius nggak bisa native, dan skala + radius harus satu
  // jam biar bentuknya nggak "pecah" di tengah jalan.
  const b = useRef(new Animated.Value(merekam ? 1 : 0)).current;
  useEffect(() => {
    if (pelan) {
      b.setValue(merekam ? 1 : 0);
      return;
    }
    Animated.spring(b, { toValue: merekam ? 1 : 0, ...PEGAS, overshootClamping: true, useNativeDriver: false }).start();
  }, [merekam, pelan, b]);

  return (
    <Tap
      tekan
      dim={1}
      disabled={disabled}
      onPress={onPress}
      onLongPress={onLongPress}
      delayLongPress={400}
      accessibilityLabel={label}
      style={[styles.cincin, disabled && { opacity: 0 }]}
    >
      <Animated.View
        style={[
          styles.isi,
          {
            transform: [{ scale: b.interpolate({ inputRange: [0, 1], outputRange: [1, SKALA_KOTAK] }) }],
            borderRadius: b.interpolate({ inputRange: [0, 1], outputRange: [DALAM / 2, RADIUS_KOTAK] }),
          },
        ]}
      />
    </Tap>
  );
}

/** Titik di pil REC: berkedip 1 Hz selama merekam (diam kalau dijeda / Kurangi Gerakan). */
export function TitikRec({ jalan }: { jalan: boolean }) {
  const pelan = useGerakPelan();
  const o = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    if (!jalan || pelan) {
      o.setValue(1);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(o, { toValue: 0.25, duration: 500, useNativeDriver: true }),
        Animated.timing(o, { toValue: 1, duration: 500, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [jalan, pelan, o]);
  return <Animated.View style={[styles.titik, { opacity: o }]} />;
}

/** Garis miring di atas ikon = "mati" (lampu mati), ala SF Symbol bolt.slash. */
export function Coret({ size, color }: { size: number; color: string }) {
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.tengah]}>
      <View
        style={{
          width: size * 1.15,
          height: 2,
          borderRadius: 1,
          backgroundColor: color,
          transform: [{ rotate: '-45deg' }],
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  cincin: {
    width: LUAR,
    height: LUAR,
    borderRadius: LUAR / 2,
    borderWidth: 5,
    borderColor: 'rgba(255,255,255,.95)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  isi: { width: DALAM, height: DALAM, backgroundColor: MERAH_REKAM },
  titik: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#fff' },
  tengah: { alignItems: 'center', justifyContent: 'center' },
});
