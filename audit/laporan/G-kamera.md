# G — Layar Kamera / Rekam: riset referensi & usulan redesain

Cakupan: `mobile/screens/RecordScreen.tsx` (layar rekam + prompter) dan `mobile/components/Preview.tsx` (review + trim).
Metode: baca kode + WebSearch/WebFetch (tanpa browser, tanpa video/audio). Angka ukuran Apple Camera **tidak dipublikasikan Apple**. Angka di bawah yang ditandai *(perkiraan)* berasal dari klon open-source atau pengamatan umum, bukan spesifikasi resmi.

---

## 0. Kondisi sekarang (hasil baca kode)

| Bagian | Yang ada sekarang | Catatan |
|---|---|---|
| Shutter | Ring 76pt, border 4pt putih .9; isi bulat merah `#ff4d4d` 58pt; saat rekam diganti kotak 28pt radius 7 (`shutter` ↔ `shutterStop`, ~L1617, L2098) | **Ganti view langsung, tanpa morph.** Saat ditekan `Tap` cuma meredup ke opacity .55 (`dim` default), tidak mengecil (`tekan` tidak dipakai). |
| Tiga arti satu tombol | diam → mulai, jalan → stop, dijeda → lanjut; saat dijeda tombol kiri jadi "selesai" (check) | Logikanya sudah bagus (L1604–1615). |
| Jeda | Tombol bulat 42pt kiri shutter, ikon `pause` → `check`; hanya muncul jika `toggleRecordingAsync` didukung (iOS 18+) | Sesuai TikTok/Pause Camera. |
| Indikator rekam | Pill timer kanan atas 34pt: `mm:ss/mm:ss`, dot merah 8pt, latar `rgba(200,40,40,.65)`; oranye saat lewat target. Garis progres 7pt di bawah safe-area atas, kuning saat jeda, sekat hitam tiap jeda | Sudah punya "segment marks" ala TikTok. Dot tidak berkedip. |
| Chrome reduction | Saat rekam: tombol tutup, judul, baris setelan, cermin, flip, tombol ubah teks → `opacity:0` | Bagus, sesuai Apple/Blackmagic. Tapi hilangnya instan (tanpa fade). |
| Setelan | Baris chip di atas bottom bar: `30s` (panel durasi + Custom), petir (mati di kamera depan), `1080p` (panel kualitas) | Tidak ada timer/countdown, tidak ada grid. |
| Countdown | **Tidak ada.** Tekan rekam → langsung rekam + `getarKuat()` | Kekurangan terbesar untuk creator yang syuting sendiri. |
| Prompter | Panel ngambang (geser & resize), latar `rgba(0,0,0,.6)`, teks 22/32 semibold, tombol speed `1.0×` + penggaris scrub (satu-satunya kontrol yang tetap ada saat rekam), swipe kiri/kanan ganti script | Posisi default perlu dicek: idealnya menempel di bawah lensa. |
| Flip / cermin | Kanan shutter: cermin (redup di kamera belakang) + flip 42pt | OK. |
| Haptic | `getarKuat` (impact medium) di mulai & stop, `getarRingan` di jeda | **Risiko:** iOS mematikan haptic app selama audio session sedang merekam (lihat §1.7). Getar "stop" dan "jeda" kemungkinan tidak terasa. |
| Preview | Fullscreen, ketuk = play/pause, X kiri atas = buang (Alert konfirmasi), trim filmstrip 44pt + pegangan 22pt + tombol halus ±0,1 dtk, tombol "Rekam ulang" (ghost) + "Simpan" (primer) | Sudah lengkap. Konfirmasi buang sudah ada. |

---

## 1. Tabel pola referensi (dengan sumber)

### 1.1 Anatomi tombol rekam

