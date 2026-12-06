# K — Review prinsip Apple design (skill apple-design)

Sesi afili-e8, read-only, 3 Des 2026, HEAD `11c626f`. Acuan: WWDC *Designing Fluid Interfaces*, *Details of UI Typography*, *Principles of Great Design*, HIG. Diterjemahkan ke React Native.
Status: ✅ lolos · ⚠️ sebagian · ❌ belum.

## Ringkasan

Fondasi geraknya **sudah setara app Apple**: pegas critically damped, kecepatan jari diteruskan ke animasi, proyeksi momentum dengan rumus Apple, rubber-band, layar yang sedang meluncur bisa ditangkap lagi, dan tekan langsung memberi tanda. Yang belum: **(1)** Reduce Motion mematikan transisi jadi potong keras, padahal Apple menggantinya dengan pudar; **(2)** TabBar hanya ikon dan pejal, tidak seperti tab bar iOS; **(3)** sheet/modal tidak bisa ditarik turun; **(4)** Dynamic Type masih merusak kontrol bertinggi tetap (lihat I-review B1–B8).

| # | Prinsip | Status | Inti |
|---|---|---|---|
| 1 | Response (umpan balik saat jari turun) | ✅ | `Tap` redup + skala pegas di `onPressIn` |
| 2 | Direct manipulation 1:1 | ✅ | Geser tepi `App.tsx:539` dan swipe minggu `lib/swipe.ts:68` ikut jari |
| 3 | Interruptibility | ✅ / ⚠️ | Geser tepi bisa ditangkap tengah jalan (`App.tsx:524 stopAnimation`). Transisi gerbang dan modal tidak (tidak digerakkan gesture, jadi bisa diterima) |
| 4 | Pegas, bukan durasi | ✅ | `PEGAS` = damping ratio 1.0, respons 0.3 dtk (`lib/motion.ts:68`), `overshootClamping` |
| 5 | Velocity handoff | ✅ | `velocity: vx * 1000` (`App.tsx:487`, `swipe.ts:60`) |
| 6 | Proyeksi momentum | ✅ | `dx + vx·0.99/(1−0.99)` (`App.tsx:549`, `swipe.ts:74`) |
| 7 | Konsistensi spasial | ✅ / ⚠️ | Push/pop cermin ✅ (GantiLayar, Layar). Popup jadwal Calendar muncul di tengah, tidak dari pemicunya ⚠️ |
| 9 | Rubber-band | ✅ | `swipe.ts:37` rumus karet iOS |
| 12 | Material & kedalaman | ❌ | Tidak ada material tembus pandang sama sekali. TabBar pil hitam pejal |
| 13 | Haptic (kausal, serempak, secukupnya) | ✅ | 23 titik: sukses/gagal/pilih. Saklar baru memberi haptic di frame yang sama ✅. Tab tanpa haptic, sesuai iOS ✅ |
| 14 | Reduce Motion | ⚠️ | Dihormati di mana-mana, tapi caranya **memotong**, bukan memudarkan (lihat K1) |
| 14 | Reduce Transparency / Increase Contrast | — | Belum relevan karena tidak ada material tembus pandang |
| 15 | Tipografi | ⚠️ | Tracking negatif di judul besar ✅. Beberapa judul besar belum, dan Dynamic Type masih rusak di kontrol bertinggi tetap |
| 16 | Prinsip dasar (wayfinding, label, bentuk umpan balik) | ⚠️ | Tab tanpa label teks, sheet tanpa tarik-turun |

---

## Temuan yang perlu dikerjakan

### K1 ⚠️ Reduce Motion = potong keras. Apple: ganti dengan pudar silang
`lib/gerakPelan.ts` `durasiGerak(pelan, ms) → 0`, dipakai di `App.tsx:142` (Layar masuk) dan `App.tsx:482` (lepas geser tepi). `GantiLayar.tsx:57` `if (pelan) return` (ganti gerbang seketika). `lib/swipe.ts:79` `x.setValue(0)`.
Skill §14: *"Reduced motion doesn't mean no feedback — replace slides/springs with short opacity cross-fades."* Pemotongan keras kehilangan petunjuk bahwa sesuatu berganti, dan buat pengguna Reduce Motion (yang sering juga low-vision) potongan mendadak justru lebih mengagetkan.
**Usulan:** tambah helper di gerakPelan.ts, misalnya `pudarPelan = { opacity 0→1, DURASI.cepat (150), GERAK.keluarMasuk }`.
- Layar masuk/push saat `pelan`: tanpa `translateX`, opacity 0→1 150.
- GantiLayar saat `pelan`: jalankan cabang `arah 0` (pudar) dengan 150, bukan `return`.
- Geser tepi tetap mengikuti jari (itu input, bukan animasi). Saat lepas: pudar 150 ke layar tujuan, bukan lompat.
- swipe.ts minggu/bulan: isi baru pudar 150 (tanpa geser 24pt).

