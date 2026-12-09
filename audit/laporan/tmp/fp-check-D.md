# fp-check batch D: form tester, web, dependensi, hasil scanner

Tanggal 2026-12-09, branch `audit/ui-ux`. Skill: Trail of Bits `fp-check` 1.0.5 (SKILL.md + 6 file references dibaca penuh). Kode app tidak diubah sama sekali. Tidak ada panggilan OpenAI, dan tidak ada request ke Supabase, affili.id atau Vercel live. Satu-satunya akses jaringan: `npm pack nodemailer@6.10.1` ke scratch, plus `gh api` read-only untuk setelan Actions repo.

PoC lokal ada di `/private/tmp/claude-501/s/425039439954/scratchpad/fpcheck-D/poc/`:
- `poc-addr.js`: tes POLA_EMAIL terhadap addressparser + MailComposer nodemailer 6.10.1. Pakai streamTransport, jadi tidak ada SMTP sama sekali.
- `poc-race.js`: simulasi logika cek-lalu-insert `daftar-tester`, dengan DB palsu yang dikasih latensi.

## Ringkasan vonis

| # | Klaim | Vonis | Tingkat |
|---|---|---|---|
| D1 | L7/SE-13a: token admin dibandingkan pakai `!==` (tidak constant-time) | FALSE POSITIVE | (Info, hardening) |
| D2 | SE-13b: token admin tanpa panjang minimum dan tanpa batas percobaan | FALSE POSITIVE | (Info, hardening) |
| D3 | SE-13c: `error` di count per-IP diabaikan, jadi cek lolos | FALSE POSITIVE | (Info) |
| D4 | L3/SE-13d: batas per-IP/harian bisa diakali, server kirim email dari info@affili.id melewati batas, dan form tester bisa dimatikan | **TRUE POSITIVE** (mekanismenya race + kuota bersama. XFF palsu tidak diperlukan) | **Sedang** |
| D5 | Web: XSS lewat DOM sink di `web/app.js` / inline script di halaman legal | FALSE POSITIVE | - |
| D6 | Web: tidak ada CSP/HSTS/X-Frame-Options di `web/vercel.json` | FALSE POSITIVE | (Info, hardening) |
| D7 | SC-1: nodemailer@6.10.1 kena 22 advisory | FALSE POSITIVE (tidak ada yang terjangkau) | (Rendah, hygiene upgrade) |
| D8 | SC-2: tidak ada deno.lock, versi `npm:` mengambang | FALSE POSITIVE sebagai vuln | (Rendah, hardening) |
| D9 | SC-3/L8: 6 advisory transitif di lockfile mobile | FALSE POSITIVE (tidak masuk bundle iOS) | - |
| D10 | SC-4: @expo/ngrok basi + uuid@3.4.0 | FALSE POSITIVE | - |
| D11 | Semgrep 13x `generic-one-liners` | FALSE POSITIVE | - |
| D12 | Semgrep bash `eval` di `mobile/scripts/setup-mac.sh:23` | FALSE POSITIVE | - |
| D13 | Semgrep 3x tag action mutable `.github/workflows/render-video.yml:20,21,38` | FALSE POSITIVE | (Info, pin SHA) |
| D14 | CodeQL 30x `audit/using-eval` + `audit/code-injection` (setTimeout/setInterval) | FALSE POSITIVE | - |
| D15 | CodeQL `js/reflected-xss` `audit/tools/devserver.js:7` | FALSE POSITIVE (ada catatan Info: server listen di semua interface) | - |
| D16 | CodeQL `js/remote-property-injection` `mobile/scripts/loadenv.js:12` | FALSE POSITIVE | - |
| D17 | CodeQL `js/user-controlled-bypass` `mobile/lib/labCek.ts:21` | FALSE POSITIVE | - |
| D18 | CodeQL `js/log-injection` `mobile/lib/labCek.ts:35`, `promptLab.ts:140` | FALSE POSITIVE | - |
| D19 | Cek ulang bantahan insecure-defaults yang bergantung pada "anonymous sign-in off by default" | 1 bantahan **BERBALIK** (`llm/index.ts:134` jadi TP, duplikat SE-1/L1). Sisanya tetap berlaku | ikut SE-1/L1 (Sedang) |

