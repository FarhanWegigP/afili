# A — Audit Kepatuhan App Store Review: Affili (iOS, Expo SDK 58)

Tanggal audit: 29 Nov 2026 · Cabang: `audit/ui-ux` · Read-only (kode app nggak diubah, nggak ada panggilan ke OpenAI/backend app).

Path relatif di bawah ini relatif ke `/Users/wegig/afili/mobile/` kecuali ditulis lain.

---

## 0. Ringkasan cepat

| # | Item | Verdict | Lokasi |
|---|---|---|---|
| 1 | Ikon app & splash masih ikon template Expo | **FAIL (MUST)** | `assets/icon.png`, `assets/splash-icon.png`, `app.json:8` |
| 2 | Nggak ada consent sebelum data dikirim ke OpenAI (5.1.2(i)) | **FAIL (MUST)** | `screens/CreateScriptScreen.tsx:240-269`, `lib/llm.ts:337-360` |
| 3 | Nggak ada tombol lapor hasil AI (1.2 sekarang menyebut "AI content creation apps") | **FAIL (MUST)** | `screens/CreateScriptScreen.tsx:780+` (kartu hasil) |
| 4 | Quest menjanjikan "kupon, bisa dituker pas paket Pro rilis" | **FAIL (MUST)** | `screens/QuestScreen.tsx:192` (+155, 163-165) |
| 5 | Hapus akun nggak mencabut token Sign in with Apple | **RISK (MUST)** | `supabase/functions/hapus-akun/index.ts:42-57`, `lib/auth.ts:296-340, 423-445` |
| 6 | Link privasi/S&K/support bergantung ke env yang di-gitignore; kalau kosong muncul label "Segera" & teks tanpa link | **RISK (MUST: cek env EAS)** | `lib/config.ts:70-73`, `screens/AkunScreen.tsx:126,375-382`, `screens/LoginScreen.tsx:384-391`, `.gitignore:34` |
| 7 | Purpose string foto menyesatkan (bilang dipakai AI, padahal nggak) & purpose kamera nggak lengkap | **FAIL (SHOULD, hampir MUST)** | `app.json:47,55-56,63` |
| 8 | String Reminders default bahasa Inggris, Reminders nggak dipakai | **RISK (SHOULD)** | `app.json:66-71` → `Info.plist:76-79` |
| 9 | Izin notifikasi diminta otomatis tanpa konteks | **RISK (SHOULD)** | `App.tsx:322-327`, `lib/notify.ts:121-127` |
| 10 | Gerbang izin kamera/mic: mic ditolak permanen = tombol mati | **RISK (SHOULD)** | `screens/RecordScreen.tsx:788-806` |
| 11 | Kebijakan privasi nggak menyebut Sign in with Apple | **RISK (SHOULD)** | `/Users/wegig/afili/legal/kebijakan-privasi.html:33,55` |
| 12 | Galeri: minta izin baca penuh cuma buat milih 1 foto | **RISK (SHOULD)** | `lib/image.ts:75-78` |
| 13 | Lupa password: link dibuka di laptop = buntu | **RISK (SHOULD)** | `lib/auth.ts:180-184, 200-210` |
| 14 | Privacy manifest kosong + label App Privacy | SHOULD | `ios/Affili/PrivacyInfo.xcprivacy` |
| 15 | Sign in with Apple: tombol native, di atas Google, tinggi sama | PASS | `screens/LoginScreen.tsx:337-359, 625-627` |
| 16 | 4.8 Login Services | PASS | idem |
| 17 | 5.1.1(v) bisa pakai tanpa login ("Lewati") + hapus akun di app | PASS | `screens/LoginScreen.tsx:205`, `screens/AkunScreen.tsx:190-213, 399-408`, `screens/HomeScreen.tsx:112` |
| 18 | 2.5.14 indikator rekam | PASS | `screens/RecordScreen.tsx:1150-1151, 1603-1616` |
| 19 | Kartu "SEGERA HADIR"/PRO PLAN | PASS (tersembunyi di balik flag) | `components/KartuSegera.tsx`, `lib/config.ts:82-83`, `screens/HomeScreen.tsx:256,309` |
| 20 | Brand TikTok di UI/ikon/aset | PASS (cuma di komentar & prompt internal) | lihat §2.9 |
| 21 | Izin kalender kontekstual | PASS | `lib/agenda.ts:66-73`, `screens/CreateScriptScreen.tsx:741-748` |

---

## 1. Teks pedoman (dikutip persis dari halaman resmi, diambil 29 Nov 2026)

Sumber: https://developer.apple.com/app-store/review/guidelines/

**1.1 Objectionable Content** — "Apps should not include content that is offensive, insensitive, upsetting, intended to disgust, in exceptionally poor taste, or just plain creepy."

**1.2 User-Generated Content** — "Apps that enable users to create, generate, upload, share, or otherwise contribute content present particular challenges, including intellectual property infringement, nonconsensual intimate imagery, and anonymous bullying. This includes social media, user-generated content platforms, and AI content creation apps. To prevent abuse, such apps must include:
- A method for filtering objectionable material from being posted to the app
- A mechanism to report offensive content and timely responses to concerns
- The ability to block abusive users from the service
- Published contact information so users can easily reach you"

"It is your responsibility to remove content that violates this guideline, your terms of service, or your community standards. Developers who fail to implement appropriate safeguards or fail to remediate identified violations after notice may be considered in violation of the Developer Code of Conduct."

> **Perubahan 2026:** frasa "AI content creation apps" ditambahkan ke 1.2 pada update 16 Okt 2026 (fokus ke NCII/deepfake & fitur tersembunyi "bait-and-switch"). Ada juga update Juni 2026 (WWDC) yang mengetatkan aturan app berkualitas rendah. Artinya: Affili, sebagai app pembuat konten pakai AI, sekarang jelas masuk ruang lingkup 1.2.

**2.1(a) App Completeness** — "Submissions to App Review ... should be final versions with all necessary metadata and fully functional URLs included; placeholder text, empty websites, and other temporary content should be scrubbed before submission. Make sure your app has been tested on-device for bugs and stability before you submit it, and include demo account info (and turn on your back-end service!) if your app includes a login."

