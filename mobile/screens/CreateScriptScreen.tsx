import * as Clipboard from 'expo-clipboard';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import BackButton from '../components/BackButton';
import Marquee from '../components/Marquee';
import ScriptSections, { type Field } from '../components/ScriptSections';
import Tap from '../components/Tap';
import {
  CalendarIcon,
  CameraIcon,
  CopyIcon,
  SparkleIcon,
  StrokeIcon,
  type IconName,
} from '../components/icons';
import type { Jawaban, Paham } from '../lib/analyze';
import { FORM } from '../lib/config';
import { addDays, fmtShort, fromISO, todayISO, toISO, WEEKDAYS } from '../lib/date';
import { ambilDariKamera, pilihDariGaleri, simpanFoto } from '../lib/image';
import { analyzeProduct, generateScripts, hasApiKey, LlmError } from '../lib/llm';
import { premisKolam } from '../lib/prompt';
import {
  DEFAULT_DURASI,
  DEFAULT_KATEGORI,
  DEFAULT_TONE,
  DEFAULT_VARIASI,
  DURASI,
  KATEGORI,
  TONE,
  VARIASI,
} from '../lib/options';
import { addScript, asPlainText, removeScript, updateScript, type Script } from '../lib/store';
import type { Nav } from '../navigation';
import { BLUE_GRAD, BLUE_SOFT, DIAG135, FONT, GUTTER, RADIUS, S, TAP, VERT } from '../theme';

const GRAD = BLUE_SOFT;

function Pill({
  label,
  icon,
  active,
  onPress,
}: {
  label: string;
  icon: IconName;
  active: boolean;
  onPress: () => void;
}) {
  const body = (
    <>
      <StrokeIcon name={icon} size={18} color={active ? '#fff' : '#3a4653'} />
      <Text style={[styles.pillText, active && styles.pillTextOn]}>{label}</Text>
    </>
  );
  return (
    <Tap onPress={onPress} disabled={active}>
      {active ? (
        <LinearGradient {...DIAG135} colors={GRAD} style={[styles.pill, styles.pillOn]}>
          {body}
        </LinearGradient>
      ) : (
        <View style={[styles.pill, styles.pillOff]}>{body}</View>
      )}
    </Tap>
  );
}

function Segmented<T extends string | number>({
  options,
  value,
  format = String,
  onChange,
}: {
  options: readonly T[];
  value: T;
  format?: (v: T) => string;
  onChange: (v: T) => void;
}) {
  return (
    <View style={styles.segment}>
      {options.map((o) =>
        o === value ? (
          <LinearGradient key={String(o)} {...DIAG135} colors={GRAD} style={[styles.seg, styles.segOn]}>
            <Text style={[styles.segText, styles.segTextOn]}>{format(o)}</Text>
          </LinearGradient>
        ) : (
          <Tap key={String(o)} style={styles.seg} onPress={() => onChange(o)}>
            <Text style={styles.segText}>{format(o)}</Text>
          </Tap>
        ),
      )}
    </View>
  );
}

/** Hari ke depan yang bisa dipilih jadi jadwal shooting. Jumlahnya dari .env. */
const PILIHAN_TANGGAL = Array.from({ length: FORM.jadwalHari }, (_, i) => addDays(new Date(), i));

const DRAFT_KOSONG = { premis: '', hook: '', body: '', reveal: '', cta: '', visual: '' };

