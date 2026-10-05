# Iteration Log — Affili script quality

Skor = jumlah script (dari 8) yang LULUS tiap kriteria. Catatan manual, bukan kode.
Kriteria: NAT=natural | REP=anti-repetisi | HOOK | REV=reveal konkret | KON=konkret
| NOT=notes dipatuhi (n/a = 8) | GAYA

| # | Produk / gaya / notes | NAT | REP | HOOK | REV | KON | NOT | GAYA | Total/56 |
|---|---|---|---|---|---|---|---|---|---|
| 1 | Kaos oversized / fun / fakta | 2 | 1 | 2 | 2 | 2 | 5 | 2 | **16** |
| 2 | Serum niacinamide / racun / kosong | 0 | 0 | 2 | 0 | 0 | n/a | 2 | **12** |
| — | *control: ulang input iter 1* | 4 | 1 | 3 | 2 | 3 | 6 | 4 | **23** |
| 3 | Powerbank / edukatif / persona | 3 | 1 | 3 | 2 | 2 | 0 | 3 | **14** |
| 4 | Keripik pedas / storytelling / persona+fakta | 4 | 2 | 5 | 2 | 5 | 6 | 5 | **29** |
| 5 | Sepatu lari / formal / sapaan | 2 | 0 | 2 | 3 | 4 | 8 | 4 | **23** |
| 6 | Tas ransel / fun / kosong | 3 | 2 | 4 | 2 | 4 | n/a | 4 | **27** |
| 7 | Hijab / racun / marah + persona | 3 | 2 | 5 | 6 | 5 | 1 | 3 | **25** |
| 8 | Kopi sachet / formal / marah (kontradiksi) | 3 | 2 | 5 | 4 | 4 | 3 | 4 | **25** |
| 9 | Balok kayu / storytelling / persona+fakta | 1 | 1 | 3 | 1 | 2 | 5 | 2 | **15** |
| 10 | Blender / edukatif / fakta | — kuota Groq habis, pending | | | | | | | |

Total antar-baris CONFOUNDED (produk & gaya beda tiap iterasi). Sinyal yang dipakai
buat keputusan = delta PER-KRITERIA pada kriteria yang lagi digarap.

---

## Iter 1 — register mati
Kelemahan: nol jeda "...", nol slang, klaim kosong ("nyaman" 6/8, "adem" 4/8),
CTA 6/8 varian "beli sekarang".
Ubah: `playbook.md` BAGIAN 3 — contoh 1 baris diganti contoh SCRIPT UTUH
kaku-vs-hidup + syarat terhitung (min 2 jeda, min 1 kalimat 1-3 kata, min 1
detail inderawi, larang kata sifat penilaian tanpa bukti).
Hipotesis: 70b niru pola yang DILIHAT, bukan yang DIDESKRIPSIKAN.
Hasil: control run NAT 2->4, jeda "..." 0/8 -> 7/8. **DIPERTAHANKAN.**

## Iter 2 — drop palsu
Skor 12 tapi produk pindah ke skincare (gravitasi copy-kecantikan kuat).
Control run pakai input iter 1 = 23 (naik dari 16), jadi bukan regresi.
Pelajaran: jangan rollback dari perbandingan lintas-produk.

## Iter 3 — notes hilang total
Kelemahan: notes "target ibu-ibu bawa anak" **diabaikan 0/8** — semua adegan
malah "temen aku di kantor" / "ke konser".
Ubah: `generate.py` — blok CATATAN dipindah dari atas prompt ke posisi recency
(sebelum evaluasi diri) + dipecah jadi 4 aturan (fakta / persona / sapaan / kosong),
termasuk aturan kontradiksi notes-vs-tone_card.
Hipotesis: notes di posisi atas ketimbun 10 aturan di bawahnya.
Hasil: NOT 0 -> 6 di iter 4. **DIPERTAHANKAN.**

