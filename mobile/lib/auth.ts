/**
 * Sesi user. Dua jalur, satu API:
 *   - Supabase kalau .env-nya diisi (akun beneran, bisa dipakai lintas device)
 *   - akun lokal kalau belum (tetap punya id sendiri, data tetap kepisah)
 * Layar nggak perlu tau yang mana yang lagi jalan.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as AppleAuthentication from 'expo-apple-authentication';
import * as Crypto from 'expo-crypto';
import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import { useSyncExternalStore } from 'react';
import { Platform } from 'react-native';

import { GOOGLE } from './config';
import { kunciDraf } from './drafBikin';
import { kunciFoto } from './image';
import { migrasiKunci } from './migrasiKunci';
import { catatPindah, jalankanPindah } from './pindahLokal';
import { pesanAuth } from './pesanGagal';
import { flushStore, kunciScript, type Script } from './store';
import { isRemote, supabase } from './supabase';
import { hentikanSync, kunciSync } from './sync';

const KEY = 'affili.session.v1';
/**
 * Nama tamu disimpan terpisah dari sesi. Sesi dihapus waktu tamu tap "Daftar"
 * (signOut), jadi kalau dia batal lalu balik lewat "Coba tanpa akun", nama
 * yang tadi dia ganti dulu hilang jadi "Kreator" (QA ISSUE-009).
 */
const KEY_NAMA_TAMU = 'affili.namaTamu.v1';

export type User = {
  id: string;
  email: string;
  name: string;
  /** true = akun lokal, belum kesambung ke Supabase */
  local: boolean;
  /** Masuk lewat apa. Ditampilin di layar Akun; ganti password cuma buat 'email'. */
  penyedia?: 'google' | 'apple' | 'email' | 'lokal';
};

/** Penyedia dari metadata Supabase. Yang nggak dikenal dianggap email. */
const penyediaDari = (p: unknown): User['penyedia'] =>
  p === 'google' ? 'google' : p === 'apple' ? 'apple' : 'email';

type State = {
  ready: boolean;
  user: User | null;
  /** Keluar karena mau daftar (dari akun tamu): layar masuk dibuka di mode Daftar. */
  keDaftar?: boolean;
};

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
    // Data di awalan lama (ejaan satu f) dipindah dulu, baru dibaca.
    await migrasiKunci();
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
            penyedia: penyediaDari(s.user.app_metadata?.provider),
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

/**
 * Masuk pakai Google lewat browser in-app.
 *
 * Sengaja lewat browser, bukan tombol native: ini jalan di Expo Go tanpa dev
 * build. Alamat baliknya beda per lingkungan — `exp://<ip>:8081/--/auth` di
 * Expo Go, `affili://auth` di build sendiri — dan dua-duanya harus ada di
 * Redirect URLs Supabase, kalau nggak Supabase nolak balikin user ke app.
 *
 * Balikin null kalau user nutup browsernya sendiri: itu batal, bukan error.
 */
export async function signInWithGoogle(): Promise<User | null> {
  if (!isRemote || !supabase) {
    throw new AuthError('Masuk pakai Google lagi nggak bisa sekarang. Coba cara lain dulu.');
  }
  // Native dulu (lembar Google, nggak ada pop-up "pakai supabase.co"). Modul
  // atau client ID iOS belum ada = jalur web lama di bawah.
  const native = Platform.OS === 'ios' && GOOGLE.ios ? muatGoogleNative() : null;
  if (native) return googleNative(native);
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
    throw new AuthError(typeof alasan === 'string' ? alasan : 'Masuk pakai Google gagal. Coba lagi.');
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
    penyedia: 'google',
  };
  return masukRemote(u);
}

type ModulGoogle = typeof import('@react-native-google-signin/google-signin');

/**
 * Dimuat MALAS & dibungkus try: di Expo Go atau build lama modul native-nya
 * belum ada, dan import biasa bakal bikin app crash pas dibuka.
 */
function muatGoogleNative(): ModulGoogle | null {
  try {
    return require('@react-native-google-signin/google-signin') as ModulGoogle;
  } catch {
    return null;
  }
}

/**
 * Masuk pakai Google native: id token dari lembar Google ditukar ke Supabase
 * (kayak Apple). Supabase: Google provider harus nyantumin client ID iOS & web
 * di "Client IDs", dan "Skip nonce check" nyala — SDK Google iOS nggak bisa
 * dikasih nonce sendiri.
 */
