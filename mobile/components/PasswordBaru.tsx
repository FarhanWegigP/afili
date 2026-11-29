/**
 * Layar "bikin password baru" — muncul setelah link reset password di email
 * dibuka. Modal penuh dan nggak bisa dilewatin: sesi dari link reset itu
 * cuma buat ganti password, bukan pintu belakang masuk app.
 */
import { useState } from 'react';
import { ActivityIndicator, Modal, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import Tap from './Tap';
import { AuthError, signOut, simpanPasswordBaru } from '../lib/auth';
import { getarSukses } from '../lib/getar';
import { useGerakPelan } from '../lib/gerakPelan';
import { FONT, GUTTER, INK, RADIUS, S, TAP, WARNA } from '../theme';

export default function PasswordBaru() {
  const insets = useSafeAreaInsets();
  const pelan = useGerakPelan();
  const [pw, setPw] = useState('');
  const [lihat, setLihat] = useState(false);
  const [sibuk, setSibuk] = useState(false);
  const [salah, setSalah] = useState('');

  const simpan = async () => {
    if (sibuk) return;
    setSibuk(true);
    setSalah('');
    try {
      await simpanPasswordBaru(pw);
      getarSukses();
    } catch (e) {
      setSalah(e instanceof AuthError ? e.message : 'Password belum keganti. Coba lagi.');
      setSibuk(false);
    }
  };

  return (
    // Kurangi Gerakan = langsung muncul, bukan meluncur dari bawah selayar penuh.
    <Modal visible animationType={pelan ? 'none' : 'slide'} presentationStyle="fullScreen">
      <View style={[styles.layar, { paddingTop: insets.top + S.xxxl, paddingBottom: insets.bottom + S.xl }]}>
        <Text style={styles.judul} accessibilityRole="header">
          Bikin password baru
        </Text>
        <Text style={styles.sub}>Minimal 8 karakter. Akunmu di HP lain bakal keluar otomatis.</Text>

        <View style={styles.kolom}>
          <TextInput
            value={pw}
            onChangeText={(v) => {
              setPw(v);
              if (salah) setSalah('');
            }}
            secureTextEntry={!lihat}
            autoFocus
            autoCapitalize="none"
            autoCorrect={false}
            textContentType="newPassword"
            returnKeyType="done"
            onSubmitEditing={simpan}
            maxLength={72}
            placeholder="Password baru"
            placeholderTextColor={INK.muted}
            style={[styles.input, !!salah && styles.inputSalah]}
            accessibilityLabel="Password baru"
          />
          <Tap style={styles.lihat} onPress={() => setLihat((v) => !v)}>
            <Text style={styles.lihatText}>{lihat ? 'Sembunyi' : 'Lihat'}</Text>
          </Tap>
        </View>
        {salah ? <Text style={styles.salah}>{salah}</Text> : null}

        <Tap style={styles.simpan} onPress={simpan} disabled={sibuk}>
          {sibuk ? <ActivityIndicator color="#fff" /> : <Text style={styles.simpanText}>Simpan password</Text>}
        </Tap>
        <Tap style={styles.batal} onPress={() => signOut()} disabled={sibuk}>
          <Text style={styles.batalText}>Batal</Text>
        </Tap>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  layar: { flex: 1, backgroundColor: '#f7f3ea', paddingHorizontal: GUTTER + 6 },
  judul: { fontFamily: FONT.bold, fontSize: 28, lineHeight: 34, color: INK.title },
  sub: { fontFamily: FONT.regular, fontSize: 15, lineHeight: 22, color: INK.muted, marginTop: S.sm },
  kolom: { marginTop: S.xxl },
  input: {
    minHeight: 54,
    paddingHorizontal: 18,
    paddingRight: 96,
    borderRadius: RADIUS.field,
    borderWidth: 1.5,
    borderColor: '#e7ded0',
    backgroundColor: '#fff',
    fontFamily: FONT.regular,
    fontSize: 16,
    color: '#3d3a34',
  },
  inputSalah: { borderColor: WARNA.bahaya },
  lihat: { position: 'absolute', top: 5, right: 6, height: TAP, justifyContent: 'center', paddingHorizontal: 14 },
  lihatText: { fontFamily: FONT.semibold, fontSize: 13, color: WARNA.tautan },
  salah: { fontFamily: FONT.medium, fontSize: 13, color: WARNA.bahaya, marginTop: S.sm },
  simpan: {
    marginTop: S.xl,
    minHeight: 56,
    borderRadius: RADIUS.pill,
    backgroundColor: WARNA.aksenIsi,
    alignItems: 'center',
    justifyContent: 'center',
  },
  simpanText: { fontFamily: FONT.semibold, fontSize: 17, color: '#fff' },
  batal: { marginTop: S.sm, minHeight: TAP, alignItems: 'center', justifyContent: 'center' },
  batalText: { fontFamily: FONT.semibold, fontSize: 15, color: INK.muted },
});