## Iter 4 — reveal ketahuan jadi slot mati
REP masih 2/8: reveal 5/8 mulai "Nih, ini bungkusnya, lihat...".
Ubah: `playbook.md` BAGIAN 2 — definisi reveal ditulis ulang dari "tunjukin
produknya" jadi **AKSI -> AKIBAT**, plus daftar reveal yang GAGAL.
Hipotesis: definisi lama secara harfiah mengundang nunjuk.

## Iter 5 — body membeo hook
Kelemahan baru: body mengulang kalimat hook verbatim di **6/8** script.
Ubah: `playbook.md` BAGIAN 2 — "BODY WAJIB MAJU, HARAM MENGULANG HOOK" +
contoh gagal/benar.
Hasil: echo 6/8 -> 2/8 di iter 6. **DIPERTAHANKAN.**

## Iter 6 — contoh ber-tanda-kutip disalin mentah
Temuan: string contoh di dalam instruksi DICOPY apa adanya. "Tadi pagi di
kantor..." (dari BODY_ANGLES) muncul 3/8; "Pegang nih..." (dari aturan REVEAL)
muncul di iter 1,2,3,5,6.
Ubah: `generate.py` — semua kalimat yang bisa dicopy dibuang dari BODY_ANGLES
dan aturan REVEAL; reveal diganti tuntutan KATA KERJA FISIK + akibatnya.
Hasil: reveal 2/8 -> 8/8 punya aksi fisik di iter 7. **DIPERTAHANKAN.**

## Iter 7 — notes kontradiktif gagal
"marah-marah" + gaya racun: nol script yang marah (NOT 1/8).
Ubah: `generate.py` — notes juga di-echo di PUCUK prompt (primacy), dengan
aturan sikap/emosi = nada dasar kedelapan script.
Hasil: NOT 1 -> 3 di iter 8. Membaik tapi belum beres.

## Iter 8 — aksi fisik tapi salah sasaran
Reveal 8/8 ada verb, tapi verbnya nggak relevan: kopi malah ditimbang &
diremas bungkusnya, padahal yang dijual rasa. Sintaks seragam 8/8.
Ubah: `generate.py` — (a) aksi wajib membuktikan ALASAN ORANG BELI produk itu,
(b) "jangan semua reveal sebunyi", (c) blok CEK SILANG TERAKHIR 4 kolom.

## Iter 9 — REGRESI, di-rollback
Skor 15. Reveal runtuh **8/8 -> 1/8**: kriteria yang barusan diedit.
Diagnosa: instruksi (b) "jangan semua reveal sebunyi" dipenuhi model dengan
cara termurah = membuang kata kerja fisiknya sama sekali. Tekanan anti-keseragaman
dan tuntutan aksi saling makan.
ROLLBACK: (b) dibalik jadi "aksi lebih penting daripada variasi"; item REVEAL di
CEK SILANG diubah dari "bongkar yang seragam" jadi "yang cuma ngeklaim tulis
ulang". Syarat relevansi (a) dan blok CEK SILANG (c) dipertahankan.

---

## Pola akar yang muncul berulang (8 iterasi)
1. **Model memenuhi tiap aturan dengan SATU pola, lalu mengulangnya 8x.** Ini
   sebabnya REP nggak pernah lewat 2/8. Nambah aturan prosa = nambah template
   seragam baru.
2. **Contoh ber-tanda-kutip = teks yang akan dicopy.** Bukan ilustrasi.
3. **Posisi menentukan kepatuhan.** Aturan di pucuk atau di ujung prompt dipatuhi;
   yang ketimbun di tengah diabaikan.
4. **Per-slot (hook type, body angle) = mekanisme paling patuh** di repo ini.
   Aturan global jauh lebih gampang diabaikan daripada tugas per-script.
5. **Dua aturan yang saling tarik = model pilih yang termurah**, biasanya dengan
   membuang yang lebih susah.

---

# FASE 2 — rombak sumbu variasi (setelah dapet contoh emas user)