async function googleNative(G: ModulGoogle): Promise<User | null> {
  if (!supabase) throw new AuthError('Masuk pakai Google lagi nggak bisa sekarang. Coba cara lain dulu.');
  G.GoogleSignin.configure({ iosClientId: GOOGLE.ios, webClientId: GOOGLE.web });
  let res: Awaited<ReturnType<typeof G.GoogleSignin.signIn>>;
  try {
    res = await G.GoogleSignin.signIn();
  } catch (e) {
    if (G.isErrorWithCode(e) && e.code === G.statusCodes.SIGN_IN_CANCELLED) return null;
    console.warn('google native', e);
    throw new AuthError('Masuk pakai Google gagal. Coba lagi.');
  }
  if (!G.isSuccessResponse(res)) return null;
  const token = res.data.idToken;
  if (!token) throw new AuthError('Google nggak ngirim token. Coba lagi.');

  const { data, error } = await supabase.auth.signInWithIdToken({ provider: 'google', token });
  if (error) throw new AuthError(translate(error.message));
  const su = data.user;
  const email = su.email ?? res.data.user.email ?? '';
  const u: User = {
    id: su.id,
    email,
    name: res.data.user.name || displayName(email, su.user_metadata),
    local: false,
    penyedia: 'google',
  };
  return masukRemote(u);
}

/** Sign in with Apple cuma ada di iOS 13+ dan di dev/production build. */
export const appleTersedia = () => AppleAuthentication.isAvailableAsync().catch(() => false);

/**
 * Masuk pakai Apple: lembar native (Face ID), token-nya ditukar ke Supabase.
 *
 * Nonce: Apple dikasih hash SHA-256-nya, Supabase dikasih aslinya. Supabase
 * nyocokin dua-duanya, jadi token curian dari app lain nggak bisa dipakai.
 *
 * Apple cuma ngasih nama SEKALI, waktu pertama kali user masuk. Kalau nggak
 * disimpen ke metadata saat itu juga, namanya ilang selamanya.
 *
 * Balikin null kalau user batal dari lembarnya sendiri.
 */
export async function signInWithApple(): Promise<User | null> {
  if (!isRemote || !supabase) {
    throw new AuthError('Masuk dengan Apple butuh akun online. Server belum disetel.');
  }
  const nonce = Crypto.randomUUID();
  const hash = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, nonce);

  let cred: AppleAuthentication.AppleAuthenticationCredential;
  try {
    cred = await AppleAuthentication.signInAsync({
      requestedScopes: [
        AppleAuthentication.AppleAuthenticationScope.FULL_NAME,
        AppleAuthentication.AppleAuthenticationScope.EMAIL,
      ],
      nonce: hash,
    });
  } catch (e) {
    if ((e as { code?: string })?.code === 'ERR_REQUEST_CANCELED') return null;
    throw new AuthError('Gagal masuk dengan Apple. Coba lagi.');
  }
  if (!cred.identityToken) throw new AuthError('Apple nggak ngirim token. Coba lagi.');

  const { data, error } = await supabase.auth.signInWithIdToken({
    provider: 'apple',
    token: cred.identityToken,
    nonce,
  });
  if (error) throw new AuthError(translate(error.message));

  const su = data.user;
  const email = su.email ?? cred.email ?? '';
  const namaApple = cred.fullName
    ? AppleAuthentication.formatFullName(cred.fullName).trim()
    : '';
  if (namaApple && !su.user_metadata?.name) {
    await supabase.auth.updateUser({ data: { name: namaApple } }).catch(() => {});
  }
  const u: User = {
    id: su.id,
    email,
    name: namaApple || displayName(email, su.user_metadata),
    local: false,
    penyedia: 'apple',
  };
  return masukRemote(u);
}

/** Masuk tanpa backend — buat demo dan buat kerja offline. */
export async function signInLocal(name?: string) {
  // Email ini SENGAJA tetap ejaan lama (satu f). Id akun lokal diturunin dari
  // email, dan id itu nama laci script-nya — ganti satu huruf = script akun
  // "Lewati" yang udah ada nggak ketemu lagi.
  const tersimpan = name ? null : await AsyncStorage.getItem(KEY_NAMA_TAMU).catch(() => null);
  return localSession('demo@afili.local', name || tersimpan || 'Kreator');
}

async function localSession(email: string, name?: string) {
  const u: User = {
    // id turunan email biar login ulang dengan email sama balik ke data yang sama
    id: `local-${hash(email)}`,
    email,
    name: name || displayName(email),
    local: true,
    penyedia: 'lokal',
  };
  set({ ready: true, user: u });
  await persist(u);
  return u;
}

export async function signOut(opsi?: { keDaftar?: boolean }) {
  if (isRemote && supabase) await supabase.auth.signOut().catch(() => {});
  // Lupain akun Google di HP ini juga, biar masuk berikutnya bisa milih akun lain.
  if (Platform.OS === 'ios' && GOOGLE.ios) await muatGoogleNative()?.GoogleSignin.signOut().catch(() => {});
  set({ ready: true, user: null, keDaftar: opsi?.keDaftar });
  await persist(null);
}

