/**
 * Grid tanggal sebulan + tombol ganti bulan.
 *
 * Satu komponen buat DUA layar: Kalender (buka hari / pindahin jadwal script)
 * dan Buat Script (pilih tanggal syuting). Dulu grid-nya cuma ada di Kalender;
 * begitu layar Buat Script butuh yang sama, nyalinnya bakal bikin dua tempat
 * yang harus diubah barengan tiap kali gaya tanggalnya disetel.
 */
import { useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import Tap from './Tap';
import { StrokeIcon } from './icons';
import { fmtLong, monthGrid, monthLabel, todayISO, toISO, WEEKDAYS } from '../lib/date';
import { geserSamping } from '../lib/swipe';
import { BLUE, FONT, TEKS, INK, S, WARNA } from '../theme';

export default function MonthGrid({
  selected,
  onPick,
  counts,
  selesai,
  minIso,
  gelap,
  rentang,
}: {
  /** 'YYYY-MM-DD' yang lagi kepilih. Boleh kosong kalau yang ditandai `rentang`. */
  selected: string;
  onPick: (iso: string) => void;
  /** Berapa script per tanggal. Kosong = nggak usah nampilin lencana. */
  counts?: Record<string, number>;
  /**
   * Berapa yang udah direkam per tanggal. Kalau udah sama dengan `counts`,
   * lencananya jadi hijau — tanggal itu nggak nyisain PR.
   */
  selesai?: Record<string, number>;
  /** Tanggal paling awal yang boleh dipilih. Sebelum itu dimatiin. */
  minIso?: string;
  /**
   * Buat kartu tembus pandang di atas layar kamera. Yang ditukar cuma warna
   * TEKS — gelembung biru, lencana biru & lencana hijau tetep sama, karena
   * ketiganya emang chip terang yang udah kontras di dua latar.
   */
  gelap?: boolean;
  /**
   * Rentang yang ditandai (Dashboard): dua ujungnya jadi gelembung biru kayak
   * tanggal terpilih, hari di antaranya dikasih pita biru muda yang nyambung.
   */
  rentang?: { awal: string; akhir: string };
}) {
  const today = todayISO();
  const g = gelap ? gelapStyles : null;
  // Bulan yang lagi dilihat ikut tanggal terpilih waktu pertama dibuka; habis
  // itu jalan sendiri, biar bisa ngintip bulan lain tanpa mindahin pilihan.
  const [cursor, setCursor] = useState(() => {
    const [y, m] = (selected || rentang?.akhir || today).split('-').map(Number);
    return { year: y, month: m - 1 };
  });

  const geser = (n: number) => {
    const d = new Date(cursor.year, cursor.month + n, 1);
    setCursor({ year: d.getFullYear(), month: d.getMonth() });
  };

  /**
   * Geser kiri-kanan buat ganti bulan, kayak baris tanggal di Home & Kalender.
   * `geserSamping` yang ngurus fase capture-nya — lihat catatan di lib/swipe.
   *
   * Lewat ref karena `geser` bikin ulang tiap render, sedangkan panResponder-nya
   * cuma dibikin sekali.
   */
  const geserRef = useRef(geser);
  geserRef.current = geser;
  const pan = useRef(geserSamping((arah) => geserRef.current(arah))).current;

  /**
   * Milih tanggal yang bukan bulan ini = gridnya ikut geser ke bulan itu.
   *
   * Alternatifnya matiin tanggal luar-bulan, tapi itu bikin sesuatu yang
   * KELIHATAN JELAS sebagai tanggal jadi diem pas dipencet — dan itu selalu
   * kebaca sebagai rusak, bukan sebagai aturan. Yang tersisa di baris campuran
   * justru tanggal yang paling masuk akal dipilih: lagi nyusun akhir Juli terus
   * mau naruh satu di 1 Agustus.
   */
  const pilih = (iso: string, d: Date) => {
    if (d.getMonth() !== cursor.month || d.getFullYear() !== cursor.year) {
      setCursor({ year: d.getFullYear(), month: d.getMonth() });
    }
    onPick(iso);
  };

  const hari = monthGrid(cursor.year, cursor.month);
  /**
   * Slot lencana cuma dipesen kalau bulan yang KELIHATAN emang punya lencana.
   *
   * Slotnya 13pt dan nempel di bawah tiap tanggal, jadi di bulan yang kosong
   * dia jadi 5 baris ruang mati — yang paling kentara di bawah baris terakhir,
   * kebaca kayak ada baris kosong nyangkut di dasar kartu.
   */
  const adaLencana = !!counts && hari.some((d) => counts[toISO(d)]);

  return (
    <View {...pan.panHandlers}>
      <View style={styles.nav}>
        <Tap hitSlop={12} onPress={() => geser(-1)} style={styles.panah} accessibilityLabel="Bulan sebelumnya">
          <StrokeIcon name="back" size={17} color={gelap ? 'rgba(255,255,255,.7)' : '#5a6b7a'} />
        </Tap>
        <Text style={[styles.bulan, g?.bulan]}>{monthLabel(cursor.year, cursor.month)}</Text>
        <Tap hitSlop={12} onPress={() => geser(1)} style={styles.panahBalik} accessibilityLabel="Bulan berikutnya">
          <StrokeIcon name="back" size={17} color={gelap ? 'rgba(255,255,255,.7)' : '#5a6b7a'} />
        </Tap>
      </View>

      <View style={styles.weekdayRow}>
        {WEEKDAYS.map((w) => (
          <Text key={w} style={[styles.weekday, g?.weekday]}>
            {w}
          </Text>
        ))}
      </View>

      <View style={styles.grid}>
        {hari.map((d) => {
          const iso = toISO(d);
          const luar = d.getMonth() !== cursor.month;
          const isToday = iso === today;
          const ujungAwal = !!rentang && iso === rentang.awal;
          const ujungAkhir = !!rentang && iso === rentang.akhir;
          const sel = iso === selected || ujungAwal || ujungAkhir;
          // Pita cuma buat rentang lebih dari sehari. Di ujung, pitanya mulai/
          // berhenti di tengah sel, biar kebaca nyambung ke gelembungnya.
          const diPita =
            !!rentang && rentang.awal !== rentang.akhir && iso >= rentang.awal && iso <= rentang.akhir;
          const mati = !!minIso && iso < minIso;
          const n = counts?.[iso] ?? 0;
          // Hijau = semua script tanggal ini udah direkam. Angkanya tetep TOTAL,
          // bukan sisa: "2 script" itu fakta tanggalnya, dan warnanya yang
          // ngasih tau statusnya. Satu bahasa warna buat semua kalender di app.
          const kelar = n > 0 && (selesai?.[iso] ?? 0) >= n;
          return (
            <Tap
              key={iso}
              style={[styles.sel, adaLencana && styles.selLencana]}
              disabled={mati}
              onPress={() => pilih(iso, d)}
              accessibilityLabel={`${fmtLong(d)}${n ? `, ${n} script${kelar ? ', semua udah direkam' : ''}` : ''}`}
              accessibilityState={{ selected: sel, disabled: mati }}
            >
              {diPita ? (
                <View
                  style={[styles.pita, ujungAwal && styles.pitaAwal, ujungAkhir && styles.pitaAkhir]}
                />
              ) : null}
              <View
                style={[
                  styles.bubble,
                  sel && styles.bubbleOn,
                  !sel && isToday && styles.bubbleToday,
                ]}
              >
                <Text
                  style={[
                    styles.angka,
                    g?.angka,
                    sel && styles.angkaOn,
                    !sel && isToday && styles.angkaToday,
                    // `luar` masih bisa dipencet (warna teks); cuma `mati` yang beneran redup.
                    !sel && mati && [styles.angkaRedup, g?.angkaRedup],
                    !sel && luar && !mati && [styles.angkaLuar, g?.angkaLuar],
                  ]}
                >
                  {d.getDate()}
                </Text>
              </View>
              {n ? (
                <View style={[styles.pill, kelar && styles.pillKelar]}>
                  {/* Centang + warna, bukan warna doang (buta warna). */}
                  <Text style={[styles.pillText, kelar && styles.pillTextKelar]}>{kelar ? `✓${n}` : n}</Text>
                </View>
              ) : adaLencana ? (
                <View style={styles.titik} />
              ) : null}
            </Tap>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  // Ukurannya sengaja seret. Grid ini bukan layar kalender — dia cuma satu
  // bagian dari borang, dan waktu setinggi 44pt per baris dia makan separuh
  // layar sendirian. 36pt masih di atas ambang sentuh yang nyaman karena
  // selnya rapat dan nggak ada yang di sebelahnya bisa salah kepencet.
  nav: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: S.sm },
  bulan: { fontFamily: FONT.extrabold, fontSize: TEKS.besar, color: '#3a3f45' },
  panah: { padding: S.xs },
  panahBalik: { padding: S.xs, transform: [{ rotate: '180deg' }] },

  weekdayRow: { flexDirection: 'row', marginBottom: 4 },
  weekday: { flex: 1, textAlign: 'center', fontFamily: FONT.semibold, fontSize: TEKS.mikro, color: INK.muted },
  // rowGap 8, bukan 2: lencana angka nempel di BAWAH gelembung, jadi jarak
  // antarbaris yang terlalu rapat bikin lencana baris atas keliatan nabrak
  // tanggal baris bawahnya.
  grid: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 8 },
  sel: { width: `${100 / 7}%`, height: 38, alignItems: 'center', justifyContent: 'center', gap: 3 },
  /** Cukup buat gelembung (27) + jarak (3) + lencana (13) tanpa kepotong. */
  selLencana: { height: 43 },

  bubble: { width: 27, height: 27, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  /**
   * Pita rentang di belakang gelembung. Tingginya = gelembung, dan dipatok ke
   * atas sel: grid rentang dipakai tanpa lencana, jadi gelembungnya selalu di
   * tengah sel 38pt — (38 - 27) / 2.
   */
  pita: { position: 'absolute', top: 5.5, height: 27, left: 0, right: 0, backgroundColor: '#e1edfa' },
  pitaAwal: { left: '50%' },
  pitaAkhir: { right: '50%' },
  bubbleOn: { backgroundColor: BLUE, boxShadow: '0 6px 14px -4px rgba(59,142,224,.6)' },
  /** Hari ini yang TIDAK kepilih: cuma dilingkari, biar nggak rebutan perhatian. */
  bubbleToday: { borderWidth: 1.5, borderColor: BLUE },
  angka: { fontFamily: FONT.semibold, fontSize: TEKS.kecil, color: '#2b3440' },
  angkaOn: { fontFamily: FONT.extrabold, color: '#fff' },
  angkaToday: { fontFamily: FONT.extrabold, color: BLUE },
  angkaRedup: { color: '#c4c9d0' },
  angkaLuar: { color: INK.muted },

  pill: { minWidth: 17, paddingHorizontal: 3, height: 15, borderRadius: 7, backgroundColor: '#e7f0fa', alignItems: 'center', justifyContent: 'center' },
  // 11, sama kayak lencana lain. Lencana angka satu-satunya teks yang boleh
  // di bawah 12: kotaknya nyempil di sel tanggal 38pt.
  pillText: { fontFamily: FONT.bold, fontSize: TEKS.mikro, color: WARNA.aksen },
  /** Kembarannya ada di CalendarScreen (`countPillKelar`) — lihat catatan di
   *  sana soal kenapa dua grid ini dipisah. Warnanya harus sama. */
  pillKelar: { backgroundColor: '#dcf3e4' },
  pillTextKelar: { color: WARNA.sukses },
  /** Penjaga tinggi baris: tanpa ini sel tanpa lencana jadi lebih pendek. */
  titik: { height: 13 },
});

/** Tumpukan warna buat `gelap`. Cuma yang gagal kebaca di latar gelap. */
const gelapStyles = StyleSheet.create({
  bulan: { color: '#fff' },
  weekday: { color: 'rgba(255,255,255,.7)' },
  angka: { color: 'rgba(255,255,255,.92)' },
  angkaRedup: { color: 'rgba(255,255,255,.3)' },
  angkaLuar: { color: 'rgba(255,255,255,.62)' },
});