| Pola | Siapa | Detail | Sumber |
|---|---|---|---|
| Ring putih + isi merah bulat → **morph** ke rounded-square kecil saat rekam | Apple Camera, Voice Memos | Satu bentuk dianimasikan (fraksi 0→1 mengecilkan lingkaran menjadi kotak membulat), bukan dua view yang ditukar. Warna isi berubah sedikit saat ditekan (`isPressed`). | alldritt, *Animated record button* — https://alldritt.micro.blog/2017/03/02/animated-record-button.html |
| Teknik: satu `RoundedRectangle`, animasikan `cornerRadius` dari ½ ukuran → ~15 | Klon SwiftUI | `cornerRadius: !isRecording ? 64/2 : 15` | gist Ethan Lipnik — https://gist.github.com/EthanLipnik/cc5007e7c347eaa2b889e6af7f74348f |
| Ukuran tombol ±66×66pt | Klon iOS camera button | Klon open-source memakai 66×66 *(bukan angka resmi Apple)*. Pengamatan umum: ring ±6pt, isi bulat ±54pt, kotak stop ±28–30pt radius ±6 *(perkiraan)* | https://github.com/otusweb/iOS-camera-button |
| Ring "Liquid Glass" tipis, bukan putih terang | Apple Camera iOS 26 | Kontrol pindah ke bawah, Photo/Video di bawah shutter, setelan masuk menu pop-out (Flash, Exposure, Action di mode Video) | MacRumors, *iOS 26 Camera App* — https://www.macrumors.com/guide/ios-26-camera-app/ |
| Tap mulai / tap stop; tombol + timecode jadi **merah** saat rekam | Blackmagic Camera | Swipe up menyembunyikan HUD | https://software.blackmagicdesign.com/products/blackmagiccamera · Videomaker review https://www.videomaker.com/reviews/software/blackmagic-camera-review-todays-best-camera-app-for-professionals/ |
| **Hold**-to-record (default), lepas = jeda segmen; tap mode ada di setelan; geser jari ke atas saat tahan = zoom | TikTok | Bar progres di atas melacak durasi terpilih; tombol X/back di samping shutter = **hapus segmen terakhir**; centang = selesai | topqlearn (2026) https://topqlearn.com/how-to-record-a-video-on-tiktok · TechJunkie https://www.techjunkie.com/?p=108909 · Artlist https://artlist.io/blog/how-to-record-hands-free-on-tiktok/ |
| Tap/tahan keduanya didukung | Instagram Reels | "Tap and hold Record to record a clip or tap it to start recording and tap it again to end the clip" | Meta — https://about.fb.com/news/2020/08/introducing-instagram-reels/ |
| Hapus segmen terakhir = buang item terakhir di array potongan | Implementasi TikTok-like iOS | Model data segmen | Medium/Azikus https://medium.com/azikus/how-to-implement-tiktok-story-creation-in-swift-part-1-capturing-videos-from-camera-e5f2b27c4355 · Tencent UGSDK https://www.tencentcloud.com/document/product/1069/38020 |
| Jeda saat rekam → bisa edit/hapus segmen | Pause Camera (iOS) | — | https://apps.apple.com/us/app/-/id1615222126 |
| Captions: tombol stop-style + numeral countdown besar di atas kamera | Captions | — | ScreensDesign, *Mobile teleprompter scroll & recording controls* https://screensdesign.com/articles/mobile-teleprompter-scroll-recording-controls-ux/ |

**Kesimpulan untuk Affili:** tap-to-toggle (bukan hold) lebih cocok karena creator membaca teks panjang dengan HP di tripod. Hold hanya masuk akal untuk klip pendek bergaya TikTok. Pertahankan tap. Tahan lama bisa dipakai sebagai "rekam tanpa countdown" (opsional).

### 1.2 Indikator sedang merekam

| Pola | Siapa | Detail | Sumber |
|---|---|---|---|
| **Wajib**: persetujuan eksplisit + indikasi visual dan/atau audio yang jelas saat merekam | App Store Guideline **2.5.14** | "Apps must request explicit user consent and provide a clear visual and/or audible indication when recording…". Satu penolakan yang dikutip: indikator tidak boleh bisa dimatikan dan layar tidak boleh blank saat merekam. | https://developer.apple.com/app-store/review/guidelines/ · forum https://developer.apple.com/forums/thread/654120 |
| Bar atas menyusut jadi **timer saja + dot merah berkedip** | Apple Camera | Sejak iOS 13 timer berada di pill merah *(pengamatan umum)* | TidBITS https://tidbits.com/2018/05/23/tipbits-make-sure-your-iphone-is-capturing-video/ |
| Viewport bebas dari UI duplikat | Apple HIG, Camera Control | Contoh "good": elemen UI dibuang dari viewport tangkap | https://developer.apple.com/design/human-interface-guidelines/camera-control |
| Bar progres atas vs durasi target, segmen terlihat | TikTok | — | topqlearn (di atas) |
| Timecode merah | Blackmagic | — | (di atas) |
| Status "dibaca" ≠ status "direkam": prompter yang dijeda bisa hidup bersama rekaman aktif. Pengaturan, countdown aktif, dan rekaman aktif adalah 3 state berbeda | Analisis ScreensDesign | — | ScreensDesign (di atas) |

### 1.3 Countdown

| Pola | Siapa | Detail | Sumber |
|---|---|---|---|
| 3-2-1 sebelum rekam, lalu rekam selama durasi terpilih | Instagram Reels (Timer) | — | Meta (di atas) |
| Pilihan **3s / 10s** + seret slider untuk menentukan **titik berhenti**, tombol "Start countdown" | TikTok Timer | — | Filmora https://filmora.wondershare.com/video-editing/set-tiktok-countdown-time.html · Androidsis https://en.androidsis.com/add-timer-videos-tiktok/ |
| **5 detik** countdown → teks mulai gulung + kamera mulai rekam bersamaan; opsi auto-stop di akhir script | BIGVU | — | BIGVU FAQ https://faq.bigvu.tv/en/article/c166bb/ (redirect ke https://bigvu.tv/tutorials/) |
| Numeral besar di tengah, ada kontrol stop untuk batal | Captions | — | ScreensDesign (di atas) |
| Membatalkan countdown **tidak boleh** membuang take sebelumnya; countdown habis ≠ file pasti jadi | Analisis | — | ScreensDesign (di atas) |
| Durasi countdown bisa diatur sebelum masuk ruang script/kamera | VILO | — | ScreensDesign (di atas) |

