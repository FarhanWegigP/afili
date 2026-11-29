/**
 * Isi script (Hook / Alur / Product Reveal / CTA) — dipakai di kartu hasil
 * Create maupun di detail kalender.
 *
 * Satu komponen buat dua-duanya karena "scriptnya editable" harus jalan sama
 * persis di dua tempat itu. Dulu tiap layar nulis map(SECTIONS) sendiri, dan
 * mode edit bakal kudu ditulis dua kali — dua tempat buat bug yang sama.
 */
import { useState } from 'react';
import { StyleSheet, Text, TextInput, View, type StyleProp, type TextStyle } from 'react-native';

import { parseCaption } from '../lib/caption';
import { SECTIONS, type Script } from '../lib/store';
import { INK } from '../theme';

/** Tinggi minimum kotak isian — dua baris, sebelum isinya keukur. */
const MIN_H = 62;
/** Total tebal garis tepi atas+bawah kotak isian (lihat catatan di AutoInput). */
const BORDER = 2;

/**
 * TextInput multiline nggak tumbuh sendiri: tanpa ini kotaknya berhenti di
 * dua-tiga baris dan sisa scriptnya kudu di-scroll DI DALAM kotak. Tingginya
 * diikutin dari isi, jadi seluruh script kelihatan sekali lihat.
 */
function AutoInput({
  value,
  onChangeText,
  placeholder,
  placeholderTextColor,
  style,
  label,
}: {
  /** Nama buat VoiceOver — tanpa ini yang dibacain cuma placeholder-nya. */
  label?: string;
  value: string;
  onChangeText: (v: string) => void;
  placeholder: string;
  placeholderTextColor: string;
  style: StyleProp<TextStyle>;
}) {
  const [tinggi, setTinggi] = useState(0);
  return (
    <TextInput
      accessibilityLabel={label}
      value={value}
      onChangeText={onChangeText}
      multiline
      // Gulungan DALAM kotak dimatiin. Kotaknya emang udah tumbuh ngikutin
      // isinya (lihat onContentSizeChange), jadi dia nggak pernah butuh
      // gulungan sendiri — dan selama gulungan itu nyala, kotak teks di iOS
      // nyaut semua tarikan jari yang mulai di atasnya. Akibatnya di prompter
      // kamera: teksnya cuma bisa digulung dari sela-sela KOSONG, nggak bisa
      // dari atas tulisannya. Dimatiin = tarikan diterusin ke induknya.
      scrollEnabled={false}
      placeholder={placeholder}
      placeholderTextColor={placeholderTextColor}
      // Tinggi = tinggi isi + tebal garis tepi, nggak lebih. Di web ukuran yang
      // balik itu scrollHeight, yang nggak ngitung border — kurang 2px doang
      // udah bikin baris terakhir kepotong. Sebaliknya, kalau tiap putaran
      // ditambah bebas, kotaknya numbuh terus sampai React nyerah ("Maximum
      // update depth") karena tinggi yang kita pasang keukur lagi di putaran
      // berikutnya. +BORDER pas: sekali nambah, ukuran berikutnya udah sama.
      onContentSizeChange={(e) => {
        const h = Math.ceil(e.nativeEvent.contentSize.height);
        setTinggi((lama) => (Math.abs(h - lama) > 1 ? h : lama));
      }}
      style={[style, { height: Math.max(MIN_H, tinggi + BORDER) }]}
    />
  );
}

export type Isi = Pick<Script, 'hook' | 'body' | 'reveal' | 'cta'> & {
  visual?: string;
  /** Script bebas tanpa bagian. Ada isinya = yang ini yang ditampilin. */
  teks?: string;
};
export type Field = 'hook' | 'body' | 'reveal' | 'cta' | 'visual' | 'teks';

/**
 * Caption + hashtag, bisa dibaca dan bisa diedit — sama persis di kartu hasil
 * Create dan di detail kalender.
 *
 * Sengaja BUKAN bagian dari ScriptSections walau kelihatan sepupuan: yang ketiga
 * makai ScriptSections itu prompter di RecordScreen, dan caption nggak boleh
 * ikut kebaca di depan kamera.
 */
