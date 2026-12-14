/**
 * Pemutar rekaman, muncul sebagai lembar hitam penuh layar.
 *
 * Beda dari `Preview`: yang itu buat MEMUTUSKAN (simpan / ulang / potong) tepat
 * sesudah take, jadi dia bawa penggaris trim dan tombol aksi. Yang ini buat
 * NGECEK hasil berhari-hari kemudian — nggak ada yang mau diputusin, jadi nggak
 * ada tombol selain tutup.
 */
import { useEvent } from 'expo';
import { useVideoPlayer, VideoView } from 'expo-video';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Modal, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { StrokeIcon } from './icons';
import Tap from './Tap';
import { useGerakPelan } from '../lib/gerakPelan';
import { cariVideo } from '../lib/video';
import type { Script } from '../lib/script';
import { FONT, TEKS, GUTTER, RADIUS, S } from '../theme';

export default function VideoBox({ script, onClose }: { script: Script; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  const [uri, setUri] = useState<string | null>(null);
  const [gagal, setGagal] = useState<string | null>(null);

  // Alamat filenya baru dicari pas lembarnya kebuka, bukan pas kartunya dirender:
  // ngelacak asset itu manggil sistem, dan daftar script bisa isi puluhan kartu.
  useEffect(() => {
    let batal = false;
    cariVideo(script).then((h) => {
      if (batal) return;
      if (h.ok) setUri(h.uri);
      else setGagal(h.alasan);
    });
    return () => {
      batal = true;
    };
  }, [script]);

  const player = useVideoPlayer(uri, (p) => {
    p.loop = true;
    p.play();
  });
  const { status, error } = useEvent(player, 'statusChange', { status: player.status });

  /**
   * Potongan yang dipilih user pas preview dipakai lagi di sini. Filenya sendiri
   * nggak pernah dipotong (butuh encoder native), jadi titik masuknya diterapin
   * waktu diputar — sama persis kayak di layar preview.
   *
   * Nunggu `readyToPlay`, bukan langsung pas `uri` keisi: video dari galeri
   * dimuat asinkron (dan bisa keunduh dulu dari iCloud), jadi lompatan yang
   * dipasang sebelum itu ilang begitu itemnya kelar dimuat.
   */
  useEffect(() => {
    if (status === 'readyToPlay' && script.trimStart) player.currentTime = script.trimStart;
  }, [status, script.trimStart, player]);

  // Detail teknisnya ke log; layarnya cuma dapet kalimat yang bisa ditindaklanjuti.
  useEffect(() => {
    if (error) console.warn('Video gagal diputar:', error.message);
  }, [error]);

  const pesanGagal =
    gagal ??
    (status === 'error'
      ? 'Videonya nggak bisa diputer. Mungkin udah dihapus dari Galeri HP ini.'
      : null);

  const pelan = useGerakPelan();
  return (
    <Modal visible transparent={false} animationType={pelan ? 'none' : 'slide'} onRequestClose={onClose}>
      <View style={styles.layar}>
        {/* Gagal DILUAR urutan `uri` — kalau nggak, video yang alamatnya
            ketemu tapi gagal dimuat cuma nampilin kotak hitam diem, dan
            cabang pesannya nggak akan pernah kepakai. */}
        {pesanGagal ? (
          <View style={styles.pesanKotak}>
            <Text style={styles.pesan}>{pesanGagal}</Text>
          </View>
        ) : uri ? (
          <VideoView style={styles.video} player={player} nativeControls contentFit="contain" />
        ) : (
          <ActivityIndicator color="#fff" />
        )}

        <Tap
          style={[styles.tutup, { top: insets.top + S.sm }]}
          hitSlop={10}
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel="Tutup video"
        >
          <StrokeIcon name="close" size={20} color="#fff" />
        </Tap>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  layar: { flex: 1, backgroundColor: '#000', alignItems: 'center', justifyContent: 'center' },
  video: { width: '100%', height: '100%' },
  pesanKotak: { paddingHorizontal: GUTTER },
  pesan: {
    fontFamily: FONT.semibold,
    fontSize: TEKS.isi,
    lineHeight: 21,
    color: 'rgba(255,255,255,.85)',
    textAlign: 'center',
  },
  tutup: {
    position: 'absolute',
    left: GUTTER,
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,.55)',
  },
});
