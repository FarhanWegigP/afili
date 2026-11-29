# H — Review transisi menyeluruh (skill transitions-polish, `transitions review`)

Sesi afili-e8, read-only. Tanggal 30 Nov 2026. Lingkup: `mobile/App.tsx`, `mobile/screens/`, `mobile/components/`, `mobile/lib/` (motion.ts, swipe.ts, gerakPelan.ts).
Dipindai: semua `Animated.timing/spring/loop/sequence`, `LayoutAnimation` (sudah tidak ada), `animationType` Modal, `setTimeout` yang menyentuh UI, `scrollTo({animated})`, `translate`/`scale` di interpolate.

Doktrin skill: **cocokkan KEGUNAAN, bukan angka terdekat.** Token RN = `lib/motion.ts`:
DURASI tumpuk 40 · mikro 80 · cepat 150 · sedang 250 · agakLambat 350 · lambat 400 · panjang 500; GERAK halus = smooth-out, keluarMasuk = in-out, mantul = bounce, rata = linear.
Dimensi blur tidak berlaku: RN tidak punya filter blur di native driver, jadi semua baris blur dilewati.

**Ringkasan:** token dan kebanyakan gerak di dalam layar sudah rapi (lihat "Sudah benar"). Lubang terbesarnya ada di **perpindahan antar-"gerbang" di App.tsx**: splash → onboarding/masuk → app → logout. Semuanya **potong keras tanpa animasi**, karena tiap gerbang adalah `return` terpisah, sehingga pohon komponennya diganti total. Selain itu ganti mode Masuk ↔ Daftar juga potong keras, dan popup jadwal Calendar memakai fade bawaan yang durasinya tidak bisa diatur.

---

## A. Perpindahan layar yang TIDAK beranimasi sama sekali (prioritas 1)

> **Update setelah commit `2ee3d20` (GantiLayar):** A1, A2, A4 (pudar), dan A5 sekarang sudah beranimasi. Sisa catatan untuk commit itu:
> - **A3 mundur belum benar-benar cermin.** Di `GantiLayar.tsx`, untuk `arah -1` lapis BARU (Onboarding) ada di atas dan masuk dari kiri selebar layar, sedangkan lapis lama bergeser +25% ke kanan. Pop iOS kebalikannya: lapis LAMA (Masuk) tetap di atas dan keluar ke kanan `0 → +width`, dan lapis baru di bawahnya bergerak dari `-25% → 0` sambil terang dari 0.84 → 1. Sekarang mundur terlihat seperti "dorong dari kiri", bukan "pop". Perbaikannya: saat `arahJalan === -1`, urutan z dibalik (lama di atas) dan rumus geser lapis atas/bawah ditukar.
> - **A5 logout** pakai 250 (sama dengan masuk). Untuk dismissal, skill menyarankan `DURASI.cepat` 150. Minor: bisa dengan `durasi` khusus untuk `arah 0` saat `buangLama` true.
> - **A4** perlu dicek: setelah login, apakah `!storeReady` masih menampilkan Splash di antara Masuk dan Home (dua pudar beruntun)? Kalau iya, saran di A4 (1) masih berlaku.
> - A6 (Masuk ↔ Daftar di dalam LoginScreen) dan A7 (scrollTo onboarding saat Reduce Motion) **belum** tersentuh commit ini.

