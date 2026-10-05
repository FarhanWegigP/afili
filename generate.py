"""POC generator script Affili — tes di terminal.

Rakit prompt: playbook.md + tone card gaya + input user -> OpenAI -> N script.
Tiap variasi ditugasi PREMIS + segmen penonton BEDA (lihat PREMIS).
Standar rasa ada di contoh_emas.md, dipakai few-shot.

Kunci & model dibaca dari mobile/.env (EXPO_PUBLIC_OPENAI_*), satu sumber sama
kayak appnya. Boleh dioverride lewat OPENAI_API_KEY / OPENAI_MODEL.

Pakai:
    # interaktif (tanya satu-satu):
    python generate.py

    # sekali jalan:
    python generate.py --produk "Kaos Oversized katun" \
        --kategori Fashion --gaya racun --durasi 30 --variasi 10 \
        --notes "harga 89rb, bahan tebal gak nerawang, promo hari ini"

    python generate.py --selftest    # cek validator, tanpa manggil API

Butuh: pip install requests
"""
import argparse
import json
import os
import random
import re
import sys
import time
from pathlib import Path

import requests

ROOT = Path(__file__).parent


def load_env():
    """Muat .env ke os.environ. mobile/.env yang dipakai app dibaca duluan biar
    kunci & modelnya nggak kembar dua tempat; .env root tetap ikut kalau ada."""
    for f in (ROOT / "mobile" / ".env", ROOT / ".env"):
        if not f.exists():
            continue
        for line in f.read_text(encoding="utf-8").splitlines():
            line = line.strip()
            if line and not line.startswith("#") and "=" in line:
                k, v = line.split("=", 1)
                os.environ.setdefault(k.strip(), v.strip().strip('"').strip("'"))


load_env()


def _env(*names, default=""):
    for n in names:
        v = os.environ.get(n, "").strip()
        if v:
            return v
    return default


MODEL = _env("OPENAI_MODEL", "EXPO_PUBLIC_OPENAI_MODEL", default="gpt-4.1")
BASE = _env("OPENAI_BASE_URL", "EXPO_PUBLIC_OPENAI_BASE_URL",
            default="https://api.openai.com/v1").rstrip("/")
API = f"{BASE}/chat/completions"