### 1.4 Penempatan kontrol & ikon

| Pola | Siapa | Detail | Sumber |
|---|---|---|---|
| Shutter di tengah bawah; galeri kiri bawah (bulat di iOS 26); flip kanan bawah | Apple Camera | Setelan sekunder (flash, timer, exposure) masuk menu pop-out, bukan berjajar permanen | MacRumors iOS 26 (di atas) |
| Toolbar vertikal kanan atas: Flip, Speed, Filters/Beauty, Timer, Flash | TikTok | Durasi (15s/60s/3m…) dipilih di atas shutter *(pengamatan umum; sumber pihak ketiga tipis)* | Hollyland https://www.hollyland.com/blog/topics/record-on-tiktok · TechJunkie (di atas) |
| Pakai SF Symbols, contoh `bolt.fill` untuk flash | Apple HIG Camera Control | Overlay Camera Control tidak boleh pakai ikon custom (menurut Habr, sekunder) | HIG https://developer.apple.com/design/human-interface-guidelines/camera-control |
| Target sentuh minimal 44×44pt | Apple HIG | — | https://developer.apple.com/design/human-interface-guidelines/buttons |
| Mulai rekam lewat tombol fisik (volume / Camera Control) via `AVCaptureEventInteraction`; capture dipicu saat **dilepas** | Apple AVKit | Butuh modul native (expo-camera belum mengekspos) | https://developer.apple.com/documentation/avkit/avcaptureeventinteraction · HIG Camera Control |
| Satu sapuan menyembunyikan HUD | Blackmagic | — | Videomaker (di atas) |

**Nama SF Symbols yang ditiru gayanya** (Affili pakai `StrokeIcon` sendiri, jadi ini acuan bentuk & bobot, stroke ±2pt, 20–22pt):

| Fungsi | SF Symbol | Status di Affili |
|---|---|---|
| Tutup | `xmark` | ada (`close`) |
| Flip kamera | `arrow.triangle.2.circlepath.camera` (atau `camera.rotate`) | ada (`flip`) |
| Flash/lampu | `bolt.fill` / `bolt.slash.fill` | ada (`bolt`), belum ada versi slash |
| Countdown | `timer` (aktif: `timer` + badge "3") | **belum ada** |
| Jeda / lanjut | `pause.fill` / `record.circle` | ada (`pause`) |
| Selesai | `checkmark` | ada (`check`) |
| Hapus segmen terakhir | `delete.backward` / `arrow.uturn.backward` | belum ada |
| Kecepatan prompter | `gauge.with.dots.needle.50percent` atau teks `1.0×` | teks (bagus, tetap) |
| Ukuran teks | `textformat.size` | belum ada di layar rekam |
| Cermin | `arrow.left.and.right.righttriangle.left.righttriangle.right` | ada (`mirror`) |
| Grid | `grid` / `rectangle.split.3x3` | belum ada (rendah prioritas) |
| Rekam ulang | `arrow.counterclockwise` | Preview: teks saja |
| Potong | `scissors` | Preview: tidak ada ikon (oke) |

### 1.5 Teleprompter di atas kamera

| Pola | Siapa | Detail | Sumber |
|---|---|---|---|
| Teks **tepat di sebelah/bawah lensa** supaya mata tetap ke kamera | Captions, PromptSmart (Selfie Mode), TellMePrompter, beberapa app lain | "Your script sits right next to the lens so your eyes stay on camera"; PromptSmart "places the text next to or beneath the front-facing camera" | https://captions.ai/features/ai-teleprompter · https://apps.apple.com/app/promptsmart/id1526733375 · https://apps.apple.com/us/app/id1139307843 |
| Kecepatan bisa diubah **saat merekam** dengan tombol +/−; kecepatan baru tersimpan untuk take berikutnya | BIGVU | Remote Bluetooth juga bisa menambah/mengurangi kecepatan | BIGVU FAQ (di atas) · https://apps.apple.com/ca/app/id1124958568 |
| Scroll mengikuti suara (VoiceTrack), menahan posisi jika keluar script, on-device | PromptSmart | Ada keluhan VoiceTrack berhenti bekerja | https://apps.apple.com/app/promptsmart/id1526733375 |
| Slider ukuran font + mirror Off/Horizontal/Vertical berlabel | Teleprompter for Video | Mirror harus jelas: mengubah teks, preview, atau file? | ScreensDesign (di atas) |
| Ganti ukuran font menggeser kalimat → **jangkar posisi baca ke paragraf**, bukan ke offset scroll | Analisis | — | ScreensDesign |
| Kalau speed berubah saat rekam: tampilkan state efektif baru **tanpa menutupi baris berikutnya** | Analisis | — | ScreensDesign |
| Panel lebar & ukuran teks bisa diatur | beberapa app | — | https://apps.apple.com/us/app/-/id1104659250 |

