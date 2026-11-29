/**
 * Satu tangga angka buat semua gerakan di app. Padanan React Native dari
 * `_root.css` punya transitions.dev.
 *
 * Sebelum ini tiap layar milih angkanya sendiri: layar masuk 260ms, geseran
 * yang sama pas dilepas jari 220ms, batal 180ms, titik onboarding 300ms. Nggak
 * ada yang salah satu-satu, tapi gerakan yang SAMA jadi beda kecepatan
 * tergantung dibuka dari mana, dan itu yang bikin app kerasa nggak satu barang.
 *
 * Aturan pakainya bukan "pilih yang angkanya paling dekat", tapi "pilih yang
 * KEGUNAANNYA cocok". Nutup modal 300ms tetap turun ke `cepat` (150), karena
 * yang dicocokin "nutup modal", bukan angkanya.
 */
import { Easing } from 'react-native';

export const DURASI = {
  /** Jeda antar-item di daftar yang muncul berurutan. */
  tumpuk: 40,
  /** Jeda niat: tooltip nunggu segini biar jari yang cuma lewat nggak mancing. */
  mikro: 80,
  /** Nutup dropdown/modal, tukar teks. */
  cepat: 150,
  /** Buka dropdown/modal, tukar ikon, tab geser, pindah halaman. */
  sedang: 250,
  /** Nutup panel, nutup toast. */
  agakLambat: 350,
  /** Buka panel, isi skeleton muncul. */
  lambat: 400,
  /** Momen yang sengaja ditonjolin: lencana muncul, centang berhasil. */
  panjang: 500,
} as const;

export const GERAK = {
  /**
   * Bawaan buat semua yang sifatnya PERMUKAAN: buka, tutup, geser halaman,
   * ganti ukuran, pindah posisi.
   */
  halus: Easing.bezier(0.22, 1, 0.36, 1),
  /** Tukar ikon, tukar teks, teks muncul. */
  keluarMasuk: Easing.inOut(Easing.ease),
  /** Cuma buat yang MASUK dan sengaja mantul, misal lencana pop. */
  mantul: Easing.bezier(0.34, 1.36, 0.64, 1),
  /** Kilau, denyut skeleton, spinner. Jangan dipakai buat buka-tutup. */
  rata: Easing.linear,
} as const;

/**
 * Aturan yang paling gampang kelupaan: BUKA itu ajakan, TUTUP itu minggir.
 * Tutup selalu lebih cepat dan lebih diam dari buka, dan tutup HARAM dikasih
 * jeda atau kurva mantul.
 *
 * Kecualinya gerakan yang sebenarnya satu gerakan bolak-balik, bukan pasangan
 * buka-tutup: tab geser, accordion, pindah halaman, tukar ikon. Yang itu sama
 * cepatnya dua arah.
 */
export const BUKA_TUTUP = {
  modal: { buka: DURASI.sedang, tutup: DURASI.cepat },
  panel: { buka: DURASI.lambat, tutup: DURASI.agakLambat },
  /** Toast kebalik: datangnya sengaja kalem, perginya buru-buru. */
  toast: { buka: DURASI.agakLambat, tutup: DURASI.sedang },
} as const;

/**
 * Pegas critically damped (nggak mantul), respons ±0.3 detik ala Apple:
 * stiffness = (2π/0.3)², damping = 4π/0.3. Buat lepas jari & umpan balik
 * tekan. Mulai dari nilai yang lagi kepasang, jadi bisa disela kapan aja.
 */
export const PEGAS = { stiffness: 439, damping: 42, mass: 1 } as const;
