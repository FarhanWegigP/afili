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
      // Keluar akun = mengusir, bukan mengajak: tutup lebih cepat (150).
      duration: buang ? DURASI.cepat : DURASI.sedang,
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

  // `baru` = layar tujuan. Maju: yang baru di ATAS, masuk dari kanan. Mundur
  // (cermin pop iOS): yang LAMA tetap di atas dan keluar ke kanan, yang baru
  // nunggu di bawah dan maju dari -25%.
  const adaLama = !!lama && lama.k !== kunci;
  const mundur = jalan && arahJalan === -1;
  const lapisLama = adaLama && lama ? [{ k: lama.k, el: lama.el, baru: false }] : [];
  const lapisBaru = [{ k: kunci, el: children, baru: true }];
  const lapisan = mundur ? [...lapisBaru, ...lapisLama] : [...lapisLama, ...lapisBaru];
  const geserX = (dari: number, ke: number) => ({
    transform: [{ translateX: a.interpolate({ inputRange: [0, 1], outputRange: [dari, ke] }) }],
  });

  return (
    <Animated.View style={[styles.isi, { backgroundColor: latar }]}>
      {lapisan.map(({ k, el, baru }) => {
        let gaya: object | null = null;
        if (jalan && arahJalan === 0) {
          if (baru) gaya = { opacity: a };
        } else if (jalan && arahJalan === 1) {
          gaya = baru
            ? { ...geserX(width, 0), boxShadow: '0 0 24px rgba(0,0,0,0.18)' }
            : { ...geserX(0, -width * 0.25), opacity: a.interpolate({ inputRange: [0, 1], outputRange: [1, 0.84] }) };
        } else if (mundur) {
          gaya = baru
            ? { ...geserX(-width * 0.25, 0), opacity: a.interpolate({ inputRange: [0, 1], outputRange: [0.84, 1] }) }
            : { ...geserX(0, width), boxShadow: '0 0 24px rgba(0,0,0,0.18)' };
        }
        return (
          <Animated.View
            key={k}
            style={[StyleSheet.absoluteFill, { backgroundColor: latar }, gaya]}
            pointerEvents={baru ? 'auto' : 'none'}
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
