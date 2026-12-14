/**
 * Dashboard: berapa script dibuat, video direkam, dan jadwal syuting yang
 * beres — per hari, minggu, bulan, atau rentang tanggal pilihan sendiri.
 *
 * Satu pilihan periode di paling atas ngatur SEMUA angka di bawahnya, jadi
 * kartu-kartunya nggak pernah nunjukin periode yang beda-beda.
 */
import { LinearGradient } from 'expo-linear-gradient';
import { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import BackButton from '../components/BackButton';
import ChartBatang, { WARNA_SERI } from '../components/ChartBatang';
import ChipStatus from '../components/ChipStatus';
import MonthGrid from '../components/MonthGrid';
import Segmen from '../components/Segmen';
import Tap from '../components/Tap';
import { StrokeIcon } from '../components/icons';
import {
  emberChart,
  geserRentang,
  jadwalHari,
  jamTampil,
  jumlahHari,
  LABEL_PERIODE,
  LABEL_SATUAN,
  labelRentang,
  namaPeriode,
  PERIODE,
  rapikanRentang,
  rentangAwal,
  pembanding,
  rentangDari,
  ringkasan,
  type Periode,
  type Pilihan,
  type Satuan,
} from '../lib/dashboard';
import { fmtLong, fromISO, todayISO } from '../lib/date';
import { useStore } from '../lib/store';
import type { Nav } from '../navigation';
import { FONT, TEKS, GUTTER, INK, RADIUS, S, SHADOW, TAP, WARNA } from '../theme';

/** Sama dengan layar Akun: dua layar "data diri" yang dibuka dari Home. */
const LATAR = '#f4f6f9';
/** Tinggi area batang. Total chart = ini + pita label + ruang atas. */
const PLOT = 156;
/** Judul kolom pertama tabel rincian, ngikut satuan batangnya. */
const KOLOM: Record<Satuan, string> = { hari: 'Hari', minggu: 'Minggu', bulan: 'Bulan' };

export default function DashboardScreen({ nav }: { nav: Nav }) {
  const insets = useSafeAreaInsets();
  const { scripts } = useStore();
  const today = todayISO();

  const [pilihan, setPilihan] = useState<Pilihan>(() => ({
    periode: nav.params.periode ?? 'minggu',
    geser: 0,
    kustom: rentangAwal(),
  }));
  /** Batang yang lagi diketuk. Direset tiap periodenya ganti. */
  const [batang, setBatang] = useState<number | null>(null);
  /** Kalender rentang: null = tertutup; `awal` null = lagi nunggu tanggal awal. */
  const [pemilih, setPemilih] = useState<{ awal: string | null } | null>(null);

  const ubah = (p: Pilihan) => {
    setPilihan(p);
    setBatang(null);
  };

  const rentang = rentangDari(pilihan);
  const banyakHari = jumlahHari(rentang);
  const kini = ringkasan(scripts, rentang, today);
  const banding = pembanding(pilihan, today);
  const lalu = banding ? ringkasan(scripts, banding.rentang, today) : null;
  // Sehari = satu batang, dan chart satu batang itu cuma angka yang dibikin
  // ribet. Yang ditampilkan daftar jadwalnya.
  const chart = banyakHari > 1 ? emberChart(scripts, rentang, today) : null;
  const sehari = banyakHari === 1 ? jadwalHari(scripts, rentang.awal, today) : [];
  const dipilih = chart && batang !== null ? chart.ember[batang] : undefined;

  const nama = namaPeriode(pilihan);
  const kustom = pilihan.periode === 'rentang';
  const namaSekarang = kustom ? null : namaPeriode({ ...pilihan, geser: 0 });

  const pilihPeriode = (p: Periode) => {
    if (p === 'rentang') {
      // Ketuk "Rentang" pas udah aktif = buka/tutup kalendernya.
      if (kustom) setPemilih((x) => (x ? null : { awal: null }));
      else {
        ubah({ ...pilihan, periode: 'rentang', geser: 0 });
        setPemilih({ awal: null });
      }
      return;
    }
    setPemilih(null);
    // Periode yang udah aktif diketuk lagi = balik ke periode sekarang.
    ubah({ ...pilihan, periode: p, geser: 0 });
  };

  const geser = (arah: 1 | -1) => {
    setPemilih(null);
    if (kustom) ubah({ ...pilihan, kustom: geserRentang(pilihan.kustom, arah) });
    else ubah({ ...pilihan, geser: pilihan.geser + arah });
  };

  const pilihTanggal = (iso: string) => {
    if (!pemilih?.awal) {
      setPemilih({ awal: iso });
      return;
    }
    ubah({ ...pilihan, kustom: rapikanRentang(pemilih.awal, iso) });
    setPemilih(null);
  };

  const persen = kini.jadwal ? Math.round((kini.jadwalBeres / kini.jadwal) * 100) : 0;
  const bisaBikin = kini.jadwal === 0 && rentang.akhir >= today;

  return (
    <View style={styles.screen}>
      <ScrollView
        contentContainerStyle={{
          paddingTop: insets.top + S.sm + 56,
          paddingBottom: insets.bottom + S.xxxl,
          paddingHorizontal: GUTTER,
        }}
        showsVerticalScrollIndicator={false}
      >
        <Text style={styles.judul} accessibilityRole="header">
          Dashboard
        </Text>

        <View style={styles.periode}>
          <Segmen
            judul="Periode"
            opsi={PERIODE}
            nilai={pilihan.periode}
            onPilih={pilihPeriode}
            label={(p) => LABEL_PERIODE[p]}
          />
        </View>

        {/* Mundur / maju satu periode. Rentang kustom geser selebar dirinya. */}
        <View style={styles.navPeriode}>
          <Tap style={styles.panah} onPress={() => geser(-1)} accessibilityLabel="Periode sebelumnya">
            <StrokeIcon name="back" size={20} color={INK.body} />
          </Tap>
          {kustom ? (
            <Tap
              style={styles.navTengah}
              onPress={() => setPemilih((x) => (x ? null : { awal: null }))}
              accessibilityLabel={`${labelRentang(rentang)}. Ubah tanggal`}
              accessibilityState={{ expanded: !!pemilih }}
            >
              <Text style={styles.navJudul} numberOfLines={1}>
                {labelRentang(rentang)}
              </Text>
              <View style={styles.ubahBaris}>
                <StrokeIcon name="pencil" size={13} color={WARNA.aksen} />
                <Text style={styles.ubahTeks}>Ubah tanggal</Text>
              </View>
            </Tap>
          ) : (
            <View style={styles.navTengah} accessible accessibilityLabel={[nama, labelRentang(rentang)].filter(Boolean).join(', ')}>
              <Text style={styles.navJudul} numberOfLines={1}>
                {nama ?? labelRentang(rentang)}
              </Text>
              {nama ? (
                <Text style={styles.navSub} numberOfLines={1}>
                  {labelRentang(rentang)}
                </Text>
              ) : null}
            </View>
          )}
          <Tap style={styles.panah} onPress={() => geser(1)} accessibilityLabel="Periode berikutnya">
            {/* Yang diputar ikonnya, bukan tombolnya: tombol yang diputar ikut
                muter bayangannya, dan bayangannya jadi jatuh ke atas. */}
            <View style={styles.balik}>
              <StrokeIcon name="back" size={20} color={INK.body} />
            </View>
          </Tap>
        </View>
        {!kustom && pilihan.geser !== 0 && namaSekarang ? (
          <Tap style={styles.balikSekarang} onPress={() => ubah({ ...pilihan, geser: 0 })} hitSlop={8}>
            <Text style={styles.balikSekarangTeks}>Balik ke {namaSekarang.toLowerCase()}</Text>
          </Tap>
        ) : null}

        {kustom && pemilih ? (
          <View style={[styles.kartu, styles.kartuJarak]}>
            <View style={styles.kartuKepala}>
              <View style={styles.kepalaTeks}>
                <Text style={styles.kartuJudul}>{pemilih.awal ? 'Pilih tanggal akhir' : 'Pilih tanggal awal'}</Text>
                <Text style={styles.kartuSub}>
                  {pemilih.awal ? `Mulai ${fmtLong(fromISO(pemilih.awal))}` : 'Paling panjang setahun'}
                </Text>
              </View>
              <Tap style={styles.tutup} onPress={() => setPemilih(null)} accessibilityLabel="Tutup kalender">
                <StrokeIcon name="close" size={18} color={INK.muted} />
              </Tap>
            </View>
            <View style={styles.grid}>
              <MonthGrid
                selected={pemilih.awal ?? ''}
                rentang={pemilih.awal ? undefined : pilihan.kustom}
                onPick={pilihTanggal}
              />
            </View>
          </View>
        ) : null}

        {/* Dua angka utama. Kotak warnanya = legenda chart di bawah. */}
        <View style={[styles.ubinBaris, styles.kartuJarak]}>
          <Ubin warna={WARNA_SERI.dibuat} label="Script dibuat" angka={kini.dibuat} lalu={lalu?.dibuat} kalimat={banding?.label} />
          <Ubin warna={WARNA_SERI.direkam} label="Video direkam" angka={kini.direkam} lalu={lalu?.direkam} kalimat={banding?.label} />
        </View>

        {chart ? (
          <View style={[styles.kartu, styles.kartuJarak]}>
            <View style={styles.kartuKepala}>
              <Text style={styles.kartuJudul} accessibilityRole="header">
                Aktivitas
              </Text>
              <View style={styles.legenda}>
                <Legenda warna={WARNA_SERI.dibuat} label="Dibuat" />
                <Legenda warna={WARNA_SERI.direkam} label="Direkam" />
              </View>
            </View>
            {/* Tinggi tetap dua baris: ngetuk batang nggak boleh bikin chartnya loncat. */}
            <View style={styles.bacaan}>
              <Text style={styles.bacaanJudul} numberOfLines={1}>
                {dipilih ? dipilih.labelPanjang : LABEL_SATUAN[chart.satuan]}
              </Text>
              <Text style={styles.bacaanSub} numberOfLines={1}>
                {dipilih
                  ? `${dipilih.dibuat} dibuat · ${dipilih.direkam} direkam`
                  : 'Ketuk batang buat lihat angkanya'}
              </Text>
            </View>
            <ChartBatang
              ember={chart.ember}
              tinggi={PLOT}
              pilih={batang}
              onPilih={setBatang}
              kosong="Belum ada aktivitas"
            />
          </View>
        ) : null}

        <View style={[styles.kartu, styles.kartuJarak]}>
          <View style={styles.kartuKepala}>
            <Text style={styles.kartuJudul} accessibilityRole="header">
              Jadwal syuting
            </Text>
            {kini.jadwal ? (
              <Text style={styles.kartuNilai}>
                {kini.jadwalBeres} dari {kini.jadwal} direkam
              </Text>
            ) : null}
          </View>

          {kini.jadwal ? (
            <>
              <View
                style={styles.meter}
                accessible
                accessibilityRole="progressbar"
                accessibilityLabel="Jadwal yang udah direkam"
                accessibilityValue={{ min: 0, max: kini.jadwal, now: kini.jadwalBeres, text: `${persen} persen` }}
              >
                <View style={[styles.meterIsi, { width: `${persen}%` }]} />
              </View>
              {kini.kelewat ? (
                <View style={styles.kelewat}>
                  <StrokeIcon name="clock" size={16} color={WARNA.bahaya} />
                  <Text style={styles.kelewatTeks}>{kini.kelewat} jadwal kelewat, belum direkam</Text>
                </View>
              ) : null}
            </>
          ) : (
            <Text style={styles.kosong}>Belum ada jadwal syuting di periode ini.</Text>
          )}

          {sehari.map(({ script, status }) => (
            <Tap
              key={script.id}
              style={styles.sesi}
              onPress={() => nav.push('calendar', { date: script.date, scriptId: script.id })}
              accessibilityLabel={`${jamTampil(script)}, ${script.produk}, ${status === 'direkam' ? 'udah direkam' : status === 'kelewat' ? 'kelewat' : 'belum direkam'}`}
              accessibilityHint="Buka di kalender"
            >
              <Text style={styles.sesiJam}>{jamTampil(script)}</Text>
              <Text style={styles.sesiProduk} numberOfLines={1}>
                {script.produk}
              </Text>
              <ChipStatus status={status} />
            </Tap>
          ))}

          {bisaBikin ? (
            <Tap
              style={styles.bikin}
              onPress={() => nav.push('create', banyakHari === 1 ? { date: rentang.awal } : undefined)}
            >
              <StrokeIcon name="plus" size={18} color={WARNA.aksen} />
              <Text style={styles.bikinTeks}>Bikin script</Text>
            </Tap>
          ) : null}
        </View>

        {/* Tabel rincian: angka persis tiap batang, tanpa harus ngetuk satu-satu.
            Kembaran chart buat yang nggak bisa / nggak mau baca grafik. */}
        {chart ? (
          <View style={[styles.kartu, styles.kartuJarak]}>
            <Text style={styles.kartuJudul} accessibilityRole="header">
              Rincian
            </Text>
            <View style={[styles.baris, styles.barisKepala]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
              <Text style={[styles.sel, styles.selKepala, styles.selLabel]}>{KOLOM[chart.satuan]}</Text>
              <Text style={[styles.sel, styles.selKepala, styles.selAngka]}>Dibuat</Text>
              <Text style={[styles.sel, styles.selKepala, styles.selAngka]}>Direkam</Text>
            </View>
            {chart.ember.map((e, i) => (
              <View
                key={e.awal}
                style={[styles.baris, i > 0 && styles.barisGaris]}
                accessible
                accessibilityLabel={`${e.labelPanjang}: ${e.dibuat} dibuat, ${e.direkam} direkam`}
              >
                <Text style={[styles.sel, styles.selLabel, e.adaHariIni && styles.selHariIni]} numberOfLines={1}>
                  {e.labelPanjang}
                </Text>
                <Text style={[styles.sel, styles.selAngka, !e.dibuat && styles.selNol]}>{e.dibuat}</Text>
                <Text style={[styles.sel, styles.selAngka, !e.direkam && styles.selNol]}>{e.direkam}</Text>
              </View>
            ))}
          </View>
        ) : null}
      </ScrollView>

      <LinearGradient
        pointerEvents="none"
        colors={[LATAR, 'rgba(244,246,249,0.92)', 'rgba(244,246,249,0)']}
        locations={[0, 0.6, 1]}
        style={[styles.pudar, { height: insets.top + 76 }]}
      />
      <BackButton onPress={nav.back} top={insets.top + S.sm} />
    </View>
  );
}

function Ubin({
  warna,
  label,
  angka,
  lalu,
  kalimat,
}: {
  warna: string;
  label: string;
  angka: number;
  /** Nggak ada = periodenya belum mulai, nggak ada yang adil buat dibandingin. */
  lalu?: number;
  /** "dari minggu sebelumnya" / "dari 1–5 Sep". */
  kalimat?: string;
}) {
  const beda = lalu === undefined ? 0 : angka - lalu;
  // Tanda +/− ikut ditulis: warnanya bukan satu-satunya penanda arah.
  const teks =
    lalu === undefined || !kalimat
      ? 'Periodenya belum mulai'
      : beda > 0
        ? `+${beda} ${kalimat}`
        : beda < 0
          ? `−${-beda} ${kalimat}`
          : `Sama kayak ${kalimat.replace(/^dari /, '')}`;
  return (
    <View style={styles.ubin} accessible accessibilityLabel={`${label}: ${angka}. ${teks}`}>
      <View style={styles.ubinKepala}>
        <View style={[styles.kotakWarna, { backgroundColor: warna }]} />
        <Text style={styles.ubinLabel} numberOfLines={1}>
          {label}
        </Text>
      </View>
      <Text style={styles.ubinAngka}>{angka}</Text>
      <Text style={[styles.delta, beda > 0 ? styles.deltaNaik : beda < 0 ? styles.deltaTurun : null]}>{teks}</Text>
    </View>
  );
}

function Legenda({ warna, label }: { warna: string; label: string }) {
  return (
    <View style={styles.legendaItem}>
      <View style={[styles.kotakWarna, { backgroundColor: warna }]} />
      <Text style={styles.legendaTeks}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: LATAR },
  pudar: { position: 'absolute', top: 0, left: 0, right: 0 },
  judul: { fontFamily: FONT.extrabold, fontSize: TEKS.judul, lineHeight: 34, letterSpacing: -0.6, color: INK.title },

  periode: { marginTop: S.xl },
  navPeriode: { flexDirection: 'row', alignItems: 'center', marginTop: S.md, gap: S.sm },
  panah: {
    width: TAP,
    height: TAP,
    borderRadius: TAP / 2,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#fff',
    boxShadow: SHADOW.sm,
  },
  balik: { transform: [{ rotate: '180deg' }] },
  navTengah: { flex: 1, minHeight: TAP, alignItems: 'center', justifyContent: 'center' },
  navJudul: { fontFamily: FONT.extrabold, fontSize: TEKS.sub, lineHeight: 22, color: INK.title },
  navSub: { fontFamily: FONT.semibold, fontSize: TEKS.keterangan, lineHeight: 18, color: INK.muted },
  ubahBaris: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  ubahTeks: { fontFamily: FONT.bold, fontSize: TEKS.keterangan, lineHeight: 18, color: WARNA.aksen },
  balikSekarang: { alignSelf: 'center', marginTop: S.xs, paddingVertical: S.xs },
  balikSekarangTeks: { fontFamily: FONT.bold, fontSize: TEKS.keterangan, color: WARNA.aksen },

  kartu: {
    backgroundColor: '#fff',
    borderRadius: RADIUS.card,
    padding: S.lg,
    boxShadow: SHADOW.sm,
  },
  kartuJarak: { marginTop: S.lg },
  kartuKepala: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: S.md },
  kepalaTeks: { flex: 1 },
  kartuJudul: { fontFamily: FONT.extrabold, fontSize: TEKS.sub, lineHeight: 24, color: INK.title },
  kartuSub: { fontFamily: FONT.semibold, fontSize: TEKS.keterangan, lineHeight: 18, color: INK.muted, marginTop: 2 },
  kartuNilai: { fontFamily: FONT.bold, fontSize: TEKS.kecil, color: INK.body, fontVariant: ['tabular-nums'] },
  tutup: { width: TAP, height: TAP, marginRight: -S.sm, alignItems: 'center', justifyContent: 'center' },
  grid: { marginTop: S.md },

  ubinBaris: { flexDirection: 'row', gap: S.md },
  ubin: {
    flex: 1,
    backgroundColor: '#fff',
    borderRadius: RADIUS.card,
    padding: S.lg,
    boxShadow: SHADOW.sm,
  },
  ubinKepala: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  kotakWarna: { width: 10, height: 10, borderRadius: 3 },
  ubinLabel: { flexShrink: 1, fontFamily: FONT.bold, fontSize: TEKS.keterangan, lineHeight: 18, color: INK.body },
  // Angka besar pakai angka proporsional (bawaan font), bukan tabular: "11"
  // tabular kelihatan renggang di ukuran segini.
  ubinAngka: { fontFamily: FONT.extrabold, fontSize: TEKS.display, lineHeight: 44, letterSpacing: -1, color: INK.title, marginTop: S.xs },
  delta: { fontFamily: FONT.semibold, fontSize: TEKS.mikro, lineHeight: 16, color: INK.muted, marginTop: 2 },
  deltaNaik: { color: WARNA.sukses },
  deltaTurun: { color: WARNA.bahaya },

  legenda: { flexDirection: 'row', gap: S.md },
  legendaItem: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  legendaTeks: { fontFamily: FONT.semibold, fontSize: TEKS.mikro, color: INK.body },

  bacaan: { marginTop: S.md, marginBottom: S.sm, minHeight: 38 },
  bacaanJudul: { fontFamily: FONT.bold, fontSize: TEKS.kecil, lineHeight: 19, color: INK.title },
  bacaanSub: { fontFamily: FONT.semibold, fontSize: TEKS.keterangan, lineHeight: 19, color: INK.muted, fontVariant: ['tabular-nums'] },

  // Lintasan meter = biru muda dari keluarga yang sama dengan isinya, biar
  // kebaca satu bar utuh, bukan bar biru di atas kotak abu.
  meter: { height: 10, borderRadius: 5, backgroundColor: '#e1edfa', overflow: 'hidden', marginTop: S.md },
  meterIsi: { height: 10, borderRadius: 5, backgroundColor: WARNA.aksenIsi },
  kelewat: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: S.md },
  kelewatTeks: { flex: 1, fontFamily: FONT.semibold, fontSize: TEKS.keterangan, lineHeight: 18, color: WARNA.bahaya },
  kosong: { fontFamily: FONT.regular, fontSize: TEKS.kecil, lineHeight: 20, color: INK.muted, marginTop: S.sm },

  sesi: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: S.md,
    minHeight: TAP + 4,
    marginTop: S.sm,
    paddingHorizontal: S.md,
    borderRadius: RADIUS.field,
    backgroundColor: '#f6f8fb',
  },
  sesiJam: { fontFamily: FONT.bold, fontSize: TEKS.kecil, color: INK.title, fontVariant: ['tabular-nums'] },
  sesiProduk: { flex: 1, minWidth: 0, fontFamily: FONT.semibold, fontSize: TEKS.kecil, color: INK.body },

  bikin: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    minHeight: TAP,
    marginTop: S.md,
    borderRadius: RADIUS.field,
    borderWidth: 1.5,
    borderColor: '#d6e4f3',
  },
  bikinTeks: { fontFamily: FONT.bold, fontSize: TEKS.isi, color: WARNA.aksen },

  baris: { flexDirection: 'row', alignItems: 'center', minHeight: 40 },
  barisKepala: { marginTop: S.sm, minHeight: 28 },
  barisGaris: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: '#e3e7ed' },
  sel: { fontFamily: FONT.semibold, fontSize: TEKS.kecil, color: INK.body, fontVariant: ['tabular-nums'] },
  selKepala: { fontFamily: FONT.bold, fontSize: TEKS.mikro, color: INK.muted },
  selLabel: { flex: 1, minWidth: 0, paddingRight: S.sm },
  selAngka: { width: 64, textAlign: 'right' },
  selHariIni: { fontFamily: FONT.extrabold, color: INK.title },
  selNol: { color: INK.muted },
});