### K2 ❌ TabBar: ikon saja, pejal, isi tidak lewat di bawahnya
`components/TabBar.tsx:30-56`: pil `LinearGradient` hitam pejal, 3 ikon tanpa teks (label hanya untuk VoiceOver).
- **Label (Familiarity, wayfinding, "direct specific labels"):** HIG tab bar iOS selalu ikon + label pendek. Ikon kalender/rumah/kamera cukup jelas, tapi "kamera" bisa berarti Rekam atau Scan. **Usulan:** label 10–11pt di bawah ikon ("Jadwal", "Beranda", "Rekam"), minimal di tab aktif. Pil yang sudah 72pt muat.
- **Material:** iOS 26 tab bar = material Liquid Glass yang melayang, konten tetap kelihatan di bawahnya. Pil hitam pejal memutus konten (lihat screenshot Home: kartu "Nilai streak" tertutup pejal). **Usulan murah tanpa dependency:** turunkan opacity gradient ke ±0.88 + garis tepi atas terang 1px (`inset 0 1px 0 rgba(255,255,255,.12)`). **Usulan lengkap:** `expo-blur` `BlurView tint="systemChromeMaterialDark"`. **Biaya:** native module baru, harus build ulang dev client/EAS, dan wajib menghormati Reduce Transparency (`AccessibilityInfo.isReduceTransparencyEnabled` → latar pejal). Putuskan sebelum build EAS berikutnya.

### K3 ⚠️ Sheet tidak bisa ditarik turun
`components/IzinAI.tsx:38` dan `components/VideoBox.tsx:73` memakai `Modal animationType="slide"` layar penuh. Tutup hanya lewat tombol.
Skill §3/§7: sheet iOS bisa ditangkap dan ditarik turun, dan keluar ke arah ia datang. **Usulan (tanpa dependency):** `presentationStyle="pageSheet"` di kedua Modal itu. iOS memberi kartu bertumpuk, tarik-turun 1:1, rubber-band, dan pegas sendiri. Tambahkan `onRequestClose`. Untuk IzinAI (persetujuan 5.1.2) tarik-turun = **Nanti saja/batal**, jangan pernah dianggap setuju. `PasswordBaru.tsx` tetap `fullScreen`, karena itu tugas wajib yang memang tidak boleh ditutup ✅.

### K4 ⚠️ Popup jadwal Calendar tidak berasal dari pemicunya
`CalendarScreen.tsx:846` Modal `fade` di tengah layar (sekarang ditambah pop 0.96 saat muncul). Skill §7: muncul dari elemen yang memicunya. **Usulan:** jadikan bottom sheet (`pageSheet`, sama dengan K3). Tanggal/jam memang konten sheet di iOS (seperti Calendar Apple), dan sekaligus menutup sisa H-transisi B2.

### K5 ⚠️ Tipografi
- Judul besar tanpa tracking negatif (skill §15: teks besar perlu tracking negatif): `QuestScreen.tsx:284 streakNum` 30pt (angka, boleh dibiarkan karena tabular), `IzinAI.tsx:106 judul` 26pt, `RecordScreen.tsx kosongJudul` 24pt, `CalendarScreen.tsx:1214 addText` 26pt (ikon "+"? bisa diabaikan). **Usulan:** `letterSpacing: -0.4` sampai `-0.5` di judul 24–26pt, sama dengan `boardTitle`/`dashJudul`.
- `watermark` 28pt dengan `letterSpacing: +1` (Calendar 961, CreateScript 1029): dekoratif dan miring, jadi tracking positif masih bisa diterima.
- Dynamic Type: hanya 17 tempat yang membatasi skala, dan kontrol bertinggi tetap rusak di ukuran besar. Detailnya di **I-review B1–B8**. Ini juga bagian dari prinsip §15 ("scale layout with the text").
- Font kustom Plus Jakarta Sans (bukan SF) adalah keputusan merek. Tidak salah, tapi tidak punya optical sizing, sehingga tracking manual per ukuran (poin pertama) jadi lebih penting.

### K6 ⚠️ Gerak ambient pelan
`OnboardingScreen.tsx` karakter melayang: satu siklus 6–7 dtk (±0.15 Hz), mendekati frekuensi yang dihindari skill untuk vestibular (±0.2 Hz). Sudah mati saat Reduce Motion ✅, jadi aman. Catat saja.

---

## Yang sudah lolos (jangan diubah)
- `Tap` (`components/Tap.tsx`): redup di `pressed` + pegas 0.96 di `onPressIn`, bisa disela.
- Geser tepi App.tsx: 1:1, tangkap tengah jalan (`stopAnimation` → basis), proyeksi 0.99, velocity handoff, `overshootClamping`, parallax 25% + gelap di layar belakang (kedalaman).
- `lib/swipe.ts`: rubber-band iOS, proyeksi, keputusan berdasarkan arah + titik proyeksi, isi baru datang dari sisi tarikan.
- Shutter kamera: satu bentuk yang berubah (bukan dua view ditukar), pegas tanpa mantul. TitikRec 1 Hz, mati saat Reduce Motion.
- Saklar baru (`components/Saklar.tsx`): pegas, haptic serempak, `role=switch`.
- GantiLayar push/pop cermin ala UINavigationController.
- Haptic secukupnya: sukses/gagal di momen penting, tidak di tiap ketukan.

## Urutan saran
1. **K1** (helper pudar Reduce Motion): kecil, satu tempat, dampaknya ke semua layar.
2. **K3 + K4** (`pageSheet`): beberapa baris, tanpa dependency.
3. **K5** tracking + I-review B1–B8 (Dynamic Type).
4. **K2** TabBar: label dulu (murah). Material blur diputuskan bersama user karena butuh native module dan build ulang.
