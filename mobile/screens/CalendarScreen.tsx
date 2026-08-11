import * as Clipboard from 'expo-clipboard';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useRef, useState } from 'react';
import { ActivityIndicator, Alert, ScrollView, StyleSheet, Text, View, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import BackButton from '../components/BackButton';
import Marquee from '../components/Marquee';
import ScriptSections, { CaptionBox } from '../components/ScriptSections';
import Tap from '../components/Tap';
import TabBar from '../components/TabBar';
import { CheckIcon, CopyIcon, StrokeIcon } from '../components/icons';
import {
  addDays,
  dayName,
  fmtLong,
  fmtShort,
  fromISO,
  monthGrid,
  monthLabel,
  todayISO,
  toISO,
  WEEKDAYS,
  weekOf,
} from '../lib/date';
import { captionPlainText } from '../lib/caption';
import { useFoto } from '../lib/image';
import { kategoriIcon, toneIcon, toneLabel } from '../lib/options';
import {
  asPlainText,
  byDate,
  LANGKAH_UPLOAD,
  countsByDate,
  removeScript,
  updateScript,
  useStore,
  type Script,
} from '../lib/store';
import type { Nav } from '../navigation';
import {
  BLUE,
  CARD_GRAD as GRAD,
  DIAG,
  DIAG135,
  FONT,
  GUTTER,
  INK,
  RADIUS,
  S,
  tabBarClearance,
  TAP,
  VERT,
} from '../theme';

const CARD_GRAD = GRAD;

/**
 * Seberapa jauh sheet naik menutupi banner. Dinaikin dari 26: dengan overlap
 * setipis itu, tepi bawah maskot berhenti di udara di atas latar sewarna, jadi
 * dia kelihatan "ngambang" dan badannya kayak kepotong separo. Sekarang bagian
 * bawahnya beneran keselip di balik kartu jadwalnya.
 */
const SHEET_OVERLAP = 44;

/** Tinggi banner di bawah status bar. Dinaikin dari 252 buat maskot yang lebih gede. */
const BANNER = 272;
/**
 * Ruang cadangan di ATAS banner buat ditarik-mentok. Diisi gradien + watermark
 * yang sama, bukan tambalan warna polos — tambalan bikin tulisannya putus.
 */
const ATAS = 260;
/** Warna dasar banner, tempat maskot berdiri. */
const BANNER_ALAS = '#dfe9f4';

/**
 * Tinggi kotak maskot. Aset 3:4 + contentFit "contain" = TINGGI yang nentuin
 * skalanya; lebarnya cuma ruang gerak, nggak ngefek ke ukuran gambarnya.
 */
const MASKOT_H = 316;
/**
 * Ekor bayangan di bawah aset — diukur dari filenya, bukan dikira-kira:
 * 142 dari 420 px (33,8%) paling bawah isinya alpha < 128, alias bayangan
 * lembut yang nggak kebaca di atas banner.
 *
 * Ini biang "maskotnya ngambang" yang sebenernya. `bottom` selama ini dipatok
 * ke tepi ASET, padahal badan solidnya udah berhenti 34% lebih tinggi — jadi
 * yang keselip di balik kartu itu bayangannya doang, badannya berhenti di udara.
 */
const MASKOT_EKOR = MASKOT_H * (142 / 420);
/** Seberapa dalam badan solidnya nyelip di balik kartu jadwal. */
const MASKOT_TENGGELAM = 12;
/**
 * Turunin sampai badan SOLID-nya nembus tepi kartu:
 *   tepi bawah kotak  = tepi bawah banner + MASKOT_BOTTOM
 *   badan solid ada   = MASKOT_EKOR di atas tepi bawah kotak
 *   tepi atas kartu   = SHEET_OVERLAP di atas tepi bawah banner
 * Disamain, ketemu angkanya. Ubah salah satu dari tiga konstanta di atas dan
 * ini ikut nyesuaiin sendiri.
 */
const MASKOT_BOTTOM = -(MASKOT_EKOR - SHEET_OVERLAP + MASKOT_TENGGELAM);

/**
 * Kartu detail sengaja BUKAN biru semua (lihat catatan desain): kepalanya kartu
 * berwarna, isinya kartu putih. Warna kepalanya ngikutin kategori produknya biar
 * dua script beda kategori nggak kelihatan kembar.
 */
const WARNA_KATEGORI: Record<string, { atas: readonly [string, string]; aksen: string }> = {
  Skincare: { atas: ['#7ad0c4', '#3fae9f'], aksen: '#2f9184' },
  Fashion: { atas: ['#6fb0f0', '#3a83d8'], aksen: '#2f76c9' },
  'F&B': { atas: ['#f5b45f', '#e28f2c'], aksen: '#c9791d' },
  Gadget: { atas: ['#9d9bf0', '#6a68d8'], aksen: '#5b59c9' },
  Home: { atas: ['#f09a9a', '#d96a6a'], aksen: '#c45757' },
};

const warnaKategori = (k: string) => WARNA_KATEGORI[k] ?? WARNA_KATEGORI.Fashion;

/** Kartu yang datar atau ber-gradient, tergantung terpilih atau nggak. */
function Surface({
  colors,
  style,
  children,
}: {
  colors?: readonly [string, string];
  style?: ViewStyle | ViewStyle[];
  children: React.ReactNode;
}) {
  return colors ? (
    <LinearGradient {...DIAG135} colors={colors} style={style}>
      {children}
    </LinearGradient>
  ) : (
    <View style={style}>{children}</View>
  );
}

export default function CalendarScreen({ nav }: { nav: Nav }) {
  const insets = useSafeAreaInsets();
  const { scripts } = useStore();
  const today = todayISO();

  const [selected, setSelected] = useState(nav.params.date ?? today);
  const [view, setView] = useState<'month' | 'day' | 'detail'>(
    nav.params.scriptId ? 'detail' : nav.params.date ? 'day' : 'month',
  );
  const [activeId, setActiveId] = useState<string | null>(nav.params.scriptId ?? null);
  const [cursor, setCursor] = useState(() => {
    const d = fromISO(nav.params.date ?? today);
    return { year: d.getFullYear(), month: d.getMonth() };
  });

  /** Mode edit isi script di layar detail. */
  const [edit, setEdit] = useState(false);
  const [captionCopied, setCaptionCopied] = useState(false);

  const counts = countsByDate(scripts);
  const hariIni = byDate(scripts, selected);
  const active = hariIni.find((s) => s.id === activeId) ?? hariIni[0] ?? null;
  const warna = warnaKategori(active?.kategori ?? '');
  const fotoAktif = useFoto(active?.fotoId);

  const goBack = () => {
    // Keluar dari detail = keluar dari mode edit. Kalau nggak, script berikutnya
    // yang dibuka langsung ke-buka dalam keadaan bisa diketik.
    if (view === 'detail') {
      setEdit(false);
      setCaptionCopied(false);
      setView('day');
    } else if (view === 'day') setView('month');
    else if (nav.canBack) nav.back();
    else nav.select('home');
  };

  const openDay = (iso: string) => {
    setSelected(iso);
    setActiveId(null);
    setEdit(false);
    setCaptionCopied(false);
    setView('day');
  };

  const geserBulan = (n: number) => {
    const d = new Date(cursor.year, cursor.month + n, 1);
    setCursor({ year: d.getFullYear(), month: d.getMonth() });
  };

  const hapus = (s: Script) =>
    Alert.alert('Hapus script?', `"${s.premis}" bakal ilang dari jadwal.`, [
      { text: 'Batal', style: 'cancel' },
      {
        text: 'Hapus',
        style: 'destructive',
        onPress: () => {
          removeScript(s.id);
          setActiveId(null);
          setView('day');
        },
      },
    ]);

  // Agenda minggu ini: tanggal yang punya script, sama daftar produknya.
  const agenda = weekOf(new Date())
    .map((d) => ({ d, iso: toISO(d), items: byDate(scripts, toISO(d)) }))
    .filter((a) => a.items.length);

  return (
    <View style={styles.screen}>
      <ScrollView
        // flexGrow bikin sheet ngisi sisa layar pas isinya pendek; tanpa ini
        // ada pita warna latar di bawah sheet yang kebaca kayak kepotong.
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
      >
        {/* Header banner. Diterusin ATAS px ke atas lewat margin negatif, sama
            kayak layar Buat Script: gradien + watermark ikut ngisi ruang
            tarik-mentok, jadi "Jangan lupa Shooting"-nya nggak putus di ujung. */}
        <LinearGradient
          {...VERT}
          colors={['#eaf1f8', '#eaf1f8', BANNER_ALAS]}
          locations={[0, ATAS / (ATAS + BANNER + insets.top), 1]}
          style={[styles.header, { height: ATAS + BANNER + insets.top, marginTop: -ATAS }]}
        >
          <Marquee phrase="Jangan lupa Shooting" rows={17} angle={-20} speed={26} style={styles.watermark} />
          {/* Scrim: teksnya dipudarin ke arah sheet, biar maskot punya alas
              bersih dan banner nggak nabrak sheet dengan garis keras. */}
          <LinearGradient
            {...VERT}
            colors={['rgba(223,233,244,0)', 'rgba(223,233,244,0.72)', BANNER_ALAS]}
            locations={[0, 0.55, 1]}
            style={styles.scrim}
          />
          <Image
            source={require('../assets/mascots/cal-mascot.webp')}
            style={[styles.mascot, { bottom: MASKOT_BOTTOM }]}
            contentFit="contain"
            contentPosition="bottom"
          />
          <BackButton onPress={goBack} top={ATAS + insets.top + S.sm} />
        </LinearGradient>

        {/* Sheet */}
        <View style={[styles.sheet, { paddingBottom: tabBarClearance(insets.bottom) }]}>
          <Text style={styles.sheetTitle}>Your Schedule</Text>
          <Text style={styles.sheetSub}>Today, {fmtLong(new Date())}</Text>

          {view === 'month' ? (
            <>
              <View style={styles.panel}>
                <View style={styles.monthNav}>
                  <Tap hitSlop={12} onPress={() => geserBulan(-1)} style={styles.monthArrow}>
                    <StrokeIcon name="back" size={20} color="#5a6b7a" />
                  </Tap>
                  <Text style={styles.monthLabel}>{monthLabel(cursor.year, cursor.month)}</Text>
                  <Tap hitSlop={12} onPress={() => geserBulan(1)} style={styles.monthArrowFlip}>
                    <StrokeIcon name="back" size={20} color="#5a6b7a" />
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
                    const n = counts[iso] ?? 0;
                    return (
                      <Tap key={iso} style={styles.gridCell} onPress={() => openDay(iso)}>
                        <View style={[styles.dateBubble, isToday && styles.dateBubbleOn]}>
                          <Text
                            style={[
                              styles.dateText,
                              isToday && styles.dateTextOn,
                              !isToday && luar && styles.dateTextMuted,
                            ]}
                          >
                            {d.getDate()}
                          </Text>
                        </View>
                        {n ? (
                          <View style={styles.countPill}>
                            <Text style={styles.countText}>{n}</Text>
                          </View>
                        ) : (
                          <View style={styles.dateDot} />
                        )}
                      </Tap>
                    );
                  })}
                </View>
              </View>

              <Text style={styles.agendaHead}>This Week’s Agenda</Text>
              {agenda.length ? (
                agenda.map((a) => (
                  <Tap key={a.iso} onPress={() => openDay(a.iso)}>
                    <Surface colors={CARD_GRAD} style={styles.agendaCard}>
                      <View style={styles.rowBetween}>
                        <Text style={styles.agendaDay}>{dayName(a.d)}</Text>
                        <Text style={styles.agendaDate}>{fmtShort(a.d)}</Text>
                      </View>
                      <Text style={styles.agendaItems}>
                        {[...new Set(a.items.map((s) => s.produk))].join(', ')}
                      </Text>
                    </Surface>
                  </Tap>
                ))
              ) : (
                <Text style={styles.empty}>
                  Minggu ini belum ada jadwal. Bikin script dulu, nanti muncul di sini.
                </Text>
              )}
              <View style={styles.actionRow}>
                <Tap onPress={() => nav.push('create', { date: selected })}>
                  <LinearGradient {...DIAG135} colors={['#5cb0f4', '#2b83de']} style={styles.addBtnWide}>
                    <Text style={styles.addWideText}>+  Script baru</Text>
                  </LinearGradient>
                </Tap>
              </View>
            </>
          ) : null}

          {view === 'day' ? (
            <View style={styles.panelDay}>
              <View style={styles.stripRow}>
                {weekOf(fromISO(selected)).map((d, i) => {
                  const iso = toISO(d);
                  const sel = iso === selected;
                  const isToday = iso === today;
                  return (
                    <Tap
                      key={iso}
                      style={styles.stripCell}
                      onPress={() => {
                        setSelected(iso);
                        setActiveId(null);
                      }}
                    >
                      <Text style={styles.weekday}>{WEEKDAYS[i]}</Text>
                      <View style={[styles.stripBubble, sel && styles.stripBubbleOn]}>
                        <Text
                          style={[styles.stripText, sel && styles.dateTextOn, !sel && isToday && styles.stripTextToday]}
                        >
                          {d.getDate()}
                        </Text>
                      </View>
                      <View style={[styles.stripDot, (counts[iso] ?? 0) > 0 && styles.dateDotOn]} />
                    </Tap>
                  );
                })}
              </View>

              {hariIni.length ? (
                <View style={styles.timeline}>
                  {hariIni.map((it, i) => {
                    const isActive = active?.id === it.id;
                    const last = i === hariIni.length - 1;
                    return (
                      <View key={it.id} style={styles.timelineRow}>
                        <View style={styles.rail}>
                          <View
                            style={[
                              styles.railLine,
                              { top: i === 0 ? 30 : 0 },
                              last ? { height: 30 } : { bottom: 0 },
                            ]}
                          />
                          <View style={isActive ? styles.nodeOn : styles.node} />
                        </View>
                        <Tap
                          style={styles.timelineCardWrap}
                          onPress={() => {
                            setEdit(false);
                            setCaptionCopied(false);
                            if (isActive) setView('detail');
                            else setActiveId(it.id);
                          }}
                        >
                          <Surface
                            colors={isActive ? CARD_GRAD : undefined}
                            style={[
                              styles.timelineCard,
                              isActive ? styles.timelineCardOn : styles.timelineCardOff,
                            ]}
                          >
                            <View style={styles.rowBetween}>
                              <Text style={[styles.tlTitle, isActive && styles.tlTitleOn]} numberOfLines={1}>
                                {it.produk}
                              </Text>
                              {it.shot ? (
                                <View style={[styles.shotTag, isActive && styles.shotTagOn]}>
                                  <CheckIcon size={12} color={isActive ? '#fff' : '#2f9e6b'} />
                                  <Text style={[styles.shotText, isActive && styles.shotTextOn]}>Direkam</Text>
                                </View>
                              ) : null}
                            </View>
                            <Text style={[styles.tlMeta, isActive && styles.tlMetaOn]}>
                              Durasi : {it.durasi} detik - tone : {toneLabel(it.tone)}
                            </Text>
                            {isActive ? (
                              <>
                                <Text style={styles.tlHookLabel}>Hook</Text>
                                <Text style={styles.tlHook}>{it.hook}</Text>
                              </>
                            ) : null}
                          </Surface>
                        </Tap>
                      </View>
                    );
                  })}
                </View>
              ) : (
                <Text style={styles.empty}>Nggak ada shooting di {fmtLong(fromISO(selected))}.</Text>
              )}

              <View style={styles.actionRow}>
                <Tap
                  style={[
                    styles.recordBtn,
                    active?.shot && styles.recordBtnDone,
                    !active && styles.recordBtnOff,
                  ]}
                  disabled={!active}
                  onPress={() => active && nav.push('record', { scriptId: active.id })}
                >
                  <Text style={[styles.recordText, active?.shot && styles.recordTextDone]}>
                    {active?.shot ? '✓ Rekam ulang' : 'Record'}
                  </Text>
                </Tap>
                <Tap onPress={() => nav.push('create', { date: selected })}>
                  <LinearGradient {...DIAG135} colors={['#5cb0f4', '#2b83de']} style={styles.addBtn}>
                    <Text style={styles.addText}>+</Text>
                  </LinearGradient>
                </Tap>
              </View>
            </View>
          ) : null}

          {view === 'detail' && active ? (
            <View style={styles.detail}>
              <LinearGradient {...DIAG} colors={warna.atas} style={styles.detailHead}>
                <Text style={styles.detailTitle}>{active.produk}</Text>
                <Text style={styles.detailPremis}>{active.premis}</Text>
                {active.sasaran ? (
                  <Text style={styles.detailSasaran}>buat {active.sasaran}</Text>
                ) : null}

                {/* Foto produk + fakta-fakta, sejajar kayak di desain. Tanpa
                    foto, faktanya ngambil lebar penuh biar nggak ada lubang. */}
                <View style={styles.detailTop}>
                  {fotoAktif ? (
                    <Image source={{ uri: fotoAktif }} style={styles.detailFoto} contentFit="cover" />
                  ) : null}
                  {/* Tanpa numberOfLines: chip-nya melebar ngikutin isinya, jadi
                      "Storytelling" nggak pernah kepotong jadi "Storytelli…". */}
                  <View style={[styles.detailFacts, !fotoAktif && styles.detailFactsWide]}>
                    <View style={styles.fact}>
                      <StrokeIcon name={kategoriIcon(active.kategori)} size={18} color="#2b3440" />
                      <Text style={styles.factText}>{active.kategori}</Text>
                    </View>
                    <View style={styles.fact}>
                      <StrokeIcon name={toneIcon(active.tone)} size={18} color="#2b3440" />
                      <Text style={styles.factText}>{toneLabel(active.tone)}</Text>
                    </View>
                    <View style={styles.fact}>
                      <StrokeIcon name="clock" size={18} color="#2b3440" />
                      <Text style={[styles.factDuration, { color: warna.aksen }]}>{active.durasi}s</Text>
                    </View>
                  </View>
                </View>
                <Text style={styles.detailDate}>{fmtLong(fromISO(active.date))}</Text>
              </LinearGradient>

              {/* Isi script di kartu putih: kontrasnya jauh lebih enak dibaca
                  daripada teks putih di atas biru, dan pas mode edit kotak
                  isiannya kelihatan. */}
              <View style={styles.detailScript}>
                <View style={styles.detailScriptHead}>
                  <Text style={styles.detailScriptTitle}>Isi script</Text>
                  <Tap
                    style={[styles.editBtn, edit && { backgroundColor: warna.aksen, borderColor: warna.aksen }]}
                    onPress={() => setEdit((v) => !v)}
                  >
                    <StrokeIcon name="pencil" size={15} color={edit ? '#fff' : warna.aksen} />
                    <Text style={[styles.editText, { color: edit ? '#fff' : warna.aksen }]}>
                      {edit ? 'Selesai' : 'Edit'}
                    </Text>
                  </Tap>
                </View>
                <ScriptSections
                  script={active}
                  edit={edit}
                  onChange={(field, value) => updateScript(active.id, { [field]: value })}
                  labelStyle={[styles.detailSecLabel, { color: warna.aksen }]}
                  bodyStyle={styles.detailSecBody}
                  inputStyle={styles.detailSecInput}
                  visualStyle={styles.detailVisual}
                  gap={16}
                />
              </View>

              {/* Caption & hashtag. Ditaruh di sini karena ini layar yang
                  dibuka user tepat sebelum syuting dan tepat sesudahnya —
                  langkah terakhir sebelum diposting, yang dulu nggak ditemenin. */}
              <View style={styles.caption}>
                <View style={styles.captionHead}>
                  <Text style={styles.captionJudul}>Caption & hashtag</Text>
                  {active.caption ? (
                    <Tap
                      style={styles.captionCopy}
                      onPress={() => {
                        Clipboard.setStringAsync(
                          captionPlainText({ caption: active.caption ?? '', hashtag: active.hashtag ?? [] }),
                        );
                        setCaptionCopied(true);
                      }}
                    >
                      <CopyIcon size={16} color={warna.aksen} />
                      <Text style={[styles.captionCopyText, { color: warna.aksen }]}>
                        {captionCopied ? 'Kesalin' : 'Salin'}
                      </Text>
                    </Tap>
                  ) : null}
                </View>

                {/* Ikut tombol Edit yang sama kayak isi script di atas: caption
                    udah ikut kegenerate, jadi yang dibutuhin itu benerin satu
                    kata, bukan minta model nulis ulang dari nol. */}
                <CaptionBox
                  // Layar detail cuma punya SATU CaptionBox buat semua script.
                  // Tanpa key, pindah script nggak nge-remount dia, dan teks
                  // hashtag yang dipegang mentah di dalemnya masih punya script
                  // sebelumnya — keliatan bener, tapi isinya punya orang lain.
                  key={active.id}
                  caption={active.caption}
                  hashtag={active.hashtag}
                  edit={edit}
                  onCaption={(v) => updateScript(active.id, { caption: v })}
                  onHashtag={(tags) => updateScript(active.id, { hashtag: tags })}
                  labelStyle={[styles.detailSecLabel, { color: warna.aksen }]}
                  bodyStyle={styles.captionIsi}
                  inputStyle={styles.detailSecInput}
                  tagStyle={styles.captionTag}
                  gap={14}
                />
                {!edit && !active.caption?.trim() && !active.hashtag?.length ? (
                  <Text style={styles.captionKosong}>
                    Script ini belum punya caption — pencet Edit di atas buat nulis sendiri.
                  </Text>
                ) : null}
              </View>

              {/* Cuma muncul kalau videonya udah direkam — ini panduan buat
                  menit-menit sesudah upload, bukan sebelum. */}
              {active.shot ? (
                <View style={styles.upload}>
                  <Text style={styles.uploadJudul}>Abis upload</Text>
                  <Text style={styles.uploadSub}>
                    Tiga hal ini yang paling nentuin, dan paling sering kelewat.
                  </Text>
                  {LANGKAH_UPLOAD.map((l) => {
                    const beres = active.postDone?.includes(l.id) ?? false;
                    return (
                      <Tap
                        key={l.id}
                        style={styles.langkah}
                        onPress={() => {
                          const kini = active.postDone ?? [];
                          updateScript(active.id, {
                            postDone: beres ? kini.filter((x) => x !== l.id) : [...kini, l.id],
                          });
                        }}
                      >
                        <View style={[styles.langkahTick, beres && styles.langkahTickOn]}>
                          {beres ? <CheckIcon size={13} color="#fff" /> : null}
                        </View>
                        <View style={styles.langkahIsi}>
                          <Text style={[styles.langkahJudul, beres && styles.langkahJudulOn]}>
                            {l.judul}
                          </Text>
                          <Text style={styles.langkahTeks}>{l.isi}</Text>
                        </View>
                      </Tap>
                    );
                  })}
                </View>
              ) : null}

              <View style={styles.detailTools}>
                <Tap style={styles.toolBtn} onPress={() => Clipboard.setStringAsync(asPlainText(active))}>
                  <CopyIcon size={17} color={warna.aksen} />
                  <Text style={[styles.toolText, { color: warna.aksen }]}>Copy</Text>
                </Tap>
                <Tap
                  style={styles.toolBtn}
                  onPress={() => {
                    // Ikut pindah ke tanggal barunya, kalau nggak script-nya
                    // ilang dari daftar hari yang lagi dibuka.
                    const besok = toISO(addDays(fromISO(active.date), 1));
                    updateScript(active.id, { date: besok });
                    setSelected(besok);
                    setActiveId(active.id);
                  }}
                >
                  <StrokeIcon name="clock" size={17} color={warna.aksen} strokeWidth={2} />
                  <Text style={[styles.toolText, { color: warna.aksen }]}>Geser +1 hari</Text>
                </Tap>
                {/* Buat yang syutingnya di app lain — Quest baca flag ini. */}
                <Tap style={styles.toolBtn} onPress={() => updateScript(active.id, { shot: !active.shot })}>
                  <CheckIcon size={16} color={active.shot ? '#8a97a5' : '#2f9e6b'} />
                  <Text style={[styles.toolText, { color: active.shot ? '#8a97a5' : '#2f9e6b' }]}>
                    {active.shot ? 'Batal tandai' : 'Tandai selesai'}
                  </Text>
                </Tap>
                <Tap style={styles.toolBtn} onPress={() => hapus(active)}>
                  <StrokeIcon name="trash" size={17} color="#d4674f" strokeWidth={2} />
                  <Text style={[styles.toolText, { color: '#d4674f' }]}>Hapus</Text>
                </Tap>
              </View>

              <View style={styles.actionRow}>
                <Tap
                  style={[styles.recordBtn, active.shot && styles.recordBtnDone]}
                  onPress={() => nav.push('record', { scriptId: active.id })}
                >
                  <Text style={[styles.recordText, active.shot && styles.recordTextDone]}>
                    {active.shot ? '✓ Rekam ulang' : 'Record'}
                  </Text>
                </Tap>
                <Tap onPress={() => nav.push('create', { date: active.date })}>
                  <LinearGradient {...DIAG135} colors={warna.atas} style={styles.addBtn}>
                    <Text style={styles.addText}>+</Text>
                  </LinearGradient>
                </Tap>
              </View>
            </View>
          ) : null}

          {view === 'detail' && !active ? (
            <Text style={styles.empty}>Script-nya udah nggak ada. Tekan back buat balik ke jadwal.</Text>
          ) : null}
        </View>
      </ScrollView>

      <TabBar active="calendar" onSelect={nav.select} />
    </View>
  );
}

