# DESIGN_BRIEF.md — Frontend Script Generator Afiliator TikTok

Brief ini buat Claude Code. Stack: Next.js (App Router) + Tailwind. **Mobile-first**
(afiliator hidup di HP — desain buat layar sempit dulu, baru scale ke desktop).

Ganti `[NAMA_APP]` dengan nama produk. (Ide cepat: Skripin, Cuanscript, Hookin, Jualin.)

---

## ARAH DESAIN

Vibe: **playful, colorful, energik — nuansa TikTok.** Berani, muda, cepat. Bukan
korporat, bukan kaku. Kesannya "tool orang TikTok", bukan dashboard SaaS serius.
Gradient di mana-mana, rounded corner besar, animasi mikro yang hidup tapi nggak norak.

Prinsip: berwarna tapi tetap **rapi & kebaca**. Warna buat energi, whitespace buat napas.

---

## PALET WARNA (pakai sebagai token Tailwind)

```
Primary (magenta/pink):
  --pink-500:  #FF0050   (aksi utama, tombol, highlight)
  --pink-400:  #FF2D78
  --magenta:   #EC1E63

Secondary (electric, buat aksen/kontras):
  --cyan:      #25F4EE   (khas TikTok, buat detail & hover)
  --purple:    #7B2FF7   (buat kedalaman gradient)

Gradient utama (hero, tombol, judul):
  linear-gradient(135deg, #FF0050 0%, #FF2D78 45%, #7B2FF7 100%)
Gradient aksen (detail):
  linear-gradient(135deg, #25F4EE 0%, #7B2FF7 100%)

Netral:
  --ink:       #14101F   (teks utama, hampir hitam keunguan)
  --slate:     #5B5670   (teks sekunder)
  --bg:        #FFFFFF   (background utama)
  --bg-soft:   #FDF3F8   (section selang-seling, pink super tipis)
  --line:      #F0E9F2   (border halus)
  --success:   #22C55E
```

Aturan: teks jangan ditaruh langsung di atas gradient penuh tanpa cek kontras. Kalau
di atas gradient, teks putih + sedikit shadow. Body text selalu `--ink` di atas putih.

---

## TIPOGRAFI

```
Heading: "Sora" atau "Space Grotesk" (bold/extrabold) — geometric, punchy, modern.
Body:    "Inter" — bersih, kebaca.
```
- H1 hero: gede & berani (mobile ~34px, desktop ~60px), bold, boleh 1 kata di-gradient.
- Judul section: ~28-36px.
- Body: 16-18px, line-height lega (1.6).
- Emoji boleh dipakai secukupnya buat aksen (bukan spam).

---

## ELEMEN GLOBAL

- **Rounded:** border-radius besar. Kartu `rounded-3xl`, tombol `rounded-full` atau `rounded-2xl`.
- **Shadow:** lembut & berwarna, misal `shadow-[0_10px_40px_-10px_rgba(255,0,80,0.35)]`.
- **Tombol utama:** background gradient utama, teks putih, `rounded-full`, padding tebal,
  hover: sedikit scale (1.03) + shadow makin kuat. Ada micro-bounce.
- **Blob dekoratif:** lingkaran gradient blur di background (pink & cyan) yang melayang
  halus, buat kesan hidup. Jangan ganggu keterbacaan.
- **Animasi:** fade-up saat section masuk viewport, hover states halus. Halus, bukan lebay.

---

## HALAMAN 1 — LANDING PAGE

Struktur "jualan penuh", urut dari atas:

### 1. Navbar (sticky, transparan→solid saat scroll)
Kiri: logo/nama `[NAMA_APP]`. Kanan: tombol "Buat Script" (gradient, `rounded-full`).

### 2. Hero
- Badge kecil di atas judul: "🔥 Buat khusus afiliator TikTok Indonesia".
- H1: **"Bikin script jualan yang beneran nembus FYP."**
  (kata "nembus FYP" atau "jualan" di-gradient.)
- Subheadline: "Masukin produkmu, langsung dapet 2-3 variasi script siap shooting —
  lengkap dari hook sampai CTA. Nggak perlu scroll FYP berjam-jam nyari referensi."
- CTA ganda: tombol utama "Buat Script Gratis" + tombol ghost "Lihat cara kerja".
- Visual kanan (desktop) / bawah (mobile): mockup kartu script atau chat bubble yang
  nunjukin contoh output. Boleh di-float + blob gradient di belakangnya.

### 3. Social proof strip (placeholder)
Baris tipis: "Dipakai afiliator dari berbagai niche" + logo/avatar placeholder + 1 metrik
placeholder (contoh: "1.200+ script dibuat"). Tandai jelas ini placeholder di komentar kode.

### 4. Fitur (3-4 kartu)
Judul section: "Kenapa beda dari AI generator biasa?"
Kartu (icon + judul + 1-2 kalimat):
- 🎯 **Ngerti bahasa TikTok Indonesia** — Bukan hasil translate. Gaul, natural, sesuai cara afiliator lokal ngomong.
- ⚡ **2-3 variasi sekali klik** — Tiap script beda angle. Tinggal pilih atau A/B test mana yang laku.
- 🎨 **Atur gaya sesukamu** — Fun, profesional, hard-sell, storytelling. Sesuain sama produk & brand kamu.
- 🛒 **Fokus konversi, bukan cuma views** — Struktur hook → reveal → CTA yang diarahin buat bikin orang checkout.

