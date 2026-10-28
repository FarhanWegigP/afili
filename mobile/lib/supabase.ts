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

const { url: URL, anonKey: ANON } = SUPABASE;

export const isRemote = Boolean(URL && ANON);

export const supabase: SupabaseClient | null = isRemote
  ? createClient(URL, ANON, {
      auth: {
        storage: AsyncStorage,
        persistSession: true,
        autoRefreshToken: true,
        // Wajib false di RN: nggak ada URL bar buat baca token dari redirect.
        detectSessionInUrl: false,
        // Login Google balik ke app bawa `?code=`, bukan token mentah. Kode itu
        // cuma bisa ditukar sama yang megang pasangan rahasianya (disimpan di
        // AsyncStorage pas login dimulai) — app lain yang nyegat redirect-nya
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