**Hitungan: 2 TRUE POSITIVE (D4, D19-flip, yang duplikat SE-1), 17 FALSE POSITIVE.**

---

## D4. Batas `daftar-tester` bisa diakali → email dari info@affili.id melewati batas + form tester bisa dimatikan (TRUE POSITIVE, Sedang)

### Step 0
- **Klaim:** batas 5 per IP per 10 menit (dan batas harian) di `supabase/functions/daftar-tester/index.ts:146-157` bisa dilewati. Akibatnya server bisa disuruh mengirim email TestFlight lewat SMTP Hostinger info@affili.id ke alamat sembarang, melebihi batas.
- **Akar masalah menurut klaim awal (L3):** IP diambil dari elemen pertama `x-forwarded-for`, yang mungkin bisa dipalsukan.
- **Akar masalah yang terbukti di kode:**
  1. Pola cek-lalu-tulis yang tidak atomik. `count` per-IP (`:149`) dan `count` harian (`:152-155`) dibaca dulu, baru `upsert` di `:160-164`, tanpa transaksi, lock atau constraint. Request paralel semuanya membaca count lama.
  2. Kuota harian adalah satu ember bersama untuk semua orang (`BATAS_HARIAN` 50, `:22`). Satu penyerang bisa menghabiskannya.
- **Trigger:** POST tanpa autentikasi (verify_jwt mati, `:13`), isinya `{"email":"<alamat-unik>"}`, dikirim paralel atau berulang.
- **Dampak:** (a) email berisi teks tetap (link TestFlight publik) terkirim ke banyak alamat pilihan penyerang dari mailbox utama bisnis. Ini merusak reputasi domain affili.id, berisiko bikin akun SMTP Hostinger disuspend, dan menjadikan Affili "subscription bomb" ke korban. (b) Setelah 50 baris/24 jam, semua pendaftar asli dapat 429 `terlalu-sering`, jadi corong tester mati sampai 24 jam.
- **Threat model:** penyerang anonim dari internet, tidak perlu kredensial. Fungsi ini jalan dengan kunci service-role.
- **Kelas bug:** logic bug (rate-limit bypass) + race condition (TOCTOU) + DoS. Konteks eksekusinya Deno Edge Function: satu isolate menangani banyak request konkuren, dan bisa ada beberapa isolate.
- **Riwayat:** komentar `:19-21` sudah mengakui XFF mungkin bisa dipalsukan, dan `BATAS_HARIAN` ditambahkan sebagai penahan. Penahan itu sendiri bisa kena race.

**Rute: DEEP** (ada race/konkurensi di trigger). Fase 1-4 dikerjakan inline (agen plugin tidak dipakai supaya hemat). Fase 3, 5 dan gate memang wajib dikerjakan langsung.

### Fase 1: Data flow
```
Sumber: body.email (JSON POST publik, untrusted) + header x-forwarded-for (untrusted / tergantung proxy)
Jalur: req.json() :109 → honeypot `situs` :141 (tinggal dikosongkan) → trim/lower + len≤254 + POLA_EMAIL :143-144
      → ip = XFF[0] :146 → sha256 :147
      → SELECT count WHERE ip_hash & dibuat≥now-10m :149 (error diabaikan)   ← CEK 1
      → SELECT count WHERE dibuat≥now-24h :152-156 (error → 500)            ← CEK 2
      → UPSERT ignoreDuplicates onConflict email :160-164                    ← TULIS
      → kirim(email) :172 → nodemailer → SMTP info@affili.id                ← SINK
Titik validasi:
  - honeypot: bot naif saja, gampang dilewati (cukup kosongkan `situs`)
  - POLA_EMAIL: cuma bentuk alamat, domain bebas
  - CEK 1/CEK 2: tidak atomik terhadap TULIS (lihat 2.3)
  - unique index tester_email_unik (0007_tester.sql): satu email per alamat seumur hidup. Penyerang cukup pakai alamat unik
```
- **1.2 Kontrak API:** PostgREST `count: 'exact', head: true` adalah query terpisah. `upsert` adalah request HTTP lain. Di antara keduanya tidak ada transaksi, dan tidak ada constraint DB yang membatasi jumlah baris per hari/IP (0007 cuma punya check panjang + unique email).
- **1.3 Proteksi lingkungan:** Supabase Edge Functions tidak punya rate limit per-IP bawaan untuk invokasi function yang bisa dikonfigurasi di repo. Tidak ada CAPTCHA/Turnstile di `web/app.js` maupun di function. Hostinger punya batas kirim per jam/hari. Itu membatasi volume, tapi justru jadi korban (kuota mailbox habis, akun bisa diblok). Jadi itu bukan proteksi.
- **1.4 Referensi silang:** pola yang sama di `llm` (`pakai_ai` di 0005) sudah atomik di dalam RPC SQL. Jadi pola yang benar sudah ada di repo, hanya tidak dipakai di sini.

