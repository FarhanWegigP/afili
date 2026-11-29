/**
 * Kerangka kartu script selama AI nulis (interaction-design: skeleton, bukan
 * spinner) + pembungkus `Muncul` buat kartu asli yang mendarat.
 *
 * Kerangkanya sebentuk kartu hasil: begitu script beneran datang, matanya udah
 * nunggu di tempat yang sama — nggak ada lompatan tata letak. Denyutnya linear
 * (token transitions.dev buat skeleton), tiap separuh 600ms. Kurangi Gerakan =
 * diam di opacity 0.6.
 */
import { useEffect, useRef } from 'react';
import { Animated, StyleSheet, View } from 'react-native';

import { useGerakPelan } from '../lib/gerakPelan';
import { DURASI, GERAK } from '../lib/motion';
import { RADIUS, S, SHADOW } from '../theme';

export function KerangkaScript() {
  const pelan = useGerakPelan();
  const o = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    if (pelan) {
      o.setValue(0.6);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(o, { toValue: 0.55, duration: 600, easing: GERAK.rata, useNativeDriver: true }),
        Animated.timing(o, { toValue: 1, duration: 600, easing: GERAK.rata, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [pelan, o]);

  return (
    <Animated.View
      style={[styles.kartu, { opacity: o }]}
      accessible
      accessibilityLabel="Script lagi ditulis"
      accessibilityRole="progressbar"
    >
      <View style={[styles.garis, { width: '45%', height: 14 }]} />
      <View style={[styles.garis, { width: '28%', marginTop: S.lg }]} />
      <View style={[styles.garis, { width: '100%', marginTop: S.sm }]} />
      <View style={[styles.garis, { width: '86%', marginTop: S.sm }]} />
      <View style={[styles.garis, { width: '28%', marginTop: S.lg }]} />
      <View style={[styles.garis, { width: '94%', marginTop: S.sm }]} />
      <View style={[styles.garis, { width: '60%', marginTop: S.sm }]} />
    </Animated.View>
  );
}

/** Kartu asli muncul: pudar + naik 8pt, 400ms (token "isi skeleton muncul"). */
export function Muncul({ children }: { children: React.ReactNode }) {
  const pelan = useGerakPelan();
  const a = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(a, {
      toValue: 1,
      duration: pelan ? DURASI.cepat : DURASI.lambat,
      easing: GERAK.keluarMasuk,
      useNativeDriver: true,
    }).start();
    // Sekali pas mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <Animated.View
      style={{
        opacity: a,
        transform: pelan ? [] : [{ translateY: a.interpolate({ inputRange: [0, 1], outputRange: [8, 0] }) }],
      }}
    >
      {children}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  kartu: {
    backgroundColor: '#fff',
    borderRadius: RADIUS.card,
    padding: 18,
    borderWidth: 1.5,
    borderColor: '#e7eef6',
    boxShadow: SHADOW.sm,
  },
  garis: { height: 10, borderRadius: 5, backgroundColor: '#e8edf3' },
});
