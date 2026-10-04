/**
 * Masuk / daftar, dari desain "Affili Auth".
 *
 * Tampilannya ikut desain, jalannya tetap yang lama: Supabase kalau server
 * disetel, akun lokal kalau belum. "Lewati" di pojok kanan atas = pakai tanpa
 * akun, dan itu bukan pintu belakang buat demo. App Store nolak app yang
 * ngunci fitur di balik registrasi padahal fiturnya jalan tanpa akun, dan
 * semua script di app ini emang disimpan di HP.
 */
import { Image } from 'expo-image';
import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type TextInputProps,
} from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import Tap from '../components/Tap';
import { AuthError, lupaPassword, signIn, signInLocal, signInWithGoogle, signUp } from '../lib/auth';
import { durasiGerak, useGerakPelan } from '../lib/gerakPelan';
import { BUKA_TUTUP, GERAK } from '../lib/motion';
import { FONT } from '../theme';

export type Mode = 'masuk' | 'daftar';

const BIRU = '#6f9edb';
const OREN = '#e8983f';
const COKLAT = '#6a6257';
const ABU = '#8a8175';
const MERAH = '#c8543f';
const TAUTAN = '#a86c18';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

type Salah = Partial<Record<'nama' | 'email' | 'password' | 'setuju', string>>;

