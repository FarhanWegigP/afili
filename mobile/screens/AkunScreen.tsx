/**
 * Akun & setelan. Dibuka dari avatar di Home.
 *
 * Satu layar, bukan tiga (profil / setelan / bantuan): isinya sedikit, dan
 * orang nyari "keluar" atau "hapus akun" di tempat yang sama kayak "ubah
 * nama". Urutannya dari yang paling sering ke yang paling jarang, dan yang
 * merusak (hapus akun) paling bawah, kepisah.
 */
import Constants from 'expo-constants';
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Linking,
  ScrollView,
  StyleSheet,
  type ScrollViewInstance,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import BackButton from '../components/BackButton';
import Saklar from '../components/Saklar';
import Tap from '../components/Tap';
import { StrokeIcon } from '../components/icons';
import {
  AuthError,
  daftarDariTamu,
  hapusAkun,
  signOut,
  ubahNama,
  useAuth,
} from '../lib/auth';
import { LINK } from '../lib/config';
import { jamReset, sisaKuota, tingkatKuota, useKuotaAI } from '../lib/kuotaAI';
import { muatKuota } from '../lib/llm';
import { nyalakanPengingat } from '../lib/notify';
import { scriptSekarang } from '../lib/store';
import { DURASI, TONE, VARIASI_MAX, VARIASI_MIN } from '../lib/options';
import InputJumlah from '../components/InputJumlah';
import { PILIHAN_MENIT, ubahSetelan, useSetelan } from '../lib/setelan';
import { useStatusSync } from '../lib/sync';
import type { Nav } from '../navigation';
import { FONT, TEKS, TRACKING_KAPITAL, GUTTER, INK, RADIUS, S, SHADOW, TAP, WARNA } from '../theme';

const VERSI = Constants.expoConfig?.version ?? '';

const PENYEDIA = { google: 'Google', apple: 'Apple', email: 'Email', lokal: 'Tanpa akun' } as const;
/** Nilainya datang dari disk (sesi tersimpan) — dicek beneran kunci milik peta ini. */
const labelPenyedia = (p: string | undefined, tamu: boolean) => {
  const k = p ?? (tamu ? 'lokal' : 'email');
  return Object.prototype.hasOwnProperty.call(PENYEDIA, k) ? PENYEDIA[k as keyof typeof PENYEDIA] : PENYEDIA.email;
};

/** "barusan" / "5 menit lalu" / "2 jam lalu" — buat status sinkron. */
function lalu(ms: number, kini = Date.now()) {
  const menit = Math.floor((kini - ms) / 60_000);
  if (menit < 1) return 'barusan';
  if (menit < 60) return `${menit} menit lalu`;
  const jam = Math.floor(menit / 60);
  return jam < 24 ? `${jam} jam lalu` : `${Math.floor(jam / 24)} hari lalu`;
}

const labelMenit = (m: number) => (m % 60 === 0 ? `${m / 60} jam` : `${m} mnt`);

/**
 * Pilihan tunggal. Peran radio: VoiceOver bacain "terpilih".
 *
 * `segmen` = deretan selebar sama dalam satu wadah — buat angka (durasi,
 * jumlah), yang emang urutan dan jumlahnya sedikit. Tanpa itu jadi pil yang
 * boleh turun baris, buat kata yang panjangnya beda-beda (tone).
 */
function Pilihan<T extends string | number>({
  opsi,
  nilai,
  label = String,
  onPilih,
  segmen,
}: {
  opsi: readonly T[];
  nilai: T;
  label?: (v: T) => string;
  onPilih: (v: T) => void;
  segmen?: boolean;
}) {
  return (
    <View style={segmen ? styles.segmen : styles.pilihan} accessibilityRole="radiogroup">
      {opsi.map((o) => {
        const on = o === nilai;
        return (
          <Tap
            key={String(o)}
            style={segmen ? [styles.seg, on && styles.segOn] : [styles.chip, on && styles.chipOn]}
            onPress={() => onPilih(o)}
            accessibilityRole="radio"
            accessibilityState={{ selected: on }}
          >
            <Text
              style={[styles.chipText, segmen && !on && styles.segText, on && styles.chipTextOn]}
              numberOfLines={1}
            >
              {label(o)}
            </Text>
          </Tap>
        );
      })}
    </View>
  );
}

