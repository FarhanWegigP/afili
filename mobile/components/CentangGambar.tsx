/**
 * Centang yang menggambar dirinya sendiri (F-library: bencho checklist / beUI
 * checkbox, di-port ke RN). Cuma digambar pas BERUBAH jadi selesai di depan
 * mata — yang udah selesai waktu layar dibuka langsung tampil penuh, biar
 * buka layar Quest nggak jadi pertunjukan tiap kali.
 *
 * strokeDashoffset nggak didukung native driver, jadi jalan di JS — aman,
 * cuma 500ms sekali.
 */
import { useEffect, useRef } from 'react';
import { Animated } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { useGerakPelan } from '../lib/gerakPelan';
import { DURASI, GERAK } from '../lib/motion';

const PathAnim = Animated.createAnimatedComponent(Path);
/** Panjang path "M5 12.5 10 17.5 19 7": √50 + √191.25 ≈ 20.9. */
const PANJANG = 21;

export default function CentangGambar({
  aktif,
  size = 14,
  color = '#fff',
  gambarSaatMuncul = false,
}: {
  aktif: boolean;
  /** true = langsung digambar begitu dipasang (mis. ganti ikon Salin -> centang). */
  gambarSaatMuncul?: boolean;
  size?: number;
  color?: string;
}) {
  const pelan = useGerakPelan();
  const offset = useRef(new Animated.Value(aktif && !gambarSaatMuncul ? 0 : PANJANG)).current;
  const awal = useRef(gambarSaatMuncul ? false : aktif);

  useEffect(() => {
    if (aktif === awal.current) return;
    awal.current = aktif;
    if (!aktif || pelan) {
      offset.setValue(aktif ? 0 : PANJANG);
      return;
    }
    offset.setValue(PANJANG);
    Animated.timing(offset, {
      toValue: 0,
      duration: DURASI.panjang,
      easing: GERAK.halus,
      useNativeDriver: false,
    }).start();
  }, [aktif, pelan, offset]);

  if (!aktif) return null;
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <PathAnim
        d="M5 12.5 10 17.5 19 7"
        stroke={color}
        strokeWidth={3}
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeDasharray={PANJANG}
        strokeDashoffset={offset}
      />
    </Svg>
  );
}