export default function LoginScreen({
  mode: modeAwal = 'masuk',
  onKembali,
}: {
  mode?: Mode;
  /** Balik ke onboarding. */
  onKembali: () => void;
}) {
  const insets = useSafeAreaInsets();
  const [mode, setMode] = useState<Mode>(modeAwal);
  const [nama, setNama] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [lihatPw, setLihatPw] = useState(false);
  const [setuju, setSetuju] = useState(false);
  const [busy, setBusy] = useState(false);
  const [salah, setSalah] = useState<Salah>({});
  const [toast, setToast] = useState('');

  const daftar = mode === 'daftar';

  const kabari = useToast(setToast);

  const ubah = (k: keyof Salah, set: (v: string) => void) => (v: string) => {
    set(v);
    if (salah[k]) setSalah((s) => ({ ...s, [k]: '' }));
  };

  /**
   * Cek di layar dulu, biar salah ketik ketahuan per kolom, bukan satu kalimat
   * error di bawah tombol. Aturan yang sama dicek lagi di `auth.ts`, karena itu
   * pintu yang beneran.
   */
  const periksa = (): Salah => {
    const s: Salah = {};
    if (daftar && !nama.trim()) s.nama = 'Nama masih kosong.';
    if (!EMAIL.test(email.trim())) s.email = 'Format email belum benar.';
    if (daftar ? password.length < 8 : password.length < 6) {
      s.password = daftar ? 'Password minimal 8 karakter.' : 'Password minimal 6 karakter.';
    }
    if (daftar && !setuju) s.setuju = 'Centang dulu syarat & ketentuannya.';
    return s;
  };

  const kirim = async () => {
    if (busy) return;
    const s = periksa();
    setSalah(s);
    if (Object.values(s).some(Boolean)) return;
    setBusy(true);
    try {
      if (daftar) await signUp(email, password, nama);
      else await signIn(email, password);
      // Berhasil = App.tsx pindah layar sendiri begitu sesinya kebaca.
    } catch (e) {
      kabari(e instanceof AuthError ? e.message : 'Gagal masuk. Coba lagi.');
      setBusy(false);
    }
  };

  const tamu = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await signInLocal(nama.trim() || 'Kreator');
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
      setBusy(false);
    }
  };

  const lupa = async () => {
    try {
      await lupaPassword(email);
      kabari('Link reset password dikirim ke email kamu.');
    } catch (e) {
      kabari(e instanceof AuthError ? e.message : 'Gagal ngirim link. Coba lagi.');
    }
  };

  const gantiMode = () => {
    setMode(daftar ? 'masuk' : 'daftar');
    setSalah({});
  };

  return (
    <View style={styles.screen}>
      <Image
        source={require('../assets/onboarding/bg1.webp')}
        style={StyleSheet.absoluteFill}
        contentFit="cover"
        contentPosition="top"
      />
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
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
              <Text style={styles.lewatiText}>Lewati</Text>
            </Tap>
          </View>

          <View style={styles.isi}>
            <Text style={styles.judul}>{daftar ? 'Buat akun' : 'Masuk'}</Text>
            <Text style={styles.sub}>
              {daftar
                ? 'Sekali daftar, semua kerjaan konten jadi satu tempat.'
                : 'Lanjut bikin script, jadwal, dan rekaman kamu.'}
            </Text>

            <View style={styles.form}>
              {daftar ? (
                <Kolom
                  label="Nama"
                  value={nama}
                  onChangeText={ubah('nama', setNama)}
                  placeholder="Nama kamu"
                  autoCapitalize="words"
                  textContentType="name"
                  salah={salah.nama}
                />
              ) : null}

              <Kolom
                label="Email"
                value={email}
                onChangeText={ubah('email', setEmail)}
                placeholder="nama@email.com"
                keyboardType="email-address"
                autoCapitalize="none"
                autoCorrect={false}
                textContentType="emailAddress"
                salah={salah.email}
              />

              <Kolom
                label="Password"
                value={password}
                onChangeText={ubah('password', setPassword)}
                placeholder="Password kamu"
                secureTextEntry={!lihatPw}
                autoCapitalize="none"
                autoCorrect={false}
                textContentType={daftar ? 'newPassword' : 'password'}
                salah={salah.password}
                // Petunjuk aturan cuma pas daftar. Di layar masuk dia bohong ke
                // akun lama yang passwordnya dibikin waktu aturannya masih 6.
                bantu={daftar ? 'Minimal 8 karakter, campur huruf dan angka.' : undefined}
                kanan={
                  <Tap style={styles.lihat} onPress={() => setLihatPw((v) => !v)}>
                    <Text style={styles.lihatText}>{lihatPw ? 'Sembunyi' : 'Lihat'}</Text>
                  </Tap>
                }
              />

              {!daftar ? (
                <Tap style={styles.lupa} onPress={lupa}>
                  <Text style={styles.lupaText}>Lupa password?</Text>
                </Tap>
              ) : (
                <View>
                  <View style={styles.setujuBaris}>
                    <Tap
                      style={styles.centangTap}
                      onPress={() => {
                        setSetuju((v) => !v);
                        if (salah.setuju) setSalah((s) => ({ ...s, setuju: '' }));
                      }}
                      accessibilityLabel="Setuju syarat"
                      accessibilityState={{ checked: setuju }}
                    >
                      <View style={[styles.centang, setuju && styles.centangOn]}>
                        {setuju ? <View style={styles.centangTanda} /> : null}
                      </View>
                    </Tap>
                    <Text style={styles.setujuText}>
                      Aku setuju dengan <Text style={styles.tautan}>Syarat & Ketentuan</Text> dan{' '}
                      <Text style={styles.tautan}>Kebijakan Privasi</Text> Affili.
                    </Text>
                  </View>
                  {salah.setuju ? <Text style={[styles.salah, styles.salahSetuju]}>{salah.setuju}</Text> : null}
                </View>
              )}

              <Tap
                style={[styles.kirim, { backgroundColor: daftar ? OREN : BIRU }]}
                onPress={kirim}
                disabled={busy}
              >
                {busy ? <ActivityIndicator color="#fff" size="small" /> : null}
                <Text style={styles.kirimText}>
                  {busy ? 'Tunggu sebentar...' : daftar ? 'Daftar' : 'Masuk'}
                </Text>
              </Tap>
            </View>

            <View style={styles.atau}>
              <View style={styles.garis} />
              <Text style={styles.atauText}>atau</Text>
              <View style={styles.garis} />
            </View>

            {/* Google lewat browser in-app, jalan di Expo Go. Apple belum:
                Sign in with Apple butuh modul native (dev build), dan WAJIB
                ada sebelum submit App Store begitu Google udah nyala
                (pedoman 4.8). Tombolnya tetap ada, jujur bilang belum bisa. */}
            <View style={styles.sosial}>
              <Tap
                style={styles.apple}
                onPress={() => kabari(`${daftar ? 'Daftar' : 'Masuk'} dengan Apple belum tersedia.`)}
              >
                <LogoApple />
                <Text style={styles.appleText}>{daftar ? 'Daftar' : 'Masuk'} dengan Apple</Text>
              </Tap>
              <Tap
                style={styles.google}
                onPress={google}
              >
                <LogoGoogle />
                <Text style={styles.googleText}>{daftar ? 'Daftar' : 'Masuk'} dengan Google</Text>
              </Tap>
            </View>

            <View style={styles.ganti}>
              <Text style={styles.gantiTanya}>{daftar ? 'Sudah punya akun?' : 'Belum punya akun?'}</Text>
              <Tap style={styles.gantiTap} onPress={gantiMode}>
                <Text style={styles.gantiCta}>{daftar ? 'Masuk' : 'Daftar'}</Text>
              </Tap>
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>

      <Toast teks={toast} bawah={insets.bottom + 34} />
    </View>
  );
}