**2.3.1(a)** — "...marketing your app in a misleading way, such as by promoting content or services that it does not actually offer ... is grounds for removal..."

**2.3.7** — "Choose a unique app name, assign keywords that accurately describe your app, and don't try to pack any of your metadata with trademarked terms, popular app names, pricing information, or other irrelevant phrases just to game the system."

**2.3.8** — "...Remember to ensure your metadata, including app name and icons (small, large, Apple Watch app, alternate icons, etc.), are similar to avoid creating confusion."

**2.5.14** — "Apps must request explicit user consent and provide a clear visual and/or audible indication when recording, logging, or otherwise making a record of user activity. This includes any use of the device camera, microphone, screen recordings, or other user inputs."

**3.1.1** — "If you want to unlock features or functionality within your app, (by way of example: subscriptions, in-game currencies, game levels, access to premium content, or unlocking a full version), you must use in-app purchase. Apps may not use their own mechanisms to unlock content or functionality, such as license keys, augmented reality markers, QR codes, cryptocurrencies and cryptocurrency wallets, etc."

**4.0 Design** — "...the following are minimum standards for approval to the App Store. ... Apps that stop working or offer a degraded experience may be removed from the App Store at any time."

**4.1(c)** — "You cannot use another developer's icon, brand, or product name in your app's icon or name, without approval from the developer."

**4.2 Minimum Functionality** — "Your app should include features, content, and UI that elevate it beyond a repackaged website. If your app is not particularly useful, unique, or "app-like," it doesn't belong on the App Store."

**4.8 Login Services** — "Apps that use a third-party or social login service (such as ... Google Sign-In ...) to set up or authenticate the user's primary account with the app must also offer as an equivalent option another login service with the following features: the login service limits data collection to the user's name and email address; the login service allows users to keep their email address private as part of setting up their account; and the login service does not collect interactions with your app for advertising purposes without consent."

**5.1.1(i) Privacy Policies** — "All apps must include a link to their privacy policy in the App Store Connect metadata field and within the app in an easily accessible manner. The privacy policy must clearly and explicitly: Identify what data, if any, the app/service collects, how it collects that data, and all uses of that data. Confirm that any third party with whom an app shares user data ... will provide the same or equal protection of user data ... Explain its data retention/deletion policies and describe how a user can revoke consent and/or request deletion of the user's data."

**5.1.1(ii) Permission** — "Apps that collect user or usage data must secure user consent for the collection ... Apps must also provide the customer with an easily accessible and understandable way to withdraw consent. Ensure your purpose strings clearly and completely describe your use of the data."

**5.1.1(iv) Access** — "Apps must respect the user's permission settings and not attempt to manipulate, trick, or force people to consent to unnecessary data access. ... Where possible, provide alternative solutions for users who don't grant consent."

**5.1.1(v) Account Sign-In** — "If your app doesn't include significant account-based features, let people use it without a login. If your app supports account creation, you must also offer account deletion within the app."

**5.1.2(i)** (revisi 13 Nov 2025) — "Unless otherwise permitted by law, you may not use, transmit, or share someone's personal data without first obtaining their permission. You must provide access to information about how and where the data will be used. You must clearly disclose where personal data will be shared with third parties, including with third-party AI, and obtain explicit permission before doing so. ... Your app may not require users to enable system functionalities (such as push notifications, location services, tracking) in order to access functionality, content, use the app, or receive monetary or other compensation..."

**5.2 / 5.2.1** — "Make sure your app only includes content that you created or that you have a license to use." / "Don't use protected third-party material such as trademarks, copyrighted works, or patented ideas in your app without permission, and don't include misleading, false, or copycat representations, names, or metadata in your app bundle or developer name."

**5.2.2** — "If your app uses, accesses, monetizes access to, or displays content from a third-party service, ensure that you are specifically permitted to do so under the service's terms of use."

### Teks penolakan nyata untuk 5.1.2(i) AI (forum Apple, thread 815109)
> "The app appears to share the user's personal data with a third-party AI service but the app does not clearly explain what data is sent, identify who the data is sent to, and ask the user's permission before sharing the data. ... Disclose what data will be sent · Specify who the data is sent to · Obtain the user's permission before sending data · Identify in the privacy policy what data the app collects ..."

### Halaman pendukung Apple lain
- **Offering account deletion**: "Offer to delete the entire account record, along with associated personal data. ... only offering to temporarily deactivate or disable an account is insufficient." dan "**Apps that support Sign in with Apple should use the Sign in with Apple REST API to revoke user tokens.**"
- **TN3194**: "The Token revocation endpoint (/auth/revoke) is the only way to programmatically invalidate user tokens ... If you don't have the user's refresh token, access token, or authorization code, you must still fulfill the user's account deletion request ... If the manual token revocation isn't completed, the next time the user authenticates ... they won't be presented with the initial authorization flow to enter their full name, email address..."
- **HIG Sign in with Apple**: "Prominently display a Sign in with Apple button. Make a Sign in with Apple button no smaller than other sign-in buttons, and avoid making people scroll to see the button." Ukuran minimum: lebar 140pt, tinggi 30pt, margin ≥ 1/10 tinggi tombol. Corner radius boleh diubah sampai bentuk kapsul. Tinggi default/rekomendasi iOS 44pt.
- **HIG Onboarding**: "If your app or game needs access to private data or resources before it can function, consider integrating the permission request into your onboarding flow ... Otherwise, present a permission request when people first access the specific function that relies on private data or resources." "If it makes sense to offer a separate tutorial, consider making it optional."
- **HIG Privacy**: "Request permission only when your app clearly needs access ... Ideally, wait to request permission until people actually use an app feature that requires access." "Avoid requesting permission at launch unless the data or resource is required for your app to function." "Write copy that clearly describes how your app uses the ability ... Aim for a brief, complete sentence ... Use sentence case, avoid passive voice, and include a period at the end." (Larangan tombol "Allow" di layar pra-izin ada di bagian App Tracking Transparency.)

