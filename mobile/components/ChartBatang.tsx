/**
 * Chart batang berpasangan: script dibuat vs video direkam, per hari / minggu /
 * bulan.
 *
 * Digambar sendiri pakai react-native-svg (udah kepasang buat ikon), bukan
 * library chart: datanya paling 15 pasang batang, dan library bawa gaya &
 * dependensinya sendiri yang mesti dilawan biar sesuai sama app.
 *
 * Aturan gambarnya ngikut skill dataviz:
 * - batang maksimal 24pt, ujung atas membulat 4pt, rata di garis dasar
 * - jarak 2pt sewarna permukaan di antara dua batang sepasang, bukan garis tepi
 * - garis bantu tipis polos (bukan putus-putus), sumbu-Y angka bulat
 * - teks pakai warna tinta, bukan warna seri — identitas seri dari kotak warna
 *   di sebelahnya (legenda)
 * - nggak ada angka di tiap batang; angka persisnya di tabel rincian & bacaan
 *   batang yang diketuk
 *
 * Semua teks digambar pakai <Text> RN di atas SVG, bukan <SvgText>: font
 * Plus Jakarta yang dimuat expo-font nggak dijamin kebaca di dalam SVG, dan
 * <Text> RN ikut aturan ukuran huruf sistem.
 */
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { G, Line, Path, Rect } from 'react-native-svg';

import { skalaY, type Ember } from '../lib/dashboard';
import { FONT, TEKS, INK } from '../theme';

/**
 * Warna seri. Diuji pakai validator dataviz di atas putih: lolos pita terang,
 * batas kroma, beda buta warna (ΔE 24), dan kontras 3:1 ke permukaan.
 * Cuma lolos di permukaan PUTIH — oren ini jatuh ke 2.2:1 di biru muda, makanya
 * kartu chart-nya putih.
 */
export const WARNA_SERI = { dibuat: '#2077d0', direkam: '#eb6834' } as const;

/** Lebar kolom angka sumbu-Y di kiri. */
const SUMBU_Y = 24;
/** Ruang di atas garis bantu teratas, biar angkanya nggak kepotong. */
const PAD_ATAS = 8;
/** Pita label di bawah garis dasar. */
const PITA_X = 22;
/** Jarak sewarna permukaan di antara dua batang sepasang. */
const CELAH = 2;
const BATANG_MAKS = 24;
const GRID = '#eceff3';
const DASAR = '#d3d9e1';
/** Perkiraan lebar satu huruf label (11pt), buat nentuin label mana yang muat. */
const LEBAR_HURUF = 7;

/** Persegi panjang dengan dua sudut ATAS membulat; bawahnya siku, nempel di dasar. */
function batangPath(x: number, y: number, w: number, h: number) {
  const r = Math.min(4, w / 2, h);
  return `M${x} ${y + h}V${y + r}A${r} ${r} 0 0 1 ${x + r} ${y}H${x + w - r}A${r} ${r} 0 0 1 ${x + w} ${y + r}V${y + h}Z`;
}

export const tinggiChart = (tinggiPlot: number) => PAD_ATAS + tinggiPlot + PITA_X;

