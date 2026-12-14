/**
 * Masuk / daftar, dari desain "Affili Auth".
 *
 * Cuma Apple & Google — email + password sengaja nggak ada (keputusan
 * 2026-12-06: provider email di Supabase dimatiin). Masuk dan daftar jalannya
 * sama; `mode` cuma ngatur judul. "Coba tanpa akun" di pojok kanan atas = pakai tanpa
 * akun, dan itu bukan pintu belakang buat demo. App Store nolak app yang
 * ngunci fitur di balik registrasi padahal fiturnya jalan tanpa akun, dan
 * semua script di app ini emang disimpan di HP.
 */
import * as AppleAuthentication from 'expo-apple-authentication';
import { Image } from 'expo-image';
import { useEffect, useRef, useState } from 'react';
import { Animated, Linking, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { getarGagal } from '../lib/getar';
import { umumkan } from '../lib/umumkan';
import Svg, { Path } from 'react-native-svg';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import Tap from '../components/Tap';
import { appleTersedia, AuthError, signInLocal, signInWithApple, signInWithGoogle } from '../lib/auth';
import { durasiGerak, useGerakPelan } from '../lib/gerakPelan';
import { LINK } from '../lib/config';
import { BUKA_TUTUP, GERAK } from '../lib/motion';
import { FONT, TEKS, TRACKING_KAPITAL, INK, WARNA } from '../theme';

export type Mode = 'masuk' | 'daftar';

/** Oren buat TEKS judul. #e8983f di krem cuma 2.1:1, ini lolos kontras. */
const OREN_TEKS = '#cd7819';
const COKLAT = '#6a6257';
const ABU = INK.muted;
const TAUTAN = WARNA.tautan;

export default function LoginScreen({
  mode: modeAwal = 'masuk',
  onKembali,
}: {
  mode?: Mode;
  /** Balik ke onboarding. */
  onKembali: () => void;
}) {
  const insets = useSafeAreaInsets();
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState('');

  const daftar = modeAwal === 'daftar';

  const kabari = useToast(setToast);

  const tamu = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await signInLocal();
    } catch {
      setBusy(false);
    }
  };

  const google = async () => {
    if (busy) return;
    setBusy(true);
    try {
      // null = user nutup browsernya sendiri. Bukan error, nggak usah dikabari.
      if (!(await signInWithGoogle())) setBusy(false);
    } catch (e) {
      kabari(e instanceof AuthError ? e.message : 'Gagal masuk pakai Google. Coba lagi.');
      getarGagal();
      setBusy(false);
    }
  };

  // Tombol Apple cuma muncul kalau beneran bisa dipakai (iOS, dev/production
  // build). Tombol yang dipencet terus bilang "nggak bisa" itu lebih jelek
  // dari nggak ada.
  const [bisaApple, setBisaApple] = useState(false);
  useEffect(() => {
    if (Platform.OS === 'ios') appleTersedia().then(setBisaApple);
  }, []);

  const apple = async () => {
    if (busy) return;
    setBusy(true);
    try {
      // null = user batal dari lembar Apple. Bukan error.
      if (!(await signInWithApple())) setBusy(false);
    } catch (e) {
      kabari(e instanceof AuthError ? e.message : 'Gagal masuk dengan Apple. Coba lagi.');
      getarGagal();
      setBusy(false);
    }
  };

  return (
    <View style={styles.screen}>
      <Image
        source={require('../assets/onboarding/bg1.webp')}
        style={StyleSheet.absoluteFill}
        contentFit="cover"
        contentPosition="top"
      />
      <ScrollView
        contentContainerStyle={[
          styles.scroll,
          { paddingTop: insets.top + 8, paddingBottom: insets.bottom + 40 },
        ]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.atas}>
          <Tap style={styles.kembali} onPress={onKembali} accessibilityLabel="Kembali">
            <View style={styles.panah} />
          </Tap>
          <Tap style={styles.lewati} onPress={tamu} disabled={busy}>
            <Text style={styles.lewatiText}>Coba tanpa akun</Text>
          </Tap>
        </View>

        <View style={styles.isi}>
          <Text style={styles.judul}>{daftar ? 'Buat akun' : 'Masuk'}</Text>
          <Text style={styles.sub}>
            {daftar
              ? 'Sekali daftar, semua kerjaan konten jadi satu tempat.'
              : 'Lanjut bikin script dan rekamanmu.'}
          </Text>

          {/* Apple WAJIB ada begitu ada Google (pedoman 4.8), dan ditaruh
              paling atas dengan ukuran setara. Pakai tombol native Apple:
              gaya & teksnya diatur Apple sendiri (HIG), jadi aman di review. */}
          {/* Selama satu jalur masuk lagi jalan, dua tombol ini diredupin dan
              nggak nerima ketukan. Tanpa itu dia
              keliatan aktif tapi diam aja waktu dipencet. */}
          <View
            style={[styles.sosial, busy && styles.sosialSibuk]}
            pointerEvents={busy ? 'none' : 'auto'}
            accessibilityState={{ disabled: busy, busy }}
          >
            {bisaApple ? (
              <AppleAuthentication.AppleAuthenticationButton
                buttonType={
                  daftar
                    ? AppleAuthentication.AppleAuthenticationButtonType.SIGN_UP
                    : AppleAuthentication.AppleAuthenticationButtonType.SIGN_IN
                }
                buttonStyle={AppleAuthentication.AppleAuthenticationButtonStyle.BLACK}
                cornerRadius={26}
                style={styles.apple}
                onPress={apple}
              />
            ) : null}
            <Tap
              style={styles.google}
              onPress={google}
              disabled={busy}
            >
              <LogoGoogle />
              <Text style={styles.googleText}>{daftar ? 'Daftar' : 'Masuk'} dengan Google</Text>
            </Tap>
          </View>
          {/* Nggak ada centang S&K, jadi persetujuannya dinyatain di sini —
              standar "dengan melanjutkan, kamu setuju". */}
          <Text style={styles.setujuGoogle}>
            Dengan lanjut pakai {bisaApple ? 'Apple atau Google' : 'Google'}, kamu setuju <Tautan url={LINK.syarat}>{'Syarat & Ketentuan'}</Tautan> dan{' '}
            <Tautan url={LINK.privasi}>{'Kebijakan Privasi'}</Tautan> Affili.
          </Text>
        </View>
      </ScrollView>

      <Toast teks={toast} bawah={insets.bottom + 34} />
    </View>
  );
}

