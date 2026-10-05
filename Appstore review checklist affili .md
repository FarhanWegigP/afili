# Checklist Review App Store — Affili

Breakdown 5 kategori App Store Review Guidelines Apple, disesuaikan sama stack Affili (React Native/Expo, Keycloak SSO, Supabase, RAG script generator, teleprompter camera, gamification quest). Dibuat supaya bisa langsung dipakai sebagai prompt buat Claude Code — cek satu-satu mana yang udah kepenuhi di codebase dan mana yang masih bolong.

## 1. Safety

- [ ] **Consent data**: Semua pengumpulan data (Supabase auth, Keycloak, analytics SDK) ada consent eksplisit dari user, bukan diam-diam dikumpulkan.
- [ ] **Age rating & konten**: Script yang di-generate nggak mengarah ke niche yang butuh age-restriction tinggi (produk terlarang, klaim kesehatan palsu, dll).
- [ ] **Moderasi konten AI**: Kalau user bisa custom prompt buat generate script, ada guardrail biar nggak generate konten kasar, menyesatkan, atau klaim palsu soal produk.
- [ ] **Disclosure data ke AI pihak ketiga**: Guideline 5.1.2(i) resminya minta app *clearly disclose* kalau data personal (misal input user buat generate script) dikirim ke layanan AI pihak ketiga (kalau RAG pipeline Affili manggil API LLM eksternal), dan minta consent eksplisit sebelum itu — bukan cuma ditaruh di privacy policy aja.
- [ ] **Permission & indikator recording**: Fitur teleprompter camera — pastikan ada `NSCameraUsageDescription` (dan `NSMicrophoneUsageDescription` kalau rekam audio) di `app.json`/`Info.plist`. Guideline 2.5.14 juga minta ada indikator visual/audible yang jelas SELAMA proses recording berlangsung, bukan cuma dialog permission di awal.
- [ ] **Data nggak dikompilasi tanpa consent langsung**: Kalau ada data dari FastMoss/TikTok Shop buat niche selection, pastikan itu bukan data personal user lain yang dikumpulkan tanpa consent mereka.
- [ ] **Leaderboard/fitur sosial di gamification (kalau ada)**: Kalau quest system nampilin progress/skor user lain (leaderboard), itu masuk kategori "user-generated content/social" — guideline 1.2 minta ada mekanisme report konten, block user, dan contact info publik yang gampang diakses.

## 2. Performance

- [ ] **App completeness**: Nggak ada layar "coming soon", placeholder text, atau fitur setengah jadi yang keliatan pas di-submit.
- [ ] **No crash di device asli**: Semua alur utama (generate script, content calendar, teleprompter, quest) dites di physical device, bukan cuma simulator.
- [ ] **Auth flow lengkap**: Sign up, login (termasuk lewat Keycloak SSO), logout, reset password — semua jalan tanpa dead-end.
- [ ] **Backend reachable**: Endpoint Supabase & RAG pipeline nunjuk ke environment yang stabil, bukan dev/staging yang bisa down pas direview.
- [ ] **SDK terbaru**: Build project pakai iOS 26 SDK (cek Xcode/Expo SDK version) — wajib buat submission baru sejak April 2026.
- [ ] **Demo account buat reviewer**: Karena ada login Keycloak, siapkan akun demo aktif (atau demo mode), dan jelaskan di App Review Notes cara reviewer akses generate script tanpa akun TikTok Shop asli.

## 3. Business

