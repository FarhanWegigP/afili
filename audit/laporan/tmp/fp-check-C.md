# fp-check batch C: auth, hapus akun, data lokal, deep link

Tanggal 2026-12-09, branch `audit/ui-ux`. Metode: skill Trail of Bits `fp-check` 1.0.5 (Step 0 → routing → fase 1-5 → 6 gate → verdict). Kode app cuma dibaca. Nggak ada request ke Supabase/affili.id live, nggak manggil OpenAI, nggak buka Simulator/Xcode.

**Config live Supabase nggak diketahui** (nggak ada `config.toml`). Semua yang bergantung ke sana ditandai **[tergantung live]**.

PoC executable (lokal, `node --test`, fetch di-mock ke `http://mock.invalid`, nol request jaringan):
- `/private/tmp/claude-501/s/425039439954/scratchpad/fpcheck-C/lib-contracts.test.mjs`: pakai supabase-js **asli** dari `mobile/node_modules` (functions-js / auth-js 2.111.0). 5/5 lulus.
- `/private/tmp/claude-501/s/425039439954/scratchpad/fpcheck-C/logika.test.mjs`: transkripsi baris-per-baris `hapus-akun/index.ts:48-63` dan `pindahLokal.ts` + alur `auth.ts`, I/O di-mock. 6/6 lulus.

Cara jalanin ulang: `cd /private/tmp/claude-501/s/425039439954/scratchpad/fpcheck-C && node --test`

## Ringkasan

