/**
 * Kartu fitur yang BELUM jalan: News, PRO PLAN, Master Class.
 *
 * Disimpan, bukan dibuang. Dicabut dari Home karena App Store (pedoman 2.1,
 * App Completeness) nolak app yang nampilin fitur "segera hadir" / placeholder
 * — dan "PRO PLAN" tanpa pembelian beneran juga ngundang pertanyaan soal
 * pembayaran (pedoman 3.1). Begitu fiturnya siap, kartu yang bersangkutan
 * tinggal dipasang lagi di Home.
 *
 * Nyalain buat ngecek tampilannya: EXPO_PUBLIC_KARTU_SEGERA=1 di .env —
 * Home balik ke susunan lama (lihat FITUR di lib/config.ts).
 */
import { Image } from 'expo-image';
import { StyleSheet, Text, View } from 'react-native';

import { CARD_RADIUS, FONT, TEKS, GUTTER, PALET, RADIUS, S, WARNA } from '../theme';

/** Tinggi kartu pendek PRO PLAN. */
const PRO_H = 84;

export function KartuNews() {
  return (
    <View style={styles.news}>
      <Text style={styles.newsTitle}>News</Text>
      <Text style={styles.newsSub} numberOfLines={2}>
        Berita seputar affiliate biar kamu up to date
      </Text>
      <View style={styles.newsCharBox}>
        <Image
          source={require('../assets/mascots/news-char.webp')}
          style={styles.newsChar}
          contentFit="contain"
          contentPosition="bottom"
        />
      </View>
      <Text style={[styles.soon, styles.soonGelap]}>SEGERA HADIR</Text>
    </View>
  );
}

/* Penanda "segera hadir" sama kayak News & Master Class. Tanpa itu kartu oren
   pekat berbayang ini kebaca tombol yang nggak ngerespons. */
export function KartuPro() {
  return (
    <View style={styles.pro}>
      <Text style={styles.proText}>PRO PLAN</Text>
      <Text style={[styles.soon, styles.soonPro]}>SEGERA HADIR</Text>
    </View>
  );
}

export function KartuMasterClass() {
  return (
    <View style={styles.master}>
      <Text style={styles.masterTitle}>Master Class</Text>
      <Text style={styles.masterSub}>Belajar bikin konten yang laku, dari nol</Text>
      <Text style={[styles.soon, styles.soonBiru, styles.soonKiri]}>SEGERA HADIR</Text>
      <Image source={require('../assets/mascots/master-char.webp')} style={styles.masterChar} contentFit="contain" />
    </View>
  );
}

const styles = StyleSheet.create({
  /**
   * Ditumpuk ke bawah, bukan sebelah-sebelahan: ilustrasinya isinya tiga
   * karakter, dan dijejer di samping teks dia mengecil sampai nggak kebaca lagi
   * ngapain. Di bawah, dia dapet lebar penuh kartunya.
   */
  master: {
    // Semuanya rata tengah: judul, subjudul, pil, sama ilustrasinya. Kartu ini
    // satu-satunya yang selebar layar penuh — isinya nempel kiri bikin sisi
    // kanannya kelihatan bolong.
    alignItems: 'center',
    marginTop: S.md,
    marginHorizontal: GUTTER,
    paddingTop: S.xl + 2,
    paddingBottom: S.xl,
    paddingHorizontal: S.xl + 6,
    backgroundColor: PALET.biruMuda,
    borderRadius: CARD_RADIUS,
    // overflow hidden = ilustrasinya kepotong rapi ngikutin sudut membulatnya.
    overflow: 'hidden',
    boxShadow: '0 12px 24px -12px rgba(78,130,190,.42)',
  },
  masterTitle: {
    fontFamily: FONT.extrabold,
    fontSize: TEKS.judul,
    lineHeight: 36,
    // Teks GELAP, bukan putih. Latar pastel bikin putih cuma 2:1 kontrasnya.
    color: '#1c5893',
    letterSpacing: -0.6,
    textAlign: 'center',
  },
  masterSub: {
    fontFamily: FONT.semibold,
    fontSize: TEKS.keterangan,
    lineHeight: 18,
    color: '#2a6091',
    marginTop: 4,
    textAlign: 'center',
  },
  /**
   * Pakai `aspectRatio`, bukan tinggi yang dipatok — tingginya ngitung sendiri
   * dari lebar layar. `translateX` = geseran mata: isi gambarnya nggak simetris,
   * jadi kelompoknya kebaca condong ke kiri walau kotaknya di tengah.
   */
  masterChar: {
    alignSelf: 'stretch',
    marginTop: S.lg,
    aspectRatio: 700 / 410,
    transform: [{ translateX: 12 }],
  },

  /** Penanda fitur yang belum jalan. Satu bentuk buat semua kartu segera. */
  soon: {
    fontFamily: FONT.bold,
    fontSize: TEKS.mikro,
    lineHeight: 16,
    letterSpacing: 0.6,
    textAlign: 'center',
    alignSelf: 'center',
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: RADIUS.pill,
    overflow: 'hidden',
  },
  soonKiri: { marginTop: S.sm },
  soonGelap: { backgroundColor: 'rgba(255,255,255,.65)', color: '#2b7a80' },
  soonBiru: { backgroundColor: 'rgba(255,255,255,.7)', color: '#1c5893' },
  soonPro: { backgroundColor: 'rgba(255,255,255,.7)', color: WARNA.labelDiOren },

  news: {
    flex: 1,
    minHeight: 200,
    backgroundColor: PALET.ijo,
    borderRadius: CARD_RADIUS,
    paddingTop: 18,
    paddingHorizontal: 16,
    paddingBottom: 12,
    overflow: 'hidden',
    boxShadow: '0 12px 26px -12px rgba(30,120,138,.38)',
  },
  newsTitle: { fontFamily: FONT.extrabold, fontSize: TEKS.judul, lineHeight: 34, color: '#17708a', letterSpacing: -0.8 },
  newsSub: { fontFamily: FONT.semibold, fontSize: TEKS.mikro, lineHeight: 16, color: '#266a71', marginTop: S.sm - 2 },
  newsCharBox: { flex: 1, minHeight: 96, marginTop: 6, marginHorizontal: -16 },
  newsChar: {
    position: 'absolute', pointerEvents: 'none',
    left: -4,
    right: -4,
    bottom: -36,
    height: 196,
    transform: [{ scale: 0.85 }],
    transformOrigin: 'bottom center',
  },

  pro: {
    backgroundColor: PALET.pro,
    borderRadius: CARD_RADIUS,
    height: PRO_H,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    overflow: 'hidden',
    boxShadow: '0 12px 24px -12px rgba(230,150,40,.55)',
  },
  // Label GELAP, bukan putih: putih di oren #eba562 cuma 2.1:1.
  proText: {
    fontFamily: FONT.extrabold,
    fontSize: TEKS.judulKartu,
    lineHeight: 28,
    textAlign: 'center',
    color: WARNA.labelDiOren,
    letterSpacing: 0.5,
  },
});