# ponytail: 9 iterasi maksa variasi lewat tipe hook retoris (Curiosity Gap dsb)
# dan mentok — 8 script tetep sebunyi. Contoh emas user ngebuktiin sumbunya salah:
# 5 script SATU produk SATU gaya tapi kerasa beda, karena tiap script punya
# PREMIS dan SEGMEN PENONTON sendiri. Retorika diganti situasi.
# Premis di sini sengaja BEDA dari contoh emas — contoh ngajarin bentuk,
# premis ngasih isi baru. Kalau sama, model cuma nyalin contohnya.
PREMIS = [
    # ("umum", ...) = premis PERILAKU BELI, jalan di kategori apa pun.
    # ("fashion", ...) = premis soal badan/pakaian, ngawur kalau dipaksa ke
    # produk lain (kebukti: premis "Ketiak Kuning" dipaksa ke blender ->
    # "kaos menguning tapi blender ini bikin jus segar").
    ("umum", "Salah Beli Online", "yang pernah ketipu foto produk", 30, "lo/gue"),
    ("umum", "Dikira Mahal", "yang suka dinilai orang dari penampilan", 20, "aku"),
    ("umum", "Turun Dari Brand Mahal", "yang biasa beli brand tapi lagi ngirit", 35, "aku"),
    ("umum", "Beliin Orang", "yang mau ngasih tapi takut salah pilih", 25, "aku"),
    ("umum", "Ngitung Duit Yang Kebuang", "yang sering beli murahan terus rusak", 35, "lo/gue"),
    ("umum", "Bagus Di Kamera", "yang sering difoto atau bikin konten", 20, "lo/gue"),
    ("fashion", "Uji Cuci", "yang bajunya cepet rusak abis dicuci", 25, "aku"),
    ("fashion", "Lemari Penuh Tapi Gak Ada Yang Dipake", "yang ngerasa boros baju", 30, "lo/gue"),
    ("fashion", "Gak Jago Padu Padan", "yang bingung mix and match", 25, "netral"),
    ("fashion", "Acara Mendadak", "yang besok ada acara dan gak punya baju", 20, "lo/gue"),
    ("fashion", "Panas Kota", "yang tiap hari naik motor kena terik", 25, "lo/gue"),
    ("fashion", "Ketiak Kuning", "yang kaos lamanya udah melar dan nguning", 30, "aku"),
    ("fashion", "Kulit Gampang Gatel", "yang sensitif sama bahan tertentu", 25, "netral"),
    ("fashion", "Badan Kurus", "yang bajunya sering kedodoran", 30, "lo/gue"),
    ("fashion", "Rapi Cuma Dari Pinggang Ke Atas", "yang sering video call kerja", 25, "netral"),
    ("fashion", "Langsung Beli Beberapa Warna", "yang jarang nemu yang cocok", 20, "aku"),

    ("skincare", "Takut Breakout", "yang pernah rusak mukanya gara-gara coba produk baru", 30, "aku"),
    ("skincare", "Skincare Numpuk Gak Kepake", "yang beli banyak tapi berhenti di tengah", 30, "lo/gue"),
    ("skincare", "Bangun Tidur Muka Kusut", "yang tidurnya kurang dan keliatan di muka", 25, "aku"),
    ("skincare", "Cowok Gak Ngerti Urutan", "cowok yang baru mulai dan bingung dari mana", 30, "lo/gue"),
    ("skincare", "Males Ribet Tujuh Langkah", "yang cuma sanggup rutinitas pendek", 20, "netral"),
    ("skincare", "Kena Panas Motor Tiap Hari", "yang tiap hari kena terik dan debu jalanan", 25, "lo/gue"),
    ("skincare", "Ditanya Pakai Apa", "yang mukanya mulai diperhatiin orang", 20, "aku"),
    ("skincare", "Kemakan Endorse Terus Nyesel", "yang gampang percaya iklan", 30, "lo/gue"),
    ("skincare", "Ada Acara Besar", "yang lagi persiapan nikahan atau wisuda", 25, "aku"),
    ("skincare", "Pindah Kota Muka Ngambek", "yang kulitnya kaget sama air dan cuaca baru", 30, "netral"),

    ("f&b", "Laper Jam Sebelas Malem", "anak kos yang warungnya udah tutup", 20, "lo/gue"),
    ("f&b", "Nemenin Kerja Depan Laptop", "yang ngemil sambil ngerjain deadline", 25, "aku"),
    ("f&b", "Bosen Menu Yang Itu-Itu", "yang tiap hari makan hal yang sama", 25, "netral"),
    ("f&b", "Kapok Jajan Online", "yang pernah nerima makanan rusak di jalan", 30, "lo/gue"),
    ("f&b", "Ngecek Jajanan Anak", "orang tua yang mikirin apa yang dimakan anaknya", 30, "aku"),
    ("f&b", "Pengen Pedes Tapi Lambung Protes", "yang doyan pedes tapi gampang sakit perut", 25, "lo/gue"),
    ("f&b", "Bawaan Buat Anak Kantor", "yang mau bagi-bagi ke temen kerja", 20, "aku"),
    ("f&b", "Kirim Ke Rumah Ortu", "yang jauh dari keluarga", 35, "aku"),
    ("f&b", "Nyetok Buat Begadang", "yang sering lembur atau nonton bola", 20, "lo/gue"),
    ("f&b", "Beli Banyak Malah Keburu Basi", "yang suka nyetok tapi kebuang", 30, "netral"),

    ("gadget", "Baterai Abis Di Jalan", "yang seharian di luar dan jauh dari colokan", 25, "lo/gue"),
    ("gadget", "Beli Murah Rusak Sebulan", "yang kapok sama barang abal-abal", 30, "lo/gue"),
    ("gadget", "Kabel Numpuk Gak Jelas", "yang mejanya berantakan sama kabel", 20, "netral"),
    ("gadget", "Kerja Pindah-Pindah Tempat", "yang ngantornya di kafe, kos, mana aja", 30, "aku"),
    ("gadget", "Males Baca Manual", "yang pengen langsung kepake tanpa setting ribet", 20, "lo/gue"),
    ("gadget", "Barang Lama Udah Sekarat", "yang nunda upgrade sampe mentok", 30, "aku"),
    ("gadget", "Buat Bikin Konten Sendiri", "yang rekam dan foto tanpa kru", 25, "lo/gue"),
    ("gadget", "Anak Minta Yang Mahal", "orang tua yang nyari alternatif masuk akal", 35, "aku"),
    ("gadget", "Sering Ketinggalan", "yang pelupa dan sering nyari-nyari barangnya", 20, "netral"),
    ("gadget", "Meja Sempit Barang Banyak", "yang ruang kerjanya kecil", 25, "aku"),

    ("home", "Kontrakan Gak Boleh Ngebor", "anak kos yang gak bisa pasang permanen", 25, "lo/gue"),
    ("home", "Kamar Sempit Barang Numpuk", "yang ruangnya kecil tapi barangnya banyak", 30, "aku"),
    ("home", "Pulang Kerja Udah Capek", "yang beberesnya selalu ketunda", 25, "lo/gue"),
    ("home", "Tamu Dateng Mendadak", "yang rumahnya sering kedatangan orang tiba-tiba", 20, "aku"),
    ("home", "Dapur Cuma Segini", "yang masak di ruang sempit", 25, "netral"),
    ("home", "Balita Berantakin Semua", "orang tua anak kecil", 30, "aku"),
    ("home", "Males Ngurus Yang Ribet", "yang butuh barang gampang dicuci dan dirawat", 25, "netral"),
    ("home", "Sering Pindah Kos", "yang males bawa barang berat tiap pindahan", 30, "lo/gue"),
    ("home", "Kamar Gerah Tiap Siang", "yang kamarnya panas dan pengap", 25, "lo/gue"),
    ("home", "Biar Betah Di Rumah", "yang jarang keluar dan pengen rumahnya enak", 35, "aku"),
]


