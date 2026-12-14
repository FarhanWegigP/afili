/**
 * Satu baris jadwal: tanggal, jam mulai, jam selesai — semuanya KOLAPS jadi
 * chip, dan yang dipencet doang yang mekar. Persis lembar "Acara Baru" di
 * Kalender iPhone.
 *
 *     [ 8 Sep 2026 ]        [11:00] – [12:00]
 *
 * Dulu kalendernya kebentang terus dan jamnya dua TextInput. Dua-duanya salah
 * dengan cara yang sama: bagian yang cuma disentuh sekali makan ruang tetap yang
 * gede, dan sisa borangnya kedorong ke bawah lipatan. Ngetik "14:00" juga bikin
 * tiap ketikan setengah jadi ("1", "14:") kebaca jam ngawur sampai user selesai
 * — roda cuma bisa ngasih nilai yang sah.
 *
 * Cuma SATU panel kebuka sekalian. Bukan buat hemat kode: dua panel barengan
 * bikin tinggi kotaknya lompat-lompat tiap ketukan, dan user kehilangan jejak
 * posisinya di borang.
 */
import { useEffect, useRef, useState } from 'react';
import { ScrollView, type ScrollViewInstance, StyleSheet, Text, View } from 'react-native';

import { getarPilih } from '../lib/getar';
import MonthGrid from './MonthGrid';
import Tap from './Tap';
import { fmtLong, fromISO, menitJam, tambahJam } from '../lib/date';
import { BLUE, FONT, TEKS, INK, RADIUS, S } from '../theme';

/** Tinggi satu angka di roda. Di bawah 34 jentikannya gampang kelewat sebaris. */
const ITEM = 34;
/** Baris yang kelihatan. Ganjil, biar ada baris tengah yang jadi pilihan. */
const TAMPIL = 5;
/** Loncatan menit. 5 = sama kayak bawaan Kalender iPhone. */
const STEP = 5;

const JAM = Array.from({ length: 24 }, (_, i) => i);
const MENIT = Array.from({ length: 60 / STEP }, (_, i) => i * STEP);
const dua = (n: number) => String(n).padStart(2, '0');

/** Menit-sejak-tengah-malam -> 'HH:MM'. Pakai `tambahJam` biar aturan wrap-nya
 *  cuma ditulis sekali, di lib/date. */
const dariMenit = (m: number) => tambahJam('00:00', m);