Perubahan: HOOK_TYPES (retoris) -> PREMIS (situasi + segmen penonton + durasi +
sapaan). 5 contoh emas user jadi few-shot. Playbook dipangkas 10.523 -> 6.203 char.
Larangan ngarang fakta & scarcity palsu ditambah. Rotasi 2 kunci Groq.

## Yang MEMBAIK (2 model, konsisten)
- Isi tiap script beneran beda: acara mendadak / badan kurus / ketiak kuning /
  kulit sensitif. Sebelumnya 8 script jualan hal yang sama.
- Fabrikasi angka HILANG. Nol "10 ribu terjual", nol "92% puas". 8/8 bersih.
- Scarcity palsu HILANG. Nol "stok tinggal 3".

## Yang MEMBURUK — tiga template BARU
- CTA  : 7/8 pola sama persis "Kalau lo [premis], cek keranjang kuning"
- REVEAL: 7/8 "bahan katun combed 24s, harga 79rb, size sampai XXL" (fakta notes
  diborong ke SEMUA script, bukan disebar)
- HOOK : 8/8 pakai arahan akting dalam kurung (sedih)/(kesal)/(gembira)
- Frasa contoh emas kesalin verbatim: "jatuhnya di badan enak" muncul 5x

## TES MODEL: openai/gpt-oss-120b, prompt sama persis
Kalimatnya lebih hidup ("ketiak gue udah kayak pisang kuning"), TAPI ketiga
template di atas SAMA PERSIS, malah lebih seragam (7/7 reveal identik polanya).

KESIMPULAN: keseragaman BUKAN kelemahan model. Naik ke model 120b nggak
memperbaikinya sama sekali. Penyebabnya = minta 8 script dalam SATU panggilan.
Model selalu nyelesain "bikin 8" dengan bikin 1 pola lalu ngulang 8x.
Ini konsisten di 11 iterasi dan 2 model. Perbaikannya harus struktural:
satu script satu panggilan, bukan aturan prompt tambahan.

# FASE 3 — satu script satu panggilan

Arsitektur: batch (8 sekaligus) -> sekuensial. Tiap panggilan dikasih hook/reveal/
cta script sebelumnya apa adanya (nol manipulasi teks) + CTA_GAYA ditugasin
per-slot, mekanisme sama kayak premis.

Hasil, pola dominan yang akhirnya pecah:
- CTA seragam    : 7/8 -> bentuknya beda-beda semua
- Arahan akting  : 8/8 -> 0/8
- Nama produk    : 7/8 -> 0/8
- Frasa contoh   : 5/8 -> 1/8
- Harga kesebut  : 6/8 -> 1/8

Yang masih bocor:
- Teks premis kesalin verbatim ("Aku punya kaos lamanya udah melar dan nguning"
  diambil mentah dari field sasaran di PREMIS)
- Kata Inggris nyelip ("especially"), kata sifat kosong masih lolos ("nyaman")
- "bahannya enak/lembut" jadi repetisi baru 3/8

SISA JURANG UTAMA: reveal masih generik ("bahannya enak") vs contoh emas
("gak ada benang nyembul-nyembul", "sampe rumah kekecilan gak muat di lengan").
Ini BUKAN masalah prompt lagi — modelnya nggak punya info nyata soal produknya.
Input cuma nama produk + harga + size. Perbaikan berikutnya harus dari DATA
produk (foto/deskripsi/review), bukan dari aturan prompt tambahan.

# FASE 4 — data produk: wawancara balik ke user (2026-08-02)

Tiga sumber data dipertimbangkan buat nutup jurang FASE 3. Dua dicoret setelah
dites, bukan setelah dikira-kira:

- **Foto + vision**: CORET buat sekarang. Groq udah nggak nyediain model vision
  (cek `GET /v1/models`: Llama 4 Scout/Maverick yang ditulis di plan.md udah
  nggak ada, semua sisanya text-only). Butuh provider kedua (Gemini Flash).