export default function CreateScriptScreen({ nav }: { nav: Nav }) {
  const insets = useSafeAreaInsets();
  /** ai = digenerate, manual = user ngetik sendiri. */
  const [mode, setMode] = useState<'ai' | 'manual'>('ai');
  const [produk, setProduk] = useState('');
  const [notes, setNotes] = useState('');
  const [kategori, setKategori] = useState(DEFAULT_KATEGORI);
  const [tone, setTone] = useState(DEFAULT_TONE);
  const [durasi, setDurasi] = useState<number>(DEFAULT_DURASI);
  const [variasi, setVariasi] = useState<number>(DEFAULT_VARIASI);
  const [tanggal, setTanggal] = useState(nav.params.date ?? todayISO());
  /** Foto produk sebagai data URL. Ikut dikirim ke AI dan disimpan ke script. */
  const [foto, setFoto] = useState<string | null>(null);
  const [ambilFoto, setAmbilFoto] = useState(false);
  /** Isi script yang diketik sendiri (mode manual). */
  const [draft, setDraft] = useState(DRAFT_KOSONG);
  /**
   * Angle yang sengaja dipilih user. Kosong = Afili yang milihin.
   * Ini bukan sekadar kenyamanan: yang naikin omzet itu jumlah ANGLE yang diuji,
   * dan angle acak bikin user nggak bisa nguji apa pun dengan sengaja.
   */
  const [angle, setAngle] = useState<string[]>([]);
  /** Daftar angle panjang (16 buat Fashion) — dilipat biar form nggak kedorong. */
  const [angleBuka, setAngleBuka] = useState(false);

  const [busy, setBusy] = useState<'analisa' | 'nulis' | null>(null);
  const [progress, setProgress] = useState({ done: 0, total: 0 });
  const [error, setError] = useState<string | null>(null);
  const [hasil, setHasil] = useState<Script[]>([]);
  const [copied, setCopied] = useState<string | null>(null);
  /** Kartu yang lagi dibuka: cuma dia yang nampilin tombol-tombolnya. */
  const [aktif, setAktif] = useState<string | null>(null);
  const [editId, setEditId] = useState<string | null>(null);

  // Wawancara singkat sebelum generate. Jurang kualitas terbesar bukan promptnya,
  // tapi model nggak tau apa-apa soal barangnya — dan yang tau cuma user, yang
  // lagi megang barang itu. TAHAP 1 udah ngitung pertanyaannya, tinggal ditanya.
  const [tanya, setTanya] = useState<{ paham: Paham; qs: string[] } | null>(null);
  const [jawab, setJawab] = useState<string[]>([]);

  // Angle yang tersedia ikut kategori — premis "Ketiak Kuning" nggak masuk akal
  // buat blender, jadi kolamnya disaring di lib/prompt.
  const kolamAngle = useMemo(() => premisKolam(kategori), [kategori]);
  // Ganti kategori / kecilin jumlah variasi = pilihan lama bisa jadi nggak sah.
  useEffect(() => {
    setAngle((a) => a.filter((n) => kolamAngle.some((p) => p[1] === n)).slice(0, variasi));
  }, [kolamAngle, variasi]);

  const pilihAngle = (nama: string) =>
    setAngle((a) =>
      a.includes(nama) ? a.filter((x) => x !== nama) : a.length >= variasi ? a : [...a, nama],
    );

  // Batalin panggilan yang masih jalan kalau layar ditutup di tengah generate.
  const abort = useRef<AbortController | null>(null);
  useEffect(() => () => abort.current?.abort(), []);

  // Wawancara & hasil sama-sama muncul di bawah lipatan — tanpa ini user cuma
  // liat tombolnya berhenti loading dan ngira nggak kejadian apa-apa.
  const scroller = useRef<ScrollView>(null);
  // onLayout ngasih y relatif ke induk, jadi dua-duanya dicatat lalu dijumlah.
  const bodyTop = useRef(0);
  const anchor = useRef(0);
  const keHasil = () =>
    requestAnimationFrame(() =>
      scroller.current?.scrollTo({
        y: Math.max(0, bodyTop.current + anchor.current - 80),
        animated: true,
      }),
    );

  /** Input berubah = pertanyaan lama basi. */
  const ubah =
    <T,>(set: (v: T) => void) =>
    (v: T) => {
      set(v);
      setTanya(null);
    };

  const pakaiFoto = async (dari: 'galeri' | 'kamera') => {
    if (ambilFoto) return;
    setAmbilFoto(true);
    try {
      const dapat = dari === 'galeri' ? await pilihDariGaleri() : await ambilDariKamera();
      if (dapat) {
        setFoto(dapat);
        setTanya(null);
        setError(null);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Gagal ambil fotonya.');
    } finally {
      setAmbilFoto(false);
    }
  };

  const tulis = async (paham?: Paham, jawaban: Jawaban[] = []) => {
    setError(null);
    setCopied(null);
    setTanya(null);
    setBusy('nulis');
    setProgress({ done: 0, total: variasi });
    const ctrl = new AbortController();
    abort.current = ctrl;
    try {
      const { scripts: drafts, gagal } = await generateScripts({
        produk: produk.trim(),
        kategori,
        notes: notes.trim(),
        durasi,
        gaya: tone,
        variasi,
        paham,
        jawaban,
        gambar: foto,
        angle,
        signal: ctrl.signal,
        onProgress: (done, total) => setProgress({ done, total }),
      });
      // Satu foto dipakai bareng semua variasi di batch ini — disimpan sekali.
      const fotoId = foto ? await simpanFoto(foto) : undefined;
      const saved = drafts.map((d) =>
        addScript({ ...d, produk: produk.trim(), kategori, tone, durasi, date: tanggal, fotoId }),
      );
      setHasil(saved);
      setAktif(null);
      setEditId(null);
      if (gagal) setError(gagal);
      keHasil();
    } catch (e) {
      if (ctrl.signal.aborted) return;
      setError(e instanceof LlmError ? e.message : 'Gagal generate. Coba lagi.');
    } finally {
      if (!ctrl.signal.aborted) setBusy(null);
      abort.current = null;
    }
  };

  const generate = async () => {
    if (busy) return;
    if (!produk.trim()) {
      setError('Isi dulu produknya — itu bahan utama scriptnya.');
      return;
    }
    setError(null);
    setBusy('analisa');
    const ctrl = new AbortController();
    abort.current = ctrl;
    let paham: Paham | undefined;
    try {
      paham = await analyzeProduct(produk.trim(), kategori, notes.trim(), ctrl.signal, foto);
    } catch {
      // Analisa gagal bukan alasan fiturnya mati — lanjut tanpa wawancara.
      if (ctrl.signal.aborted) return;
    }
    abort.current = null;
    if (ctrl.signal.aborted) return;

    const qs = paham?.pertanyaan_klarifikasi.slice(0, 4) ?? [];
    if (paham && qs.length) {
      setJawab(qs.map(() => ''));
      setTanya({ paham, qs });
      setBusy(null);
      keHasil();
      return;
    }
    await tulis(paham);
  };

  /** Mode manual: nggak manggil AI sama sekali, langsung disimpan. */
  const simpanManual = async () => {
    if (busy) return;
    if (!produk.trim()) {
      setError('Isi dulu produknya biar gampang dicari di kalender.');
      return;
    }
    const adaIsi = [draft.hook, draft.body, draft.reveal, draft.cta].some((x) => x.trim());
    if (!adaIsi) {
      setError('Scriptnya masih kosong. Minimal isi satu bagian.');
      return;
    }
    setError(null);
    setBusy('nulis');
    try {
      const fotoId = foto ? await simpanFoto(foto) : undefined;
      const s = addScript({
        premis: draft.premis.trim() || produk.trim(),
        hook: draft.hook.trim(),
        body: draft.body.trim(),
        reveal: draft.reveal.trim(),
        cta: draft.cta.trim(),
        visual: draft.visual.trim() || undefined,
        produk: produk.trim(),
        kategori,
        tone,
        durasi,
        date: tanggal,
        fotoId,
        manual: true,
      });
      setHasil([s]);
      setAktif(null);
      setEditId(null);
      setDraft(DRAFT_KOSONG);
      keHasil();
    } catch {
      setError('Gagal nyimpen scriptnya. Coba lagi.');
    } finally {
      setBusy(null);
    }
  };

  const copy = async (s: Script) => {
    await Clipboard.setStringAsync(asPlainText(s));
    setCopied(s.id);
  };

  const hapus = (s: Script) => {
    Alert.alert('Hapus script?', `"${s.premis}" bakal ilang dari jadwal.`, [
      { text: 'Batal', style: 'cancel' },
      {
        text: 'Hapus',
        style: 'destructive',
        onPress: () => {
          removeScript(s.id);
          setHasil((p) => p.filter((x) => x.id !== s.id));
        },
      },
    ]);
  };

  /**
   * Edit ditulis langsung ke store, bukan ditahan sampai tombol "simpan".
   * Layar ini gampang ditinggal (pindah tab, buka kalender), dan edit yang cuma
   * ada di state lokal bakal ilang tanpa peringatan.
   */
  const editIsi = (id: string, field: Field, value: string) => {
    setHasil((p) => p.map((x) => (x.id === id ? { ...x, [field]: value } : x)));
    updateScript(id, { [field]: value });
  };

  return (
    <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView
        ref={scroller}
        contentContainerStyle={{ paddingBottom: insets.bottom + 40 }}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {/* Pengisi bounce atas — lihat catatan yang sama di CalendarScreen. */}
        <View style={styles.bounceTop} />

        {/* Header banner */}
        <LinearGradient
          {...VERT}
          colors={['#e5f0fa', '#eef5fc']}
          style={[styles.header, { height: 200 + insets.top }]}
        >
          <Marquee phrase="SCRIPT" rows={8} angle={-20} speed={26} style={styles.watermark} />
          {/* Scrim: bagian bawah banner dipudarin ke warna body, biar maskot
              punya alas bersih dan sambungannya nggak berupa garis keras. */}
          <LinearGradient
            {...VERT}
            colors={['rgba(246,250,255,0)', 'rgba(246,250,255,0.7)', '#f6faff']}
            locations={[0, 0.55, 1]}
            style={styles.scrim}
          />
          <Image
            source={require('../assets/mascots/cs-mascot.webp')}
            style={[styles.mascot, { top: insets.top + 42 }]}
            contentFit="contain"
            contentPosition="top"
          />
          <BackButton
            onPress={nav.canBack ? nav.back : () => nav.select('home')}
            top={insets.top + S.sm}
          />
        </LinearGradient>

        <View style={styles.body} onLayout={(e) => (bodyTop.current = e.nativeEvent.layout.y)}>
          {/* Pilih cara bikinnya dulu — sisa formnya nyesuain. */}
          <View style={styles.modeRow}>
            {(
              [
                ['ai', 'Bikin pakai AI', 'Isi produknya, AI yang nulis'],
                ['manual', 'Tulis sendiri', 'Ketik scriptmu sendiri'],
              ] as const
            ).map(([id, judul, sub]) => {
              const on = mode === id;
              return (
                <Tap
                  key={id}
                  style={[styles.modeCard, on && styles.modeCardOn]}
                  onPress={() => {
                    setMode(id);
                    setError(null);
                    setTanya(null);
                  }}
                >
                  <Text style={[styles.modeTitle, on && styles.modeTitleOn]}>{judul}</Text>
                  <Text style={[styles.modeSub, on && styles.modeSubOn]}>{sub}</Text>
                </Tap>
              );
            })}
          </View>

          <Text style={[styles.label, styles.labelSpaced]}>Produk</Text>
          <TextInput
            value={produk}
            onChangeText={ubah(setProduk)}
            multiline
            placeholder="Contoh: Kaos oversized katun combed 24s, warna solid, harga 89rb"
            placeholderTextColor="#8b98a6"
            style={[styles.input, styles.textarea]}
            editable={!busy}
          />

          {/* Foto produk — dibaca AI, dan nempel di script biar kelihatan pas
              mau syuting. */}
          <Text style={[styles.label, styles.labelSpaced]}>
            Foto produk <Text style={styles.optional}>opsional</Text>
          </Text>
          {foto ? (
            <View style={styles.fotoWrap}>
              <Image source={{ uri: foto }} style={styles.fotoPreview} contentFit="cover" />
              <View style={styles.fotoSide}>
                <Text style={styles.fotoNote}>
                  {mode === 'ai'
                    ? 'AI ikut ngeliat warna, potongan, sama kemasannya dari foto ini.'
                    : 'Fotonya nempel di script biar gampang pas mau syuting.'}
                </Text>
                <View style={styles.fotoAksi}>
                  <Tap onPress={() => pakaiFoto('galeri')} disabled={ambilFoto}>
                    <Text style={styles.fotoGantiText}>Ganti</Text>
                  </Tap>
                  <Tap onPress={() => setFoto(null)}>
                    <Text style={styles.fotoHapusText}>Hapus foto</Text>
                  </Tap>
                </View>
              </View>
            </View>
          ) : (
            <View style={styles.fotoRow}>
              <Tap style={styles.fotoBtn} disabled={ambilFoto} onPress={() => pakaiFoto('galeri')}>
                <StrokeIcon name="image" size={19} color="#3f8fd8" />
                <Text style={styles.fotoBtnText}>Dari galeri</Text>
              </Tap>
              <Tap style={styles.fotoBtn} disabled={ambilFoto} onPress={() => pakaiFoto('kamera')}>
                <StrokeIcon name="camera" size={19} color="#3f8fd8" />
                <Text style={styles.fotoBtnText}>Motret</Text>
              </Tap>
            </View>
          )}

          <Text style={[styles.label, styles.labelSpaced]}>Kategori</Text>
          <View style={styles.pillRow}>
            {KATEGORI.map((k) => (
              <Pill
                key={k.label}
                {...k}
                active={kategori === k.label}
                onPress={() => ubah(setKategori)(k.label)}
              />
            ))}
          </View>

          <Text style={[styles.label, styles.labelSpaced]}>Tone</Text>
          <View style={styles.pillRow}>
            {TONE.map((t) => (
              <Pill
                key={t.id}
                label={t.label}
                icon={t.icon}
                active={tone === t.id}
                onPress={() => ubah(setTone)(t.id)}
              />
            ))}
          </View>

          {mode === 'ai' ? (
            <>
              <Text style={[styles.label, styles.labelSpaced]}>
                Angle <Text style={styles.optional}>pilih sendiri kalau mau</Text>
              </Text>
              <Text style={styles.angleNote}>
                Angle = sudut cerita: ngomong ke siapa, soal masalah apa. Yang naikin
                penjualan itu banyaknya angle yang kamu uji, bukan banyaknya video.
              </Text>
              <Tap style={styles.angleToggle} onPress={() => setAngleBuka((v) => !v)}>
                <View style={styles.angleToggleText}>
                  <Text style={styles.angleToggleJudul}>
                    {angle.length ? `${angle.length} angle dipilih` : 'Afili yang milihin'}
                  </Text>
                  <Text style={styles.angleToggleSub} numberOfLines={1}>
                    {angle.length ? angle.join(' · ') : `${kolamAngle.length} angle buat ${kategori}`}
                  </Text>
                </View>
                <Text style={styles.angleToggleAksi}>{angleBuka ? 'Tutup' : 'Pilih'}</Text>
              </Tap>
              <View style={[styles.angleRow, !angleBuka && styles.angleRowTutup]}>
                {(angleBuka ? kolamAngle : []).map(([, nama, sasaran]) => {
                  const on = angle.includes(nama);
                  const penuh = !on && angle.length >= variasi;
                  return (
                    <Tap
                      key={nama}
                      onPress={() => pilihAngle(nama)}
                      style={[styles.angle, on && styles.angleOn, penuh && styles.anglePenuh]}
                    >
                      <Text style={[styles.angleText, on && styles.angleTextOn]}>{nama}</Text>
                      <Text style={[styles.angleSub, on && styles.angleSubOn]} numberOfLines={1}>
                        buat {sasaran}
                      </Text>
                    </Tap>
                  );
                })}
              </View>

              <Text style={[styles.label, styles.labelSpaced]}>Notes</Text>
              <TextInput
                value={notes}
                onChangeText={ubah(setNotes)}
                placeholder="Fakta yang mengikat: harga, bahan, ukuran, siapa penontonnya"
                placeholderTextColor="#8b98a6"
                style={[styles.input, styles.textfield]}
                editable={!busy}
              />
            </>
          ) : null}

          <View style={styles.twoCol}>
            <View style={styles.col}>
              <Text style={[styles.label, styles.labelTight]}>Durasi</Text>
              <Segmented options={DURASI} value={durasi} format={(d) => `${d}s`} onChange={setDurasi} />
            </View>
            {/* Mode manual nggak punya "jumlah variasi" — kolomnya dibuang,
                bukan dikosongin, biar segmen Durasi dapet lebar penuh dan tiap
                pilihan lewat 44pt. */}
            {mode === 'ai' ? (
              <View style={styles.col}>
                <Text style={[styles.label, styles.labelTight]}>Jumlah variasi</Text>
                <Segmented options={VARIASI} value={variasi} onChange={setVariasi} />
              </View>
            ) : null}
          </View>

          <Text style={[styles.label, styles.labelSpaced]}>Jadwal shooting</Text>
          <View style={styles.dateRow}>
            {PILIHAN_TANGGAL.map((d) => {
              const iso = toISO(d);
              const on = iso === tanggal;
              return (
                <Tap key={iso} onPress={() => setTanggal(iso)} style={styles.dateCell}>
                  <Text style={[styles.dateDay, on && styles.dateDayOn]}>
                    {WEEKDAYS[(d.getDay() + 6) % 7]}
                  </Text>
                  {on ? (
                    <LinearGradient {...DIAG135} colors={GRAD} style={[styles.dateBubble, styles.dateBubbleOn]}>
                      <Text style={[styles.dateNum, styles.dateNumOn]}>{d.getDate()}</Text>
                    </LinearGradient>
                  ) : (
                    <View style={styles.dateBubble}>
                      <Text style={styles.dateNum}>{d.getDate()}</Text>
                    </View>
                  )}
                </Tap>
              );
            })}
          </View>

          {mode === 'manual' ? (
            <>
              <Text style={[styles.label, styles.labelSpaced]}>Judul script</Text>
              <TextInput
                value={draft.premis}
                onChangeText={(v) => setDraft((p) => ({ ...p, premis: v }))}
                placeholder="Contoh: Bagus Di Kamera. Dikosongin juga boleh."
                placeholderTextColor="#8b98a6"
                style={[styles.input, styles.textfield]}
                editable={!busy}
              />

              <Text style={[styles.label, styles.labelSpaced]}>Isi script</Text>
              <View style={styles.manualCard}>
                <ScriptSections
                  script={draft}
                  edit
                  onChange={(field, value) => setDraft((p) => ({ ...p, [field]: value }))}
                  labelStyle={styles.secLabel}
                  bodyStyle={styles.secBody}
                  inputStyle={styles.secInput}
                  gap={14}
                />
              </View>
            </>
          ) : null}

          {mode === 'ai' && !hasApiKey ? (
            <Text style={styles.warn}>
              Kunci OpenAI belum diisi. Buka <Text style={styles.mono}>mobile/.env</Text>, isi
              EXPO_PUBLIC_OPENAI_API_KEY, lalu restart Expo. Sementara itu kamu masih bisa pakai{' '}
              <Text style={styles.mono}>Tulis sendiri</Text>.
            </Text>
          ) : null}
          {error ? <Text style={styles.error}>{error}</Text> : null}

          <View onLayout={(e) => (anchor.current = e.nativeEvent.layout.y)} />
          {mode === 'ai' && tanya ? (
            <View style={styles.tips}>
              <Text style={styles.tipsHead}>Bentar, {tanya.qs.length} pertanyaan dulu</Text>
              <Text style={styles.tipsBody}>
                Kamu yang megang barangnya, AI-nya nggak. Jawaban di bawah ini yang bikin
                scriptnya kedengeran dari orang beneran, bukan dari katalog. Boleh singkat,
                boleh dikosongin.
              </Text>
              {tanya.qs.map((q, i) => (
                <View key={q} style={styles.qBlock}>
                  <Text style={styles.qText}>{q}</Text>
                  <TextInput
                    value={jawab[i] ?? ''}
                    onChangeText={(v) => setJawab((p) => p.map((x, j) => (j === i ? v : x)))}
                    placeholder="Jawab apa adanya, jelek juga gapapa"
                    placeholderTextColor="#b6a780"
                    style={styles.qInput}
                  />
                </View>
              ))}
              <View style={styles.qActions}>
                <Tap style={styles.qSkip} onPress={() => tulis(tanya.paham)}>
                  <Text style={styles.qSkipText}>Lewati</Text>
                </Tap>
                <Tap
                  style={styles.qGo}
                  onPress={() =>
                    tulis(
                      tanya.paham,
                      tanya.qs.map((t, i) => ({ tanya: t, jawab: jawab[i] ?? '' })),
                    )
                  }
                >
                  <LinearGradient {...DIAG135} colors={BLUE_GRAD} style={styles.qGoInner}>
                    <SparkleIcon />
                    <Text style={styles.qGoText}>Tulis scriptnya</Text>
                  </LinearGradient>
                </Tap>
              </View>
            </View>
          ) : (
            <>
              <Tap onPress={mode === 'ai' ? generate : simpanManual} disabled={!!busy}>
                <LinearGradient {...DIAG135} colors={BLUE_GRAD} style={[styles.cta, !!busy && styles.ctaBusy]}>
                  {busy ? <ActivityIndicator color="#fff" /> : <SparkleIcon />}
                  <Text style={styles.ctaText}>
                    {mode === 'manual'
                      ? busy
                        ? 'Nyimpen…'
                        : 'Simpan Script'
                      : busy === 'analisa'
                        ? 'Baca produknya…'
                        : busy === 'nulis'
                          ? `Nulis script ${Math.min(progress.done + 1, progress.total)}/${progress.total}…`
                          : 'Buat Script'}
                  </Text>
                </LinearGradient>
              </Tap>
              {busy === 'nulis' && mode === 'ai' ? (
                <Text style={styles.hint}>
                  Tiap variasi ditulis satu-satu biar nggak seragam. Sabar ~10 detik per script.
                </Text>
              ) : null}
            </>
          )}

          {hasil.length ? (
            <View style={styles.results}>
              <Text style={styles.savedNote}>
                {hasil.length} script tersimpan ke {fmtShort(fromISO(tanggal))}. Buka kalender buat atur ulang.
              </Text>
              <Text style={styles.tapNote}>Pencet kartunya buat munculin tombol & ngedit isinya.</Text>

              {hasil.map((s) => {
                const buka = aktif === s.id;
                const edit = editId === s.id;
                return (
                  <Tap
                    dim={1}
                    key={s.id}
                    // Pas lagi ngedit, pencetan di luar kotak isian jangan nutup
                    // kartunya — user masih di tengah ngetik.
                    onPress={() => !edit && setAktif(buka ? null : s.id)}
                    style={[styles.card, buka && styles.cardOn]}
                  >
                    {/* Judul di baris sendiri: dulu dia diapit tombol-tombol,
                        kotaknya jadi sempit banget, dan kata panjang kepotong di
                        tengah. Sekarang selebar kartu, maksimal dua baris. */}
                    <View style={styles.tag}>
                      <Text style={styles.tagText} numberOfLines={2}>
                        {s.premis}
                      </Text>
                    </View>
                    {/* Angle ini ngomong ke siapa. Ditampilin biar user tau apa
                        yang lagi dia uji, bukan cuma dapet teks jadi. */}
                    {s.sasaran ? <Text style={styles.tagSasaran}>buat {s.sasaran}</Text> : null}

                    {buka ? (
                      <View style={styles.cardActions}>
                        <Tap
                          style={styles.iconBtn}
                          onPress={() => nav.select('calendar', { date: s.date, scriptId: s.id })}
                        >
                          <CalendarIcon size={18} color="#3f8fd8" />
                        </Tap>
                        <Tap
                          style={styles.iconBtn}
                          onPress={() => nav.push('record', { scriptId: s.id })}
                        >
                          <CameraIcon size={18} color="#3f8fd8" />
                        </Tap>
                        <Tap
                          style={[styles.iconBtn, edit && styles.iconBtnOn]}
                          onPress={() => setEditId(edit ? null : s.id)}
                        >
                          <StrokeIcon
                            name="pencil"
                            size={17}
                            color={edit ? '#fff' : '#3f8fd8'}
                          />
                        </Tap>
                        <Tap style={styles.iconBtn} onPress={() => hapus(s)}>
                          <StrokeIcon name="trash" size={18} color="#d4674f" />
                        </Tap>
                        <Tap style={styles.copyBtn} onPress={() => copy(s)}>
                          <CopyIcon />
                          <Text style={styles.copyText}>{copied === s.id ? 'Copied' : 'Copy'}</Text>
                        </Tap>
                      </View>
                    ) : null}

                    <View style={styles.cardBody}>
                      <ScriptSections
                        script={s}
                        edit={edit}
                        onChange={(field, value) => editIsi(s.id, field, value)}
                        labelStyle={styles.secLabel}
                        bodyStyle={styles.secBody}
                        inputStyle={styles.secInput}
                        visualStyle={styles.visual}
                        gap={16}
                      />
                    </View>

                    {edit ? (
                      <Tap style={styles.doneBtn} onPress={() => setEditId(null)}>
                        <Text style={styles.doneText}>Selesai ngedit</Text>
                      </Tap>
                    ) : null}
                  </Tap>
                );
              })}
            </View>
          ) : null}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#f6faff' },
  bounceTop: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: -600,
    height: 600,
    backgroundColor: '#e5f0fa',
  },

  header: { overflow: 'hidden' },
  scrim: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 120 },
  watermark: {
    fontFamily: FONT.extrabold,
    fontStyle: 'italic',
    fontSize: 28,
    lineHeight: 52,
    letterSpacing: 1,
    color: '#9cc4ec',
    opacity: 0.45,
  },
  // The slot sits 158px above the banner's bottom edge and is taller than the
  // banner, so the mascot's head and torso show and the legs are clipped.
  mascot: { position: 'absolute', alignSelf: 'center', width: 192, height: 329 },

  body: { paddingHorizontal: GUTTER, paddingTop: S.xl + 2 },
  label: { fontFamily: FONT.extrabold, fontSize: 16, color: '#1f2937' },
  optional: { fontFamily: FONT.medium, fontSize: 13, color: '#7c8a99' },
  labelSpaced: { marginTop: S.xxl - 4, marginBottom: S.md },
  labelTight: { marginBottom: S.md },

  modeRow: { flexDirection: 'row', gap: S.md },
  modeCard: {
    flex: 1,
    borderRadius: RADIUS.panel,
    borderWidth: 1.5,
    borderColor: '#e4ebf2',
    backgroundColor: '#fff',
    paddingHorizontal: S.lg,
    paddingVertical: S.lg - 2,
  },
  modeCardOn: {
    borderColor: '#2f88e0',
    backgroundColor: '#eef6ff',
    boxShadow: '0 6px 16px -8px rgba(47,136,224,.45)',
  },
  modeTitle: { fontFamily: FONT.extrabold, fontSize: 14.5, color: '#3a4653' },
  modeTitleOn: { color: '#1e6cbb' },
  modeSub: { fontFamily: FONT.regular, fontSize: 11.5, lineHeight: 16, color: '#6f7d8b', marginTop: 3 },
  modeSubOn: { color: '#4a89c9' },

  input: {
    marginTop: S.md,
    borderRadius: RADIUS.field,
    borderWidth: 1,
    borderColor: '#e8eef5',
    backgroundColor: '#fff',
    fontFamily: FONT.regular,
    fontSize: 15,
    color: '#2b3440',
    boxShadow: '0 4px 14px -8px rgba(60,100,150,.18)',
  },
  textarea: { padding: 16, minHeight: 96, lineHeight: 22, textAlignVertical: 'top' },
  textfield: { marginTop: 0, minHeight: 56, paddingHorizontal: 16, paddingVertical: 16 },

  fotoRow: { flexDirection: 'row', gap: S.md },
  fotoBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: S.sm,
    height: 52,
    borderRadius: RADIUS.field,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: '#c6ddf2',
    backgroundColor: '#fff',
  },
  fotoBtnText: { fontFamily: FONT.bold, fontSize: 14, color: '#3f8fd8' },
  fotoWrap: {
    flexDirection: 'row',
    gap: S.md + 2,
    padding: S.md,
    borderRadius: RADIUS.panel,
    borderWidth: 1,
    borderColor: '#e8eef5',
    backgroundColor: '#fff',
  },
  fotoPreview: { width: 92, height: 92, borderRadius: RADIUS.control, backgroundColor: '#eef2f7' },
  fotoSide: { flex: 1, justifyContent: 'center', gap: S.sm },
  fotoNote: { fontFamily: FONT.regular, fontSize: 12, lineHeight: 17, color: '#6f7d8b' },
  fotoAksi: { flexDirection: 'row', alignItems: 'center', gap: S.lg },
  fotoGantiText: { fontFamily: FONT.bold, fontSize: 13, color: '#3f8fd8' },
  fotoHapusText: { fontFamily: FONT.bold, fontSize: 13, color: '#d4674f' },

  angleNote: {
    fontFamily: FONT.regular,
    fontSize: 12.5,
    lineHeight: 18,
    color: '#6f7d8b',
    marginTop: -(S.sm),
    marginBottom: S.md,
  },
  angleToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: S.md,
    minHeight: TAP + 8,
    paddingHorizontal: S.lg,
    paddingVertical: S.sm + 2,
    borderRadius: RADIUS.field,
    borderWidth: 1.5,
    borderColor: '#e4ebf2',
    backgroundColor: '#fff',
  },
  angleToggleText: { flex: 1, minWidth: 0 },
  angleToggleJudul: { fontFamily: FONT.bold, fontSize: 14.5, color: '#3a4653' },
  angleToggleSub: { fontFamily: FONT.regular, fontSize: 12, color: '#6f7d8b', marginTop: 2 },
  angleToggleAksi: { fontFamily: FONT.bold, fontSize: 13.5, color: '#2f88e0' },
  angleRow: { gap: S.sm, marginTop: S.sm },
  angleRowTutup: { marginTop: 0 },
  angle: {
    borderRadius: RADIUS.control,
    borderWidth: 1.5,
    borderColor: '#e4ebf2',
    backgroundColor: '#fff',
    paddingHorizontal: S.md + 2,
    paddingVertical: S.sm + 2,
    minHeight: TAP,
    justifyContent: 'center',
  },
  angleOn: {
    borderColor: '#2f88e0',
    backgroundColor: '#eef6ff',
    boxShadow: '0 4px 12px -6px rgba(47,136,224,.45)',
  },
  // Kuota angle habis: dibikin redup, TAPI tetap bisa dipencet buat batalin.
  anglePenuh: { opacity: 0.45 },
  angleText: { fontFamily: FONT.bold, fontSize: 14, color: '#3a4653' },
  angleTextOn: { color: '#1e6cbb' },
  angleSub: { fontFamily: FONT.regular, fontSize: 11.5, color: '#7c8a99', marginTop: 1 },
  angleSubOn: { color: '#4a89c9' },

  pillRow: { flexDirection: 'row', flexWrap: 'wrap', gap: S.md },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: S.lg + 2,
    paddingVertical: S.md,
    minHeight: TAP,
    borderRadius: RADIUS.pill,
  },
  pillOff: { borderWidth: 1.5, borderColor: '#e4ebf2', backgroundColor: '#fff' },
  pillOn: {
    borderWidth: 1.5,
    borderColor: 'transparent',
    boxShadow: '0 6px 14px rgba(47,136,224,.32)',
  },
  pillText: { fontFamily: FONT.bold, fontSize: 15, color: '#3a4653' },
  pillTextOn: { color: '#fff' },

  twoCol: { flexDirection: 'row', gap: S.lg + 2, marginTop: S.xxl - 4 },
  col: { flex: 1 },
  segment: { flexDirection: 'row', backgroundColor: '#eef2f7', borderRadius: RADIUS.field, padding: S.xs },
  seg: { flex: 1, alignItems: 'center', justifyContent: 'center', minHeight: TAP, borderRadius: RADIUS.chip },
  segOn: { boxShadow: '0 4px 10px rgba(47,136,224,.3)' },
  segText: { fontFamily: FONT.bold, fontSize: 15, color: '#7a8592' },
  segTextOn: { color: '#fff' },

  dateRow: { flexDirection: 'row' },
  dateCell: { flex: 1, alignItems: 'center', gap: 7 },
  dateDay: { fontFamily: FONT.semibold, fontSize: 12.5, color: '#9aa6b2' },
  dateDayOn: { color: '#2f88e0' },
  dateBubble: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  dateBubbleOn: { boxShadow: '0 6px 14px -4px rgba(47,136,224,.55)' },
  dateNum: { fontFamily: FONT.semibold, fontSize: 16, color: '#2b3440' },
  dateNumOn: { fontFamily: FONT.extrabold, color: '#fff' },

  manualCard: {
    backgroundColor: '#fff',
    borderRadius: RADIUS.card,
    borderWidth: 1.5,
    borderColor: '#e7eef6',
    paddingHorizontal: 18,
    paddingTop: 16,
    paddingBottom: 18,
    boxShadow: '0 4px 14px rgba(60,90,130,.05)',
  },

  warn: {
    marginTop: S.xl + 2,
    fontFamily: FONT.medium,
    fontSize: 13.5,
    lineHeight: 20,
    color: '#a9761c',
    backgroundColor: '#fdf4e2',
    borderRadius: RADIUS.control,
    padding: S.lg - 2,
  },
  mono: { fontFamily: FONT.bold },
  error: {
    marginTop: S.xl + 2,
    fontFamily: FONT.medium,
    fontSize: 13.5,
    lineHeight: 20,
    color: '#b0402c',
    backgroundColor: '#fdeceb',
    borderRadius: RADIUS.control,
    padding: S.lg - 2,
  },

  cta: {
    marginTop: S.xxl,
    height: 58,
    borderRadius: RADIUS.field,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    boxShadow: '0 14px 28px -8px rgba(43,131,222,.6), inset 0 1px 0 rgba(255,255,255,.3)',
  },
  ctaBusy: { opacity: 0.75 },
  ctaText: { fontFamily: FONT.extrabold, fontSize: 19, color: '#fff', letterSpacing: 0.2 },
  hint: {
    marginTop: S.md - 2,
    textAlign: 'center',
    fontFamily: FONT.regular,
    fontSize: 12.5,
    lineHeight: 18,
    color: '#6f7d8b',
  },

  results: { marginTop: S.xxl, gap: S.lg + 2 },
  savedNote: { fontFamily: FONT.semibold, fontSize: 13.5, color: '#3f8fd8', textAlign: 'center' },
  tapNote: {
    fontFamily: FONT.regular,
    fontSize: 12.5,
    color: '#6f7d8b',
    textAlign: 'center',
    marginTop: -(S.md),
  },
  tips: {
    marginTop: 28,
    backgroundColor: '#fdf6e6',
    borderWidth: 1,
    borderColor: '#f0e2c0',
    borderRadius: RADIUS.panel,
    padding: S.lg,
    gap: S.xs,
  },
  tipsHead: { fontFamily: FONT.extrabold, fontSize: 14.5, color: '#9a7420' },
  tipsBody: { fontFamily: FONT.regular, fontSize: 13, lineHeight: 19, color: '#8a6c2c' },

  qBlock: { marginTop: S.md },
  qText: { fontFamily: FONT.bold, fontSize: 13.5, lineHeight: 19, color: '#7a5f22' },
  qInput: {
    marginTop: S.sm,
    borderRadius: RADIUS.control,
    borderWidth: 1,
    borderColor: '#eadfc2',
    backgroundColor: '#fffdf7',
    paddingHorizontal: 13,
    paddingVertical: 12,
    fontFamily: FONT.regular,
    fontSize: 14.5,
    color: '#4a3f26',
  },
  qActions: { flexDirection: 'row', alignItems: 'center', gap: S.md, marginTop: S.lg },
  qSkip: { paddingHorizontal: 18, paddingVertical: 15 },
  qSkipText: { fontFamily: FONT.bold, fontSize: 14.5, color: '#9a7420' },
  qGo: { flex: 1 },
  qGoInner: {
    height: 52,
    borderRadius: RADIUS.field,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 9,
    boxShadow: '0 10px 22px -8px rgba(43,131,222,.6)',
  },
  qGoText: { fontFamily: FONT.extrabold, fontSize: 16.5, color: '#fff' },

  card: {
    backgroundColor: '#fff',
    borderRadius: RADIUS.card,
    paddingHorizontal: 18,
    paddingTop: 18,
    paddingBottom: 20,
    borderWidth: 1.5,
    borderColor: '#e7eef6',
    boxShadow: '0 4px 14px rgba(60,90,130,.05)',
  },
  // Kartu yang lagi dibuka dikasih tanda jelas — bukan cuma tombolnya muncul.
  cardOn: {
    borderColor: '#7cb6ea',
    backgroundColor: '#f7fbff',
    boxShadow: '0 10px 24px -12px rgba(47,136,224,.55)',
  },
  tag: {
    alignSelf: 'flex-start',
    maxWidth: '100%',
    backgroundColor: '#e8f2fd',
    borderWidth: 1,
    borderColor: '#cfe3f8',
    paddingHorizontal: S.md + 2,
    paddingVertical: S.sm,
    borderRadius: RADIUS.chip,
  },
  tagText: { fontFamily: FONT.bold, fontSize: 13.5, lineHeight: 19, color: '#2470b8' },
  tagSasaran: { fontFamily: FONT.regular, fontSize: 12, lineHeight: 17, color: '#6f7d8b', marginTop: S.sm - 2 },
  cardActions: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: S.sm, marginTop: S.md },
  // 44x44 = batas minimum HIG. Sebelumnya 40x36 — kecil banget buat jempol,
  // dan tombol hapus yang meleset itu mahal.
  iconBtn: {
    width: TAP,
    height: TAP,
    borderWidth: 1.5,
    borderColor: '#cfe0f2',
    borderRadius: RADIUS.control,
    backgroundColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconBtnOn: { backgroundColor: '#3f8fd8', borderColor: '#3f8fd8' },
  copyBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: S.sm - 2,
    height: TAP,
    paddingHorizontal: S.md + 2,
    borderWidth: 1.5,
    borderColor: '#cfe0f2',
    borderRadius: RADIUS.control,
    backgroundColor: '#fff',
  },
  copyText: { fontFamily: FONT.bold, fontSize: 13, color: '#3f8fd8' },
  cardBody: { marginTop: S.md },
  secLabel: {
    fontFamily: FONT.extrabold,
    fontSize: 11.5,
    letterSpacing: 0.5,
    textTransform: 'uppercase',
    color: '#2f88e0',
    marginBottom: 6,
  },
  secBody: { fontFamily: FONT.regular, fontSize: 14, lineHeight: 22, color: '#3b4553' },
  secInput: { borderWidth: 1, borderColor: '#cfe0f2', backgroundColor: '#fff' },
  visual: {
    fontFamily: FONT.regular,
    fontStyle: 'italic',
    fontSize: 13,
    lineHeight: 20,
    color: '#6f7d8b',
  },
  doneBtn: {
    marginTop: S.lg,
    height: TAP,
    borderRadius: RADIUS.control,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#eaf3fd',
    borderWidth: 1.5,
    borderColor: '#cfe0f2',
  },
  doneText: { fontFamily: FONT.bold, fontSize: 14.5, color: '#2470b8' },
});
