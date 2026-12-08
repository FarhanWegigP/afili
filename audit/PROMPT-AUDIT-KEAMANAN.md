Tolong audit keamanan app Affili ini secara LENGKAP pakai plugin Trail of Bits yang sudah terpasang. Jangan pakai jalan pintas: jalankan plugin dan workflow-nya yang asli, jangan cuma membaca SKILL.md lalu meniru idenya. Kalau ada plugin atau tool yang tidak bisa jalan, BERHENTI dan bilang ke aku, jangan diganti dengan cara manual diam-diam.

## Konteks app
- Repo: /Users/wegig/afili, branch `audit/ui-ux`. App iOS "Affili" (Expo SDK 58, React Native 0.88, TypeScript) untuk kreator affiliate: bikin script video pakai AI, jadwal, rekam video.
- Backend Supabase: Edge Functions Deno di `supabase/functions/` (llm = jembatan ke OpenAI, hapus-akun, daftar-tester), migrasi SQL + RLS di `supabase/migrations/`.
- Login: Apple, Google, dan "coba tanpa akun" (sesi anonim Supabase). Kunci OpenAI hanya ada di server.
- Web statis (halaman legal + form tester) di `web/`, dihosting di Vercel.
- Ada review cepat sebelumnya di `audit/laporan/L-keamanan.md` (L1–L8). Itu BUKAN audit penuh. Jangan dipercaya begitu saja: verifikasi ulang tiap temuannya, dan cari yang terlewat.

## Cakupan (SEMUA file ini, bukan sampel)
- `mobile/App.tsx`, `mobile/navigation.ts`, `mobile/index.ts`, `mobile/theme.ts`
- `mobile/lib/**`, `mobile/screens/**`, `mobile/components/**`, `mobile/scripts/**`
- `mobile/modules/video-tools/**` (modul native: TypeScript + kode iOS di `ios/`)
- `mobile/app.json`, `mobile/eas.json`, `mobile/package.json`, `mobile/package-lock.json`, `mobile/metro.config.js`
- `mobile/ios/Affili/` (Info.plist, entitlements, AppDelegate, dll.). JANGAN `mobile/ios/Pods`, `mobile/ios/build`.
- `supabase/functions/**`, `supabase/migrations/**`
- `web/**` (HTML/JS/CSS, form tester)
- `generate.py`, `.gitignore`, riwayat git (cari secret yang pernah ter-commit)
- Lewati: `node_modules`, `Pods`, `build`, `.expo`, aset gambar/font/video.

## Urutan kerja (pakai plugin ini, sesuai urutan)
1. **audit-context-building**: jalankan workflow-nya (`/audit-context-building:audit-context`, atau lewat skill-nya) ke `mobile/` (tanpa node_modules/ios) dan `supabase/`. Hasilnya `audit-context/DOSSIER.md` + file per fungsi. Ini jadi peta untuk langkah berikutnya.
2. **insecure-defaults**: `/insecure-defaults:audit .`
3. **sharp-edges**: ke `mobile/lib`, `supabase/functions`, `supabase/migrations`, `mobile/app.json`.
4. **supply-chain-risk-auditor**: ke `mobile/package.json` + lockfile, dan import `npm:` di Edge Functions. Bedakan dependensi yang ikut ke app di iPhone vs yang cuma alat build di Mac.
5. **static-analysis**: Semgrep (dan CodeQL untuk JavaScript/TypeScript kalau memungkinkan). Semgrep dan CodeQL BELUM terpasang di Mac ini: minta izinku dulu sebelum memasang (misal `brew install semgrep`). Kalau aku tolak, catat di laporan bahwa langkah ini dilewati.
6. **variant-analysis**: untuk tiap temuan yang terbukti, cari pola sejenis di seluruh kode.
7. **fp-check**: verifikasi SETIAP temuan (dari langkah 2–6 dan L1–L8) sampai dapat vonis TRUE POSITIVE / FALSE POSITIVE dengan bukti baris kode. Temuan yang belum diverifikasi tidak boleh masuk daftar utama.
8. Area yang harus dicek dengan sengaja (jangan sampai kelewat): RLS dan hak tiap peran (anon, authenticated, service_role) di semua tabel/fungsi/storage; penyalahgunaan sesi anonim (biaya OpenAI, kuota, Storage, spam baris DB); auth (Apple nonce, Google PKCE/skip nonce, refresh token, logout, hapus akun benar-benar menghapus semua data); prompt injection lewat isian form ke `llm`; validasi input dan bentuk jawaban AI; CORS; batas ukuran/rate limit; deep link `affili://` dan `__DEV__`; penyimpanan lokal (AsyncStorage vs Keychain, data sesudah logout); izin iOS dan entitlements; log yang membocorkan data; form tester di `web/` (XSS, spam email, header IP); secret di repo/riwayat git; privasi (data user yang dikirim ke OpenAI).

## Aturan (WAJIB)
- **Cuma cek, jangan ubah kode app.** Satu-satunya yang boleh ditulis: laporan dan file hasil audit (`audit-context/`, `audit/laporan/`).
- **Jangan panggil OpenAI** dan jangan jalankan `npm run lab`/`cek`/skrip apa pun yang memanggil AI. Aku bayar sendiri.
- **Jangan tembak server live** (Supabase Edge Function, affili.id) tanpa izinku. Kalau perlu tes live, tulis perintahnya di laporan, biar aku yang putuskan.
- **Jangan buka iOS Simulator, Xcode GUI, `expo run:ios`, rekaman layar, atau apa pun yang mengeluarkan suara.** Mac ini bisa kernel panic karena chip audio.
- **Jangan `npm audit fix`** atau upgrade paket apa pun.
- **Commit tiap 5–10 menit** atau tiap selesai satu langkah (laptop sering hang). Jangan push tanpa izin.
- Kalau sesi kepotong, lanjutkan dari langkah terakhir yang sudah di-commit, jangan mulai dari nol.

## Hasil akhir
Tulis `audit/laporan/M-keamanan-lengkap.md` dalam bahasa Indonesia santai, berisi:
1. **Tabel cakupan**: tiap file atau folder di cakupan + plugin mana yang sudah memeriksanya. File yang tidak tersentuh harus ditulis jelas sebagai "TIDAK DICEK" beserta alasannya.
2. **Plugin yang benar-benar jalan**: mana yang sukses, mana yang gagal atau dilewati, dan kenapa. Jujur.
3. **Daftar temuan**, urut dari paling parah: ID, tingkat (Kritis/Tinggi/Sedang/Rendah/Info), vonis fp-check, file:baris, skenario serangan konkret (siapa, ngapain, dampaknya), saran perbaikan.
4. **Status L1–L8**: masih ada / alarm palsu / beda tingkat.
5. **Urutan perbaikan** yang disarankan, dan mana yang wajib sebelum submit App Store.

Terakhir, kasih aku ringkasan singkat di chat (5–10 baris): berapa temuan per tingkat, 3 yang paling penting, dan apa yang tidak sempat dicek.
