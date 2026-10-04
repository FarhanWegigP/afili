/**
 * Sesi user. Dua jalur, satu API:
 *   - Supabase kalau .env-nya diisi (akun beneran, bisa dipakai lintas device)
 *   - akun lokal kalau belum (tetap punya id sendiri, data tetap kepisah)
 * Layar nggak perlu tau yang mana yang lagi jalan.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import { useSyncExternalStore } from 'react';

import { isRemote, supabase } from './supabase';

const KEY = 'afili.session.v1';

export type User = {
  id: string;
  email: string;
  name: string;
  /** true = akun lokal, belum kesambung ke Supabase */
  local: boolean;
};

type State = { ready: boolean; user: User | null };

let state: State = { ready: false, user: null };
const listeners = new Set<() => void>();

function set(next: State) {
  state = next;
  listeners.forEach((l) => l());
}

async function persist(user: User | null) {
  if (user) await AsyncStorage.setItem(KEY, JSON.stringify(user));
  else await AsyncStorage.removeItem(KEY);
}

/** Nama tampilan: dari metadata, kalau kosong ambil bagian depan email. */
const displayName = (email: string, meta?: Record<string, unknown>) =>
  (typeof meta?.name === 'string' && meta.name.trim()) || email.split('@')[0] || 'Kreator';

let loading: Promise<void> | null = null;
export function loadAuth() {
  loading ??= (async () => {
    try {
      if (isRemote && supabase) {
        const { data } = await supabase.auth.getSession();
        const s = data.session;
        if (s?.user?.email) {
          const u: User = {
            id: s.user.id,
            email: s.user.email,
            name: displayName(s.user.email, s.user.user_metadata),
            local: false,
          };
          set({ ready: true, user: u });
          await persist(u);
          return;
        }
      }
      const raw = await AsyncStorage.getItem(KEY);
      const saved: User | null = raw ? JSON.parse(raw) : null;
      // Sampai sini artinya Supabase nggak punya sesi aktif. Sesi lokal boleh
      // dipulihkan; sesi remote yang tersimpan berarti udah kedaluwarsa.
      set({ ready: true, user: saved?.local ? saved : null });
    } catch {
      set({ ready: true, user: null });
    }
  })();
  return loading;
}

export function useAuth(): State {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => state,
  );
}

export class AuthError extends Error {}

const cleanEmail = (e: string) => e.trim().toLowerCase();

function validate(email: string, password: string) {
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail(email))) {
    throw new AuthError('Format emailnya belum bener.');
  }
  if (password.length < 6) throw new AuthError('Password minimal 6 karakter.');
}

export async function signIn(email: string, password: string) {
  validate(email, password);
  if (isRemote && supabase) {
    const { data, error } = await supabase.auth.signInWithPassword({
      email: cleanEmail(email),
      password,
    });
    if (error) throw new AuthError(translate(error.message));
    const u: User = {
      id: data.user.id,
      email: data.user.email ?? cleanEmail(email),
      name: displayName(cleanEmail(email), data.user.user_metadata),
      local: false,
    };
    set({ ready: true, user: u });
    await persist(u);
    return u;
  }
  return localSession(cleanEmail(email));
}

export async function signUp(email: string, password: string, name: string) {
  validate(email, password);
  if (!name.trim()) throw new AuthError('Namanya diisi dulu ya.');
  // 8 cuma buat akun BARU. Login tetap 6, karena akun yang udah terlanjur
  // dibikin pakai 6-7 karakter nggak boleh tiba-tiba kekunci di luar.
  if (password.length < 8) throw new AuthError('Password minimal 8 karakter.');
  if (isRemote && supabase) {
    const { data, error } = await supabase.auth.signUp({
      email: cleanEmail(email),
      password,
      options: { data: { name: name.trim() } },
    });
    if (error) throw new AuthError(translate(error.message));
    if (!data.session) {
      throw new AuthError('Cek emailmu buat konfirmasi, terus login lagi ya.');
    }
    const u: User = {
      id: data.user!.id,
      email: cleanEmail(email),
      name: name.trim(),
      local: false,
    };
    set({ ready: true, user: u });
    await persist(u);
    return u;
  }
  return localSession(cleanEmail(email), name.trim());
}