### 1.6 Pasca-rekam (review)

| Pola | Siapa | Detail | Sumber |
|---|---|---|---|
| Retake · Play · **Use Video** | VivaVideo, picker iOS (`UIImagePickerController`) | Tiga aksi di bar bawah | ScreensDesign (di atas) |
| Stop ≠ buang; ganti script tidak boleh menimpa take yang sudah diterima | Analisis | — | ScreensDesign |
| Hapus segmen terakhir sebelum selesai | TikTok | — | topqlearn (di atas) |

### 1.7 Gerak & haptic

| Pola | Detail | Sumber |
|---|---|---|
| Morph shutter = satu shape, animasikan radius + ukuran | ±0,25–0,35 dtk spring tanpa pantul *(perkiraan)* | alldritt, gist Lipnik (di atas) |
| Haptic impact dibagi light/medium/heavy sesuai "berat" objek; pakai untuk event diskret; jangan berlebihan | — | HIG Playing haptics https://developer.apple.com/design/human-interface-guidelines/playing-haptics |
| **iOS menekan haptic & system sound saat audio session merekam** (`record`/`playAndRecord`) supaya tidak terekam mic. Bisa ditimpa dengan `setAllowHapticsAndSystemSoundsDuringRecording(true)`, tapi harus dipanggil **setelah** input audio capture session ditambahkan | — | ZEGO FAQ https://www.zegocloud.com/docs/faq/ios-haptic-feedback-issue · Zenn https://zenn.dev/fromkk/articles/c79ebea77a813b · DEV https://dev.to/maxnxi/haptic-feedback-and-avaudiosession-conflicts-in-ios-troubleshooting-recording-issues-2ocl |
| Kalau haptic dibiarkan aktif saat rekam, getarannya bisa **terekam** sebagai dengung di mic (terutama HP di tripod) | Implikasi ketentuan di atas | — |

**Implikasi:** `getarKuat()` di `mulaiRekam` dipanggil sebelum `recordAsync` sehingga kemungkinan masih terasa. Getar di `selesaiRekam` dan `toggleJeda` dipanggil saat sesi audio aktif, jadi kemungkinan besar **tidak terasa** di device. Kalaupun terasa, getarnya bisa masuk ke rekaman. Rekomendasi: getar jeda/stop dipindah ke **sesudah** file ditutup (di blok `finally`/saat Preview muncul), dan di jeda cukup pakai umpan balik visual. Perlu diuji di device fisik, bukan Simulator.

---

## 2. Usulan layout Affili

### 2.0 Token

| Token | Nilai | Pakai untuk |
|---|---|---|
| `REC` | `#FF3B30` (systemRed iOS) | isi shutter, dot rekam, pill timer saat rekam (latar `rgba(255,59,48,.92)`) |
| `BLUE` | `#2178CE` | chip terpilih, progres bar normal, tombol "Simpan" |
| `OREN` | `#F0A054` | state **jeda** (progres bar + pill "Dijeda"), lewat target. Gantikan kuning `#ffc63f` dan oranye `rgba(220,120,20,.78)` supaya satu warna = satu arti |
| `CREAM` | `#F5F2EC` | teks prompter baris aktif (lebih lembut dari putih murni di layar gelap), angka countdown |
| `SCRIM` | `rgba(0,0,0,.55)` kontrol bulat; `rgba(0,0,0,.6)` panel prompter (tetap) | — |
| Ring shutter | putih `rgba(255,255,255,.95)`, tebal **5pt** | — |
| Ukuran shutter | luar **78pt**; isi diam **62pt** lingkaran; isi rekam **30pt** kotak radius **8pt** | (Affili sekarang 76/58/28. Naikkan sedikit agar setara Apple ±66–72 + ring, tetap di zona jempol) |
| Tombol sekunder | **44pt** bulat (naik dari 42pt, memenuhi HIG 44pt tanpa `hitSlop`) | flip, cermin, jeda, hapus segmen |
| Gutter | 16pt | — |

### 2.1 IDLE (siap rekam)

