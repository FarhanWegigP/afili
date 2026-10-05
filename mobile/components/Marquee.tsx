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

import { useGerakPelan } from '../lib/gerakPelan';

/**
 * Berapa salinan frase per baris.
 *
 * Harus cukup buat: selebar jendela + satu frase (karena barisnya digeser
 * sejauh satu frase sebelum balik ke nol). Frase terpanjang yang dipakai
 * sekarang ~320pt dan jendelanya ~830pt, jadi 12 masih kelebihan jauh — dan
 * kelebihan itu disengaja, karena kurang satu salinan langsung kebaca sebagai
 * ruang kosong di tepi kanan.
 */
const SALINAN = 12;

export type MarqueeProps = {
  /** Termasuk spasi di belakangnya — itu yang jadi jarak ke frase berikutnya. */
  phrase: string;
  /** Derajat kemiringan seluruh blok. */
  angle?: number;
  /** pt per detik. */
  speed?: number;
  /** Wajib punya fontSize + lineHeight: lineHeight yang jadi irama vertikalnya. */
  style: TextStyle;
};

export default function Marquee({
  phrase,
  angle = -16,
  speed = 20,
  style,
}: MarqueeProps) {
  /**
   * Spasi biasa diganti spasi-tak-putus (NBSP) — kalau nggak, spasi di UJUNG
   * frase ke-TRIM waktu diukur, jadi jarak ke frase berikutnya ilang di
   * sambungan.
   */
  const satu = phrase.replace(/ /g, '\u00A0');

  /** Lebar SATU frase. Itu juga jarak gulungnya: polanya berulang tiap frase. */
  const [w, setW] = useState(0);
  /**
   * Jumlah baris DIHITUNG dari tinggi induknya, bukan dikasih tangan.
   *
   * Dulu tiap pemanggil nulis angkanya sendiri (13 dan 17) — dan angka itu cuma
   * bener selama tinggi banner-nya nggak diubah. Sekali banner ditinggiin,
   * bagian atasnya bolong dan nggak ada yang inget kenapa.
   *
   * +4 buat sudut: bloknya diputar, jadi pojok-pojoknya butuh baris lebih
   * banyak daripada sekadar tinggi dibagi tinggi-baris.
   */
  const [tinggi, setTinggi] = useState(0);
  const lineHeight = Number(style.lineHeight) || 40;
  const rows = Math.ceil(tinggi / lineHeight) + 4;
  const x = useRef(new Animated.Value(0)).current;
  /**
   * Kurangi Gerakan nyala = watermark DIAM. Bukan diperlambat: gerakan yang
   * nggak pernah berhenti, selebar banner, itu persis jenis gerakan yang bikin
   * pusing orang yang sengaja nyalain setelan itu. Polanya tetap kelihatan.
   */
  const pelan = useGerakPelan();

  useEffect(() => {
    if (!w) return;
    x.setValue(0);
    if (pelan) return;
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
  }, [w, speed, x, pelan]);

  // Susunan bata beneran: baris ganjil digeser TEPAT setengah frase, genap nol.
  //
  // Dulu geserannya sepertiga-frase berulang tiap 3 baris. Di atas kertas lebih
  // variatif, di layar malah kebaca berantakan — mata nangkep pola 3-baris itu
  // sebagai tangga yang miring lawan arah rotasi, jadi ada dua diagonal saling
  // tabrakan. Setengah-frase 2 baris cuma punya satu ritme, dan itu yang bikin
  // rapi.
  const step = w / 2;

  return (
    <View
      // Hiasan doang. Tanpa ini VoiceOver bacain "SCRIPT" puluhan kali.
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[styles.wrap, { transform: [{ rotate: `${angle}deg` }] }]}
      pointerEvents="none"
      onLayout={(e) => setTinggi(e.nativeEvent.layout.height)}
    >
      {Array.from({ length: rows }, (_, i) => (
        <View key={i} style={styles.rowClip}>
          <Animated.View
            style={[styles.row, { marginLeft: -step * (i % 2), transform: [{ translateX: x }] }]}
          >
            {/*
              TIAP FRASE <Text> SENDIRI, bukan satu string panjang yang diulang.
              Ini bukan gaya-gayaan: teks diukur dengan batas lebar induknya, dan
              satu string sepanjang 5 frase (~1600pt) LEBIH LEBAR dari batas itu,
              jadi dia dipatah ke baris kedua — sisanya kepotong `overflow`
              hidden, dan yang kelihatan ruang kosong di sisa baris pertama.
              Itu sebabnya watermark "SCRIPT" (pendek, muat sebaris) aman
              sementara "Jangan lupa Shooting" bolong. Satu frase per Text selalu
              muat, jadi nggak ada yang pernah dipatah.
            */}
            {Array.from({ length: SALINAN }, (_, k) => (
              <Text
                key={k}
                style={[styles.text, style]}
                selectable={false}
                // Cukup ukur satu: semua salinan isinya sama persis.
                onLayout={i === 0 && k === 0 ? (e) => setW(e.nativeEvent.layout.width) : undefined}
              >
                {satu}
              </Text>
            ))}
          </Animated.View>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  // Jauh lebih lebar & tinggi dari banner: setelah diputar, sudut-sudutnya
  // harus tetap ketutup teks, bukan bolong.
  // `bottom` dipasang juga biar tingginya ngikut induk — itu yang dipakai buat
  // ngitung jumlah baris.
  wrap: { position: 'absolute', left: -220, right: -220, top: -90, bottom: -90 },
  rowClip: { overflow: 'hidden' },
  // alignSelf: tanpa ini View-nya melar selebar induk, dan barisnya berhenti
  // manjang ngikutin isinya.
  row: { flexDirection: 'row', alignSelf: 'flex-start' },
  text: { flexShrink: 0, includeFontPadding: false },
});