export function CaptionBox({
  caption,
  hashtag,
  edit = false,
  onCaption,
  onHashtag,
  labelStyle,
  bodyStyle,
  inputStyle,
  tagStyle,
  gap = 16,
  placeholderColor = INK.muted,
}: {
  caption?: string;
  hashtag?: string[];
  edit?: boolean;
  onCaption?: (v: string) => void;
  onHashtag?: (tags: string[]) => void;
  labelStyle?: StyleProp<TextStyle>;
  bodyStyle?: StyleProp<TextStyle>;
  inputStyle?: StyleProp<TextStyle>;
  tagStyle?: StyleProp<TextStyle>;
  gap?: number;
  placeholderColor?: string;
}) {
  // Yang lagi diketik dipegang MENTAH selama mode edit. Kalau tiap ketikan
  // langsung dinormalin, spasi dan '#' yang barusan diketik keburu dibuang dan
  // kursornya loncat ke belakang — nggak bisa ngetik tag baru sama sekali.
  // Disimpannya tetep bentuk array yang udah rapi, jadi yang mentah cuma di layar.
  const [tagTeks, setTagTeks] = useState(() => (hashtag ?? []).map((t) => `#${t}`).join(' '));

  if (!edit && !caption?.trim() && !hashtag?.length) return null;

  return (
    <View>
      <Text style={labelStyle}>Caption</Text>
      {edit ? (
        <AutoInput
          label="Caption"
          value={caption ?? ''}
          onChangeText={(v) => onCaption?.(v)}
          placeholder="Maksimal 2 kalimat, jangan ngulang hook…"
          placeholderTextColor={placeholderColor}
          style={[styles.input, bodyStyle, inputStyle]}
        />
      ) : (
        <Text style={bodyStyle}>{caption}</Text>
      )}

      <View style={{ marginTop: gap }}>
        <Text style={labelStyle}>Hashtag</Text>
        {edit ? (
          <AutoInput
            label="Hashtag"
            value={tagTeks}
            onChangeText={(v) => {
              setTagTeks(v);
              onHashtag?.(parseCaption({ hashtag: v.split(/\s+/) }).hashtag);
            }}
            placeholder="#kaospolos #ootdpria…"
            placeholderTextColor={placeholderColor}
            style={[styles.input, bodyStyle, inputStyle]}
          />
        ) : (
          <Text style={tagStyle ?? bodyStyle}>{(hashtag ?? []).map((t) => `#${t}`).join(' ')}</Text>
        )}
      </View>
    </View>
  );
}

export default function ScriptSections({
  script,
  edit = false,
  onChange,
  labelStyle,
  bodyStyle,
  inputStyle,
  visualStyle,
  gap = 16,
  placeholderColor = INK.muted,
}: {
  script: Isi;
  edit?: boolean;
  onChange?: (field: Field, value: string) => void;
  labelStyle?: StyleProp<TextStyle>;
  bodyStyle?: StyleProp<TextStyle>;
  /** Dekorasi kotak isian pas mode edit (border/latar). */
  inputStyle?: StyleProp<TextStyle>;
  visualStyle?: StyleProp<TextStyle>;
  gap?: number;
  placeholderColor?: string;
}) {
  /**
   * Script yang ditulis bebas: tampilkan apa adanya, TANPA label bagian.
   * Ini satu-satunya tempat yang perlu tau bedanya — prompter, detail kalender,
   * dan kartu hasil semuanya lewat sini.
   */
  if (script.teks?.trim() || (edit && script.teks !== undefined)) {
    return edit ? (
      <AutoInput
        label="Isi script"
        value={script.teks ?? ''}
        onChangeText={(v) => onChange?.('teks', v)}
        placeholder="Tulis scriptmu di sini."
        placeholderTextColor={placeholderColor}
        style={[bodyStyle, inputStyle]}
      />
    ) : (
      <Text style={bodyStyle}>{script.teks}</Text>
    );
  }

  // Bagian kosong disembunyiin pas cuma dibaca — script tulis-tangan boleh
  // nggak lengkap, dan judul yang ngambang tanpa isi cuma bikin kartunya
  // keliatan rusak. Pas mode edit semuanya tetap muncul biar bisa diisi.
  const tampil = edit ? SECTIONS : SECTIONS.filter(([, field]) => script[field]?.trim());

  return (
    <View>
      {tampil.map(([label, field], i) => (
        <View key={label} style={i > 0 ? { marginTop: gap } : undefined}>
          <Text style={labelStyle}>{label}</Text>
          {edit ? (
            <AutoInput
              label={label}
              value={script[field]}
              onChangeText={(v) => onChange?.(field, v)}
              placeholder={`Isi ${label.toLowerCase()}…`}
              placeholderTextColor={placeholderColor}
              style={[styles.input, bodyStyle, inputStyle]}
            />
          ) : (
            <Text style={bodyStyle}>{script[field]}</Text>
          )}
        </View>
      ))}

      {edit ? (
        <View style={{ marginTop: gap }}>
          <Text style={labelStyle}>Visual</Text>
          <AutoInput
            label="Arahan visual"
            value={script.visual ?? ''}
            onChangeText={(v) => onChange?.('visual', v)}
            placeholder="Arahan kamera singkat…"
            placeholderTextColor={placeholderColor}
            style={[styles.input, bodyStyle, inputStyle]}
          />
        </View>
      ) : script.visual?.trim() ? (
        <Text style={[visualStyle, { marginTop: gap }]}>{script.visual}</Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  input: {
    marginTop: 4,
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 8,
    // Android naruh teks multiline di tengah kalau nggak dipaksa ke atas.
    textAlignVertical: 'top',
  },
});
