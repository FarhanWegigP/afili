/**
 * Getaran (haptic) buat momen yang PENTING doang: rekaman mulai/berhenti,
 * script jadi, video kesimpen, teks kesalin.
 *
 * Sengaja nggak dipasang di tiap tombol. Getaran yang muncul di mana-mana
 * ngajarin user buat nggak meduliin getaran sama sekali, dan yang beneran
 * penting (rekaman MULAI) jadi tenggelam.
 *
 * Dipanggil di momen kejadiannya, bukan di momen tombolnya ditekan — biar yang
 * dirasain jempol sama dengan yang kejadian di layar.
 *
 * Gagal = diam. HP tanpa motor getar, web, atau simulator nggak boleh bikin
 * alur utamanya error cuma gara-gara getarannya.
 */
import * as Haptics from 'expo-haptics';

const aman = (p: Promise<void>) => {
  p.catch(() => {});
};

/** Sesuatu beres: script jadi, video kesimpen. */
export const getarSukses = () => aman(Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success));

/** Gagal yang perlu dilihat: generate gagal, simpan gagal. */
export const getarGagal = () => aman(Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error));

/** Ketukan tegas: rekaman mulai / berhenti. */
export const getarKuat = () => aman(Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium));

/** Konfirmasi kecil: teks kesalin. */
export const getarRingan = () => aman(Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light));

/**
 * Tik detent roda pemilih — kelas getar yang sama dengan UIPickerView iOS
 * (selection, bukan impact). Pengecualian sadar dari aturan "momen penting
 * doang": di roda, getar INI umpan balik posisinya, bukan hiasan.
 */
export const getarPilih = () => aman(Haptics.selectionAsync());