### Pola consent AI di dunia nyata (rangkuman sumber sekunder + teks penolakan di atas)
- Sebut **nama penyedia** (mis. "OpenAI"), bukan "penyedia layanan".
- Daftar **data apa** yang dikirim, dan **apa yang TIDAK** dikirim.
- Tampil **sebelum pengiriman pertama**, tepat saat user mencet tombol AI (in-context), bukan dikubur di S&K atau di halaman daftar.
- Dua tombol yang sama jelasnya (setuju / nggak); kalau nolak, app tetap bisa dipakai (jalur manual).
- Ada tempat **mencabut** persetujuan di Setelan, dan kebijakan privasi diperbarui (Affili udah: `legal/kebijakan-privasi.html:54`).

---

## 2. Audit kode per item

### 2.1 Ikon app & splash = aset template Expo — **FAIL, MUST FIX** (2.1(a), 2.3.8, 4.1/5.2.1)
- `assets/icon.png` (dipakai `app.json:8`) dan `ios/Affili/Images.xcassets/AppIcon.appiconset/App-Icon-1024x1024@1x.png` dua-duanya ikon contoh Expo (chevron biru di atas grid garis bantu). Saya buka filenya dan cek visual.
- `assets/splash-icon.png` = gambar grid + lingkaran dari template. `app.json` juga nggak punya konfigurasi `expo-splash-screen`.
- Risikonya: "placeholder ... temporary content" (2.1), dan ikon milik developer lain (Expo) (4.1(c)/5.2.1). Ini salah satu alasan reject paling gampang ketahuan.
- **Fix:** bikin ikon 1024×1024 orisinal (tanpa transparansi, tanpa sudut membulat, tanpa logo/warna khas TikTok), ganti `assets/icon.png`; tambahkan plugin `["expo-splash-screen", { "image": "./assets/splash-affili.png", "backgroundColor": "#F7F3EA", "imageWidth": 200 }]`; samakan ikon yang diupload di App Store Connect.

### 2.2 Data ke AI pihak ketiga tanpa consent — **FAIL, MUST FIX** (5.1.2(i), 5.1.1(ii))
**Apa yang dikirim dan kapan:**
- Pemanggilan AI pertama: user mencet "Buat script" → `generate()` di `screens/CreateScriptScreen.tsx:240`, terus `generateScripts()` di `:269`, yang di `lib/llm.ts:356` manggil `analyzeProduct()`. Payload `{ messages }` dikirim ke `${SUPABASE.url}/functions/v1/llm` (`lib/llm.ts:119-133`), dan server meneruskannya ke OpenAI (`supabase/functions/llm/index.ts:50,101`, model default `gpt-4.1`).
- Isinya: **nama produk, kategori, catatan bebas** (`lib/analyze.ts:100-104`), plus **durasi & gaya bahasa** dan script sebelumnya (`lib/llm.ts:374-384` lewat `buildMessages`). Catatan bebas bisa memuat data pribadi apa saja yang diketik user.
- **Foto produk TIDAK dikirim.** `fotoId` cuma disimpan di HP (`lib/image.ts`, `lib/syncMap.ts:46-48` `LOKAL_SAJA`), dan nggak ada `image_url`/base64 di prompt. Email dan nama juga nggak ikut ke OpenAI. Token sesi cuma dipakai Supabase.
- Tamu ("Lewati") yang pakai AI dibikinin **akun anonim Supabase** (`lib/llm.ts:92-108`). Jadi data tamu juga keluar dari HP, dan tamu juga butuh consent.
- Satu-satunya disclosure sekarang ada di kebijakan privasi (`legal/kebijakan-privasi.html:54`) dan di centang S&K waktu daftar. Persis pola yang ditolak di thread forum 815109.

**Desain alur consent (persis):**

1. **Kapan:** saat user pertama kali mencet **"Buat script"** di mode AI, **sebelum** `simpanFoto`/`generateScripts` (sisipkan cek di `CreateScriptScreen.tsx:252`, setelah validasi produk/kategori). Berlaku untuk akun maupun tamu. Jangan diselipin ke onboarding atau ke halaman daftar.
2. **Bentuk:** bottom sheet/modal sendiri (bukan cuma `Alert`), dua tombol sama besar.
3. **Teks (Bahasa Indonesia santai):**

   > **Sebelum AI bikinin script-mu**
   >
   > Biar bisa nulis script, Affili ngirim info ini ke **OpenAI** (penyedia AI di Amerika Serikat) lewat server Affili:
   > • Nama produk dan kategorinya
   > • Catatan yang kamu tulis
   > • Durasi dan gaya bahasa yang kamu pilih
   >
   > Yang **nggak** dikirim: email, nama akun, foto produk, dan video kamu.
   > OpenAI nggak pakai data ini buat melatih model mereka. Jadi jangan tulis data pribadi (nomor HP, alamat) di catatan ya.
   >
   > Kamu bisa matiin ini kapan aja di **Akun → Privasi & AI**. [Baca Kebijakan Privasi]
   >
   > [ **Setuju & buat script** ]   [ **Nggak dulu** ]

4. **Kalau setuju:** simpan `setelan.aiSetuju = { versi: 1, at: ISO }` (lokal, plus sinkron ke profil kalau akunnya beneran). Lanjut generate. Kalau isi teks consent berubah (provider ganti, atau ada data baru seperti foto), naikkan `versi` supaya sheet muncul lagi.
5. **Kalau nolak:** **nggak ada request sama sekali** (termasuk `signInAnonymously`). Tutup sheet, tampilkan toast: *"Oke, nggak ada yang dikirim. Kamu tetap bisa nulis script sendiri."* lalu pindah ke tab **Tulis sendiri**. Tombol "Buat script" mode AI tetap ada; kalau dipencet lagi, sheet-nya muncul lagi.
6. **Cabut:** di `screens/AkunScreen.tsx`, tambahkan seksi **"Privasi & AI"** (di atas "Bantuan", sekitar `:372`):
   - Saklar **"Kirim data ke AI (OpenAI)"**. Sub-teks: *"Dipakai buat bikin script. Kalau dimatiin, kamu tetap bisa nulis script sendiri."*
   - Kalau dimatiin: hapus `aiSetuju`. Generate berikutnya akan munculin sheet lagi.
   - Baris "Kebijakan privasi" pindah ke seksi ini.