# ponytail: dikasih MENU pilihan CTA, model tetep milih satu bentuk lalu dipake
# 6/8 ("Mau ...? Cek link di bio"). Nampilin CTA sebelumnya juga nggak cukup.
# Jadi CTA ditugasin per-slot, mekanisme yang sama kayak premis.
CTA_GAYA = [
    "ajakan langsung dan pendek, maksimal 6 kata",
    "balikin pertanyaan ke penonton, biarin dia yang mutusin",
    "kasih info praktis dulu (ukuran/warna/varian yang ada), baru ajak",
    "nyeletuk santai kayak ngomong ke temen, bukan jualan",
    "peringatan halus: siapa yang JANGAN beli ini",
    "sebut apa yang bakal kejadian kalau dia nggak ambil sekarang, tanpa nakut-nakutin palsu",
    "ajak sambil ngaku kalau kamu juga awalnya ragu",
    "tutup dengan kalimat yang nyambung persis ke kalimat hook",
    "kasih saran spesifik: ambil ukuran/warna apa buat orang kayak dia",
    "ajakan santai tanpa kata 'cek' atau 'klik' sama sekali",
]


def premis_buat(kategori, n):
    """Premis 'umum' selalu kepake; premis kategori cuma kalau kategorinya cocok."""
    tag = (kategori or "").strip().lower()
    kolam = [p for p in PREMIS if p[0] == "umum" or p[0] in tag]
    if len(kolam) < n:
        print(f"  [!] cuma ada {len(kolam)} premis buat kategori '{kategori or '-'}', "
              f"diminta {n}. Tambahin premis kategori ini di PREMIS.")
        n = len(kolam)
    return random.sample(kolam, n)


def load_tone_card(gaya):
    """Ambil blok gaya dari tone_cards.md (## <gaya> ... sampai ## berikutnya)."""
    md = (ROOT / "tone_cards.md").read_text(encoding="utf-8")
    m = re.search(rf"^## {re.escape(gaya)}\s*\n(.*?)(?=^## |\Z)", md,
                  re.M | re.S | re.I)
    return m.group(1).strip() if m else ""


