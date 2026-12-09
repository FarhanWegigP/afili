/**
 * Klien Supabase. Sengaja opsional: kalau URL/key belum diisi di .env, app
 * tetap jalan penuh pakai akun lokal (lihat auth.ts). Jadi demo nggak pernah
 * mati cuma gara-gara backend belum disiapin.
 */
// Paling atas: tambalan crypto harus kepasang sebelum klien Supabase dipakai.
import './cryptoPolyfill';

import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { AppState } from 'react-native';

import { SUPABASE } from './config';
import { sesiAman } from './sesiAman';

const { url: URL, anonKey: ANON } = SUPABASE;

export const isRemote = Boolean(URL && ANON);

/**
 * Nama kunci sesi. Disetel eksplisit dengan rumus yang SAMA persis kayak
 * bawaan supabase-js (`sb-<ref>-auth-token`), biar sesi lama tetap ketemu
 * (dan dimigrasi ke penyimpanan terenkripsi), dan biar `hapusSesiPaksa` tau
 * persis apa yang harus dihapus.
 */
export const KUNCI_SESI = `sb-${/^[a-z]+:\/\/([^./:?#]+)/i.exec(URL ?? '')?.[1] ?? 'affili'}-auth-token`;

export const supabase: SupabaseClient | null = isRemote
  ? createClient(URL, ANON, {
      auth: {
        // Token di Keychain-backed store, bukan AsyncStorage polos (K-7):
        // AsyncStorage ikut backup Finder/iTunes yang nggak dienkripsi.
        storage: sesiAman,
        storageKey: KUNCI_SESI,
        persistSession: true,
        autoRefreshToken: true,
        // Wajib false di RN: nggak ada URL bar buat baca token dari redirect.
        detectSessionInUrl: false,
        // Login Google balik ke app bawa `?code=`, bukan token mentah. Kode itu
        // cuma bisa ditukar sama yang megang pasangan rahasianya (disimpan di
        // penyimpanan sesi pas login dimulai) — app lain yang nyegat redirect-nya
        // dapet kode doang, nggak bisa dipakai.
        flowType: 'pkce',
      },
    })
  : null;

// autoRefreshToken sendirian NGGAK cukup di React Native: timer-nya berhenti
// pas app masuk background, jadi token bisa kedaluwarsa tanpa pernah
// diperbarui dan user ke-logout diam-diam. Supabase minta ini dikaitin ke
// AppState secara manual. Nggak ada padanannya di web, makanya gampang kelewat.
if (supabase) {
  const ikutAppState = (s?: string | null) => {
    if (s === 'active') supabase.auth.startAutoRefresh();
    else supabase.auth.stopAutoRefresh();
  };
  ikutAppState(AppState.currentState);
  AppState.addEventListener('change', ikutAppState);
}

/**
 * Hapus paksa semua jejak sesi di HP ini (K-6). Dipakai kalau
 * `auth.signOut()` gagal (offline + access token kedaluwarsa): tanpa ini,
 * sesinya tetap di disk dan orang berikutnya yang buka app masuk ke akun ini.
 *
 * Yang dihapus: sesi, `-user`, verifier PKCE (kunci lama & slot per-flow),
 * baik versi terenkripsi maupun sisa polos dari versi app lama.
 */
export async function hapusSesiPaksa() {
  const pasti = [KUNCI_SESI, `${KUNCI_SESI}-code-verifier`, `${KUNCI_SESI}-user`, `${KUNCI_SESI}-flows-code-verifier`];
  let semua: readonly string[] = [];
  try {
    semua = await AsyncStorage.getAllKeys();
  } catch {
    semua = [];
  }
  // Slot verifier per-flow (`…-flow-<id>-code-verifier`) & sesi polos dengan
  // ref lain (misal pernah ganti proyek Supabase).
  const lain = semua
    .map((k) => (k.startsWith('affili.sesi.v1.') ? k.slice('affili.sesi.v1.'.length) : k))
    .filter((k) => /^sb-[^/]+-auth-token(-.*)?$/.test(k));
  await sesiAman.hapusSemua([...new Set([...pasti, ...lain])]);
}
