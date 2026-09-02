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
  minIso,
}: {
  /** 'YYYY-MM-DD' yang lagi kepilih. */
  selected: string;
  onPick: (iso: string) => void;
  /** Berapa script per tanggal. Kosong = nggak usah nampilin lencana. */
  counts?: Record<string, number>;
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

  return (
    <View>
      <View style={styles.nav}>
        <Tap hitSlop={12} onPress={() => geser(-1)} style={styles.panah}>
          <StrokeIcon name="back" size={19} color="#5a6b7a" />
        </Tap>
        <Text style={styles.bulan}>{monthLabel(cursor.year, cursor.month)}</Text>
        <Tap hitSlop={12} onPress={() => geser(1)} style={styles.panahBalik}>
          <StrokeIcon name="back" size={19} color="#5a6b7a" />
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
          return (
            <Tap
              key={iso}
              style={styles.sel}
              disabled={mati}
              onPress={() => onPick(iso)}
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
                <View style={styles.pill}>
                  <Text style={styles.pillText}>{n}</Text>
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
  nav: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: S.md },
  bulan: { fontFamily: FONT.extrabold, fontSize: 17, color: '#3a3f45' },
  panah: { padding: S.xs },
  panahBalik: { padding: S.xs, transform: [{ rotate: '180deg' }] },

  weekdayRow: { flexDirection: 'row', marginBottom: 6 },
  weekday: { flex: 1, textAlign: 'center', fontFamily: FONT.semibold, fontSize: 13, color: '#79828d' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 4 },
  sel: { width: `${100 / 7}%`, height: 44, alignItems: 'center', justifyContent: 'center', gap: 3 },

  bubble: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  bubbleOn: { backgroundColor: BLUE, boxShadow: '0 6px 14px -4px rgba(59,142,224,.6)' },
  /** Hari ini yang TIDAK kepilih: cuma dilingkari, biar nggak rebutan perhatian. */
  bubbleToday: { borderWidth: 1.5, borderColor: BLUE },
  angka: { fontFamily: FONT.semibold, fontSize: 16, color: '#2b3440' },
  angkaOn: { fontFamily: FONT.extrabold, color: '#fff' },
  angkaToday: { fontFamily: FONT.extrabold, color: BLUE },
  angkaRedup: { color: '#c4c9d0' },

  pill: { minWidth: 16, paddingHorizontal: 4, height: 15, borderRadius: 8, backgroundColor: '#e7f0fa', alignItems: 'center', justifyContent: 'center' },
  pillText: { fontFamily: FONT.bold, fontSize: 10, color: '#2f88e0' },
  /** Penjaga tinggi baris: tanpa ini sel tanpa lencana jadi lebih pendek. */
  titik: { height: 15 },
});