- [ ] **Monetisasi lewat In-App Purchase**: Kalau ada fitur premium (unlimited generation, akses niche khusus, dll), transaksinya WAJIB lewat StoreKit/IAP — bukan link checkout eksternal (Midtrans/Stripe/billing custom lewat Supabase).
- [ ] **Pricing & cancellation jelas**: Kalau ada subscription, harga, periode renewal, dan cara cancel harus keliatan jelas sebelum user bayar.
- [ ] **Reward quest nggak maksa enable fitur sistem**: Kalau gamification quest kasih reward (poin, akses fitur) dengan syarat user enable notifikasi/tracking, ini melanggar guideline 5.1.2(i) — lepas dari requirement reward.
- [ ] **Subscription nggak boleh syarat "tugas tambahan"**: Guideline 3.1.2(a) — kalau fitur premium (unlimited generation, dll) di-gate lewat subscription IAP, user harus dapet value itu begitu bayar, TANPA disuruh nyelesain tugas tambahan dulu (misal wajib nyelesain sekian quest, check-in harian). Reward gamifikasi biasa (poin/badge kosmetik) di luar subscription tetap boleh.
- [ ] **Nggak ngarahin keluar app buat bayar**: Nggak ada CTA kayak "upgrade di website kami" buat pembelian digital.

## 4. Design

- [ ] **Ikutin Human Interface Guidelines**: Navigasi, layout, komponen terasa native — bukan sekadar port dari web tanpa penyesuaian.
- [ ] **Third-party login butuh alternatif**: Kalau Keycloak SSO adalah satu-satunya cara login lewat provider pihak ketiga (Google/Facebook/dll, bukan sistem akun Affili sendiri), guideline 4.8 minta ada opsi login lain yang: (1) cuma minta nama+email, (2) bisa private-kan email, (3) nggak collect interaksi buat iklan. Solusi paling standar: tambahin "Sign in with Apple". Kalau Keycloak cuma jadi identity layer buat akun Affili sendiri (bukan social login pihak ketiga), kemungkinan besar nggak kena guideline ini — perlu dicek detail implementasinya.
- [ ] **Icon & branding orisinal**: Icon app nggak boleh pakai elemen brand TikTok (logo, warna khas, dsb) tanpa izin, meskipun app-nya ditujukan "untuk" TikTok Shop — guideline 4.1(c) larang pakai brand orang lain di icon/nama app.

## 5. Legal

- [ ] **Privacy policy link aktif**: Ada di App Store listing DAN di dalam app (misal di Settings), URL-nya beneran bisa diakses.
- [ ] **Account deletion di dalam app**: Salah satu alasan reject paling umum. Guideline 5.1.1(v) mewajibkan: kalau app support pembuatan akun (via Keycloak), harus ada cara hapus akun langsung dari dalam app — bukan cuma minta user email ke support.
- [ ] **App Privacy label akurat**: Isian di App Store Connect soal data yang dikumpulkan (email, usage data, dari Supabase/Keycloak/analytics) match sama praktik asli, bukan asal isi minimal.
- [ ] **Trademark "TikTok Shop"**: Paling krusial buat Affili — pastikan nama app, deskripsi, dan icon nggak pakai kata "TikTok"/"TikTok Shop" dengan cara yang kesan endorsed/affiliated resmi. Aman kalau ditulis deskriptif ("untuk creator affiliate marketing"), riskan kalau branding-nya nempel ke logo/trademark TikTok.
- [ ] **Terms of use data pihak ketiga (FastMoss, TikTok Shop)**: Beda dari soal trademark di atas — guideline 5.2.2 minta kalau app *pakai atau nampilin data* dari layanan pihak ketiga (data FastMoss buat niche selection, data TikTok Shop), itu harus diizinkan di ToS layanan tersebut, dan otorisasinya harus bisa ditunjukkan ke Apple kalau diminta.
- [ ] **Kepatuhan hukum lokal**: Kalau app nyimpen data user Indonesia lewat Supabase, cek kesesuaian sama UU PDP soal consent & penyimpanan data.

---

## Prompt siap pakai buat Claude Code

> Review codebase Affili (React Native/Expo) ini terhadap checklist App Store Review di file `appstore-review-checklist-affili.md`. Untuk tiap item: (1) cek apakah sudah diimplementasi — sebutkan file/lokasinya, (2) kalau belum, jelasin apa yang perlu ditambahin. Prioritaskan item di kategori Business (IAP) dan Legal (trademark TikTok, privacy policy) karena paling sering jadi alasan reject.