### Fase 2: Exploitability
- **2.1 Kontrol penyerang:** penuh atas `email` (alamat apa saja yang lolos POLA, termasuk alamat korban), jumlah request dan konkurensinya. XFF: kontrol **belum terverifikasi** (tergantung gateway Supabase). Untuk eksploit ini XFF tidak diperlukan.
- **2.2 Batas matematis:**
  - Skenario serial, 1 IP, tanpa XFF: tiap jendela 10 menit maksimal 5 → 50/24 jam tercapai dalam 10 jendela = **100 menit**. Setelah itu `harian ≥ 50` → semua orang 429 sampai baris tertua lewat 24 jam. Jadi kuota bersama habis dengan pasti, tidak perlu race.
  - Skenario paralel: misalkan K request tiba dalam jendela Δ, dan Δ < latensi(CEK1 + CEK2 + TULIS). Semua K membaca `count = c0 < 5` dan `harian = h0 < 50` → semua K lolos → K baris di-insert → K email terkirim. Satu-satunya batas atas: K ≤ konkurensi yang diterima platform per burst, dan K ≤ batas SMTP Hostinger. Tidak ada batas di kode.
- **2.3 Kelayakan race:** Deno.serve menangani request secara konkuren di satu isolate (handler `async`, tiap `await` ke PostgREST melepas event loop), dan platform bisa men-scale ke beberapa isolate. Jendela race = 3 round-trip PostgREST (puluhan ms), dan penyerang bisa melebarkannya dengan mengirim burst besar. Race ini **mungkin terjadi**. Besarnya K di produksi belum diukur (butuh tembakan live, dan itu dilarang).
- **2.4 Adversarial:** honeypot dilewati dengan mengosongkan `situs`. Origin/CORS tidak berlaku untuk curl. `sumber` bebas. Alamat unik bisa dibuat tak terbatas (plus-tag atau domain catch-all milik penyerang), atau penyerang pakai daftar alamat korban.

### Fase 3: Dampak
- **3.1 Nyata:** penyalahgunaan sumber daya pengirim (mailbox info@affili.id yang juga kontak support/legal di halaman privasi), risiko blacklist/suspend SMTP, dan pengiriman email tak diminta ke pihak ketiga atas nama Affili. Ditambah DoS corong pendaftaran tester selama ≤24 jam per serangan, dengan biaya serangan sangat murah (≤50 request serial). Tidak ada RCE dan tidak ada data bocor. Isi email tetap, jadi penyerang tidak bisa menyisipkan konten phishing. Karena itu bukan Tinggi.
- **3.2 Kontrol primer vs defense-in-depth:** batas per-IP dan batas harian **adalah** kontrol primer anti-abuse untuk endpoint publik yang memicu email. Tidak ada lapisan lain (CAPTCHA, verifikasi double opt-in, kuota pengiriman per jam). Jadi kegagalannya adalah kegagalan kontrol primer.