/** Satu baris di kartu. `nilai` di kanan; `segera` = belum ada tujuannya. */
function Baris({
  label,
  nilai,
  onPress,
  bahaya,
  segera,
  aksi,
}: {
  label: string;
  nilai?: string;
  onPress?: () => void;
  bahaya?: boolean;
  segera?: boolean;
  /** Tombol aksi, bukan tautan: teks di tengah, tanpa panah. */
  aksi?: boolean;
}) {
  const isi = (
    <>
      <Text style={[styles.barisLabel, aksi && styles.barisAksi, bahaya && styles.bahaya, segera && styles.redup]}>
        {label}
      </Text>
      {segera ? <Text style={styles.barisNilai}>Segera</Text> : null}
      {nilai ? <Text style={styles.barisNilai}>{nilai}</Text> : null}
      {onPress && !segera && !aksi ? (
        <View style={styles.chevron}>
          <StrokeIcon name="back" size={16} color={INK.muted} />
        </View>
      ) : null}
    </>
  );
  return onPress && !segera ? (
    <Tap style={styles.baris} onPress={onPress}>
      {isi}
    </Tap>
  ) : (
    <View style={styles.baris} accessible>
      {isi}
    </View>
  );
}

const Garis = () => <View style={styles.garis} />;

/**
 * Bar sisa jatah AI hari ini. Angkanya dari server (ngintip, nggak makan
 * jatah). Bar-nya nunjukin yang TERSISA, bukan yang kepake: yang ditanya user
 * itu "masih bisa berapa lagi".
 */
function JatahAI({ uid }: { uid: string }) {
  const k = useKuotaAI(uid);
  const [status, setStatus] = useState<'muat' | 'gagal' | 'ok'>('muat');
  const muat = () => {
    setStatus('muat');
    muatKuota().then((ok) => setStatus(ok ? 'ok' : 'gagal'));
  };
  // Tiap layar dibuka diintip ulang: angka dari generate terakhir bisa udah basi.
  useEffect(muat, []);

  if (!k) {
    return (
      <View style={[styles.kartu, styles.blok]}>
        {status === 'gagal' ? (
          <Tap onPress={muat} accessibilityRole="button" style={styles.jatahUlang}>
            <Text style={styles.jatahCatatan}>Jatah belum bisa dicek. Ketuk buat coba lagi.</Text>
          </Tap>
        ) : (
          <ActivityIndicator color={WARNA.aksen} style={styles.jatahUlang} />
        )}
      </View>
    );
  }

  const sisa = sisaKuota(k);
  const tingkat = tingkatKuota(k);
  const warna = tingkat === 'habis' ? WARNA.bahaya : tingkat === 'tipis' ? WARNA.waspada : WARNA.aksenIsi;
  const jam = jamReset(k);
  return (
    <View style={[styles.kartu, styles.blok]}>
      <View style={styles.jatahAtas}>
        <Text style={[styles.jatahAngka, tingkat !== 'aman' && { color: warna }]}>{sisa}</Text>
        <Text style={styles.jatahDari}>dari {k.batas} tersisa</Text>
      </View>
      <View
        style={styles.bar}
        accessibilityRole="progressbar"
        accessibilityLabel="Sisa jatah AI hari ini"
        accessibilityValue={{ min: 0, max: k.batas, now: sisa, text: `${sisa} dari ${k.batas}` }}
      >
        <View style={[styles.barIsi, { width: `${(sisa / k.batas) * 100}%`, backgroundColor: warna }]} />
      </View>
      <Text style={[styles.jatahKet, tingkat === 'habis' && styles.bahaya]}>
        {tingkat === 'habis' ? `Udah habis. Balik penuh jam ${jam}.` : `Balik penuh tiap hari jam ${jam}.`}
      </Text>
      <Text style={styles.jatahCatatan}>
        1 script makan 1 jatah. Tiap kali AI baca produkmu (sekali per tombol Bikin script) juga 1 jatah.
      </Text>
    </View>
  );
}

