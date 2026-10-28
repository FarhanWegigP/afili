# Lanjut di Mac

Catatan buat kamu-yang-nanti.

> **Judulnya agak nipu, dan sengaja nggak diganti biar nggak ilang dari ingatan.**
> Yang nge-blok itu **akun Apple Developer**, BUKAN MacBook. `eas build` bisa
> ngompilasi di cloud dari Windows. Lihat "Langkahnya: dua jalur" di bawah.

> **Status 2026-10-28 (pindah ke MacBook):** SDK 58, `expo-dev-client` +
> `eas.json` udah kepasang, dan modul `modules/video-tools` (potong + sambung)
> udah jadi — logikanya dites jalan di Mac pakai video beneran. Fitur 2 udah
> nyantol. Yang belum: build pertama di iPhone (nunggu Xcode), fitur 1, 3, 4, 5.
> Build lokal: `npm run ios:device`.

Ada lima hal yang mentok di Expo Go, dan **semuanya mentok di satu hal yang
sama**: nggak ada tempat buat naruh modul native. Semuanya kebuka sekali kamu
punya development build.

| # | Fitur | Yang dibutuhin |
|---|---|---|
| 1 | ⌫ hapus bagian setelah jeda (kayak TikTok) | nyambung klip |
| 2 | Trim beneran motong file (sekarang cuma kesimpen sebagai angka) | motong klip |
| 3 | Cut tengah / pisah video | motong + nyambung |
| 4 | Sign in with Apple | `expo-apple-authentication` |
| 5 | Login Google | `@react-native-google-signin` |

Nomor 1 sampai 3 kebuka sama satu modul native bikinan sendiri. Nomor 4 dan 5
cuma butuh dev build-nya, paketnya udah ada yang bikin.

Ditulis lengkap sampai ke tempat nyantolnya di kode, biar nggak usah ngulang
riset dari nol. Tinggal buka file ini, ikutin dari atas.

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

## Langkahnya: dua jalur, pilih satu

Yang nge-blok itu **akun Apple Developer**, bukan MacBook. Selama akunnya belum
ada, pegang Mac pun nggak bisa masang app ke HP lebih dari 7 hari.

### Jalur A: dari Windows, sekarang juga

`eas build` ngirim projek ke mesin macOS punya Expo, dibangun di sana, hasilnya
dikirim balik. Kamu nggak nyentuh Mac sama sekali.

```bash
npm i -g eas-cli
eas login
eas device:create                 # daftarin UDID iPhone kamu, sekali aja
eas build --profile development --platform ios
```

Kelar build, ada QR buat masang ke iPhone. Sesudah kepasang, harian tetep
`npm start` dari Windows kayak biasa.

**Kekurangannya:** ngantre (10 sampai 30 menit di paket gratis), dan nggak ada
simulator. Tapi buat kerjaan kamu itu justru nggak rugi, karena kamera, galeri,
sama Face ID emang nggak bisa dites bener di simulator.

### Jalur B: di MacBook

```bash
cd mobile
npx expo prebuild --platform ios   # bikin folder ios/ dari app.json
npx expo run:ios                   # kompilasi + pasang ke HP/simulator
```

Lebih cepet kalau lagi sering bolak-balik ngubah kode native, dan bisa buka
Xcode kalau ada error di lapisan Swift-nya.

**Soal sertifikat Apple:**

- **Apple ID gratis + Xcode** (cuma jalur B): bisa install ke HP sendiri, tapi
  sertifikatnya mati tiap **7 hari** dan harus di-install ulang.
- **Apple Developer berbayar ($99/tahun)**: sertifikat setahun, plus TestFlight.
  **Wajib** buat jalur A, dan wajib juga buat naik ke App Store nanti.

⚠️ **Sekali pindah ke development build, Expo Go nggak kepakai lagi** buat projek
ini. Bukan masalah, cuma perlu tau biar nggak bingung pas QR-nya nggak mau
kebuka di Expo Go.

---

## Login Google & Apple

Tombolnya **udah ada** di layar masuk, dan sekarang jujur bilang belum tersedia.
Begitu dev build jadi, tinggal nyambungin fungsinya.

### Kenapa dua-duanya, bukan Google doang

Pedoman App Store **4.8**: begitu app nawarin login sosial pihak ketiga, Apple
wajib ada juga sebagai pilihan setara. Jadi hitungannya bukan "pasang Google",
tapi "pasang Google plus Apple".

Kalau cuma mau satu, **Apple aja lebih hemat**: nggak ada kewajiban tambahan,
dan di iPhone konversinya lebih bagus karena sekali ketuk pakai Face ID.