### 5. Cara kerja (3 langkah)
Judul: "Cuma 3 langkah."
- **1. Masukin produk** — Tempel nama + deskripsi atau link TikTok Shop.
- **2. Pilih gaya & angle** — Tentuin tone dan durasi. Atau biarin default.
- **3. Dapet scriptnya** — Langsung 2-3 variasi siap dibacain depan kamera.
Tampilkan sebagai 3 kartu bernomor / timeline horizontal (mobile: vertikal).

### 6. Testimoni (placeholder)
Judul: "Kata mereka." 2-3 kartu testimoni placeholder (avatar + nama + niche + kutipan
dummy). Kasih komentar `{/* PLACEHOLDER: ganti dengan testimoni asli */}`.

### 7. CTA penutup
Panel gradient penuh, `rounded-3xl`, teks putih di tengah:
"Siap bikin script yang jual?" + tombol "Buat Script Sekarang".

### 8. Footer
Nama app, tagline singkat, tahun. Minimalis.

---

## ONBOARDING — TUR SINGKAT (2-3 langkah)

Muncul **setelah** user klik "Buat Script" dari landing, **sebelum** masuk generator.
Bentuk: modal/overlay bertahap ATAU 3 slide full-screen dengan dot indicator.
Skippable (ada tombol "Lewати" / "Skip"). Tampil sekali (tandai di state; localStorage
JANGAN dipakai kalau nanti di-porting ke environment yang melarangnya — untuk Next.js
app biasa localStorage aman).

3 langkah:
1. 👋 **"Selamat datang di [NAMA_APP]"** — "Tool ini bantu kamu bikin script afiliasi TikTok tanpa mikir dari nol. Yuk kenalan bentar."
2. ✍️ **"Masukin produk, pilih gaya"** — "Kamu cukup kasih info produk dan pilih tone. Sisanya biar kami yang susun."
3. 🚀 **"Dapet 2-3 variasi siap pakai"** — "Tinggal pilih yang paling nyantol, copy, terus shooting. Gas!"
Tombol akhir: "Mulai Buat Script" → masuk generator.

---

## HALAMAN 2 — GENERATOR

Layout: **form di kiri/atas, hasil di kanan/bawah** (desktop 2 kolom; mobile 1 kolom,
form dulu lalu hasil di bawah).

### Panel Form
Judul kecil: "Buat Script Baru". Field:
- **Produk** (textarea): placeholder "Contoh: Serum vitamin C lokal, mencerahkan, harga terjangkau — atau tempel link TikTok Shop".
- **Kategori** (dropdown/pills): Skincare, Fashion, F&B, Gadget, Home.
- **Tone** (pills/chips, bisa dipilih 1): Fun, Profesional, Formal, Edukatif, Hard-sell, Storytelling.
- **Angle** (dropdown, opsional): Auto (default), Review Jujur, Before/After, Problem-Solution, Racun, Storytelling.
- **Durasi** (segmented): 15s / 30s / 60s.
- **Jumlah variasi** (segmented): 2 / 3 (default 3).
- Tombol besar gradient: "✨ Buat Script".

Tone & kategori tampil sebagai **chip berwarna** yang nyala saat dipilih (border gradient
/ fill pink). Ini bagian yang bikin kerasa playful.

### Panel Hasil
- Sebelum generate: empty state ramah ("Hasil scriptmu bakal muncul di sini 👇").
- Saat loading: skeleton kartu + teks acak ("Nyusun hook yang nampol...", "Ngeracik CTA...").
- Setelah generate: **2-3 kartu variasi**, tiap kartu:
  - Header: `angle_label` sebagai badge berwarna (contoh: "Review Jujur").
  - Isi: tampilkan `full_script`. Opsional: bagian hook/alur/reveal/cta dipisah dengan
    sub-label kecil biar kebaca terstruktur.
  - Footer kartu: tombol **Copy** (ikon, kasih feedback "Tersalin ✓") + tombol **Regenerate** (opsional).
- Kartu di-`rounded-3xl`, shadow berwarna lembut, sedikit fade-up saat muncul.

---

## RESPONSIVE

- Mobile-first. Semua section stack vertikal, tombol full-width di mobile.
- Hero: teks di atas, visual di bawah (mobile); side-by-side (desktop).
- Generator: 1 kolom (mobile) → 2 kolom (desktop, `lg:`).
- Font & padding di-scale turun di mobile. Target tap area ≥ 44px.

---

## CATATAN TEKNIS BUAT CLAUDE CODE

- Pakai komponen reusable: `<Button variant="gradient|ghost">`, `<Card>`, `<Chip>`, `<Section>`.
- Icon: `lucide-react`.
- Font via `next/font` (Sora/Space Grotesk + Inter).
- Semua copy di atas dalam Bahasa Indonesia — pakai apa adanya, jangan diformalin.
- Tandai semua data dummy dengan komentar `{/* PLACEHOLDER */}`.
- Generator manggil backend `POST /generate` (lihat PROJECT PLAN). Handle loading & error state.
- JANGAN kaku/korporat. Kalau ragu, condong ke lebih playful & berwarna.
```