7. **Teks kecil di bawah CTA AI** (`CreateScriptScreen.tsx:763`), selalu tampil: *"Script dibikin AI dari OpenAI. Hasilnya bisa keliru, cek dulu sebelum dipakai."*
8. **Review Notes ASC:** sebutkan "AI consent sheet appears on first tap of 'Buat script'; revoke at Akun → Privasi & AI."

### 2.3 Lapor hasil AI / moderasi — **FAIL, MUST FIX** (1.2, berlaku sejak update 16 Okt 2026)
- Nggak ada mekanisme lapor di UI. `grep` "Laporkan|lapor|report" di `screens/` & `components/` hasilnya nol. Tabel `public.laporan` (`supabase/migrations/0001_chatbot.sql:23-29`) sudah ada, tapi dikunci tanpa policy dan nggak dipakai app.
- Nggak ada filter/moderasi input maupun output di `supabase/functions/llm/index.ts`. Yang ada cuma instruksi di system prompt.
- Kontak publik: email support ada di Akun (`AkunScreen.tsx:379-383`), asal env-nya terisi (lihat 2.6).
- Blokir user: nggak relevan karena nggak ada konten antar-user. Tulis itu di Review Notes.
- **Fix:**
  - Di tiap kartu hasil AI (`CreateScriptScreen.tsx` sekitar `:780-870`, dan di detail script di Kalender) tambahkan aksi **"Laporkan hasil"**. Sheet-nya:
    > **Ada yang salah sama script ini?**
    > ○ Isinya kasar atau nggak pantas
    > ○ Klaim palsu / menyesatkan soal produk
    > ○ Lainnya (tulis singkat)
    > [ Kirim laporan ]
    > *Laporanmu kami cek maksimal 2×24 jam. Script ini bakal kami sembunyikan dari daftar kamu.*
  - Backend: edge function `lapor` (pakai service key) yang insert ke `laporan` (isi script + alasan + user_id). Atau tambah policy RLS `insert` untuk `auth.uid() = user_id`. Fallback offline: `mailto:` ke support.
  - Filter: jalankan OpenAI Moderation (`omni-moderation-latest`, gratis) di edge function `llm`, ke input user dan ke output, sebelum dikembalikan. Kalau kena, balikin `{error:'moderasi'}` → *"Isi produk/catatanmu kena filter konten. Ubah sedikit lalu coba lagi."* (Ini desain saja. Jangan dites ke OpenAI tanpa izin pemilik.)
  - Tambahkan pasal "Konten yang dilarang & cara melapor" di `legal/syarat-ketentuan.html` (sekarang `:45` cuma menyebut larangan umum).

### 2.4 Hadiah quest "dituker pas paket Pro rilis" — **FAIL, MUST FIX** (2.1(a), 2.3.1(a), 3.1.1)
- `screens/QuestScreen.tsx:192`: *"Tiap {N} hari beruntun dapet 1 kupon, bisa dituker pas paket Pro rilis."* Juga `:155` ("hari lagi ke kupon berikutnya"), `:163-165` ("Hadiah streak", "kupon kekumpul"), dan ikon hadiah `:178`.
- Ini menjanjikan fitur berbayar yang belum ada (placeholder/"segera"). Kalau nanti kupon itu membuka fitur Pro di luar IAP, kena 3.1.1 juga.
- **Fix (copy):** ganti "kupon" jadi pencapaian kosmetik tanpa nilai tukar:
  - `:163` → "Lencana streak"
  - `:165` → `${n} lencana kekumpul` / "belum ada lencana"
  - `:155` → `${sisa} hari lagi ke lencana berikutnya`
  - `:192` → *"Tiap {N} hari beruntun kamu dapet 1 lencana. Kumpulin buat buktiin kamu konsisten ngonten!"*
  - Kalau nanti Pro rilis lewat IAP, diskon harus pakai offer code / promotional offer StoreKit.

### 2.5 Hapus akun & pencabutan token Apple — **RISK, MUST FIX**
- Bisa dijangkau: avatar Home (`screens/HomeScreen.tsx:112`) → Akun → **Hapus akun** (`screens/AkunScreen.tsx:399-408`), ada konfirmasi (`:190-213`), dan benar-benar dihapus di server (`supabase/functions/hapus-akun/index.ts:42-57`: Storage + `auth.admin.deleteUser`, cascade). Tamu juga bisa hapus (`lib/auth.ts:431-438`). Yang ini **PASS**.
- **Kurang:** nggak ada panggilan ke `https://appleid.apple.com/auth/revoke`. `signInWithApple` (`lib/auth.ts:296-340`) cuma memakai `identityToken`. `authorizationCode` dibuang, dan refresh token Apple nggak pernah disimpan. Halaman Apple "Offering account deletion" bilang app dengan SIWA "**should** use the Sign in with Apple REST API to revoke user tokens". Reviewer biasanya menguji pakai akun Apple, dan penolakan 5.1.1(v) karena token nggak dicabut cukup sering terjadi.
- **Fix (paling sederhana, tanpa nyimpen token):**
  1. Di `hapusAkun()` (`lib/auth.ts:423`), kalau `u.penyedia === 'apple'`, panggil `AppleAuthentication.signInAsync({ requestedScopes: [] })` lagi buat dapat `authorizationCode` baru. Teks sebelum lembar Apple muncul: *"Konfirmasi sekali lagi pakai Apple biar akses Affili ke Apple ID kamu ikut dicabut."*
  2. Kirim `{ appleCode }` di body `hapus-akun`.
  3. Di edge function: buat `client_secret` JWT (ES256, Team ID, Key ID, `.p8` di secrets), POST ke `/auth/token` (`grant_type=authorization_code`) → dapat `refresh_token`, lalu POST ke `/auth/revoke` (`token_type_hint=refresh_token`), baru `deleteUser`. Kalau revoke gagal, tetap hapus akunnya (TN3194: "you must still fulfill the user's account deletion request").
  4. Alternatif: simpan `authorizationCode` waktu login → tukar jadi refresh token di server, simpan di tabel privat.