### Yang perlu disiapin

| Di mana | Ngapain |
|---|---|
| Apple Developer | Bikin Bundle ID, nyalain capability **Sign in with Apple** |
| Google Cloud Console | Bikin project, bikin **OAuth Client ID tipe iOS** pakai Bundle ID yang sama |
| Google Consent Screen | Nama app, logo, email dukungan, **link kebijakan privasi** |
| Supabase | Authentication → Providers → nyalain Google, tempel Client ID & secret |
| `app.json` | Tempel URL scheme dari Google, plus paket `expo-apple-authentication` |

Jalur Google ke Supabase udah didukung penuh, jadi **nggak perlu nulis penukaran
token sendiri**. Tinggal `supabase.auth.signInWithIdToken`.

Kalau nanti bikin versi Android, itu **Client ID terpisah** lagi dan butuh sidik
jari SHA-1.

### Yang bisa dicicil dari Windows sekarang

- Bikin project di Google Cloud Console
- Nulis halaman kebijakan privasi (dibutuhin dua kali: sama Google, sama Apple)

---

## PR wajib sebelum submit App Store

Ini kepisah dari urusan native, dan **dua-duanya bisa dikerjain dari Windows
sekarang**. Dua-duanya juga alasan penolakan yang paling sering kejadian.

**1. Hapus akun dari dalam app** (pedoman 5.1.1(v)). App yang bisa bikin akun
wajib bisa hapus akun, di dalam app, tanpa disuruh email-emailan ke CS. Sekarang
`signUp` ada, `deleteAccount` nggak ada. Kerjaannya: satu tombol di setelan, satu
Edge Function yang manggil `auth.admin.deleteUser` (nggak bisa dari client, butuh
service key), plus hapus data lokal. Setengah hari.

**2. Kebijakan privasi.** Belum ada. Dibutuhin Apple maupun Google.

**3. "Pakai tanpa akun" jangan disembunyiin** (pedoman 5.1.1(i)). Fitur yang
nggak butuh akun nggak boleh dikunci di balik registrasi, dan app ini semua
script-nya emang disimpan di HP. Ini **udah beres**: tombol "Lewati" di pojok
kanan atas layar masuk.

**4. Kurangi Gerakan.** Udah beres juga, lihat `lib/gerakPelan.ts`.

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

## Yang perlu dibikin — ✅ udah jadi

Satu Expo Module lokal di `modules/video-tools`. Logika AVFoundation-nya di
`ios/VideoTools.swift` (sengaja tanpa import Expo, jadi bisa dites tanpa
Xcode: `swiftc -typecheck ios/VideoTools.swift`), lapisan Expo-nya tipis di
`ios/VideoToolsModule.swift`. Dari JS: `import * as videoTools from
'../modules/video-tools'` — cek `videoTools.tersedia` dulu, karena di Expo Go /
Android modulnya nggak ada. Dua fungsi:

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

### Fitur 2 — trim beneran ✅ (nunggu dites di iPhone)

Udah nyantol di `simpan()`: kalau modulnya ada dan user motong, file dipotong
dulu baru masuk Galeri, dan `trimStart`/`trimEnd` nggak dicatat (biar nggak
kepotong dua kali). Kalau modulnya nggak ada atau motongnya gagal, jatuh ke
cara lama. Dua field itu SENGAJA dipertahanin: masih dipakai jalur cadangan
Expo Go/Android, dan udah ada kolomnya di tabel `script` Supabase.

Catatan asli sebelum dikerjain:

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

Selain nggak motong file, UI trim dulu punya dua masalah yang nggak butuh
build native. **Dua-duanya udah beres** (SDK 58) — dicatat biar nggak dikerjain dua kali:

1. ✅ **Pegangannya lari sendiri.** [`components/Preview.tsx`](components/Preview.tsx)
   baca titik awal dari `trimRef.current` yang disegerin tiap render, sementara
   `g.dx` itu jarak kumulatif — jadi kejumlah dua kali tiap event. Geser 60px
   hasilnya 21 detik, harusnya 6. Fixnya: catat titik awal sekali di
   `onPanResponderGrant`, jangan dibaca ulang pas gerak.

2. ✅ **Garis waktunya kosong** — nggak ada gambar videonya, jadi motongnya buta.
   `expo-video` punya `generateThumbnailsAsync()`, jadi filmstrip bisa dibikin
   **tanpa dependency baru**. Sekarang ada filmstrip, dan videonya berhenti di
   frame titik potong selama pegangan digeser.