| Bug | Verdict | Tingkat | Inti |
|---|---|---|---|
| SE-8 | FALSE POSITIVE (sekarang), bug laten | Info (naik ke Sedang begitu app upload ke `foto`) | Silent-fail-nya nyata (PoC), tapi app nggak pernah nulis ke Storage, jadi nggak ada data user sah yang ketinggalan |
| SE-9 | FALSE POSITIVE | Info (hardening) | Pemegang token udah bisa DELETE semua baris lewat PostgREST. Re-auth cuma defense-in-depth |
| SE-10 | FALSE POSITIVE (keamanan), bug kebenaran nyata | Info | `invoke` memang nggak throw (PoC). Yang ketinggalan cuma user anonim + hitungan kuota, dan nggak ada penyerang |
| SE-14 / L6 | FALSE POSITIVE | Info (risiko diterima) | Butuh ID token Google curian dulu. `google-signin` gratis v17 memang nggak punya opsi nonce (fix di SE-14 salah) |
| SE-15 / L5 | TRUE POSITIVE | Rendah | Refresh token polos di AsyncStorage, ikut backup iTunes/Finder yang nggak dienkripsi |
| SE-16 | TRUE POSITIVE | Rendah | Penanda pindah nggak pernah dibatalin. Script tamu nyasar ke akun siapa pun yang login berikutnya (PoC) |
| SE-17 | FALSE POSITIVE (produksi) | Info | `__DEV__` false di profil `preview`/`production`. Cuma profil `development` yang kena |
| BARU C-1 | TRUE POSITIVE | Rendah | "Keluar" waktu offline + access token udah kedaluwarsa nggak ngehapus sesi. Buka app lagi online = login lagi otomatis (PoC pakai auth-js asli) |
| BARU C-2 | TRUE POSITIVE | Rendah/Info | Notifikasi pengingat (nama produk) tetap bunyi setelah keluar / hapus akun |
| BARU C-3 | Info (kepatuhan) | Info | Sisa lokal setelah hapus akun: foto yatim, event Kalender, cache. Token Apple nggak dicabut (udah ada di A-apple #5) |

Hitungan: **4 TRUE POSITIVE** (SE-15, SE-16, C-1, C-2), **5 FALSE POSITIVE** (SE-8, SE-9, SE-10, SE-14, SE-17), plus 1 catatan Info (C-3).

---

## Step 0 (semua bug dulu, sesuai Batch Triage)

| Bug | Klaim dalam kata-kataku | Kelas | Threat model | Rute |
|---|---|---|---|---|
| SE-8 | `hapus-akun` balikin `{ok:true}` walau `list` error, `remove` error, atau ada objek di subfolder. Akibatnya foto tertinggal tanpa pemilik | Logic / silent failure | User sah yang menghapus akunnya. Bukan penyerang | Standard |
| SE-9 | Access token apa pun yang valid cukup buat menghapus akun permanen. Nggak ada cek umur sesi atau re-auth | Logic (auth) | Penyerang yang udah pegang access token korban | Standard |
| SE-10 | Hapus akun tamu memakai `.catch` di `invoke` yang nggak pernah reject. Kalau gagal, sesi anonim tetap dibuang, jadi user anonim tertinggal | Logic / silent failure | Nggak ada penyerang. Kondisi jaringan | Standard |
| SE-14 | "Skip nonce check" Google bikin ID token Google bocor bisa di-replay ke `grant_type=id_token` | Crypto/auth (nonce binding) | Penyerang yang punya ID token Google korban dengan `aud` = client ID kita | Standard |
| SE-15 | Sesi Supabase (refresh token) polos di AsyncStorage, bukan Keychain | Information disclosure (at rest) | Akses fisik / backup perangkat | Standard |
| SE-16 | `affili.pindah.v1` nggak pernah dibatalin, jadi script tamu digabung ke akun nyata pertama yang login berikutnya | Logic (state transition) | Orang lain yang login di HP yang sama (pasif) | Deep (lintas modul: AkunScreen → auth → pindahLokal → store → sync, async) |
| SE-17 | `affili://dev/*` dan poll `localhost:8099` bisa memicu perintah destruktif | Logic / debug path | Halaman web / app lain / proses lokal | Standard |
| Tambahan | Apple nonce, Google PKCE, isi AsyncStorage setelah logout/hapus, sisa data di HP bareng | Verifikasi | Pemakai HP berikutnya | Standard, lalu C-1 dieskalasi ke deep (async + library) |

Agen plugin (`data-flow-analyzer`, `exploitability-verifier`, `poc-builder`) nggak aku spawn. Dua sesi sebelumnya putus kena rate limit, jadi fase deep aku kerjakan sendiri dengan kode yang udah aku baca. PoC dibuat langsung di scratchpad. Ini penyimpangan dari tabel agen di `deep-verification.md`; isi fasenya tetap lengkap.

---

## SE-8: `hapus-akun` tetap `{ok:true}` walau foto tersisa

**Fase 1, data flow.** `uid` dari `admin.auth.getUser(token)` (`hapus-akun/index.ts:39-41`) → loop `list(uid)` → `remove(uid/name)` (L48-56) → `deleteUser` (L60) → `{ok:true}` (L63). Ada tiga jalan keluar diam-diam: `errList` atau list kosong → `break` (L50); `errHapus` → log + `break` (L52-54); cap 100 putaran. Semuanya jatuh ke `deleteUser`. Kontrak storage-js (`StorageFileApi` list/remove): list balikin anak langsung, termasuk placeholder folder; remove menghapus nama persis.
**Siapa yang nulis ke `foto`?** `grep storage.from|.upload(` di `mobile/lib`, `screens`, `components`, `App.tsx`: **nol**. Foto produk disimpan di AsyncStorage (`image.ts:18,101` `affili.foto.v1.<id>`), nggak pernah diunggah. Kolom `script.foto_path` ada di skema, tapi app nggak pernah ngisi path Storage.
**Fase 2, exploitability.** Penyerang nggak dapet apa-apa: objek yang ketinggalan cuma objek yang dia unggah sendiri lewat API (policy `0002_data.sql:186-189` membolehkan kedalaman berapa pun). Matematika: subfolder bikin list balikin `{name:'a'}` terus, `remove('U/a')` nggak ngapus apa-apa, jadi putaran ke-100 lalu `{ok:true}` (PoC tes 1: `putaranJalan === 100`, 2 objek tersisa). Race: nggak relevan.
**Fase 3, impact.** Hari ini: nol data user sah di Storage, jadi privasi nggak kena. Yang ada cuma objek yatim hasil penyalahgunaan (biaya, overlap SE-3/L2). Begitu ada uploader: foto produk user tertinggal setelah dia dibilangin "terhapus", dan itu kena App Store 5.1.1(v) / UU PDP.
**Klaim end-to-end "hapus akun menghapus semua data":**
- Server, tabel: cascade dari `auth.users` ke `profil` (0002:24), `script` (0002:58), `simpanan` (0002:132), `chat_kuota` (0001:12), `ai_kuota` (0005:15). **Benar.** `laporan.user_id` di-set null (0001:25), jadi isi laporan (`isi`, `alasan`) tetap ada tanpa pemilik. Nggak ada writer di kode sekarang (tabel legacy), tapi kalau dulu pernah diisi, isinya selamat dari hapus akun. `tester` (email dari form web) nggak punya FK, jadi tetap ada. `ai_kuota_global` agregat, bukan data pribadi. `auth.identities`/sessions di-cascade sama GoTrue (**[tergantung live]**, hard delete default `shouldSoftDelete=false`).
- Server, Storage: kosong hari ini (lihat di atas).
- Pihak ketiga: token Sign in with Apple nggak dicabut (A-apple #5, MUST). Request yang udah dikirim ke OpenAI nggak bisa ditarik (retensi OpenAI).
- HP: lihat C-1/C-2/C-3 di bawah.
**Fase 4, PoC.** Pseudocode: `list→['a'(folder)] → remove('U/a') no-op → ×100 → deleteUser → 200 {ok:true}`. Executable: `logika.test.mjs` tes 1-3 (subfolder, list error, remove error), semuanya `status 200` dengan objek tersisa. **Negatif** (tes 4): folder datar (satu-satunya bentuk yang bakal dibikin uploader app yang wajar) habis dalam 2 putaran, dan folder user lain `V/` nggak kesentuh.
**Fase 5, devil's advocate (13).**
1. Penjelasan non-bug: komentar L46-47 sengaja "gagal di tengah = berhenti, akun tetap dihapus" supaya user nggak nyangkut nggak bisa hapus akun. Itu pilihan desain.
2. Developer bakal bilang belum ada fitur upload, jadi Storage cuma jaga-jaga.
3. Konteks yang hilang: perilaku `remove` di Storage live buat prefix **[tergantung live]**. Tapi di jalur datar itu nggak penting.
4. "Kelihatan bahaya"? Ya, silent-fail-nya nyata, tapi bahayanya butuh data yang belum ada.
5. Validasi mencegah? Nggak ada validasi. Kondisinya tetap terjadi, tapi tanpa korban.
6. Kontrol penyerang? Penyerang cuma ngatur isi foldernya sendiri. Itu bukan data korban.
7. Matematika: terbukti (100 putaran, PoC).
8. Praktis dieksploitasi? Nggak ada yang bisa dieksploitasi. Ini kegagalan cleanup.
9. Defense-in-depth? Ini cleanup / kepatuhan, bukan kontrol keamanan.
10. Proteksi runtime: N/A.
11. Halusinasi? Bukan. Kodenya memang begitu, cuma dampaknya nol hari ini.
12. Menolak karena rumit? Nggak. Aku tandai laten supaya nggak hilang.
13. Mitigasi yang aku karang? Klaim "nggak ada uploader" udah aku cek pakai grep ulang. Bener nol.

**Gate:** 1 Proses PASS · 2 Reachability **FAIL** (nggak ada data korban yang bisa dijangkau) · 3 Real impact **FAIL** (hari ini cuma robustness/kepatuhan) · 4 PoC PASS (mekanismenya) · 5 Math PASS · 6 Environment PASS.
**Verdict: `SE-8 FALSE POSITIVE` (sekarang). Gate 2/3 gagal karena app nggak pernah upload ke `foto`.** Bug laten. **Fix sebelum fitur upload dibuat:** list rekursif (atau query `storage.objects where bucket_id='foto' and name like uid||'/%'` pakai service role), hapus, cek ulang sampai kosong. Kalau masih ada sisa, balikin 500 dan jangan `deleteUser`, atau catat ke tabel `pembersihan_tertunda`. Sementara ini cabut policy tulis `foto` (L2).

---

## SE-9: hapus akun tanpa re-auth

**Fase 1.** `hapus-akun/index.ts:32-41`: Bearer → `getUser` → uid. Nggak ada cek `iat`/`auth_time`/`aal`. Client: `AkunScreen.tsx:184-201` cuma `Alert` konfirmasi.
**Fase 2.** Kontrol penyerang: dia harus udah punya access token korban (curian dari backup, SE-15), atau HP korban yang kebuka. Dengan token yang sama dia **udah bisa** `DELETE /rest/v1/script?user_id=eq.<uid>` dan seterusnya, karena grant DELETE ke authenticated (`0002_data.sql:171-173`, `0004:22`) dan RLS owner. Dengan HP kebuka, dia tinggal tap "Hapus akun". Re-auth di server cuma nahan kasus token curian, bukan HP kebuka (kecuali re-auth-nya Face ID/login ulang).
**Fase 3.** Kemampuan tambahan dibanding yang udah dia punya: menghapus baris `auth.users` (identitas). Data udah bisa dia hapus tanpa SE-9. Login ulang pakai Google/Apple bakal bikin akun baru yang kosong, jadi korban nggak "terkunci". Ini kegagalan defense-in-depth. Kontrol primernya (kerahasiaan token, uid dari token, bukan body) utuh.
**Fase 4.** Pseudocode: `token curian → POST /functions/v1/hapus-akun → 200`. Executable: di-skip, karena butuh GoTrue/Edge live dan itu dilarang. Perintah buat user (project staging aja): `curl -X POST "$URL/functions/v1/hapus-akun" -H "Authorization: Bearer $TOKEN_LAMA_50MENIT"`. **Negatif:** tanpa token / token sampah → 401 (L33, L40). Pencurian token itu prasyaratnya.
**Fase 5 (13).** 1) Standar industri: Supabase sendiri nggak mewajibkan re-auth buat hapus user. 2) Developer ngandalin konfirmasi UI. 3) Konteks: token berumur ±1 jam, refresh token di HP. 4) Pola "nggak ada re-auth" kedengeran seram, padahal nggak nambah kemampuan berarti. 5) N/A. 6) Token bukan data yang dikontrol penyerang, harus dicuri dulu. 7) N/A. 8) Praktis cuma kalau token udah bocor. 9) **Ya**, ini defense-in-depth. 10) N/A. 11) Klaim kodenya benar, dampaknya dilebih-lebihkan. 12) Nggak aku tolak karena rumit, tapi karena nggak ada delta kemampuan. 13) Grant DELETE udah aku cek di migrasi, bukan dikarang.
**Gate:** 1 PASS · 2 PASS (dengan prasyarat token) · 3 **FAIL** (nggak ada dampak di luar yang udah dimiliki pemegang token) · 4 PASS · 5 N/A-PASS · 6 PASS.
**Verdict: `SE-9 FALSE POSITIVE`. Kegagalan defense-in-depth. Pemegang token udah bisa menghapus semua data lewat PostgREST.** Hardening (Info): tolak kalau `now - iat` lebih dari 10 menit (atau minta `signInWithIdToken` ulang tepat sebelum hapus), plus Face ID lokal sebelum `hapusAkun`.