/** Satu kolom angka yang digulung & nyantol di tengah. */
function Roda({
  nilai,
  opsi,
  onPilih,
  label,
}: {
  nilai: number;
  opsi: number[];
  onPilih: (n: number) => void;
  /** Yang dibacain VoiceOver: "Jam" / "Menit". */
  label: string;
}) {
  const ref = useRef<ScrollViewInstance>(null);
  const tikTerakhir = useRef(-1);
  const awal = Math.max(0, opsi.indexOf(nilai));

  // Loncat ke angka yang lagi kepilih waktu rodanya dibuka — TANPA animasi.
  // Kalau dianimasiin, rodanya kelihatan "jatuh" tiap kali dibuka.
  useEffect(() => {
    tikTerakhir.current = awal; // geser dari kode nggak boleh getar
    ref.current?.scrollTo({ y: awal * ITEM, animated: false });
    // Sekali pas mount: rodanya di-mount ulang tiap dibuka, jadi ini kepanggil
    // lagi dengan sendirinya. Ikut `nilai` malah bikin roda ke-tarik balik
    // waktu jarinya masih gulung.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /**
   * Dua-duanya dipasang, dan itu perlu: `onMomentumScrollEnd` nggak pernah bunyi
   * kalau jarinya dilepas tanpa lemparan (gulung pelan lalu berhenti), dan
   * `onScrollEndDrag` nggak bunyi lagi setelah lemparannya berhenti.
   */
  const berhenti = (y: number) => {
    const i = Math.min(opsi.length - 1, Math.max(0, Math.round(y / ITEM)));
    if (opsi[i] !== nilai) onPilih(opsi[i]);
  };

  /**
   * VoiceOver nggak bisa "menggulung" roda buatan sendiri — tanpa ini jam
   * syuting nggak bisa diatur sama sekali pakai pembaca layar. Peran
   * `adjustable` bikin geser-atas/bawah satu jari = naik/turun satu angka,
   * persis kayak picker bawaan iOS.
   */
  const geser = (arah: 1 | -1) => {
    const i = Math.min(opsi.length - 1, Math.max(0, opsi.indexOf(nilai) + arah));
    if (opsi[i] === nilai) return;
    onPilih(opsi[i]);
    tikTerakhir.current = i;
    ref.current?.scrollTo({ y: i * ITEM, animated: false });
  };

  return (
    <View
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={label}
      accessibilityValue={{ text: dua(nilai) }}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={(e) => geser(e.nativeEvent.actionName === 'increment' ? 1 : -1)}
    >
      <ScrollView
        ref={ref}
        style={styles.roda}
        showsVerticalScrollIndicator={false}
        snapToInterval={ITEM}
        decelerationRate="fast"
        // Tik tiap lewat satu baris, kayak roda iOS.
        onScroll={(e) => {
          const i = Math.round(e.nativeEvent.contentOffset.y / ITEM);
          if (i !== tikTerakhir.current) {
            tikTerakhir.current = i;
            getarPilih();
          }
        }}
        scrollEventThrottle={16}
        onMomentumScrollEnd={(e) => berhenti(e.nativeEvent.contentOffset.y)}
        onScrollEndDrag={(e) => berhenti(e.nativeEvent.contentOffset.y)}
        // Separuh jendela di atas & bawah: itu yang bikin angka pertama dan
        // terakhir masih bisa nyampe ke baris tengah.
        contentContainerStyle={{ paddingVertical: (ITEM * (TAMPIL - 1)) / 2 }}
      >
        {opsi.map((n) => (
          <View key={n} style={styles.sel}>
            <Text style={[styles.angka, n === nilai && styles.angkaOn]}>{dua(n)}</Text>
          </View>
        ))}
      </ScrollView>
    </View>
  );
}

type Buka = 'tanggal' | 'mulai' | 'selesai' | null;

export default function JadwalPicker({
  tanggal,
  jam,
  jamSelesai,
  onTanggal,
  onJam,
  onSelesai,
  counts,
  selesai,
  minIso,
  disabled,
}: {
  /** 'YYYY-MM-DD' */
  tanggal: string;
  /** 'HH:MM'. Kosong / ngawur = jatuh ke 09:00. */
  jam: string;
  jamSelesai: string;
  onTanggal: (iso: string) => void;
  onJam: (v: string) => void;
  onSelesai: (v: string) => void;
  /** Diterusin ke grid: berapa script per tanggal. */
  counts?: Record<string, number>;
  /** Diterusin ke grid: berapa yang udah direkam per tanggal. */
  selesai?: Record<string, number>;
  /** Diterusin ke grid: tanggal paling awal yang boleh dipilih. */
  minIso?: string;
  disabled?: boolean;
}) {
  const [buka, setBuka] = useState<Buka>(null);

  const mulaiM = menitJam(jam) ?? 9 * 60;
  const selesaiM = menitJam(jamSelesai) ?? mulaiM + 60;
  const jamAktif = buka === 'mulai' || buka === 'selesai' ? buka : null;
  const aktifM = buka === 'selesai' ? selesaiM : mulaiM;
  const setAktif = buka === 'selesai' ? onSelesai : onJam;

  /** Ganti cuma jam-nya atau cuma menitnya, sisanya dipertahankan. */
  const ubah = (j: number, m: number) => setAktif(dariMenit(j * 60 + m));
  const pencet = (yang: Exclude<Buka, null>) => setBuka((b) => (b === yang ? null : yang));

  const chipJam = (yang: 'mulai' | 'selesai', menit: number) => (
    <Tap
      disabled={disabled}
      style={[styles.chip, styles.chipJam, buka === yang && styles.chipOn]}
      onPress={() => pencet(yang)}
      accessibilityLabel={`Jam ${yang} ${dariMenit(menit)}`}
      accessibilityState={{ expanded: buka === yang }}
    >
      <Text style={[styles.chipTeks, buka === yang && styles.chipTeksOn]}>{dariMenit(menit)}</Text>
    </Tap>
  );

  return (
    <View>
      <View style={styles.baris}>
        <Tap
          disabled={disabled}
          style={[styles.chip, styles.chipTanggal, buka === 'tanggal' && styles.chipOn]}
          onPress={() => pencet('tanggal')}
          accessibilityLabel={`Tanggal syuting ${fmtLong(fromISO(tanggal))}`}
          accessibilityState={{ expanded: buka === 'tanggal' }}
        >
          <Text style={[styles.chipTeks, buka === 'tanggal' && styles.chipTeksOn]}>
            {fmtLong(fromISO(tanggal))}
          </Text>
        </Tap>

        <View style={styles.jamGrup}>
          {chipJam('mulai', mulaiM)}
          <Text style={styles.panah}>–</Text>
          {chipJam('selesai', selesaiM)}
        </View>
      </View>

      {buka === 'tanggal' ? (
        <View style={styles.panelKalender}>
          <MonthGrid
            selected={tanggal}
            // Ditutup begitu tanggalnya kepilih. Milih tanggal itu satu ketukan
            // yang selesai — chip-nya langsung nunjukin hasilnya, jadi kalender
            // yang tetep kebentang cuma nutupin sisa borang tanpa guna.
            onPick={(iso) => {
              onTanggal(iso);
              setBuka(null);
            }}
            counts={counts}
            selesai={selesai}
            minIso={minIso}
          />
        </View>
      ) : null}

      {jamAktif ? (
        <View style={styles.panel}>
          {/* Pita tengah digambar DI BELAKANG rodanya, bukan di tiap baris: yang
              kepilih itu posisi di layar, bukan angka tertentu. */}
          <View style={styles.pita} pointerEvents="none" />
          <View style={styles.rodaBaris}>
            <Roda label="Jam" nilai={Math.floor(aktifM / 60)} opsi={JAM} onPilih={(j) => ubah(j, aktifM % 60)} />
            <Text style={styles.titik}>:</Text>
            <Roda
              label="Menit"
              // Menit yang nggak kelipatan 5 (sisa data ketikan lama) dibulatin
              // ke bawah, jadi rodanya tetap nemu barisnya.
              nilai={Math.floor((aktifM % 60) / STEP) * STEP}
              opsi={MENIT}
              onPilih={(m) => ubah(Math.floor(aktifM / 60), m)}
            />
          </View>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  baris: { flexDirection: 'row', alignItems: 'center', gap: S.sm },
  chip: {
    borderWidth: 1.5,
    borderColor: '#e4ebf2',
    borderRadius: RADIUS.chip,
    paddingHorizontal: S.md,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  /** Makan sisa lebar: tanggal itu teks terpanjang di baris ini. */
  chipTanggal: { flex: 1 },
  /** Dipatok, bukan melar: dua chip jam harus sama lebar walau isinya beda. */
  chipJam: { minWidth: 66, paddingHorizontal: S.sm },
  jamGrup: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  chipOn: { borderColor: BLUE, backgroundColor: '#f2f8fe' },
  chipTeks: { fontFamily: FONT.bold, fontSize: TEKS.besar, color: '#1f2937' },
  chipTeksOn: { color: '#1d6fc4' },
  panah: { fontFamily: FONT.bold, fontSize: TEKS.kecil, color: INK.muted },

  panelKalender: { marginTop: S.md },
  panel: { marginTop: S.md, justifyContent: 'center' },
  rodaBaris: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: S.sm },
  pita: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: (ITEM * (TAMPIL - 1)) / 2,
    height: ITEM,
    borderRadius: 10,
    backgroundColor: '#f1f5f9',
  },
  roda: { height: ITEM * TAMPIL, width: 62 },
  sel: { height: ITEM, alignItems: 'center', justifyContent: 'center' },
  angka: { fontFamily: FONT.semibold, fontSize: TEKS.judulKecil, color: INK.muted },
  angkaOn: { fontFamily: FONT.extrabold, fontSize: TEKS.judulKecil, color: '#1f2937' },
  titik: { fontFamily: FONT.extrabold, fontSize: TEKS.judulKecil, color: '#1f2937' },
});
