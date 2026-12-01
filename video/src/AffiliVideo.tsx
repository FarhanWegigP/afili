/**
 * Video promo Affili — 30 detik, tanpa suara.
 * Satu komponen dipakai dua komposisi: 16:9 (web desktop) dan 9:16 (web HP / TikTok).
 * Warna, bayangan, dan gerak mengikuti app & web (krem, biru, oren; pegas tanpa mantul).
 */
import type { CSSProperties, ReactNode } from 'react';
import {
  AbsoluteFill,
  Easing,
  Img,
  interpolate,
  Sequence,
  spring,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from 'remotion';

export const FPS = 30;
const ADEGAN = [
  { nama: 'Pembuka', dari: 0, lama: 90 },
  { nama: 'Script AI', dari: 90, lama: 180 },
  { nama: 'Jadwal', dari: 270, lama: 180 },
  { nama: 'Rekam', dari: 450, lama: 210 },
  { nama: 'Quest', dari: 660, lama: 120 },
  { nama: 'Penutup', dari: 780, lama: 120 },
] as const;
export const DURASI_TOTAL = 900;

const W = {
  krem: '#F5F2EC', tinta: '#1F2937', badan: '#3B4553', redup: '#636B74',
  biru: '#2F5FD0', biruTua: '#1E3A8A', oren: '#F0A054', hijau: '#237750', merah: '#FF3B30',
};
const FONT = "'Plus Jakarta Sans', system-ui, sans-serif";
const BAYANG_MD = '0 0 0 1px rgba(0,0,0,.06), 0 1px 1px -.5px rgba(0,0,0,.06), 0 3px 3px -1.5px rgba(0,0,0,.06), 0 6px 6px -3px rgba(0,0,0,.06), 0 12px 12px -6px rgba(0,0,0,.06), 0 24px 24px -12px rgba(0,0,0,.06)';
const BAYANG_LG = '0 2.8px 2.2px rgba(0,0,0,.034), 0 6.7px 5.3px rgba(0,0,0,.048), 0 12.5px 10px rgba(0,0,0,.06), 0 22.3px 17.9px rgba(0,0,0,.072), 0 41.8px 33.4px rgba(0,0,0,.086), 0 56px 48px rgba(0,0,0,.1)';
const BAYANG_SM = '0 2px 3px -1px rgba(0,0,0,.1), 0 1px 0 0 rgba(25,28,33,.02), 0 0 0 1px rgba(25,28,33,.08)';
const HALUS = Easing.bezier(0.22, 1, 0.36, 1);

// ---------- helper ----------
/** Pegas critically damped (nggak mantul), mulai di frame `mulai`. */
const usePegas = (mulai = 0, lama = 24) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  return spring({ frame: f - mulai, fps, config: { damping: 200, mass: 0.6 }, durationInFrames: lama });
};
const useTegak = () => { const { width, height } = useVideoConfig(); return height > width; };
/** Masuk-keluar tiap adegan: pudar 10 frame di awal & akhir. */
const Adegan = ({ lama, children, gelap = false }: { lama: number; children: ReactNode; gelap?: boolean }) => {
  const f = useCurrentFrame();
  const o = interpolate(f, [0, 10, lama - 10, lama], [0, 1, 1, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  return (
    <AbsoluteFill style={{ backgroundColor: gelap ? '#0B0C10' : W.krem, fontFamily: FONT, opacity: o, overflow: 'hidden' }}>
      {children}
    </AbsoluteFill>
  );
};
const Cahaya = ({ warna, x, y, s, o = 0.5 }: { warna: string; x: string; y: string; s: number; o?: number }) => (
  <div style={{ position: 'absolute', left: x, top: y, width: s, height: s, borderRadius: '50%', background: `radial-gradient(closest-side, ${warna}, transparent)`, opacity: o }} />
);
const Hp = ({ src, lebar, style }: { src: string; lebar: number; style?: CSSProperties }) => (
  <div style={{ position: 'relative', width: lebar, padding: lebar * 0.024, borderRadius: lebar * 0.16, background: '#0E0E10', boxShadow: BAYANG_LG, ...style }}>
    <Img src={staticFile(src)} style={{ display: 'block', width: '100%', borderRadius: lebar * 0.16 - lebar * 0.024 }} />
    <div style={{ position: 'absolute', top: lebar * 0.05, left: '50%', transform: 'translateX(-50%)', width: lebar * 0.3, height: lebar * 0.075, borderRadius: 99, background: '#000' }} />
  </div>
);
const Chip = ({ children, style }: { children: ReactNode; style?: CSSProperties }) => (
  <div style={{ position: 'absolute', display: 'flex', alignItems: 'center', gap: 12, padding: '14px 22px 14px 18px', borderRadius: 999, background: 'rgba(255,255,255,.88)', border: '1px solid rgba(255,255,255,.95)', boxShadow: BAYANG_SM, fontSize: 26, fontWeight: 600, color: W.tinta, whiteSpace: 'nowrap', ...style }}>
    {children}
  </div>
);
const Cek = ({ s = 24 }: { s?: number }) => (
  <svg width={s} height={s} viewBox="0 0 24 24"><circle cx="12" cy="12" r="10" fill={W.hijau} /><path d="M7.5 12.5l3 3 6-6.5" stroke="#fff" strokeWidth="2.6" fill="none" strokeLinecap="round" strokeLinejoin="round" /></svg>
);
const Judul = ({ label, judul, isi, mulai = 4, putih = false, style }: { label: string; judul: string; isi: string; mulai?: number; putih?: boolean; style?: CSSProperties }) => {
  const p = usePegas(mulai);
  const tegak = useTegak();
  return (
    <div style={{ opacity: p, transform: `translateY(${(1 - p) * 16}px)`, ...style }}>
      <div style={{ fontSize: tegak ? 30 : 26, fontWeight: 700, letterSpacing: '.12em', textTransform: 'uppercase', color: putih ? '#9DB8F5' : W.biru }}>{label}</div>
      <div style={{ marginTop: 14, fontSize: tegak ? 84 : 76, lineHeight: 1.05, fontWeight: 800, letterSpacing: '-.03em', color: putih ? '#fff' : W.tinta }}>{judul}</div>
      <div style={{ marginTop: 20, fontSize: tegak ? 38 : 34, lineHeight: 1.4, fontWeight: 500, color: putih ? 'rgba(255,255,255,.8)' : W.badan, maxWidth: tegak ? 900 : 640 }}>{isi}</div>
    </div>
  );
};
/** Tata letak adegan fitur: teks + HP. Mendatar = kiri-kanan, tegak = atas-bawah. */
const Tata = ({ teks, visual }: { teks: ReactNode; visual: ReactNode }) => {
  const tegak = useTegak();
  return tegak ? (
    <AbsoluteFill style={{ padding: '170px 90px 0', display: 'flex', flexDirection: 'column', gap: 70 }}>
      {teks}
      <div style={{ position: 'relative', flex: 1, display: 'flex', justifyContent: 'center' }}>{visual}</div>
    </AbsoluteFill>
  ) : (
    <AbsoluteFill style={{ padding: '0 150px', display: 'grid', gridTemplateColumns: '1fr 1fr', alignItems: 'center', gap: 60 }}>
      {teks}
      <div style={{ position: 'relative', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>{visual}</div>
    </AbsoluteFill>
  );
};

// ---------- 1. pembuka ----------
const Pembuka = () => {
  const logo = usePegas(4, 28);
  const kata = usePegas(18);
  const tag = usePegas(34);
  return (
    <Adegan lama={90}>
      <Cahaya warna="rgba(240,160,84,.6)" x="-10%" y="-20%" s={1100} />
      <Cahaya warna="rgba(127,178,240,.55)" x="55%" y="30%" s={1200} />
      <AbsoluteFill style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 36 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 28 }}>
          <Img src={staticFile('logo.svg')} style={{ width: 150, height: 150, opacity: logo, transform: `scale(${0.7 + 0.3 * logo})` }} />
          <div style={{ fontSize: 150, fontWeight: 800, letterSpacing: '-.04em', color: W.tinta, opacity: kata, transform: `translateX(${(1 - kata) * -24}px)` }}>affili</div>
        </div>
        <div style={{ fontSize: 44, fontWeight: 500, color: W.badan, opacity: tag, transform: `translateY(${(1 - tag) * 12}px)` }}>Konten affiliate, tanpa pusing.</div>
      </AbsoluteFill>
    </Adegan>
  );
};

// ---------- 2. script AI ----------
const TEKS_PRODUK = 'Kaos oversized katun, 89rb';
const ScriptAI = () => {
  const f = useCurrentFrame();
  const tegak = useTegak();
  const hp = usePegas(6, 30);
  const ketik = Math.round(interpolate(f, [34, 80], [0, TEKS_PRODUK.length], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }));
  const kipas = usePegas(96, 30);
  const chip = usePegas(128, 20);
  const kartu = [
    { label: 'Masalah → Solusi', bg: '#DCE8FB', fg: '#1C4FAE', sudut: -8 },
    { label: 'Testimoni', bg: '#F8E3C8', fg: '#7A4510', sudut: 0 },
    { label: 'Unboxing', bg: '#EDE3F8', fg: '#5B3FA0', sudut: 8 },
  ];
  const lebarHp = tegak ? 520 : 400;
  return (
    <Adegan lama={180}>
      <Cahaya warna="rgba(127,178,240,.5)" x="45%" y="-10%" s={1100} o={0.6} />
      <Tata
        teks={<Judul label="Script AI" judul="Tulis produknya. Scriptnya jadi." isi="AI bikinin beberapa variasi script jualan, lengkap dari hook sampai ajakan beli." />}
        visual={
          <div style={{ position: 'relative', transform: `translateY(${(1 - hp) * 140}px)`, opacity: hp }}>
            <Hp src="app-script.webp" lebar={lebarHp} />
            {/* kotak isian yang terketik */}
            <div style={{ position: 'absolute', left: -60, right: -60, top: lebarHp * 0.86, padding: '22px 26px', borderRadius: 22, background: '#fff', border: `2.5px solid ${W.biru}`, boxShadow: `0 0 0 6px rgba(47,95,208,.18), ${BAYANG_MD}`, fontSize: 32, fontWeight: 600, color: W.tinta, display: 'flex', alignItems: 'center' }}>
              {TEKS_PRODUK.slice(0, ketik)}
              <span style={{ width: 3, height: 36, marginLeft: 3, background: W.biru, opacity: Math.floor(f / 15) % 2 ? 0 : 1 }} />
            </div>
            {/* kartu script membuka seperti kipas */}
            {kartu.map((k, i) => (
              <div key={k.label} style={{ position: 'absolute', left: '50%', top: lebarHp * 1.25, width: tegak ? 320 : 360, padding: '22px 24px 26px', borderRadius: 22, background: '#fff', boxShadow: BAYANG_MD, opacity: kipas,
                // Kartu pertama (yang dicentang) paling depan; kipas cukup renggang biar label nggak ketutup.
                zIndex: 3 - i,
                transform: `translateX(-50%) translateX(${(i - 1) * (tegak ? 250 : 270) * kipas}px) translateY(${(1 - kipas) * 30 + Math.abs(i - 1) * 24 * kipas}px) rotate(${k.sudut * kipas}deg)` }}>
                <span style={{ padding: '8px 16px', borderRadius: 999, background: k.bg, color: k.fg, fontSize: 24, fontWeight: 700 }}>{k.label}</span>
                <div style={{ marginTop: 18, height: 12, borderRadius: 6, background: '#E6E9EF' }} />
                <div style={{ marginTop: 12, height: 12, width: '70%', borderRadius: 6, background: '#E6E9EF' }} />
              </div>
            ))}
            <Chip style={{ left: -110, top: lebarHp * 0.35, opacity: chip, transform: `scale(${0.96 + 0.04 * chip})` }}><Cek />3 variasi script jadi</Chip>
          </div>
        }
      />
    </Adegan>
  );
};

// ---------- 3. jadwal ----------
const Jadwal = () => {
  const tegak = useTegak();
  const hp = usePegas(6, 30);
  const notif = usePegas(50, 26);
  const chip = usePegas(96, 20);
  const lebarHp = tegak ? 520 : 400;
  return (
    <Adegan lama={180}>
      <Cahaya warna="rgba(240,160,84,.55)" x="40%" y="0%" s={1100} o={0.55} />
      <Tata
        teks={<Judul label="Jadwal" judul="Nggak ada syuting yang kelewat." isi="Atur jadwal tiap konten. Masuk ke Kalender HP, ada pengingat sebelum syuting." />}
        visual={
          <div style={{ position: 'relative', transform: `translateY(${(1 - hp) * 140}px)`, opacity: hp }}>
            <Hp src="app-jadwal.webp" lebar={lebarHp} />
            {/* notifikasi iOS turun dari atas */}
            <div style={{ position: 'absolute', left: -70, right: -70, top: 40, padding: '22px 26px', borderRadius: 34, background: 'rgba(255,255,255,.9)', boxShadow: BAYANG_LG, display: 'flex', gap: 20, alignItems: 'center', opacity: notif, transform: `translateY(${(1 - notif) * -90}px)` }}>
              <Img src={staticFile('logo.svg')} style={{ width: 64, height: 64, borderRadius: 16, background: '#F2F5FF', padding: 8 }} />
              <div style={{ flex: 1 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 24, fontWeight: 700, color: W.tinta }}><span>Affili</span><span style={{ fontWeight: 500, color: W.redup }}>sekarang</span></div>
                <div style={{ fontSize: 28, fontWeight: 700, color: W.tinta, marginTop: 4 }}>1 jam lagi jadwal syuting</div>
                <div style={{ fontSize: 24, color: W.badan, marginTop: 2 }}>Kaos oversized katun · 15.30</div>
              </div>
            </div>
            <Chip style={{ left: -130, bottom: lebarHp * 0.45, opacity: chip, transform: `scale(${0.96 + 0.04 * chip})` }}>
              <svg width="26" height="26" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" fill="none" stroke={W.biru} strokeWidth="2.2" /><path d="M12 7.5V12l3 2" stroke={W.biru} strokeWidth="2.2" fill="none" strokeLinecap="round" /></svg>
              Syuting jam 15.30
            </Chip>
          </div>
        }
      />
    </Adegan>
  );
};

const KameraHp = ({ f, tegak, hitung, pop, popO, rekam, detik, morph, gulung }: {
  f: number; tegak: boolean; hitung: number; pop: number; popO: number; rekam: boolean; detik: number; morph: number; gulung: number;
}) => {
  const lebar = tegak ? 600 : 440;
  const tinggi = Math.round(lebar * 2.17);
  const pad = lebar * 0.024;
  const r = lebar * 0.16;
  // maskot "ngomong": naik-turun kecil + goyang tipis, cuma saat merekam
  const bicara = rekam ? Math.sin(f / 4.2) * 5 : 0;
  const goyang = rekam ? Math.sin(f / 11) * 1.2 : 0;
  const ikon = (d: ReactNode) => (
    <div style={{ width: lebar * 0.13, height: lebar * 0.13, borderRadius: '50%', background: 'rgba(0,0,0,.45)', display: 'grid', placeItems: 'center' }}>{d}</div>
  );
  return (
    <div style={{ position: 'relative', width: lebar, height: tinggi, padding: pad, borderRadius: r, background: '#0E0E10', boxShadow: BAYANG_LG, flexShrink: 0 }}>
      <div style={{ position: 'relative', width: '100%', height: '100%', borderRadius: r - pad, overflow: 'hidden' }}>
        {/* pratinjau kamera: ruangan hangat yang buram */}
        <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(180deg,#CDB79C 0%,#BFA486 55%,#8E7660 56%,#7A6452 100%)' }} />
        <div style={{ position: 'absolute', left: '-20%', top: '6%', width: '70%', height: '38%', borderRadius: '50%', background: 'radial-gradient(closest-side, rgba(255,236,200,.95), rgba(255,236,200,0))' }} />
        <div style={{ position: 'absolute', right: '6%', top: '22%', width: '26%', height: '30%', borderRadius: 18, background: 'rgba(90,70,55,.55)', filter: 'blur(10px)' }} />
        <div style={{ position: 'absolute', left: '8%', top: '30%', width: '20%', height: '22%', borderRadius: 14, background: 'rgba(120,150,120,.5)', filter: 'blur(12px)' }} />
        {/* subjek: maskot yang megang gelas */}
        <Img src={staticFile('maskot-hero.webp')} style={{ position: 'absolute', left: '50%', bottom: '-4%', width: '78%', transform: `translateX(-50%) translateY(${bicara}px) rotate(${goyang}deg)`, transformOrigin: '50% 100%' }} />
        <div style={{ position: 'absolute', inset: 0, background: 'radial-gradient(ellipse at 50% 45%, transparent 55%, rgba(0,0,0,.35))' }} />
        {/* status bar */}
        <div style={{ position: 'absolute', top: lebar * 0.045, left: lebar * 0.1, color: '#fff', fontSize: lebar * 0.04, fontWeight: 700 }}>09.41</div>
        <div style={{ position: 'absolute', top: lebar * 0.035, left: '50%', transform: 'translateX(-50%)', width: lebar * 0.3, height: lebar * 0.075, borderRadius: 99, background: '#000' }} />
        {/* pil REC */}
        <div style={{ position: 'absolute', top: lebar * 0.15, left: '50%', transform: 'translateX(-50%)', display: 'flex', alignItems: 'center', gap: 10, padding: `${lebar * 0.02}px ${lebar * 0.04}px`, borderRadius: 999, background: rekam ? 'rgba(255,59,48,.92)' : 'rgba(0,0,0,.55)', color: '#fff', fontSize: lebar * 0.042, fontWeight: 700, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>
          {rekam ? <span style={{ width: lebar * 0.02, height: lebar * 0.02, borderRadius: '50%', background: '#fff', opacity: Math.floor(f / 15) % 2 ? 0.3 : 1 }} /> : null}
          {rekam ? `00:0${Math.min(detik, 9)} / 00:30` : '00:30'}
        </div>
        {/* teleprompter tembus pandang */}
        <div style={{ position: 'absolute', top: lebar * 0.26, left: lebar * 0.05, right: lebar * 0.05, height: tinggi * 0.25, overflow: 'hidden', borderRadius: lebar * 0.05, background: 'rgba(0,0,0,.55)', padding: `${lebar * 0.04}px ${lebar * 0.05}px` }}>
          <div style={{ transform: `translateY(${gulung * (lebar / 520)}px)` }}>
            {BARIS.map((b, i) => (
              <div key={b} style={{ fontSize: lebar * 0.058, lineHeight: 1.38, fontWeight: 600, color: i === Math.min(BARIS.length - 1, Math.floor(-gulung / 58)) ? '#F5F2EC' : 'rgba(255,255,255,.55)' }}>{b}</div>
            ))}
          </div>
        </div>
        {/* hitung mundur */}
        {hitung > 0 ? (
          <div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', background: 'rgba(0,0,0,.25)' }}>
            <div style={{ fontSize: lebar * 0.48, fontWeight: 800, color: '#F5F2EC', opacity: popO, transform: `scale(${pop})`, textShadow: '0 8px 30px rgba(0,0,0,.35)', fontVariantNumeric: 'tabular-nums' }}>{hitung}</div>
          </div>
        ) : null}
        {/* kontrol bawah: jeda · rekam · ganti kamera */}
        <div style={{ position: 'absolute', left: 0, right: 0, bottom: lebar * 0.08, display: 'flex', alignItems: 'center', justifyContent: 'space-around', padding: `0 ${lebar * 0.06}px` }}>
          <div style={{ opacity: rekam ? 1 : 0 }}>{ikon(<svg width={lebar * 0.05} height={lebar * 0.05} viewBox="0 0 24 24"><rect x="6" y="5" width="4" height="14" rx="1.5" fill="#fff" /><rect x="14" y="5" width="4" height="14" rx="1.5" fill="#fff" /></svg>)}</div>
          <div style={{ width: lebar * 0.22, height: lebar * 0.22, borderRadius: '50%', border: `${lebar * 0.014}px solid rgba(255,255,255,.95)`, display: 'grid', placeItems: 'center' }}>
            <div style={{ width: lebar * 0.175, height: lebar * 0.175, background: W.merah, borderRadius: interpolate(morph, [0, 1], [lebar * 0.0875, lebar * 0.045]), transform: `scale(${1 - 0.5 * morph})` }} />
          </div>
          <div style={{ opacity: rekam ? 0.35 : 1 }}>{ikon(<svg width={lebar * 0.06} height={lebar * 0.06} viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round"><path d="M4 9.5A4.5 4.5 0 0 1 8.5 5H14" /><path d="M11.6 2.6 14.6 5l-3 2.4" /><path d="M20 14.5a4.5 4.5 0 0 1-4.5 4.5H10" /><path d="M12.4 21.4 9.4 19l3-2.4" /></svg>)}</div>
        </div>
      </div>
    </div>
  );
};

// ---------- 4. rekam ----------
const BARIS = ['Begadang tiga malam,', 'kulit kusam kayak kertas.', 'Ini yang nolong aku:', 'dua tetes tiap pagi,', 'cepat meresap, nggak lengket.', 'Klik keranjang kuning, ya.'];
const Rekam = () => {
  const f = useCurrentFrame();
  const tegak = useTegak();
  const hitung = f < 6 ? 3 : f < 96 ? 3 - Math.floor((f - 6) / 30) : 0;
  const lokal = (f - 6) % 30;
  const pop = interpolate(lokal, [0, 8], [1.25, 1], { extrapolateRight: 'clamp', easing: HALUS });
  const popO = interpolate(lokal, [0, 6, 24, 30], [0, 1, 1, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  const rekam = f >= 96;
  const detik = rekam ? Math.floor((f - 96) / FPS) : 0;
  const morph = interpolate(f, [96, 106], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: HALUS });
  const gulung = interpolate(f, [96, 210], [0, -150], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  const judul = usePegas(4);
  return (
    <Adegan lama={210} gelap>
      <Cahaya warna="rgba(47,95,208,.55)" x="-10%" y="20%" s={1300} o={0.7} />
      <AbsoluteFill style={{ display: 'flex', flexDirection: tegak ? 'column' : 'row', alignItems: 'center', justifyContent: 'center', gap: tegak ? 80 : 120, padding: tegak ? '170px 90px' : '0 150px' }}>
        <div style={{ opacity: judul, transform: `translateY(${(1 - judul) * 16}px)`, flex: tegak ? undefined : 1 }}>
          <Judul label="Rekam" judul="Baca script sambil rekam." isi="Teleprompter di layar, hitung mundur, jeda, dan hapus bagian yang salah." putih mulai={0} />
        </div>
        {/* Layar kamera HP sungguhan: bezel iPhone, pratinjau maskot di ruangan, prompter, REC, kontrol bawah. */}
        <KameraHp f={f} tegak={tegak} hitung={hitung} pop={pop} popO={popO} rekam={rekam} detik={detik} morph={morph} gulung={gulung} />
      </AbsoluteFill>
    </Adegan>
  );
};

// ---------- 5. quest ----------
const Quest = () => {
  const f = useCurrentFrame();
  const tegak = useTegak();
  const gulir = interpolate(f, [34, 56], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: HALUS });
  const hp = usePegas(6, 30);
  const lebarHp = tegak ? 460 : 360;
  return (
    <Adegan lama={120}>
      <Cahaya warna="rgba(240,160,84,.55)" x="10%" y="10%" s={1000} o={0.55} />
      <Tata
        teks={<Judul label="Quest" judul="Konsisten tiap hari." isi="Target harian kecil. Jaga streak, dapat lencana tiap 7 hari." />}
        visual={
          <div style={{ position: 'relative', display: 'flex', alignItems: 'center', gap: 50, opacity: hp, transform: `translateY(${(1 - hp) * 120}px)` }}>
            <Hp src="app-quest.webp" lebar={lebarHp} />
            <div style={{ position: 'absolute', right: tegak ? -40 : -140, top: lebarHp * 0.5, padding: '30px 40px', borderRadius: 36, background: 'rgba(255,255,255,.92)', boxShadow: BAYANG_LG, textAlign: 'center' }}>
              <div style={{ height: 150, overflow: 'hidden', fontSize: 140, lineHeight: '150px', fontWeight: 800, color: W.oren, fontVariantNumeric: 'tabular-nums' }}>
                <div style={{ transform: `translateY(${-150 * gulir}px)` }}><div>4</div><div>5</div></div>
              </div>
              <div style={{ fontSize: 30, fontWeight: 700, color: W.tinta }}>hari beruntun</div>
            </div>
          </div>
        }
      />
    </Adegan>
  );
};

// ---------- 6. penutup ----------
const Penutup = () => {
  const f = useCurrentFrame();
  const tegak = useTegak();
  const a = usePegas(4);
  const b = usePegas(20);
  const melayang = Math.sin((f / FPS) * Math.PI * 0.33) * 10;
  return (
    <Adegan lama={120}>
      <Cahaya warna="rgba(240,160,84,.6)" x="-10%" y="-20%" s={1100} />
      <Cahaya warna="rgba(127,178,240,.55)" x="55%" y="30%" s={1200} />
      <AbsoluteFill style={{ display: 'flex', flexDirection: tegak ? 'column' : 'row', alignItems: 'center', justifyContent: 'center', gap: tegak ? 60 : 100, padding: tegak ? '0 90px' : '0 160px', textAlign: tegak ? 'center' : 'left' }}>
        <div style={{ flex: tegak ? undefined : 1.2, display: 'flex', flexDirection: 'column', alignItems: tegak ? 'center' : 'flex-start', gap: 36 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 18, opacity: a }}>
            <Img src={staticFile('logo.svg')} style={{ width: 72, height: 72 }} />
            <span style={{ fontSize: 64, fontWeight: 800, letterSpacing: '-.04em', color: W.tinta }}>affili</span>
          </div>
          <div style={{ fontSize: tegak ? 84 : 88, lineHeight: 1.05, fontWeight: 800, letterSpacing: '-.03em', color: W.tinta, opacity: a, transform: `translateY(${(1 - a) * 16}px)` }}>
            Bikin script, jadwal, dan rekam konten. Satu app.
          </div>
          {/* badge App Store (bentuk resmi; ganti dengan SVG resmi Apple sebelum dipublikasikan) */}
          <div style={{ opacity: b, transform: `scale(${0.96 + 0.04 * b})`, display: 'flex', alignItems: 'center', gap: 18, padding: '18px 34px 18px 26px', borderRadius: 18, background: '#000', border: '1.5px solid #A6A6A6' }}>
            <svg width="40" height="48" viewBox="0 0 384 512"><path fill="#fff" d="M318.7 268.7c-.2-36.7 16.4-64.4 50-84.8-18.8-26.9-47.2-41.7-84.7-44.6-35.5-2.8-74.3 20.7-88.5 20.7-15 0-49.4-19.7-76.4-19.7C63.3 141.2 4 184.8 4 273.5q0 39.3 14.4 81.2c12.8 36.7 59 126.7 107.2 125.2 25.2-.6 43-17.9 75.8-17.9 31.8 0 48.3 17.9 76.4 17.9 48.6-.7 90.4-82.5 102.6-119.3-65.2-30.7-61.7-90-61.7-91.9zm-56.6-164.2c27.3-32.4 24.8-61.9 24-72.5-24.1 1.4-52 16.4-67.9 34.9-17.5 19.8-27.8 44.3-25.6 71.9 26.1 2 49.9-11.4 69.5-34.3z" /></svg>
            <div style={{ color: '#fff' }}><div style={{ fontSize: 20, fontWeight: 500 }}>Unduh di</div><div style={{ fontSize: 38, fontWeight: 700, lineHeight: 1 }}>App Store</div></div>
          </div>
        </div>
        <Img src={staticFile('maskot-cta.webp')} style={{ width: tegak ? 520 : 560, transform: `translateY(${melayang}px)`, opacity: b }} />
      </AbsoluteFill>
    </Adegan>
  );
};

export const AffiliVideo = () => {
  const komponen = [Pembuka, ScriptAI, Jadwal, Rekam, Quest, Penutup];
  return (
    <AbsoluteFill style={{ backgroundColor: W.krem }}>
      {ADEGAN.map((a, i) => {
        const K = komponen[i];
        return (
          <Sequence key={a.nama} name={a.nama} from={a.dari} durationInFrames={a.lama}>
            <K />
          </Sequence>
        );
      })}
    </AbsoluteFill>
  );
};