---

## SE-10: hapus akun tamu nggak ngecek hasil `hapus-akun`

**Fase 1.** `auth.ts:372-375`: `getSession()` → kalau `is_anonymous`, jalankan `invoke('hapus-akun').catch(()=>{})` → lanjut multiRemove → `signOut()` (L395) yang ngebuang sesi anonim. Kontrak `FunctionsClient.invoke` (`functions-js/src/FunctionsClient.ts:204-335`): semua error (fetch, relay, HTTP) di-`catch` lalu **di-return** sebagai `{data:null,error}`. Nggak pernah reject.
**Fase 2.** Pemicunya: offline, timeout, atau 500 dari server. Nggak ada penyerang yang diuntungkan.
**Fase 3.** Yang tertinggal: baris `auth.users` anonim + `profil` (nama kosong/null, dari `handle_new_user`) + `ai_kuota` (hitungan harian, disapu `sapu_ai` setelah 7/30 hari). Nggak ada script, karena tamu nggak pernah sync (`sync.ts:200`). Konteks yang lebih penting: identitas anonim **sudah** jadi yatim di jalur lain yang jauh lebih sering, yaitu tamu tap Daftar (`daftarDariTamu` → `signOut`), tamu keluar, dan tamu jadi akun nyata (DOSSIER §3.1). Jadi SE-10 cuma sebagian kecil dari masalah "anon yatim" (SE-3/L1). Isinya bukan data pribadi (komentar L371 benar). Yang kena cuma janji di UI "dihapus permanen".
**Fase 4.** Executable: `lib-contracts.test.mjs` tes 1-2. Pakai `FunctionsClient` asli, fetch offline dan fetch 500 → `.catch` nggak jalan, `hasil.error` terisi. **Negatif** (tes 3): 200 → `error:null`.
**Fase 5 (13).** 1) Disengaja: "gagal di sini nggak nahan" (L371). 2) Supaya tamu tetap bisa menghapus data HP waktu offline. 3) Anon yatim dari jalur lain bikin delta SE-10 kecil. 4) `.catch` mati itu code smell, bukan celah. 5) N/A. 6) Nggak ada data penyerang. 7) N/A. 8) Nggak bisa dieksploitasi. 9) Ini cleanup. 10) N/A. 11) Klaim teknisnya benar (PoC), label keamanannya yang berlebihan. 12) Nggak. 13) Kontrak `invoke` udah aku baca dan buktiin pakai library asli.
**Gate:** 1 PASS · 2 **FAIL** (nggak ada penyerang) · 3 **FAIL** (robustness/kepatuhan, tanpa data pribadi) · 4 PASS · 5 N/A · 6 PASS.
**Verdict: `SE-10 FALSE POSITIVE` (keamanan). Bug kebenaran nyata, dampaknya cuma user anonim tanpa data pribadi yang tertinggal.** Fix (Info): baca `{error}`; kalau gagal, tampilkan "data di HP udah dihapus, sisa jatah di server dibersihin otomatis" lalu tetap lanjut. Di server, cron `delete from auth.users where is_anonymous and last_sign_in_at < now() - interval '7 days'`. Paling bersih: ikut rencana L1, yaitu matiin anonymous sign-in.

---

## SE-14 / L6: Google "Skip nonce check"

