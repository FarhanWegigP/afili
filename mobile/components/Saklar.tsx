/**
 * Saklar on/off, pengganti `Switch` bawaan.
 *
 * Kenapa nggak pakai Switch RN: di iOS 26 UISwitch-nya berubah ukuran (lebih
 * lebar, Liquid Glass), tapi RN masih ngukur kotaknya pakai ukuran lama. Hasilnya
 * saklar digambar meleset ke atas dan nimpa judul seksi di Akun. Ukuran di sini
 * dikunci sendiri (51x31, ukuran klasik iOS), jadi selalu pas di tengah barisnya.
 */
import { useEffect, useRef } from 'react';
import { Animated, Pressable, StyleSheet } from 'react-native';

import { getarPilih } from '../lib/getar';
import { useGerakPelan } from '../lib/gerakPelan';
import { PEGAS } from '../lib/motion';
import { WARNA } from '../theme';

const W = 51;
const H = 31;
const KNOP = 27;
const JALAN = W - KNOP - 4;

export default function Saklar({
  value,
  onValueChange,
  accessibilityLabel,
  disabled,
}: {
  value: boolean;
  onValueChange: (v: boolean) => void;
  accessibilityLabel: string;
  disabled?: boolean;
}) {
  const pelan = useGerakPelan();
  const a = useRef(new Animated.Value(value ? 1 : 0)).current;

  useEffect(() => {
    if (pelan) {
      a.setValue(value ? 1 : 0);
      return;
    }
    // Pegas tanpa mantul, bisa disela: tekan cepat bolak-balik nggak loncat.
    Animated.spring(a, { toValue: value ? 1 : 0, ...PEGAS, overshootClamping: true, useNativeDriver: true }).start();
  }, [value, pelan, a]);

  return (
    <Pressable
      onPress={() => {
        getarPilih();
        onValueChange(!value);
      }}
      disabled={disabled}
      hitSlop={8}
      accessibilityRole="switch"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ checked: value, disabled }}
      style={[styles.trek, disabled && styles.mati]}
    >
      {/* Warna nyala dipudar di atas trek abu (opacity bisa native driver). */}
      <Animated.View style={[StyleSheet.absoluteFill, styles.nyala, { opacity: a }]} />
      <Animated.View
        style={[
          styles.knop,
          { transform: [{ translateX: a.interpolate({ inputRange: [0, 1], outputRange: [0, JALAN] }) }] },
        ]}
      />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  trek: {
    width: W,
    height: H,
    borderRadius: H / 2,
    backgroundColor: '#e2e6ec',
    padding: 2,
    justifyContent: 'center',
    flexShrink: 0,
  },
  nyala: { borderRadius: H / 2, backgroundColor: WARNA.aksenIsi },
  knop: {
    width: KNOP,
    height: KNOP,
    borderRadius: KNOP / 2,
    backgroundColor: '#fff',
    boxShadow: '0 2px 4px rgba(0,0,0,.18), 0 0 1px rgba(0,0,0,.12)',
  },
  mati: { opacity: 0.4 },
});
