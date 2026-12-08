# L. Review keamanan cepat (manual, BUKAN audit plugin)

Tanggal 2026-12-08, branch `audit/ui-ux`. Audit ini cuma membaca, tidak ada kode yang diubah.

**Batasan:** tidak ada plugin Trail of Bits yang benar-benar dijalankan (tool `Workflow` belum aktif di sesi ini). Instruksi `insecure-defaults`, `audit-context-building` dan `fp-check` cuma dibaca lalu idenya ditiru manual. Hanya sekitar 10 file paling rawan yang dibaca. Tidak ada analisis per fungsi, Semgrep, CodeQL, sharp-edges atau supply-chain-risk-auditor. Audit lengkap menyusul di laporan M.

Yang dicek: `supabase/functions/*` (llm, hapus-akun, daftar-tester), `supabase/migrations/0001–0007`, `mobile/lib` (auth, supabase, llm, config, devJalan), `mobile/app.json`, `.gitignore` + riwayat git, dependensi npm. Folder `web/` (halaman legal statis) tidak dicek.

## Yang sudah aman

- Tidak ada kunci rahasia di repo maupun di riwayat git. `.env` di-ignore, yang pernah di-commit cuma `.env.example`.
- Kunci OpenAI hanya ada di server (secret Edge Function). Di app, `LAB.keys` selalu kosong (tanpa awalan `EXPO_PUBLIC_` + cek `DI_NODE`).
- Prompt disusun server, app cuma kirim isian form yang dicek ketat (`bacaPermintaan`, batas 32 KB). Jatah dicek sebelum OpenAI dipanggil.
- Semua tabel pakai RLS `auth.uid() = user_id`. Tabel kuota/laporan/tester tertutup buat `anon` & `authenticated`. Fungsi `security definer` pakai `search_path = ''` dan hak eksekusinya dicabut dari publik.
- Batas panjang kolom ada di database (bukan cuma di app).
- Login Google pakai PKCE, login Apple pakai nonce ber-hash.
- Jalan pintas `affili://dev/...` cuma ada di balik `__DEV__`, terbuang di build rilis.
- `hapus-akun` menentukan siapa yang dihapus dari token, bukan dari isi permintaan.

## Temuan

| # | Tingkat | Status | Temuan |
|---|---|---|---|
| L1 | Sedang | Terbukti dari kode | Login anonim: jatah AI global bisa dihabiskan satu orang |
| L2 | Sedang | Terbukti dari kode | Bucket `foto` terbuka buat upload, padahal app tidak memakainya |
| L3 | Sedang | Perlu dicek di server | Batas per IP form tester mungkin bisa diakali → email spam dari info@affili.id |
| L4 | Rendah | Terbukti dari kode | Pesan error OpenAI diteruskan mentah ke app |
| L5 | Rendah | Terbukti dari kode | Token sesi disimpan di AsyncStorage, bukan Keychain |
| L6 | Rendah | Diterima | Google "Skip nonce check" menyala |
| L7 | Rendah | Terbukti dari kode | Token admin dibandingkan dengan `!==` biasa |
| L8 | Info | Alarm palsu untuk app | 7 kerentanan `npm audit` semuanya di alat build, bukan di app |

### L1. Login anonim menghabiskan jatah AI global (sudah dikenal, belum ditutup)

`mobile/lib/llm.ts:94` memanggil `signInAnonymously()`. Tiap sesi anonim dapat `AI_BATAS_TAMU` (60/hari) di `supabase/functions/llm/index.ts`, dan siapa pun bisa bikin sesi baru tanpa batas pakai anon key (yang memang publik di dalam .ipa). Sekitar 84 sesi sudah cukup menghabiskan `AI_BATAS_GLOBAL` 5000/hari, AI mati untuk semua user, dan tagihan OpenAI naik. Sesi anonim juga berperan `authenticated`, jadi bisa menulis baris `script`/`simpanan` tanpa batas jumlah.

Perbaikan (sudah disepakati 2026-12-06, wajib sebelum submit): AI wajib login Apple/Google, matikan "Allow anonymous sign-ins" di Supabase, buang jalur anonim di `tokenSesi`.