**Fase 1.** `auth.ts:187-202`: `GoogleSignin.signIn()` → `idToken` → `signInWithIdToken({provider:'google', token})` tanpa nonce. Jalur web (`auth.ts:135-153`) pakai PKCE code flow (`flowType:'pkce'`, `supabase.ts:31`), bukan id_token grant, jadi saklar nonce **nggak** berlaku di sana. "Se-project" artinya cuma grant id_token Google; Apple provider terpisah dan tetap pakai nonce. Library: `@react-native-google-signin/google-signin` **17.0.0 versi gratis**. `SignInParams` cuma punya `loginHint` (`src/types.ts:4-10`), dan README L21 bilang "Custom nonce support" itu fitur **premium (Universal Sign In)**. Jadi fix di SE-14 ("versi baru ada opsi nonce") **nggak tersedia** di paket yang dipasang.
**Fase 2.** Prasyarat: penyerang punya ID token Google korban dengan `aud` = client ID iOS/web kita, dan masih berlaku (±1 jam). Sumbernya? App lain nggak bisa dapet token buat client kita (client ID iOS terikat bundle; ASWebAuthenticationSession balik ke app pemanggil). Token nggak di-log (`console.warn('google native', e)` cuma error). Token ada di memori app lalu dikirim lewat TLS ke Supabase. Jalur realistisnya cuma kompromi perangkat/proses, dan kalau itu terjadi penyerang udah bisa ambil sesi Supabase-nya langsung (SE-15).
**Fase 3.** Nonce di sini defense-in-depth melawan pencurian token. Kontrol primernya kerahasiaan token + validasi `aud`/`iss`/`exp` oleh GoTrue **[tergantung live: daftar Client IDs]**.
**Fase 4.** Pseudocode: `idToken curian → POST /auth/v1/token?grant_type=id_token {provider:google,id_token} → sesi`. Executable: di-skip (butuh GoTrue live + token asli). **Negatif:** token dengan `aud` client lain ditolak; token lewat `exp` ditolak.
**Fase 5 (13).** 1) Terpaksa: SDK iOS gratis nggak bisa dikasih nonce. 2) Didokumentasikan di komentar L183-185 dan diterima di L6. 3) Nggak ada kanal bocor token yang ditemukan. 4) Ya, ini "pola seram". 5) Validasi aud/exp tetap membatasi. 6) Penyerang nggak mengontrol token, harus mencuri. 7) N/A. 8) Nggak praktis tanpa kompromi lain yang lebih kuat. 9) **Ya**, defense-in-depth. 10) Sandbox iOS mencegah app lain membaca token. 11) Klaimnya teoretis. 12) Nggak. 13) Ketiadaan opsi nonce udah aku verifikasi di source paket.
**Gate:** 1 PASS · 2 **FAIL** (nggak ada jalur realistis buat dapet token) · 3 **FAIL** (DiD) · 4 pseudocode aja · 5 N/A · 6 PASS.
**Verdict: `SE-14 FALSE POSITIVE`. Risiko diterima. Prasyaratnya pencurian ID token, dan itu udah setara kompromi sesi.** Catatan: kalau suatu saat pindah ke paket premium / Credential Manager yang mendukung nonce, pasang pola Apple lalu matiin saklarnya. Pastikan juga "Client IDs" di provider Google cuma berisi client ID milik kita **[tergantung live]**.

---

## SE-15 / L5: refresh token di AsyncStorage

**Fase 1.** `supabase.ts:20-33`: `storage: AsyncStorage`, `persistSession:true`. auth-js nyimpen `sb-<ref>-auth-token` (access + **refresh token**) dan verifier PKCE (`GoTrueClient` `_saveSession`/`_removeSession` L5239-5244). Di iOS, AsyncStorage itu file di `Library/Application Support/<bundle>/RCTAsyncLocalStorage_V1/` dengan proteksi file default iOS (CompleteUntilFirstUserAuthentication). File itu ikut backup iCloud dan Finder/iTunes. Keychain `ThisDeviceOnly` nggak ikut.
**Fase 2.** Penyerang: orang yang bisa bikin atau baca backup Finder **tanpa enkripsi** (laptop bareng / komputer yang udah dipercaya HP), atau alat forensik ke HP yang pernah dibuka sejak boot. Kontrolnya penuh atas token yang terbaca. Batasnya: rotasi refresh token Supabase dengan deteksi reuse **[tergantung live]**. Begitu penyerang pakai token, sesi korban bisa ikut dicabut, tapi penyerang tetap dapet sesi.
**Fase 3.** Sesi penuh: baca/ubah/hapus semua script dan profil, plus `hapus-akun`. Datanya script konten afiliasi, nggak terlalu sensitif, tapi ini **account takeover**, bukan sekadar robustness.
**Fase 4.** Pseudocode: `backup tak terenkripsi → ekstrak RCTAsyncLocalStorage_V1/manifest.json → refresh_token → POST /auth/v1/token?grant_type=refresh_token → sesi`. Executable: di-skip, karena butuh perangkat/backup asli; bikin backup juga bertentangan dengan aturan nggak nyentuh perangkat. Perintah buat user (HP uji, akun uji): bikin backup Finder **tanpa** enkripsi, lalu cari `refresh_token` di file app `com.affili.app` pakai iMazing / `idevicebackup2` + grep. **Negatif:** dengan adaptor Keychain `ThisDeviceOnly` (atau LargeSecureStore), token di backup cuma ciphertext dan kuncinya nggak ikut.
**Fase 5 (13).** 1) Ini default resmi contoh Supabase RN. 2) Supaya nggak butuh modul native tambahan (L5). 3) Backup iCloud dienkripsi Apple, tapi Apple pegang kuncinya kecuali ADP. 4) Bukan cuma pola: token benar-benar polos. 5) Nggak ada validasi. 6) Penyerang dapet data dari artefak, bukan input. 7) N/A. 8) Praktis butuh akses fisik/backup, dan itu batasan nyata. 9) Sandbox iOS itu kontrol primer terhadap app lain, tapi **bukan** terhadap backup, jadi celahnya ada di luar cakupan sandbox. 10) Proteksi file iOS nggak berlaku buat backup. 11) Nyata, tapi butuh akses tinggi, jadi Rendah. 12) Nggak aku remehkan. 13) Isi storage key udah aku cek di source auth-js.
**Gate:** 1 PASS · 2 PASS (dengan akses backup) · 3 PASS (ambil alih sesi) · 4 PASS (pseudocode + perintah) · 5 N/A · 6 PASS (sandbox nggak menutup jalur backup).
**Verdict: `SE-15 TRUE POSITIVE`, Rendah.** `mobile/lib/supabase.ts:22`. Skenario: pasangan atau rekan yang punya akses Mac tempat HP pernah di-backup tanpa enkripsi bisa ngambil sesi Affili korban dan login sebagai dia sampai refresh token dicabut. Fix: adaptor storage `expo-secure-store` (Keychain `WHEN_UNLOCKED_THIS_DEVICE_ONLY`) dengan pola LargeSecureStore (kunci AES di Keychain, ciphertext di AsyncStorage). Butuh build native, jadi bareng build rilis berikutnya.

