import Svg, { Circle, Line, Path, Rect } from 'react-native-svg';

/**
 * Semua ikon garis pakai SATU tebal garis (2). Dulu tiap pemanggil nulis
 * angkanya sendiri (1.8 / 1.9 / 2 / 2.4 / 2.6) dan di satu layar bisa ada tiga
 * bobot garis beda — itu yang bikin ikon kelihatan dikumpulin dari macam-macam
 * sumber. Kalau butuh beda, ubah di sini, bukan di call site.
 *
 * Stroke-outline icon paths lifted from the design files. Rendered through
 * <StrokeIcon>, which supplies the shared 24x24 viewBox and round joins.
 */
export const ICON_PATHS = {
  // categories
  skincare: ['M12 3.3C12 3.3 6.5 9.4 6.5 13.4a5.5 5.5 0 0 0 11 0C17.5 9.4 12 3.3 12 3.3z'],
  tag: [
    'M4.6 4.6h5.6a1 1 0 0 1 .7.3l8.2 8.2a1 1 0 0 1 0 1.4l-4.6 4.6a1 1 0 0 1-1.4 0L4.9 10.9a1 1 0 0 1-.3-.7z',
    'M8 8.1v.01',
  ],
  cup: [
    'M6.6 7h10.8l-1.1 12.1a1 1 0 0 1-1 .9H8.7a1 1 0 0 1-1-.9z',
    'M9.6 7l.6-3h3.6l.6 3',
    'M7 11h10',
  ],
  gadget: [
    'M5 13v-1a7 7 0 0 1 14 0v1',
    'M5 13.6a1.6 1.6 0 0 1 1.6 1.6v2.2A1.6 1.6 0 0 1 5 19a1.5 1.5 0 0 1-1.5-1.5V15A1.5 1.5 0 0 1 5 13.6z',
    'M19 13.6A1.6 1.6 0 0 0 17.4 15.2v2.2A1.6 1.6 0 0 0 19 19a1.5 1.5 0 0 0 1.5-1.5V15A1.5 1.5 0 0 0 19 13.6z',
  ],
  house: ['M3.7 11 12 4.6l8.3 6.4', 'M5.6 9.7V19a1 1 0 0 0 1 1h10.8a1 1 0 0 0 1-1V9.7'],
  // tones
  smiley: [
    'M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17z',
    'M8.5 14a4 4 0 0 0 7 0',
    'M9.2 10.3v.01',
    'M14.8 10.3v.01',
  ],
  briefcase: [
    'M4.5 8.5h15a1 1 0 0 1 1 1v8a1 1 0 0 1-1 1h-15a1 1 0 0 1-1-1v-8a1 1 0 0 1 1-1z',
    'M9 8.5V7A1.5 1.5 0 0 1 10.5 5.5h3A1.5 1.5 0 0 1 15 7v1.5',
    'M3.5 13h17',
  ],
  tie: ['M10 4.5h4l-1 3.2 1.4 8.3-2.4 2.5-2.4-2.5 1.4-8.3z'],
  chat: [
    'M20 5.8A1.8 1.8 0 0 0 18.2 4H5.8A1.8 1.8 0 0 0 4 5.8v8.4A1.8 1.8 0 0 0 5.8 16H8v3.6L12.6 16h5.6A1.8 1.8 0 0 0 20 14.2z',
  ],
  fire: [
    'M12 3.4s5 3.9 5 8.6a5 5 0 0 1-10 0c0-2 1-3.6 2.6-4.6 0 1.5.8 2.3 1.5 2.3s1.4-.7 1.4-2.1c0-1.6-1-2.6-1-4.2z',
  ],
  book: [
    'M4 5.6A1.6 1.6 0 0 1 5.6 4H11v15.5H5.6A1.6 1.6 0 0 0 4 21z',
    'M20 5.6A1.6 1.6 0 0 0 18.4 4H13v15.5h5.4A1.6 1.6 0 0 1 20 21z',
  ],
  handshake: ['M12 20s-6.5-4.2-6.5-9A3.6 3.6 0 0 1 12 8.3 3.6 3.6 0 0 1 18.5 11c0 4.8-6.5 9-6.5 9z'],
  // misc
  back: ['M15 5 8 12l7 7'],
  image: [
    'M4.5 5.5h15a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1h-15a1 1 0 0 1-1-1v-11a1 1 0 0 1 1-1z',
    'M3.8 16.2 8.5 11.6l3.2 3.1 3.4-3.4 5.1 5',
    'M9 9.3v.01',
  ],
  camera: [
    'M4 8h3l1.5-2.5h7L17 8h3a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z',
    'M12 9.6a3.4 3.4 0 1 0 0 6.8 3.4 3.4 0 0 0 0-6.8z',
  ],
  plus: ['M12 5.5v13', 'M5.5 12h13'],
  minus: ['M5.5 12h13'],
  pencil: ['M12 20h9', 'M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z'],
  trash: ['M4 7h16', 'M10 4.5h4M9.5 11v6M14.5 11v6', 'M6 7l1 12.2a1 1 0 0 0 1 .8h8a1 1 0 0 0 1-.8L18 7'],
  clock: ['M12 3.6a8.4 8.4 0 1 0 0 16.8 8.4 8.4 0 0 0 0-16.8z', 'M12 7.5V12l3 2'],
  close: ['M6 6l12 12', 'M18 6L6 18'],
  check: ['M5 12.5 10 17.5 19 7'],
  /** Dua batang tegak — jeda rekaman. */
  pause: ['M9.5 5.5v13', 'M14.5 5.5v13'],
  /** Petir — lampu kamera (torch). */
  bolt: ['M13 2.5 5.5 13.4h5.2L11 21.5 18.5 10.6h-5.2z'],
  // Stopwatch (SF Symbol timer): lingkaran + jarum + tombol atas.
  timer: ['M12 21a8 8 0 1 0 0-16 8 8 0 0 0 0 16z', 'M12 9v4l2.5 2', 'M10 2.5h4'],
  /**
   * Dua bidang yang saling berhadapan lewat sumbu tengah — cermin kamera depan.
   *
   * Aslinya sisi kiri digambar putus-putus (kebalikan dari yang nyata). Di sini
   * dua-duanya utuh: ikonnya kepakai di ukuran 18px, dan di situ garis
   * putus-putus jadi bubur, bukan kebaca sebagai "pantulan".
   */
  mirror: ['M12 3v18', 'M9.5 6.5v11l-5.5 2v-15z', 'M14.5 6.5v11l5.5 2v-15z'],
  // dua panah muter — tuker kamera depan/belakang
  flip: [
    'M4 9.5A4.5 4.5 0 0 1 8.5 5H14',
    'M11.6 2.6 14.6 5l-3 2.4',
    'M20 14.5a4.5 4.5 0 0 1-4.5 4.5H10',
    'M12.4 21.4 9.4 19l3-2.4',
  ],
} as const;

