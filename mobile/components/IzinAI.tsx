/**
 * Persetujuan kirim data ke AI pihak ketiga — App Review Guideline 5.1.2(i)
 * (update Nov 2025): app WAJIB bilang jelas data apa yang dikirim, ke SIAPA,
 * dan minta izin eksplisit SEBELUM data pertama berangkat. Kebijakan privasi
 * doang nggak cukup.
 *
 * Muncul sekali, pas tombol "Bikin pakai AI" pertama kali dipencet — bukan di
 * onboarding. Ditanya di saat butuh = orang ngerti kenapa ditanya (pola HIG
 * buat izin). Jawaban disimpan di setelan dan bisa dicabut di layar Akun.
 *
 * Sheet native iOS (`pageSheet`): ada grabber, bisa diusap turun = "Nggak
 * dulu". Menolak nggak ngunci app — nulis script sendiri tetap jalan.
 */
import { Linking, Modal, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import Tap from './Tap';
import { LINK } from '../lib/config';
import { useGerakPelan } from '../lib/gerakPelan';
import { FONT, TEKS, GUTTER, INK, RADIUS, S, TAP, WARNA } from '../theme';

const DIKIRIM = ['Nama produk dan kategorinya', 'Catatan yang kamu tulis', 'Pilihan gaya bahasa dan durasi'];
const TIDAK = ['Foto produk', 'Nama, email, dan data akunmu', 'Video rekamanmu'];

export default function IzinAI({
  visible,
  onSetuju,
  onTolak,
}: {
  visible: boolean;
  onSetuju: () => void;
  onTolak: () => void;
}) {
  const insets = useSafeAreaInsets();
  const pelan = useGerakPelan();

  return (
    <Modal
      visible={visible}
      animationType={pelan ? 'none' : 'slide'}
      presentationStyle="pageSheet"
      onRequestClose={onTolak}
    >
      <View style={[styles.layar, { paddingBottom: Math.max(insets.bottom, S.lg) + S.sm }]}>
        <ScrollView contentContainerStyle={styles.isi} bounces={false}>
          <Text style={styles.judul} accessibilityRole="header">
            Script dibikin pakai AI dari OpenAI
          </Text>
          <Text style={styles.sub}>
            Biar bisa nulis script, Affili mengirim isian formulirmu ke OpenAI lewat server Affili.
            Kami minta izinmu sekali sebelum mulai.
          </Text>

          <View style={styles.kotak}>
            <Text style={styles.label}>Yang dikirim</Text>
            {DIKIRIM.map((t) => (
              <Baris key={t} teks={t} ya />
            ))}
            <View style={styles.garis} />
            <Text style={styles.label}>Yang tidak dikirim</Text>
            {TIDAK.map((t) => (
              <Baris key={t} teks={t} />
            ))}
          </View>

          <Text style={styles.catatan}>
            Sesuai kebijakan OpenAI untuk layanan API, data ini tidak dipakai untuk melatih model mereka.
            Izin ini bisa kamu cabut kapan saja di Akun.
          </Text>
          {LINK.privasi ? (
            <Tap
              onPress={() => Linking.openURL(LINK.privasi)}
              style={styles.tautan}
              accessibilityRole="link"
            >
              <Text style={styles.tautanText}>Baca Kebijakan Privasi</Text>
            </Tap>
          ) : null}
        </ScrollView>

        <Tap style={styles.setuju} onPress={onSetuju} tekan>
          <Text style={styles.setujuText}>Setuju dan bikin script</Text>
        </Tap>
        <Tap style={styles.tolak} onPress={onTolak}>
          <Text style={styles.tolakText}>Nggak dulu, aku tulis sendiri</Text>
        </Tap>
      </View>
    </Modal>
  );
}

function Baris({ teks, ya = false }: { teks: string; ya?: boolean }) {
  return (
    <View style={styles.baris} accessible accessibilityLabel={`${ya ? 'Dikirim' : 'Tidak dikirim'}: ${teks}`}>
      <Text style={[styles.tanda, { color: ya ? WARNA.aksen : INK.muted }]} importantForAccessibility="no">
        {ya ? '✓' : '✕'}
      </Text>
      <Text style={styles.barisText}>{teks}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  layar: { flex: 1, backgroundColor: '#f7f3ea', paddingHorizontal: GUTTER },
  isi: { paddingTop: S.xxxl, paddingBottom: S.lg },
  judul: { fontFamily: FONT.bold, fontSize: TEKS.judulKartu, lineHeight: 32, color: INK.title },
  sub: { fontFamily: FONT.regular, fontSize: TEKS.besar, lineHeight: 23, color: INK.body, marginTop: S.md },
  kotak: {
    marginTop: S.xl,
    padding: S.lg,
    borderRadius: RADIUS.panel,
    backgroundColor: '#fff',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: '#e7ded0',
  },
  label: {
    fontFamily: FONT.semibold,
    fontSize: TEKS.keterangan,
    color: INK.muted,
    marginBottom: S.xs,
  },
  garis: { height: StyleSheet.hairlineWidth, backgroundColor: '#e7ded0', marginVertical: S.md },
  baris: { flexDirection: 'row', alignItems: 'flex-start', paddingVertical: S.xs + 1 },
  tanda: { width: 22, fontFamily: FONT.bold, fontSize: TEKS.isi, lineHeight: 22 },
  barisText: { flex: 1, fontFamily: FONT.medium, fontSize: TEKS.isi, lineHeight: 22, color: INK.title },
  catatan: { fontFamily: FONT.regular, fontSize: TEKS.kecil, lineHeight: 20, color: INK.muted, marginTop: S.lg },
  tautan: { minHeight: TAP, justifyContent: 'center', alignSelf: 'flex-start' },
  tautanText: { fontFamily: FONT.semibold, fontSize: TEKS.kecil, color: WARNA.aksen },
  setuju: {
    minHeight: 56,
    borderRadius: RADIUS.pill,
    backgroundColor: WARNA.aksenIsi,
    alignItems: 'center',
    justifyContent: 'center',
  },
  setujuText: { fontFamily: FONT.semibold, fontSize: TEKS.sub, color: '#fff' },
  tolak: { marginTop: S.xs, minHeight: TAP, alignItems: 'center', justifyContent: 'center' },
  tolakText: { fontFamily: FONT.semibold, fontSize: TEKS.isi, color: INK.body },
});