/**
 * Semua login akun beneran lewat sini. Satu tempat buat satu urutan yang
 * gampang kebalik: script akun tamu dipindah DULU, baru sesinya dipasang —
 * begitu sesi kepasang, App langsung buka store akun ini dan baca lacinya.
 */
async function masukRemote(u: User) {
  await jalankanPindah(u.id).catch(() => {});
  set({ ready: true, user: u });
  await persist(u);
  return u;
}

/**
 * Tamu mau daftar: catat dulu laci script-nya, baru keluar ke layar Daftar.
 * Script-nya baru dipindah kalau daftarnya beneran berhasil (lihat masukRemote).
 */
export async function daftarDariTamu() {
  const u = state.user;
  if (!u?.local) return;
  await catatPindah(u.id);
  await signOut({ keDaftar: true });
}

/** Ganti nama tampilan. Akun beneran: ke metadata auth + tabel profil. */
export async function ubahNama(nama: string) {
  const u = state.user;
  const bersih = nama.trim();
  if (!u) return;
  if (!bersih) throw new AuthError('Namanya nggak boleh kosong.');
  if (!u.local && supabase) {
    const { error } = await supabase.auth.updateUser({ data: { name: bersih } });
    if (error) throw new AuthError(translate(error.message));
    // Profil ikut, biar nama di HP lain sama. Gagal di sini nggak fatal:
    // metadata auth di atas udah jadi sumber nama yang dibaca app.
    await supabase.from('profil').update({ nama: bersih }).eq('id', u.id);
  }
  const baru = { ...u, name: bersih };
  set({ ready: true, user: baru });
  await persist(baru);
  if (u.local) await AsyncStorage.setItem(KEY_NAMA_TAMU, bersih).catch(() => {});
}

/**
 * Hapus akun, beneran (App Store 5.1.1(v)).
 *
 * Akun beneran: server dulu. Edge Function `hapus-akun` yang megang kunci
 * admin — HP nggak boleh pegang kunci itu. Data di tabel ikut kehapus lewat
 * ON DELETE CASCADE, foto di Storage dihapus function-nya.
 * Baru setelah server bilang beres, sisa di HP dibersihin. Kebalik urutannya
 * = server gagal tapi HP udah kosong, dan user ngira akunnya udah ilang.
 *
 * Akun tamu: cuma ada di HP, jadi yang dihapus laci HP-nya.
 */
export async function hapusAkun() {
  const u = state.user;
  if (!u) return;
  if (!u.local) {
    if (!supabase) throw new AuthError('Nggak bisa nyambung ke server.');
    const { error } = await supabase.functions.invoke('hapus-akun', { method: 'POST' });
    if (error) throw new AuthError('Akunnya belum kehapus. Cek koneksimu, lalu coba lagi.');
  } else if (supabase) {
    // Tamu yang pernah pakai AI punya akun ANONIM di server (lihat tokenSesi di
    // llm.ts) — isinya cuma hitungan jatah, tapi "hapus akun" artinya nggak ada
    // sisa di mana pun. Gagal di sini nggak nahan: datanya bukan data pribadi.
    const { data } = await supabase.auth.getSession();
    if (data.session?.user.is_anonymous) {
      await supabase.functions.invoke('hapus-akun', { method: 'POST' }).catch(() => {});
    }
  }
  // Tulisan yang masih ditunda dikeluarin & sinkron dimatiin dulu — kalau
  // nggak, salah satunya bisa nulis balik laci yang barusan dihapus.
  flushStore();
  hentikanSync();
  try {
    const raw = await AsyncStorage.getItem(kunciScript(u.id));
    const scripts: Script[] = raw ? JSON.parse(raw) : [];
    const foto = [...new Set(scripts.map((s) => s.fotoId).filter((f): f is string => !!f))];
    await AsyncStorage.multiRemove([
      kunciScript(u.id),
      kunciSync(u.id),
      ...foto.map(kunciFoto),
      ...(u.local ? [KEY_NAMA_TAMU] : []),
      kunciDraf(u.id),
    ]);
  } catch {
    // Sisa di HP yang gagal dibersihin nggak bikin akunnya hidup lagi.
  }
  await signOut();
}

/** djb2 — cuma buat bikin id stabil dari email, bukan buat keamanan. */
function hash(s: string) {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0;
  return h.toString(36);
}

/** Pesan Supabase itu bahasa Inggris teknis; yang sering muncul diterjemahin. */
function translate(msg: string) {
  const kenal = pesanAuth(msg);
  if (kenal) return kenal;
  // Sisanya teks Inggris teknis dari server — jangan ditunjukin mentah.
  console.warn('auth', msg);
  return 'Belum bisa masuk. Cek koneksimu, lalu coba lagi.';
}