| # | file:line | Sekarang | Usulan | Alasan |
|---|---|---|---|---|
| A1 | App.tsx:595 → 604 (Splash → Onboarding/Masuk) | Potong keras. `return` Splash diganti `return` gerbang. | **Pudar masuk** layar gerbang: opacity 0→1, `DURASI.sedang` (250), `GERAK.halus`. Tanpa geser, karena splash itu titik awal, bukan halaman sebelumnya. | Kegunaan = "page change pertama". Splash dan layar tujuan sama-sama krem, jadi pudar 250 terbaca mulus. Potong keras terasa "kedip". Reduce Motion: tetap pudar (Apple mengizinkan crossfade), pakai `durasiGerak(pelan, …)`. |
| A2 | App.tsx:613 `onMasuk` (Onboarding → Masuk) | Potong keras (ganti `key`). | **Dorong halaman maju**: Masuk masuk dari kanan `translateX lebar→0`, 250, `GERAK.halus`. Paling murah: bungkus gerbang dengan komponen `Layar` yang sudah ada, `arah=1`. | Kegunaan = "page slide maju" dalam satu alur. App sudah punya model dorong 250 halus untuk stack. Gerbang yang beda sendiri membuat app terasa dua barang. |
| A3 | App.tsx:622 `onKembali` (Masuk → Onboarding slide terakhir) | Potong keras. | **Dorong mundur**: `Layar arah=-1` (masuk dari kiri dengan parallax), 250 halus. **Simetris** dengan A2. | Page slide = pengecualian simetris (sama durasi dua arah, tidak dipecah buka/tutup). |
| A4 | App.tsx:604 → 630/670 (Masuk berhasil → app) | Potong keras. Lalu bisa **lewat Splash lagi** (`!storeReady`, App.tsx:630) sebelum Home, jadi urutannya: form → splash → Home (dua potongan). | (1) Selama `!storeReady`, jangan kembali ke Splash yang berbeda rupa. Tahan layar Masuk dengan tombol "Tunggu sebentar…" (state busy sudah ada), atau pakai Splash yang identik dengan latar Home. (2) Home **pudar + naik 8pt** (`translateY 8→0`, opacity 0→1), 250 `GERAK.halus`. | Kegunaan = "masuk ke ruang utama" (page change, bukan modal). 8pt = `--distance-base` (page slide). Dua potongan beruntun adalah yang paling kerasa "web dibungkus". |
| A5 | App.tsx `auth.user` → null (Logout → Masuk) | Potong keras. | **Pudar** Masuk 0→1, **`DURASI.cepat` (150)**, `GERAK.halus`, tanpa geser. | Kegunaan = dismissal/tutup sesi. Aturan skill: tutup lebih cepat dan lebih diam dari buka, dan tidak boleh ada jeda. |
| A6 | LoginScreen.tsx:186 `gantiMode` (Masuk ↔ Daftar) | Judul (l.217), sub-judul, field Nama (l.225), link Lupa password (l.282), dan label CTA berganti seketika. Field muncul/hilang membuat form melompat. | (a) **Tukar teks** untuk judul, CTA, dan link ganti: opacity + `translateY 4→0`, **`DURASI.cepat` (150)**, `GERAK.keluarMasuk`, simetris. (b) Field Nama / Lupa password: **accordion**, tinggi + opacity, **`DURASI.sedang` (250)**, `GERAK.halus`, simetris dua arah. Di RN paling ringkas: `LayoutAnimation.configureNext({duration:250, update:{type:'easeInEaseOut'}, create:{type:'easeInEaseOut', property:'opacity'}, delete:{…}})` sebelum `setMode`, dimatikan kalau `pelan`. | Text swap 150/4px dan accordion 250 adalah pengecualian simetris di skill. Tanpa ini, isi form "loncat" di bawah jari. |
| A7 | OnboardingScreen.tsx:196 `scrollTo({animated:true})` (titik/tombol Lanjut) | Animasi paging bawaan UIScrollView, **tidak menghormati Reduce Motion**. | `animated: !pelan`. | Durasinya dari sistem (tidak bisa ditokenkan, biarkan), tapi gerak geser jauh selebar layar harus mati saat Reduce Motion. Ini juga temuan B-gerak #15 yang belum ditutup. |

**Catatan implementasi A1–A5 (untuk afili-03):** cara paling kecil adalah satu pembungkus `Gerbang` di App.tsx yang di-key per gerbang (`'splash' | 'onboarding' | 'masuk' | 'app'`). Saat mount, pembungkus ini menjalankan satu `Animated.timing` sesuai tabel di atas: arah maju/mundur/pudar ditentukan dari gerbang sebelumnya, disimpan di ref. Layar yang keluar tidak perlu dianimasikan, karena yang baru menutupinya dari atas dengan latar penuh. Dengan begitu tidak perlu dua lapis render di gerbang.

## B. Nilai yang perlu digeser ke token (prioritas 2)