- **Link TikTok Shop**: CORET. Dites pakai `groq/compound` (web search bawaan):
  TikTok Shop nggak bisa diakses, dan yang balik dari search itu review generik
  hasil scrape situs lain ("Barangnya bagus, sesuai deskripsi", "adem dan
  nyaman"). Nyuapin itu ke sistem anti-halusinasi = kontraproduktif.
- **User yang megang barangnya**: DIPAKAI. Nol dependensi, nol provider baru,
  dan `pertanyaan_klarifikasi` dari TAHAP 1 udah ngitung persis apa yang kurang
  — cuma selama ini dibuang (cuma dipajang setelah generate sebagai tips).

Ubah:
1. `analyze.ts` — aturan penyusunan pertanyaan ditulis ulang. Dulu ngisi formulir
   ("Harganya berapa?"), sekarang wajib nanya yang KEINDERA dan yang cuma
   pemegang barang yang tau (jahitan, bau, tekstur, apa yang bikin ragu, siapa
   yang JANGAN beli). Contoh few-shot-nya ikut diganti.
2. `analyze.ts` — `groundingBlock(p, jawaban)`: jawaban masuk blok sendiri
   "JAWABAN LANGSUNG DARI PENJUALNYA", nggak dilebur ke daftar atribut (dilebur
   dia balik jadi kata sifat).
3. Alur app: wawancara pindah ke SEBELUM generate, bukan tips setelahnya.
   analyze -> tampilkan 2-4 pertanyaan -> jawaban -> generate. Ada tombol Lewati.

Hasil (`npm run lab:wawancara`, A/B paham yang sama, cuma jawaban di-on/off):
| kasus | detail jawaban yang nyangkut TANPA | PAKAI |
|---|---|---|
| kaos oversized (notes sedang) | 4 | 5 |
| serum muka (notes kosong) | 3 | 8 |

Yang lebih penting dari angkanya, bentuk reveal-nya pindah kelas:
- TANPA : "bahannya enak dipake", "gue coba sendiri... pas dipake, keliatan oke juga"
- PAKAI : "Label di dalemnya sih agak gatel, jadi aku gunting", "sampe aku
  ngerasa mukaku nggak seret pas bangun tidur"

Regresi yang muncul di run pertama & langsung ditambal (pola nomor 1 & lama):
- Jawaban DIBORONG semua ke tiap script -> reveal jadi daftar, 2 script identik.
  Tambal: "pakai TEPAT SATU jawaban, yang udah kepake ambil yang lain".
- Jawaban disalin verbatim dari form. Tambal: "tulis ulang jadi MOMEN".
Sisa bocor: di kasus serum, 2 script masih milih jawaban yang sama. Belum
dikejar — pelajaran nomor 1 (nambah aturan prosa = template seragam baru).

Langkah berikut kalau mau lanjut: foto lewat Gemini Flash (butuh API key kedua
+ expo-image-picker), hasilnya masuk sebagai atribut visual ke TAHAP 1.

# FASE 5 — GENERATOR_PROMPT_v3 diadu, KALAH (2026-08-02)

Spek v3 dari user: satu LLM call, CoT di field `analisis_internal` (di-strip),
N variasi sekaligus, tanpa wawancara, `CONTOH_PEMENANG` dikosongin.
Dibangun utuh (`lib/promptV3.ts`, `generateV3()`) lalu diadu, bukan diasumsikan:
`npm run lab:v3`. Metrik: seragam (Jaccard antar variasi) / halu / robot.

| kasus | varian | seragam | halu | robot |
|---|---|---|---|---|
| kaos  | v3 (contoh kosong) | 0.270 | 0 | 2 |
| kaos  | v3 + contoh_emas   | 0.313 | 0 | 5 |
| kaos  | pipeline sekarang  | **0.079** | 0 | **1** |
| serum | v3 (contoh kosong) | 0.133 | **1** | 4 |
| serum | v3 + contoh_emas   | 0.158 | **1** | 2 |
| serum | pipeline sekarang  | **0.052** | **0** | **1** |

Kalah di tiga metrik, di dua kasus. Yang lebih penting dari angkanya:

1. **Variasi jadi ember fitur.** v3 milih angle sendiri: "Kenyamanan"/"Gaya"/
   "Harga" — tiga cara ngomongin barang yang sama. Pipeline lama: "Salah Beli
   Online"/"Beliin Orang"/"Turun Dari Brand Mahal" — tiga ORANG beda.
   Ini pengulangan temuan FASE 3, sekarang dengan CoT dan tetep kejadian.
2. **CoT nggak nahan halusinasi.** Kasus serum (notes kosong): "membantu
   mengurangi noda hitam", "bikin kulit gue glowing". Blok ANTI-HALU berupa
   PROSA kalah sama dorongan "kamu SELALU jualan". TAHAP 1 menang di sini karena
   dia ngasih DAFTAR atribut yang haram disebut, bukan kalimat larangan.
   -> Pelajaran baru: grounding harus berupa data terhitung, bukan paragraf.
3. **contoh_emas MALAH MERUSAK di v3** (seragam 0.270->0.313, robot 2->5),
   padahal nolong di pipeline lama. Sebabnya pelajaran nomor 2: kalau semua
   variasi lahir dari SATU panggilan, semuanya nyalin dari sumber yang sama.
   Few-shot cuma aman kalau tiap script punya panggilan sendiri.

Bug nyata yang ketemu: skema bersarang v3 bikin Groq balik 400 "Failed to
generate JSON" (kasus serum). Ditambal retry di `generateV3`.

## Keputusan: ide v3 diambil, arsitekturnya nggak

v3 tetap ada & bisa dijalanin (`generateV3`, `npm run lab:v3`) tapi BUKAN jalur
produksi. Yang dipindah ke pipeline per-slot cuma yang beneran nambah sinyal:

1. `playbook.md` — bagian "POSISI KAMU: AFILIATOR, BUKAN QUALITY CONTROL".
   Kontradiksi FASE 4-vs-v3 diputus user: **cela boleh disebut, wajib dibalik
   jadi puas** ("awalnya ragu karena X... eh dipake malah Y"). Yang haram itu
   nyebut cela terus ditinggal jadi vonis.
2. `playbook.md` — "SATU BENANG CERITA" (hook/reveal/CTA nggak boleh lompat
   masalah).
3. `prompt.ts` — `KATEGORI_DEF` disuntik ke baris KATEGORI. Ini satu-satunya
   bagian v3 yang nambah sinyal yang belum ada di mana pun.
TIDAK diambil: CONTRAST kaku-vs-hidup, daftar kata robot, "kamu SELALU jualan"
— tiga-tiganya udah ada di playbook, nambahin cuma nurunin bobot aturan lain.

Efek di `lab:v3`, kasus kaos: pipeline 0.079 -> 0.111 seragam. ITU NOISE, bukan
regresi — arm v3 di run yang sama juga geser 0.270 -> 0.312 tanpa ganti kode.
Temperature 1.0, n=1. Jangan ambil keputusan dari delta sekecil ini.

Efek yang KEUKUR, di `lab:wawancara` (detail jawaban yang nyangkut):
kaos 5 -> 14, serum 8 -> 17. Dan bentuk "keberatan yang kealahan" muncul beneran:
"Awalnya gue ragu karena baunya kaya alkohol tipis, tapi setelah dipakai 2
minggu, mukaku jadi gak seret pas bangun tidur."
Sisa bocor: "Gue merasa percaya diri lagi" — register robot masih lolos sesekali.

# FASE 6 — empat perbaikan sekaligus, diukur pakai median (2026-08-02)

## 0. Lab-nya dulu yang dibenerin
`lab:v3` sekarang jalan `ULANG=3` per arm dan lapor MEDIAN + rentang min-max
(`LAB_ULANG` buat naikin). Alasannya kejadian nyata di FASE 5: satu arm geser
0.079 -> 0.111 tanpa ganti kode dan hampir dibaca sebagai regresi.
Aturan baru: kalau beda antar-arm lebih kecil dari rentang arm-nya sendiri,
itu noise. Tanpa ini, tiga perbaikan di bawah nggak bisa diklaim.

## 1. Kolam PREMIS: 4 dari 5 kategori ternyata kosong
`PREMIS` isinya 6 'umum' + 10 'fashion'. Skincare/F&B/Gadget/Home NOL — jadi
tiap generate non-fashion cuma muter di 6 premis yang sama, dan `variasi: 5`
nyaris ngabisin kolamnya. Kebukti di log FASE 4 & 5: serum SELALU dapet
"Beliin Orang"/"Salah Beli Online"/"Turun Dari Brand Mahal" di tiap run.
Ditambah 10 premis per kategori (total 56). Selftest lama justru meng-encode
kekurangan ini (`premisBuat('Gadget',99).length === 6`) — ikut diperbaiki, plus
cek baru: tiap kategori di options.ts wajib punya >= 14 premis & nama unik.

## 2. Register robot: dari steering jadi retry (bukan gerbang)
`kataRobot()` di prompt.ts. Kalau draft kena, model dikasih tau KATA MANA yang
kena lalu disuruh tulis ulang, sekali. Percobaan kedua nggak nolak apa-apa —
keputusan lama "larangan kata = steering, bukan gerbang" tetap utuh, yang
berubah cuma modelnya sekarang dikasih umpan balik. Gaya formal & edukatif
dilonggarkan, sama kayak playbook. Nol call tambahan di kasus normal.

## 3. `KATEGORI_DEF` (dari FASE 5) kepasang di baris KATEGORI.

## Hasil (median 3 run, `npm run lab:v3`)
| kasus | arm | seragam (min-max) | halu | robot |
|---|---|---|---|---|
| kaos  | v3                | 0.252 (0.188-0.315) | 0 | 3 |
| kaos  | v3 + contoh_emas  | 0.270 (0.204-0.365) | 0 | 5 |
| kaos  | **pipeline**      | **0.097** (0.000-0.100) | 0 | **0** |
| serum | v3                | 0.166 (0.148-0.245) | 2 | 1 |
| serum | v3 + contoh_emas  | 0.223 (0.119-0.238) | 0 | 4 |
| serum | **pipeline**      | **0.087** (0.084-0.142) | 0 | **0** |

robot 2 -> 0 di dua kasus (efek nomor 2). Jarak antar-arm sekarang jauh lebih
besar dari rentang masing-masing arm, jadi keunggulan pipeline per-slot itu
SINYAL, bukan noise — klaim yang di FASE 5 belum bisa dibikin.
Serum akhirnya kepilih premis skincare beneran ("Takut Breakout", "Bangun Tidur
Muka Kusut", "Kemakan Endorse Terus Nyesel").

## UI
`plan.md` 3.1 minta auto-scroll ke hasil, nggak pernah kepasang. Sekarang layar
nge-scroll ke kartu wawancara pas pertanyaan muncul, dan ke hasil pas script
jadi. Posisinya DIUKUR (dua onLayout dijumlah), bukan dihitung dari tinggi
banner — biar nggak meleset kalau header atau jumlah field berubah.

## Sisa yang belum dikejar
- `contoh_emas.md` masih 5 script dan kelimanya kaos. Ini pengungkit terbesar
  yang tersisa, tapi butuh kurasi user — definisinya "script yang user sendiri
  nilai bagus", nggak bisa dikarang.
- CTA_GAYA "peringatan halus: siapa yang JANGAN beli" kadang mendarat jadi
  ngelarang beneran ("jangan coba ini dulu deh") tanpa dibalik.
- Foto/vision (butuh Gemini key + expo-image-picker).
