/**
 * Perpindahan antar "pintu" app: splash → onboarding → masuk/daftar → app.
 *
 * Dulu tiap pintu cuma `if (...) return <LayarLain />`: layar lama lenyap,
 * yang baru nongol di frame yang sama. Paling kerasa di Onboarding → Masuk —
 * satu-satunya tempat di app yang pindah halaman tanpa geser.
 *
 * Dua lapis selama 250ms (transitions.dev: page slide = --duration-fast +
 * --ease-smooth-out, simetris dua arah):
 *   arah  1 = maju (Onboarding → Masuk): yang baru masuk dari kanan, yang lama
 *             mundur seperempat & meredup — sama persis kayak push di dalam app.
 *   arah -1 = mundur (Masuk → Onboarding): cerminnya.
 *   arah  0 = ganti konteks (splash → apa pun, masuk → app, keluar): yang baru
 *             pudar di atas yang lama. Nggak ada arah, jadi nggak ada geser.
 *
 * Lapis lama DIPAKAI ULANG instansinya (key sama), bukan di-mount lagi — kalau
 * di-mount ulang, Onboarding yang lagi keluar bakal loncat balik ke slide 1.
 * Kurangi Gerakan = langsung ganti.
 */
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Animated, StyleSheet, useWindowDimensions } from 'react-native';

import { useGerakPelan } from '../lib/gerakPelan';
import { DURASI, GERAK } from '../lib/motion';

type Lapis = { k: string; el: React.ReactNode };

export default function GantiLayar({
  kunci,
  arah,
  latar,
  buangLama,
  children,
}: {
  kunci: string;
  /** Pintu yang NGGAK boleh dibiarin hidup sebagai lapis lama (mis. app setelah
   *  keluar akun: layarnya baca user yang udah null). Yang baru tetap pudar masuk. */
  buangLama?: (k: string) => boolean;
  /** Dihitung pemanggil dari pintu lama → baru. */
  arah: -1 | 0 | 1;
  latar: string;
  children: React.ReactNode;
}) {
  const { width } = useWindowDimensions();
  const pelan = useGerakPelan();
  const a = useRef(new Animated.Value(1)).current;
  const [lama, setLama] = useState<Lapis | null>(null);
  const [arahJalan, setArahJalan] = useState<-1 | 0 | 1>(0);
  const [jalan, setJalan] = useState(false);
  const terakhir = useRef<Lapis>({ k: kunci, el: children });

  // Layout effect: lapis lama dipasang SEBELUM frame pertama dilukis, jadi
  // nggak ada satu frame pun yang nunjukin layar baru tanpa animasi.
  useLayoutEffect(() => {
    if (terakhir.current.k === kunci) return;
    const dulu = terakhir.current;
    if (pelan) return;
    const buang = !!buangLama?.(dulu.k);
    setLama(buang ? null : dulu);
    // Tanpa lapis lama, geser kehilangan pasangannya — jadi pudar aja.
    setArahJalan(buang ? 0 : arah);
    setJalan(true);
    a.setValue(0);
    Animated.timing(a, {
      toValue: 1,
      duration: DURASI.sedang,
      easing: GERAK.halus,
      useNativeDriver: true,
    }).start(({ finished }) => {
      if (!finished) return;
      setLama(null);
      setJalan(false);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kunci]);

  // Isi terbaru diingat SETELAH layout effect di atas, jadi di sana
  // `terakhir` masih nyimpen layar yang lama.
  useEffect(() => {
    terakhir.current = { k: kunci, el: children };
  });

  const lapisan: { k: string; el: React.ReactNode; atas: boolean }[] = [
    ...(lama && lama.k !== kunci ? [{ ...lama, atas: false }] : []),
    { k: kunci, el: children, atas: true },
  ];

  return (
    <Animated.View style={[styles.isi, { backgroundColor: latar }]}>
      {lapisan.map(({ k, el, atas }) => {
        let gaya: object | null = null;
        if (jalan && atas) {
          gaya =
            arahJalan === 0
              ? { opacity: a }
              : {
                  transform: [
                    { translateX: a.interpolate({ inputRange: [0, 1], outputRange: [arahJalan * width, 0] }) },
                  ],
                  boxShadow: '0 0 24px rgba(0,0,0,0.18)',
                };
        } else if (jalan && arahJalan !== 0) {
          gaya = {
            transform: [
              { translateX: a.interpolate({ inputRange: [0, 1], outputRange: [0, -arahJalan * width * 0.25] }) },
            ],
            opacity: a.interpolate({ inputRange: [0, 1], outputRange: [1, 0.84] }),
          };
        }
        return (
          <Animated.View
            key={k}
            style={[StyleSheet.absoluteFill, { backgroundColor: latar }, gaya]}
            pointerEvents={atas ? 'auto' : 'none'}
          >
            {el}
          </Animated.View>
        );
      })}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  isi: { flex: 1 },
});