export type IconName = keyof typeof ICON_PATHS;

export function StrokeIcon({
  name,
  size = 18,
  color = '#3a4653',
  strokeWidth = 2,
}: {
  name: IconName;
  size?: number;
  color?: string;
  strokeWidth?: number;
}) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      {ICON_PATHS[name].map((d) => (
        <Path
          key={d}
          d={d}
          stroke={color}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      ))}
    </Svg>
  );
}

export function SearchIcon({ size = 23, color = '#2a2a2a' }: { size?: number; color?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Circle cx="11" cy="11" r="7" stroke={color} strokeWidth="2.2" strokeLinecap="round" />
      <Line x1="16.5" y1="16.5" x2="21" y2="21" stroke={color} strokeWidth="2.2" strokeLinecap="round" />
    </Svg>
  );
}

export function CalendarIcon({ size = 26, color = '#f2f2f2' }: { size?: number; color?: string }) {
  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke={color}
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <Rect x="3.5" y="5" width="17" height="16" rx="3" />
      <Line x1="3.5" y1="9.5" x2="20.5" y2="9.5" />
      <Line x1="8" y1="3" x2="8" y2="6.5" />
      <Line x1="16" y1="3" x2="16" y2="6.5" />
    </Svg>
  );
}

export function HomeIcon({ size = 27, color = '#f2f2f2' }: { size?: number; color?: string }) {
  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke={color}
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <Path d="M4 11.5 12 5l8 6.5" />
      <Path d="M6 10.5V20h12v-9.5" />
      <Circle cx="12" cy="15" r="1.4" />
    </Svg>
  );
}

export function CameraIcon({ size = 27, color = '#f2f2f2' }: { size?: number; color?: string }) {
  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke={color}
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <Path d="M4 8h3l1.5-2.5h7L17 8h3a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1Z" />
      <Circle cx="12" cy="13" r="3.5" />
    </Svg>
  );
}

export function CopyIcon({ size = 16, color = '#3f8fd8' }: { size?: number; color?: string }) {
  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke={color}
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <Rect x="9" y="9" width="11" height="11" rx="2.5" />
      <Path d="M5 15V5.5A1.5 1.5 0 0 1 6.5 4H15" />
    </Svg>
  );
}

export function SparkleIcon({ size = 22, color = '#fff' }: { size?: number; color?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill={color}>
      <Path d="M12 2l1.5 5L18.5 8l-4.4 2.2L12 15l-2.1-4.8L5.5 8l5-1z" />
      <Path d="M18.5 13l.8 2.6L21.5 16l-2 1 -.9 2.4-.9-2.4-2-1 2.2-.4z" />
    </Svg>
  );
}

export function CheckIcon({ size = 22, color = '#fff' }: { size?: number; color?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M5 12.5 10 17.5 19 7"
        stroke={color}
        strokeWidth={3}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

export function GiftIcon({ size = 22, color = '#c3c7d2' }: { size?: number; color?: string }) {
  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke={color}
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <Rect x="4" y="9" width="16" height="11" rx="2" />
      <Path d="M4 13h16M12 9v11M8.5 9C7 9 6 7.8 6 6.5S7 4 8.5 5 12 9 12 9M15.5 9C17 9 18 7.8 18 6.5S17 4 15.5 5 12 9 12 9" />
    </Svg>
  );
}

export function GoalBoardIcon({ size = 24 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Rect x="4" y="3" width="14" height="18" rx="2.5" fill="#5a63e8" />
      <Rect x="7" y="6.5" width="8" height="1.8" rx="0.9" fill="#fff" />
      <Rect x="7" y="10" width="8" height="1.8" rx="0.9" fill="#fff" />
      <Rect x="7" y="13.5" width="5" height="1.8" rx="0.9" fill="#fff" />
      <Path d="M17 16.5l3-3 1.6 1.6-3 3-2 .4z" fill="#f0a63f" />
    </Svg>
  );
}