def build_messages(produk, kategori, notes, durasi, gaya, slot, sebelumnya, cta_gaya=None):
    """Prompt buat SATU script. `sebelumnya` = script yang udah jadi di batch ini,
    dikasih balik ke model biar dia sengaja bikin yang beda.

    Sebelumnya 8 script diminta dalam 1 panggilan, dan model selalu nyelesain itu
    dengan bikin 1 pola lalu ngulang 8x (kebukti di 2 model, 3 produk). Satu
    panggilan satu script bikin keseragaman itu ilang secara struktural.
    """
    playbook = (ROOT / "playbook.md").read_text(encoding="utf-8")
    contoh = (ROOT / "contoh_emas.md").read_text(encoding="utf-8")
    tone = load_tone_card(gaya)
    _tag, nama, sasaran, dur, sapaan = slot

    system = (
        "Kamu afiliator TikTok Shop Indonesia yang lagi ngomong depan kamera "
        "sambil megang barangnya. Kamu BUKAN copywriter yang lagi nulis. Bedanya: "
        "orang ngomong itu kalimatnya kepotong, mikir di tengah, kadang ralat "
        "sendiri. Penulis bikin kalimat utuh dan seimbang, dan itu ketahuan.\n\n"
        f"{playbook}\n\n---\n\n{contoh}\n\n---\n"
        f"## GAYA BAHASA YANG DIPILIH: {gaya}\n{tone}"
    )

    # ponytail: cuma NAMPILIN hook/cta sebelumnya apa adanya biar model ngehindar
    # sendiri. Nol manipulasi teks hasil model.
    hindari = ""
    if sebelumnya:
        baris = "\n".join(
            '  {}. hook  : "{}"\n     reveal: "{}"\n     cta   : "{}"'.format(
                i + 1, x.get("hook", ""), x.get("reveal", ""), x.get("cta", ""))
            for i, x in enumerate(sebelumnya))
        hindari = f"""
SCRIPT YANG UDAH JADI DI BATCH INI (jangan diulang polanya):
{baris}

Punyamu yang sekarang HARUS kedengeran beda dari semua di atas:
- Kalau di atas hook-nya pakai arahan akting dalam kurung, punyamu JANGAN.
- Kalau di atas CTA-nya pakai rumus "kalau lo ..., cek keranjang kuning",
  punyamu WAJIB rumus lain. Ajakan boleh pendek, boleh nyeletuk, boleh nanya.
- Jangan pakai kata sifat yang udah kepake di atas. Cari yang lain, atau
  jangan bahas sisi itu sama sekali.
- LIHAT reveal di atas: fakta mana yang UDAH kesebut (harga? ukuran? bahan?).
  Yang udah kepake JANGAN diulang. Kalau harga udah disebut dua script di atas,
  punyamu jangan nyebut harga lagi, pindah ke sisi lain atau nggak usah ada
  angka sama sekali. Delapan script nyebut harga semua itu bunyi katalog.
"""

    notes_blok = ""
    if notes.strip():
        notes_blok = f"""
CATATAN DARI USER: "{notes}"
Ini mengikat. Kalau isinya sikap/emosi, itu nada dasarnya. Kalau isinya siapa
penontonnya, itu yang nentuin adegannya.
FAKTA DARI CATATAN (harga, spek, ukuran): pakai SATU yang paling nyambung sama
premis script ini, dan sebut dengan luwes kayak orang ngomong. Premis soal duit
ya sebut harganya. Premis soal ukuran ya sebut sizenya. Jangan diborong semua ke
satu script, tapi jangan juga nol fakta, nanti script-nya jadi kosong dan cuma
muter di kata sifat. Fakta yang udah kepake script sebelumnya, cari yang lain.
"""

    user = f"""Tulis SATU script afiliasi TikTok Shop. Cuma satu, jangan lebih.

PRODUK   : {produk}
KATEGORI : {kategori or '-'}
GAYA     : {gaya}

PREMIS       : {nama}
NGOMONG KE   : {sasaran}
PANJANG      : ~{durasi or dur} detik
SAPAAN       : {sapaan} (pakai ini konsisten sepanjang script)

Premis itu jantungnya. Bayangin dulu orangnya: lagi di mana, lagi kesel sama apa,
kenapa dia berhenti scroll. Baru nulis. Kalau script ini bisa dipindah ke sasaran
lain tanpa diubah, berarti gagal.

Yang ~15-20 detik memang harus pendek: 3-4 kalimat total. Jangan dipanjangin.
{notes_blok}{hindari}
BAGIAN:
- hook   : 0-3 detik. SITUASI atau RISIKO, bukan klaim produk.
- body   : konteks. Boleh dibuka dengan ngaku ragu/gagal/nyerah dulu.
- reveal : produknya, pakai kosakata orang yang ngerti barang.
- visual : arahan kamera singkat.
- cta    : GAYA WAJIB: {cta_gaya or 'ajakan langsung'}. Ikuti gaya itu.
           WAJIB ngajak beli beneran. Ini konten jualan, bukan curhat. Yang
           divariasikan itu CARA ngajaknya, bukan ada-nggaknya. Boleh nyebut
           keranjang kuning, checkout, link, etalase, atau nyuruh cek sendiri.
           Yang dilarang: CTA yang cuma nasihat umum ("jangan asal pilih",
           "cari yang sesuai deskripsi") tanpa ngarahin ke barangnya. Kalau
           penonton nggak tau harus ngapain abis nonton, CTA-nya gagal.

Arahan akting dalam kurung di hook itu BOLEH TAPI JARANG. Cuma pakai kalau
adegannya emang butuh. Jangan jadiin kebiasaan.

CONTOH EMAS di system prompt itu patokan RASA, bukan bahan salinan. Tiru
ritmenya, JANGAN salin frasanya.
FRASA INI MILIK CONTOH, HARAM KAMU PAKAI: "jatuhnya di badan", "gak ada benang
nyembul", "gramasinya", "keranjang kuning" boleh tapi jangan tiap script,
"bahannya adem", "potongannya pas", "warnanya solid".
Kalau mau muji bahan atau potongan, cari cara ngomong yang beda. Deskripsikan
apa yang KEJADIAN, bukan nempel kata sifat: gimana rasanya pas dipake duduk,
pas kena angin, pas dicuci, pas ketemu orang.

YANG BIKIN GAGAL:
- Ngarang fakta: angka penjualan, rating, persen, stok. Haram.
- Scarcity palsu: "stok tinggal 3", "promo hari ini doang". Haram.
- NYEBUT NAMA PRODUK LENGKAP. Ini paling sering kamu langgar. Nama produk di
  atas itu buat KAMU tau barangnya apa, BUKAN buat diucapin. Di script sebut
  paling banyak DUA KATA: "kaosnya", "ini", "yang ini". Sekali aja, dan cuma
  kalau perlu. Nyebut "kaos polos oversized katun combed 24s" itu bunyi katalog.
- Kata sifat kosong: nyaman, bagus, berkualitas, keren, worth it.
- KATA TULISAN, bukan kata omongan. Ini bikin script langsung ketahuan AI:
  "membuat", "membuatku", "merasa", "terlihat", "benar-benar", "ternyata tidak
  ada yang", "sesuatu yang bisa". Orang ngomong bilang "bikin", "kayaknya",
  "keliatan". Kalau nemu kata-kata itu di draftmu, tulis ulang kalimatnya.
- Body ngulang kalimat hook.

Balas HANYA JSON satu objek:
{{"premis":"{nama}","hook":"...","body":"...","reveal":"...",
  "visual":"...","cta":"..."}}"""
    return [{"role": "system", "content": system},
            {"role": "user", "content": user}]


