# ASSUMPTIONS.md

Keputusan ambigu yang diambil otonom. Aturan konflik: rasa/polish → taste-SKILL.md; struktur/warna/copy → DESIGN_BRIEF.md; prompt LLM → SYSTEM_PROMPT.md (tak diubah).

| # | Keputusan | Alasan |
|---|-----------|--------|
| 1 | Nama app: **Skripin** | Brief kasih opsi (Skripin/Cuanscript/Hookin/Jualin). Pilih Skripin: pendek, jelas "script", enak diucap. |
| 2 | **Light theme only** (bukan dual light/dark) | Taste-skill wajibkan dark mode, tapi brief mendefinisikan palet light dengan hex spesifik (bg putih, bg-soft pink). Struktur/warna = brief menang. |
| 3 | **lucide-react** dipakai (bukan Phosphor) | Taste-skill diskurage lucide, tapi brief eksplisit minta lucide-react. Brief menang untuk struktur. |
| 4 | **Emoji dipakai** secukupnya di copy | Taste-skill diskurage emoji kecuali brief minta playful/social. Brief eksplisit playful + copy-nya sendiri pakai emoji. |
| 5 | **Gradient text** di H1 & tombol gradient | Taste-skill diskurage gradient text besar, tapi brief eksplisit minta 1 kata H1 di-gradient + tombol gradient. Brief menang. |
| 6 | Backend baca `GROQ_API_KEY` dari **root `.env`** (bukan backend/.env) | Satu sumber secret, sudah ada di root. python-dotenv walk-up. |
| 7 | LLM dipanggil pakai **groq SDK** + `response_format=json_object` | JSON mode native, lebih andal daripada parse manual. |
| 8 | CORS: allow `localhost:3000` (+ 3001 fallback) | Dev Next.js. Bukan `*` biar tidak sembarangan. |
| 9 | Tailwind **v3** (bukan v4) | Stabil, config file eksplisit untuk token warna brief. Lebih sedikit kejutan tooling. |
| 10 | Onboarding tour: **overlay bertahap 3 langkah**, state di localStorage (`skripin_onboarded`) | Brief bilang localStorage aman untuk Next.js app biasa. Tampil sekali. |