export default function ChartBatang({
  ember,
  tinggi,
  pilih = null,
  onPilih,
  kosong,
}: {
  ember: Ember[];
  /** Tinggi area batang saja. Tinggi total = tinggiChart(tinggi). */
  tinggi: number;
  /** Indeks batang yang lagi diketuk. */
  pilih?: number | null;
  /** Ada = batangnya bisa diketuk. Nggak ada = chart pajangan (kartu Home). */
  onPilih?: (i: number | null) => void;
  /** Teks di tengah kalau semua batang nol. */
  kosong?: string;
}) {
  const [lebar, setLebar] = useState(0);
  const n = ember.length;
  const maks = ember.reduce((m, e) => Math.max(m, e.dibuat, e.direkam), 0);
  const { atas, langkah } = skalaY(maks);

  const plotW = Math.max(0, lebar - SUMBU_Y);
  const slot = n ? plotW / n : 0;
  const batang = Math.min(BATANG_MAKS, Math.max(3, (slot * 0.62 - CELAH) / 2));
  const grup = batang * 2 + CELAH;
  const dasar = PAD_ATAS + tinggi;
  const yDari = (v: number) => PAD_ATAS + tinggi * (1 - v / atas);
  const tinggiBatang = (v: number) => (v > 0 ? Math.max(2, (tinggi * v) / atas) : 0);

  const garis: number[] = [];
  for (let v = 0; v <= atas; v += langkah) garis.push(v);

  // Label yang nggak muat dijarangin: tiap `tiap` batang satu label.
  const hurufTerpanjang = ember.reduce((m, e) => Math.max(m, e.label.length), 1);
  const lebarLabel = hurufTerpanjang * LEBAR_HURUF + 6;
  const tiap = slot > 0 ? Math.max(1, Math.ceil(lebarLabel / slot)) : 1;

  const adaPilih = pilih !== null && pilih >= 0 && pilih < n;
  const total = tinggiChart(tinggi);

  return (
    <View
      style={{ height: total }}
      onLayout={(e) => setLebar(e.nativeEvent.layout.width)}
      // Chart pajangan: kartu di atasnya yang ngasih ringkasannya ke VoiceOver,
      // jadi isinya nggak usah dibaca satu-satu.
      accessibilityElementsHidden={!onPilih}
      importantForAccessibility={onPilih ? 'auto' : 'no-hide-descendants'}
    >
      {lebar > 0 && n > 0 ? (
        <>
          <Svg width={lebar} height={total} style={StyleSheet.absoluteFill}>
            {adaPilih ? (
              <Rect
                x={SUMBU_Y + pilih * slot + 1}
                y={0}
                width={Math.max(0, slot - 2)}
                height={dasar + 4}
                rx={Math.min(8, Math.max(0, slot - 2) / 2)}
                // Isinya sengaja pucat banget: batang oren harus tetap 3:1 di
                // atasnya (#eef4fb cuma 2.9:1). Garis tepinya yang bikin kelihatan.
                fill="#f5f9fe"
                stroke="#d6e4f4"
                strokeWidth={1}
              />
            ) : null}
            {garis.map((v) =>
              v === 0 ? null : (
                <Line
                  key={v}
                  x1={SUMBU_Y}
                  x2={lebar}
                  y1={yDari(v) + 0.5}
                  y2={yDari(v) + 0.5}
                  stroke={GRID}
                  strokeWidth={1}
                />
              ),
            )}
            {ember.map((e, i) => {
              const x = SUMBU_Y + i * slot + (slot - grup) / 2;
              const redup = adaPilih && i !== pilih ? 0.35 : 1;
              const h1 = tinggiBatang(e.dibuat);
              const h2 = tinggiBatang(e.direkam);
              return (
                <G key={e.awal} opacity={redup}>
                  {h1 > 0 ? (
                    <Path d={batangPath(x, dasar - h1, batang, h1)} fill={WARNA_SERI.dibuat} />
                  ) : null}
                  {h2 > 0 ? (
                    <Path d={batangPath(x + batang + CELAH, dasar - h2, batang, h2)} fill={WARNA_SERI.direkam} />
                  ) : null}
                </G>
              );
            })}
            {/* Garis dasar digambar paling akhir: batangnya berdiri DI ATAS garis. */}
            <Line x1={SUMBU_Y} x2={lebar} y1={dasar + 0.5} y2={dasar + 0.5} stroke={DASAR} strokeWidth={1} />
          </Svg>

          {garis.map((v) => (
            <Text
              key={v}
              style={[styles.angkaY, { top: yDari(v) - 8 }]}
              numberOfLines={1}
              maxFontSizeMultiplier={1.2}
            >
              {v}
            </Text>
          ))}

          {ember.map((e, i) => {
            if (i % tiap !== 0) return null;
            const tengah = SUMBU_Y + i * slot + slot / 2;
            const kiri = Math.min(Math.max(0, tengah - lebarLabel / 2), lebar - lebarLabel);
            const aktif = adaPilih ? i === pilih : e.adaHariIni;
            return (
              <Text
                key={e.awal}
                style={[styles.labelX, aktif && styles.labelXAktif, { left: kiri, width: lebarLabel, top: dasar + 5 }]}
                numberOfLines={1}
                maxFontSizeMultiplier={1.2}
              >
                {e.label}
              </Text>
            );
          })}

          {maks === 0 && kosong ? (
            <Text style={[styles.kosong, { top: PAD_ATAS + tinggi / 2 - 10, left: SUMBU_Y }]} numberOfLines={1}>
              {kosong}
            </Text>
          ) : null}

          {onPilih
            ? ember.map((e, i) => (
                <Pressable
                  key={e.awal}
                  style={[styles.sentuh, { left: SUMBU_Y + i * slot, width: slot, height: total }]}
                  onPress={() => onPilih(pilih === i ? null : i)}
                  accessibilityRole="button"
                  accessibilityLabel={`${e.labelPanjang}: ${e.dibuat} script dibuat, ${e.direkam} video direkam`}
                  accessibilityState={{ selected: pilih === i }}
                />
              ))
            : null}
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  angkaY: {
    position: 'absolute',
    left: 0,
    width: SUMBU_Y - 6,
    textAlign: 'right',
    fontFamily: FONT.semibold,
    fontSize: TEKS.mikro,
    lineHeight: 16,
    color: INK.muted,
    fontVariant: ['tabular-nums'],
  },
  labelX: {
    position: 'absolute',
    textAlign: 'center',
    fontFamily: FONT.semibold,
    fontSize: TEKS.mikro,
    lineHeight: 15,
    color: INK.muted,
  },
  /** Hari ini (atau batang yang diketuk): lebih tebal & gelap, bukan cuma beda warna. */
  labelXAktif: { fontFamily: FONT.extrabold, color: INK.title },
  kosong: {
    position: 'absolute',
    right: 0,
    textAlign: 'center',
    fontFamily: FONT.semibold,
    fontSize: TEKS.keterangan,
    lineHeight: 20,
    color: INK.muted,
  },
  sentuh: { position: 'absolute', top: 0 },
});