```
┌──────────────────────────────────────────┐ ← safe area atas
│ (✕)44   Serum Glow · 2/5 · ganti ▾  [00:30]│  pill durasi target, bukan 00:00/00:30
│                                          │
│   ┌──────────── ● lensa ─────────────┐   │  panel prompter default MENEMPEL di
│   │ ═══ (grip)          1.0×   ✎     │   │  bawah safe-area atas, lebar penuh−32,
│   │ Kamu tau nggak, kulit kusam itu  │   │  tinggi ±38% layar → mata dekat lensa
│   │ biasanya karena…                 │   │  teks 24/34, baris aktif CREAM,
│   │ (baris berikut 60% opacity)      │   │  baris lain putih 55%
│   │                        ◢ resize  │   │
│   └──────────────────────────────────┘   │
│             • ● • • •  (halaman script)   │
│                                          │
│                (wajah user)              │
│                                          │
│   [30s ▾]  [⏱ 3s]  [⚡]  [1080p ▾]          │  baris chip 34pt, gap 8; ⏱ = BARU
│                                          │
│   (✓2)          ╭──────╮      (⇋)  (⟲)    │  kiri: hasil sesi; kanan: cermin+flip
│   46pt          │  ●   │      44   44     │  shutter 78/62 merah
│                 ╰──────╯                 │
│                  Rekam                    │  label 12pt (hilang saat rekam)
└──────────────────────────────────────────┘ ← safe area bawah + 12
```

- Chip **⏱ countdown** baru: siklus `Mati → 3s → 5s → 10s` (default **3s** untuk user baru, karena syuting sendiri di tripod). Kalau aktif, chip berwarna `BLUE` + label "3s".
- Pill kanan atas di idle menampilkan **target** (`00:30`), bukan `00:00/00:30`. Lebih ringkas.

### 2.2 COUNTDOWN (3 → 2 → 1)

```
┌──────────────────────────────────────────┐
│                                [ Batal ] │  pill 34pt, satu-satunya kontrol atas
│   ┌──────────── ● lensa ─────────────┐   │
│   │ Kamu tau nggak, kulit kusam itu  │   │  prompter TETAP kelihatan, posisi awal,
│   │ biasanya karena…                 │   │  supaya user sudah baca kalimat pertama
│   └──────────────────────────────────┘   │
│                                          │
│                   3                      │  angka 120pt ExtraBold CREAM,
│                                          │  bayangan 0 4 24 rgba(0,0,0,.5);
│                                          │  tiap detik: scale 1.25→1.0 + fade
│                                          │  (Reduce Motion: hanya ganti angka)
│                                          │
│                 ╭──────╮                 │  shutter: isi sudah MORPH ke kotak
│                 │  ■   │                 │  (ketuk = batal, sama dengan "Batal")
│                 ╰──────╯                 │  ring berisi progres lingkaran 3 dtk
│           Ketuk buat batal                │
└──────────────────────────────────────────┘
```

- Haptic: `selectionAsync` ringan di tiap angka (3, 2, 1). Audio session **belum** merekam, jadi aman. `impact medium` di "mulai" (saat ini sudah ada).
- Batal → kembali ke IDLE **tanpa** menyentuh take sebelumnya (`pending`, `shot`).
- Chrome lain (✕, judul, chip, flip, cermin) fade-out 150ms saat countdown dimulai, bukan saat rekam. Countdown itu bagian dari "sedang syuting".
- Alert "Udah pernah direkam / Rekam ulang" tetap muncul **sebelum** countdown.

### 2.3 RECORDING

```
┌──────────────────────────────────────────┐
│▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓│▓▓▓▓▓▓░░░░░░░░░░░░░░░░░░░░│  progres 4pt (dari 7) BLUE, sekat 2pt
│                                          │  putih .9 di titik jeda
│            ( ● 00:12 / 00:30 )           │  pill REC di TENGAH atas, 30pt,
│   ┌──────────── ● lensa ─────────────┐   │  latar rgba(255,59,48,.92), dot putih
│   │                      [− 1.0× +]  │   │  8pt berkedip 1 Hz (opacity 1↔.35)
│   │ biasanya karena kurang exfoliasi │   │
│   │ dan…                             │   │  speed: −/+ 32pt + label; scrub tetap
│   └──────────────────────────────────┘   │
│                                          │
│                                          │  SEMUA chrome lain hilang
│                                          │
│                                          │
│   (⏸)           ╭──────╮                 │  jeda kiri 44pt (jika bisaJeda)
│   44            │  ■   │                 │  stop: kotak 30pt r8 REC
│                 ╰──────╯                 │
│                                          │
└──────────────────────────────────────────┘
```

- Pill pindah ke **tengah atas** (seperti Apple Camera), karena saat rekam tidak ada judul yang bersaing. Di 5 detik terakhir sebelum target, angka sisa berganti oren. Lewat target, latar jadi `OREN`.
- Speed prompter: tambah tombol **−/+ (langkah 0,1×)** di samping label, ala BIGVU. Scrub penggaris tetap ada. Kecepatan yang diubah saat rekam **disimpan** untuk take berikutnya (BIGVU).
- Kontrol sesuai 2.5.14: pill merah + dot berkedip + bar progres. Tiga indikator, tidak pernah disembunyikan.

### 2.4 PAUSED

