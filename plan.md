Oke, langsung. Ini narasi lengkap sistem Affili ver 1.

---

# Affili — Detil Sistem Aplikasi (Ver 1)

## 1. Gambaran Umum

Affili adalah aplikasi iOS (iPhone only, Bahasa Indonesia) untuk afiliator TikTok pemula. Fungsi intinya satu alur penuh: **bikin script → jadwalin → rekam pakai prompter**. Tiga fitur itu saling nyambung, bukan fitur terpisah, dan itu yang bikin Affili beda dari sekadar "AI script generator": kompetitor berhenti di teks, Affili nemenin sampai videonya jadi.

Stack: **React Native + Expo** (develop di Windows, build iOS via EAS Build cloud, Mac temen cuma buat submit App Store), backend **Supabase**

> **Dev di Windows — bisa penuh.** Nulis/jalanin/debug semua di Windows. Tes di iPhone beneran lewat app **Expo Go** (scan QR, nggak butuh Mac). Build .ipa lewat **EAS Build** (jalan di cloud Apple), submit App Store lewat **EAS Submit** (juga bisa dari Windows). Yang wajib: **Apple Developer Account $99/tahun** (mau pakai Mac atau enggak). Yang nggak bisa di Windows: **iOS Simulator** — tapi nggak masalah, tes di iPhone fisik malah lebih akurat. Mac cuma cadangan buat kasus native yang perlu Xcode langsung. (auth, Postgres, storage — free tier cukup banget buat target 1000 user/tahun), LLM via **Groq** (gratisan untuk fase tes, model Llama 4 Scout/Maverick yang udah multimodal jadi bisa baca foto produk sekalian; kalau vision-nya kurang oke, fallback: Gemini Flash free tier khusus buat analisa gambar, Groq buat generate teksnya).

## 2. Alur Aplikasi End-to-End

**First open:** logo animation → welcome → feature walkthrough 4 langkah (script generator → kalender → kamera+prompter → quest) → login/register (Sign in with Apple + Google, via Supabase Auth) → main page.

**Main page:** header berisi profil user + notifikasi + quotes motivasi, badan halaman nampilin ringkasan (jadwal konten hari ini, quest aktif, script terakhir), bottom HUD tiga tombol: **Home — Record — Schedule**. Tombol utama yang paling menonjol: "Buat Script".

**Alur inti (happy path):** user tap Buat Script → isi form → generate → di card hasil, tap tombol kalender (jadwalin) atau tombol kamera (langsung rekam) → rekam pakai prompter → video kesimpen ke camera roll → quest progress keupdate → user upload ke TikTok sendiri.

## 3. Spesifikasi Fitur

### 3.1 Script Generator (fitur utama)

**Layar Basic (form input):**
- Foto produk — opsional, dari galeri atau kamera, maks 3 foto
- Nama produk — wajib
- Kategori — dropdown (Skincare & Beauty, Fashion, Home & Living, Elektronik & Gadget, Food & Beverage, Ibu & Anak, Olahraga, Otomotif, Lainnya/isi sendiri)
- Detail produk / notes — opsional, teks bebas (harga, keunggulan, target pembeli, promo)
- Jumlah variasi — 1 sampai 3
- (Nice to have, kalau sempat) pilihan durasi target: 15 / 30 / 60 detik, dan gaya bahasa: santai / racun / informatif

**Proses di backend saat tap Generate:**
1. Kalau ada foto → kirim ke vision model → hasilkan deskripsi visual produk (bentuk, warna, packaging, kesan)
2. Rakit prompt: **System Prompt Playbook** (hasil distilasi buku hooks + buku afiliator kamu — taxonomy hook, aturan struktur detik-per-detik, gaya bahasa TikTok Indo) + **3-5 contoh dari Example Bank** yang di-filter sesuai kategori + data form user + deskripsi visual
3. Groq generate → parse jadi JSON terstruktur → simpen ke database → kirim ke app

**Layar Output:** auto-scroll ke hasil. Tiap variasi = satu card berisi:
- Label tipe hook (misal "Curiosity Gap") — biar user sekalian belajar
- Script terstruktur: **Hook (0-3 dtk) → Body/beats → Product reveal → CTA**, dengan penanda waktu
- Saran visual singkat per bagian (misal "close-up tekstur produk")
- Tombol per card: **📷 Rekam Sekarang** | **📅 Jadwalkan** | **🔄 Regenerate** (dengan input singkat "mau diubah gimana?") | **Copy**

Script tersimpan otomatis di library user (bisa diakses lagi kapan pun).

### 3.2 Example Bank + Playbook (kerjaan konten, pre-launch)

Ini fondasi kualitas output, dikerjain sebelum coding kelar: (a) distilasi buku jadi dokumen Playbook satu kali, (b) generate ±120 contoh script (8 kategori × 5 tipe hook × 3), (c) **kurasi manual** — buang yang generic, target akhir ±100 contoh bagus, disimpen di tabel Postgres dengan tag kategori + hook_type. Runtime cukup filter by kategori, belum perlu vector search. Arsitektur ini siap di-upgrade ke RAG (pgvector + transkrip video proven) di ver 2/3 tanpa rombak.

### 3.3 Kalender & Reminder

