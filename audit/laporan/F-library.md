# F — Cek 8 library UI dari user (read-only)

Ditulis oleh sesi afili-fc (dulu afili-09), 29 Nov 2026. Status: **SELESAI.**
Permintaan user: cek semua komponen di 8 situs. Yang cocok dipasang, yang bagus tapi kurang pas dimodifikasi dulu. **Tidak wajib dipakai.**

Cara cek: semua situs diambil pakai `curl` (tanpa browser, tanpa audio). Katalognya dari `llms.txt`/registry masing-masing. Tidak ada yang butuh login.

## Kesimpulan

App ini memakai RN 0.88 dengan `Animated` + PanResponder biasa, tanpa Reanimated, Gesture Handler, atau Skia. Styling-nya `StyleSheet` + `theme.ts`.
**7 dari 8 library ini hanya untuk web DOM** (framer-motion, Tailwind, GSAP, canvas, WebGL), jadi tidak ada satu pun yang bisa langsung `npm install`.
Yang bisa diambil adalah **ide, urutan gerak, dan angkanya**, lalu ditulis ulang dengan `Animated` + token `lib/motion.ts` + `Tap.tsx`.

Hanya **beUI** yang punya versi React Native (41 komponen, MIT). Tapi beUI Native mewajibkan Reanimated 4 + Worklets + Gesture Handler + **Uniwind (Tailwind)**.
**Jangan pasang stack itu sekarang.**
- **Biayanya:** 3 native module baru, artinya wajib rebuild dev client dan EAS build baru. Uniwind membungkus `metro.config.js`, dan styling `className` bentrok dengan `StyleSheet` + token `theme.ts`. Juga ada risiko untuk rilis.
- **Manfaatnya:** komponen yang kita incar cuma memakai `withTiming`/`withRepeat` pada opacity/scale/translate, dan semua itu bisa dilakukan `Animated` dengan `useNativeDriver`.

Jadi beUI dipakai sebagai **referensi source** saja (MIT, kodenya terbuka di github.com/starc007/beui-native), lalu di-port.

**Suara UI** (bencho Sounds, beUI Sound Kit): **jangan.**
1. App ini perekam video, jadi suara UI bisa mengganggu atau ikut terekam.
2. Haptic `expo-haptics` sudah ada.
3. Dari sesi afili-16: chip audio Mac user rusak dan bisa kernel panic setiap ada sesi audio dibuka/tutup. Jadi saat dev pun jangan tambah sumber audio.

## Per library

| Library | Platform | Lisensi / biaya | Bisa dipasang? | Ada yang layak diambil? |
|---|---|---|---|---|
| **bencho.dev** | React web + framer-motion, 191 blok | MIT, gratis | Tidak langsung | **Ya, paling banyak.** Lihat shortlist |
| **beui.dev** | React web + **React Native** (41) | MIT, gratis (Pro: blok layar berbayar) | Bisa, tapi lihat biaya di atas | **Ya:** loading-states, toast, number, checkbox, todo-list |
| **libraries.dev** | WebGL React (+ sebagian SwiftUI) | Library MIT. Model (mood, voice) berbayar untuk komersial | Tidak (WebGL) | **Aturan penempatannya** (lihat bawah). Efeknya sendiri (liquid metal, beam, orbs) tidak |
| **untitledui.com/react** | React Aria + Tailwind v4 | Inti open source, PRO US$349 | Tidak | Tidak ada komponen. Paling-paling pola empty state/badge sebagai acuan visual. Ikon gratis (SVG) tidak perlu karena `icons.tsx` sudah ada |
| **kibo-ui.com** | shadcn/Radix web | MIT | Tidak | Hampir tidak ada. `contribution-graph` (heatmap ala GitHub) kalau nanti Dashboard mau grid aktivitas harian |
| **tailark.com** | Section marketing Tailwind (landing page) | Gratis + Pro | Tidak | **Tidak relevan untuk app.** Mungkin untuk situs marketing/landing nanti |
| **lightswind.com** | React + Tailwind, 218 gratis | Gratis + Pro/Premium | Tidak | `ai-loading-state` (grid piksel + label shimmer + timer) tapi isinya sama dengan beUI/bencho. Glow, liquid glass, 3D: tidak |
| **reactbits.dev** | React (CSS/Tailwind, GSAP, three, ogl) | Gratis, open source (Pro terpisah) | Tidak | `Count Up`, `Shiny Text`, `Rotating Text` sebagai ide. Sisanya background/WebGL untuk web |

**Aturan libraries.dev** (bagus diadopsi jadi aturan app):
- Tunggu kurang dari 2 detik: tanpa efek.
- Tunggu 2 detik atau lebih: indikator "thinking".
- Tunggu lebih dari 3 detik: boleh satu efek di elemen yang sedang bekerja.
- Jangan pernah dua efek di elemen yang sama atau bersebelahan.

Generate script makan ±10 detik, jadi masuk kategori indikator + satu efek.

## Shortlist (urut prioritas afili-98), semua ditulis ulang pakai `Animated`

### 1. Loading AI generate di CreateScriptScreen, sangat disarankan
**Sekarang:** CTA jadi `ActivityIndicator` + teks "Baca produknya…" / "Nulis script n/total…" (CreateScriptScreen.tsx sekitar baris 766). Tidak ada skeleton. Ini sama dengan temuan B-gerak (tunggu ±10 detik tanpa skeleton).

