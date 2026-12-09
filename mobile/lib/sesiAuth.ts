/**
 * Aturan nyamain user app dengan sesi supabase-js (K-5). Dipisah dari auth.ts
 * biar bisa dites di selftest tanpa React Native.
 *
 * Kenapa perlu: sesi supabase-js bisa berubah di belakang app — logout di HP
 * lain mencabut refresh token, refresh gagal, dsb. Tanpa disamain, app masih
 * nganggep user A login padahal sesinya udah nggak ada (atau udah sesi orang
 * lain), dan "Hapus akun" / sinkron jalan atas nama identitas yang salah.
 */

/** Bentuk minimal sesi supabase-js yang dibaca di sini. */
export type SesiMinimal = {
  user: {
    id: string;
    email?: string | null;
    is_anonymous?: boolean;
    user_metadata?: Record<string, unknown> | null;
  };
} | null;

export type UserMinimal = { id: string; email: string; name: string; local: boolean };

export type Keputusan =
  | { aksi: 'biarkan' }
  /** Sesi udah nggak ada: user app di-null-in. */
  | { aksi: 'keluar' }
  /** Sesi ada tapi bukan punya user ini (atau anonim): keluar penuh. */
  | { aksi: 'tidakCocok' }
  | { aksi: 'perbarui'; email: string; name: string };

/** Sesi ini sah buat user akun `u`? Dipakai juga sebelum hapus akun. */
export const sesiMilik = (s: SesiMinimal, uid: string): boolean =>
  !!s && s.user.id === uid && !s.user.is_anonymous;

export function putuskanSesi(user: UserMinimal | null, event: string, sesi: SesiMinimal): Keputusan {
  // Tamu & layar masuk: login sendiri yang masang user (urutannya penting, lihat
  // masukRemote). Sesi anonim lama punya tamu juga nggak boleh nyentuh apa-apa.
  if (!user || user.local) return { aksi: 'biarkan' };
  if (event === 'SIGNED_OUT') return { aksi: 'keluar' };
  if (event !== 'TOKEN_REFRESHED' && event !== 'USER_UPDATED' && event !== 'SIGNED_IN') return { aksi: 'biarkan' };
  if (!sesi) return { aksi: 'keluar' };
  if (!sesiMilik(sesi, user.id)) return { aksi: 'tidakCocok' };
  const email = sesi.user.email || user.email;
  const meta = sesi.user.user_metadata?.name;
  const name = typeof meta === 'string' && meta.trim() ? meta.trim() : user.name;
  if (email === user.email && name === user.name) return { aksi: 'biarkan' };
  return { aksi: 'perbarui', email, name };
}

// --- Penanda "pindahin script tamu ke akun" (K-8, dipakai pindahLokal.ts) ---

/** Niat pindah cuma berlaku segini. Lewat itu dianggap basi. */
export const UMUR_PINDAH_MS = 24 * 60 * 60 * 1000;

export type Penanda = { dari: string; at: number };

/**
 * Baca penanda. Format lama (id polos tanpa waktu) & yang lewat 24 jam
 * dianggap basi: nggak ada cara tau itu niat siapa dan kapan.
 */
export function bacaPenanda(raw: string | null, now = Date.now()): Penanda | null {
  if (!raw) return null;
  try {
    const p = JSON.parse(raw) as Partial<Penanda> | null;
    if (typeof p?.dari !== 'string' || typeof p.at !== 'number') return null;
    if (!(now - p.at >= 0 && now - p.at <= UMUR_PINDAH_MS)) return null;
    return { dari: p.dari, at: p.at };
  } catch {
    return null;
  }
}