export default function AkunScreen({ nav }: { nav: Nav }) {
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const setelan = useSetelan();
  const sync = useStatusSync();
  const [ngedit, setNgedit] = useState(false);
  const [nama, setNama] = useState(user?.name ?? '');
  const [sibuk, setSibuk] = useState<'nama' | 'hapus' | null>(null);
  const gulir = useRef<ScrollViewInstance>(null);
  /** Dibuka dari peringatan jatah di Buat Script: langsung gulir ke kartu Jatah AI. */
  const keJatah = nav.params.bagian === 'jatahAI';
  const sudahGulir = useRef(false);

  if (!user) return null;
  const tamu = user.local;

  const simpanNama = async () => {
    setSibuk('nama');
    try {
      await ubahNama(nama);
      setNgedit(false);
    } catch (e) {
      Alert.alert('Nama belum keganti', e instanceof AuthError ? e.message : 'Coba lagi sebentar.');
    } finally {
      setSibuk(null);
    }
  };

  const keluar = () =>
    Alert.alert(
      'Keluar dari akun?',
      tamu ? 'Script yang kamu bikin tanpa akun tetap ada di HP ini.' : 'Script-mu aman di akun ini.',
      [
        { text: 'Batal', style: 'cancel' },
        { text: 'Keluar', style: 'destructive', onPress: () => signOut() },
      ],
    );

  const hapus = () =>
    Alert.alert(
      'Hapus akun?',
      tamu
        ? 'Semua script di HP ini bakal dihapus permanen. Video di Galeri nggak ikut kehapus.'
        : 'Akun, semua script, dan foto produk bakal dihapus permanen dari server dan HP ini. Video di Galeri nggak ikut kehapus.',
      [
        { text: 'Batal', style: 'cancel' },
        {
          text: 'Hapus akun',
          style: 'destructive',
          onPress: async () => {
            setSibuk('hapus');
            try {
              await hapusAkun();
            } catch (e) {
              setSibuk(null);
              // Sesi udah bukan punya akun ini (K-5): data nggak disentuh,
              // user diajak masuk ulang dulu baru bisa hapus.
              if (e instanceof AuthError && e.kode === 'perlu_login') {
                Alert.alert('Masuk lagi dulu', e.message, [
                  { text: 'Batal', style: 'cancel' },
                  { text: 'Masuk lagi', onPress: () => signOut() },
                ]);
                return;
              }
              Alert.alert('Akun belum kehapus', e instanceof AuthError ? e.message : 'Coba lagi sebentar.');
            }
          },
        },
      ],
    );

  const statusSync = sync.jalan
    ? 'Lagi sinkron…'
    : sync.gagal
      ? 'Belum tersinkron. Cek koneksimu.'
      : sync.tertahan
        ? // Ditolak server (SE-21): dikasih tau, bukan dibuang diam-diam.
          `${sync.tertahan} script belum bisa dicadangkan ke server. Masih aman di HP ini.`
        : sync.terakhir
          ? `Tersinkron ${lalu(sync.terakhir)}`
          : null;

  return (
    <View style={styles.screen}>
      <ScrollView
        ref={gulir}
        // Keyboard nggak boleh nutupin kotak isian (Ubah nama / edit script).
        automaticallyAdjustKeyboardInsets
        contentContainerStyle={{
          paddingTop: insets.top + S.sm + 56,
          paddingBottom: insets.bottom + S.xxxl,
          paddingHorizontal: GUTTER,
        }}
        keyboardShouldPersistTaps="handled"
      >
        <Text style={styles.judul} accessibilityRole="header">
          Akun
        </Text>

        {/* Profil */}
        <View style={[styles.kartu, styles.profil]}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>{(user.name || 'K').trim().charAt(0).toUpperCase()}</Text>
          </View>
          <View style={styles.profilIsi}>
            {ngedit ? (
              <>
                <TextInput
                  value={nama}
                  onChangeText={setNama}
                  autoFocus
                  maxLength={40}
                  returnKeyType="done"
                  onSubmitEditing={simpanNama}
                  style={styles.inputNama}
                  accessibilityLabel="Nama"
                />
                <View style={styles.editAksi}>
                  <Tap
                    style={styles.editBtn}
                    onPress={() => {
                      setNama(user.name);
                      setNgedit(false);
                    }}
                  >
                    <Text style={styles.editBatal}>Batal</Text>
                  </Tap>
                  <Tap style={styles.editBtn} onPress={simpanNama} disabled={sibuk === 'nama'}>
                    {sibuk === 'nama' ? (
                      <ActivityIndicator color={WARNA.aksen} />
                    ) : (
                      <Text style={styles.editSimpan}>Simpan</Text>
                    )}
                  </Tap>
                </View>
              </>
            ) : (
              <>
                <Text style={styles.nama} numberOfLines={1}>
                  {user.name}
                </Text>
                {!tamu ? (
                  <Text style={styles.email} numberOfLines={1}>
                    {user.email}
                  </Text>
                ) : null}
                <View style={styles.profilBawah}>
                  <Text style={styles.penyedia}>{labelPenyedia(user.penyedia, tamu)}</Text>
                  <Tap
                    onPress={() => {
                      setNama(user.name);
                      setNgedit(true);
                    }}
                    hitSlop={10}
                  >
                    <Text style={styles.ubah}>Ubah nama</Text>
                  </Tap>
                </View>
              </>
            )}
          </View>
        </View>
        {statusSync ? <Text style={[styles.status, (sync.gagal || sync.tertahan > 0) && styles.bahaya]}>{statusSync}</Text> : null}

        {/* Akun tamu: satu-satunya ajakan di layar ini, dan cuma buat yang butuh. */}
        {tamu ? (
          <View style={[styles.kartu, styles.ajak]}>
            <Text style={styles.ajakJudul}>Script-mu cuma ada di HP ini</Text>
            <Text style={styles.ajakIsi}>Daftar biar aman dan bisa dibuka di HP lain. Script yang udah ada ikut pindah.</Text>
            <Tap style={styles.ajakBtn} onPress={() => daftarDariTamu()}>
              <Text style={styles.ajakBtnText}>Daftar</Text>
            </Tap>
          </View>
        ) : null}

        {/* Jatah AI — cuma buat akun Apple/Google; tamu memang nggak bisa pakai AI. */}
        {!tamu ? (
          <View
            onLayout={(e) => {
              if (!keJatah || sudahGulir.current) return;
              sudahGulir.current = true;
              const y = e.nativeEvent.layout.y;
              // Judul seksi jangan sampai ketutup tombol back yang melayang di atas.
              requestAnimationFrame(() => gulir.current?.scrollTo({ y: Math.max(0, y - insets.top - 56 - S.sm), animated: true }));
            }}
          >
            <Text style={styles.seksi}>Jatah AI hari ini</Text>
            <JatahAI uid={user.id} />
          </View>
        ) : null}

        {/* Pengingat */}
        <Text style={styles.seksi}>Pengingat syuting</Text>
        <View style={styles.kartu}>
          <View style={styles.baris}>
            <Text style={styles.barisLabel}>Ingetin sebelum syuting</Text>
            <Saklar
              value={setelan.pengingat}
              onValueChange={(v) => (v ? nyalakanPengingat(scriptSekarang()) : ubahSetelan({ pengingat: false }))}
              accessibilityLabel="Ingetin sebelum syuting"
            />
          </View>
          {setelan.pengingat ? (
            <>
              <Garis />
              <View style={styles.blok}>
                <Text style={styles.blokLabel}>Berapa lama sebelumnya</Text>
                <Pilihan
                  opsi={PILIHAN_MENIT}
                  nilai={setelan.menitSebelum as (typeof PILIHAN_MENIT)[number]}
                  label={labelMenit}
                  onPilih={(v) => ubahSetelan({ menitSebelum: v })}
                  segmen
                />
              </View>
            </>
          ) : null}
        </View>

        {/* Default borang */}
        <Text style={styles.seksi}>Default bikin script</Text>
        <View style={styles.kartu}>
          <View style={styles.blok}>
            <Text style={styles.blokLabel}>Durasi</Text>
            <Pilihan
              opsi={DURASI}
              nilai={setelan.durasi}
              label={(d) => `${d} detik`}
              onPilih={(v) => ubahSetelan({ durasi: v })}
              segmen
            />
          </View>
          <Garis />
          <View style={styles.blok}>
            <Text style={styles.blokLabel}>Tone</Text>
            <Pilihan
              opsi={TONE.map((t) => t.id)}
              nilai={setelan.tone}
              label={(id) => TONE.find((t) => t.id === id)?.label ?? id}
              onPilih={(v) => ubahSetelan({ tone: v })}
            />
          </View>
          <Garis />
          <View style={styles.blok}>
            <Text style={styles.blokLabel}>Jumlah variasi</Text>
            <InputJumlah
              label="Jumlah variasi"
              nilai={setelan.variasi}
              min={VARIASI_MIN}
              maks={VARIASI_MAX}
              onUbah={(v) => ubahSetelan({ variasi: v })}
            />
          </View>
        </View>

        {/* Privasi & AI — tempat mencabut izin 5.1.2(i) yang ditanya di Buat Script. */}
        <Text style={styles.seksi}>Privasi & AI</Text>
        <View style={styles.kartu}>
          <View style={styles.baris}>
            <Text style={styles.barisLabel}>Izinkan kirim ke OpenAI</Text>
            <Saklar
              value={setelan.izinAI}
              onValueChange={(v) => ubahSetelan({ izinAI: v })}
              accessibilityLabel="Izinkan kirim isian formulir ke OpenAI"
            />
          </View>
          <Garis />
          <Text style={styles.catatanKartu}>
            Nama produk, kategori, dan catatanmu dikirim ke OpenAI buat nulis script. Kalau dimatikan,
            kamu tetap bisa nulis script sendiri.
          </Text>
        </View>

        {/* Bantuan */}
        <Text style={styles.seksi}>Bantuan</Text>
        <View style={styles.kartu}>
          <Baris label="Kebijakan privasi" segera={!LINK.privasi} onPress={() => Linking.openURL(LINK.privasi)} />
          <Garis />
          <Baris label="Syarat & ketentuan" segera={!LINK.syarat} onPress={() => Linking.openURL(LINK.syarat)} />
          <Garis />
          <Baris
            label="Hubungi kami"
            segera={!LINK.support}
            onPress={() => Linking.openURL(`mailto:${LINK.support}?subject=${encodeURIComponent('Bantuan Affili')}`)}
          />
          <Garis />
          <Baris label="Versi" nilai={VERSI} />
        </View>

        {/* Akun */}
        <View style={[styles.kartu, styles.kartuJarak]}>
          <Baris label="Keluar" onPress={keluar} aksi />
        </View>

        {/* Hapus akun: kepisah dari yang lain, warna bahaya, pakai konfirmasi. */}
        <View style={[styles.kartu, styles.kartuJarak]}>
          {sibuk === 'hapus' ? (
            <View style={[styles.baris, styles.barisTengah]}>
              <ActivityIndicator color={WARNA.bahaya} />
              <Text style={[styles.barisLabel, styles.bahaya, styles.sibukTeks]}>Lagi ngehapus…</Text>
            </View>
          ) : (
            <Baris label="Hapus akun" onPress={hapus} bahaya aksi />
          )}
        </View>
      </ScrollView>

      <LinearGradient
        pointerEvents="none"
        colors={['#f4f6f9', 'rgba(244,246,249,0.92)', 'rgba(244,246,249,0)']}
        locations={[0, 0.6, 1]}
        style={[styles.pudar, { height: insets.top + 76 }]}
      />
      <BackButton onPress={nav.back} top={insets.top + S.sm} />
    </View>
  );
}

