/**
 * Watermark diagonal yang jalan terus ke samping (banner Calendar & Create).
 *
 * Kunci kerapiannya: SEMUA baris pakai satu Animated.Value, satu kecepatan,
 * satu arah. Versi sebelumnya ngasih tiap baris kecepatan & arah sendiri —
 * hasilnya frasenya nggak pernah sejajar dan kebaca sebagai noise. Yang bikin
 * pola nggak monoton itu offset TETAP per baris (efek susunan bata), bukan
 * kecepatan yang beda-beda.
 */
import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, Text, View, type TextStyle } from 'react-native';

export type MarqueeProps = {
  phrase: string;
  /** Jumlah baris. Default cukup buat nutup banner ~220pt setelah diputar. */
  rows?: number;
  /** Derajat kemiringan seluruh blok. */
  angle?: number;
  /** pt per detik. */
  speed?: number;
  /** Wajib punya fontSize + lineHeight: lineHeight yang jadi irama vertikalnya. */
  style: TextStyle;
};

export default function Marquee({
  phrase,
  rows = 7,
  angle = -16,
  speed = 20,
  style,
}: MarqueeProps) {
  // Satu salinan diulang sampai jauh lebih lebar dari layar, biar pas digeser
  // sejauh satu salinan nggak pernah kelihatan ujungnya.
  const line = `${phrase}   `.repeat(5);
  const [w, setW] = useState(0);
  const x = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!w) return;
    x.setValue(0);
    const anim = Animated.loop(
      Animated.timing(x, {
        toValue: -w,
        duration: (w / speed) * 1000,
        easing: Easing.linear,
        useNativeDriver: true,
      }),
    );
    anim.start();
    return () => anim.stop();
  }, [w, speed, x]);

  // Susunan bata beneran: baris ganjil digeser TEPAT setengah frase, genap nol.
  //
  // Dulu geserannya sepertiga-frase berulang tiap 3 baris. Di atas kertas lebih
  // variatif, di layar malah kebaca berantakan — mata nangkep pola 3-baris itu
  // sebagai tangga yang miring lawan arah rotasi, jadi ada dua diagonal saling
  // tabrakan. Setengah-frase 2 baris cuma punya satu ritme, dan itu yang bikin
  // rapi. `line` isinya 5 salinan, jadi satu frase = w/5 dan setengahnya w/10.
  const step = w ? w / 10 : 0;

  return (
    <View style={[styles.wrap, { transform: [{ rotate: `${angle}deg` }] }]} pointerEvents="none">
      {Array.from({ length: rows }, (_, i) => (
        <View key={i} style={styles.rowClip}>
          <Animated.View
            style={[
              styles.row,
              { marginLeft: -step * (i % 2), transform: [{ translateX: x }] },
            ]}
          >
            {/* Tanpa numberOfLines: itu bikin tiap salinan di-elipsis begitu
                lebih lebar dari layar. */}
            <Text
              style={[styles.text, style]}
              selectable={false}
              onLayout={i === 0 ? (e) => setW(e.nativeEvent.layout.width) : undefined}
            >
              {line}
            </Text>
            <Text style={[styles.text, style]} selectable={false}>
              {line}
            </Text>
          </Animated.View>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  // Jauh lebih lebar & tinggi dari banner: setelah diputar, sudut-sudutnya
  // harus tetap ketutup teks, bukan bolong.
  wrap: { position: 'absolute', left: -220, right: -220, top: -90 },
  rowClip: { overflow: 'hidden' },
  row: { flexDirection: 'row' },
  text: { flexShrink: 0, includeFontPadding: false },
});
