/**
 * Preview hasil rekaman + pilih potongan (trim).
 *
 * Soal "cut": memotong FILE video butuh AVFoundation — modul lokal
 * `modules/video-tools`, cuma ada di development build iOS. Di sana potongan
 * yang dipilih di sini beneran motong filenya sebelum masuk Galeri (lihat
 * `simpan()` di RecordScreen). Di Expo Go / Android modulnya nggak ada, jadi
 * titik masuk/keluarnya cuma dicatat di script dan dipakai pas diputar.
 */
import { useEvent } from 'expo';
import { Image } from 'expo-image';
import { useVideoPlayer, VideoView, type VideoThumbnail } from 'expo-video';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, PanResponder, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import Tap from './Tap';
import { StrokeIcon } from './icons';
import * as videoTools from '../modules/video-tools';
import { BLUE, FONT, TEKS, GUTTER, RADIUS, S } from '../theme';

const HANDLE = 22;
/** Tinggi track — sekaligus tinggi filmstrip & area sentuh pegangan. */
const TRACK_H = 44;
/** Lebar kira-kira satu frame filmstrip. Video tegak 9:16 setinggi track ≈ 25pt. */
const FRAME_W = 28;
/**
 * Potongan terpendek yang masuk akal. 0.1 detik = satu-dua frame, dan itu
 * memang tujuannya: buang potongan sekecil mungkin, bukan bikin videonya pendek.
 */
const MIN_LEN = 0.1;
/** Besar satu ketukan tombol halus. */
const NUDGE = 0.1;

const round1 = (n: number) => Math.round(n * 10) / 10;

const mmss = (d: number) =>
  `${String(Math.floor(d / 60)).padStart(2, '0')}:${String(Math.floor(d % 60)).padStart(2, '0')}`;

export type Trim = { start: number; end: number };