- Teks konfirmasi (`AkunScreen.tsx:195`) sudah jelas. Opsional ditambah: *"...Akses Affili ke Apple ID-mu juga dicabut."*

### 2.6 Link privasi/S&K/support & label "Segera" — **RISK, MUST verifikasi** (5.1.1(i), 2.1(a))
- URL dibaca dari env (`lib/config.ts:70-73`). Nilainya cuma ada di `mobile/.env`, yang di-gitignore (`.gitignore:34`). EAS build hanya membawa env dari **EAS Environment** profil `production` (`eas.json` → `"environment": "production"`).
- Kalau env itu kosong di EAS:
  - Login: "Syarat & Ketentuan"/"Kebijakan Privasi" cuma teks tebal, bukan link (`screens/LoginScreen.tsx:384-391`).
  - Akun: baris privasi/S&K/support redup dengan label **"Segera"** (`screens/AkunScreen.tsx:126, 375-382`). Ini placeholder (2.1) dan link privasi nggak ada di app (5.1.1(i)).
- Kalau sudah terisi: URL `https://farhanwegigp.github.io/afili/kebijakan-privasi.html` & `syarat-ketentuan.html` hidup (HTTP 200 saat dicek). Isinya sudah menyebut OpenAI, retensi, dan cara hapus akun. **PASS**.
- **Fix:** jalankan `eas env:list --environment production` dan pastikan `EXPO_PUBLIC_PRIVACY_URL`, `EXPO_PUBLIC_TERMS_URL`, `EXPO_PUBLIC_SUPPORT_EMAIL` terisi, sedangkan `EXPO_PUBLIC_KARTU_SEGERA` **nggak** di-set. Lebih aman lagi: kasih fallback hard-coded ke URL GitHub Pages di `config.ts`, supaya nggak pernah jatuh ke "Segera". Juga hapus cabang `segera` dari `Baris`.

### 2.7 Purpose string (NS*UsageDescription) — campuran
Sumber: `app.json` plugins → hasil prebuild `ios/Affili/Info.plist` (folder `ios/` di-gitignore, jadi EAS selalu regenerate dari `app.json`).

| Key | String sekarang | Verdict | Masalah | Usulan |
|---|---|---|---|---|
| NSCameraUsageDescription | "Affili pakai kamera buat ngerekam video sambil kamu baca script." (`app.json:47`; string `expo-image-picker` di `:56` kalah/ketimpa) | **RISK** | Kamera juga dipakai buat **motret produk** (`lib/image.ts:86-88`). Kalau user pertama kali mencet "Motret", alasannya nggak nyambung, jadi nggak "completely describe" (5.1.1(ii)). | Pakai satu string yang sama di **kedua** plugin: *"Affili pakai kamera buat ngerekam video kontenmu dan motret produk yang mau kamu bikinin script."* |
| NSMicrophoneUsageDescription | "Affili pakai mikrofon buat ngerekam suara di videomu." | PASS | — | — |
| NSPhotoLibraryUsageDescription | "Affili baca foto produkmu buat bikin scriptnya lebih nyambung sama barangnya." (`app.json:55`) | **FAIL** | **Menyesatkan**: fotonya nggak pernah dikirim ke AI, cuma jadi pengingat (`CreateScriptScreen.tsx:552` "Buat pengingat pas syuting."). Izin baca galeri juga dipakai buat **muter ulang video rekaman** (`lib/video.ts:34`), dan itu nggak disebut. | Samakan di `expo-image-picker.photosPermission` & `expo-media-library.photosPermission`: *"Affili buka galeri buat nampilin foto produk yang kamu pilih dan muter ulang video yang udah kamu rekam."* |
| NSPhotoLibraryAddUsageDescription | "Affili nyimpen hasil rekamanmu ke galeri." | PASS | — | — |
| NSCalendarsUsageDescription / FullAccess | "Affili nyimpen jadwal shooting kamu ke kalender HP biar nggak kelewat." | PASS | Full access memang perlu (`getCalendarsAsync`, `updateEventAsync` di `lib/agenda.ts:31-34,79`). Diminta in-context (`agenda.ts:67`, centang "Simpan ke Kalender HP"). | Opsional: *"...dan memperbarui jadwalnya kalau kamu ubah."* |
| NSRemindersUsageDescription / FullAccess | "Allow $(PRODUCT_NAME) to access your reminders" (`Info.plist:76-79`) | **RISK** | Default bahasa Inggris dari plugin `expo-calendar` (`node_modules/expo-calendar/plugin/build/withCalendar.js`: `REMINDERS_USAGE`). **Reminders nggak dipakai**: `requestRemindersPermissionsAsync`/`EntityTypes.REMINDER` nggak ada di kode. `syncReminders` di `lib/notify.ts` itu notifikasi lokal, bukan EventKit Reminders. | Lihat di bawah. |
| NSLocalNetworkUsageDescription | "Expo Dev Launcher uses the local network…" | NICE | Dari `expo-dev-client`. Prompt-nya nggak muncul di build Release, tapi key ini ikut ke plist. | Opsional: keluarkan `expo-dev-client` dari build production, atau override string-nya ke bahasa Indonesia. |

