# I — Code review kamera + gerbang, dan uji break-ui RecordScreen/Preview

Sesi afili-e8, read-only, 30 Nov 2026. Untuk afili-03.
Commit yang direview: `1730868` (Kamera paket 1), `45863b2` (Kamera paket 2), `2ee3d20` (gerbang App.tsx + GantiLayar), `8a206f1` (urutan lapis GantiLayar saat mundur).
Urutan: paling parah di atas. **Penting** = bug yang ditambah atau diperparah commit ini. **Lama** = bug yang sudah ada sebelumnya. **Kecil** = rapikan.

---

## 1. Review kode

### I1 — Penting · Ketuk −/+ yang sedikit meleset melempar kecepatan ke ±0.5×
`RecordScreen.tsx:1248` (`speedBtnWrap` + `{...speedPan.panHandlers}`) dan `:686-714` (`speedPan`).
Tombol −/+ baru diletakkan **di dalam** View yang memegang `speedPan`. PanResponder itu merebut gerakan begitu `|dx|>4` mendatar, lalu menghitung kecepatan dari **posisi X absolut jari di layar** (`speedDariX(g.moveX, …)`: tepi kiri = paling pelan).
Skenario: sedang merekam di 1.4×, user mengetuk "−" (pojok kiri atas panel, x ≈ 10–40pt) dan jempolnya bergeser 5pt ke samping. Akibatnya pan aktif, kecepatan langsung jadi ±0.5–0.6×, dan `onPanResponderRelease` → `kunciSpeed` menyimpannya. Ini justru terjadi pada saat yang paling sering (koreksi kecil sambil merekam, persis tujuan tombol ini).
**Perbaikan:** keluarkan −/+ dari `speedBtnWrap` (taruh di View saudara dengan `position:absolute` yang sama, digeser ke kanan label), sehingga hanya label kecepatan yang bisa diseret. Atau naikkan ambang capture jadi `|dx|>12` khusus kalau sentuhan dimulai di atas −/+ (dicatat di `onPanResponderGrant` dari `locationX`).

### I2 — Penting · Dua ketukan cepat −/+ hanya terhitung satu langkah
`RecordScreen.tsx:1255` dan `:1276`: `clampSpeed(speed ± 0.1)` membaca `speed` dari closure render terakhir. Dua ketukan sebelum re-render sama-sama menghitung dari nilai lama.
**Perbaikan:** hitung dari ref: `clampSpeed(kini.current.speed ± 0.1)`. `kunciSpeed` sudah menulis ke `kini.current.speed`, jadi ketukan kedua otomatis memakai hasil ketukan pertama.

### I3 — Lama (relevan untuk "rekam/jeda/selesai") · Selesai saat dijeda merekam sekejap lagi
`RecordScreen.tsx:955-963` `selesaiRekam`: kalau `jeda`, kode memanggil `toggleRecordingAsync()` (lanjut) **lalu** `stopRecording()`. Di antara keduanya kamera benar-benar merekam lagi selama beberapa frame plus audio. Hasilnya video berakhir dengan potongan sekian ratus ms setelah jeda: user yang sudah menunduk atau mengambil HP ikut terekam.
**Perbaikan:** cek apakah `stopRecording()` di expo-camera SDK 58 bisa langsung dipanggil dari keadaan pause (AVCaptureMovieFileOutput mendukung stop saat paused). Kalau bisa, hapus toggle-nya. Kalau tidak bisa, catat sisa potongan ini dan potong otomatis lewat `trim.end` = durasi saat jeda di Preview.

