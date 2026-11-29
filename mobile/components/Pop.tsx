/**
 * Isi popup/modal tengah yang muncul: skala 0.96 → 1 + pudar, 250ms
 * ease-smooth-out (transitions.dev: modal open = --scale-large +
 * --duration-fast). Tirai gelapnya tetap pudar bawaan Modal "fade".
 * Kurangi Gerakan = cuma pudar, tanpa skala.
 */
import { useEffect, useRef } from 'react';
import { Animated, type StyleProp, type ViewStyle } from 'react-native';

import { useGerakPelan } from '../lib/gerakPelan';
import { DURASI, GERAK } from '../lib/motion';

export default function Pop({ children, style }: { children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  const pelan = useGerakPelan();
  const a = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(a, {
      toValue: 1,
      duration: pelan ? DURASI.cepat : DURASI.sedang,
      easing: GERAK.halus,
      useNativeDriver: true,
    }).start();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <Animated.View
      style={[
        style,
        {
          opacity: a,
          transform: pelan ? [] : [{ scale: a.interpolate({ inputRange: [0, 1], outputRange: [0.96, 1] }) }],
        },
      ]}
    >
      {children}
    </Animated.View>
  );
}