export default function Preview({
  uri,
  busy,
  error,
  onRetake,
  onSave,
}: {
  uri: string;
  busy?: boolean;
  error?: string | null;
  onRetake: () => void;
  /** `dipotong` = user beneran ngegeser pegangan, bukan nyimpen utuh. */
  onSave: (trim: Trim, dipotong: boolean) => void;
}) {
  const insets = useSafeAreaInsets();

  const player = useVideoPlayer(uri, (p) => {
    p.loop = false;
    p.timeUpdateEventInterval = 0.1;
    p.play();
  });

  // Payload timeUpdate punya field live-stream juga; yang dipakai cuma
  // currentTime, jadi diambil lewat listener sendiri biar tipenya nggak
  // maksa kita ngarang field yang nggak relevan.
  const [currentTime, setCurrentTime] = useState(0);
  useEffect(() => {
    const sub = player.addListener('timeUpdate', (e) => setCurrentTime(e.currentTime));
    return () => sub.remove();
  }, [player]);

  const { isPlaying } = useEvent(player, 'playingChange', { isPlaying: player.playing });

  // duration awalnya 0 sampai filenya kebaca; disimpen begitu udah jelas.
  const [dur, setDur] = useState(0);
  const [trim, setTrim] = useState<Trim>({ start: 0, end: 0 });
  const end = trim.end || dur;
  const trimRef = useRef(trim);
  trimRef.current = { start: trim.start, end };

  // Lebar track diukur, bukan ditebak dari lebar layar — padding bisa berubah.
  const [trackW, setTrackW] = useState(0);
  const perSec = dur > 0 && trackW > 0 ? trackW / dur : 0;

  const seekTo = (t: number) => player.seekBy(t - player.currentTime);

  useEffect(() => {
    if (!dur && player.duration > 0) setDur(player.duration);
  }, [dur, currentTime, player]);

  // Balik ke awal potongan begitu kelewat ujungnya. Ini yang bikin preview
  // cuma muterin bagian yang dipilih, bukan seluruh file.
  useEffect(() => {
    if (dur > 0 && currentTime > end + 0.05) seekTo(trim.start);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentTime, end, dur, trim.start]);

  // Filmstrip di belakang track. Tanpa gambar, motongnya buta: yang keliatan
  // cuma garis, nggak ketauan di detik mana lagi ngomong apa.
  const [frames, setFrames] = useState<VideoThumbnail[]>([]);
  useEffect(() => {
    if (!dur || !trackW) return;
    let batal = false;
    const n = Math.max(1, Math.ceil(trackW / FRAME_W));
    // Diambil di TENGAH tiap irisan, bukan di ujungnya — frame 0 sering masih
    // gelap (kamera baru nyala) dan frame terakhir bisa lewat dari durasi.
    const times = Array.from({ length: n }, (_, i) => ((i + 0.5) * dur) / n);
    player
      .generateThumbnailsAsync(times, { maxHeight: TRACK_H * 2 })
      .then((t) => {
        if (!batal) setFrames(t);
      })
      // Gagal = balik ke track polos. Motongnya tetap jalan, cuma tanpa gambar.
      .catch(() => {});
    return () => {
      batal = true;
    };
  }, [dur, trackW, player]);

  // Posisi pegangan waktu jari MULAI nempel. `g.dx` itu jarak TOTAL sejak
  // nempel, jadi dasarnya harus dibekuin sekali di sini. Dulu dibaca ulang dari
  // trimRef tiap gerakan — yang udah ikut geser — jadi jaraknya kejumlah
  // berkali-kali: geser 60px jadi 21 detik, harusnya 6.
  const asal = useRef<Trim>({ start: 0, end: 0 });

  const drag = (which: 'start' | 'end') =>
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderGrant: () => {
        asal.current = trimRef.current;
        // Diam selama digeser: frame yang keliatan = persis titik potongnya.
        player.pause();
      },
      onPanResponderMove: (_, g) => {
        if (!perSec) return;
        const a = asal.current;
        const raw = (which === 'start' ? a.start : a.end) + g.dx / perSec;
        const t =
          which === 'start'
            ? Math.min(Math.max(0, raw), a.end - MIN_LEN)
            : Math.max(Math.min(dur, raw), a.start + MIN_LEN);
        setTrim((p) => (which === 'start' ? { start: t, end: p.end || dur } : { start: p.start, end: t }));
        seekTo(t);
      },
      // Baca dari trimRef, bukan `trim`: responder ini dibikin lewat
      // useMemo([perSec, dur]), jadi `trim` dari dalam sini itu nilai basi
      // waktu memo dibikin (biasanya {0,0}).
      onPanResponderRelease: () => seekTo(trimRef.current.start),
      onPanResponderTerminate: () => seekTo(trimRef.current.start),
    });

  const startPan = useMemo(() => drag('start'), [perSec, dur]);
  const endPan = useMemo(() => drag('end'), [perSec, dur]);

  /** Geser satu titik sebanyak d detik, tetap jaga jarak minimum & batas file. */
  const nudge = (which: 'start' | 'end', d: number) =>
    setTrim((t) => {
      const e = t.end || dur;
      if (which === 'start') {
        return { start: round1(Math.min(Math.max(0, t.start + d), e - MIN_LEN)), end: e };
      }
      return { start: t.start, end: round1(Math.max(Math.min(dur, e + d), t.start + MIN_LEN)) };
    });

  /**
   * Buang take = nggak bisa dibalikin: filenya belum kesimpen ke mana pun.
   * Satu salah sentuh di X (pojok yang gampang kepencet pas mau nonton ulang)
   * dulu langsung ngilangin take yang mungkin udah bagus.
   */
  const buang = () =>
    Alert.alert('Buang rekaman ini?', 'Rekaman ini belum disimpan dan bakal ilang.', [
      { text: 'Batal', style: 'cancel' },
      { text: 'Buang rekaman', style: 'destructive', onPress: onRetake },
    ]);

  const len = Math.max(0, end - trim.start);
  const dipotong = dur > 0 && len < dur - 0.05;

  return (
    <View style={styles.screen}>
      <VideoView player={player} style={StyleSheet.absoluteFill} nativeControls={false} contentFit="contain" />

      {/* Tap di mana aja buat play/pause */}
      <Pressable
        style={StyleSheet.absoluteFill}
        accessibilityRole="button"
        accessibilityLabel={isPlaying ? 'Jeda pratinjau' : 'Putar pratinjau'}
        onPress={() => {
          if (isPlaying) player.pause();
          else {
            if (currentTime < trim.start || currentTime > end) seekTo(trim.start);
            player.play();
          }
        }}
      >
        {!isPlaying ? (
          <View style={styles.playWrap}>
            <View style={styles.playBtn}>
              <View style={styles.playTri} />
            </View>
          </View>
        ) : null}
      </Pressable>

      <View style={[styles.top, { paddingTop: insets.top + S.sm }]} pointerEvents="box-none">
        <Tap style={styles.roundBtn} hitSlop={8} onPress={buang} accessibilityLabel="Buang rekaman">
          <StrokeIcon name="close" size={20} color="#fff" strokeWidth={2.4} />
        </Tap>
        <Text style={styles.title}>Pratinjau</Text>
        <View style={styles.roundBtn} />
      </View>

      <View style={[styles.bottom, { paddingBottom: insets.bottom + S.lg }]}>
        {error ? <Text style={styles.error}>{error}</Text> : null}

        <View style={styles.timeRow}>
          <Text style={styles.time}>{mmss(Math.max(0, currentTime - trim.start))}</Text>
          <Text style={[styles.time, dipotong && styles.timeCut]}>
            {dipotong ? `${len.toFixed(1)}s dari ${dur.toFixed(1)}s` : `${dur.toFixed(1)}s`}
          </Text>
        </View>

        {/* Track trim */}
        <View style={styles.track} onLayout={(e) => setTrackW(e.nativeEvent.layout.width)}>
          {frames.length ? (
            <View style={styles.strip}>
              {frames.map((f, i) => (
                <Image key={i} source={f} style={styles.frame} contentFit="cover" />
              ))}
            </View>
          ) : (
            <View style={styles.trackBase} />
          )}
          {perSec ? (
            <>
              {frames.length ? (
                <>
                  {/* Bagian yang kebuang digelapin, yang disimpen dibingkai. */}
                  <View style={[styles.dim, { left: 0, width: trim.start * perSec }]} />
                  <View style={[styles.dim, { left: end * perSec, right: 0 }]} />
                  <View
                    style={[styles.frameSel, { left: trim.start * perSec, width: Math.max(2, len * perSec) }]}
                  />
                </>
              ) : (
                <View
                  style={[
                    styles.trackSel,
                    { left: trim.start * perSec, width: Math.max(2, len * perSec) },
                  ]}
                />
              )}
              <View
                style={[
                  styles.playhead,
                  frames.length ? styles.playheadFull : null,
                  { left: Math.min(trackW, currentTime * perSec) },
                ]}
              />
              <View
                style={[styles.handle, { left: trim.start * perSec - HANDLE / 2 }]}
                {...startPan.panHandlers}
              >
                <View style={styles.handleBar} />
              </View>
              <View
                style={[styles.handle, { left: end * perSec - HANDLE / 2 }]}
                {...endPan.panHandlers}
              >
                <View style={styles.handleBar} />
              </View>
            </>
          ) : (
            <ActivityIndicator color="#fff" style={styles.trackLoading} />
          )}
        </View>

        {/* Tombol halus. Narik pegangan di layar 390pt itu ~0.1 detik per
            piksel buat video 40 detik — nggak cukup teliti buat buang potongan
            0.1 detik, jadi disediain ketukan pasti. */}
        <View style={styles.fineRow}>
          <Fine
            label="Awal"
            value={trim.start}
            onMinus={() => nudge('start', -NUDGE)}
            onPlus={() => nudge('start', NUDGE)}
          />
          <Fine
            label="Akhir"
            value={end}
            onMinus={() => nudge('end', -NUDGE)}
            onPlus={() => nudge('end', NUDGE)}
          />
        </View>

        <Text style={styles.hint}>
          {dipotong
            ? videoTools.tersedia
              ? 'Bagian yang gelap dibuang waktu disimpan'
              : 'Video di Galeri tetap utuh'
            : 'Geser pegangan buat motong'}
        </Text>

        <View style={styles.actions}>
          <Tap style={styles.ghost} onPress={buang} disabled={busy}>
            <Text style={styles.ghostText} numberOfLines={1} maxFontSizeMultiplier={1.4}>
              Rekam ulang
            </Text>
          </Tap>
          <Tap
            style={[styles.primary, busy && styles.primaryBusy]}
            disabled={busy || !dur}
            onPress={() => onSave({ start: trim.start, end }, dipotong)}
          >
            {busy ? <ActivityIndicator color="#fff" /> : null}
            {/* Bilang ke MANA: user perlu tau videonya bakal ada di Galeri buat di-upload. */}
            <Text style={styles.primaryText} numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1.4}>
              Simpan ke Galeri
            </Text>
          </Tap>
        </View>
      </View>
    </View>
  );
}