/**
 * Kirim link reset password ke email.
 *
 * Akun lokal nggak punya server buat ngirim email, jadi di situ yang jujur
 * cuma bilang nggak bisa, bukan pura-pura udah kekirim.
 */
export async function lupaPassword(email: string) {
  const bersih = cleanEmail(email);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(bersih)) {
    throw new AuthError('Isi emailnya dulu, biar tau link-nya dikirim ke mana.');
  }
  if (!isRemote || !supabase) {
    throw new AuthError('Reset password butuh akun online. Server belum disetel.');
  }
  const { error } = await supabase.auth.resetPasswordForEmail(bersih);
  if (error) throw new AuthError(translate(error.message));
}

/**
 * Masuk pakai Google lewat browser in-app.
 *
 * Sengaja lewat browser, bukan tombol native: ini jalan di Expo Go tanpa dev
 * build. Alamat baliknya beda per lingkungan — `exp://<ip>:8081/--/auth` di
 * Expo Go, `afili://auth` di build sendiri — dan dua-duanya harus ada di
 * Redirect URLs Supabase, kalau nggak Supabase nolak balikin user ke app.
 *
 * Balikin null kalau user nutup browsernya sendiri: itu batal, bukan error.
 */
export async function signInWithGoogle(): Promise<User | null> {
  if (!isRemote || !supabase) {
    throw new AuthError('Login Google butuh akun online. Server belum disetel.');
  }
  const balik = Linking.createURL('auth');
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo: balik, skipBrowserRedirect: true },
  });
  if (error) throw new AuthError(translate(error.message));

  const hasil = await WebBrowser.openAuthSessionAsync(data.url, balik);
  if (hasil.type !== 'success') return null;

  const { queryParams } = Linking.parse(hasil.url);
  const code = typeof queryParams?.code === 'string' ? queryParams.code : '';
  if (!code) {
    const alasan = queryParams?.error_description ?? queryParams?.error;
    throw new AuthError(typeof alasan === 'string' ? alasan : 'Login Google gagal. Coba lagi.');
  }

  const tukar = await supabase.auth.exchangeCodeForSession(code);
  if (tukar.error) throw new AuthError(translate(tukar.error.message));
  const su = tukar.data.user;
  const email = su.email ?? '';
  const u: User = {
    id: su.id,
    email,
    // Google ngisi `name` (nama lengkap) di metadata — displayName udah baca itu.
    name: displayName(email, su.user_metadata),
    local: false,
  };
  set({ ready: true, user: u });
  await persist(u);
  return u;
}

/** Masuk tanpa backend — buat demo dan buat kerja offline. */
export async function signInLocal(name = 'Kreator') {
  return localSession('demo@afili.local', name);
}

async function localSession(email: string, name?: string) {
  const u: User = {
    // id turunan email biar login ulang dengan email sama balik ke data yang sama
    id: `local-${hash(email)}`,
    email,
    name: name || displayName(email),
    local: true,
  };
  set({ ready: true, user: u });
  await persist(u);
  return u;
}

export async function signOut() {
  if (isRemote && supabase) await supabase.auth.signOut().catch(() => {});
  set({ ready: true, user: null });
  await persist(null);
}

/** djb2 — cuma buat bikin id stabil dari email, bukan buat keamanan. */
function hash(s: string) {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0;
  return h.toString(36);
}

/** Pesan Supabase itu bahasa Inggris teknis; yang sering muncul diterjemahin. */
function translate(msg: string) {
  const m = msg.toLowerCase();
  if (m.includes('invalid login')) return 'Email atau passwordnya salah.';
  if (m.includes('already registered')) return 'Email ini udah kedaftar. Coba login aja.';
  if (m.includes('email not confirmed')) return 'Emailnya belum dikonfirmasi. Cek inbox kamu.';
  if (m.includes('network')) return 'Nggak bisa nyambung ke server. Cek koneksimu.';
  return msg;
}
