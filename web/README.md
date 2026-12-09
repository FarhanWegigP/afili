# Affili — website

Situs statis (HTML + CSS + sedikit JS, tanpa build, tanpa framework). Desain sumber:
Figma "Affili — Landing page".

```
web/
  index.html              landing page
  bantuan.html            halaman Bantuan (dipakai juga sebagai Support URL App Store)
  kebijakan-privasi.html  kebijakan privasi (sumber aslinya di sini; legal/ cuma pengalih ke affili.id)
  syarat-ketentuan.html   syarat & ketentuan (sumber aslinya di sini)
  style.css               token warna, bayangan (beautiful-shadows), gerak (transitions.dev)
  app.js                  navbar dinamis, muncul-saat-digulir, menu aktif, video & Kurangi Gerakan, form tester (+ Turnstile opsional)
  awal.js, arah.js        skrip kecil di <head> (dulu inline; dipisah biar CSP tanpa 'unsafe-inline')
  vercel.json             header keamanan (CSP, HSTS, dll). Tambah domain luar baru = update CSP juga
  assets/                 logo, maskot, screenshot app (WebP), ikon, og.png
  fonts/                  Plus Jakarta Sans (woff2, subset Latin) — tanpa Google Fonts
```

## Lihat di komputer
```
cd web && python3 -m http.server 8080
```
lalu buka http://localhost:8080.

## Sebelum go-live
1. **Badge App Store resmi.** Unduh "Unduh di App Store" (Bahasa Indonesia, hitam) dari
   https://tools.applemarketingtools.com, simpan sebagai `assets/badge-app-store.svg`, lalu ganti
   isi `<symbol id="badge-app-store">` di index.html (atau ganti `<svg><use>` dengan `<img>`).
2. **Screenshot app** di `assets/app-*.webp` masih dari simulator lama. Ganti dengan screenshot
   iPhone terbaru (lebar 640px, WebP). Kartu "Rekam" (`app-rekam.webp`) butuh screenshot layar kamera.
3. **Video demo:** lihat komentar di bagian `#video` index.html (desktop 16:9, HP 9:16, tanpa suara).
4. **Link App Store** sudah memakai id app (`id6840705488`); aktif setelah app rilis.
5. Halaman legal diedit langsung di web/. Folder legal/ isinya cuma pengalih ke affili.id.

## Deploy
- **Vercel (yang dipakai sekarang):** dari folder `web/`, jalankan `npx vercel deploy --prod` (project `affili` sudah ter-link di `web/.vercel`).
- **Cloudflare Pages / Netlify:** arahkan ke folder `web/`, tanpa build command.
- **GitHub Pages:** publish isi `web/` ke branch `gh-pages` (halaman legal sekarang juga di sana).
- **Domain sendiri:** tambahkan domain di dashboard hosting, lalu atur DNS (CNAME) di tempat beli domain.
