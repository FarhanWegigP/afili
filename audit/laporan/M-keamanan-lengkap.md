# M. Audit keamanan lengkap Affili (plugin Trail of Bits)

> **Final.** Semua temuan di bagian 3 sudah lewat fp-check (batch A–F). Bukti per bug ada di `tmp/fp-check-A.md` … `tmp/fp-check-F.md`.

Branch `audit/ui-ux`, dikerjakan 2026-12-08. Semua hasil mentah ada di `audit-context/` dan `audit/laporan/tmp/`.

## 1. Tabel cakupan

Singkatan plugin: **ACB** audit-context-building · **ID** insecure-defaults · **SE** sharp-edges · **SC** supply-chain-risk-auditor · **SG** Semgrep · **CQ** CodeQL · **VA** variant-analysis · **FP** fp-check · **GL** gitleaks (tambahan, bukan plugin ToB) · **MAN** dibaca manual, bukan plugin.

| File / folder | Diperiksa oleh | Catatan |
|---|---|---|
| `mobile/App.tsx` | ACB, ID, SE (L290–367), SG, CQ, FP-C | Gate `__DEV__` + deep link dev |
| `mobile/navigation.ts`, `mobile/index.ts`, `mobile/theme.ts` | ID, SG, CQ | Tidak ada logika keamanan. Tidak dianalisis per fungsi oleh ACB |
| `mobile/lib/**` (41 file) | ACB, ID, SE, SG, CQ, VA, FP-A/B/C | SE membaca modul non-keamanan (agenda, notify, video, motion, …) cuma lewat grep |
| `mobile/screens/**`, `mobile/components/**` (35 file) | ID, SG, CQ, VA (sweep) | **SE dan ACB tidak membaca baris per baris** (di luar target SE yang diminta prompt) |
| `mobile/scripts/` (loadenv.js, setup-mac.sh, sync-prompt.mjs) | ID, SG, CQ, FP-D | Alat dev di Mac |
| `mobile/modules/video-tools/` (index.ts, src/*.ts) | ID, SG, CQ | `VideoTools.potong/sambung/ekspor` masuk daftar "notAnalyzed" ACB |
| `mobile/modules/video-tools/ios/*.swift` | ID, SG (p/swift) | **CodeQL Swift TIDAK dijalankan**: butuh build Xcode, dan prompt melarang Xcode/Simulator |
| `mobile/app.json`, `mobile/eas.json` | ID, SE, FP-C | |
| `mobile/package.json`, `package-lock.json` | SC, ID | 37 dependensi langsung + 556 transitif |
| `mobile/metro.config.js` | ID, SG, CQ | |
| `mobile/ios/Affili/` (Info.plist, entitlements, xcprivacy, AppDelegate.swift, SceneDelegate.swift, Supporting/Expo.plist) | MAN (`tmp/manual-ios-izin.md`), SG (swift) | Tidak ada plugin ToB untuk plist/entitlements |
| `supabase/functions/llm`, `hapus-akun`, `daftar-tester`, `_shared/**` | ACB, ID, SE, SC, SG, CQ (+ model Deno), VA, FP-A/C/D | Inti audit |
| `supabase/migrations/0001–0007` | ACB, ID, SE, VA, FP-B | Semgrep/CodeQL tidak menganalisis SQL. **0001_chatbot.sql dan 0007_tester.sql** cuma tersentuh lewat ID/SE, tidak dianalisis per fungsi oleh ACB |
| `web/**` (html, app.js, css, vercel.json) | ID, SG, CQ, FP-D | |
| `generate.py` | ID, SG (p/python) | Skrip lokal, tidak di-deploy |
| `.gitignore` | ID, SG | |
| Riwayat git (137 commit) | GL | 4 hit, semuanya nama kunci AsyncStorage (alarm palsu) |
| `.github/workflows/render-video.yml` | SG (p/github-actions), FP-D | Di luar cakupan prompt, tapi ikut ter-scan |

**TIDAK DICEK:**
- Konfigurasi live Supabase (anonymous sign-in, provider Email/autoconfirm, "Skip nonce check" Google, Redirect URL, ACL fungsi yang ter-deploy, policy Storage tambahan). Repo tidak punya `config.toml`, dan aturan melarang menembak server live. Perintah ceknya ada di bagian 5.
- Perilaku runtime di iPhone (Keychain/file protection, dialog izin, build produksi tanpa dev-client). Aturan melarang Simulator/Xcode/build.
- CodeQL untuk Swift (alasan di atas).
- Semgrep p/yaml (gagal: konflik include/exclude). Sebagian aturan elttam gagal dikompilasi.

## 2. Plugin yang benar-benar jalan

| Langkah | Plugin | Status | Catatan jujur |
|---|---|---|---|
| 1 | audit-context-building | ✅ Sukses | 14 agen. 12 fungsi dianalisis ke `audit-context/functions/`. 25 fungsi tercatat "notAnalyzed" (lihat DOSSIER) |
| 2 | insecure-defaults | ✅ Sukses | 1.363 file, 6 kategori, 76 pola. 25 kandidat: 1 terkonfirmasi, 24 dibantah. Beberapa bantahan memakai asumsi "anonymous sign-in mati", padahal app memakainya, jadi diuji ulang di fp-check D |
| 3 | sharp-edges | ✅ Sukses | Agen `sharp-edges-analyzer`, 4 fase. 21 temuan |
| 4 | supply-chain-risk-auditor | ✅ Sukses | `collect.py`/`render.py` resmi. Edge Functions diaudit lewat manifest sintetis dengan versi yang diresolve (`nodemailer 6.10.1`, `supabase-js 2.120.0`). Run pertama (`^6`) memeriksa versi terbaru, jadi tidak dipakai |
| 5a | Semgrep 1.188.0 | ⚠️ Sebagian | 13 ruleset sukses, **p/yaml gagal**, **elttam sebagian**. Tanpa Semgrep Pro |
| 5b | CodeQL 2.27.6 (JS/TS) | ✅ Sukses (percobaan ke-2) | Percobaan 1 OOM. Percobaan 2: `--ram=3072`, 245 query (resmi + community pack yang dipasang dengan izin), model Deno buatan sendiri. **Swift tidak dijalankan** |
| 6 | variant-analysis | ✅ Sukses (setelah resume) | 3 kelas akar masalah, semua sumbu tersapu. Kelas 1: 20 varian, kelas 2: 36, kelas 3: 19 (`tmp/variants-1/2/3-*.md`). Beberapa run kena limit 5 jam lalu di-resume dari cache. Agen penulis laporan kelas 2 sempat gagal karena limit, tapi file laporannya tertulis lengkap |
| 7 | fp-check | ✅ Sukses | 7 batch: A llm/kuota, B RLS/DB/Storage, C auth/hapus akun/lokal, D form tester/web/dependensi/hasil scanner, E varian kelas 1, F sisa varian kelas 2–3, G semua 55 instance varian kelas 2–3 satu per satu. **Catatan jujur:** agen pembantu plugin (data-flow-analyzer, exploitability-verifier, poc-builder) tidak dipakai karena sesi berkali-kali putus kena limit. Fase deep dikerjakan agen batch itu sendiri mengikuti referensi skill, dan setiap laporan mencatat ini. PoC batch B awalnya cuma SQL teks, lalu dilengkapi PoC executable di PGlite (36/36 lulus) |
| + | gitleaks 8.30.1 | ✅ Sukses | Dipasang dengan izin. Bukan plugin ToB |

## 3. Daftar temuan (semuanya sudah lewat fp-check)

Hitungan: **8 temuan unik TRUE POSITIVE + 1 rantai** (gabungan beberapa bug yang baru jadi masalah kalau terjadi bersamaan). Tidak ada yang Kritis. Rinciannya: 1 Tinggi, 4 Sedang (termasuk rantai), 4 Rendah. Duplikat sudah digabung: D19 = SE-1, E `auth.ts:301` = C-1. Total yang divonis FALSE POSITIVE sekitar 50, termasuk semua hit Semgrep/CodeQL. Daftarnya ada di tiap file fp-check.

**Cakupan verifikasi:**
- **Varian kelas 2 dan 3 (55 instance) sudah di-fp-check satu per satu di batch G** (`tmp/fp-check-G.md`). Hasilnya 22 TRUE POSITIVE dan 33 FALSE POSITIVE, dengan **0 temuan baru**: semua TP adalah duplikat K-1, K-2, K-3, atau K-4, dan tidak ada vonis induk yang berubah.
  - Satu catatan untuk V2-#10 (XFF): sekarang divonis FP karena belum terbukti penyerang bisa mengontrol header itu. Kalau tes live K-3 menunjukkan `ip_hash` berbeda, vonisnya naik jadi duplikat K-3.
- **Batch B sekarang punya PoC executable.** Migrasi asli 0001–0007 dijalankan di PGlite (Postgres lokal, dipasang di scratchpad saja): 36/36 tes lulus. Batch G menambah 12/12 tes, termasuk K-1 yang dibuktikan pakai SQL `pakai_ai` asli (84 tamu × 60 → korban dapat `global`).
- **Agen pembantu plugin fp-check tidak dipakai.** Fase deep dikerjakan oleh agen batch-nya sendiri, mengikuti referensi skill.

Label **[tergantung live]** artinya tingkatnya bergantung pada setelan Supabase live yang tidak bisa aku cek.

### K-1 · Tinggi · TRUE POSITIVE (fp-check A, dikonfirmasi lagi di D19 dan varian kelas 2)
**Tamu anonim bisa mematikan AI untuk semua orang.** (= L1, SE-1)
- **Lokasi:** `supabase/functions/llm/index.ts:134-142`, `supabase/migrations/0005_ai_kuota.sql:60-65`. Sesi anonim dibuat di `mobile/lib/llm.ts:92-108`.
- **Skenario:** penyerang cuma butuh anon key, yang memang publik karena ada di dalam `.ipa`. Dia memanggil `signInAnonymously` sebanyak 84 kali, lalu 60 panggilan `llm` per identitas: 5.040 panggilan, melewati rem global 5.000/hari. Setelah itu semua user, termasuk akun Apple/Google, mendapat 503 sampai hari berganti. Ini bisa diulang setiap hari. Tagihan OpenAI ikut terpakai sampai plafon, sekitar US$145–183/hari (dikoreksi di F3).
- **Catatan:** `mobile/lib/llm.ts:94` memanggil `signInAnonymously()` tanpa `captchaToken`. Selama login tamu jalan di produksi, CAPTCHA anonim di live hampir pasti mati.
- **Fix:** AI wajib login Apple/Google, dan anonymous sign-in dimatikan (sesuai rencana). Pisahkan rem global per jenis akun, tambah batas per IP atau CAPTCHA, dan beri jatah kecil untuk akun yang umurnya di bawah 24 jam. **Harus dibarengi fix K-4**, karena tanpa itu akun email gratis bisa menggantikan tamu.

### K-2 · Sedang · TRUE POSITIVE (fp-check B, varian kelas 2 #1–7, #14–17, #30–33)
**Tamu dan akun gratis bisa menggembungkan DB dan Storage tanpa batas.** (= L2, SE-3)
- **Lokasi:**
  - Policy `to authenticated` tanpa cek `is_anonymous`: `supabase/migrations/0002_data.sql:155-189`, `0003_rapikan_keamanan.sql:12-20`, `0004_kunci_akses.sql:22`.
  - Bucket `foto`: `0004_kunci_akses.sql:56-59`.
  - Kolom tanpa batas panjang: `sasaran`, `foto_path`, `id`, dan elemen `hashtag`.
- **Skenario:** skrip yang membuat sesi anonim lalu terus menyisipkan baris ke `script`/`simpanan` dan mengunggah file ke `foto`. Bucket itu bisa jadi hosting gratis lewat signed URL. Di plan free, DB yang penuh membuat project read-only untuk semua user.
- **Fix:** drop policy `"foto sendiri"` selama app belum upload apa pun. Tambah policy RESTRICTIVE yang menolak `is_anonymous`, dan `revoke` hak atas `simpanan` selama fiturnya belum dipakai. Lengkapi CHECK panjang kolom dan pasang batas jumlah baris per user. Untuk `hashtag`, tambahkan juga `array_ndims(hashtag)=1` dan batas panjang total isinya, karena array 2 dimensi bisa lolos dari CHECK `array_length` (terbukti di batch G). SQL-nya ada di `tmp/fp-check-B.md`.

### K-3 · Sedang · TRUE POSITIVE (fp-check D4, varian kelas 2 #10–11)
**Batas form tester bisa dijebol, sehingga affili.id bisa dipakai menyebar spam.** (= L3)
- **Lokasi:** `supabase/functions/daftar-tester/index.ts:146-172`, `supabase/migrations/0007_tester.sql`.
- **Skenario:** hitungan per IP dan hitungan harian dibaca dulu, baru kemudian di-upsert, tanpa lock. Request paralel semuanya lolos dan masing-masing mengirim email dari info@affili.id. Simulasi lokal: 200 request paralel dari satu IP menghasilkan 200 email. Batas harian 50 juga dipakai bersama semua orang, jadi satu IP bisa menghabiskannya dalam sekitar 100 menit. Setelah itu pendaftar asli mendapat 429.
- **[tergantung live]:** apakah header XFF bisa dipalsukan, dan apakah race-nya tembus di server sungguhan. Kalau tes live menunjukkan race tidak tembus, turunkan ke Rendah.
- **Fix:** cek dan insert di dalam satu RPC SQL atomik dengan advisory lock (pola yang sama dengan `pakai_ai`). Tambah Turnstile, pisahkan batas simpan dari batas kirim email, dan ambil IP dari header proxy yang tepercaya.

### K-4 · Sedang (naik jadi **Tinggi** kalau Email ON + Confirm email OFF) · TRUE POSITIVE [tergantung live] (fp-check F5, varian kelas 2 #21)
**Signup email tanpa konfirmasi membuka jalan untuk membajak akun sebelum pemiliknya mendaftar (pre-account takeover).**
- **Lokasi:** instruksi di `mobile/SUPABASE.md:19-23` yang menyuruh mematikan Confirm email, dan setelan Auth live. Alur login korban ada di `mobile/lib/auth.ts:202,252`.
- **Skenario:**
  1. Penyerang memanggil `POST /auth/v1/signup` dengan email calon korban, misalnya affiliator TikTok yang emailnya tercantum di bio, dan password buatannya sendiri. Akun ini langsung dianggap terkonfirmasi.
  2. Korban login Google untuk pertama kali. GoTrue otomatis menautkan login itu ke akun milik penyerang, dan password penyerang tetap berlaku.
  3. Penyerang login dengan password dan masuk ke uid yang sama. Dia bisa membaca, mengubah, atau menghapus script korban, bahkan menghapus akunnya.

  Jalur yang sama juga menghasilkan identitas non-anonim gratis, sehingga lolos dari fix K-1 dan K-2.
- **Fix:** matikan provider Email di Dashboard (app memang tidak memakai login email). Hapus identitas `email` dari user yang juga punya identitas google/apple (query-nya ada di `tmp/fp-check-F.md`). Commit `supabase/config.toml` dengan `[auth.email] enable_signup=false`, lalu perbaiki SUPABASE.md.

### K-5 · Sedang (privasi/kepatuhan App Store 5.1.1(v)) · rantai dari fp-check E
**"Hapus akun" bisa menghapus identitas yang salah, padahal app bilang sukses.**
- **Lokasi:** `mobile/lib/auth.ts:366`, ditambah `mobile/lib/llm.ts:88` (`tokenSesi` membuat sesi anonim yang menimpa sesi akun).
- **Skenario:** ini terjadi secara alami, bukan karena penyerang.
  1. User logout di iPad. `signOut` defaultnya berlaku global, jadi sesi di iPhone ikut dicabut.
  2. App di iPhone tidak punya listener `onAuthStateChange`, jadi masih menganggap user login. Saat dia memakai AI, `tokenSesi` diam-diam membuat sesi anonim.
  3. User lalu memilih "Hapus akun". Server menghapus user anonim itu dan membalas 200. App menampilkan "akun terhapus", padahal akun email/Google dan semua script-nya masih ada di server.
- **Fix:** pasang satu listener `onAuthStateChange` yang menyamakan state app dengan sesi supabase-js. Sebelum `invoke('hapus-akun')`, pastikan `session.user.id === u.id && !is_anonymous`. Larang `tokenSesi` membuat sesi anonim selama app sedang login sebagai akun.

### K-6 · Rendah · TRUE POSITIVE (fp-check C-1, dikonfirmasi lagi di E)
**"Keluar" saat offline tidak benar-benar keluar.**
- **Lokasi:** `mobile/lib/auth.ts:301`.
- **Skenario:** user logout di tempat tanpa sinyal, dan access token-nya sudah kedaluwarsa. `signOut` gagal tapi UI tetap bilang sudah keluar. HP kemudian dipinjamkan atau dijual. Begitu app dibuka lagi dalam keadaan online, orang berikutnya otomatis masuk ke akun korban (dibuktikan dengan auth-js asli).
- **Fix:** kalau `signOut()` mengembalikan error, hapus paksa kunci `sb-*-auth-token`, `-code-verifier`, dan `-user` dari AsyncStorage. Pastikan `getSession()` kosong sebelum `set({user:null})`. Catatan: `signOut({scope:'local'})` saja tidak cukup.

### K-7 · Rendah · TRUE POSITIVE (fp-check C)
**Token sesi tersimpan polos di AsyncStorage.** (= L5, SE-15)
- **Lokasi:** `mobile/lib/supabase.ts:22`.
- **Skenario:** refresh token ikut masuk ke backup Finder/iTunes yang tidak dienkripsi. Siapa pun yang memegang file backup itu bisa mengambil alih sesi.
- **Fix:** pakai LargeSecureStore, yaitu kunci di Keychain lewat `expo-secure-store` dan data terenkripsi di AsyncStorage.

### K-8 · Rendah · TRUE POSITIVE (fp-check C)
**Script tamu bisa nyasar ke akun orang lain di HP yang sama.** (SE-16)
- **Lokasi:** `mobile/lib/pindahLokal.ts`. Fungsi `batalPindah` tidak pernah dipanggil.
- **Skenario:** penanda "pindahkan script tamu" tidak pernah dibatalkan, dan id tamu sama untuk semua tamu di satu HP. Akibatnya, siapa pun yang login berikutnya di HP itu menerima script tamu, script itu ikut ter-upload ke akunnya, dan laci tamu dikosongkan.
- **Fix:** panggil `batalPindah` di `signInLocal` dan `hapusAkun`, beri penanda itu masa kedaluwarsa, dan minta konfirmasi user sebelum menggabungkan.

### K-9 · Rendah/Info · TRUE POSITIVE (fp-check C)
**Notifikasi pengingat tetap bunyi setelah keluar atau hapus akun.** (C-2)
- **Lokasi:** `mobile/App.tsx:316-319`. `cancelAll` tidak pernah dipanggil.
- **Dampak:** nama produk milik user sebelumnya muncul di layar kunci.
- **Fix:** panggil `Notifications.cancelAllScheduledNotificationsAsync()` di jalur keluar dan hapus akun.

### Bug nyata yang bukan celah keamanan, tapi tetap sebaiknya dibereskan sebelum rilis
| ID | Lokasi | Masalah |
|---|---|---|
| SE-21 | `mobile/lib/sync.ts` | Satu baris invalid membuat backup semua script macet selamanya |
| B-handle_new_user | `handle_new_user` (migrasi) | Nama Google/Apple lebih dari 60 karakter membuat signup gagal (500) |
| E sync.ts:146 | `mobile/lib/sync.ts:146` | Script yang dihapus user tidak ikut terhapus di server |
| F1b | `mobile/screens/CalendarScreen.tsx:124` | Kategori `constructor`/`__proto__` membuat app crash (tidak ada ErrorBoundary). Fix: `Object.hasOwn` |
| SE-8 (laten) | `supabase/functions/hapus-akun/index.ts:48-63` | Error di `list`/`remove` diabaikan. Naik jadi Sedang begitu app mulai upload ke `foto` |
| SE-10 | `mobile/lib/auth.ts:372-375` | `.catch` di `invoke` tidak pernah jalan, jadi user anonim tertinggal |
| C-3 / A-apple #5 | `hapus-akun` | Token Sign in with Apple tidak dicabut saat hapus akun. **Wajib untuk App Store** |
| IOS-5 | `mobile/ios/Affili/PrivacyInfo.xcprivacy` | `NSPrivacyCollectedDataTypes` kosong, padahal app mengumpulkan email, ID user, dan konten user (dikirim ke OpenAI). Hasil cek manual, bukan plugin |
| IOS-2 | `Info.plist` | Teks izin Reminders masih default bahasa Inggris, padahal fiturnya tidak dipakai. Hasil cek manual |
| D15 | devserver | Server dev listen di semua interface. Bind ke `127.0.0.1` |
| D7 / SC-1 | `supabase/functions` (nodemailer) | nodemailer 6.10.1 tidak bisa dieksploit di sini (fuzz 196 ribu alamat). Tetap disarankan upgrade ke `^10.1.4`, dan wajib `requireTLS` kalau port diganti ke 587 |
| D8 / SC-2 | `supabase/functions` | Tidak ada `deno.lock`. Pin versi dan tambahkan lock, karena function memegang kunci service-role |

## 4. Status L1–L8

| L | Vonis fp-check | Tingkat akhir | Catatan |
|---|---|---|---|
| L1 | ✅ TRUE POSITIVE | **Tinggi** (naik dari Sedang) | K-1. Dampaknya AI mati untuk semua user setiap hari, bukan cuma biaya |
| L2 | ✅ TRUE POSITIVE | Sedang | K-2. Cakupannya lebih luas dari L: bukan cuma bucket `foto`, tapi juga tabel `script`/`simpanan`/`profil` |
| L3 | ✅ TRUE POSITIVE | Sedang [tergantung live] | K-3. Ternyata tidak butuh XFF palsu: race condition dan kuota harian bersama sudah cukup |
| L4 | ❌ FALSE POSITIVE | Info | Penyerang tidak bisa memicunya, dan pesan error OpenAI yang bocor tidak sensitif. Hardening: ganti dengan kode error opak |
| L5 | ✅ TRUE POSITIVE | Rendah | K-7 |
| L6 | ❌ FALSE POSITIVE (risiko diterima) | Info | Butuh ID token Google curian lebih dulu. Fix nonce tidak tersedia di `google-signin` v17 gratis |
| L7 | ❌ FALSE POSITIVE | Info | Selisih waktu `!==` di level nanodetik, kalah jauh oleh noise jaringan yang milidetik. Hardening: `timingSafeEqual` |
| L8 | ❌ FALSE POSITIVE (terkonfirmasi alarm palsu) | Info | Paket yang kena tidak ikut ke bundle iOS. `react-devtools-core` dibungkus `__DEV__` |

Temuan baru yang tidak ada di L: **K-4** (signup email tanpa konfirmasi), **K-5** (hapus akun nyasar), K-6, K-8, K-9.

## 5. Urutan perbaikan

### Wajib sebelum submit ke App Store
1. **K-1 + K-4 sekaligus:** AI wajib login Apple/Google, matikan anonymous sign-in, dan **matikan provider Email** (atau nyalakan lagi Confirm email + CAPTCHA). Kalau cuma salah satu, celahnya pindah ke jalur yang lain.
2. **K-2:** drop policy `foto`, tambah policy RESTRICTIVE yang menolak anonim, batas panjang kolom, dan batas jumlah baris per user. Ini tetap perlu walau anonim sudah dimatikan, karena akun gratis biasa juga bisa memenuhi DB.
3. **K-5 + K-6:** hapus akun harus memastikan identitasnya benar, dan keluar harus benar-benar menghapus sesi. Keduanya terkait janji App Store 5.1.1(v).
4. **Cabut token Sign in with Apple saat hapus akun** (C-3 / A-apple #5). Ini syarat Apple.
5. **Privacy manifest dan label privasi App Store** (IOS-5): cantumkan email, ID user, dan konten user yang dikirim ke OpenAI. Perbaiki atau hapus teks izin Reminders (IOS-2).
6. **K-3:** RPC atomik dan Turnstile di form tester. Form ini ada di web dan bisa diserang sekarang juga, tidak perlu menunggu rilis app.

### Sebaiknya sebelum rilis
7. K-7 (LargeSecureStore), K-8 (`batalPindah`), K-9 (`cancelAll` notifikasi).
8. Bug reliabilitas: SE-21, nama lebih dari 60 karakter, `sync.ts:146`, crash `CalendarScreen` (F1b), dan SE-10.

### Hardening, kapan saja
9. Kode error opak di `llm` (L4), `timingSafeEqual` + token admin minimal 32 karakter (L7), `Object.hasOwn` di semua lookup map, upgrade nodemailer, `deno.lock`, bind devserver ke 127.0.0.1, dan hapus `pakai_kuota` yang tidak terpakai.

### Cek live yang perlu kamu putuskan sendiri (tidak aku jalankan)
- **Dashboard Supabase → Auth:** status "Allow anonymous sign-ins", provider Email beserta "Confirm email", "Skip nonce check" Google, dan Redirect URLs. Hasil cek ini menentukan apakah K-4 naik ke Tinggi.
- **Tes K-4:** signup dengan email milikmu sendiri lalu lihat `email_confirmed_at`, kemudian login Google dengan email yang sama dan bandingkan uid-nya. Perintah curl-nya ada di `tmp/fp-check-F.md`.
- **Tes K-3** (XFF palsu dan race): perintah curl ada di `tmp/fp-check-D.md`. Perintah ini **mengirim email sungguhan**, jadi pakai alamatmu sendiri dengan plus-tag.
- **Storage dan RLS live:** bandingkan policy yang terpasang dengan migrasi. Daftar cek ada di `tmp/fp-check-B.md`.
- **Build produksi di iPhone:** pastikan dev launcher (IOS-3) tidak ikut dan `aps-environment` sudah production (IOS-4).
