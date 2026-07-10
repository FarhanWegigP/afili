"""Pydantic schemas — request & response untuk POST /generate.

Enum & bentuk output ngikut OUTPUT SCHEMA di SYSTEM_PROMPT.md.
"""
from enum import Enum
from typing import List

from pydantic import BaseModel, Field, field_validator


class Kategori(str, Enum):
    skincare = "skincare"
    fashion = "fashion"
    fnb = "fnb"
    gadget = "gadget"
    home = "home"


class Tone(str, Enum):
    fun = "fun"
    profesional = "profesional"
    formal = "formal"
    edukatif = "edukatif"
    hardsell = "hardsell"
    storytelling = "storytelling"


class Angle(str, Enum):
    auto = "auto"
    review = "review"
    before_after = "before_after"
    problem_solution = "problem_solution"
    racun = "racun"
    storytelling = "storytelling"


class Durasi(int, Enum):
    d15 = 15
    d30 = 30
    d60 = 60


class GenerateRequest(BaseModel):
    produk: str = Field(..., min_length=3, max_length=2000)
    kategori: Kategori
    tone: Tone
    angle: Angle = Angle.auto
    durasi: Durasi = Durasi.d30
    jumlah_variasi: int = Field(default=3, ge=1, le=3)

    @field_validator("produk")
    @classmethod
    def produk_tidak_kosong(cls, v: str) -> str:
        v = v.strip()
        if not v:
            raise ValueError("produk tidak boleh kosong")
        return v


class Variasi(BaseModel):
    angle_label: str
    hook: str
    alur: str
    product_reveal: str
    cta: str
    full_script: str


class GenerateResponse(BaseModel):
    variasi: List[Variasi]