**Cara memperbaiki Reminders (Expo SDK 58):**
- Dokumen v58 (`docs.expo.dev/versions/v58.0.0/sdk/calendar`) cuma menyebut `remindersPermission` sebagai string. Di source `@expo/config-plugins/build/ios/Permissions.js:43-45` ada `if (permissions[permission] === false) delete infoPlist[permission]`, jadi `"remindersPermission": false` **menghapus** kedua key itu.
- Tapi binary `expo-calendar` masih mereferensikan API reminders EventKit, jadi ada kemungkinan upload kena email ITMS-90683 "Missing purpose string".
- **Rekomendasi aman:** isi string jujur berbahasa Indonesia, jangan dihapus:
  ```json
  ["expo-calendar", {
    "calendarPermission": "Affili nyimpen jadwal shooting kamu ke kalender HP biar nggak kelewat.",
    "remindersPermission": "Affili nggak pakai app Pengingat. Jadwal shooting cuma disimpan ke Kalender."
  }]
  ```
  Kalau mau dihapus (`false`), cek email dari App Store Connect setelah upload pertama. Kalau datang ITMS-90683, balik ke opsi string.

### 2.8 Waktu minta izin notifikasi — **RISK, SHOULD FIX** (HIG Privacy; 5.1.1(iv))
- `App.tsx:322-327` jalanin `syncReminders(scripts)` tiap `scripts` berubah. `lib/notify.ts:121-127` langsung manggil `ensurePermission()` → `requestPermissionsAsync()` begitu ada script berjadwal di masa depan.
- Akibatnya: prompt sistem muncul **otomatis** di tengah layar hasil generate (setelah script pertama masuk), atau **saat app dibuka** oleh user lama, tanpa penjelasan. Sudah lebih baik daripada minta saat login, tapi belum in-context.
- Pengingat nggak dijadikan syarat buat fitur apa pun (PASS untuk 5.1.2(i) "may not require ... push notifications").
- **Fix:** jangan minta dari efek global. Setelah script pertama tersimpan dengan tanggal, tampilkan kartu/sheet kecil:
  > **Mau diingetin sebelum syuting?**
  > Affili bisa kirim notif {jeda} sebelum jadwal syutingmu.
  > [ Ingetin aku ]   [ Nanti aja ]

  Baru di "Ingetin aku" panggil `requestPermissionsAsync`. Saklar "Ingetin sebelum syuting" di Akun (`AkunScreen.tsx:314-317`) juga harus memicu prompt yang sama. Ubah `syncSekarang` supaya cuma **cek** `getPermissionsAsync()`, bukan meminta.

### 2.9 Brand TikTok — **PASS** (4.1(c), 5.2.1, 2.3.7)
- Teks UI: "TikTok" cuma muncul di komentar kode (`screens/RecordScreen.tsx:5,276,421,939`, `screens/CreateScriptScreen.tsx:144`, `lib/video.ts:8`, `lib/caption.ts:20,26`) dan di prompt sistem internal (`lib/analyze.ts:55`). Dua-duanya nggak tampil ke user.
- Aset: gambar onboarding `assets/onboarding/text1-6.webp` (sudah saya buka) nggak memuat TikTok. Maskot orisinal. Ikon sekarang ikon Expo, bukan TikTok (lihat 2.1).
- **Catatan metadata:** di nama app, subjudul, keyword, dan screenshot ASC jangan pakai "TikTok"/"TikTok Shop" sebagai brand, dan jangan pakai logo/note musik atau warna cyan-magenta khasnya. Penyebutan deskriptif di deskripsi ("buat kreator affiliate di platform video pendek, termasuk TikTok Shop") masih aman. Hindari kesan "official partner".

### 2.10 Indikator perekaman — **PASS** (2.5.14)
- Ada layar pra-izin + prompt sistem (`screens/RecordScreen.tsx:788-806`). Saat merekam muncul titik merah + timer (`:1150-1151`), garis progres di atas (`:412-425`), tombol shutter berubah jadi stop (`:1616`), dan kontrol lain disembunyikan (`:1121-1136`). iOS juga menampilkan indikator kamera/mic sistem.
- **Bug kecil (SHOULD):** `permanen` cuma melihat `cameraPerm.canAskAgain` (`:789`). Kalau kamera diizinkan tapi **mikrofon ditolak permanen**, tombol "Kasih izin" manggil `requestMicPerm()` yang nggak ngapa-ngapain, dan user buntu. Fix: `const permanen = (cameraPerm && !cameraPerm.granted && !cameraPerm.canAskAgain) || (micPerm && !micPerm.granted && !micPerm.canAskAgain);`.
- NICE: label "Kasih izin" bisa diganti "Lanjut". Larangan HIG soal tombol "Allow" di layar pra-izin secara harfiah cuma buat ATT, tapi "Lanjut" lebih aman.

### 2.11 Placeholder / "segera hadir" / PRO — **PASS dengan syarat**
- `components/KartuSegera.tsx` (News, PRO PLAN, Master Class, label "SEGERA HADIR") hanya dirender kalau `FITUR.kartuSegera` (`lib/config.ts:82-83`, `screens/HomeScreen.tsx:256-260, 309-310`) = env `EXPO_PUBLIC_KARTU_SEGERA === '1'`. Pastikan nggak di-set di EAS production. Lebih aman lagi: hapus import-nya dari Home sebelum submit, supaya nggak ada kemungkinan bocor.
- Tetap **FAIL**: teks "paket Pro rilis" di Quest (2.4) dan label "Segera" di Akun kalau env kosong (2.6).
- Jalan pintas dev `lib/devJalan.ts` dijaga `__DEV__` (`App.tsx:350-352`). PASS.

