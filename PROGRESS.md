# PROGRESS.md

Log pembangunan MVP "Skripin" (AI Script Generator Afiliator TikTok).

## Fase 0 — Setup
- [x] Baca SYSTEM_PROMPT.md, DESIGN_BRIEF.md, taste-SKILL.md
- [x] Struktur folder direncanakan & ditampilkan
- [x] `.gitignore` (mengecualikan `.env`, node_modules, __pycache__, .next)
- [x] `.env.example`
- [x] ASSUMPTIONS.md

## Fase 1 — Backend ✅
- [x] schemas.py (Pydantic request/response + enum)
- [x] prompt_builder.py (parse SYSTEM_PROMPT.md, inject TONE_DEF/KATEGORI_DEF, CONTOH_PEMENANG kosong)
- [x] main.py (/generate: call Groq JSON mode, parse, retry 1x, validasi lengkap)
- [x] CORS aktif (localhost:3000/3001)
- [x] Test curl 3 kombinasi (skincare/fun/30s, gadget/hardsell/15s, fnb/storytelling/60s) — semua HTTP 200, JSON valid, angle beda, struktur hook→cta utuh, CTA TikTok Shop
- Catatan kualitas: script natural & tak cringe. Tone `storytelling`/`formal` sedikit lebih kaku (wajar utk llama-3.3-70b), masih dalam batas MVP. Guardrail no-fake-number jalan (tak ngarang harga/rating).

## Fase 2 — Frontend ✅
- [x] Scaffold Next.js 15 App Router + TS + Tailwind v3 + motion + lucide-react (manual, skip create-next-app interaktif)
- [x] Landing page: Navbar, Hero (split + mockup kartu output asli), SocialProof strip, Features (bento asimetris 4 sel, bukan 3 kartu identik), HowItWorks (timeline 3 langkah), Testimonials (3 placeholder), FinalCTA (panel gradient), Footer
- [x] Onboarding tour 3 langkah (modal bertahap, skippable, localStorage `skripin_onboarded`, tampil sekali)
- [x] Generator: form (chip warna tone/kategori, dropdown angle, segmented durasi/jumlah) + panel hasil (empty state, skeleton loading + teks acak, kartu variasi, tombol Copy "Tersalin ✓", error state)
- [x] Komponen reusable: Button (gradient/ghost), Card, Chip, Section, Reveal (fade-up whileInView, hormati reduced-motion)
- [x] `next build` sukses (0 type error, 5 route). `npm start` -> landing & /generate HTTP 200.
- [x] End-to-end: form -> POST /generate -> hasil. CORS `localhost:3000` terverifikasi (header + HTTP 200).

## Blocked / butuh keputusan manusia
- (belum ada)

## Tidak dikerjakan fase ini (sesuai instruksi)
- Deploy production, push ke repo publik
- Scraping, Whisper, embedding, pgvector, RAG, fine-tune
- Database, auth, payment
- Screenshot self-review UI: **tidak ada tool browser/screenshot** di environment ini. UI belum di-review visual otomatis. **PERLU DICEK MANUAL** oleh manusia: buka http://localhost:3000, bandingkan ke DESIGN_BRIEF.md (warna/section/copy) + taste-SKILL.md (polish). Kode sudah lolos Pre-Flight Check taste (zero em-dash di UI, satu tema light, satu accent gradient, hero muat 1 viewport, motion hormati reduced-motion, dll).