---
## SE-16: penanda pindah tamu nggak pernah dibatalin (rute deep)

**Fase 1.1, data flow (lintas modul, async).**
- `AkunScreen.tsx:302` tombol Daftar → `daftarDariTamu` (`auth.ts:324-329`) → `catatPindah(u.id)` (`pindahLokal.ts:21`) nulis `affili.pindah.v1 = local-<djb2("demo@afili.local")>` → `signOut({keDaftar:true})`.
- `App.tsx:323-325` buka borang Daftar. User bisa balik lalu tap "Coba tanpa akun" (`LoginScreen.tsx:52-58` → `signInLocal`, `auth.ts:278-284`). Di situ **nggak ada** `batalPindah`. `grep batalPindah` di luar node_modules: cuma definisinya (`pindahLokal.ts:24`).
- Id tamu **konstan per HP** (`auth.ts:289`, djb2 dari email tetap), jadi laci tamu yang lama dan yang baru itu laci yang sama.
- Login nyata berikutnya, kapan pun dan oleh siapa pun: `signInWithGoogle`/`googleNative`/`signInWithApple` → `masukRemote` (`auth.ts:313-318`) → `jalankanPindah(u.id)` (`pindahLokal.ts:40-59`): gabung laci tamu ke `affili.scripts.v1.<uid>`, hapus `affili.sync.v1.<uid>`, hapus laci tamu, hapus penanda.
- Lalu `App.tsx:300-305` → `openStore(uid)` → `mulaiSync`. Tanpa catatan sync, semua script ditandai kotor (`sync.ts`, DOSSIER F3 langkah 4) lalu di-upsert ke tabel `script` dengan `user_id` akun itu.

**1.2 Kontrak API.** AsyncStorage persisten tanpa TTL. `jalankanPindah` cuma ngecek `dari === keId`. Penanda nggak punya waktu, nggak terikat ke akun mana pun, dan nggak minta konfirmasi.
**1.3 Proteksi lingkungan.** Nggak ada. Ini murni logika app.
**1.4 Rujukan silang.** Komentar `pindahLokal.ts:11` ("tamu yang buka layar daftar terus batal, script-nya nggak kesentuh") cuma benar buat **datanya** saat batal, bukan buat **penandanya**. Komentar `batalPindah` (L23) sendiri bilang perlu dipanggil "misal tamunya login akun lain lewat jalur biasa", tapi nggak pernah dipanggil.

**Fase 2.1, kontrol.** Yang menerima data (orang kedua) cukup login pakai akun Google/Apple-nya sendiri di HP itu. Dia nggak perlu input khusus. Pemilik data (tamu) nggak tahu penandanya masih hidup.
**2.2 Matematika / state.** Penanda diset ⇒ dihapus cuma di `jalankanPindah` L58. Jalan lain yang menghapusnya: nggak ada (hapus akun tamu `auth.ts:385-391` juga nggak menghapus `affili.pindah.v1`). Jadi `∀ t > t_catat`: login nyata pertama pasti memicu penggabungan. Terbukti.
**2.3 Race.** Nggak dibutuhkan. Jendelanya tanpa batas (bisa berminggu-minggu).
**2.4 Adversarial.** HP keluarga / HP toko / HP pinjaman: tamu A bikin script, tap Daftar, batal, lanjut sebagai tamu. Lalu B login akun miliknya → semua script A pindah ke akun B dan naik ke server B. Laci A di HP dikosongin, jadi A kehilangan aksesnya. Kalau A sendiri yang login belakangan (skenario yang dimaksud), hasilnya justru benar. Bug-nya ada di skenario orang lain.

**Fase 3.** Info disclosure (konten script tamu A, termasuk nama produk, catatan, dan hook, ke akun B dan server B) + kehilangan data buat A. Sensitivitasnya rendah-sedang: konten jualan, bukan kredensial. Dari sisi model keamanan: laci tamu memang **sudah** bisa dibaca siapa pun yang tap "Coba tanpa akun" di HP itu (id konstan). Jadi yang benar-benar baru dari SE-16 adalah (a) data pindah ke **server, ke akun orang lain**, dan bertahan setelah HP direset, dan (b) A kehilangan datanya. Ini bukan kegagalan defense-in-depth, tapi transisi state yang salah.

**Fase 4.** Pseudocode:
```
catatPindah(ID_TAMU) → signOut → [batal] → signInLocal()  (penanda tetap)
... t+minggu ...
B: signInWithApple() → masukRemote(uB) → jalankanPindah(uB) → scripts.v1.uB ⊇ script A → sync upsert user_id=uB
```
Executable: `logika.test.mjs` tes 5 (transkripsi `pindahLokal.ts` + id djb2 asli): script `t1`, `t2` milik tamu masuk ke `uid-orang-lain`, laci tamu dihapus, catatan sync dihapus. **Negatif** (tes 6): tanpa tap Daftar, nggak ada yang pindah. Prasyaratnya cuma penanda yang ketinggalan.
**Batas PoC:** transkripsi, bukan modul asli (modul asli narik RN/AsyncStorage native). Jalur `LoginScreen → signInLocal` tanpa `batalPindah` udah aku cek langsung di source.

