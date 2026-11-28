# Audit UI/UX + Kepatuhan Apple — Affili

Mulai: 29 Nov 2026 (malam) · Branch kerja: `audit/ui-ux` (cabang dari `feature/value-upgrade`)
Status tiap langkah diupdate langsung di file ini.

## Aturan main

- **Semua perubahan di branch `audit/ui-ux`.** `feature/value-upgrade` tidak disentuh, jadi kalau
  semuanya jelek tinggal pakai branch lama.
- **Satu commit = satu jenis perubahan** (misal "warna", "tipografi Home", "copy Login"). Kalau ada
  satu yang tidak kamu suka: `git revert <hash>`. Daftar hash ada di bagian Log di bawah.
- **Screenshot sebelum/sesudah** di `audit/shots/before/` dan `audit/shots/after/`, nama file sama
  per layar, jadi gampang dibandingkan. Diambil dari simulator iPhone (bukan web).
- Perubahan besar (ganti layout/alur, bukan cuma angka) ditandai **[BESAR]** di Log, plus alasan
  dan referensi.
- Tidak memanggil OpenAI di luar 1–2 tes kecil. Tidak menyentuh Supabase/EAS/App Store Connect.
- Kode lama yang sudah rapi (token `theme.ts`, `lib/motion.ts`) dipertahankan. Audit ini
  menajamkan, bukan bongkar ulang.

## Urutan kerja

### 0. Persiapan
- [ ] Push branch lama (sudah up to date), buat branch `audit/ui-ux`
- [ ] Jalankan app di simulator iPhone 17 (dev client yang sudah ada + Metro)
- [ ] Jalur pintas khusus `__DEV__` (`affili://__dev/...`) biar bisa lompat ke tiap layar &
      isi data contoh untuk screenshot. Tidak ikut ke build produksi.
- [ ] Screenshot **before** semua layar: Onboarding (tiap slide), Login/Daftar/Lupa password,
      Home, Calendar, Create Script (form + hasil), Record (prompter), Quest, Dashboard, Akun

### 1. Kepatuhan Apple (paling penting — kalau bolong, ditolak)
- [ ] **5.1.2(i) Data ke AI pihak ketiga**: harus ada persetujuan eksplisit di dalam app
      SEBELUM data pertama dikirim ke OpenAI (bukan cuma di kebijakan privasi)
- [ ] **5.1.1 Teks izin**: semua `NS…UsageDescription` jelas & bahasa Indonesia
      (Reminders masih teks bawaan Inggris → hapus kalau tidak dipakai, atau tulis ulang)
- [ ] **5.1.1(v) Hapus akun** bisa dari dalam app, termasuk untuk akun Apple
- [ ] **4.8 Sign in with Apple** tampil setara dengan Google
- [ ] **2.1 Kelengkapan**: tidak ada "segera hadir", placeholder, tombol mati
- [ ] **2.5.14 Indikator rekam** jelas selama kamera merekam
- [ ] **3.1 Pembayaran**: tidak ada link/CTA beli di luar IAP
- [ ] **4.1 / 5.2 Merek**: tidak ada logo/nama TikTok yang terkesan resmi
- [ ] **Link privasi & syarat** bisa dibuka dari dalam app
- [ ] **Lupa password**: kalau email belum pakai SMTP sendiri, jalurnya jangan jadi jalan buntu
- [ ] Hasil: tabel lulus/gagal + perbaikan, di bagian "Hasil kepatuhan" di bawah

### 2. Review per layar (design-review + better-interface)
Per layar dicek: hierarki visual, perataan & jarak (better-layout), skala & pemenggalan teks
(better-typography), kontras & token warna (better-colors), radius/area sentuh/ikon (better-ui),
copy (better-writing / ux-copy), aksesibilitas (label VoiceOver, Dynamic Type, area sentuh 44pt).

### 3. Gerak & interaksi
- [ ] **review-animations** + **transitions-polish**: semua `Animated.timing` dicocokkan ke
      token `DURASI`/`GERAK` (transitions.dev); buka lebih lambat dari tutup; tanpa mantul di tutup
- [ ] **apple-design / gestures**: swipe back ikut jari 1:1, bisa disela, pakai kecepatan lepas
- [ ] **interaction-design**: tekanan tombol (scale + haptic), skeleton loading, toast, status kosong
- [ ] **remove-animations**: buang gerak yang tidak perlu (aksi yang sering diulang)
- [ ] Reduce Motion dihormati di semua tempat

### 4. Bayangan & permukaan
- [ ] **beautiful-shadows**: cuma 3 tingkat (`SHADOW.sm/md/lg`), cari bayangan liar

### 5. Uji tahan banting (break-ui)
- [ ] Nama/email super panjang, nama 1 huruf, data kosong, angka besar, emoji
- [ ] Layar kecil (iPhone SE / lebar 320pt) & layar besar (Pro Max)
- [ ] Dynamic Type besar (setara zoom 200%)

### 6. Penutup
- [ ] `npm run typecheck` + `npm test` lolos
- [ ] Screenshot **after** semua layar
- [ ] Ringkasan untuk kamu: apa yang diubah, mana yang [BESAR], cara balikin

Catatan: shadcn tidak dipakai. Itu pustaka komponen web (React/Vue), sedangkan Affili React
Native. Aturan styling-nya (token, varian) sudah tercakup oleh better-colors/better-ui.

## Hasil kepatuhan
_(diisi selama audit)_

## Log perubahan
| # | Commit | Area | Ringkas | Besar? |
|---|--------|------|---------|--------|