def api_keys():
    """Kunci OpenAI, urut. Boleh lebih dari satu (pisah koma di .env) — kalau
    yang pertama kena rate-limit, yang berikutnya dipakai."""
    raw = _env("OPENAI_API_KEY", "EXPO_PUBLIC_OPENAI_API_KEY")
    return [k.strip() for k in raw.split(",") if k.strip()]


def call_llm(messages, jeda=20, coba=6):
    """Satu panggilan -> satu script (dict). Kunci dirotasi kalau kena limit;
    kalau semua kunci kena, tunggu lalu ulang (limit per-menit cepet pulih)."""
    keys = api_keys()
    if not keys:
        sys.exit("Nggak ada kunci OpenAI. Isi EXPO_PUBLIC_OPENAI_API_KEY di mobile/.env")
    r = None
    for putaran in range(coba):
        for i, key in enumerate(keys):
            try:
                r = requests.post(API, headers={"Authorization": f"Bearer {key}"}, json={
                    "model": MODEL, "messages": messages, "temperature": 1.0,
                    "response_format": {"type": "json_object"},
                }, timeout=60)
            except requests.RequestException as e:
                # timeout/koneksi putus: kunci lain masih layak dicoba
                print(f"    (kunci {i+1} gagal: {type(e).__name__}, lanjut)")
                continue
            if r.status_code != 429:
                r.raise_for_status()
                return ambil_script(r.json()["choices"][0]["message"]["content"])
            if i + 1 < len(keys):
                print(f"    (kunci {i+1} limit, pindah kunci {i+2})")
        if r is not None and "tokens per day" in r.text:
            r.raise_for_status()   # kuota harian abis, nunggu nggak nolong
        print(f"    (semua kunci limit/gagal, tunggu {jeda}s)")
        time.sleep(jeda)
    if r is None:
        sys.exit("Semua kunci gagal nyambung ke OpenAI. Cek koneksi.")
    r.raise_for_status()


def ambil_script(teks):
    """JSON dari model bisa objek tunggal atau kebungkus list/dict. Ambil satu."""
    data = json.loads(teks)
    if isinstance(data, dict):
        for v in data.values():
            if isinstance(v, list) and v and isinstance(v[0], dict):
                return v[0]
        return data
    return data[0] if isinstance(data, list) and data else {}