**Fase 5 (13).**
1. Penjelasan non-bug: fitur "bawa script pas daftar". Developer mungkin nganggep orang yang tap Daftar pasti daftar akun sendiri.
2. Justifikasi: HP biasanya dipakai satu orang.
3. Konteks yang hilang: mungkin ada konfirmasi di UI. Udah aku cek: nggak ada, `masukRemote` langsung gabung.
4. Bukan pola seram. Alurnya ditelusuri sampai sync.
5. Validasi `dari === keId` nggak mencegah skenario ini.
6. Data tamu itu data korban, bukan data tepercaya.
7. Bukti state: penanda cuma dihapus di satu tempat.
8. Praktis: butuh HP bareng + urutan Daftar→batal. Jarang, tapi wajar terjadi.
9. Bukan defense-in-depth. Ini logika primer.
10. Nggak ada proteksi runtime yang relevan.
11. Halusinasi? Nggak. Dibuktikan oleh PoC dan grep.
12. Nggak aku tolak karena "jarang".
13. `batalPindah` memang nggak dipanggil di mana pun (grep ulang).

**Gate:** 1 Proses PASS · 2 Reachability PASS · 3 Real impact PASS (data ke akun/server orang lain + kehilangan data) · 4 PoC PASS · 5 Math/state PASS · 6 Environment PASS.
**Verdict: `SE-16 TRUE POSITIVE`, Rendah.** `mobile/lib/pindahLokal.ts:21-24,40-58`, `mobile/lib/auth.ts:313-318,324-329`, `mobile/screens/LoginScreen.tsx:52-58`.
**Fix:** simpan `{idTamu, waktu}` dengan kedaluwarsa (misal 30 menit). Panggil `batalPindah()` di `signInLocal` dan di `hapusAkun`. Sebelum gabung, tampilkan konfirmasi "Pindahkan N script dari mode tamu ke akun ini?".

---

## SE-17: `affili://dev/*` dan poll `localhost:8099`

**Fase 1.** `App.tsx:348-367`: `if (!__DEV__) return;` dicek **sebelum** `require('./lib/devJalan')`, sebelum `Linking.addEventListener`, dan sebelum `setInterval(fetch localhost:8099)`. `devJalan.ts:113-163`: perintah `tamu`, `nama`, `keluar`, `kosong` (hapus semua script lewat `removeScript`, yang kalau akunnya nyata ikut jadi soft-delete di server lewat sync), `contoh`, `panjang`, `layar`, `push`.
**Profil EAS** (`mobile/eas.json`):
- `development`: `developmentClient: true`, `distribution: internal`. Dev client memuat bundle dari Metro dalam mode dev ⇒ `__DEV__ = true`. **Kena.**
- `development-simulator`: turunan `development`, cuma Simulator. **Kena**, tapi Simulator doang.
- `preview`: build Release, `distribution: internal` ⇒ bundle produksi, `__DEV__ = false`. **Aman.**
- `production`: Release ⇒ `__DEV__ = false`. **Aman.** Field `environment` di EAS cuma milih env var, nggak mengubah `__DEV__`.

Nggak ada `__DEV__` lain dan nggak ada `Linking` handler lain di produksi (grep). Modul `devJalan` ikut ter-bundle (`require` statis), tapi nggak bisa dijangkau.
**Fase 2.** Di produksi: nggak bisa dijangkau (efeknya langsung `return`). Di dev client: halaman web yang membuka `affili://dev/kosong` memicu prompt iOS "Buka di Affili?". Tester harus menyetujuinya. Poll `localhost:8099` di iPhone fisik nembak HP itu sendiri. App lain di iOS praktis nggak bisa listen di background. Di Simulator, `localhost` itu Mac, jadi proses lokal mana pun di Mac bisa ngirim perintah. Itu mesin developer sendiri.
**Fase 3.** Cuma build dev yang dipasang di HP developer/tester terdaftar (ad hoc). Dampak maksimal: script akun yang sedang terbuka di build dev terhapus (soft-delete, bisa dipulihkan dari DB). Nggak ada dampak ke pengguna App Store / TestFlight produksi.
**Fase 4.** Pseudocode (dev saja): `<a href="affili://dev/kosong">` → prompt iOS → izinkan → `removeScript(*)` → sync soft-delete. Executable: di-skip, karena butuh dev client di perangkat/Simulator, dan itu dilarang. **Negatif:** build `preview`/`production`: `__DEV__` false, jadi L349 `return`, nggak ada listener, nggak ada poll.
**Fase 5 (13).**
1. Alat screenshot/QA yang sengaja dibuat.
2. Dijaga `__DEV__` dan didokumentasikan (`devJalan.ts:6-7`).
3. Build TestFlight pakai `production`/`preview`. Ini asumsi alur rilis. `eas.json` nggak punya profil lain.
4. Kelihatan berbahaya, tapi jalur debug.
5. Gerbang `__DEV__` memang mencegahnya di rilis.
6. Penyerang bisa mengontrol URL, tapi cuma di build dev.
7. N/A.
8. Nggak praktis buat pengguna nyata.
9. Gerbang `__DEV__` itu kontrol primer, dan dia utuh.
10. Bundler RN mengganti `__DEV__` dengan konstanta saat build rilis.
11. Ini red flag "debug path dianggap produksi" dari `false-positive-patterns.md`.
12. Nggak aku remehkan. Risiko dev tetap dicatat.
13. Gerbang L349 udah aku baca ulang.

**Gate:** 1 PASS · 2 **FAIL** (nggak bisa dijangkau di build rilis) · 3 **FAIL** (cuma build dev) · 4 pseudocode · 5 N/A · 6 **FAIL** (`__DEV__=false` menutup jalurnya sepenuhnya).
**Verdict: `SE-17 FALSE POSITIVE` (produksi). Gerbang `__DEV__` di `App.tsx:349` menutup jalurnya di profil `preview` dan `production`.** Hardening (Info): jangan pernah bagikan build `development` ke tester non-developer. Di `devJalan`, batasi `kosong`/`keluar` ke user `local`, atau wajibkan token acak per sesi di URL.

---

## C-1 (BARU): "Keluar" waktu offline nggak ngehapus sesi (rute deep: async + library)