```
┌──────────────────────────────────────────┐
│▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓│▓▓▓▓▓▓▓▓│░░░░░░░░░░░░░░░░░│  bar OREN, sekat baru di titik jeda
│                                          │
│           ( ❚❚ Dijeda · 00:18 )          │  pill latar OREN, ikon pause, no blink
│   ┌──────────────────────────────────┐   │
│   │ ═══ (grip aktif lagi)   − 1.0× + │   │  prompter diam; boleh digulir manual
│   │ dan kurang minum air putih…      │   │  buat mundur 1 kalimat
│   └──────────────────────────────────┘   │
│                                          │
│   (⌫)           ╭──────╮          (✓)    │  kiri: hapus segmen terakhir (BARU*)
│   44            │  ●   │          44     │  tengah: LANJUT (bulat merah lagi)
│ Hapus bagian    ╰──────╯       Selesai   │  kanan: SELESAI (dipindah dari kiri)
│                  Lanjut                   │  label 11pt di bawah tiap tombol
└──────────────────────────────────────────┘
```

- **Usulan:** "Selesai" (✓) pindah ke **kanan**, slot yang di idle berisi flip. Kiri dipakai "hapus bagian terakhir". Polanya mengikuti TikTok (X di samping shutter, ✓ di kanan).
- *Hapus segmen terakhir butuh rekaman per segmen + gabung (native compose), karena `toggleRecordingAsync` menjeda satu file. Ini **BESAR**. Kalau tidak dikerjakan, slot kiri dikosongkan dan ✓ tetap di kanan.
- Pill "Dijeda" berwarna oren. Hint teks bawah `Dijeda` jadi tidak perlu.

### 2.5 REVIEW (Preview)

```
┌──────────────────────────────────────────┐
│ (✕)        Pratinjau · 00:27       (🔊?)  │  ✕ = buang (konfirmasi tetap)
│                                          │
│                                          │
│                 ( ▶ )                    │  ikon play 64pt scrim .45 saat pause,
│               (video)                    │  hilang saat main
│                                          │
│                                          │
│ 00:03 ─────────────────────────── 00:27  │
│ ┃▌▌▌▌▌▌▌▌▌▌▌▌▌▌▌▌▌▌▌▌▌▌▌▌▌▌▌▌▌▌▌▌▌▌┃      │  filmstrip 48pt (dari 44), pegangan
│  Awal −0.1 + │ Akhir −0.1 +             │  kuning→BLUE 24pt, area gelap = dibuang
│  Geser pegangan buat motong               │
│                                          │
│ [ ⟲ Rekam ulang ]   [   Simpan ke Galeri ]│  ghost 52pt | primer BLUE 52pt flex 1.4
└──────────────────────────────────────────┘
```

- Pola Retake / Play / Use dari VivaVideo dan picker iOS sudah terpenuhi. Perubahannya kecil: ikon `arrow.counterclockwise` di "Rekam ulang", label primer jadi "Simpan ke Galeri" supaya jelas tujuannya, dan tombol play eksplisit di tengah (sekarang hanya "ketuk di mana saja").
- Konfirmasi buang sudah benar. Catatan: "Rekam ulang" juga lewat konfirmasi. Itu sudah tepat (mencegah kehilangan take bagus).

### 2.6 Gerak (spesifikasi)

| Elemen | Spesifikasi |
|---|---|
| Morph shutter | Satu `Animated.View`: `width/height` 62→30 dan `borderRadius` 31→8, spring `damping 20, stiffness 260` (±280ms, tanpa pantul). Karena `width` tidak bisa native driver: pakai `scale` (62→30 = 0.484) + `borderRadius` dikompensasi, atau Reanimated. Reduce Motion: crossfade 120ms. |
| Tekan shutter | scale 0.92 saat `pressIn` (spring cepat), **tanpa** meredup ke .55. Tombol utama tidak boleh terlihat "disabled" saat ditekan. Pakai `Tap tekan dim={1}`, target 0.92 (bukan 0.96, karena shutter besar butuh gerak lebih terasa). |
| Ring countdown | stroke ring 5pt berjalan 360° linear selama N detik (opsional; angka besar sudah cukup) |
| Angka countdown | tiap detik: `scale 1.25→1, opacity 0→1` 220ms ease-out; keluar `opacity→0` 150ms |
| Chrome hilang/muncul | fade 150ms (keluar) / 220ms (masuk), bukan instan. Layout tidak berubah (tetap `opacity`, sesuai prinsip "tombol rekam tidak boleh geser") |
| Dot REC | opacity 1↔0.35, 500ms tiap arah, loop. Reduce Motion: diam |
| Pill timer pindah posisi | jangan dianimasikan geser; crossfade 150ms antara pill idle (kanan) dan pill REC (tengah) |
| Haptic | countdown tiap angka: `selection`; mulai: `impact medium` (sebelum `recordAsync`); jeda/stop: **jangan andalkan** (audio session menekan haptic). Stop → `notification success` saat Preview tampil (sesi audio sudah lepas) |