const styles = StyleSheet.create({
  catatanKartu: {
    fontFamily: FONT.regular,
    fontSize: TEKS.keterangan,
    lineHeight: 19,
    color: INK.muted,
    // Kartu udah punya padding samping; dulu ditambah S.lg lagi, jadi catatan
    // menjorok lebih dalam dari label barisnya.
    paddingVertical: S.md,
  },
  screen: { flex: 1, backgroundColor: '#f4f6f9' },
  pudar: { position: 'absolute', top: 0, left: 0, right: 0 },
  judul: { fontFamily: FONT.extrabold, fontSize: TEKS.judul, lineHeight: 34, letterSpacing: -0.6, color: INK.title },

  kartu: {
    backgroundColor: '#fff',
    borderRadius: RADIUS.card,
    paddingHorizontal: S.lg,
    boxShadow: SHADOW.sm,
  },
  /** Kartu tanpa judul seksi tetap dapet jarak yang sama kayak yang berjudul. */
  kartuJarak: { marginTop: S.xxl },

  profil: { flexDirection: 'row', alignItems: 'center', gap: S.lg, paddingVertical: S.lg, marginTop: S.xl },
  avatar: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: '#e7e3db',
    borderWidth: 2,
    borderColor: '#c7a15a',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { fontFamily: FONT.extrabold, fontSize: TEKS.judulKecil, color: '#8d7a4f' },
  profilIsi: { flex: 1, minWidth: 0 },
  nama: { fontFamily: FONT.extrabold, fontSize: TEKS.sub, color: INK.title },
  email: { fontFamily: FONT.regular, fontSize: TEKS.kecil, color: INK.muted, marginTop: 2 },
  profilBawah: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: S.sm },
  penyedia: {
    fontFamily: FONT.semibold,
    fontSize: TEKS.mikro,
    color: INK.muted,
    backgroundColor: '#eef1f5',
    paddingHorizontal: S.sm,
    paddingVertical: 3,
    borderRadius: RADIUS.pill,
    overflow: 'hidden',
  },
  ubah: { fontFamily: FONT.bold, fontSize: TEKS.kecil, color: WARNA.aksen },
  inputNama: {
    fontFamily: FONT.bold,
    fontSize: TEKS.besar,
    color: INK.title,
    borderWidth: 1.5,
    borderColor: WARNA.aksenIsi,
    borderRadius: RADIUS.chip,
    paddingHorizontal: S.md,
    minHeight: TAP,
  },
  editAksi: { flexDirection: 'row', justifyContent: 'flex-end', gap: S.sm, marginTop: S.sm },
  editBtn: { minHeight: TAP, minWidth: 64, alignItems: 'center', justifyContent: 'center' },
  editBatal: { fontFamily: FONT.bold, fontSize: TEKS.isi, color: INK.muted },
  editSimpan: { fontFamily: FONT.extrabold, fontSize: TEKS.isi, color: WARNA.aksen },
  status: { fontFamily: FONT.medium, fontSize: TEKS.keterangan, color: INK.muted, marginTop: S.sm, marginLeft: S.xs },

  ajak: { marginTop: S.lg, paddingVertical: S.lg, gap: S.sm },
  ajakJudul: { fontFamily: FONT.extrabold, fontSize: TEKS.besar, color: INK.title },
  ajakIsi: { fontFamily: FONT.regular, fontSize: TEKS.kecil, lineHeight: 20, color: INK.body },
  ajakBtn: {
    marginTop: S.xs,
    alignSelf: 'flex-start',
    minHeight: TAP,
    paddingHorizontal: S.xl,
    borderRadius: RADIUS.pill,
    backgroundColor: WARNA.aksenIsi,
    justifyContent: 'center',
  },
  ajakBtnText: { fontFamily: FONT.extrabold, fontSize: TEKS.isi, color: '#fff' },

  seksi: {
    fontFamily: FONT.bold,
    fontSize: TEKS.keterangan,
    letterSpacing: TRACKING_KAPITAL,
    textTransform: 'uppercase',
    color: INK.muted,
    marginTop: S.xxl,
    marginBottom: S.sm,
    marginLeft: S.xs,
  },

  baris: { flexDirection: 'row', alignItems: 'center', minHeight: TAP + 8, gap: S.sm },
  barisLabel: { flex: 1, fontFamily: FONT.semibold, fontSize: TEKS.besar, color: INK.title },
  barisNilai: { fontFamily: FONT.medium, fontSize: TEKS.isi, color: INK.muted },
  chevron: { transform: [{ rotate: '180deg' }] },
  barisAksi: { textAlign: 'center' },
  barisTengah: { justifyContent: 'center' },
  bahaya: { color: WARNA.bahaya },
  redup: { color: INK.muted },
  sibukTeks: { flex: 0, marginLeft: S.sm },
  garis: { height: StyleSheet.hairlineWidth, backgroundColor: '#dfe4ea' },

  blok: { paddingVertical: S.md + 2, gap: S.sm + 2 },

  jatahAtas: { flexDirection: 'row', alignItems: 'baseline', gap: S.sm },
  jatahAngka: { fontFamily: FONT.extrabold, fontSize: TEKS.judul, lineHeight: 32, color: INK.title, fontVariant: ['tabular-nums'] },
  jatahDari: { fontFamily: FONT.semibold, fontSize: TEKS.kecil, color: INK.muted },
  bar: { height: 8, borderRadius: RADIUS.pill, backgroundColor: '#e8edf3', overflow: 'hidden' },
  barIsi: { height: '100%', borderRadius: RADIUS.pill },
  jatahKet: { fontFamily: FONT.semibold, fontSize: TEKS.kecil, color: INK.body },
  jatahUlang: { minHeight: TAP, justifyContent: 'center' },
  jatahCatatan: { fontFamily: FONT.regular, fontSize: TEKS.keterangan, lineHeight: 19, color: INK.muted },
  blokLabel: { fontFamily: FONT.semibold, fontSize: TEKS.kecil, color: INK.body },
  pilihan: { flexDirection: 'row', flexWrap: 'wrap', gap: S.sm },
  chip: {
    minHeight: TAP,
    paddingHorizontal: S.md + 2,
    borderRadius: RADIUS.pill,
    borderWidth: 1.5,
    borderColor: '#e1e7ee',
    backgroundColor: '#fff',
    justifyContent: 'center',
  },
  chipOn: { backgroundColor: WARNA.aksenIsi, borderColor: WARNA.aksenIsi },
  segmen: { flexDirection: 'row', backgroundColor: '#eef2f7', borderRadius: RADIUS.field, padding: S.xs },
  seg: { flex: 1, minHeight: TAP, borderRadius: RADIUS.chip, alignItems: 'center', justifyContent: 'center' },
  segOn: { backgroundColor: WARNA.aksenIsi, boxShadow: SHADOW.sm },
  segText: { color: INK.muted },
  chipText: { fontFamily: FONT.bold, fontSize: TEKS.kecil, color: INK.title },
  chipTextOn: { color: '#fff' },
});
