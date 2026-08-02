import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AuthError, signIn, signInLocal, signUp } from '../lib/auth';
import { isRemote } from '../lib/supabase';
import { BLUE_GRAD, DIAG135, FONT, GUTTER, INK, RADIUS, S, VERT } from '../theme';

type Mode = 'masuk' | 'daftar';

/**
 * Bayangan lembut tanpa blur: beberapa elips tipis ditumpuk sepusat. Alpha tiap
 * lapis kecil banget jadi tepinya nggak kelihatan, tapi numpuk ke tengah dan
 * jatuhnya jadi gradasi. Satu oval solid tepinya keras dan kebaca kayak noda.
 */
const SHADOW_LAYERS = [
  { w: 210, h: 30 },
  { w: 178, h: 25 },
  { w: 146, h: 20 },
  { w: 116, h: 16 },
  { w: 88, h: 12 },
];

export default function LoginScreen() {
  const insets = useSafeAreaInsets();
  const [mode, setMode] = useState<Mode>('masuk');
  const [nama, setNama] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const daftar = mode === 'daftar';

  const submit = async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      if (daftar) await signUp(email, password, nama);
      else await signIn(email, password);
    } catch (e) {
      setError(e instanceof AuthError ? e.message : 'Gagal masuk. Coba lagi.');
      setBusy(false);
    }
  };

  const masukLokal = async () => {
    setBusy(true);
    setError(null);
    try {
      await signInLocal(nama.trim() || 'Kreator');
    } catch {
      setBusy(false);
    }
  };

  return (
    <LinearGradient {...VERT} colors={['#e8f2fb', '#f6faff']} style={styles.screen}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={[
            styles.scroll,
            { paddingTop: insets.top + S.md, paddingBottom: insets.bottom + S.xxl },
          ]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {/* Panggung maskot — loop transparan, jalan terus tanpa kontrol apa pun */}
          <View style={styles.stage}>
            {/* Bayangan pijakan — chroma key ngebuang bayangan lantai aslinya. */}
            {SHADOW_LAYERS.map((l, i) => (
              <View
                key={i}
                style={[styles.shadow, { width: l.w, height: l.h, borderRadius: l.h / 2 }]}
              />
            ))}
            <Image
              source={require('../assets/mascots/hero-loop.webp')}
              style={styles.mascot}
              contentFit="contain"
              contentPosition="bottom"
              // WebP animasi: expo-image jalanin sendiri, cukup pastiin nggak
              // ada transisi yang bikin frame pertama ke-flash.
              transition={0}
              autoplay
            />
          </View>

          <Text style={styles.brand}>Afili</Text>
          <Text style={styles.tagline}>Your Affiliate Buddy, anytime, anywhere</Text>

          <View style={styles.switcher}>
            {(['masuk', 'daftar'] as Mode[]).map((m) => (
              <Pressable
                key={m}
                style={[styles.switchBtn, mode === m && styles.switchBtnOn]}
                onPress={() => {
                  setMode(m);
                  setError(null);
                }}
              >
                <Text style={[styles.switchText, mode === m && styles.switchTextOn]}>
                  {m === 'masuk' ? 'Masuk' : 'Daftar'}
                </Text>
              </Pressable>
            ))}
          </View>

          <View style={styles.form}>
            {daftar ? (
              <Field
                label="Nama"
                value={nama}
                onText={setNama}
                placeholder="Nama panggilanmu"
                autoCapitalize="words"
                editable={!busy}
              />
            ) : null}
            <Field
              label="Email"
              value={email}
              onText={setEmail}
              placeholder="kamu@email.com"
              keyboardType="email-address"
              autoCapitalize="none"
              editable={!busy}
            />
            <Field
              label="Password"
              value={password}
              onText={setPassword}
              placeholder="Minimal 6 karakter"
              secureTextEntry
              autoCapitalize="none"
              editable={!busy}
            />

            {error ? <Text style={styles.error}>{error}</Text> : null}

            <Pressable onPress={submit} disabled={busy}>
              <LinearGradient
                {...DIAG135}
                colors={BLUE_GRAD}
                style={[styles.cta, busy && styles.ctaBusy]}
              >
                {busy ? <ActivityIndicator color="#fff" /> : null}
                <Text style={styles.ctaText}>{daftar ? 'Buat akun' : 'Masuk'}</Text>
              </LinearGradient>
            </Pressable>

            <View style={styles.divider}>
              <View style={styles.line} />
              <Text style={styles.dividerText}>atau</Text>
              <View style={styles.line} />
            </View>

            <Pressable style={styles.ghost} onPress={masukLokal} disabled={busy}>
              <Text style={styles.ghostText}>Coba dulu tanpa akun</Text>
            </Pressable>
            <Text style={styles.note}>
              {isRemote
                ? 'Mode coba-coba nyimpen semuanya di HP ini aja.'
                : 'Server belum disetel, jadi akun dibuat lokal di HP ini.'}
            </Text>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </LinearGradient>
  );
}