### L2. Bucket `foto` bisa dipakai jadi hosting gratis

`0002_data.sql` + `0004_kunci_akses.sql`: siapa pun yang punya sesi (termasuk anonim) boleh upload ke `foto/<uid>/...`, 5 MB per file, tanpa batas jumlah file. App sendiri tidak pernah upload ke Storage (tidak ada `storage.from('foto')` di `mobile/`), jadi celah ini tidak memberi manfaat apa-apa. Yang ada cuma biaya penyimpanan kalau disalahgunakan.

Perbaikan: selama belum dipakai, hapus policy `"foto sendiri"` (atau batasi ke `insert` saja + kuota). L1 yang ditutup juga mengecilkan risiko ini, tapi akun Apple/Google palsu tetap bisa dibuat.

### L3. Batas per IP di `daftar-tester` mungkin bisa diakali

`supabase/functions/daftar-tester/index.ts`: IP diambil dari elemen **pertama** `x-forwarded-for`. Kalau proxy Supabase meneruskan header itu dari klien (tinggal menambahkan IP asli di belakang), penyerang bisa mengganti nilainya tiap permintaan, sehingga batas 5 per 10 menit tidak berlaku. Akibatnya server bisa disuruh mengirim email TestFlight ke alamat apa saja tanpa batas lewat SMTP Hostinger info@affili.id. Isinya tetap, tapi reputasi domain bisa rusak atau akun SMTP disuspend.

Belum diverifikasi karena butuh tembakan ke server live. Cara cek: kirim dua permintaan dengan header `X-Forwarded-For: 1.1.1.1` dan `2.2.2.2` dari mesin yang sama, lalu lihat `ip_hash` di tabel `tester`. Perbaikan apa pun hasilnya: tambah batas global (misal maks 30 email terkirim per jam, hitung dari kolom `terkirim`).

### L4. Pesan error OpenAI diteruskan ke app

`llm/index.ts`: untuk status selain 200/429, `sebab` (pesan error OpenAI) dikirim ke klien. Pesan OpenAI kadang memuat ID organisasi atau detail model. Perbaikan: cukup `console.error` di server, ke app kirim `{ error: 'openai', status }` saja.

### L5. Token sesi di AsyncStorage

`mobile/lib/supabase.ts` memakai `storage: AsyncStorage`. Di iOS isinya file biasa di sandbox app (ikut backup), bukan Keychain. Risiko kecil karena butuh akses fisik/backup. Perbaikan: adapter `expo-secure-store`. Ini modul native, jadi butuh build ulang, sebaiknya bareng build rilis berikutnya.

### L6. Google "Skip nonce check"

`mobile/lib/auth.ts:177`: memang wajib untuk SDK Google iOS. ID token yang bocor bisa dipakai ulang sampai kedaluwarsa (±1 jam). Diterima, tidak perlu diubah.

### L7. Token admin pakai `!==`

`daftar-tester`: `dari !== token`. Perbandingan ini secara teori bocor lewat waktu respon, tapi lewat jaringan praktis tidak bisa dieksploitasi. Kalau sempat: bandingkan hash SHA-256 kedua nilai.

### L8. `npm audit`: 7 temuan, semuanya alarm palsu untuk app

`cross-spawn` (hanya Windows), `shell-quote`, `ws`, `minimatch`, `terser`, `@expo/fingerprint`, `expo` masuk lewat `@expo/cli`, `metro`, dan dev-middleware. Semuanya alat build/dev server di Mac, tidak ikut ke .ipa. **Jangan** jalankan `npm audit fix --force`, karena bisa menurunkan/menaikkan versi `expo` dan merusak SDK 58. Cukup ikut update patch Expo biasa (`npx expo install --fix`).

## Urutan kerja yang disarankan

1. L1 (memang sudah direncanakan sebelum submit).
2. L2: satu migrasi kecil.
3. L3: cek header, tambah batas global.
4. L4, lalu L5 bareng build berikutnya. L6–L8 dibiarkan.
