# Lanjut di Mac

Catatan buat kamu-yang-nanti, pas udah pegang MacBook.

Ada tiga fitur video yang mentok di Windows/Expo Go, dan **ketiganya mentok di
hal yang sama**. Semuanya kebuka begitu kamu bisa build sendiri di Mac.

Ditulis lengkap sampai ke tempat nyantolnya di kode, biar nggak usah ngulang
riset dari nol — tinggal buka file ini, ikutin dari atas.

| # | Fitur | Yang dibutuhin |
|---|---|---|
| 1 | ⌫ hapus bagian setelah jeda (kayak TikTok) | nyambung klip |
| 2 | Trim beneran motong file (sekarang cuma kesimpen sebagai angka) | motong klip |
| 3 | Cut tengah / pisah video | motong + nyambung |

Satu modul native, tiga-tiganya kebuka.

---

## Yang nge-blok itu apa

**Bukan compiler, dan bukan Expo.** Yang nge-blok itu **Expo Go**.

Expo Go itu satu aplikasi jadi yang kamu unduh dari App Store. Isinya kumpulan
modul native yang **udah dikompilasi duluan sama tim Expo** — kamera, kalender,
video, notifikasi, semuanya udah di dalem. Kode JavaScript kita dikirim ke situ
lewat QR, dan Expo Go yang menjalankan.

Karena isinya udah dikunci waktu mereka build, **nggak ada tempat buat naruh
kode Swift kita**. Bukan gagal dikompilasi — emang nggak pernah ikut dikompilasi.

Yang kita butuh itu `AVAssetExportSession` dan `AVMutableComposition`, dua kelas
bawaan iOS buat motong & nyambung video. Nggak ada padanannya di JavaScript, dan
nggak ada satu pun paket Expo yang udah bungkus itu (`expo-video` cuma muter,
`expo-camera` cuma rekam).

## Solusinya: development build

Development build itu **Expo Go versi kita sendiri**.

Fungsinya sama persis — masih scan QR, masih hot reload, masih `npm start`. Beda
satu-satunya: dia dikompilasi dari kode kita, jadi modul native kita ikut masuk.

```
Expo Go              = app orang lain, modul native terkunci
Development build    = app kita sendiri, modul native bebas ditambah
```

**Projeknya tetep Expo.** Nggak pindah framework, nggak ada yang ditulis ulang.
Semua kode yang ada sekarang jalan apa adanya. Yang berubah cuma: kamu scan QR
ke app buatan sendiri, bukan ke Expo Go.

Sekali dibuild, kerjanya sehari-hari sama kayak sekarang.

---

## Langkahnya di MacBook

```bash
cd mobile
npx expo prebuild --platform ios   # bikin folder ios/ dari app.json
npx expo run:ios                   # kompilasi + pasang ke HP/simulator
```

Sesudah itu, harian tetep `npm start` seperti biasa.

**Soal sertifikat Apple:**

- **Apple ID gratis + Xcode** — bisa install ke HP sendiri, tapi sertifikatnya
  mati tiap **7 hari** dan harus di-install ulang. Cukup buat ngembangin.
- **Apple Developer berbayar ($99/tahun)** — sertifikat setahun, plus TestFlight.
  Toh ini wajib juga buat naik ke App Store nanti.

**Alternatif tanpa Mac:** EAS Build (`eas build --profile development --platform
ios`) ngompilasi di cloud, bisa dijalankan dari Windows. Tetep butuh akun Apple
Developer berbayar buat nandatanganinnya.

⚠️ **Sekali pindah ke development build, Expo Go nggak kepakai lagi** buat projek
ini. Bukan masalah — cuma perlu tau biar nggak bingung pas QR-nya nggak mau
kebuka di Expo Go.

---

## Apa aku harus pindah ke Swift?

**Nggak.** Appnya tetep TypeScript/React seluruhnya — nol baris ditulis ulang.

Yang ditambah cuma **satu file Swift**, semacam colokan adaptor: dia cuma ngasih
tau JavaScript "ada dua fungsi ini, panggil aja".

```
Kode TypeScript kamu       : ~12.300 baris  <- nggak ada yang berubah
Swift yang udah kamu pakai : ~12.750 baris  <- di node_modules, nggak pernah disentuh
Swift yang perlu ditambah  :    ~100 baris  <- kurang dari 1%
```

Kamu **udah** pakai belasan ribu baris Swift sekarang juga — `expo-camera`,
`expo-video`, `expo-media-library` semuanya Swift di dalemnya. Bedanya cuma yang
100 baris ini tinggal di folder projek, bukan di `node_modules`.

Dari sisi TypeScript, makenya persis kayak paket Expo lain:

```ts
import { potong, sambung } from './modules/video-tools';

const hasil = await potong(uri, 2.5, 18.0);
```

Struktur foldernya:

```
mobile/
├── App.tsx                      <- nggak disentuh
├── screens/ components/ lib/    <- nggak disentuh
└── modules/video-tools/
    ├── index.ts                 <- pembungkus TypeScript
    └── ios/VideoTools.swift     <- SATU file baru
```

---

## Yang perlu dibikin

Satu Expo Module lokal, kira-kira 100 baris Swift, dengan dua fungsi:

```ts
// Potong satu file jadi rentang [mulai, selesai] detik.
potong(uri: string, mulai: number, selesai: number): Promise<string>

// Sambung beberapa file jadi satu, urut.
sambung(uris: string[]): Promise<string>
```

Pakai **preset passthrough** (`AVAssetExportPresetPassthrough`) selama nggak ganti
resolusi — dia nyalin potongan stream tanpa render ulang, jadi cepet banget dan
mutunya nggak turun sama sekali.

## Tempat nyantolnya di kode sekarang

### Fitur 2 — trim beneran

[`screens/RecordScreen.tsx`](screens/RecordScreen.tsx), fungsi `simpan()`:

```ts
// SEKARANG — file utuh yang disalin, trim cuma dicatat sebagai angka
const asset = await MediaLibrary.Asset.create(uri);
updateScript(script.id, { assetId: asset.id, trimStart, trimEnd });

// NANTI
const dipotong = await potong(uri, trim.start, trim.end);
const asset = await MediaLibrary.Asset.create(dipotong);
```

Begitu ini jalan, `trimStart`/`trimEnd` di `lib/script.ts` **boleh dihapus** —
sekarang dua field itu cuma nyimpen niat yang nggak pernah kejadian, dan
`trimEnd` malah nggak pernah dibaca sama sekali.

### Fitur 1 — ⌫ hapus bagian setelah jeda

Ini yang paling banyak berubah, karena **cara jedanya ikut ganti**.

```
SEKARANG (satu file, jeda di dalemnya)
  rekam  -> recordAsync()          -> file mulai ditulis
  jeda   -> toggleRecordingAsync() -> berhenti nulis, file TETEP kebuka
  lanjut -> toggleRecordingAsync() -> lanjut nulis ke file yang SAMA
  stop   -> stopRecording()        -> satu file utuh

NANTI (satu file per potongan)
  rekam  -> recordAsync()   -> file 1
  jeda   -> stopRecording() -> file 1 DITUTUP
  lanjut -> recordAsync()   -> file 2
  ⌫      -> buang file terakhir dari daftar
  stop   -> sambung([file1, file2, ...]) -> satu video
```

Yang perlu disentuh:

- `toggleJeda()` — ganti dari `toggleRecordingAsync()` jadi stop + start baru
- state baru `klip: string[]` gantiin `potong: number[]`
- garis progres udah siap: sekat per jeda udah kegambar, tinggal ganti sumber
  datanya dari detik ke daftar klip
- tombol ⌫ baru, nongol **cuma waktu dijeda dan klipnya lebih dari satu**
- `simpan()` manggil `sambung()` dulu kalau klipnya lebih dari satu

**Untungnya: `toggleRecordingAsync` cuma ada di iOS 18+** (`@available(iOS 18.0,
*)` di sumber expo-camera), jadi sekarang jeda mati total di HP lama. Model
stop-lalu-mulai-baru jalan di **semua** versi iOS — jadi `bisaJeda` dan semua
percabangannya ikut kebuang.

### Fitur 3 — cut tengah

Nunggu 1 & 2 jalan. Sesudah itu tinggal: simpan beberapa rentang "yang disimpan",
`potong()` tiap rentang, terus `sambung()` hasilnya.

---

## Catatan tambahan dari evaluasi trim

Selain nggak motong file, UI trim yang sekarang punya dua masalah yang **bisa
dibenerin sekarang juga**, nggak usah nunggu build native:

1. **Pegangannya lari sendiri.** [`components/Preview.tsx`](components/Preview.tsx)
   baca titik awal dari `trimRef.current` yang disegerin tiap render, sementara
   `g.dx` itu jarak kumulatif — jadi kejumlah dua kali tiap event. Geser 60px
   hasilnya 21 detik, harusnya 6. Fixnya: catat titik awal sekali di
   `onPanResponderGrant`, jangan dibaca ulang pas gerak.

2. **Garis waktunya kosong** — nggak ada gambar videonya, jadi motongnya buta.
   `expo-video` punya `generateThumbnailsAsync()`, jadi filmstrip bisa dibikin
   **tanpa dependency baru**.