function Field({
  label,
  value,
  onText,
  ...rest
}: {
  label: string;
  value: string;
  onText: (v: string) => void;
} & Omit<React.ComponentProps<typeof TextInput>, 'value' | 'onChangeText'>) {
  return (
    <View style={styles.field}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <TextInput
        value={value}
        onChangeText={onText}
        placeholderTextColor="#9aa6b2"
        style={styles.input}
        {...rest}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  flex: { flex: 1 },
  scroll: { paddingHorizontal: GUTTER },

  stage: { height: 300, justifyContent: 'flex-end' },
  shadow: {
    position: 'absolute',
    alignSelf: 'center',
    bottom: 16,
    backgroundColor: 'rgba(62,104,148,0.05)',
  },
  // Union bbox-nya ikut nampung adegan baca koran yang melebar ke kiri, jadi
  // pose berdirinya jatuh agak ke kanan. Digeser balik secukupnya — kalau
  // digeser penuh, tumpukan korannya yang kepotong.
  mascot: { width: '100%', height: 300, transform: [{ translateX: -16 }] },

  brand: {
    fontFamily: FONT.extrabold,
    fontSize: 46,
    lineHeight: 50,
    letterSpacing: -1.2,
    color: '#1f5a6b',
    textAlign: 'center',
    marginTop: S.sm,
  },
  tagline: {
    fontFamily: FONT.medium,
    fontSize: 14,
    color: INK.faint,
    textAlign: 'center',
    marginTop: S.xs,
  },

  switcher: {
    flexDirection: 'row',
    alignSelf: 'center',
    marginTop: S.xxl,
    backgroundColor: '#e7eef7',
    borderRadius: RADIUS.chip,
    padding: S.xs,
  },
  switchBtn: {
    minWidth: 108,
    paddingVertical: S.sm + 2,
    borderRadius: RADIUS.chip - 4,
    alignItems: 'center',
  },
  switchBtnOn: {
    backgroundColor: '#fff',
    boxShadow: '0 3px 10px -4px rgba(60,90,130,.35)',
  },
  switchText: { fontFamily: FONT.bold, fontSize: 15, color: '#7a8592' },
  switchTextOn: { color: '#2f88e0' },

  form: { marginTop: S.xl, gap: S.lg },
  field: { gap: S.sm },
  fieldLabel: { fontFamily: FONT.bold, fontSize: 14, color: INK.title },
  input: {
    height: 54,
    borderRadius: RADIUS.field,
    borderWidth: 1,
    borderColor: '#e2eaf3',
    backgroundColor: '#fff',
    paddingHorizontal: S.lg,
    fontFamily: FONT.regular,
    fontSize: 15,
    color: '#2b3440',
  },

  error: {
    fontFamily: FONT.medium,
    fontSize: 13.5,
    lineHeight: 20,
    color: '#b0402c',
    backgroundColor: '#fdeceb',
    borderRadius: RADIUS.chip,
    padding: S.md,
  },

  cta: {
    height: 56,
    borderRadius: RADIUS.card,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: S.sm,
    boxShadow: '0 14px 28px -10px rgba(43,131,222,.55)',
  },
  ctaBusy: { opacity: 0.75 },
  ctaText: { fontFamily: FONT.extrabold, fontSize: 17, color: '#fff' },

  divider: { flexDirection: 'row', alignItems: 'center', gap: S.md },
  line: { flex: 1, height: 1, backgroundColor: '#dde6f0' },
  dividerText: { fontFamily: FONT.medium, fontSize: 13, color: INK.faint },

  ghost: {
    height: 54,
    borderRadius: RADIUS.card,
    borderWidth: 1.5,
    borderColor: '#cfe0f2',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#fff',
  },
  ghostText: { fontFamily: FONT.bold, fontSize: 15.5, color: '#3f8fd8' },
  note: {
    fontFamily: FONT.regular,
    fontSize: 12.5,
    lineHeight: 18,
    color: INK.faint,
    textAlign: 'center',
  },
});