---

## 3. Daftar perubahan vs RecordScreen sekarang

Urutan berdasarkan dampak per usaha. **BESAR** = butuh state baru, modul native, atau perubahan alur. **KECIL** = gaya/angka/satu komponen.

| # | Perubahan | Ukuran | Lokasi | Alasan / sumber |
|---|---|---|---|---|
| 1 | **Countdown 3-2-1** (chip ⏱ Mati/3/5/10, default 3s; angka 120pt CREAM; ketuk shutter/Batal = batal; prompter & rekam mulai **bersamaan** di nol) | BESAR | state baru `hitung` antara `mulai()` dan `mulaiRekam()`; chip di `styles.setelan` (~L1525) | Instagram 3-2-1, TikTok 3s/10s, BIGVU 5s. Creator Affili syuting sendiri dengan tripod, jadi tanpa countdown detik pertama tiap take berisi tangan yang turun dari tombol (biasanya dipotong di trim) |
| 2 | **Morph shutter** satu shape (bulat 62 → kotak 30 r8, spring ±280ms) menggantikan swap `shutter`/`shutterStop` | KECIL–SEDANG | L1617, styles L2098–2108 | Apple Camera, alldritt, gist Lipnik |
| 3 | Shutter ditekan: **scale 0.92 tanpa redup** (`Tap tekan dim={1}`); ukuran 78/62, ring 5pt | KECIL | L1601–1618 | Sekarang meredup ke .55 dan terlihat seperti disabled tepat di momen terpenting |
| 4 | **Haptic jeda/stop** dipindah: stop → `getarSukses` saat Preview muncul; jeda → visual saja (pill oren). Uji di device: kalau mau haptic saat rekam, butuh `setAllowHapticsAndSystemSoundsDuringRecording` (native, tidak diekspos expo-camera) dan risiko dengung masuk mic | KECIL | `selesaiRekam` L888, `toggleJeda` L911 | ZEGO/Zenn/DEV: iOS menekan haptic selama audio session merekam |
| 5 | Pill REC **tengah atas** saat rekam, latar `#FF3B30` .92, dot putih **berkedip 1 Hz**; idle cukup `00:30` di kanan | KECIL | `styles.timer` L1802–1815, JSX L1150 | Apple Camera (TidBITS), 2.5.14 |
| 6 | Satu warna per arti: jeda & lewat target = `OREN #F0A054` (ganti `#ffc63f` dan `rgba(220,120,20,.78)`); progres normal = `BLUE`; rekam = `#FF3B30` (ganti `#ff4d4d`) | KECIL | `garisJeda` L1752, `timerOver` L1812, `recDot`, `shutter` | Konsistensi palet app |
| 7 | Garis progres 7pt → **4pt**, sekat jeda putih .9 lebar 2pt (sekarang hitam .6, 3pt, kurang terlihat di atas BLUE) | KECIL | `GARIS` L88, `garisSekat` | TikTok bar tipis |
| 8 | Chrome hilang/muncul **fade 150/220ms** (bukan instan) dan dimulai saat countdown | KECIL | `styles.lenyap` dipakai di banyak tempat → ganti dengan satu `Animated.Value` `chrome` | Apple/Blackmagic chrome reduction. Tanpa fade, kemunculan lagi setelah stop terasa seperti kedipan |
| 9 | Speed prompter: tambah **−/+ 0,1×** di samping `1.0×` (scrub tetap); speed yang diubah saat rekam disimpan untuk take berikutnya (cek: `kunciSpeed` mungkin sudah `saveSpeed`) | KECIL | `speedBtnWrap` ~L1232 | BIGVU +/− saat rekam. Scrub butuh presisi jari yang sulit saat sedang bicara ke kamera |
| 10 | Default tinggi panel prompter **72% → ±42%** panggung, baris aktif di sepertiga atas, ukuran teks 22 → **24/34** dan baris aktif CREAM, baris lain 55% | KECIL | `defaultBox` di `lib/prompterBox.ts` L29, `blokBody` L1924 | Captions/PromptSmart: teks dekat lensa. Panel 72% membuat mata turun jauh dari lensa di akhir paragraf (eye-line). Hanya berlaku untuk user tanpa `loadBox` tersimpan |
| 11 | Saat **jeda**: "Selesai ✓" pindah ke kanan (slot flip), kiri untuk hapus segmen / kosong; label 11pt di bawah tombol (Lanjut / Selesai) | KECIL | bottom bar L1564–1662 | TikTok: X kiri, ✓ kanan. Label menghapus kebutuhan hint "Dijeda" |
| 12 | **Hapus segmen terakhir** (rekam per segmen → gabung di modul `video-tools`) | BESAR | `modules/video-tools` + logika `potong` | TikTok, Pause Camera. Nilai tinggi untuk "salah ngomong satu kalimat", tapi butuh native compose |
| 13 | Tombol sekunder 42 → **44pt** | KECIL | `roundBtn` L1764, `side` width | HIG 44pt |
| 14 | Label kecil "Rekam" di bawah shutter (idle) — opsional; aksesibilitas sudah ada lewat `accessibilityLabel` | KECIL | — | Membantu user baru |
| 15 | Preview: ikon play eksplisit 64pt saat pause, filmstrip 48pt, label "Simpan ke Galeri", ikon ⟲ di "Rekam ulang" | KECIL | `Preview.tsx` L185–317 | VivaVideo/iOS picker Retake·Play·Use |
| 16 | Tahan lama shutter = rekam **tanpa** countdown (power user) | KECIL | `onLongPress` di shutter | Pola hold TikTok/IG, dibalik fungsinya |
| 17 | Mulai/stop via **tombol volume** (`AVCaptureEventInteraction`) — sangat berguna di tripod / pakai remote Bluetooth | BESAR | modul native baru | Apple AVKit; BIGVU remote Bluetooth |
| 18 | Ikon `bolt.slash` untuk lampu mati (sekarang hanya beda opacity) | KECIL | chip lampu L1550 | SF Symbols / HIG Camera Control |
| 19 | Reduce Motion: morph → crossfade, dot tidak berkedip, angka countdown tanpa scale | KECIL | `AccessibilityInfo.isReduceMotionEnabled` (laporan B sudah menerapkan di VideoBox) | HIG Motion |