**Fase 1.1.** `auth.ts:300-306` `signOut()` → `supabase.auth.signOut().catch(()=>{})` (scope default `global`) → `set(user:null)` → `persist(null)` (cuma `affili.session.v1`).
auth-js 2.111.0 `_signOut` (`GoTrueClient.ts:4056-4090`): `_useSession` → `__loadSession`. Kalau access token udah kedaluwarsa, dia manggil `_callRefreshToken`. Offline ⇒ `AuthRetryableFetchError` dan sesi **nggak** dibuang (L5077-5105: `_removeSession` cuma dijalankan buat error non-retryable). `__loadSession` balikin error ⇒ di `_signOut`, `sessionError && !isAuthSessionMissingError` ⇒ **`return` tanpa `removeCurrentSession()`** (L4063-4065).
**1.2.** Kalau access token masih berlaku, jalurnya beda: `admin.signOut` gagal karena jaringan ⇒ `removeCurrentSession()` (L4078-4083). Jadi kebocorannya cuma terjadi di kombinasi offline + token kedaluwarsa.
**1.3.** Lalu `loadAuth()` di start berikutnya (`auth.ts:77-91`): `getSession()` → refresh online berhasil ⇒ sesi dengan email ⇒ user **login lagi** sebagai akun lama.
**1.4.** Laporan sharp-edges udah nandain ini sebagai "jalur `_useSession` error, belum ditelusuri". Sekarang udah ditelusuri dan terbukti.
**Fase 2.** Pemicunya kondisi korban, bukan penyerang: HP offline (mode pesawat / sinyal jelek) dan app nggak di-refresh lebih dari 1 jam (`supabase.ts:40-46` menghentikan auto-refresh di background). Itu kondisi umum. Yang diuntungkan: orang berikutnya yang membuka app di HP itu saat online. Race: nggak perlu.
**Fase 3.** Pengguna mengira sudah keluar (UI langsung pindah ke layar masuk), padahal refresh token masih ada di disk. Orang lain yang membuka app kemudian masuk sebagai akun korban: baca/ubah/hapus script, bahkan hapus akun. Juga, `global` signOut nggak pernah sampai ke server, jadi sesi di HP lain juga nggak dicabut. Dampaknya nyata (akses akun) di model HP bareng. Bukan defense-in-depth, karena logout memang kontrol primer buat HP bareng.
**Fase 4.** Executable dengan **auth-js asli**: `lib-contracts.test.mjs` tes 4. Sesi di memory storage dengan `expires_at` 2 jam lalu, fetch selalu throw `TypeError('Network request failed')` → `signOut()` balikin error setelah sekitar 25 detik retry, dan `sb-test-auth-token` **masih berisi** `RT-rahasia`. **Negatif** (tes 5): token masih berlaku + offline → sesi dihapus.
**Fase 5 (13).**
1. Library sengaja menyimpan sesi saat error jaringan supaya user nggak ter-logout diam-diam.
2. Developer app nggak tahu jalur ini; `.catch(()=>{})` nganggep signOut selalu beres secara lokal.
3. Konteks: `persist(null)` nggak menyentuh kunci `sb-*`.
4. Bukan cuma pola. Terbukti pakai library asli.
5. Nggak ada validasi yang mencegah.
6. Bukan data penyerang. Ini state sesi.
7. Kondisinya terbukti (`expires_at < now` ∧ offline).
8. Praktis: ya, di HP bareng.
9. Kontrol primer.
10. Nggak ada proteksi OS.
11. Bukan halusinasi (PoC).
12. Nggak aku remehkan karena butuh offline.
13. Baris auth-js yang aku kutip udah aku baca dan jalankan.

**Gate:** 1 PASS · 2 PASS · 3 PASS · 4 PASS · 5 PASS · 6 PASS.
**Verdict: `C-1 TRUE POSITIVE`, Rendah.** `mobile/lib/auth.ts:301`.
**Fix:** setelah `signOut()`, kalau ada error (atau selalu), panggil `supabase.auth.signOut({ scope: 'local' })`. Kalau itu juga gagal, hapus kunci `sb-*-auth-token`, `-code-verifier`, dan `-user` dari AsyncStorage secara manual. Coba lagi revoke global di server saat online, atau terima keterbatasan itu dan tulis di UI.

---

## C-2 (BARU): notifikasi pengingat tetap bunyi setelah keluar / hapus akun

**Fase 1.** `notify.ts:85-151` menjadwalkan notifikasi lokal dengan body nama produk (`${produk[0]}, ${durasi} detik...` / daftar produk). `App.tsx:316-319`: `if (!auth.user || !storeReady) return;`, jadi saat logout efeknya **nggak jalan** dan jadwal lama nggak disentuh. `grep cancelAll` di luar `notify.ts`: nol. `signOut`/`hapusAkun` (`auth.ts:300-306,361-396`) nggak membatalkan notifikasi.
**Fase 2.** Pemicunya waktu: notifikasi tetap terjadwal (iOS menyimpannya di sistem, terpisah dari app). Yang dapet info: siapa pun yang melihat layar kunci HP itu setelah akun keluar atau dihapus.
**Fase 3.** Bocor nama produk / jadwal syuting akun yang udah keluar atau **dihapus** ke pengguna HP berikutnya. Data yang katanya "dihapus permanen" masih muncul. Sensitivitasnya rendah.
**Fase 4.** Pseudocode: `script terjadwal besok 19:00 → Keluar/Hapus akun → efek App.tsx return awal → besok 18:00 banner "Serum X, 30 detik"`. Executable: di-skip, karena butuh runtime expo-notifications di perangkat. Langkah buat user di HP uji: bikin script dengan jadwal +5 menit, izinkan notifikasi, keluar, tunggu, banner tetap muncul. **Negatif:** kalau setelan pengingat mati, `syncSekarang` cancelAll (L97-99), tapi itu cuma jalan kalau ada user yang login.
**Fase 5 (13).** 1) Mungkin sengaja: pengingat buat pemilik HP. 2) Developer fokus ke satu pengguna per HP. 3) Login ulang ke akun lain memang menjadwalkan ulang (cancelAll di L127), tapi cuma kalau ada script. 4) Bukan cuma pola. 5) N/A. 6) N/A. 7) N/A. 8) Praktis: ya. 9) Bukan DiD, ini kebocoran langsung. 10) Nggak ada. 11) Nyata. 12) –. 13) Gerbang L317 udah aku baca ulang.
**Gate:** 1 PASS · 2 PASS (pengamat lokal) · 3 PASS (info disclosure kecil) · 4 PASS (pseudocode + langkah manual) · 5 N/A · 6 PASS.
**Verdict: `C-2 TRUE POSITIVE`, Rendah/Info.** `mobile/App.tsx:316-319`, `mobile/lib/auth.ts:300-306,361-396`. **Fix:** panggil `cancelAll()` (`notify.ts:154`) di `signOut()` dan `hapusAkun()`, atau di efek App saat `!auth.user`.