/* ---------------------------------------------------------------- tautan */

/**
 * Nama dokumen yang jadi tautan begitu URL-nya diisi di .env. Selama URL-nya
 * kosong cuma ditebelin — gaya tautan tanpa tujuan itu janji palsu.
 */
function Tautan({ url, children }: { url: string; children: string }) {
  if (!url) return <Text style={styles.tebal}>{children}</Text>;
  return (
    <Text style={styles.tautan} accessibilityRole="link" onPress={() => Linking.openURL(url)}>
      {children}
    </Text>
  );
}

/* ------------------------------------------------------------------ toast */

function useToast(set: (v: string) => void) {
  const t = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (t.current) clearTimeout(t.current);
  }, []);
  return (pesan: string) => {
    set(pesan);
    umumkan(pesan);
    if (t.current) clearTimeout(t.current);
    t.current = setTimeout(() => set(''), 2400);
  };
}

function Toast({ teks, bawah }: { teks: string; bawah: number }) {
  const muncul = useRef(new Animated.Value(0)).current;
  const [tampil, setTampil] = useState(teks);
  const pelan = useGerakPelan();

  useEffect(() => {
    if (teks) setTampil(teks);
    Animated.timing(muncul, {
      toValue: teks ? 1 : 0,
      // Datangnya sengaja lebih kalem dari perginya. Toast itu kabar yang
      // nyamperin, jadi munculnya boleh keliatan; perginya jangan ngalangin.
      duration: durasiGerak(pelan, teks ? BUKA_TUTUP.toast.buka : BUKA_TUTUP.toast.tutup),
      easing: GERAK.halus,
      useNativeDriver: true,
    }).start();
  }, [teks, muncul, pelan]);

  if (!tampil) return null;
  return (
    <View pointerEvents="none" style={[styles.toastWrap, { bottom: bawah }]}>
      <Animated.View
        style={[
          styles.toast,
          {
            opacity: muncul,
            transform: [{ translateY: muncul.interpolate({ inputRange: [0, 1], outputRange: [14, 0] }) }],
          },
        ]}
      >
        <Text style={styles.toastText}>{tampil}</Text>
      </Animated.View>
    </View>
  );
}

/* ------------------------------------------------------------------- logo */

function LogoGoogle() {
  return (
    <Svg width={20} height={20} viewBox="0 0 48 48">
      <Path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
      <Path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
      <Path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
      <Path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
    </Svg>
  );
}

/* ------------------------------------------------------------------- gaya */

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#f7f3ea' },
  scroll: { flexGrow: 1, paddingHorizontal: 26, alignItems: 'center' },

  atas: {
    width: '100%',
    maxWidth: 390,
    height: 52,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  kembali: { width: 44, height: 44, marginLeft: -11, alignItems: 'center', justifyContent: 'center' },
  panah: {
    width: 10,
    height: 10,
    marginLeft: 4,
    borderLeftWidth: 2,
    borderBottomWidth: 2,
    borderColor: COKLAT,
    transform: [{ rotate: '45deg' }],
  },
  lewati: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 4 },
  lewatiText: {
    fontFamily: FONT.medium,
    fontSize: TEKS.keterangan,
    letterSpacing: TRACKING_KAPITAL,
    color: COKLAT,
    textTransform: 'uppercase',
  },

  isi: { width: '100%', maxWidth: 390, flex: 1, justifyContent: 'center', paddingTop: 18, paddingBottom: 8 },
  judul: { fontFamily: FONT.bold, fontSize: TEKS.judul, lineHeight: 37, letterSpacing: -0.4, color: OREN_TEKS, marginBottom: 8 },
  sub: { fontFamily: FONT.regular, fontSize: TEKS.isi, lineHeight: 22, color: ABU, maxWidth: 340, marginBottom: 30 },

  tebal: { fontFamily: FONT.semibold, color: '#3d3a34' },
  tautan: { fontFamily: FONT.semibold, color: TAUTAN, textDecorationLine: 'underline' },
  setujuGoogle: {
    fontFamily: FONT.regular,
    fontSize: TEKS.keterangan,
    lineHeight: 19,
    color: COKLAT,
    textAlign: 'center',
    marginTop: 14,
  },

  sosial: { gap: 12 },
  sosialSibuk: { opacity: 0.5 },
  apple: { height: 52 },
  google: {
    minHeight: 52,
    borderRadius: 999,
    borderWidth: 1.5,
    borderColor: '#e2d8c7',
    backgroundColor: '#fff',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  googleText: { fontFamily: FONT.semibold, fontSize: TEKS.isi, color: '#3d3a34' },

  toastWrap: { position: 'absolute', left: 0, right: 0, alignItems: 'center', paddingHorizontal: 24 },
  toast: { backgroundColor: 'rgba(32,29,25,.9)', borderRadius: 999, paddingVertical: 11, paddingHorizontal: 18 },
  toastText: { fontFamily: FONT.medium, fontSize: TEKS.keterangan, color: '#fff', textAlign: 'center' },
});
