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

## Fase 2 — Frontend
- [ ] Landing page (semua section)
- [ ] Onboarding tour 3 langkah
- [ ] Generator (form + hasil)
- [ ] Komponen reusable

## Blocked / butuh keputusan manusia
- (belum ada)

## Tidak dikerjakan fase ini (sesuai instruksi)
- Deploy production, push ke repo publik
- Scraping, Whisper, embedding, pgvector, RAG, fine-tune
- Database, auth, payment
- Screenshot self-review UI: **cek kapabilitas browser di Fase 2**; kalau tak ada, UI perlu dicek manual (dicatat).