### Fase 4: PoC
**Pseudocode + diagram:**
```
[Penyerang, 1 IP]──POST {email: v_i@korban.tld} ×K paralel──▶ daftar-tester
      │                                                     │ CEK1 count(ip)=0 <5   (semua K)
      │                                                     │ CEK2 count(24h)=0 <50 (semua K)
      │                                                     │ UPSERT v_i  → baris baru (semua K, alamat unik)
      ▼                                                     ▼ kirim(v_i) via SMTP info@affili.id
 K email keluar (K ≫ 5, K ≫ 50)            lalu count(24h) ≥ 50 → pendaftar asli dapat 429 sampai 24 jam
```
**Executable (lokal, simulasi, bukan server live):** `poc-race.js` menyalin urutan dan kondisi `:149-165` 1:1 dengan DB in-memory yang diberi latensi.
```
$ node poc-race.js 25 200
A) serial 1 IP, 11 jendela: terkirim=50 (batas harian 50) -> setelah itu semua orang dapat 429
B) 200 paralel, 1 IP, latensi 25ms: terkirim=200 (harusnya <=5 per IP, <=50 per hari)
NEG) 200 serial 1 IP: terkirim=5 (batas per-IP bekerja)
$ node poc-race.js 5 1000
B) 1000 paralel, 1 IP, latensi 5ms: terkirim=1000
```
Simulasi ini kasus ideal (semua baca sebelum tulis pertama). Di produksi angkanya lebih kecil, tapi tetap > batas selama ada request yang tumpang tindih.

**Negative PoC (prasyarat):** kalau request datang serial dari 1 IP (skenario NEG), batas per-IP bekerja (5). Race butuh request yang tumpang tindih dalam jendela 3 round-trip. Skenario A (kuota habis) tidak butuh race sama sekali, cukup 100 menit request serial yang sah-sah saja.

**Perintah verifikasi live untuk user (TIDAK dijalankan, karena memicu email):** pakai alamat milik sendiri dengan plus-tag, dan lakukan di jam sepi:
```bash
URL=https://qposevsoknyggvirytmp.supabase.co/functions/v1/daftar-tester
# (1) cek XFF: dua request, header beda, lalu bandingkan ip_hash di tabel tester (SQL editor)
curl -s $URL -H 'content-type: application/json' -H 'X-Forwarded-For: 1.1.1.1' -d '{"email":"kamu+xff1@gmail.com"}'
curl -s $URL -H 'content-type: application/json' -H 'X-Forwarded-For: 2.2.2.2' -d '{"email":"kamu+xff2@gmail.com"}'
# select email, ip_hash from tester where email like 'kamu+xff%';   -- beda hash = XFF bisa dipalsukan
# (2) cek race: 10 paralel dari 1 IP; >5 baris baru = race terbukti
for i in $(seq 1 10); do curl -s $URL -H 'content-type: application/json' -d "{\"email\":\"kamu+race$i@gmail.com\"}" & done; wait
# bersihkan: delete from tester where email like 'kamu+%';
```

### Fase 5: Devil's advocate (13 pertanyaan)
1. *Penjelasan bukan-vuln?* Form publik memang harus bisa dipakai siapa saja. Tapi batasnya jelas dimaksudkan sebagai kontrol (lihat komentar `:19-21`), dan kontrol itu gagal.
2. *Justifikasi developer?* "Batas harian 50 menahan abuse". Dalam kondisi serial memang benar untuk volume, tapi justru itu yang membuka DoS kuota bersama, dan race menembusnya.
3. *Konteks arsitektur yang hilang?* Mungkin gateway Supabase punya rate limit tersembunyi. Tidak ada di repo dan tidak terdokumentasi di DOSSIER. Itu hanya mengurangi K, tidak menghilangkan skenario A.
4. *Cuma "kelihatan bahaya"?* Tidak. Skenario A murni aritmetika dari konstanta di kode (5/10 menit, 50/24 jam).
5. *Validasi mencegah kondisinya?* Tidak. Tidak ada validasi yang mengikat antara CEK dan TULIS.
6. *Salah asumsi kontrol penyerang?* Email dan jumlah request jelas dikontrol penyerang. XFF tidak diasumsikan.
7. *Bukti matematis?* Skenario A: 10×5 = 50 dalam 100 menit, ketat. Skenario B: kondisi Δ < 3×RTT, layak tapi besarnya belum diukur di live.
8. *Praktis?* A sangat praktis (skrip loop). B praktis (curl paralel).
9. *Defense-in-depth?* Bukan. Ini kontrol primer (lihat 3.2).
10. *Proteksi runtime?* Tidak ada atomisitas di PostgREST antar request. Batas Hostinger hanya plafon volume.
11. *Halusinasi?* Kode `:149-165` dibaca ulang. Urutannya count, count, upsert, kirim. Tidak ada lock.
12. *Menolak karena tampak rumit?* Tidak. Skenario A sederhana.
13. *Mengarang mitigasi?* Dicek: tidak ada CAPTCHA, tidak ada double opt-in (email langsung dikirim di `:172`), tidak ada kuota per jam dari kolom `terkirim`.

