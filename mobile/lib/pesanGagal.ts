/**
 * Terjemahan pesan gagal dari Supabase ke bahasa user. Dipisah dari auth.ts
 * (yang narik React Native) biar bisa dites di selftest.
 *
 * Balikin null kalau pesannya nggak dikenal — pemanggil yang mutusin mau
 * nyatet apa dan nampilin kalimat cadangan.
 */
export function pesanAuth(msg: string): string | null {
  const m = msg.toLowerCase();
  if (m.includes('invalid login')) return 'Email atau passwordnya salah.';
  if (m.includes('already registered')) return 'Email ini udah kedaftar. Coba masuk aja.';
  if (m.includes('email not confirmed')) return 'Emailnya belum dikonfirmasi. Cek inbox kamu.';
  if (m.includes('network') || m.includes('fetch')) return 'Nggak bisa nyambung ke server. Cek koneksimu.';
  if (m.includes('rate limit') || m.includes('too many')) return 'Kebanyakan percobaan. Tunggu beberapa menit, lalu coba lagi.';
  if (m.includes('password') && m.includes('least')) return 'Password minimal 8 karakter.';
  // Provider email dimatiin di dashboard Supabase. Dulu jatuh ke kalimat
  // cadangan "cek koneksimu" — user ngecek wifi padahal jalurnya emang ditutup.
  if (m.includes('logins are disabled') || m.includes('signups are disabled') || m.includes('signups not allowed')) {
    return m.includes('login')
      ? 'Masuk pakai email lagi ditutup. Coba masuk pakai Google atau Apple.'
      : 'Daftar pakai email lagi ditutup. Coba daftar pakai Google atau Apple.';
  }
  return null;
}

/**
 * AI cuma buat akun Apple/Google (kode server `perlu_login`, juga dilempar
 * app sendiri kalau nggak ada sesi akun). Layar nampilin tombol masuk.
 */
export const PESAN_PERLU_LOGIN = 'Bikin pakai AI butuh akun. Masuk pakai Apple atau Google dulu, gratis kok.';
/** Token ditolak server (`unauthorized`): sesinya udah nggak sah. */
export const PESAN_SESI_HABIS = 'Sesi kamu udah habis. Masuk lagi dulu, ya.';

/** Error dari supabase-js ini gara-gara jaringan (bukan ditolak server)? */
export function putusKoneksi(e: unknown): boolean {
  if (!e || typeof e !== 'object') return false;
  const { name, status, message } = e as { name?: unknown; status?: unknown; message?: unknown };
  // supabase-js ngebungkus fetch yang gagal jadi AuthRetryableFetchError (status 0).
  if (name === 'AuthRetryableFetchError' || status === 0) return true;
  return e instanceof TypeError && /fetch|network/i.test(String(message));
}