### 2.12 Sign in with Apple & 4.8 — **PASS**
- Tombol native `AppleAuthenticationButton` (gaya BLACK, judul SIGN_IN/SIGN_UP diatur sistem), **di atas** Google, tinggi sama 52pt (`screens/LoginScreen.tsx:337-359`, styles `:625-627`), corner radius 26 (kapsul, diizinkan HIG), lebar penuh (> 140pt), tanpa perlu scroll setelah "atau". Meminta scope nama + email; email bisa disembunyikan (Hide My Email) karena native.
- Teks persetujuan untuk Apple/Google ada di `:363-366`.
- NICE: pastikan tombol Apple tetap kelihatan tanpa scroll di iPhone SE (layar 4,7") walau form email ada di atasnya. Kalau nggak, pindahkan tombol sosial ke atas form. HIG: "avoid making people scroll to see the button".

### 2.13 Mode tamu — **PASS** (5.1.1(v)) dengan catatan
- "Lewati" (`screens/LoginScreen.tsx:205`) → akun lokal. Script cuma di HP, nggak disinkron. Fitur inti (tulis manual, kalender, rekam, quest) jalan.
- AI untuk tamu tetap lewat akun anonim server dengan batas 60 panggilan/hari (`supabase/functions/llm/index.ts:38-40`). Pesan kuota jelas (`lib/llm.ts:148-152`). Consent di 2.2 **wajib** juga buat tamu.
- Pastikan **Anonymous Sign-Ins aktif di Supabase production**. Kalau nggak, tamu (dan reviewer yang mencet "Lewati") dapat "Bikin pakai AI butuh akun dulu" (`lib/llm.ts:101-103`), dan itu bisa dianggap fitur rusak (2.1).
- Di Akun tamu ada ajakan daftar (`AkunScreen.tsx:305-308`), nggak memaksa. PASS.

### 2.14 Lupa password — **RISK, SHOULD FIX**
- `screens/LoginScreen.tsx:170-177, 277-278` → `lupaPassword` (`lib/auth.ts:172-185`) pakai `redirectTo: Linking.createURL('reset-password')` = `affili://reset-password`. Link dibuka → `bukaLinkReset` (`:200-221`) → layar password baru (`App.tsx` `pulih`). Validasi email kosong ada. Pesan errornya ramah.
- **Buntu 1:** kalau email dibuka di laptop/PC, `affili://` nggak bisa dibuka sama sekali (halaman error browser). Dibuka di HP lain → error PKCE (pesannya sudah menjelaskan).
  **Fix:** `redirectTo` ke halaman https (mis. `https://farhanwegigp.github.io/afili/reset.html`). Halaman itu meneruskan `?code=` ke `affili://reset-password?code=…` dan menampilkan: *"Buka link ini dari HP yang ada app Affili-nya. Kalau app-nya nggak kebuka, balik ke Affili dan minta link baru dari layar Masuk."*
- **Buntu 2:** pastikan `affili://reset-password` (dan URL https-nya) ada di **Redirect URLs** Supabase production. Kalau nggak ada, link jatuh ke Site URL `localhost`.
- Toast konfirmasi cuma 2,4 detik (`LoginScreen.tsx:470-478`). NICE: pakai `Alert` seperti `AkunScreen.tsx:175` ("Cek email kamu…").

### 2.15 Kebijakan privasi — **RISK, SHOULD FIX** (5.1.1(i))
- Sudah bagus: OpenAI, lokasi server, retensi, cara hapus (`legal/kebijakan-privasi.html:33,54,60-63`).
- Kurang: **Sign in with Apple** sama sekali nggak disebut (cuma Google di `:33,55`). Akun anonim untuk tamu yang pakai AI juga nggak disebut. Belum ada cara **mencabut consent AI** (Akun → Privasi & AI).
- **Fix (teks):** tambahkan baris tabel *"Kalau masuk pakai Apple, kami menerima email (bisa berupa alamat relay Apple) dan nama dari Apple ID-mu."* Di daftar pihak ketiga: *"**Apple**: hanya kalau kamu memilih masuk dengan Apple."* Di bagian AI: *"Kamu bisa mencabut izin pengiriman ke AI kapan saja di Akun → Privasi & AI."*

### 2.16 Privacy manifest & App Privacy label — **SHOULD**
- `ios/Affili/PrivacyInfo.xcprivacy` punya `NSPrivacyCollectedDataTypes` kosong. Label "App Privacy" di ASC harus jujur: Contact Info (Email, Name) untuk App Functionality, User Content (Other User Content: input produk/catatan/script) untuk App Functionality dan dikirim ke pihak ketiga (OpenAI), Identifiers (User ID). Semuanya "Not used for tracking".
- Tambahkan juga ke privacy manifest via `app.json` → `ios.privacyManifests.NSPrivacyCollectedDataTypes`.

### 2.17 Galeri: izin baca penuh untuk memilih foto — **SHOULD** (5.1.1(iv), HIG "request only when needed")
- `lib/image.ts:76` memanggil `requestMediaLibraryPermissionsAsync()` sebelum `launchImageLibraryAsync`. Di iOS 14+ picker (PHPicker) **nggak butuh izin** sama sekali.
- **Fix:** hapus permintaan izin di `pilihDariGaleri` untuk iOS. Izin baca cukup diminta di `lib/video.ts:34` saat muter ulang video (sudah in-context).

### 2.18 4.2 Minimum Functionality & 4.0 Design — **PASS**
- Fitur asli dan banyak: generator script, kalender + sinkron Kalender iOS, teleprompter + kamera, quest/streak, dashboard. Bukan web wrapper.
- `supportsTablet: false` (`app.json:13`), jadi reviewer iPad menjalankan mode kompatibel iPhone. Pastikan layout nggak rusak di sana.
- Teks onboarding berupa gambar (`assets/onboarding/text*.webp`). NICE: kasih `accessibilityLabel` biar VoiceOver bisa baca.

### 2.19 2.1 App Completeness — catatan proses
- Siapkan **akun demo** (email+password) di Review Notes. Login Apple/Google nggak bisa dipakai reviewer dengan akunmu.
- Pastikan edge function `llm` & `hapus-akun` aktif dan kuota OpenAI cukup saat review (`supabase/functions/llm/index.ts:188-194` mengembalikan error kalau billing habis).
- Review Notes: jelaskan consent AI, tombol lapor, mode tamu, dan lokasi hapus akun.

---

## 3. Daftar prioritas

### MUST FIX (risiko reject)
1. **Ganti ikon app & splash template Expo**: `assets/icon.png` (`app.json:8`), `assets/splash-icon.png`, tambah plugin `expo-splash-screen`. (2.1, 2.3.8, 4.1(c))
2. **Sheet consent AI sebelum panggilan pertama ke OpenAI** + saklar cabut di Akun + teks kecil di bawah CTA: `screens/CreateScriptScreen.tsx:252` (sebelum `:268-269`), `screens/AkunScreen.tsx:372`. Berlaku juga untuk tamu (`lib/llm.ts:92-108`). (5.1.2(i))
3. **Tombol "Laporkan hasil" di kartu script AI + moderasi di edge function `llm`** + pasal di S&K: `screens/CreateScriptScreen.tsx:780-870`, `supabase/functions/llm/index.ts`, tabel `laporan`. (1.2 sejak 16 Okt 2026)
4. **Hapus janji "dituker pas paket Pro rilis" / kupon**: `screens/QuestScreen.tsx:155, 163-165, 192`. (2.1, 2.3.1, 3.1.1)
5. **Cabut token Sign in with Apple saat hapus akun**: `lib/auth.ts:423-430`, `supabase/functions/hapus-akun/index.ts:42-57`. (5.1.1(v) + halaman Account deletion)
6. **Pastikan env EAS production berisi URL privasi/S&K/support** dan `EXPO_PUBLIC_KARTU_SEGERA` kosong, atau hard-code fallback: `lib/config.ts:70-73, 82-83`. Kalau nggak, muncul "Segera" (`AkunScreen.tsx:126`) dan nggak ada link privasi (`LoginScreen.tsx:384-391`). (5.1.1(i), 2.1)

### SHOULD FIX
7. Purpose string foto yang menyesatkan dan kamera yang nggak lengkap: `app.json:47, 55-56, 63` (teks usulan ada di §2.7).
8. String Reminders: isi `remindersPermission` versi Indonesia yang jujur di `app.json:66-71`.
9. Izin notifikasi in-context, bukan otomatis: `App.tsx:322-327`, `lib/notify.ts:121-127`.
10. Gerbang izin rekam saat mic ditolak permanen: `screens/RecordScreen.tsx:789`.
11. Kebijakan privasi: tambah Apple, akun anonim, dan cara cabut consent AI: `legal/kebijakan-privasi.html:33, 54-55`.
12. Picker galeri tanpa minta izin penuh: `lib/image.ts:75-78`.
13. Lupa password: redirect https + Redirect URLs Supabase: `lib/auth.ts:180-184`.
14. Privacy manifest & label App Privacy di ASC: `ios/Affili/PrivacyInfo.xcprivacy` (via `app.json`).
15. Pastikan Anonymous Sign-In Supabase aktif + akun demo di Review Notes.

### NICE
16. Ganti "Kasih izin" jadi "Lanjut" (`RecordScreen.tsx:798`).
17. Override/hilangkan `NSLocalNetworkUsageDescription` Expo Dev Launcher dari build production.
18. `accessibilityLabel` untuk gambar teks onboarding.
19. Pastikan tombol Apple kelihatan tanpa scroll di iPhone SE; toast reset password diganti Alert.
20. Metadata ASC: jangan pakai "TikTok" di nama/subjudul/keyword/screenshot (2.3.7, 5.2.1).

---

## Sources
- App Review Guidelines (current): https://developer.apple.com/app-store/review/guidelines/
- Apple news, Nov 2025 update: https://developer.apple.com/news/?id=ey6d8onl
- Apple news, NCII & bait-and-switch (Okt 2026): https://developer.apple.com/news?id=vvzx6cul
- 9to5Mac, Okt 2026 rules: https://9to5mac.com/2026/10/16/apples-new-app-store-rules-crack-down-on-ai-nudification-and-bait-and-switch-apps/
- MacRumors, Juni 2026 update: https://macrumors.com/2026/06/09/app-store-guidelines-low-quality-apps/
- 9to5Mac, Juni 2026: https://9to5mac.com/2026/06/09/apple-tightens-app-review-guidelines/
- TechCrunch, 5.1.2(i) AI (Nov 2025): https://techcrunch.com/2025/11/13/apples-new-app-review-guidelines-clamp-down-on-apps-sharing-personal-data-with-third-party-ai
- Forum Apple, penolakan 5.1.2(i) AI: https://developer.apple.com/forums/thread/815109
- Forum Apple, consent AI app anak: https://developer.apple.com/forums/thread/815715
- DEV Community, pola consent 5.1.2(i): https://dev.to/arshtechpro/apples-guideline-512i-the-ai-data-sharing-rule-that-will-impact-every-ios-developer-1b0p
- Product Hunt, "Your 'we use AI' line is now a consent screen": https://www.producthunt.com/p/murror/your-we-use-ai-line-is-now-a-consent-screen-apple-s-rule-5-1-2-i-has-been-live-since-november
- Offering account deletion in your app: https://developer.apple.com/support/offering-account-deletion-in-your-app/
- TN3194, account deletion & revoking SIWA tokens: https://developer.apple.com/documentation/technotes/tn3194-handling-account-deletions-and-revoking-tokens-for-sign-in-with-apple
- SIWA REST API, revoke tokens: https://developer.apple.com/documentation/signinwithapplerestapi/revoke-tokens
- HIG, Sign in with Apple: https://developer.apple.com/design/human-interface-guidelines/sign-in-with-apple (diambil via `/tutorials/data/design/human-interface-guidelines/sign-in-with-apple.json`)
- HIG, Onboarding: https://developer.apple.com/design/human-interface-guidelines/onboarding
- HIG, Privacy: https://developer.apple.com/design/human-interface-guidelines/privacy
- Expo SDK 58 Calendar: https://docs.expo.dev/versions/v58.0.0/sdk/calendar/
- ITMS-90683 di Expo/React Native (latar belakang): https://vp0.com/blogs/react-native-expo-missing-purpose-string-rejection-fix/
- Kebijakan privasi Affili (live): https://farhanwegigp.github.io/afili/kebijakan-privasi.html
- S&K Affili (live): https://farhanwegigp.github.io/afili/syarat-ketentuan.html
- Source lokal yang diperiksa: `node_modules/expo-calendar/plugin/build/withCalendar.js`, `node_modules/@expo/config-plugins/build/ios/Permissions.js:43-45`
