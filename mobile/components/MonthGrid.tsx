/**
 * Grid tanggal sebulan + tombol ganti bulan.
 *
 * Satu komponen buat DUA layar: Kalender (buka hari / pindahin jadwal script)
 * dan Buat Script (pilih tanggal syuting). Dulu grid-nya cuma ada di Kalender;
 * begitu layar Buat Script butuh yang sama, nyalinnya bakal bikin dua tempat
 * yang harus diubah barengan tiap kali gaya tanggalnya disetel.
 */
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import Tap from './Tap';
import { StrokeIcon } from './icons';
import { monthGrid, monthLabel, todayISO, toISO, WEEKDAYS } from '../lib/date';
import { BLUE, FONT, S } from '../theme';

export default function MonthGrid({
  selected,
  onPick,
  counts,
  selesai,
  minIso,
}: {
  /** 'YYYY-MM-DD' yang lagi kepilih. */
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
}) {
  const today = todayISO();
  // Bulan yang lagi dilihat ikut tanggal terpilih waktu pertama dibuka; habis
  // itu jalan sendiri, biar bisa ngintip bulan lain tanpa mindahin pilihan.
  const [cursor, setCursor] = useState(() => {
    const [y, m] = selected.split('-').map(Number);
    return { year: y, month: m - 1 };
  });

  const geser = (n: number) => {
    const d = new Date(cursor.year, cursor.month + n, 1);
    setCursor({ year: d.getFullYear(), month: d.getMonth() });
  };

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

  return (
    <View>
      <View style={styles.nav}>
        <Tap hitSlop={12} onPress={() => geser(-1)} style={styles.panah}>
          <StrokeIcon name="back" size={17} color="#5a6b7a" />
        </Tap>
        <Text style={styles.bulan}>{monthLabel(cursor.year, cursor.month)}</Text>
        <Tap hitSlop={12} onPress={() => geser(1)} style={styles.panahBalik}>
          <StrokeIcon name="back" size={17} color="#5a6b7a" />
        </Tap>
      </View>

      <View style={styles.weekdayRow}>
        {WEEKDAYS.map((w) => (
          <Text key={w} style={styles.weekday}>
            {w}
          </Text>
        ))}
      </View>

      <View style={styles.grid}>
        {monthGrid(cursor.year, cursor.month).map((d) => {
          const iso = toISO(d);
          const luar = d.getMonth() !== cursor.month;
          const isToday = iso === today;
          const sel = iso === selected;
          const mati = !!minIso && iso < minIso;
          const n = counts?.[iso] ?? 0;
          // Hijau = semua script tanggal ini udah direkam. Angkanya tetep TOTAL,
          // bukan sisa: "2 script" itu fakta tanggalnya, dan warnanya yang
          // ngasih tau statusnya. Satu bahasa warna buat semua kalender di app.
          const kelar = n > 0 && (selesai?.[iso] ?? 0) >= n;
          return (
            <Tap
              key={iso}
              style={styles.sel}
              disabled={mati}
              onPress={() => pilih(iso, d)}
            >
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
                    sel && styles.angkaOn,
                    !sel && isToday && styles.angkaToday,
                    !sel && (luar || mati) && styles.angkaRedup,
                  ]}
                >
                  {d.getDate()}
                </Text>
              </View>
              {n ? (
                <View style={[styles.pill, kelar && styles.pillKelar]}>
                  <Text style={[styles.pillText, kelar && styles.pillTextKelar]}>{n}</Text>
                </View>
              ) : (
                <View style={styles.titik} />
              )}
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
  bulan: { fontFamily: FONT.extrabold, fontSize: 15.5, color: '#3a3f45' },
  panah: { padding: S.xs },
  panahBalik: { padding: S.xs, transform: [{ rotate: '180deg' }] },

  weekdayRow: { flexDirection: 'row', marginBottom: 4 },
  weekday: { flex: 1, textAlign: 'center', fontFamily: FONT.semibold, fontSize: 11.5, color: '#79828d' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 2 },
  sel: { width: `${100 / 7}%`, height: 36, alignItems: 'center', justifyContent: 'center', gap: 2 },

  bubble: { width: 27, height: 27, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  bubbleOn: { backgroundColor: BLUE, boxShadow: '0 6px 14px -4px rgba(59,142,224,.6)' },
  /** Hari ini yang TIDAK kepilih: cuma dilingkari, biar nggak rebutan perhatian. */
  bubbleToday: { borderWidth: 1.5, borderColor: BLUE },
  angka: { fontFamily: FONT.semibold, fontSize: 14, color: '#2b3440' },
  angkaOn: { fontFamily: FONT.extrabold, color: '#fff' },
  angkaToday: { fontFamily: FONT.extrabold, color: BLUE },
  angkaRedup: { color: '#c4c9d0' },

  pill: { minWidth: 14, paddingHorizontal: 3, height: 13, borderRadius: 7, backgroundColor: '#e7f0fa', alignItems: 'center', justifyContent: 'center' },
  pillText: { fontFamily: FONT.bold, fontSize: 9, color: '#2f88e0' },
  /** Kembarannya ada di CalendarScreen (`countPillKelar`) — lihat catatan di
   *  sana soal kenapa dua grid ini dipisah. Warnanya harus sama. */
  pillKelar: { backgroundColor: '#dcf3e4' },
  pillTextKelar: { color: '#2b9257' },
  /** Penjaga tinggi baris: tanpa ini sel tanpa lencana jadi lebih pendek. */
  titik: { height: 13 },
});
