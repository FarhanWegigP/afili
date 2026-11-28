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
import { PanResponder } from 'react-native';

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

/** `maju(1)` = geser ke kiri (berikutnya), `maju(-1)` = geser ke kanan. */
export const geserSamping = (maju: (arah: 1 | -1) => void) =>
  PanResponder.create({
    // Syarat kedua yang wajib: geraknya harus dominan mendatar. Tanpa itu,
    // scroll ke bawah yang sedikit mleyot ikut kebaca geseran.
    onMoveShouldSetPanResponderCapture: (_e, g) =>
      Math.abs(g.dx) > MULAI && Math.abs(g.dx) > Math.abs(g.dy) * DOMINAN,
    onPanResponderRelease: (_e, g) => {
      // Yang dinilai titik yang DITUJU jari, bukan titik jari lepas: posisi
      // ditambah proyeksi kecepatannya (rumus Apple, decelerationRate 0.99 =
      // rasa yang lebih tegas). Jadi jentikan cepat yang pendek tetap kehitung,
      // dan tarikan jauh yang dibalikin arahnya di akhir nggak ikut kehitung.
      const ujung = g.dx + (g.vx * 0.99) / (1 - 0.99);
      if (ujung < -JADI && g.dx < 0) maju(1);
      else if (ujung > JADI && g.dx > 0) maju(-1);
    },
  });