**Kesimpulan:** terkonfirmasi. Bagian "XFF palsu" dari klaim asli belum terbukti dan tidak dibutuhkan.

### Gate review
| Gate | Hasil | Bukti |
|---|---|---|
| 1 Proses | PASS | Fase 1-5 terdokumentasi di atas |
| 2 Reachability | PASS | Endpoint publik, verify_jwt mati. Email + timing dikontrol penyerang. Dibuktikan oleh PoC A/B |
| 3 Dampak nyata | PASS (abuse sumber daya + DoS kontrol primer, bukan cuma robustness) | Mailbox bisnis dipakai mengirim ke pihak ketiga. Corong tester mati 24 jam |
| 4 PoC | PASS | Pseudocode + simulasi eksekusi + negative PoC. Perintah live disediakan untuk user |
| 5 Math bounds | PASS | A: 50 dalam 100 menit. B: semua K lolos bila Δ < 3·RTT |
| 6 Lingkungan | PASS | Tidak ada proteksi platform yang terbukti memblokir. Batas SMTP justru korban |

**BUG D4 TRUE POSITIVE. Batas anti-abuse `daftar-tester` tidak atomik dan memakai satu kuota bersama, jadi email dari info@affili.id bisa dipicu melewati batas, dan pendaftaran tester bisa dimatikan sampai 24 jam.**
- **Tingkat:** Sedang. Bukan Tinggi karena isi email tetap dan tidak ada data bocor. Kalau tes live menunjukkan race tidak tembus (K ≤ 5), turunkan ke **Rendah**, karena yang tersisa cuma DoS kuota 24 jam.
- **Lokasi:** `supabase/functions/daftar-tester/index.ts:146-172`, `supabase/migrations/0007_tester.sql`.
- **Skenario:** penyerang menjalankan `for i in 1..200: POST {email:"x$i@korban-list"} &`. Puluhan sampai ratusan email TestFlight keluar dari info@affili.id, Hostinger menahan akun, dan pendaftar asli hari itu dapat "Terlalu banyak percobaan".
- **Perbaikan:**
  1. Pindahkan cek + insert ke satu RPC SQL `security definer`. Isinya `pg_advisory_xact_lock(hashtext('tester'))`, lalu count per ip_hash + count 24 jam, lalu insert. Pola ini sama dengan `pakai_ai` di 0005. Hak eksekusi cuma untuk service_role.
  2. Pasang Cloudflare Turnstile di form (token diverifikasi di function sebelum DB).
  3. Pisahkan batas penyimpanan dari batas pengiriman. Simpan semua pendaftar, tapi kirim email maksimal N per jam (dihitung dari `terkirim`). Sisanya tetap `baru` dan dikirim lewat `kirim-tertunda`. Dengan begitu kuota habis tidak lagi menolak pendaftar asli.
  4. Opsional: double opt-in. Tapi isi email tetap, jadi Turnstile + batas kirim sudah cukup.
  5. Untuk IP, pakai header yang diset platform (setelah tes XFF di atas). Kalau XFF bisa dipalsukan, ambil elemen **terakhir** yang ditambahkan proxy tepercaya, bukan elemen pertama.

---