| # | file:line | Kegunaan | Sekarang → usulan | Alasan |
|---|---|---|---|---|
| B1 | lib/motion.ts `BUKA_TUTUP.toast` (dipakai LoginScreen.tsx:483) | toast buka / tutup | buka 350 → **`DURASI.lambat` (400)**; tutup 250 → **`DURASI.agakLambat` (350)** | Tabel token: *toast close = `--duration-medium` 350*. Tutup 250 itu angka untuk "modal/dropdown open", jadi kegunaannya tidak cocok. Buka tetap lebih kalem dari tutup (400 > 350), jadi maksud komentar di motion.ts ("datang kalem, pergi buru-buru") tetap terjaga. **Ini keputusan desain:** kalau tim sengaja mau toast pergi lebih cepat dari token, tulis alasannya di motion.ts. |
| B2 | CalendarScreen.tsx:849 popup jadwal `animationType="fade"` | modal buka / tutup | Fade bawaan iOS (±300 ms, **sama dua arah**, tanpa skala) → `animationType="none"` + Animated sendiri: **buka 250 `GERAK.halus`, opacity 0→1 + `scale 0.96→1`; tutup 150 `GERAK.halus`, opacity → 0, tanpa skala**. Tirai (latar gelap) pudar dengan durasi yang sama. | Token *modal open 250 / close 150*, *scale-large 0.96* untuk modal. Fade bawaan melanggar asimetri buka/tutup dan durasinya tidak bisa diatur. Penutupan perlu menunggu animasi selesai sebelum `setJadwalDraf(null)`. |
| B3 | CentangGambar.tsx:45 centang menggambar diri | success check | 500 `GERAK.halus` ✓. **Tambahan:** `delay: DURASI.mikro` (80) **hanya** kalau centang muncul bersamaan dengan gerak lain (misalnya baris Quest yang baru dicoret). | Skill: *"the success-check path draw uses the same 80ms beat"*. Jeda itu untuk mengurutkan, bukan untuk mengisi waktu. Kalau centang berdiri sendiri, biarkan tanpa jeda. |
| B4 | LoginScreen.tsx:496 toast `translateY 14→0` | toast datang | 14 → **8** (`--distance-base`) — *opsional* | Tidak ada token jarak khusus toast. 14 masih di bawah batas "lamban" (~40), jadi boleh dibiarkan. Kalau mau satu tangga jarak, pakai 8 seperti Kerangka `Muncul` dan page slide. |

## C. Diperiksa dan dibiarkan (tidak ada token yang kegunaannya cocok)

- App.tsx:268 `setTimeout 5000`: batas tunggu preload aset onboarding, bukan gerak.
- App.tsx:481 lepas edge-swipe: pegas `PEGAS` + `overshootClamping` + kecepatan jari ✓ (fisika gesture). Reduce Motion → `duration:0` ✓.
- App.tsx:578 tombol back: geser 250 `GERAK.halus` ✓ (page slide).
- App.tsx:137 `Layar` masuk: 250 halus ✓. Jarak selebar layar = dorong ala UINavigationController, sengaja bukan 8px. Pindah tab tanpa animasi ✓ (keputusan remove-animations, ditulis di kode).
- OnboardingScreen.tsx:418 karakter melayang: loop ambient `inOut(sin)` 6–7 detik. Komentar di kode sudah menjelaskan pengecualiannya ✓ (mati saat `!aktif`).
- OnboardingScreen.tsx:187/221 `scrollTo animated:false`: menyetel posisi awal, bukan gerak.
- RecordScreen.tsx:571/584/662/857: progress dan teleprompter linear + momentum `out(cubic)`. Fungsional, dikendalikan durasi rekaman ✓.
- Kerangka.tsx:27 denyut skeleton 600/600 `GERAK.rata` ✓ (easing linear = token pulse; durasi loop tidak ada di tabel). Kerangka.tsx:58 isi muncul 400 `keluarMasuk` + naik 8 ✓ (skeleton content reveal).
- AngkaGulir.tsx:43 angka streak bergulir: 500 `GERAK.halus` ✓ (momen yang ditonjolkan). Jarak 18 = tinggi baris, fungsional ✓.
- Marquee.tsx:77 linear ✓. Tap.tsx:31 pegas tekan 0.96 ✓ (umpan balik tekan, bukan modal).
- IzinAI.tsx:40, VideoBox.tsx:73, PasswordBaru.tsx:39: `slide` bawaan sistem, `none` saat Reduce Motion ✓. (Opsional untuk IzinAI: `presentationStyle="pageSheet"` supaya jadi sheet iOS asli yang bisa ditarik turun.)
- LoginScreen.tsx:468 toast auto-hide 2400: waktu baca, bukan gerak.

## D. Aturan polish (cek silang)