---

## C-3 (Info): sisa lokal setelah hapus akun dan setelah logout

**Yang dihapus `hapusAkun`** (`auth.ts:379-395`): `affili.scripts.v1.<uid>`, `affili.sync.v1.<uid>`, `affili.foto.v1.<id>` **yang dirujuk script saat ini**, `affili.namaTamu.v1` (tamu), `affili.drafBikin.v1:<uid>`, `affili.session.v1`, sesi `sb-*` (lewat `signOut`, online karena `invoke` harus sukses dulu).
**Yang tertinggal:**
- Foto yatim: `simpanFoto` dipanggil **sebelum** generate (`CreateScriptScreen.tsx:378`). Kalau generate gagal atau dibatalkan tanpa script, `affili.foto.v1.<id>` nggak dirujuk siapa pun dan nggak ikut terhapus (Info, privasi foto produk).
- Event Kalender HP (`agenda.ts:52,57,88`, judul "Syuting: <produk>" + premis/hook). User sendiri yang mengekspor, tapi dialog hapus akun cuma menyebut "Video di Galeri", bukan Kalender (Info, perlu disebut di teks dialog).
- Notifikasi terjadwal (C-2).
- File cache `expo-image-manipulator` (`saveAsync`, `image.ts:56`) di direktori cache sampai OS membersihkannya (Info).
- `affili.pindah.v1` (SE-16), `affili.setelan.v1` (termasuk persetujuan AI, berlaku lintas akun), `affili.onboarding.v1`, `affili.notif.ditawarkan`, preferensi prompter. Non-pribadi.
- Server: `laporan` (user_id null, isinya tetap), `tester` (email), user anonim lama (SE-10 / DOSSIER 3.1), token Apple nggak dicabut (A-apple #5, **MUST** buat App Store).

**Setelah logout biasa (desain, `App.tsx:297`: "logout ngosongin tanpa hapus disk"):** script, sync, foto, dan draf akun nyata tetap di disk. Mereka cuma tampil lagi kalau uid yang sama login. Pengguna berikutnya nggak bisa melihatnya lewat UI, kecuali lewat C-1. Laci tamu (id konstan) terbuka buat siapa pun yang tap "Coba tanpa akun". Itu sesuai desain, tapi perlu disadari di HP bareng.
**Verdict:** catatan kepatuhan / Info, bukan celah yang bisa dieksploitasi. **Fix:** di `hapusAkun`, sapu semua kunci `affili.foto.v1.*` yang nggak dirujuk (`getAllKeys` + filter), `batalPindah()`, `cancelAll()`. Sebut Kalender di teks konfirmasi. Cabut token Apple di `hapus-akun` (`/auth/revoke` Apple, butuh refresh token Apple yang disimpan saat login).

---

## Verifikasi tambahan (OK)

- **Apple nonce** (`auth.ts:234-256`): `Crypto.randomUUID()` (CSPRNG), SHA-256 dikirim ke Apple, nonce mentah ke `signInWithIdToken` (auth-js `GoTrueClient.ts:2156-2166` meneruskan `nonce`). Benar.
- **Google PKCE (jalur web)**: `flowType:'pkce'` (`supabase.ts:31`). `cryptoPolyfill.ts:26-44` mengisi `getRandomValues` (expo-crypto CSPRNG) dan `subtle.digest` SHA-256 (algoritma lain di-throw), jadi nggak turun ke `plain`/`Math.random`. Redirect ditangkap `openAuthSessionAsync`, lalu `exchangeCodeForSession` butuh verifier dari storage. Benar.
- **Server**: uid selalu dari `getUser(token)` (`hapus-akun/index.ts:39-41`), body nggak dibaca.

## Rantai exploit dalam batch

1. **SE-15 + SE-9:** backup tanpa enkripsi → refresh token → sesi → `hapus-akun`. Rantainya valid, tapi SE-9 tetap nggak nambah kemampuan berarti (token yang sama udah bisa DELETE semua baris). Dampak rantai = dampak SE-15 (ambil alih akun), tetap **Rendah** karena butuh akses backup.
2. **C-1 + HP bareng (+ SE-9):** korban keluar waktu offline → pengguna berikutnya buka app online → otomatis masuk akun korban → bisa baca/hapus script atau hapus akun dari UI. Ini rantai paling realistis di batch, **Rendah-Sedang**. Prasyaratnya cuma kondisi jaringan, tanpa alat apa pun.
3. **SE-16 + C-1:** tamu A batal daftar (penanda nempel), B keluar offline, sesi B nempel. Saat online, B login otomatis lewat `loadAuth`, **bukan** lewat `masukRemote`, jadi `jalankanPindah` **nggak** jalan di jalur ini. Rantai **gagal**. SE-16 cuma terpicu oleh login interaktif.
4. **SE-10 + SE-3/L1:** user anonim yatim terus menumpuk dan bisa dipakai buat nulis ke DB/Storage. Itu di luar batch ini dan udah tercakup di L1/L2 (matikan anonymous sign-in).

## Prioritas fix (batch C)

1. C-1 (satu baris `signOut({scope:'local'})` setelah gagal + bersihkan kunci `sb-*`).
2. SE-16 (`batalPindah` di `signInLocal` + kedaluwarsa + konfirmasi).
3. C-2 (`cancelAll` saat keluar/hapus).
4. SE-15 (LargeSecureStore, bareng build native berikutnya).
5. Info: C-3, SE-8 (sebelum ada uploader), SE-10, SE-9, SE-14, SE-17.
