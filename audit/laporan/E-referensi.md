# E — Referensi UI/UX untuk Affili (riset eksternal)

29 Nov 2026. Ditulis ulang dari laporan agent riset; scratchpad aslinya terhapus.
ScreensDesign MCP tidak tersedia, jadi riset ini memakai WebSearch dan halaman publik. Angka dari vendor
tidak diverifikasi.

## 10 pola paling actionable

1. **Izin AI just-in-time yang spesifik.**
   - Sebut OpenAI dan data persisnya. Beri pilihan Setuju / Jangan sekarang, dan app tetap bisa dipakai kalau ditolak.
   - Simpan status izin di HP, jangan diturunkan dari akun server. Reviewer harus melihatnya dari install bersih.
   - Sumber: [forum 816140](https://developer.apple.com/forums/thread/816140), [forum 820209](https://developer.apple.com/forums/thread/820209), [TechCrunch](https://techcrunch.com/2025/11/13/apples-new-app-review-guidelines-clamp-down-on-apps-sharing-personal-data-with-third-party-ai)
2. **Script pertama pra-render, nol token.** Pilihan: Tulis / Impor / Coba demo. ([ScreensDesign](https://screensdesign.com/apps/teleprompter-mirror-text-script-for-video/?vs=337556))
3. **Nilai dulu, login saat menyimpan.**
   - Tombol Apple dan Google sama ukuran dan terlihat tanpa scroll. Hapus akun ada di dalam app.
   - Sumber: [HIG Sign in with Apple](https://developer.apple.com/design/human-interface-guidelines/sign-in-with-apple), [Apple account deletion](https://developer.apple.com/support/offering-account-deletion-in-your-app)
4. **Loading berupa daftar langkah yang dicentang, plus tombol Batal.**
   - Tanpa persen palsu. Contoh: "Membaca produk → Mencari sudut jualan → Menulis hook → Menyusun CTA".
   - Sumber: [SAP Fiori AI progress](https://www.sap.com/design-system/fiori-design-ios/v25-11/in-app-ai-design/components/ai-progress-indicators), [Cloudscape](https://cloudscape.design/patterns/genai/genai-loading-states/)
5. **Varian ditampilkan sebagai kartu berlabel sudut jualan.**
   - Regenerate menambah varian baru, tidak menimpa yang lama. Keluhan user ChatGPT soal ini: [OpenAI community](https://community.openai.com/t/bring-back-previous-version-toggles-after-try-again/1380207)
6. **Edit per bagian dengan aksi preset** (Ganti hook / Lebih pendek / Lebih santai). Lebih hemat token. ([Notion AI](https://www.notion.com/help/notion-ai-faqs))
7. **Teleprompter.**
   - Hitung mundur 3 detik dengan angka besar, kecepatan WPM bisa diubah (+/-) saat merekam, dan perkiraan durasi.
   - Sumber: [BIGVU FAQ](https://faq.bigvu.tv/en/articles/8034805-teleprompter-settings-iphone-ipad-or-android-devices), [ScreensDesign teleprompter](https://screensdesign.com/articles/mobile-teleprompter-scroll-recording-controls-ux/)
8. **Setelah rekam:** Ulangi / Putar / Pakai video ini, lalu Trim. Hapus selalu dengan konfirmasi.
9. **Streak dari satu aksi kecil.**
   - Hari libur gratis, zona waktu lokal, dan copy yang menghargai saat streak putus. Jangan menjual rasa cemas.
   - Sumber: [Mobbin](https://mobbin.com/blog/streaks-are-about-losing-a-study-of-859-streak-designs), [Smashing 2026](https://smashingmagazine.com/2026/02/designing-streak-system-ux-psychology/), [watchOS 11](https://9to5mac.com/2024/07/16/close-your-ringsbut-in-watchos-11-its-okay-if-you-dont/)
10. **Kalender.**
    - Strip minggu plus agenda. Pindah jadwal lewat "Pindah ke…", bukan drag.
    - Status: Ide → Script → Direkam → Diposting.
    - Sumber: [Buffer iOS 26](https://buffer.com/resources/ios-26/), [Planoly](https://www.planoly.com/help/scheduling-and-publishing/drag-and-drop-scheduling)

## Status kosong

- Satu judul, satu atau dua kalimat, satu tombol aksi. Tampilkan di dalam struktur layar yang asli.
- Contoh: Kalender "Belum ada jadwal minggu ini" + tombol. Quest yang selesai: "Beres untuk hari ini. Sampai besok!"
- Kalau generate gagal: isian formulir tetap ada, ada tombol "Coba lagi", dan kuota tidak terpotong.
- Sumber: [ScreensDesign empty states](https://screensdesign.com/articles/mobile-app-empty-state-examples/)

## Celah

- Urutan layar BIGVU, Captions, dan CapCut belum dicek visual (MCP tidak tersedia).
- Angka Duolingo (+40%) adalah klaim vendor.
