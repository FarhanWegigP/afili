# Skripin — AI Script Generator Afiliator TikTok Indonesia

MVP: masukin produk, pilih tone/kategori/angle, dapet 2-3 variasi script video afiliasi TikTok (hook → alur → reveal → CTA) yang natural, siap shooting.

## Stack
- **Backend:** FastAPI + Groq (`llama-3.3-70b-versatile`), endpoint `POST /generate`.
- **Frontend:** Next.js 15 (App Router) + Tailwind + motion + lucide-react. Mobile-first.
- Tanpa database / auth / payment (fase ini).

## Jalanin lokal

### 1. Backend
```bash
cd backend
python -m venv .venv
.venv/Scripts/python -m pip install -r requirements.txt   # Windows
# (macOS/Linux: source .venv/bin/activate && pip install -r requirements.txt)
```
Pastikan `GROQ_API_KEY` ada di `.env` root proyek (lihat `.env.example`). Lalu:
```bash
.venv/Scripts/python -m uvicorn main:app --port 8000
```
Cek: `curl http://localhost:8000/health` → `{"ok":true}`.

### 2. Frontend
```bash
cd frontend
npm install
npm run dev        # http://localhost:3000
```
Kalau backend jalan di port lain, set `NEXT_PUBLIC_API_URL` (default `http://localhost:8000`).

## Struktur
- `SYSTEM_PROMPT.md` — sumber prompt LLM (jangan diubah; di-parse `prompt_builder.py`).
- `DESIGN_BRIEF.md` — struktur/warna/copy UI. `taste-SKILL.md` — standar polish visual.
- `ASSUMPTIONS.md` — keputusan ambigu. `PROGRESS.md` — log pembangunan.

## Belum dikerjakan (fase berikutnya)
RAG (slot `{{CONTOH_PEMENANG}}` masih kosong), scraping, Whisper, embedding/pgvector, deploy.