const styles = StyleSheet.create({
  // Warna layar = warna sheet, biar bounce BAWAH nyambung. Bounce ATAS udah
  // dipegang bannernya sendiri (lihat marginTop negatif di header).
  screen: { flex: 1, backgroundColor: '#f4f6f9' },
  scroll: { flexGrow: 1 },

  header: { overflow: 'hidden' },
  scrim: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 132 },
  // Irama disamain sama watermark SCRIPT (28/52 = 0.54): frasenya lebih panjang
  // jadi hurufnya lebih kecil, tapi perbandingan tinggi-baris-nya sama, dan
  // sudutnya sekarang -20 kayak di sana.
  watermark: {
    fontFamily: FONT.extrabold,
    fontStyle: 'italic',
    fontSize: 22,
    lineHeight: 41,
    letterSpacing: 0.4,
    color: '#9cc4ec',
    opacity: 0.45,
  },
  // contentFit "contain" nggak pernah motong, jadi skalanya diatur lewat TINGGI
  // kotak (aset maskotnya 3:4). Digedein dari 300x272.
  //
  // Aset ini SATU-SATUNYA yang nol padding bawah (badannya mentok tepi aset,
  // diukur dari alphanya) — jadi `bottom` minus di sini langsung nyelipin BADAN
  // ke balik sheet, bukan cuma buang ruang kosong kayak di maskot lain.
  mascot: {
    position: 'absolute',
    alignSelf: 'center',
    width: 348,
    height: MASKOT_H,
  },

  sheet: {
    marginTop: -SHEET_OVERLAP,
    backgroundColor: '#f4f6f9',
    borderTopLeftRadius: RADIUS.sheet,
    borderTopRightRadius: RADIUS.sheet,
    paddingTop: S.xxl,
    paddingHorizontal: GUTTER,
    flexGrow: 1,
    // INI obat "maskotnya ngambang" yang sebenernya. Dulu warna sheet dan dasar
    // banner sama persis (#f4f6f9 vs #eef3f9), jadi tepi atas sheet nggak ada
    // yang kebaca selain bayangan tipis — badan maskot keliatan berhenti di
    // udara, bukan keselip di balik kartu. Sekarang dasar bannernya diturunin
    // ke BANNER_ALAS yang lebih gelap, jadi sheet-nya beneran kebaca sebagai
    // permukaan yang naik di depan maskot. Bayangannya tetep, buat mempertegas.
    boxShadow: '0 -10px 26px -14px rgba(60,90,130,.45)',
  },
  sheetTitle: {
    fontFamily: FONT.extrabold,
    fontSize: 44,
    lineHeight: 46,
    color: '#3a3f45',
    letterSpacing: -1,
    textAlign: 'center',
  },
  sheetSub: { fontFamily: FONT.medium, fontSize: 15, color: '#79828d', textAlign: 'center', marginTop: S.sm },

  panel: {
    backgroundColor: '#fff',
    borderRadius: RADIUS.card,
    paddingTop: 18,
    paddingHorizontal: 18,
    paddingBottom: 20,
    marginTop: 20,
    boxShadow: '0 14px 34px -16px rgba(60,90,130,.28)',
  },
  panelDay: {
    backgroundColor: '#fff',
    borderRadius: RADIUS.card,
    paddingTop: 22,
    paddingHorizontal: 16,
    paddingBottom: 20,
    marginTop: 20,
    boxShadow: '0 14px 34px -16px rgba(60,90,130,.28)',
  },

  monthNav: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 },
  monthLabel: { fontFamily: FONT.extrabold, fontSize: 19, color: '#3a3f45' },
  monthArrow: { width: TAP, height: TAP, alignItems: 'center', justifyContent: 'center' },
  monthArrowFlip: {
    width: TAP,
    height: TAP,
    alignItems: 'center',
    justifyContent: 'center',
    transform: [{ rotate: '180deg' }],
  },

  weekdayRow: { flexDirection: 'row', marginBottom: 6 },
  weekday: { flex: 1, textAlign: 'center', fontFamily: FONT.semibold, fontSize: 13.5, color: '#79828d' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 6 },
  gridCell: { width: `${100 / 7}%`, height: 44, alignItems: 'center', justifyContent: 'center', gap: 3 },
  dateBubble: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  dateBubbleOn: { backgroundColor: BLUE, boxShadow: '0 6px 14px -4px rgba(59,142,224,.6)' },
  dateText: { fontFamily: FONT.semibold, fontSize: 16, color: '#2b3440' },
  dateTextOn: { fontFamily: FONT.extrabold, color: '#fff' },
  dateTextMuted: { color: '#c4c9d0' },
  dateDot: { width: 5, height: 5, borderRadius: 2.5, backgroundColor: 'transparent' },
  dateDotOn: { backgroundColor: BLUE },
  countPill: {
    minWidth: 16,
    height: 15,
    paddingHorizontal: 4,
    borderRadius: 8,
    backgroundColor: '#e3eefb',
    alignItems: 'center',
    justifyContent: 'center',
  },
  countText: { fontFamily: FONT.bold, fontSize: 10, color: '#2f88e0' },

  agendaHead: {
    fontFamily: FONT.extrabold,
    fontSize: 17,
    color: '#3a3f45',
    textAlign: 'center',
    marginTop: 26,
    marginBottom: 14,
  },
  agendaCard: {
    borderRadius: RADIUS.panel,
    paddingHorizontal: 18,
    paddingVertical: 16,
    marginBottom: 14,
    boxShadow: '0 12px 24px -10px rgba(59,142,224,.6)',
  },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  agendaDay: { fontFamily: FONT.extrabold, fontSize: 19, color: '#fff', letterSpacing: -0.2 },
  agendaDate: { fontFamily: FONT.semibold, fontSize: 13, color: 'rgba(255,255,255,.9)' },
  agendaItems: {
    fontFamily: FONT.regular,
    fontStyle: 'italic',
    fontSize: 14,
    lineHeight: 20,
    color: 'rgba(255,255,255,.92)',
    marginTop: 8,
  },

  empty: {
    fontFamily: FONT.medium,
    fontSize: 14,
    lineHeight: 21,
    color: '#79828d',
    textAlign: 'center',
    marginTop: 26,
    marginBottom: 6,
    paddingHorizontal: 20,
  },

  stripRow: { flexDirection: 'row' },
  stripCell: { flex: 1, alignItems: 'center', gap: 8 },
  stripBubble: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  stripBubbleOn: { backgroundColor: BLUE, boxShadow: '0 6px 14px -4px rgba(59,142,224,.6)' },
  stripText: { fontFamily: FONT.semibold, fontSize: 17, color: '#2b3440' },
  stripTextToday: { fontFamily: FONT.extrabold, color: BLUE },
  stripDot: { width: 5, height: 5, borderRadius: 2.5, marginTop: -4, backgroundColor: 'transparent' },

  timeline: { marginTop: 24 },
  timelineRow: { flexDirection: 'row', gap: 14 },
  rail: { width: 18 },
  railLine: { position: 'absolute', left: 8, width: 2, backgroundColor: '#cfe0f2' },
  node: {
    position: 'absolute',
    left: 1.5,
    top: 22.5,
    width: 15,
    height: 15,
    borderRadius: 7.5,
    backgroundColor: '#fff',
    borderWidth: 2.5,
    borderColor: '#a9cef0',
    zIndex: 2,
  },
  nodeOn: {
    position: 'absolute',
    left: 0,
    top: 21,
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: BLUE,
    borderWidth: 4,
    borderColor: '#d3e6f8',
    zIndex: 2,
  },
  timelineCardWrap: { flex: 1, marginBottom: 14 },
  timelineCard: { borderRadius: RADIUS.panel, paddingHorizontal: S.lg + 2, paddingVertical: S.lg },
  // Isiannya nyaris sama sama panel putihnya, jadi sudut membulatnya nggak
  // kebaca dan kartunya keliatan kotak. Garis tepi tipis yang bikin bentuknya
  // kelihatan — bukan radius yang kurang.
  timelineCardOff: {
    backgroundColor: '#f7f9fc',
    borderWidth: 1,
    borderColor: '#e4ebf3',
  },
  timelineCardOn: { boxShadow: '0 14px 28px -10px rgba(59,142,224,.6)' },
  tlTitle: { flexShrink: 1, fontFamily: FONT.extrabold, fontSize: 19, color: '#3a3f45', letterSpacing: -0.2 },
  tlTitleOn: { color: '#fff' },
  shotTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 10,
    backgroundColor: '#e2f4ec',
  },
  shotTagOn: { backgroundColor: 'rgba(255,255,255,.25)' },
  shotText: { fontFamily: FONT.bold, fontSize: 11.5, color: '#2f9e6b' },
  shotTextOn: { color: '#fff' },
  tlMeta: {
    fontFamily: FONT.regular,
    fontStyle: 'italic',
    fontSize: 14,
    lineHeight: 20,
    color: '#8a93a0',
    marginTop: 8,
  },
  tlMetaOn: { color: 'rgba(255,255,255,.92)' },
  tlHookLabel: { fontFamily: FONT.bold, fontSize: 14, color: '#fff', marginTop: 14 },
  tlHook: { fontFamily: FONT.regular, fontSize: 13.5, lineHeight: 20, color: 'rgba(255,255,255,.92)', marginTop: 4 },

  actionRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: S.lg, marginTop: S.lg },
  // recordBtn 24 vs addBtnWide 26 — dua tombol sebaris, radius beda 2px.
  // Dua-duanya emang bentuk pil, jadi dinyatain sebagai pil, bukan angka.
  recordBtn: {
    height: 52,
    paddingHorizontal: S.xxl + 2,
    borderRadius: RADIUS.pill,
    borderWidth: 1.5,
    borderColor: '#cdd5de',
    backgroundColor: '#fff',
    justifyContent: 'center',
  },
  recordBtnDone: { borderColor: '#b6e0cd', backgroundColor: '#eefaf4' },
  recordBtnOff: { opacity: 0.45 },
  recordText: { fontFamily: FONT.bold, fontSize: 16, color: '#4a5560' },
  recordTextDone: { color: '#2f9e6b' },
  addBtn: {
    width: 52,
    height: 52,
    borderRadius: 26,
    alignItems: 'center',
    justifyContent: 'center',
    boxShadow: '0 10px 20px -6px rgba(43,131,222,.6)',
  },
  addText: { fontFamily: FONT.regular, fontSize: 26, lineHeight: 30, color: '#fff' },
  addBtnWide: {
    height: 52,
    paddingHorizontal: S.xxl,
    borderRadius: RADIUS.pill,
    alignItems: 'center',
    justifyContent: 'center',
    boxShadow: '0 10px 20px -6px rgba(43,131,222,.6)',
  },
  addWideText: { fontFamily: FONT.bold, fontSize: 16, color: '#fff' },

  detail: { marginTop: 20 },
  detailHead: {
    borderRadius: RADIUS.sheet,
    paddingHorizontal: 20,
    paddingTop: 22,
    paddingBottom: 20,
    boxShadow: '0 18px 36px -16px rgba(45,90,140,.55)',
  },
  detailTitle: {
    fontFamily: FONT.extrabold,
    fontSize: 30,
    lineHeight: 34,
    color: '#fff',
    textAlign: 'center',
    letterSpacing: -0.8,
  },
  detailPremis: {
    fontFamily: FONT.semibold,
    fontStyle: 'italic',
    fontSize: 14,
    lineHeight: 19,
    color: 'rgba(255,255,255,.9)',
    textAlign: 'center',
    marginTop: 6,
  },
  detailSasaran: {
    fontFamily: FONT.regular,
    fontSize: 12.5,
    lineHeight: 18,
    color: 'rgba(255,255,255,.85)',
    textAlign: 'center',
    marginTop: 3,
  },
  detailTop: { flexDirection: 'row', gap: S.md, marginTop: S.lg + 2 },
  detailFoto: { width: 126, height: 156, borderRadius: RADIUS.field, backgroundColor: 'rgba(255,255,255,.35)' },
  // Ada foto = fakta ditumpuk ke bawah di sebelahnya; nggak ada foto = berjajar.
  detailFacts: { flex: 1, gap: 8 },
  // Tanpa foto: berjajar dan boleh turun ke baris kedua kalau labelnya panjang.
  detailFactsWide: { flexDirection: 'row', flexWrap: 'wrap' },
  fact: {
    // flexGrow tanpa flexBasis tetap: lebar dasarnya ngikut isi, sisanya baru
    // dibagi rata. Chip nggak pernah lebih sempit dari tulisannya.
    flexGrow: 1,
    backgroundColor: '#fff',
    borderRadius: RADIUS.field,
    minHeight: 46,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    paddingHorizontal: 14,
    paddingVertical: 8,
    boxShadow: '0 6px 14px -8px rgba(0,0,0,.32)',
  },
  factText: { fontFamily: FONT.bold, fontSize: 14, color: '#2b3440' },
  factDuration: { fontFamily: FONT.extrabold, fontStyle: 'italic', fontSize: 17 },
  detailDate: { fontFamily: FONT.extrabold, fontSize: 15, color: '#fff', textAlign: 'center', marginTop: 16 },

  detailScript: {
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#e7edf4',
    borderRadius: RADIUS.card,
    paddingHorizontal: 18,
    paddingVertical: 18,
    // Naik nutupin tepi bawah kepala kartu — dua bagian jadi satu badan.
    // TANPA inset kiri-kanan: dulu 6px, dan tepinya jadi nggak lurus sama baris
    // tombol di bawahnya. Beda 6px begitu justru yang kebaca "kurang rapi".
    marginTop: -14,
    boxShadow: '0 12px 26px -16px rgba(45,90,140,.5)',
  },
  detailScriptHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  detailScriptTitle: { fontFamily: FONT.extrabold, fontSize: 16, color: '#2b3440' },
  editBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: S.sm - 2,
    height: TAP,
    paddingHorizontal: S.lg,
    borderRadius: RADIUS.control,
    borderWidth: 1.5,
    borderColor: '#dbe6f2',
    backgroundColor: '#fff',
  },
  editText: { fontFamily: FONT.bold, fontSize: 13 },
  detailSecLabel: { fontFamily: FONT.extrabold, fontSize: 15 },
  detailSecBody: { fontFamily: FONT.regular, fontSize: 14, lineHeight: 21, color: INK.body, marginTop: 3 },
  detailSecInput: { borderWidth: 1, borderColor: '#dbe6f2', backgroundColor: '#fbfdff', borderRadius: RADIUS.control },
  detailVisual: {
    fontFamily: FONT.regular,
    fontStyle: 'italic',
    fontSize: 13,
    lineHeight: 19,
    color: INK.muted,
  },

  caption: {
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#e7edf4',
    borderRadius: RADIUS.card,
    paddingHorizontal: S.lg + 2,
    paddingVertical: S.lg,
    marginTop: S.md,
    boxShadow: '0 10px 22px -16px rgba(45,90,140,.45)',
  },
  captionHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: TAP,
  },
  captionJudul: { fontFamily: FONT.extrabold, fontSize: 16, color: '#2b3440' },
  captionCopy: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: S.sm - 2,
    minHeight: TAP,
    paddingHorizontal: S.md,
    borderRadius: RADIUS.control,
  },
  captionCopyText: { fontFamily: FONT.bold, fontSize: 13.5 },
  captionKosong: { fontFamily: FONT.regular, fontSize: 13, lineHeight: 19, color: INK.muted },
  captionIsi: { fontFamily: FONT.regular, fontSize: 14.5, lineHeight: 22, color: INK.body },
  captionTag: {
    fontFamily: FONT.semibold,
    fontSize: 13.5,
    lineHeight: 21,
    color: '#2f76c9',
    marginTop: S.sm,
  },

  upload: {
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#e7edf4',
    borderRadius: RADIUS.card,
    paddingHorizontal: S.lg + 2,
    paddingVertical: S.lg,
    marginTop: S.md,
    boxShadow: '0 10px 22px -16px rgba(45,90,140,.45)',
  },
  uploadJudul: { fontFamily: FONT.extrabold, fontSize: 16, color: '#2b3440' },
  uploadSub: {
    fontFamily: FONT.regular,
    fontSize: 13,
    lineHeight: 19,
    color: INK.muted,
    marginTop: 3,
    marginBottom: S.sm,
  },
  langkah: { flexDirection: 'row', gap: S.md, paddingVertical: S.md - 2, minHeight: TAP },
  langkahTick: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: '#dbe1ea',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  langkahTickOn: { backgroundColor: '#2f9e6b', borderColor: '#2f9e6b' },
  langkahIsi: { flex: 1 },
  langkahJudul: { fontFamily: FONT.bold, fontSize: 14.5, color: '#2b3440' },
  langkahJudulOn: { color: '#7c8a83', textDecorationLine: 'line-through' },
  langkahTeks: {
    fontFamily: FONT.regular,
    fontSize: 12.5,
    lineHeight: 18,
    color: INK.muted,
    marginTop: 2,
  },

  // 4 tombol, dua per baris — muat tanpa teksnya kepotong.
  detailTools: { flexDirection: 'row', flexWrap: 'wrap', gap: S.sm, marginTop: S.lg },
  toolBtn: {
    flexGrow: 1,
    flexBasis: '46%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: TAP,
    paddingHorizontal: S.sm - 2,
    borderRadius: RADIUS.control,
    borderWidth: 1.5,
    borderColor: '#e2e9f1',
    backgroundColor: '#fff',
  },
  toolText: { fontFamily: FONT.bold, fontSize: 12.5 },
});
