/**
 * Klien Supabase. Sengaja opsional: kalau URL/key belum diisi di .env, app
 * tetap jalan penuh pakai akun lokal (lihat auth.ts). Jadi demo nggak pernah
 * mati cuma gara-gara backend belum disiapin.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { AppState } from 'react-native';

const env = process.env as Record<string, string | undefined>;
const URL = env.EXPO_PUBLIC_SUPABASE_URL?.trim();
const ANON = env.EXPO_PUBLIC_SUPABASE_ANON_KEY?.trim();

export const isRemote = Boolean(URL && ANON);

export const supabase: SupabaseClient | null = isRemote
  ? createClient(URL!, ANON!, {
      auth: {
        storage: AsyncStorage,
        persistSession: true,
        autoRefreshToken: true,
        // Wajib false di RN: nggak ada URL bar buat baca token dari redirect.
        detectSessionInUrl: false,
      },
    })
  : null;

// autoRefreshToken sendirian NGGAK cukup di React Native: timer-nya berhenti
// pas app masuk background, jadi token bisa kedaluwarsa tanpa pernah
// diperbarui dan user ke-logout diam-diam. Supabase minta ini dikaitin ke
// AppState secara manual. Nggak ada padanannya di web, makanya gampang kelewat.
if (supabase) {
  const ikutAppState = (s: string) => {
    if (s === 'active') supabase.auth.startAutoRefresh();
    else supabase.auth.stopAutoRefresh();
  };
  ikutAppState(AppState.currentState);
  AppState.addEventListener('change', ikutAppState);
}