### I4 — Kecil · Commit message bilang tekan Shutter 0.92, kode tetap 0.96
`KameraUI.tsx` memakai `<Tap tekan dim={1}>`, dan `Tap.tsx:40` selalu `ke(0.96)`. `dim={1}` benar (tidak meredup). Kalau memang mau 0.92 (laporan G #3), `Tap` perlu prop skala, misalnya `tekan={0.92}`. Kalau 0.96 sudah cukup, perbaiki komentar di KameraUI.tsx ("mengecil 0.92").

### I5 — Kecil · Shutter tak terlihat masih tertangkap VoiceOver
`KameraUI.tsx` `disabled && { opacity: 0 }`: tanpa script, tombol tak terlihat tapi tetap jadi elemen "Mulai rekam, redup". (Ini sudah ada sebelumnya lewat `styles.lenyap`.)
**Perbaikan:** `accessibilityElementsHidden={disabled}` dan `importantForAccessibility={disabled ? 'no-hide-descendants' : 'auto'}` di Tap Shutter.

### I6 — Kecil · Label pil timer tidak terbaca di iOS
`RecordScreen.tsx:1163-1166`: `accessibilityLabel` dipasang di View tanpa `accessible`. Di iOS, View itu bukan elemen aksesibilitas, jadi label "Merekam 00:12 dari 01:00" diabaikan dan VoiceOver membaca Text-nya saja. `accessibilityLiveRegion` juga hanya berlaku di Android.
**Perbaikan:** `accessible` di View pil. Jangan tiap detik diumumkan; pengumuman cukup saat status berubah (mulai/jeda/lewat target) lewat `AccessibilityInfo.announceForAccessibility`.

### I7 — Cek (bukan bug) · Pil timer `absolute` di topBar
`RecordScreen.tsx:1162` `timerTengah` (absoluteFill topBar + `pointerEvents="none"`). Saat merekam, tombol Tutup dan judul `lenyap` (opacity 0, ukuran tetap), jadi pil di tengah tidak menumpuk elemen yang bisa diketuk ✓. Pil keluar dari alur flex, jadi baris tidak bergeser ✓.
Satu catatan: tombol Tutup/judul yang `lenyap` masih `disabled` tapi tetap terbaca VoiceOver (sama dengan I5). Tambahkan `accessibilityElementsHidden={recording}`.

### I8 — Cek · Morph Shutter
Skala dan radius satu `Animated.Value` di JS driver, `RADIUS_KOTAK = 8 / SKALA_KOTAK` dikompensasi dengan benar ✓, `overshootClamping` ✓, Reduce Motion `setValue` ✓. Spring di-restart dari nilai berjalan, jadi tekan cepat tidak loncat ✓.

### I9 — Cek · Haptic stop dipindah ke `setPending`
`RecordScreen.tsx:930-934`: `getarSukses()` setelah `recordAsync` resolve. Ini berlaku juga saat berhenti otomatis di `maxDuration` ✓. Jalur gagal (`else setError`, `catch`) tidak memberi haptic. Pertimbangkan `getarGagal()` di dua jalur itu supaya konsisten.

### I10 — Penting kecil · Masuk → app: pudar ke Splash, lalu potong keras ke Home
`App.tsx:604-609` (8a206f1): selama `auth.user && !storeReady`, kunci gerbang sudah `'app'` tapi isinya `<Splash/>`. Begitu `storeReady`, isi berganti ke tumpukan app **dengan kunci yang sama**, jadi GantiLayar tidak menganimasikan apa pun dan terjadi potong keras Splash → Home. Dua pudar beruntun memang hilang, tapi diganti satu pudar + satu potongan. Ini terlihat jelas di HP lambat atau sinkron pertama.
**Perbaikan:** selama `auth.user && !storeReady`, **tahan kunci di gerbang masuk** (`masuk-${mode}`, LoginScreen tetap tampil dengan tombol "Tunggu sebentar…") dan baru ganti ke `'app'` ketika `storeReady`. Hasilnya satu pudar, langsung Masuk → Home.

### I11 — Kecil · `pintuTerakhir.current = pintuKunci` ditulis saat render
`App.tsx:635-637`: arah dihitung dari ref yang dimutasi di badan render. Kalau React merender ulang sebelum commit (StrictMode di dev, atau render yang terputus), render kedua melihat `dari === tuju` dan arah jadi 0, sehingga geser berubah jadi pudar.
**Perbaikan:** simpan `pintuTerakhir` di `useEffect` (setelah commit), atau biarkan GantiLayar menghitung arah sendiri dari kunci lama/baru (`jenis(terakhir.current.k)` di layout effect-nya).

### I12 — Kecil · Ganti gerbang di tengah animasi
`GantiLayar.tsx` layout effect: kalau `kunci` berubah lagi sebelum animasi 250 selesai (misalnya ketuk Masuk lalu langsung Kembali), lapis "lama" yang sedang keluar dibuang seketika dan `a` di-reset ke 0, jadi ada satu loncatan. Jarang terjadi. Cukup dicatat, atau abaikan perubahan kunci selama `jalan` dengan menampung kunci terakhir.

### I13 — Cek · Urutan lapis mundur (8a206f1)
Maju: [lama, baru], baru masuk dari kanan ✓. Mundur: [baru, lama], lama keluar ke kanan `0→width`, baru `-25%→0` dan `0.84→1` ✓, cocok dengan pop iOS. `pointerEvents`: lapis baru `auto` walau ada di bawah, dan lapis lama di atasnya `none`, jadi sentuhan tembus ke tujuan ✓. Logout `buang` → pudar 150 ✓.

---

## 2. Uji break-ui di atas kertas (RecordScreen + Preview)

Asumsi: iPhone 375pt (SE/mini), Dynamic Type `accessibility-extra-extra-extra-large` (skala font ±3.1×, semua Text `allowFontScaling` bawaan = true), produk 120 karakter, take 60 detik.

| # | file:line | Kondisi | Yang rusak | Perbaikan |
|---|---|---|---|---|
| B1 | RecordScreen.tsx:2199 `hitungAngka` 120/132 | Dynamic Type besar | Angka hitung mundur 3-2-1 jadi ±370pt dengan lineHeight terkunci 132 (ikut diskalakan, tapi boks lapisannya tidak), sehingga terpotong atau keluar layar. | `allowFontScaling={false}` di angka hitung mundur. Ukurannya sudah raksasa dan dekoratif. |
| B2 | RecordScreen.tsx:1924 `timer` `height: 34` | Dynamic Type besar | Teks 12.5 → ±39pt di pil setinggi 34: terpotong atas-bawah. Lebar "01:00 / 01:00" ±250pt, sehingga di layar 375 bisa menabrak tepi. | `minHeight: 34` (bukan `height`) + `maxFontSizeMultiplier={1.4}` di teks timer. Pil overlay kamera wajar dibatasi, seperti di Apple Camera. |
| B3 | RecordScreen.tsx:1973 `speedBtn` `height: 30` | Dynamic Type besar | "1.0×", "−", "+" terpotong vertikal. Baris −/label/+ melebar ±3× dan menabrak `ubahBtn` (kanan, `right: 6`) di panel 375pt. | `minHeight: 30` + `maxFontSizeMultiplier={1.3}` untuk teks overlay panel. |
| B4 | RecordScreen.tsx:2147 `chip` `height: BAR_H - S.sm` (34) | Dynamic Type besar | Teks chip 13 (resolusi, durasi, dsb.) terpotong. Satu baris chip di 375pt meluber ke kanan. | `minHeight` + `maxFontSizeMultiplier={1.4}`, atau baris chip bisa digulir mendatar. |
| B5 | RecordScreen.tsx:2046 `blokBody` 24/34 | Dynamic Type besar | Teks prompter jadi ±74pt: 2–3 kata per baris, gulungan jadi sangat panjang, dan kecepatan 1.0× terasa terlalu cepat. Tidak rusak secara layout, tapi tidak bisa dipakai. | `maxFontSizeMultiplier={1.5}` di teks prompter. Ukurannya sudah besar, dan user punya pengaturan sendiri (panel bisa diperbesar). |
| B6 | RecordScreen.tsx:1149-1155 judul + meta topBar | Nama produk 120 karakter | Judul `numberOfLines={1}` ✓ terpotong rapi. Tapi meta "29 Nov · 3/12 · Santai · ganti hari" juga 1 baris, sehingga di 375pt dengan tone yang panjang **"ganti hari" (satu-satunya petunjuk bahwa ini bisa diketuk) yang terpotong duluan**. | Pindahkan "ganti hari" jadi ikon chevron kecil di samping judul, atau taruh di awal meta. |
| B7 | Preview.tsx:482 `fineBtn` 34×34 + `fineSign` 19/22 | Dynamic Type besar | Tanda −/+ (19 → ±59pt) di kotak 34: terpotong. `fineValue` minWidth 52 → "12.3s" ±120pt. Dua kontrol "Awal/Akhir" berdampingan meluber dari 375pt. | `maxFontSizeMultiplier={1.3}` untuk fineSign/fineValue/fineLabel. Kalau dua kontrol berdampingan, `flexWrap` di barisnya. |
| B8 | Preview.tsx:420 `time` 12.5 | Dynamic Type besar | Dua label waktu di kiri-kanan track ±39pt: makin sempit tapi masih muat. | Batasi `maxFontSizeMultiplier={1.4}`. |
| B9 | Preview.tsx:506-522 ghost/primary `minHeight: 52` | Dynamic Type besar | ✓ tumbuh dengan benar (minHeight). "Rekam ulang" bisa jadi 2 baris di 375pt. Masih bisa diterima. | — |
| B10 | Take 60 detik | 60 dtk | `recordAsync({maxDuration:60})` berhenti tepat di 60, dan timer "01:00 / 01:00" muat ✓. `lewatTarget` (`elapsed > durasiTake`) praktis tidak pernah true kecuali timer telat satu tik, jadi warna oren "lewat target" hampir tidak pernah terlihat. Sesuai desain (file dipotong di target). | — |
| B11 | Layar 375pt bawah | — | `side` 96 + Shutter 78 + `side` 96 = 270pt + gutter 40 = 310 < 375 ✓. | — |

**Pola umum:** semua kontrol overlay kamera memakai `height` tetap dengan teks yang bisa diskalakan. Untuk UI di atas viewfinder, pola Apple adalah **membatasi skala** (`maxFontSizeMultiplier` 1.3–1.5), bukan membiarkannya menutupi gambar. Satu konstanta, misalnya `const SKALA_OVERLAY = 1.4` di theme.ts, lalu dipakai di semua Text overlay kamera dan Preview, sudah menutup B2–B8 sekaligus.