def validate(scripts):
    """Cek struktur aja: tiap script wajib punya 4 bagian + premis. Nggak ada
    larangan kata (semua kata boleh keluar)."""
    errs = []
    for i, s in enumerate(scripts):
        for f in ("hook", "body", "reveal", "cta", "premis"):
            if not str(s.get(f, "")).strip():
                errs.append(f"script {i+1}: bagian '{f}' kosong")
    return errs


def render(scripts):
    for i, s in enumerate(scripts, 1):
        print(f"\n{'='*60}\n#{i}  [{s.get('premis','?')}]\n{'-'*60}")
        print(f"HOOK      : {s.get('hook','')}")
        print(f"BODY      : {s.get('body','')}")
        print(f"REVEAL    : {s.get('reveal','')}")
        if s.get("visual"):
            print(f"  visual  : {s['visual']}")
        print(f"CTA       : {s.get('cta','')}")


def selftest():
    good = [{"premis": "X", "hook": "a", "body": "b", "reveal": "c", "cta": "d"}]
    assert validate(good) == []
    # kata apa pun (em-dash, "Anda", dll) boleh; cuma field kosong yang ketangkep
    assert validate([dict(good[0], body="ini memberikan — Anda")]) == []
    assert validate([dict(good[0], cta="")])[0].endswith("kosong")
    assert validate([dict(good[0], premis="")])[0].endswith("kosong")
    print("selftest OK")


def ask(label, default=""):
    v = input(f"{label}{f' [{default}]' if default else ''}: ").strip()
    return v or default


def main():
    p = argparse.ArgumentParser()
    p.add_argument("--produk")
    p.add_argument("--kategori", default="")
    p.add_argument("--notes", default="")
    p.add_argument("--durasi", default=None,
                   help="paksa semua script sepanjang ini; default ikut premis")
    p.add_argument("--gaya", default="fun")
    p.add_argument("--variasi", type=int, default=3)
    p.add_argument("--selftest", action="store_true")
    p.add_argument("--show-prompt", action="store_true",
                   help="cetak prompt utuh (system+user) lalu berhenti, tanpa manggil API")
    a = p.parse_args()

    if a.selftest:
        return selftest()

    if a.produk:  # sekali-jalan: pakai flag apa adanya
        produk, kategori, gaya = a.produk, a.kategori, a.gaya
        durasi, variasi, notes = a.durasi, a.variasi, a.notes
    else:  # interaktif: tanya semua
        produk = ask("Nama produk")
        if not produk:
            sys.exit("Nama produk wajib.")
        kategori = ask("Kategori", "")
        gaya = ask("Gaya (fun/racun/storytelling/edukatif/formal)", "fun")
        durasi = ask("Durasi, kosongin biar ikut premis", "") or None
        variasi = int(ask("Jumlah variasi (1-10)", "3") or 3)
        notes = ask("Notes (opsional)", "")
    gaya = gaya.lower()
    variasi = max(1, variasi)

    slots = premis_buat(kategori, variasi)
    tone = load_tone_card(gaya)
    if not tone:
        print(f"  [!] tone card '{gaya}' nggak ketemu di tone_cards.md")
    print(f"\nGenerate {len(slots)} script SATU-SATU | model={MODEL} | "
          f"gaya={gaya} (tone {'OK' if tone else 'KOSONG'})")

    if a.show_prompt:
        for m in build_messages(produk, kategori, notes, durasi, gaya, slots[0],
                                [], CTA_GAYA[0]):
            print(f"\n{'#'*60}\n# {m['role'].upper()}\n{'#'*60}\n{m['content']}")
        return

    ctas = (random.sample(CTA_GAYA, len(slots)) if len(slots) <= len(CTA_GAYA)
            else [random.choice(CTA_GAYA) for _ in slots])
    scripts = []
    for i, slot in enumerate(slots, 1):
        print(f"  [{i}/{len(slots)}] {slot[1]} ...", flush=True)
        msgs = build_messages(produk, kategori, notes, durasi, gaya, slot,
                              scripts, ctas[i - 1])
        scripts.append(call_llm(msgs))

    errs = validate(scripts)
    render(scripts)
    if errs:
        print(f"\n[!] {len(errs)} catatan validasi:\n  " + "\n  ".join(errs[:10]))
    else:
        print("\n[OK] semua lolos validasi.")


if __name__ == "__main__":
    main()