/** Satu pasang tombol −/+ dengan angka detik di tengahnya. */
function Fine({
  label,
  value,
  onMinus,
  onPlus,
}: {
  label: string;
  value: number;
  onMinus: () => void;
  onPlus: () => void;
}) {
  return (
    <View style={styles.fine}>
      <Text style={styles.fineLabel}>{label}</Text>
      <View style={styles.fineCtrl}>
        <Tap style={styles.fineBtn} onPress={onMinus} hitSlop={6} accessibilityLabel={`${label}, mundur 0,1 detik`}>
          <Text style={styles.fineSign}>−</Text>
        </Tap>
        <Text style={styles.fineValue}>{value.toFixed(1)}s</Text>
        <Tap style={styles.fineBtn} onPress={onPlus} hitSlop={6} accessibilityLabel={`${label}, maju 0,1 detik`}>
          <Text style={styles.fineSign}>+</Text>
        </Tap>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  // `absoluteFill`, bukan `absoluteFillObject`: yang kedua dicabut dari tipe RN
  // di 0.86. Isinya sama persis (position absolute + nol di empat sisi), dan
  // yang ini emang dimaksudkan buat di-spread kayak gini.
  screen: { ...StyleSheet.absoluteFill, backgroundColor: '#0b0d10', zIndex: 10 },

  playWrap: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  playBtn: {
    width: 74,
    height: 74,
    borderRadius: 37,
    backgroundColor: 'rgba(0,0,0,.62)',
    alignItems: 'center',
    justifyContent: 'center',
    paddingLeft: 6,
  },
  playTri: {
    width: 0,
    height: 0,
    borderTopWidth: 15,
    borderBottomWidth: 15,
    borderLeftWidth: 25,
    borderTopColor: 'transparent',
    borderBottomColor: 'transparent',
    borderLeftColor: '#fff',
  },

  top: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: GUTTER,
  },
  roundBtn: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: 'rgba(0,0,0,.62)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { fontFamily: FONT.extrabold, fontSize: TEKS.besar, color: '#fff' },

  bottom: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: GUTTER,
    paddingTop: S.lg,
    backgroundColor: 'rgba(0,0,0,.62)',
  },
  error: {
    fontFamily: FONT.semibold,
    fontSize: TEKS.keterangan,
    lineHeight: 19,
    color: '#ffd9d3',
    backgroundColor: 'rgba(150,40,25,.8)',
    borderRadius: RADIUS.chip,
    padding: S.md,
    marginBottom: S.md,
  },

  timeRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: S.sm },
  time: { fontFamily: FONT.bold, fontSize: TEKS.keterangan, color: '#fff', fontVariant: ['tabular-nums'] },
  timeCut: { color: '#bfe4ff' },

  track: { height: TRACK_H, justifyContent: 'center' },
  trackBase: { height: 6, borderRadius: 3, backgroundColor: 'rgba(255,255,255,.22)' },
  strip: {
    ...StyleSheet.absoluteFill,
    flexDirection: 'row',
    borderRadius: 8,
    overflow: 'hidden',
    backgroundColor: 'rgba(255,255,255,.08)',
  },
  frame: { flex: 1, height: '100%' },
  dim: { position: 'absolute', top: 0, bottom: 0, backgroundColor: 'rgba(11,13,16,.62)' },
  frameSel: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    borderWidth: 2,
    borderRadius: 8,
    borderColor: '#54abf2',
  },
  trackSel: {
    position: 'absolute',
    height: 6,
    borderRadius: 3,
    backgroundColor: '#54abf2',
  },
  playhead: {
    position: 'absolute',
    width: 2,
    height: 18,
    borderRadius: 1,
    backgroundColor: '#fff',
  },
  playheadFull: { height: TRACK_H },
  handle: {
    position: 'absolute',
    width: HANDLE,
    height: TRACK_H,
    alignItems: 'center',
    justifyContent: 'center',
  },
  handleBar: {
    width: 6,
    height: 26,
    borderRadius: 3,
    backgroundColor: '#fff',
    boxShadow: '0 2px 6px rgba(0,0,0,.5)',
  },
  trackLoading: { alignSelf: 'center' },

  fineRow: { flexDirection: 'row', gap: S.md, marginTop: S.xs },
  fine: { flex: 1, alignItems: 'center', gap: S.xs },
  fineLabel: { fontFamily: FONT.semibold, fontSize: TEKS.mikro, color: 'rgba(255,255,255,.9)' },
  fineCtrl: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,.12)',
    borderRadius: RADIUS.chip,
    paddingHorizontal: S.xs,
  },
  fineBtn: { width: 34, height: 34, alignItems: 'center', justifyContent: 'center' },
  fineSign: { fontFamily: FONT.bold, fontSize: TEKS.judulKecil, lineHeight: 22, color: '#fff' },
  fineValue: {
    minWidth: 52,
    textAlign: 'center',
    fontFamily: FONT.bold,
    fontSize: TEKS.keterangan,
    color: '#fff',
  },

  hint: {
    fontFamily: FONT.regular,
    fontSize: TEKS.mikro,
    lineHeight: 17,
    color: 'rgba(255,255,255,.9)',
    marginTop: S.xs,
  },

  actions: { flexDirection: 'row', gap: S.md, marginTop: S.lg },
  ghost: {
    flex: 1,
    minHeight: 52,
    borderRadius: RADIUS.card,
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,.5)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  ghostText: { fontFamily: FONT.bold, fontSize: TEKS.besar, color: '#fff' },
  primary: {
    flex: 1,
    minHeight: 52,
    borderRadius: RADIUS.card,
    backgroundColor: BLUE,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: S.sm,
  },
  primaryBusy: { opacity: 0.7 },
  primaryText: { fontFamily: FONT.extrabold, fontSize: TEKS.besar, color: '#fff' },
});
