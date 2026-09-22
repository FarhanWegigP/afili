/**
 * "Kurangi Gerakan" punya iOS (Settings, Accessibility, Motion).
 *
 * Yang nyalain ini bukan cuma orang yang nggak suka animasi: buat sebagian
 * orang, gerakan geser dan melayang itu bikin pusing beneran. iOS udah nyediain
 * saklarnya, tinggal app-nya nurut.
 *
 * Aturannya: yang dibuang PERJALANANNYA, bukan TUJUANNYA. Layar baru tetap
 * muncul, toast tetap kebaca, titik onboarding tetap pindah. Yang ilang cuma
 * geser dan melayangnya. Animasi yang dimatiin sampai isinya ikut nggak muncul
 * itu bukan aksesibilitas, itu fitur yang rusak.
 */
import { useEffect, useState } from 'react';
import { AccessibilityInfo } from 'react-native';

export function useGerakPelan(): boolean {
  const [pelan, setPelan] = useState(false);

  useEffect(() => {
    let hidup = true;
    AccessibilityInfo.isReduceMotionEnabled().then((v) => {
      if (hidup) setPelan(v);
    });
    // Saklarnya bisa diubah sambil app kebuka, dan yang ngubah biasanya lagi
    // pusing saat itu juga. Jadi didengerin, bukan cuma dibaca sekali.
    const langganan = AccessibilityInfo.addEventListener('reduceMotionChanged', setPelan);
    return () => {
      hidup = false;
      langganan.remove();
    };
  }, []);

  return pelan;
}

/** Durasi yang nurut setelan: 0 = langsung sampai, tanpa perjalanan. */
export const durasiGerak = (pelan: boolean, ms: number) => (pelan ? 0 : ms);