- **Asimetri buka/tutup:** hanya B1 (toast) dan B2 (popup Calendar) yang melanggar. Pasangan lain mengikuti `BUKA_TUTUP`.
- **Stagger:** `DURASI.tumpuk` (40) belum dipakai di mana pun. Kandidatnya kartu hasil generate yang muncul bersamaan. Batas total stagger <300 ms → maksimal 7 kartu × 40.
- **Delay:** tidak ada delay di penutupan ✓. Tidak ada delay yang dipakai untuk menambal durasi ✓.
- **Reduce Motion:** semua `Animated` lewat `durasiGerak`/`pelan` ✓, **kecuali** A7 (scrollTo onboarding) dan B2 (fade Modal Calendar, yang tetap boleh pudar).

---

Jalankan `transitions polish` untuk menerapkan perubahan ini, atau konfirmasi baris tertentu untuk diterapkan satu per satu. Yang menerapkan: afili-03, karena sesi ini read-only.

---

## E. Review diff commit Onboarding `56d1436` (tugas 2 dari afili-03)

`npx tsc --noEmit` tidak menemukan error di OnboardingScreen.tsx.

| # | Bagian | Temuan | Status |
|---|---|---|---|
| E1 | Ref `Animated.ScrollView` (`gulung`, `scrollTo`) | Animated meneruskan ref ke ScrollView asli, `scrollTo` jalan, tipe lolos tsc. | ✓ aman |
| E2 | PanResponder titik vs `Tap` per titik | Capture baru di `|dx|>4` dan horizontal, jadi ketukan biasa tetap sampai ke Tap. Setelah direbut, `TerminationRequest:false` menahan ScrollView supaya tidak ikut. Rilis memanggil `pindah(Math.round(p))` tanpa clamp, **tapi `pindah` sendiri sudah clamp 0..AKHIR**, jadi seret jauh ke kiri/kanan aman. `useMemo([width])` dengan `pindah` yang tertangkap dari render pertama aman karena hanya membaca `width` (ada di deps), `gulung` (ref), dan `keRef`. | ✓ tidak ada bug |
| E3 | `ke` saat seret titik | `scrollTo({animated:false})` tiap gerakan tidak memicu `onMomentumScrollEnd`, jadi `ke` baru berubah di rilis lewat `pindah`. Akibatnya selama jari masih menyeret ke slide terakhir, pil Masuk/Daftar sudah terlihat (opacity dari `x`) tapi `pointerEvents` masih `none` sampai jari dilepas. Jendelanya pendek dan tidak berbahaya. | Minor, boleh dibiarkan |
| E4 | Aksesibilitas tombol bertumpuk | `accessibilityElementsHidden` dipasang di pembungkus Lanjut/pil dan di Tap "Lewati", jadi VoiceOver hanya melihat yang aktif ✓. Untuk Android perlu juga `importantForAccessibility={ke<AKHIR?'auto':'no-hide-descendants'}`. Ini hanya relevan kalau Android ikut dirilis. | ✓ iOS / minor Android |
| E5 | Aksesibilitas titik | 6 titik masing-masing jadi tombol "Slide n dari 6", jadi VoiceOver harus melewati 6 elemen. Pola iOS asli (UIPageControl): **satu** elemen `accessibilityRole="adjustable"` di `titikBaris` dengan `accessibilityValue={{text:`Slide ${ke+1} dari 6`}}` dan `onAccessibilityAction` increment/decrement → `pindah(ke±1)`; titik-titiknya di-`accessible={false}`. | Usulan |
| E6 | Area sentuh titik | Tiap titik 8pt + hitSlop 8 → ±24pt (< 44). Seret sudah ditolong baris 44pt, tapi ketuk satu titik masih kecil. Tidak wajib kalau E5 dipakai (VoiceOver) dan seret jadi cara utama. | Minor |
| E7 | Reduce Motion | `pindah` → `scrollTo({animated:true})` tidak dicek `pelan` (= A7 di atas). Lebar/warna titik dan pudar silang tombol mengikuti jari langsung, bukan animasi waktu, jadi aman saat Reduce Motion. | Perbaiki A7 |
| E8 | Performa | `onScroll` dengan `useNativeDriver:false` + interpolate `width` 6 titik + 3 opacity di JS tiap frame. Ringan, tapi kalau JS sibuk (misal preload gambar), titik bisa tertinggal dari jari. Tidak perlu diubah sekarang. Kalau nanti terasa patah, ganti lebar titik jadi `scaleX` (native driver) dan pisahkan warna. | Catatan |
