"""Rakit system + user message dari SYSTEM_PROMPT.md.

Sumber kebenaran prompt = SYSTEM_PROMPT.md di root proyek. File ini cuma
ngambil MASTER SYSTEM PROMPT + kamus tone/kategori, lalu inject variabel.
JANGAN nulis ulang isi prompt di sini.
"""
import re
from functools import lru_cache
from pathlib import Path

from schemas import GenerateRequest

SYSTEM_PROMPT_MD = Path(__file__).resolve().parent.parent / "SYSTEM_PROMPT.md"


def _blocks_by_label(section_text: str) -> dict[str, str]:
    """Ambil pasangan **label** -> isi ``` block ``` dalam satu section."""
    pattern = re.compile(r"\*\*(\w+)\*\*\s*\n```\n(.*?)\n```", re.DOTALL)
    return {m.group(1): m.group(2).strip() for m in pattern.finditer(section_text)}


@lru_cache(maxsize=1)
def _parsed() -> tuple[str, dict[str, str], dict[str, str]]:
    """Parse sekali, cache. Balikin (master_prompt, tone_defs, kategori_defs)."""
    md = SYSTEM_PROMPT_MD.read_text(encoding="utf-8")

    # MASTER SYSTEM PROMPT = fenced block pertama setelah heading section 1.
    master_section = md.split("## 1. MASTER SYSTEM PROMPT", 1)[1].split("\n## ", 1)[0]
    master = re.search(r"```\n(.*?)\n```", master_section, re.DOTALL).group(1)

    tone_section = md.split("## 2. KAMUS TONE", 1)[1].split("\n## ", 1)[0]
    kategori_section = md.split("## 3. KAMUS KATEGORI", 1)[1].split("\n## ", 1)[0]

    tone_defs = _blocks_by_label(tone_section)
    kategori_defs = _blocks_by_label(kategori_section)

    if not master or not tone_defs or not kategori_defs:
        raise RuntimeError("Gagal parse SYSTEM_PROMPT.md — cek struktur file.")
    return master, tone_defs, kategori_defs


# ponytail: self-check di import time; gagal parse = fail fast, bukan diam-diam salah.
assert _parsed()[1].keys() >= {"fun", "hardsell"}, "tone defs tidak lengkap"


def build_messages(req: GenerateRequest, *, strict: bool = False) -> list[dict]:
    """Rakit [system, user]. strict=True nambah penegasan JSON buat retry."""
    master, tone_defs, kategori_defs = _parsed()

    jumlah = str(req.jumlah_variasi)
    system = (
        master.replace("{{TONE_DEF}}", tone_defs[req.tone.value])
        .replace("{{KATEGORI_DEF}}", kategori_defs[req.kategori.value])
        .replace("{{JUMLAH_VARIASI}}", jumlah)
        .replace("{{DURASI}}", str(req.durasi.value))
        .replace("{{CONTOH_PEMENANG}}", "")  # kosong di MVP; slot RAG fase berikutnya
    )

    user = (
        f"PRODUK: {req.produk}\n"
        f"KATEGORI: {req.kategori.value}\n"
        f"TONE: {req.tone.value}\n"
        f"ANGLE: {req.angle.value}   (kalau \"auto\", pilih sendiri angle yang beda tiap variasi)\n"
        f"DURASI: {req.durasi.value} detik\n"
        f"JUMLAH VARIASI: {jumlah}\n\n"
        "Tulis scriptnya sekarang sesuai semua aturan di system prompt. Balikin JSON saja."
    )

    if strict:
        user += "\n\nPENTING: OUTPUT HARUS JSON VALID, TANPA TEKS LAIN, TANPA MARKDOWN."

    return [
        {"role": "system", "content": system},
        {"role": "user", "content": user},
    ]