- View kalender bulanan + list harian
- Dari card script atau dari kalender langsung: bikin jadwal konten = pilih script + tanggal + jam + catatan
- **Notifikasi push lokal** (expo-notifications): muncul kayak notif IG di lockscreen, default H-1 jam + saat waktunya, bisa diatur
- **Sync ke Apple Calendar** (expo-calendar): event ikut muncul di Calendar bawaan iPhone
- Dari notif atau dari event di app → tap → langsung kebuka kamera dengan script itu terpasang di prompter
- Status per jadwal: planned → done (otomatis done kalau udah rekam, atau manual)

### 3.4 Kamera + Prompter

- Full-screen camera (expo-camera), depan/belakang
- **Prompter overlay**: teks script semi-transparan di atas preview, auto-scroll
- Kontrol: kecepatan scroll (slider), pause/resume (tap), **bisa digeser** posisinya (drag) dan diatur ukuran area teksnya, atur ukuran font & opacity
- Pilih script: dari flow sebelumnya udah kebawa otomatis, atau tap ganti → pilih dari library
- Rekam → preview → **trim sederhana** (potong awal/akhir, pakai expo-video/ffmpeg-kit) → simpan ke camera roll
- Selesai rekam → jadwal terkait ditandai done + quest progress naik

### 3.5 Quest & Reward (gamifikasi)

- **Daily quest**: contoh — generate 1 script, rekam 1 video, jadwalin konten besok
- **Weekly quest**: contoh — rekam 5 video minggu ini, pakai 3 kategori berbeda
- **Special quest**: contoh — selesaikan semua daily quest 7 hari berturut-turut
- Tracking otomatis dari aktivitas user (event: script_generated, video_recorded, schedule_created)
- Reward: poin → tukar potongan harga subscription. Detil ekonomi reward dibahas nanti sesuai request kamu; di ver 1 cukup sistem poin + satu jenis reward (voucher diskon) dengan cap, angkanya nyusul.

### 3.6 Notifikasi

Satu layar riwayat notifikasi: reminder jadwal, quest selesai/hampir expired, reward didapat, info dari Affili. Semua via push lokal dulu (belum perlu server push di ver 1).

### 3.7 Paket & Pembayaran

- **Affili Free**: script generator limited (kuota, angka nyusul), kalender basic
- **Affili Plus — Rp80.000/bln**: script generator penuh + schedule planner penuh
- **Affili Pro — Rp140.000/bln**: semua + prompter + quest system
- Monthly/yearly. Karena iOS, pembayaran wajib lewat **Apple In-App Purchase** (RevenueCat biar gampang) — catatan penting: Apple motong 15-30%, jadi harga di atas perlu dihitung ulang nanti
- Referral code: user baru dapet diskon, pemilik kode dapet komisi (tracking sederhana di database dulu, payout manual)

## 4. Arsitektur Teknis

```
iPhone (React Native + Expo)
   │
   ├── Supabase Auth (Apple / Google sign-in)
   ├── Supabase Postgres ← data user, scripts, schedules, quests, example_bank
   ├── Supabase Storage ← foto produk
   │
   └── Supabase Edge Function "generate-script"
          ├── (opsional) Vision model ← analisa foto
          └── Groq API ← Playbook + few-shot examples + input user
                 └── JSON script → simpan → return ke app
```

LLM **nggak dipanggil langsung dari app** (API key bocor kalau ditaruh di client) — semua lewat Edge Function. Notifikasi & calendar sync jalan lokal di device. Video nggak pernah diupload ke server (hemat storage, privasi aman).

**Tabel utama:** users, scripts (isi JSON terstruktur + kategori + hook_type), schedules (script_id, datetime, status), quests + quest_progress, rewards, example_bank, referrals.

## 5. Urutan Pengerjaan

**Fase 1 — Fondasi:** setup Expo + Supabase, auth, navigasi, main page skeleton.
**Fase 2 — Core:** Playbook + Example Bank (kerjaan konten, bisa paralel), Edge Function generate, layar Basic + Output. *Di titik ini app-nya udah punya nilai.*
**Fase 3 — Kalender:** schedule, notif lokal, Apple Calendar sync.
**Fase 4 — Kamera:** camera + prompter (draggable, speed control), trim, integrasi status done.
**Fase 5 — Lapisan bisnis:** quest system, paket + IAP/RevenueCat, referral, onboarding polish.
**Fase 6 — Rilis:** TestFlight ke beberapa afiliator beneran → perbaiki → App Store.

Prioritas kualitas: fase 2 adalah nyawa produk. Kalau output script-nya generic, fitur lain nggak nolong. Makanya kurasi Example Bank jangan diburu-buru.

## 6. Risiko yang Perlu Kamu Sadar

Groq free tier ada rate limit — cukup buat tes dan user awal, tapi siapin abstraksi provider biar gampang ganti model (satu function, ganti endpoint doang). Kualitas Bahasa Indonesia Llama perlu kamu tes serius di fase 2; kalau kaku, playbook + contoh bagus biasanya nolong banyak, tapi kalau tetep jelek, pindah ke Gemini Flash yang juga gratis. Dan harga tier vs potongan Apple 15-30% + biaya reward diskon itu PR hitung-hitungan sebelum launch.

---

Itu blueprint lengkapnya. Langkah konkret paling pertama yang gue saranin: **mulai dari Playbook** — bawa buku hooks-mu, kita distilasi bareng jadi system prompt. Itu bisa dikerjain sekarang juga tanpa nunggu setup apa pun. Gas?