### Yang sudah benar (jangan diubah)
- Satu tombol tiga arti (mulai/stop/lanjut) dan "lanjut" di tombol besar saat jeda.
- Tombol jeda hanya muncul jika device sanggup.
- Chrome disembunyikan pakai `opacity` (layout tetap), shutter tidak pernah bergeser.
- Sekat jeda di bar progres (pola TikTok).
- Konfirmasi sebelum buang take dan sebelum rekam ulang script yang sudah direkam.
- Mirror mengatur file, preview dibalik terpisah (sesuai saran ScreensDesign: preview, script, dan file tidak boleh saling mewarisi transform tanpa aturan eksplisit).

---

## 4. Sumber utama
- App Review Guidelines 2.5.14 — https://developer.apple.com/app-store/review/guidelines/ ; contoh penolakan https://developer.apple.com/forums/thread/654120
- HIG Camera Control — https://developer.apple.com/design/human-interface-guidelines/camera-control
- HIG Playing haptics — https://developer.apple.com/design/human-interface-guidelines/playing-haptics
- HIG Buttons (44pt) — https://developer.apple.com/design/human-interface-guidelines/buttons
- MacRumors iOS 26 Camera — https://www.macrumors.com/guide/ios-26-camera-app/
- TidBITS (timer iPhone saat rekam) — https://tidbits.com/2018/05/23/tipbits-make-sure-your-iphone-is-capturing-video/
- alldritt record button — https://alldritt.micro.blog/2017/03/02/animated-record-button.html ; gist Lipnik — https://gist.github.com/EthanLipnik/cc5007e7c347eaa2b889e6af7f74348f ; klon 66pt — https://github.com/otusweb/iOS-camera-button
- Blackmagic Camera — https://software.blackmagicdesign.com/products/blackmagiccamera ; Videomaker review
- TikTok: topqlearn https://topqlearn.com/how-to-record-a-video-on-tiktok ; Filmora timer https://filmora.wondershare.com/video-editing/set-tiktok-countdown-time.html ; Artlist https://artlist.io/blog/how-to-record-hands-free-on-tiktok/
- Instagram Reels — https://about.fb.com/news/2020/08/introducing-instagram-reels/
- BIGVU FAQ — https://faq.bigvu.tv/en/article/c166bb/ ; App Store https://apps.apple.com/ca/app/id1124958568
- PromptSmart+ — https://apps.apple.com/app/promptsmart/id1526733375
- Captions AI teleprompter — https://captions.ai/features/ai-teleprompter
- ScreensDesign teleprompter UX — https://screensdesign.com/articles/mobile-teleprompter-scroll-recording-controls-ux/
- Haptic vs audio recording: ZEGO https://www.zegocloud.com/docs/faq/ios-haptic-feedback-issue ; Zenn https://zenn.dev/fromkk/articles/c79ebea77a813b ; DEV https://dev.to/maxnxi/haptic-feedback-and-avaudiosession-conflicts-in-ios-troubleshooting-recording-issues-2ocl
- Pause Camera — https://apps.apple.com/us/app/-/id1615222126

Batasan: CapCut, Teleprompter Premium (nama persis), dan ukuran pixel TikTok tidak ditemukan sumber tertulis yang andal. Angka Apple Camera berasal dari klon/pengamatan. Semua usulan ukuran perlu dicek di device fisik.