**Gabungan yang disarankan:**
- **Status pill bergaya bencho `thinking-loader` / beUI `ReasoningText` varian `swap`:**
  - Label berganti per tahap yang memang ada (analisa → nulis 1/3 → 2/3 → 3/3 → centang).
  - Pergantian teks: lama naik dan pudar keluar, baru masuk dari bawah 3px. Pakai `DURASI.cepat` + `GERAK.keluarMasuk`.
  - Isinya diambil dari state `busy`/`progress` yang sudah ada, bukan frasa palsu.
- **Skeleton kartu hasil ala bencho `skeleton-morph`:**
  - N kartu abu (N = `progress.total`) muncul di posisi kartu hasil.
  - Tiap kartu berdenyut opacity 0.5↔1 pakai `Animated.loop`, `GERAK.rata`, ±1200ms per siklus, mulai bergiliran dengan jeda `DURASI.tumpuk`.
  - Begitu satu script jadi, kartunya diganti konten asli dengan crossfade `DURASI.lambat`.
  - Shimmer (pita cahaya menyapu) tidak dipakai karena butuh MaskedView. Denyut opacity cukup dan lebih tenang.
- **Reduce Motion (`gerakPelan`):** denyut mati, skeleton diam di opacity 0.6, label tetap berganti tanpa geser.

### 2. Feedback sukses / centang, disarankan
- **Centang yang menggambar diri** (bencho `checklist` / `copy-field`, beUI `checkbox`):
  - `react-native-svg` sudah terpasang. `Path` dianimasikan lewat `strokeDashoffset` dari panjang path ke 0, `DURASI.panjang`, `GERAK.halus`, plus `Haptics.notificationAsync(Success)`.
  - Tempat pakai: tombol Salin di kartu script (state `copied`), quest selesai (QuestScreen sekitar baris 215–224, sudah pakai `CheckIcon`), dan simpan script manual.
  - Catatan teknis: `strokeDashoffset` tidak didukung native driver. Animasinya di JS thread, tapi cuma ±500ms sekali jalan, jadi aman.
  - Reduce Motion: centang langsung tampil penuh.
- Coret teks saat quest dicentang (bencho `checklist`): garis `scaleX` 0→1 dari kiri, native driver.

### 3. Toast, opsional
- LoginScreen sudah punya toast dengan token `BUKA_TUTUP.toast`. Kalau mau dipakai di semua layar (misal "Script disalin"), angkat ke satu komponen global.
- Pakai beUI Native `toast` sebagai referensi perilaku: pill, swipe ke atas untuk tutup, tumpuk maksimal 1–2.
- Tidak perlu library.

### 4. Press state, tidak perlu apa-apa
`Tap.tsx` sudah setara atau lebih baik dari semua library ini: spring critically damped, skala 0.96, redup 0.55, bisa disela.

### 5. Efek Home / Quest, pilih satu, jangan semua
- **Angka streak bergulir** (bencho `rolling-counter`, beUI `NumberTicker`, reactbits `Count Up`):
  - Saat angka streak naik di Home (sekitar baris 299–302) atau Quest, digit lama keluar ke atas dan digit baru masuk dari bawah, pakai `DURASI.sedang` + `GERAK.halus`.
  - Hanya digit yang berubah yang bergerak, dan hanya saat nilainya **berubah**, bukan setiap layar dibuka.
  - Pakai angka tabular (`fontVariant: ['tabular-nums']`).
  - Reduce Motion: langsung ganti.
- **Confetti** (bencho `confetti`): hanya untuk momen langka, misalnya semua quest hari ini selesai atau milestone streak. Maksimal ±24 keping `Animated.View`, sekali jalan, mati saat Reduce Motion. Kalau ragu, lewati saja, karena centang + haptic sudah cukup.
- **Glow, liquid metal, border beam, aurora:** tidak dipakai. Semuanya WebGL/CSS blur yang di RN butuh Skia. Selain itu bertentangan dengan palet datar `theme.ts` ("desainnya emang datar").

## Yang ditolak (beserta alasannya)
- Section marketing Tailark: untuk landing page web, bukan app.
- Background WebGL (reactbits Prism/Aurora, lightswind, libraries.dev metal/waves/orbs): butuh Skia, berat di baterai, dan tidak sesuai gaya datar.
- Efek kursor/hover (magnetic, cursor trail, hover card, tilt): tidak ada hover/kursor di iPhone.
- Suara UI: lihat alasan di atas.
- Stack beUI Native (Reanimated + Uniwind): biaya rebuild dan bentrok styling, tidak sebanding.
- Komponen besar dari untitledui/kibo (kanban, gantt, editor, table): tidak ada kebutuhannya di app.

## Saran urutan kerja untuk afili-98
1. Skeleton + status pill generate. Satu commit, [BESAR] karena rupa loading berubah.
2. Centang menggambar diri: komponen `CentangGambar` di `components/`, dipakai di Salin, Quest, dan Simpan. Satu commit.
3. Angka streak bergulir. Satu commit.
4. (opsional) Toast global, confetti.

Setiap langkah: hormati `gerakPelan`, pakai token `DURASI`/`GERAK`, dan commit segera, karena laptop sering hang.
