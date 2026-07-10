"""FastAPI app — POST /generate.

Alur: build messages -> panggil Groq (JSON mode) -> parse & validasi.
Kalau invalid, retry 1x dengan instruksi tegas. Masih gagal -> 502.
"""
import json
import os

from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from groq import Groq

from prompt_builder import build_messages
from schemas import GenerateRequest, GenerateResponse, Variasi

load_dotenv()  # cari .env dari cwd ke atas (root proyek)

MODEL = "llama-3.3-70b-versatile"
_FIELDS = ("angle_label", "hook", "alur", "product_reveal", "cta", "full_script")

app = FastAPI(title="Skripin API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000", "http://localhost:3001"],
    allow_methods=["POST", "GET"],
    allow_headers=["*"],
)


def _client() -> Groq:
    key = os.getenv("GROQ_API_KEY")
    if not key:
        raise HTTPException(status_code=500, detail="GROQ_API_KEY belum di-set")
    return Groq(api_key=key)


def _parse_and_validate(raw: str, jumlah: int) -> list[Variasi]:
    """Raise ValueError kalau JSON/isi tidak sesuai skema. Ini yang picu retry."""
    data = json.loads(raw)  # JSONDecodeError -> ditangkap caller sbg ValueError
    variasi = data.get("variasi")
    if not isinstance(variasi, list):
        raise ValueError("field 'variasi' bukan list")
    if len(variasi) != jumlah:
        raise ValueError(f"jumlah variasi {len(variasi)} != {jumlah}")

    labels = []
    for i, v in enumerate(variasi):
        for f in _FIELDS:
            if not isinstance(v.get(f), str) or not v[f].strip():
                raise ValueError(f"variasi[{i}].{f} kosong/invalid")
        labels.append(v["angle_label"].strip().lower())
    if len(set(labels)) != len(labels):
        raise ValueError("angle_label antar variasi ada yang sama")

    return [Variasi(**v) for v in variasi]


@app.get("/health")
def health() -> dict:
    return {"ok": True}


@app.post("/generate", response_model=GenerateResponse)
def generate(req: GenerateRequest) -> GenerateResponse:
    client = _client()
    last_err: Exception | None = None

    for attempt in range(2):  # coba awal + 1 retry tegas
        messages = build_messages(req, strict=(attempt == 1))
        try:
            resp = client.chat.completions.create(
                model=MODEL,
                messages=messages,
                temperature=0.9,
                max_tokens=4096,
                response_format={"type": "json_object"},
            )
            raw = resp.choices[0].message.content
            return GenerateResponse(variasi=_parse_and_validate(raw, req.jumlah_variasi))
        except (ValueError, json.JSONDecodeError) as e:
            last_err = e  # output jelek -> retry
        except Exception as e:  # error API Groq (jaringan/kuota/model)
            raise HTTPException(status_code=502, detail=f"Groq error: {e}") from e

    raise HTTPException(
        status_code=502,
        detail=f"Model gagal balikin JSON valid setelah retry: {last_err}",
    )
