# Audit UI/UX + Kepatuhan Apple: Affili

Mulai: 29 Nov 2026 malam. Target: sekitar 5 jam kerja.
Branch: `audit/ui-ux` (cabang dari `feature/value-upgrade`).
File ini diupdate terus selama audit. Centang = selesai, temuan dan hasilnya ditulis di bawah.

---

## 0. Aturan main

1. **Branch terpisah.** `feature/value-upgrade` tidak disentuh. Kalau semua jelek, pakai branch lama.
2. **Satu commit untuk satu jenis perubahan**, misalnya "kontras teks Calendar" atau "copy error
   Login". Mau batalkan satu: `git revert <hash>`. Semua hash dicatat di bagian Log (§9).
3. **Screenshot sebelum dan sesudah** dari simulator iPhone 17 (layar 6.3"):
   - `audit/shots/before/NN-nama.png` dan `audit/shots/after/NN-nama.png`, nama sama per layar.
   - Perubahan besar dapat screenshot pembanding sendiri: `audit/shots/besar/NN-a.png` (lama)
     dan `NN-b.png` (baru).
4. **[BESAR]** = mengubah layout, alur, atau rupa yang langsung kelihatan beda. Masing-masing
   ditulis alasannya, referensinya (link), dan cara balikinnya.
5. **Hemat OpenAI.** Maksimal 1–2 tes kecil, lalu pakai data contoh lokal. Supabase, EAS, dan
   App Store Connect tidak disentuh.
6. **Token yang sudah ada dipertahankan** (`theme.ts`, `lib/motion.ts`). Yang diganti cuma
   angka yang memang salah, dan dicatat.
7. **Jalan pintas khusus DEV** (`lib/devJalan.ts`, URL `affili://dev/...`) untuk lompat ke tiap
   layar dan isi data contoh. Dibungkus `__DEV__`, jadi tidak ikut ke build App Store.

---

## 1. Riset referensi dari web (dikerjakan sendiri)

| Topik | Sumber yang dicari | Dipakai untuk |
|---|---|---|
| Aturan review Apple terbaru | App Review Guidelines (developer.apple.com), berita update Nov 2025 soal AI pihak ketiga | §2 kepatuhan |
| Alasan reject paling sering 2025–2026 | Daftar Apple + RevenueCat, Adapty, dll. | Prioritas §2 |
| Human Interface Guidelines iOS 26 | Halaman HIG: Typography, Tab bars, Buttons, Accessibility, Motion, Onboarding, Sign in with Apple (aturan tombol) | §3 dan §4 |
| Pola persetujuan AI yang bagus | Contoh layar consent AI di app iOS populer | Desain layar izin AI |
| App sejenis | **screensdesign-data**: app script/teleprompter/creator (BIGVU, Teleprompter Premium, CapCut, dll.) untuk onboarding, kosong-state, paywall, prompter | Pembanding per layar |
| Gerak bergaya iOS | transitions.dev token, WWDC "Design fluid interfaces", tulisan Emil Kowalski | §5 |

Semua link yang dipakai dicantumkan di temuan masing-masing.

---

## 2. Kepatuhan Apple (prioritas 1, karena ini yang bikin reject)

| # | Aturan | Yang dicek | Status awal |
|---|---|---|---|
| A1 | **5.1.2(i)** data ke AI pihak ketiga | Ada persetujuan eksplisit, terpisah, menyebut OpenAI dan data apa yang dikirim, **sebelum** data pertama dikirim | ❌ belum ada |
| A2 | **5.1.1(ii)** teks izin | Semua `NS…UsageDescription` jelas, bahasa Indonesia, menjelaskan alasannya | ❌ Reminders masih teks bawaan Inggris |
| A3 | **5.1.1(v)** hapus akun | Bisa dari dalam app, mudah ditemukan, termasuk akun Apple (cabut token) | cek |
| A4 | **4.8** login | Sign in with Apple tersedia, setara Google, tombol sesuai aturan HIG | cek |
| A5 | **2.1** kelengkapan | Tidak ada "segera hadir", placeholder, tombol mati, atau jalan buntu (termasuk Lupa password tanpa SMTP sendiri) | cek |
| A6 | **2.5.14** rekam | Indikator jelas selama kamera dan mikrofon merekam | cek |
| A7 | **3.1.1** pembayaran | Tidak ada CTA beli di luar IAP, tidak ada label "PRO" yang menjanjikan fitur berbayar | cek |
| A8 | **4.1 / 5.2** merek | Tidak ada logo TikTok atau kata yang terkesan resmi/endorsed | cek |
| A9 | **5.1.1(i)** privasi | Link Kebijakan Privasi dan Syarat bisa dibuka dari dalam app | cek |
| A10 | **1.1 / 1.2** konten AI | Ada saringan atau tombol lapor untuk hasil AI yang tidak pantas | cek |
| A11 | **2.3** metadata | Nama app dan screenshot cocok dengan isi app | cek |
| A12 | **5.1.2** izin notifikasi | Tidak ditanyakan tanpa konteks di detik pertama (praktik HIG) | cek |
| A13 | Mode tamu | Fitur yang tidak butuh akun bisa dipakai tanpa daftar (5.1.1(v), "Lewati") | cek |

Hasilnya masuk tabel lulus/gagal di §8 beserta perbaikannya.

---

## 3. Review per layar (prioritas 2)

**Layar:** Onboarding (tiap slide), Masuk, Daftar, Lupa password, Password baru, Home,
Calendar (bulan + detail hari), Create Script (form, loading, hasil, tulis manual),
Record (prompter, kamera, preview, potong), Quest, Dashboard, Akun, TabBar, semua dialog/Alert.

**Skill yang dipakai di tiap layar dan yang dicek:**

| Skill | Yang dicek |
|---|---|
| **design-review** | Kritik berurutan dari "blokir" sampai "polish": hierarki, ritme, keadaan komponen, konsistensi antar layar |
| **design:design-critique** | Kegunaan: apa yang dilihat duluan, apakah aksi utama jelas, beban kognitif |
| **better-interface** | Review gabungan semua `better-*` plus aksesibilitas, dipakai sebagai checklist akhir per layar |
| **better-layout** | Pengelompokan, perataan ke grid 4pt, urutan baca, informasi bertahap (progressive disclosure) |
| **better-typography** | Skala huruf konsisten, tinggi baris, teks terpotong, `numberOfLines`, angka tabular, Dynamic Type |
| **better-colors** | Token warna dipakai (bukan hex liar), kontras ≥4.5:1 teks dan ≥3:1 ikon/garis, warna status |
| **better-ui** | Radius konsentris (radius dalam = radius luar − padding), perataan optik ikon, kedalaman permukaan, area sentuh ≥44pt, ikon kontekstual |
| **better-writing + design:ux-copy** | Copy tombol (kata kerja), pesan error (apa yang salah dan apa yang harus dilakukan), status kosong, konsistensi istilah, bahasa sapaan konsisten |
| **design:accessibility-review** | WCAG 2.1 AA: label VoiceOver (`accessibilityLabel/Role/State`), urutan fokus, Dynamic Type, Reduce Motion, Reduce Transparency |
| **design:design-system** | Audit nilai hardcode (warna, jarak, radius, font) yang mestinya pakai token, nama token tidak konsisten |
| **shadcn** | Pustakanya tidak bisa dipasang (shadcn untuk web, app ini React Native). Yang dipakai **aturan styling**-nya: varian komponen (primary/secondary/ghost/destructive), state lengkap (default/pressed/disabled/loading), dan semantic token. Dipakai untuk menyeragamkan semua tombol dan kotak isian |
| **mobile-native** | Bagian yang berlaku di RN: safe area/notch, keyboard menutupi input, warna status bar cocok, tidak ada teks tombol yang bisa terseleksi, scroll memantul |
| **apple-design** | Rasa native iOS: material/blur, tipografi (tracking pada ukuran besar), kedalaman, kesederhanaan |

---

## 4. Gerak dan interaksi (prioritas 3)

Semua `Animated.*` di app dikumpulkan dulu (grep), lalu tiap skill dijalankan:

| Skill | Tugas |
|---|---|
| **review-animations** | Kritik tiap animasi yang ada: tujuannya, kurva, durasi, bisa disela atau tidak |
| **transitions-polish** | Cocokkan semua durasi/easing dengan token transitions.dev (`DURASI`/`GERAK`), aturan buka lebih lambat dari tutup, stagger dan jeda niat |
| **transitions-dev** | Resep yang belum ada: toast, centang sukses, tukar ikon, skeleton, angka berubah, segmented control, accordion |
| **animate** | Bikin animasi baru yang memang perlu, dengan urutan keputusan dari skill ini |
| **find-animation-opportunities** | Cari tempat yang mestinya bergerak tapi belum, dan tolak yang tidak perlu |
| **remove-animations** | Buang gerak yang mengganggu (aksi yang sering diulang, dekorasi tanpa fungsi) |
| **choreograph** | Elemen yang bergerak bersamaan: daftar berurutan, hasil generate muncul, pindah slide onboarding |
| **gestures** | Swipe back/maju, swipe script di prompter, sheet/drawer: ikut jari 1:1, bisa ditangkap di tengah jalan, pakai kecepatan lepas, rubber-band |
| **apple-design** | Spring yang bisa disela, momentum, Reduce Motion |
| **interaction-design** | Mikrointeraksi: tekan tombol (skala + haptic), loading/skeleton, toast, feedback sukses dan gagal, timing |
| **emil-design-eng** | Detail kecil: titik asal popover, timing tooltip, state tekan, hal-hal yang "tidak kelihatan tapi kerasa" |
| **animation-performance** | Semua animasi pakai `useNativeDriver`, hanya transform/opacity, tidak ada animasi layout di thread JS saat sibuk |
| **animation-vocabulary** | Penamaan efek yang konsisten di catatan dan commit |

---

## 5. Bayangan dan permukaan

- **beautiful-shadows**: cuma 3 tingkat (`SHADOW.sm/md/lg`). Grep semua `shadow*`/`elevation`/
  `boxShadow` yang di luar token, lalu petakan ke salah satu tingkat.
- Cek permukaan bertumpuk: kartu di atas kartu jangan dua-duanya berbayangan.

---

## 6. Uji tahan banting (break-ui)

Pakai `affili://dev/panjang`, nama tamu panjang, dan data kosong:

- Nama 60 karakter, email tanpa spasi 50 karakter, nama 1 huruf, emoji, aksara non-Latin
- Judul produk sangat panjang, script 60 detik penuh, 30 script dalam sehari, 0 script
- Angka besar: streak 999, ribuan script di Dashboard
- Layar kecil (iPhone 17e) dan besar (18 Pro Max)
- Teks besar: Dynamic Type `accessibility-extra-extra-extra-large` via `simctl ui`, kira-kira setara zoom 200%
- Mode gelap sistem: app tetap terbaca (app ini terang saja, jadi dicek tidak rusak)

Tiap kerusakan: screenshot, perbaikan, screenshot sesudah.

---

## 7. Penutup

- [ ] `npm run typecheck` dan `npm test` lolos
- [ ] Screenshot **after** semua layar
- [ ] Ringkasan: daftar perubahan, mana yang [BESAR], screenshot pembanding, cara balikin
- [ ] Update checklist App Store

---

## 8. Hasil kepatuhan Apple (laporan lengkap: audit/laporan/A-apple.md)

| # | Masalah | Status |
|---|---|---|
| 1 | Ikon & splash masih template Expo | ✅ diganti maskot Affili [BESAR] (28c06e0) |
| 2 | Tanpa izin sebelum data ke OpenAI (5.1.2(i)) | ✅ sheet IzinAI + saklar cabut di Akun (fc75956) |
| 3 | Tanpa cara lapor hasil AI (1.2) | ✅ "Laporkan hasil AI" di kartu (505a061) |
| 4 | Quest janji kupon "paket Pro" | ✅ jadi lencana (6e29cc4) |
| 5 | Hapus akun tidak mencabut token Apple | ❌ **butuh kamu**: kunci .p8 Sign in with Apple, lalu edge function hapus-akun dipanggilin /auth/revoke |
| 6 | Link legal bisa kosong → "Segera" | ✅ URL cadangan (fc75956) |
| 7 | Pop-up notifikasi tanpa konteks | ✅ ditawarkan setelah script berjadwal pertama (a081e40) |
| 8 | Izin Reminders bawaan Inggris | ✅ dihapus (f8f189e) |
| 9 | Teks izin foto/kamera tidak jujur | ✅ (fc75956) |

Catatan: ikon & splash baru butuh **build ulang** (EAS) — dev client lama di simulator masih pakai yang lama.

## 9. Log perubahan
| # | Commit | Area | Ringkas | Besar? |
|---|--------|------|---------|--------|
| 1 | f8f189e | Apple 5.1.1 | Hapus izin Reminders yang tidak dipakai | – |
| 2 | ce266ef | Alat | Jalan pintas dev + skrip screenshot + IzinAI (belum dipasang) | – |
| 3 | 410c70b, 265a0e6 | Laporan | Laporan B (gerak), E (referensi), F (library) | – |
| 4 | ff89a8d | Screenshot | before, 22 layar | – |
| 5 | fc75956 | Apple 5.1.2(i) | Izin AI + saklar Akun + link cadangan + teks izin | – |
| 6 | a081e40 | Apple/HIG | Izin notifikasi dengan konteks | – |
| 7 | 6e29cc4 | Apple 2.1 + copy | Kupon Pro → lencana, error AI/auth ramah | – |
| 8 | 505a061 | Apple 1.2 | Lapor hasil AI, dialog hapus jelas | – |
| 9 | 28c06e0 | Ikon | Ikon & splash maskot | **[BESAR]** — A/B: audit/shots/besar/01-ikon-*.png, varian lain di audit/ikon/ |
| 10 | 85e6609 | Copy | Istilah konsisten, "Coba tanpa akun" | – |
| 11 | 5ad59a8 | Gerak | Swipe ikut kecepatan jari, bisa disela, tab instan | – |
| 12 | f155c0d | Gerak | Kerangka kartu saat AI nulis + kartu muncul halus | – |

## 9b. Lanjutan setelah screenshot after (commit 2fd59c9 … 0d2b5aa)
- Gerak: tombol back punya animasi keluar; swipe minggu/bulan ikut jari (karet + pegas)
- Aksesibilitas HIGH (C §4.2–4.5): label input, radio/checkbox, error dibacain VoiceOver, keyboard
- Kontras teks (C §3.2): 12 pasangan dibenerin

⚠️ Aturan baru: **jangan pakai Simulator** (Mac crash karena chip audio). Verifikasi pakai `npx tsc --noEmit`.
Screenshot after yang ada = sebelum commit-commit di atas; ambil ulang hanya kalau user izinkan.

## 9c. Selesai setelah itu (49db5d0 … 6184657) — tsc + selftest lolos
- C #1 kartu hasil bisa dijangkau VoiceOver · C #5 minHeight buat Dynamic Type
- C §3.3 token garisKontrol (checkbox/centang ≥3:1) · Quest: angka keluar dari bar
- F: centang menggambar diri (Quest + Salin) · angka streak bergulir (Home + Quest)
- B: getar gagal login, VideoBox Kurangi Gerakan + Tap

## 9d. SISA (urut prioritas)
1. **Butuh kamu:** kunci .p8 + Key ID + Team ID → cabut token Apple saat hapus akun.
2. **Butuh kamu:** build EAS baru → ikon/splash baru kelihatan; cek UI di HP (Simulator dilarang).
3. Onboarding: teks dalam gambar ("2026", "kalian") — perlu aset baru.
4. Kecil: getar tik di roda jam (B-P4), tombol rekam bulat→kotak (B-P5), switch iOS 26 agak naik (bug RN).
5. Home first-run: belum ada satu jalur "mulai di sini" (laporan D).

## 9e. Putaran 30 Nov: Onboarding, transisi, kamera (semua disetujui user)
- Onboarding: karakter melayang terus, titik ikut jari & bisa diseret, tombol pudar silang (56d1436)
- Transisi pintu (GantiLayar): Onboarding<->Masuk push/pop, sisanya pudar; Masuk ditahan sampai data siap (2ee3d20, 8a206f1, 77eae02)
- Kamera paket kecil: shutter morph, pil REC tengah berkedip, warna seragam, garis 4pt, -/+ kecepatan, prompter 42%/24pt, kontrol memudar, label tombol, lampu dicoret, Simpan ke Galeri (1730868, 45863b2, ec296f3, 503e155)
- A hitung mundur 3-2-1 (37fdee4) · B rekam per bagian + hapus bagian terakhir (5593aec) · C tombol volume/remote (3510a46, Swift ter-compile)
- Laporan baru: G-kamera, H-transisi, I-review
- **Butuh build EAS baru** (C pakai kode native; ikon & splash juga)

## 10. Referensi
- Apple, Updated App Review Guidelines (AI pihak ketiga, 5.1.2(i)): https://developer.apple.com/news/?id=ey6d8onl
- HIG Tab bars: https://developer.apple.com/design/human-interface-guidelines/tab-bars
- HIG Typography (17pt bawaan, 11pt minimum, Dynamic Type): https://developer.apple.com/design/human-interface-guidelines/typography
- RevenueCat, panduan reject App Store: https://www.revenuecat.com/blog/growth/the-ultimate-guide-to-app-store-rejections
- _(ditambah selama audit)_