/* ------------------------------------------------------------------ kolom */

function Kolom({
  label,
  salah,
  bantu,
  kanan,
  style,
  ...rest
}: TextInputProps & {
  label: string;
  salah?: string;
  bantu?: string;
  kanan?: React.ReactNode;
}) {
  const [fokus, setFokus] = useState(false);
  return (
    <View>
      <Text style={styles.label}>{label}</Text>
      <View>
        <TextInput
          {...rest}
          onFocus={(e) => {
            setFokus(true);
            rest.onFocus?.(e);
          }}
          onBlur={(e) => {
            setFokus(false);
            rest.onBlur?.(e);
          }}
          placeholderTextColor={ABU}
          style={[
            styles.input,
            kanan ? styles.inputKanan : null,
            fokus && styles.inputFokus,
            salah ? styles.inputSalah : null,
            style,
          ]}
        />
        {kanan ? <View style={styles.kananSlot}>{kanan}</View> : null}
      </View>
      {bantu ? <Text style={styles.bantu}>{bantu}</Text> : null}
      {salah ? <Text style={styles.salah}>{salah}</Text> : null}
    </View>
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

function LogoApple() {
  return (
    <Svg width={18} height={20} viewBox="0 0 384 512">
      <Path
        fill="#fff"
        d="M318.7 268.7c-.2-36.7 16.4-64.4 50-84.8-18.8-26.9-47.2-41.7-84.7-44.6-35.5-2.8-74.3 20.7-88.5 20.7-15 0-49.4-19.7-76.4-19.7C63.3 141.2 4 184.8 4 273.5q0 39.3 14.4 81.2c12.8 36.7 59 126.7 107.2 125.2 25.2-.6 43-17.9 75.8-17.9 31.8 0 48.3 17.9 76.4 17.9 48.6-.7 90.4-82.5 102.6-119.3-65.2-30.7-61.7-90-61.7-91.9zm-56.6-164.2c27.3-32.4 24.8-61.9 24-72.5-24.1 1.4-52 16.4-67.9 34.9-17.5 19.8-27.8 44.3-25.6 71.9 26.1 2 49.9-11.4 69.5-34.3z"
      />
    </Svg>
  );
}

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
  flex: { flex: 1 },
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
    fontSize: 12.5,
    letterSpacing: 1.2,
    color: COKLAT,
    textTransform: 'uppercase',
  },

  isi: { width: '100%', maxWidth: 390, flex: 1, justifyContent: 'center', paddingTop: 18, paddingBottom: 8 },
  judul: { fontFamily: FONT.bold, fontSize: 32, lineHeight: 37, letterSpacing: -0.4, color: OREN, marginBottom: 8 },
  sub: { fontFamily: FONT.regular, fontSize: 14.5, lineHeight: 22, color: ABU, maxWidth: 300, marginBottom: 30 },

  form: { gap: 16 },
  label: { fontFamily: FONT.medium, fontSize: 13, color: COKLAT, marginBottom: 7 },
  input: {
    height: 54,
    paddingHorizontal: 18,
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: '#e7ded0',
    backgroundColor: '#fff',
    fontFamily: FONT.regular,
    fontSize: 15,
    color: '#3d3a34',
  },
  inputKanan: { paddingRight: 96 },
  inputFokus: { borderColor: OREN, boxShadow: '0 0 0 4px rgba(232,152,63,.14)' },
  inputSalah: { borderColor: MERAH },
  kananSlot: { position: 'absolute', top: 5, right: 6 },
  lihat: { height: 44, justifyContent: 'center', paddingHorizontal: 14, borderRadius: 12 },
  lihatText: { fontFamily: FONT.semibold, fontSize: 12.5, color: TAUTAN },
  bantu: { fontFamily: FONT.regular, fontSize: 12.5, lineHeight: 19, color: COKLAT, marginTop: 8 },
  salah: { fontFamily: FONT.medium, fontSize: 12.5, color: MERAH, marginTop: 6 },
  salahSetuju: { marginTop: 0 },

  lupa: { alignSelf: 'flex-end', minHeight: 44, justifyContent: 'center', paddingHorizontal: 4, marginTop: -4 },
  lupaText: { fontFamily: FONT.semibold, fontSize: 13, color: '#3f6fa8' },

  setujuBaris: { flexDirection: 'row', alignItems: 'center', marginTop: 2 },
  centangTap: { width: 44, height: 44, marginLeft: -10, alignItems: 'center', justifyContent: 'center' },
  centang: {
    width: 24,
    height: 24,
    borderRadius: 8,
    borderWidth: 1.5,
    borderColor: '#ddd2c1',
    backgroundColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  centangOn: { backgroundColor: OREN, borderColor: OREN },
  centangTanda: {
    width: 9,
    height: 5,
    marginTop: -2,
    borderLeftWidth: 2,
    borderBottomWidth: 2,
    borderColor: '#fff',
    transform: [{ rotate: '-45deg' }],
  },
  setujuText: { flex: 1, marginLeft: 8, fontFamily: FONT.regular, fontSize: 12.5, lineHeight: 19, color: COKLAT },
  tautan: { color: TAUTAN, textDecorationLine: 'underline' },

  kirim: {
    marginTop: 8,
    height: 56,
    borderRadius: 999,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    boxShadow: '0 12px 26px -12px rgba(120,90,40,.55)',
  },
  kirimText: { fontFamily: FONT.semibold, fontSize: 17, letterSpacing: 0.2, color: '#f7f3ef' },

  atau: { flexDirection: 'row', alignItems: 'center', gap: 14, marginTop: 26, marginBottom: 20 },
  garis: { flex: 1, height: 1, backgroundColor: '#e5dbca' },
  atauText: { fontFamily: FONT.medium, fontSize: 12, letterSpacing: 0.6, color: COKLAT },

  sosial: { gap: 12 },
  apple: {
    height: 52,
    borderRadius: 999,
    backgroundColor: '#17171a',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  appleText: { fontFamily: FONT.semibold, fontSize: 15, color: '#fff' },
  google: {
    height: 52,
    borderRadius: 999,
    borderWidth: 1.5,
    borderColor: '#e2d8c7',
    backgroundColor: '#fff',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  googleText: { fontFamily: FONT.semibold, fontSize: 15, color: '#3d3a34' },

  ganti: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, marginTop: 28 },
  gantiTanya: { fontFamily: FONT.regular, fontSize: 13.5, color: ABU },
  gantiTap: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 4 },
  gantiCta: { fontFamily: FONT.semibold, fontSize: 13.5, color: TAUTAN },

  toastWrap: { position: 'absolute', left: 0, right: 0, alignItems: 'center', paddingHorizontal: 24 },
  toast: { backgroundColor: 'rgba(32,29,25,.9)', borderRadius: 999, paddingVertical: 11, paddingHorizontal: 18 },
  toastText: { fontFamily: FONT.medium, fontSize: 13, color: '#fff', textAlign: 'center' },
});
