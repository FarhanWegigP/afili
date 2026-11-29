/**
 * Geser kiri/kanan buat maju/mundur satu langkah — dipakai baris tanggal di Home
 * & Calendar (pindah minggu), dan kartu detail di Calendar (pindah script).
 *
 * Dipisah ke sini bukan karena barisnya banyak, tapi karena satu barisnya halus
 * dan gampang salah: pakai fase CAPTURE, bukan `onMoveShouldSetPanResponder`
 * biasa. Tiap tanggal itu Tap sendiri-sendiri, dan begitu salah satunya jadi
 * responder, induknya nggak pernah ditanya lagi — fase capture ditanya duluan,
 * jadi cuma di situ geserannya kebagian.
 */
import { Animated, PanResponder } from 'react-native';

import { PEGAS } from './motion';

/**
 * Sejauh mana jari gerak sebelum dianggap geseran, bukan ketukan yang goyang.
 *
 * 8, bukan 12: ScrollView tegak ngambil gesture di sekitar 10pt. Selama ambang
 * kita di atas angka itu, geseran yang miring dikit aja keburu direbut dia dan
 * halamannya yang naik-turun. Sekarang kita nanya duluan.
 */
const MULAI = 8;

/**
 * Seberapa dominan geraknya harus mendatar. 1.2, bukan 2.
 *
 * 2 itu artinya jari wajib dalam ~26 derajat dari garis lurus — susah banget
 * sambil megang HP satu tangan. 1.2 ngelonggarin ke ~40 derajat, tapi tetap
 * nolak yang jelas-jelas tegak, jadi scroll biasa nggak kecolongan.
 */
const DOMINAN = 1.2;

/** Sejauh mana harus ditarik sebelum geserannya beneran kehitung. */
const JADI = 40;

/**
 * Karet: makin jauh ditarik makin berat (rumus rubber-band iOS). Konten di
 * sebelahnya nggak digambar, jadi geserannya cukup ngasih tanda "ikut jari",
 * bukan nyeret halaman penuh.
 */
const karet = (dx: number, d = 120, c = 0.55) =>
  Math.sign(dx) * (1 - 1 / ((Math.abs(dx) * c) / d + 1)) * d;

/**
 * `maju(1)` = geser ke kiri (berikutnya), `maju(-1)` = geser ke kanan.
 *
 * `x` (opsional) = posisi konten. Dikasih = kontennya ikut jari (gestures:
 * track 1:1 dengan karet), dan pas jadi pindah, isi barunya masuk dari arah
 * geseran pakai pegas yang mulai dari kecepatan jari. Tanpa `x` = cuma
 * keputusan, kayak dulu. `pelan` = Kurangi Gerakan: tetap ikut jari, tapi
 * pindahnya langsung.
 */
export const geserSamping = (
  maju: (arah: 1 | -1) => void,
  x?: Animated.Value,
  pelan?: () => boolean,
) => {
  const pegas = (vx: number) =>
    x &&
    Animated.spring(x, { toValue: 0, velocity: vx * 1000, ...PEGAS, useNativeDriver: true }).start();
  return PanResponder.create({
    // Syarat kedua yang wajib: geraknya harus dominan mendatar. Tanpa itu,
    // scroll ke bawah yang sedikit mleyot ikut kebaca geseran.
    onMoveShouldSetPanResponderCapture: (_e, g) =>
      Math.abs(g.dx) > MULAI && Math.abs(g.dx) > Math.abs(g.dy) * DOMINAN,
    // Masih mental dari geseran sebelumnya? Tangkep di tempat.
    onPanResponderGrant: () => x?.stopAnimation(),
    onPanResponderMove: (_e, g) => x?.setValue(karet(g.dx)),
    onPanResponderRelease: (_e, g) => {
      // Yang dinilai titik yang DITUJU jari, bukan titik jari lepas: posisi
      // ditambah proyeksi kecepatannya (rumus Apple, decelerationRate 0.99 =
      // rasa yang lebih tegas). Jadi jentikan cepat yang pendek tetap kehitung,
      // dan tarikan jauh yang dibalikin arahnya di akhir nggak ikut kehitung.
      const ujung = g.dx + (g.vx * 0.99) / (1 - 0.99);
      const arah: 1 | -1 | 0 = ujung < -JADI && g.dx < 0 ? 1 : ujung > JADI && g.dx > 0 ? -1 : 0;
      if (!arah) return pegas(g.vx);
      maju(arah);
      if (!x) return;
      if (pelan?.()) return x.setValue(0);
      // Isi baru datang dari sisi yang ditarik jari, 24pt — cukup buat kebaca
      // arahnya tanpa pura-pura halaman sebelahnya beneran ada.
      x.setValue(arah * 24);
      pegas(g.vx);
    },
    onPanResponderTerminate: () => pegas(0),
  });
};
