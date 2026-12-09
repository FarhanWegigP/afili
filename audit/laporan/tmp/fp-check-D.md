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
## Format bug berikutnya

Semua bug di bawah lewat rute **STANDARD** (klaim jelas, satu komponen, tanpa async di trigger), kecuali yang disebut lain. Untuk grup FP dengan pola identik, verifikasi dilakukan per grup, tapi tiap kelas lokasi tetap dapat gate review sendiri. Devil's advocate ditulis lengkap 13 butir (versi deep, karena diminta). Jawaban singkat "DA1..DA13" mengikuti urutan pertanyaan di `deep-verification.md`.

---

## D1. Token admin `kirim-tertunda` dibandingkan pakai `!==` (L7 / SE-13a): FALSE POSITIVE

**Step 0.** Klaimnya: `dari !== token` di `daftar-tester/index.ts:123` tidak constant-time. Penyerang mengukur waktu respons, menebak token byte per byte, lalu memicu `kirim-tertunda`. Kelas bug: crypto/timing side channel. Threat model: penyerang anonim di internet. Hadiahnya kalau berhasil: memicu pengiriman ke baris `baru`/`gagal` (maks 200), yang memang orang-orang yang mendaftar.

**Fase 1, data flow.** Header `x-admin-token` (untrusted) → `trim()` → `!==` terhadap env `TESTER_ADMIN_TOKEN` (trusted, dari operator). Kalau env kosong, langsung 401 (`!token`).

**Fase 2, exploitability.** Penyerang mengontrol header sepenuhnya. Tapi bocoran waktunya adalah selisih perbandingan string V8 per karakter, sekitar nanodetik. Di depannya ada: TLS, gateway Supabase, cold/warm isolate, `req.json()`, `createClient`, dan `pengirim()` yang membangun transport nodemailer di **setiap** request (`:117`, sebelum cek token). Jitter jaringan + platform di level milidetik, 10^5-10^6 kali lebih besar dari sinyalnya. Batas matematis: untuk membedakan Δ≈1 ns di bawah σ≈1 ms butuh sekitar (σ/Δ)² ≈ 10^12 sampel per byte. Itu tidak layak.

**Fase 3, dampak.** Seandainya pun berhasil, hasilnya cuma mengirim email TestFlight ke pendaftar yang memang minta. Tidak ada data yang bocor (respons hanya `{terkirim,total}`).

**Fase 4, PoC.** Pseudocode: `for pos: for c in charset: t=median(time(POST aksi=kirim-tertunda, token=prefix+c)) → pilih c terbesar`. Executable: dilewati, karena butuh server live. Negative PoC: sinyal 1 ns vs noise ≥1 ms, jadi prasyarat "jitter < sinyal" tidak terpenuhi di jaringan publik.

**Fase 5, DA.** DA1: `!==` adalah idiom umum JS. DA2: dev memilih sederhana untuk endpoint admin. DA3: ada lapisan platform yang menambah noise. DA4: ya, ini pola "kelihatan bahaya". DA5: tidak ada validasi lain, tapi kanal timing-nya tidak bisa dipakai. DA6: header memang dikontrol penyerang. DA7: rasio sinyal/noise sudah dihitung, tidak layak. DA8: tidak praktis. DA9: constant-time compare di sini cuma defense-in-depth. Kontrol primernya kerahasiaan token. DA10: noise jaringan/edge menutup kanalnya. DA11: tidak berhalusinasi, tapi rating-nya dilebih-lebihkan. DA12: sudah dipertimbangkan penyerang yang co-located di region yang sama. Itu tetap butuh miliaran sampel dan tetap mahal. DA13: kode `:121-123` dibaca ulang. Tidak ada rate limit (lihat D2), tapi itu tidak membuat timing layak.

**Gate.** 1 PASS. 2 PASS (header bisa dijangkau). 3 **FAIL** (dampak maksimal cuma kirim ke pendaftar sah). 4 **FAIL** (PoC tidak bisa menunjukkan sinyal). 5 **FAIL** (SNR ≈ 10^-6). 6 **FAIL** (noise jaringan/platform menutup kanal sepenuhnya).

**D1 FALSE POSITIVE.** Timing leak `!==` tidak terukur lewat edge publik, dan hadiahnya pun tidak sensitif. Hardening opsional: bandingkan SHA-256 kedua nilai pakai `timingSafeEqual`.

---

## D2. Token admin tanpa panjang minimum dan tanpa batas percobaan (SE-13b): FALSE POSITIVE

**Step 0.** Klaimnya: `TESTER_ADMIN_TOKEN=a` akan diterima, dan percobaan tidak dibatasi. Jadi brute-force online mungkin. Kelas bug: auth/logic (config cliff).

**Fase 1.** Nilai token berasal dari secret Supabase yang diset operator (trusted). Kode tidak memaksa panjang. Komentar `:11` bilang "acak". Header `trim()`, env tidak di-trim. Akibatnya secret yang berisi newline gagal tertutup (fail-closed), bukan fail-open.

**Fase 2.** Penyerang mengontrol tebakan tanpa batas. Batas matematisnya tergantung entropi token: token acak 32 karakter alfanumerik ≈ 190 bit, mustahil ditebak. Token 1 karakter ≈ 6 bit, langsung ketemu. Nilai di live tidak bisa dicek dari repo. Tidak ada race.

**Fase 3.** Sama dengan D1: dampak maksimalnya mengirim ulang ke ≤200 pendaftar sah (baris `baru`/`gagal`). Tidak ada data dikembalikan. Memang ada sedikit amplifikasi (satu request → sampai 200 email ke alamat yang sudah lolos batas D4), tapi target-targetnya sudah ada di tabel.

**Fase 4.** Pseudocode: `for t in wordlist: POST aksi=kirim-tertunda x-admin-token:t`. Executable: dilewati (live). Negative PoC: dengan token acak ≥128 bit dari panduan `:11`, ruang tebakan > 2^128.

**Fase 5, DA.** DA1: token admin statis adalah pola wajar untuk aksi ops sesekali. DA2: komentar menyuruh token acak. DA3: secret diset operator, tidak terlihat dari repo. DA4: ya, ini kekhawatiran berbasis pola. DA5: entropi yang mencegah, bukan kode. DA6: nilai env bukan kontrol penyerang. DA7: kondisi vuln hanya terjadi kalau operator memilih token lemah. DA8: dengan token acak, tidak praktis. DA9: panjang minimum adalah defense-in-depth. DA10: tidak relevan. DA11: risikonya bersyarat pada salah konfigurasi. DA12: kalau token lemah, eksploitnya mudah, tapi dampaknya tetap rendah (G3). DA13: dicek, tidak ada rate limit di kode. Itu sudah diakui, dan bukan mitigasi yang dikarang.

**Gate.** 1 PASS. 2 PASS. 3 **FAIL** (tidak ada privesc atau info disclosure yang berarti). 4 PASS (pseudocode). 5 **FAIL** (tidak terbukti tokennya lemah). 6 PASS.

**D2 FALSE POSITIVE.** Butuh token lemah dari operator, dan hadiahnya cuma kirim ulang ke pendaftar sah. Hardening: tolak kalau `token.length < 32`, `trim()` kedua sisi, dan pastikan secret live acak (`openssl rand -hex 32`).

---

## D3. `error` di count per-IP diabaikan, jadi cek lolos (SE-13c): FALSE POSITIVE

**Step 0.** Klaimnya: `const { count } = ...` di `:149` tidak memeriksa `error`. Kalau query gagal, `count` jadi null, dianggap 0, dan request lolos. Kelas bug: logic/silent failure (fail-open).

**Fase 1.** Error PostgREST muncul hanya saat DB/PostgREST gangguan, kunci admin salah, atau tabel/kolom hilang. Semua itu di luar kendali penyerang. Input penyerang (email/XFF) masuk ke query sebagai nilai parameter `eq('ip_hash', <hex sha256>)`. Hex 64 karakter selalu valid, jadi tidak bisa memicu error.

**Fase 2.** Kontrol penyerang atas munculnya error: **tidak ada**. Lagi pula kalau DB gangguan, cek harian di `:156` akan ikut error dan request langsung dijawab 500 (fail-closed). Upsert juga akan gagal di `:165`. Bukti matematis: P(error CEK1 ∧ ¬error CEK2 ∧ ¬error UPSERT) hanya mungkin saat gangguan parsial yang transien, dan itu tidak bisa dipicu penyerang.

**Fase 3.** Seandainya terjadi, yang hilang cuma batas per-IP untuk beberapa request. Batas harian tetap jalan. Ini masalah robustness.

**Fase 4.** Pseudocode: `ip_hash query → {error}` → count=null → lolos. Tidak ada input penyerang yang menghasilkan error. Negative PoC: hash selalu `[0-9a-f]{64}`, jadi query selalu valid secara sintaks.

**Fase 5, DA.** DA1: lupa cek error (inkonsisten dengan `:156`). DA2: dev menganggap count jarang gagal. DA3: CEK2 dan UPSERT menahan. DA4: ya, pola "silent failure". DA5: CEK2 fail-closed mencegah dampaknya. DA6: penyerang tidak mengontrol error. DA7: dibuktikan tidak bisa dipicu. DA8: tidak praktis. DA9: CEK1 gagal sementara CEK2 utuh. DA10: tidak relevan. DA11: ini real sebagai kualitas kode, bukan vuln. DA12: dicek apakah body/XFF aneh (panjang, unicode) bisa bikin query error. Tidak bisa, karena di-hash dulu. DA13: kode dibaca ulang. `:149` memang tidak destructure `error`, dan `:156` memang cek.

**Gate.** 1 PASS. 2 **FAIL** (penyerang tidak bisa memicu error). 3 **FAIL**. 4 **FAIL**. 5 **FAIL**. 6 PASS.

**D3 FALSE POSITIVE.** Error tidak bisa dipicu penyerang, dan cek harian fail-closed. Perbaiki saja demi konsistensi (`if (errIp) return json({error:'gagal-simpan'},500)`). Perbaikan ini sebaiknya ikut di RPC atomik D4.

---

## D5. Web: XSS lewat DOM sink (`web/app.js`, inline script halaman legal): FALSE POSITIVE

**Step 0.** Klaimnya: data yang bisa dikontrol penyerang (respons server, URL, storage) masuk ke sink HTML di situs statis affili.id. Kelas bug: injection/XSS.

**Fase 1.** `grep innerHTML|outerHTML|insertAdjacentHTML|document.write|location.hash|eval(` di `web/` hasilnya **0**. Daftar sink yang ada:
- `status.textContent = ...` (`app.js:77,84,93`): teks, bukan HTML.
- `PESAN[d.error] || '...'` (`:102`): `d` berasal dari respons `daftar-tester` di URL hardcoded HTTPS (`:66`). Kalaupun `d.error='__proto__'`, hasilnya cuma `textContent="[object Object]"`.
- Inline script di `bantuan.html:19-33` (dan dua halaman legal lain): `new URL(url).pathname` → `indexOf` ke array tetap, lalu `sessionStorage` 'arah' → `dataset.arah`. Ini atribut data, bukan HTML. sessionStorage cuma bisa ditulis dari origin yang sama.
- Satu-satunya script eksternal hanyalah link gambar badge `tools.applemarketingtools.com` (img, bukan script). Tidak ada script pihak ketiga.

**Fase 2.** Penyerang tidak mengontrol respons server (TLS + URL tetap). Isi `sessionStorage` cuma bisa diubah kalau sudah ada XSS di origin yang sama (sirkular).

**Fase 3.** Tidak ada sink HTML, jadi tidak ada dampak. Situs juga tanpa sesi/login, jadi tidak ada yang bisa dicuri.

**Fase 4.** Pseudocode: `?x=<img onerror>` → tidak dibaca oleh kode mana pun. Respons palsu `{error:"<img src=x onerror=alert(1)>"}` → `PESAN[...]` undefined → string default. Kalaupun string itu dipakai, masuknya lewat textContent. Executable: tidak perlu, karena sink-nya tidak ada. Negative PoC: grep sink = 0.

**Fase 5, DA.** DA1: situs statis tanpa templating klien. DA2: dev sengaja pakai textContent. DA3: tidak ada framework yang menyuntik HTML. DA4: ini klaim berbasis kategori ("web form = XSS"). DA5: textContent memang mencegah eksekusi. DA6: respons server bukan kontrol penyerang. DA7: n/a. DA8: tidak. DA9: n/a. DA10: browser memperlakukan textContent sebagai teks. DA11: kalau dilaporkan, itu halusinasi. DA12: dicek juga `form.dataset.sumber`, yang berasal dari HTML statis. DA13: grep diulang, 0 sink.

**Gate.** 1 PASS. 2 **FAIL**. 3 **FAIL**. 4 **FAIL**. 5 n/a (PASS trivially). 6 PASS.

**D5 FALSE POSITIVE.** Tidak ada sink HTML di `web/`. Semua output lewat `textContent`/`dataset`.

---

## D6. Web: tidak ada CSP/HSTS/X-Frame-Options (`web/vercel.json`): FALSE POSITIVE

**Step 0.** Klaimnya: header keamanan kurang, jadi situs rentan clickjacking/XSS/downgrade. Kelas bug: konfigurasi (defense-in-depth).

**Fase 1.** `vercel.json:9-16` sudah memasang `X-Content-Type-Options: nosniff`, `Referrer-Policy` dan `Permissions-Policy`. CSP, XFO/frame-ancestors dan HSTS tidak ada di repo. HSTS pada domain Vercel biasanya disuntik platform, tapi **tidak dicek live** (dilarang).

**Fase 2.** Clickjacking: situs tidak punya aksi berstatus (tanpa login). Satu-satunya aksi adalah submit email yang diketik korban sendiri, dan penyerang yang membingkai halaman tidak bisa mengisi input lintas-origin. CSP: tidak ada XSS untuk dimitigasi (D5). HSTS: tanpa kredensial di situs, MITM cuma bisa mengubah halaman pemasaran. Itu kerugian integritas, dan sebagian besar sudah ditutup Vercel.

**Fase 3.** Ini defense-in-depth. Tidak ada kontrol primer yang gagal.

**Fase 4.** Pseudocode: `<iframe src=affili.id>` + overlay → korban mendaftar email-nya sendiri (tidak ada untungnya). Negative PoC: tidak ada state, jadi tidak ada CSRF/clickjack yang bermakna.

**Fase 5, DA.** DA1: situs statis memang sering tanpa CSP. DA2: belum diprioritaskan. DA3: Vercel menambah HSTS/HTTPS redirect. DA4: ya, ini temuan checklist. DA5: n/a. DA6: n/a. DA7: n/a. DA8: tidak. DA9: ya, ini defense-in-depth. DA10: HTTPS redirect di platform. DA11: bukan vuln. DA12: dipertimbangkan kemungkinan suatu hari ada form login di affili.id. Itu belum ada. DA13: `vercel.json` dibaca ulang.

**Gate.** 1 PASS. 2 **FAIL**. 3 **FAIL**. 4 **FAIL**. 5 PASS. 6 PASS.

**D6 FALSE POSITIVE (Info).** Hardening murah: tambahkan `Content-Security-Policy: default-src 'self'; img-src 'self' https://tools.applemarketingtools.com data:; connect-src https://qposevsoknyggvirytmp.supabase.co; frame-ancestors 'none'; base-uri 'self'; form-action 'self'`. Catatan: inline script 3 halaman legal + `index.html:27` butuh hash (`'sha256-...'`) atau dipindah ke file. Tambahkan juga `Strict-Transport-Security: max-age=63072000; includeSubDomains`.

---
## D7. SC-1: nodemailer@6.10.1 kena 22 advisory: FALSE POSITIVE (per kelas, tidak terjangkau)

**Step 0.** Klaimnya: dependensi server `npm:nodemailer@6` (resolve ke 6.10.1) membawa 22 advisory (5 HIGH), sehingga Edge Function `daftar-tester` rentan. Kelas bug: campuran. Ada injection (addressparser/header/SMTP), DoS (kuadratik/rekursi), SSRF/file-read (`raw`/`resolveContent`/`jsonTransport`), dan TLS/kredensial (OAuth2, DNS cache). Threat model: penyerang anonim yang hanya mengontrol `body.email`.

**Fase 1, data flow.** Input penyerang ke nodemailer **cuma** `to: ke` (`:96`), setelah `trim().toLowerCase()`, `length ≤ 254` dan `POLA_EMAIL` (`:143-144`). Field lain semuanya konstanta/env: `from`, `replyTo`, `subject`, `text`, `html` (link dari env), dan opsi transport `{host,port,secure,auth}` (`:93`). Jalur admin `kirim-tertunda` juga cuma meneruskan `r.email`, yang sebelumnya sudah lolos filter yang sama saat insert. Constraint DB juga memaksa lowercase + panjang 5-254.

**Fase 1.2, kontrak API.** Ini dicek langsung di source 6.10.1 yang diunduh (`lib/addressparser/index.js:160-172`). Operator tokenizer = `" ( < , : ;`, dan **semuanya** termasuk kelas karakter yang ditolak POLA. Karakter kontrol <0x21 (selain spasi/tab) dibuang tokenizer.

**Fase 2, per kelas advisory:**

| Kelas | GHSA | Prasyarat | Terjangkau? |
|---|---|---|---|
| Kebingungan penerima addressparser (kutip, komentar, angle-addr, grup, `;`, nested) | 85x2, 8c8m, m943, cc9r, g73g, mm7p, rcmh, 8vvx | Butuh `"` `(` `<` `:` `;` `,`, atau array terstruktur | **Tidak.** Semua karakter operator ditolak POLA. `to` berupa string tunggal |
| DoS kuadratik addressparser | 2x7j, v53p | Input panjang dengan pola tertentu | **Tidak berarti.** Input ≤254 char. Diukur: 1000× parse 252 char = 8.6 ms total (≈9 µs/parse) |
| Bypass allow-list IDN/punycode | wmmp | Kode memakai allow-list domain | **Tidak.** Tidak ada allow-list. Domain bebas memang by design |
| Injeksi header `List-*` | 268h | Opsi `list` | Tidak dipakai |
| Injeksi SMTP `envelope.size` / `name` (EHLO) | c7w3, vvjj | Opsi `envelope`/`name` dari input | Tidak dipakai |
| `raw`/`resolveContent`/`jsonTransport` file-read/SSRF | p6gq, 8m3c, wqvq | Opsi tersebut | Tidak dipakai |
| DKIM unfolding | 39m8 | Opsi `dkim` | Tidak dipakai |
| OAuth2 TLS | r7g4 | `auth.type=OAuth2` | Tidak. Pakai user/pass |
| DNS cache servername lintas transport | 6vj9 | ≥2 transport ke host berbeda di proses yang sama | Tidak. Satu host dari env |
| Parse balasan SMTP / regex AUTH kuadratik | 4g23, 4ffr | Server SMTP jahat atau MITM | Penyerang perlu mengendalikan smtp.hostinger.com atau MITM. Dengan port 465 (`secure: true`, sertifikat divalidasi default) MITM tertutup. Dampaknya pun cuma DoS isolate sendiri |

**Fase 2.2, bukti.** Untuk semua x yang lolos POLA (`[^\s@<>()[\]\\,;:"]+@...`): x tidak mengandung operator tokenizer → tokenizer menghasilkan tepat satu token teks → addressparser mengembalikan tepat satu alamat. Tidak ada jalur ke >1 penerima atau ke domain lain. Fuzz lokal mengonfirmasi ini (lihat PoC).

**Fase 3.** Tidak ada dampak yang terjangkau. Sisanya hygiene: major version ketinggalan 4 versi, sehingga perubahan kode email di masa depan (misal menambah `name`, `list`, `cc` dari input) bisa langsung membuka advisory lama.

**Fase 4, PoC (dijalankan lokal, `poc-addr.js`, tanpa SMTP):**
```
== payload advisory vs POLA_EMAIL
DITOLAK  "\"a@evil.com>\"@victim.com"      (85x2)
DITOLAK  "a@evil.com(b@victim.com)"         (cc9r/g73g)
DITOLAK  "x@victim.com (a(b)c@evil.com)"    (8c8m)
DITOLAK  "\"x;y\"@victim.com, a@evil.com"   (m943)
DITOLAK  a@victim.com,b@evil.com / ;b@evil.com / grup / CRLF Bcc / U+2028 / angle-addr
== fuzz: 196497 alamat lolos POLA diuji (semua karakter BMP di local-part, domain, posisi awal)
   anomali 1 → dicek ulang: U+007F, artefak oracle (saya strip 0x7f di pembanding, nodemailer tidak). Jumlah penerima tetap 1, domain sama → 0 anomali nyata
1000x parse 252 char: 8.6 ms
envelope {"to":["o'brien+x@evil.example"]} | header To: o'brien+x@evil.example
envelope {"to":["ab@x.com"]}                  (karakter kontrol \x01 dibuang, domain sama)
envelope {"to":["тест@xn--e1afmkfd.xn--p1ai"]} (IDN → punycode, satu penerima)
```
Negative PoC: advisory hanya terpicu kalau kode suatu hari memasukkan input user ke `name`/`list`/`raw`/`cc` atau melonggarkan POLA.

**Fase 5, DA.** DA1: advisory dihitung per paket, bukan per pemakaian. DA2: dev memilih `@6` karena familiar. DA3: POLA ditambahkan setelah QA 2026-12-06 justru untuk menolak `<`. DA4: ya, angka "22 advisory" membuatnya terlihat seram. DA5: POLA memang menutup semua operator, dan ini terbukti via fuzz. DA6: hanya `to` yang dikontrol penyerang. DA7: argumen tokenizer + fuzz BMP penuh. DA8: tidak praktis. DA9: POLA adalah kontrol primer, dan dia utuh. DA10: TLS 465 menutup kelas MITM. DA11: tidak ada halusinasi. DA12: dicek juga char non-BMP (surrogate). Karakter seperti itu masuk kelas yang diizinkan POLA, tapi bukan operator, jadi tetap satu token (fuzz mencakup surrogate tunggal 0xD800-0xDFFF). DA13: `index.ts:93-96` dibaca ulang, tidak ada opsi lain dari input.

**Gate.** 1 PASS. 2 **FAIL** (tidak ada advisory yang terjangkau dengan input yang dikontrol penyerang). 3 **FAIL**. 4 **FAIL** (PoC menunjukkan payload ditolak). 5 **FAIL** (bukti tokenizer). 6 PASS.

**D7 FALSE POSITIVE.** Ke-22 advisory tidak terjangkau dari form publik. **Catatan sharp-edge (Info, kondisional):** kalau suatu saat `SMTP_PORT` diset 587, `secure:false` + tanpa `requireTLS: true` berarti STARTTLS bisa di-strip oleh MITM. Kredensial info@affili.id bisa terkirim polos, dan GHSA-4g23/4ffr jadi terjangkau. Saran: tambahkan `requireTLS: true` saat port ≠ 465, lalu upgrade ke `npm:nodemailer@^10.1.4` (atau pin persis) dan tes kirim satu email ke diri sendiri.

---

## D8. SC-2: tidak ada `deno.lock`, versi `npm:` mengambang: FALSE POSITIVE sebagai vuln (hardening Rendah)

**Step 0.** Klaimnya: `npm:@supabase/supabase-js@2` (3 function) dan `npm:nodemailer@6` diresolve ulang tiap deploy, jadi versi di server bisa berubah tanpa review. Kalau ada rilis jahat/rusak di garis 2.x/6.x, dia ikut ter-deploy. Kelas bug: supply chain.

**Fase 1.** `find supabase -name 'deno.json*' -o -name deno.lock -o -name import_map.json -o -name config.toml` → **tidak ada**. Import-nya sendiri sudah terkonfirmasi. Function memegang kunci service-role (`kunciAdmin()`), SMTP_PASS dan kunci OpenAI. Jadi kalau dependensi dikompromi, dampaknya maksimal.

**Fase 2.** Penyerang perlu menerbitkan versi jahat `nodemailer 6.x` atau `supabase-js 2.x` ke npm (kompromi maintainer), **dan** operator harus men-deploy ulang. Hari ini tidak ada jalur yang dikontrol penyerang. Kedua paket publish dengan provenance (laporan SC). Race: tidak ada.

**Fase 3.** Hipotetis. Itu kontrol defense-in-depth (reproducibility), bukan kontrol primer yang gagal.

**Fase 4.** Pseudocode: `npm publish nodemailer@6.10.2 (jahat)` → `supabase functions deploy daftar-tester` → isolate memuat 6.10.2 → `Deno.env.get('SUPABASE_SECRET_KEYS')` dieksfiltrasi. Negative PoC: tanpa kompromi upstream, tidak ada yang terjadi. Executable: tidak relevan.

**Fase 5, DA.** DA1: ini pola umum Supabase function (contoh di dokumentasinya juga begini). DA2: kesederhanaan. DA3: provenance npm. DA4: ya. DA5: n/a. DA6: penyerang tidak punya kontrol hari ini. DA7: n/a. DA8: butuh kompromi upstream. DA9: ya, ini defense-in-depth. DA10: n/a. DA11: bukan vuln. DA12: dampaknya kalau terjadi memang berat (service-role). Itu alasan untuk tetap melakukan hardening. DA13: dicek, memang tidak ada lock.

**Gate.** 1 PASS. 2 **FAIL**. 3 **FAIL** (hipotetis). 4 **FAIL**. 5 n/a. 6 PASS.

**D8 FALSE POSITIVE.** Ini hardening yang dianjurkan (Rendah): pin versi persis (`npm:nodemailer@10.1.4`, `npm:@supabase/supabase-js@2.120.0`), commit `supabase/functions/deno.json` + `deno.lock` (`deno cache --lock=deno.lock --lock-write ...`), dan review tiap bump.

---

## D9. SC-3 / L8: 6 advisory transitif di `mobile/package-lock.json`: FALSE POSITIVE

**Step 0.** Klaimnya: `cross-spawn`, `minimatch`, `shell-quote`, `terser`, `ws` dan `uuid` yang rentan ikut ke app iOS. Kelas bug: supply chain / komponen rentan.

**Fase 1.** Metro hanya membundel modul yang dijangkau dari entry app. Hasil cek statis:
- `grep` require modul-modul itu di `react-native/Libraries`, `react-native/index.js`, `expo/src|build` → **0**.
- Satu-satunya jalur runtime ke `react-devtools-core` ada di `react-native/Libraries/Core/setUpReactDevTools.js:32-38`, dibungkus `if (__DEV__)`. Di build rilis, `__DEV__` = false, sehingga di-constant-fold dan cabangnya terbuang.
- `react-devtools-core` main = `./dist/backend.js`, yang **tidak** me-require `ws`/`shell-quote` (`grep require("...")` → kosong). `ws`/`shell-quote` hanya dipakai sisi Node (standalone/launchEditor).
- `cross-spawn`, `minimatch`, `terser`: jalurnya lewat `@expo/cli`, `@expo/fingerprint` dan metro-minify, yang semuanya alat Node di Mac. `uuid@3.4.0` lewat `@expo/ngrok` (devDependency).
- Bundle iOS hasil build tidak ditemukan di repo/DerivedData. Verifikasi dinamis dilewati karena `expo export` berat (memori: laptop sering hang), dan perintahnya ditulis di bawah.

**Fase 2.** Tidak ada input penyerang ke modul-modul ini di iPhone. Di Mac, input-nya milik developer sendiri.

**Fase 3.** Tidak ada.

**Fase 4.** Negative PoC: kode modul-modul itu tidak ada di bundle rilis. Perintah konfirmasi untuk user (opsional, jalankan saat Mac santai): `cd mobile && npx expo export --platform ios --output-dir /tmp/exp && grep -l "shell-quote\|cross-spawn\|minimatch\|terser\|\"ws\"" -r /tmp/exp` (harapannya kosong).

**Fase 5, DA.** DA1: collector menandai "production" berdasarkan graf dependensi, bukan graf bundle. DA2: n/a. DA3: Metro tree-shake via `__DEV__`. DA4: ya. DA5: n/a. DA6: tidak ada kontrol penyerang. DA7: n/a. DA8: tidak. DA9: n/a. DA10: penghapusan dead-code `__DEV__`. DA11: bukan vuln untuk app. DA12: risiko di Mac dev (misal `ws` DoS pada Metro dev server di LAN) tetap ada tapi kecil, dan di luar cakupan app. DA13: file RN dibaca langsung.

**Gate.** 1 PASS. 2 **FAIL**. 3 **FAIL**. 4 **FAIL**. 5 n/a. 6 **FAIL** (`__DEV__` mengeliminasinya).

**D9 FALSE POSITIVE.** Tidak ada yang ikut ke bundle iOS. Cukup update patch Expo biasa. **Jangan** `npm audit fix --force`.

---

## D10. SC-4: `@expo/ngrok` 4.1.3 basi + `uuid@3.4.0`: FALSE POSITIVE

**Step 0.** Klaimnya: devDependency yang sudah tidak dirawat membawa uuid rentan. Advisory uuid (GHSA-w5hq) soal predictable/insecure RNG di versi lama, dan relevan hanya kalau UUID dipakai sebagai rahasia.

**Fase 1-3.** `mobile/package.json:41` mendaftarkannya di devDependencies. Paket ini hanya dipakai `expo start --tunnel` di Mac. Tidak ada di bundle dan tidak ada input penyerang. ngrok memakai uuid untuk ID sesi tunnel lokal, bukan rahasia.

**Fase 4.** Negative PoC: tidak di-import oleh kode app (grep `mobile` di luar node_modules → 0).

**Fase 5, DA.** DA1-DA11: ini dev tool, tidak ada kontrol penyerang dan tidak ada dampak di app. DA12: dipertimbangkan apakah ngrok basi bisa jadi vektor supply chain saat install. Install script-nya tidak dinilai berbahaya oleh collector, dan tidak ada temuan. DA13: package.json dibaca.

**Gate.** 2 **FAIL**, 3 **FAIL**, 4 **FAIL**, sisanya PASS.

**D10 FALSE POSITIVE.** Opsional: hapus `@expo/ngrok` kalau tidak pernah pakai `--tunnel`.

---
## D11. Semgrep `generic-one-liners` (apiiro malicious-code) ×13: FALSE POSITIVE (verifikasi per grup)

**Step 0.** Klaimnya: baris super panjang adalah tanda kode jahat/obfuscated. Kelas bug: heuristik malicious code.

**Fase 1 (tiap lokasi dicek isinya):**
- Kelas A, data prompt string: `mobile/lib/promptData.ts:3,5,7` dan `supabase/functions/_shared/ai/promptData.ts:4,6,8`. Isinya `export const PLAYBOOK/CONTOH_EMAS/TONE_CARDS = "# Affili Playbook ..."`, yaitu Markdown prompt yang dibangkitkan dan disalin `sync-prompt.mjs`.
- Kelas B, contoh JSON few-shot: `mobile/lib/analyze.ts:87,94` dan `_shared/ai/analyze.ts:88,95`. Isinya `{"kategori":"fashion",...}`.
- Kelas C, JSX/SVG panjang: `video/src/AffiliVideo.tsx:232` (style inline) dan `:341` (path SVG logo Apple).
- Kelas D, generator HTML legal: `audit/tools/legal_gen.py:236`, tuple teks FAQ.

**Fase 2-3.** Tidak satu pun berisi kode yang dieksekusi secara dinamis (tidak ada `eval`, base64-decode, atau fetch). Semuanya data literal yang bisa dibaca manusia. Kelas C hanya berjalan saat render video di CI. Kelas D adalah alat audit lokal.

**Fase 4.** Negative PoC: dekode/eksekusi tidak terjadi. Literal string dipakai sebagai teks prompt/markup.

**Fase 5, DA (berlaku untuk keempat kelas).** DA1: data besar memang ditaruh sebaris. DA2: file hasil generate. DA3: `sync-prompt --cek` menjaga dua salinan tetap identik. DA4: ya, aturan heuristik. DA5-DA10: n/a. DA11: bukan malicious. DA12: dicek apakah ada string yang terlihat seperti payload ter-encode. Tidak ada, semuanya teks Indonesia/JSON. DA13: baris dibaca langsung.

**Gate per kelas (A, B, C, D sama):** 1 PASS, 2 **FAIL**, 3 **FAIL**, 4 **FAIL**, 5 n/a, 6 PASS.

**D11 FALSE POSITIVE.** Ke-13 temuan adalah literal data/markup panjang.

---

## D12. Semgrep bash `eval` di `mobile/scripts/setup-mac.sh:23`: FALSE POSITIVE

**Step 0.** Klaimnya: `eval "$(/opt/homebrew/bin/brew shellenv)"` adalah eksekusi dinamis. Kelas bug: command injection.

**Fase 1-2.** Argumennya adalah output binary di path absolut tetap, yang baru saja dipasang oleh installer resmi Homebrew pada skrip yang dijalankan developer secara manual di Mac-nya sendiri. Tidak ada input penyerang. Ini idiom resmi dari dokumentasi Homebrew. (Hal yang mirip: `curl ... install.sh | bash` di `:21` adalah cara install resmi Homebrew. Itu kepercayaan ke upstream, bukan vuln baru.)

**Fase 3.** Kalau penyerang sudah bisa menulis ke `/opt/homebrew/bin/brew`, dia sudah punya eksekusi kode di Mac itu. Tidak ada peningkatan hak.

**Fase 4.** Negative PoC: tidak ada variabel yang dikontrol pihak luar.

**Fase 5, DA.** DA1: idiom resmi. DA2: dokumentasi Homebrew. DA3: skrip setup lokal sekali jalan. DA4: ya. DA5-DA10: n/a. DA11: bukan vuln. DA12: dicek apakah `$PATH` bisa membajak `brew`. Tidak bisa, karena path-nya absolut. DA13: skrip dibaca.

**Gate.** 2 **FAIL**, 3 **FAIL**, 4 **FAIL**, sisanya PASS.

**D12 FALSE POSITIVE.**

---

## D13. Semgrep `github-actions-mutable-action-tag` di `.github/workflows/render-video.yml:20,21,38`: FALSE POSITIVE

**Step 0.** Klaimnya: `actions/checkout@v4`, `actions/setup-node@v4` dan `actions/upload-artifact@v4` memakai tag yang bisa digeser. Kalau tag itu dikompromi, kode jahat jalan di CI dengan akses ke secret/token. Kelas bug: supply chain CI.

**Fase 1.** Workflow ini tidak mereferensikan `secrets.*`. Pemicunya cuma `push` (paths `video/**`) dan `workflow_dispatch`. Tidak ada `pull_request_target` atau input untrusted. `gh api` (read-only) menunjukkan: repo **PUBLIC**, `default_workflow_permissions: read`, dan jumlah Actions secrets di repo = **0**.

**Fase 2.** Penyerang harus mengompromi organisasi `actions/*` milik GitHub sendiri (first-party). Hari ini tidak ada kontrol penyerang.

**Fase 3.** Seandainya tag dikompromi: token CI-nya read-only atas repo publik, tidak ada secret, dan artefaknya cuma video promo. Dampak paling buruk: artefak video dipalsukan. Itu bisa dideteksi dan tidak menyentuh app atau server.

**Fase 4.** Pseudocode: tag v4 dipindah ke commit jahat → job jalan → `GITHUB_TOKEN` read → tidak ada yang bisa dicuri. Negative PoC: permission read + 0 secret.

**Fase 5, DA.** DA1: tag mayor adalah praktik umum untuk action first-party. DA2: kenyamanan update. DA3: setelan repo yang membatasi token (dicek live via gh). DA4: ya. DA5: n/a. DA6: tidak ada kontrol penyerang. DA7: n/a. DA8: butuh kompromi GitHub. DA9: ya, pin SHA adalah defense-in-depth. DA10: default token read. DA11: bukan vuln. DA12: risiko meningkat kalau nanti ditambah secret (misal token deploy). DA13: YAML dibaca ulang, tidak ada `permissions:` atau `secrets`.

**Gate.** 2 **FAIL**, 3 **FAIL**, 4 **FAIL**, sisanya PASS.

**D13 FALSE POSITIVE (Info).** Kalau suatu hari workflow diberi secret, pin ke SHA dan tambahkan `permissions: contents: read`.

---

## D14. CodeQL `githubsecuritylab/audit/using-eval` + `audit/code-injection` ×30 (15 lokasi × 2 aturan): FALSE POSITIVE

**Step 0.** Klaimnya: `setTimeout`/`setInterval` dianggap mirip `eval` kalau argumen pertamanya string. Kelas bug: code injection.

**Fase 1 (15 lokasi dibaca satu per satu).** Ada dua kelas lokasi.
- **Kelas 1, callback arrow/fungsi literal:** `mobile/App.tsx:267` (`setTimeout(r, 5000)`, `r` = resolver Promise), `App.tsx:357` (`setInterval(() => {...})`), `lib/labV3.ts:80`, `lib/promptLab.ts:99` (`setTimeout(r, ms)`), `lib/llm.ts:39,53`, `lib/sync.ts:100`, `screens/CreateScriptScreen.tsx:286`, `LoginScreen.tsx:201`, `OnboardingScreen.tsx:187`, `RecordScreen.tsx:612,909`, `supabase/functions/llm/index.ts:86`, `web/app.js:114`.
- **Kelas 2, referensi fungsi bernama:** `lib/store.ts:69` `setTimeout(tulisSekarang, PERSIST_MS)`, di mana `tulisSekarang` adalah `function` yang dideklarasikan di `store.ts:46`.

**Fase 2.** Argumen pertama tidak pernah berupa string di 15 lokasi itu. Hermes (iOS), Deno dan browser hanya meng-eval string. Bahkan argumen kedua (durasi) berasal dari konstanta/env build.

**Fase 3-4.** Tidak ada dampak. Negative PoC: tipe argumen = Function di semua lokasi. TypeScript juga akan menolak string di `setTimeout` versi RN/Deno.

**Fase 5, DA (per kelas).** DA1: ini timer biasa. DA4: aturan audit sengaja berisik. DA6: tidak ada input. DA11: halusinasi kalau dilaporkan. DA12: dicek apakah ada `setTimeout(variabel)` yang mungkin berisi string. Satu-satunya variabel adalah `tulisSekarang` (fungsi) dan `r` (resolver). DA13: semua baris dibaca. (DA2, DA3, DA5, DA7-DA10: n/a.)

**Gate per kelas (1 dan 2 sama):** 2 **FAIL**, 3 **FAIL**, 4 **FAIL**, 5 n/a, 6 PASS.

**D14 FALSE POSITIVE.** Semua callback berupa fungsi, tidak ada eval string. `grep "eval(|new Function("` di kode app/server/web → 0.

---

## D15. CodeQL `js/reflected-xss` di `audit/tools/devserver.js:7`: FALSE POSITIVE (+ catatan Info)

**Step 0.** Klaimnya: `/push?<x>` menyimpan string, lalu `/cmd` mengembalikannya tanpa `Content-Type`. Browser bisa men-sniff isinya sebagai HTML, jadi XSS.

**Fase 1-2.** Ini alat dev lokal yang menjadi antrian perintah untuk `App.tsx:357` (dev build, `if (!__DEV__) return`). Penyerang bisa saja membuat korban membuka `http://localhost:8099/push?<script>` lalu `/cmd`. Tapi origin `localhost:8099` tidak punya cookie, sesi atau data, dan respons `/push` sendiri cuma `ok`.

**Fase 3.** XSS di origin kosong tidak punya dampak (tidak ada yang bisa dicuri, tidak ada aksi berstatus).

**Fase 4.** Pseudocode: korban membuka link push lalu link cmd. Script jalan di origin `localhost:8099`, dan tidak bisa membaca apa pun. Negative PoC: tidak ada data di origin itu.

**Fase 5, DA.** DA1: alat debug. DA3: tidak di-deploy. DA4: ya. DA9: n/a. DA11: bukan vuln. DA12: ini dicek dan **ada hal lain**. `listen(8099)` tanpa host berarti bind ke semua interface, jadi orang di LAN yang sama bisa `GET /push?kosong` atau `/push?keluar`, dan Simulator dev build yang sedang polling akan menjalankannya (`devJalan.ts`: `kosong` = hapus semua script lokal di simulator). Itu cuma berlaku selama devserver jalan + dev build aktif. Datanya data uji. DA13: kode dibaca. (DA2, DA5-DA8, DA10: n/a/tidak praktis.)

**Gate.** 2 **FAIL** (untuk XSS: tidak ada target), 3 **FAIL**, 4 **FAIL**, sisanya PASS.

**D15 FALSE POSITIVE.** Info: ganti ke `.listen(8099, '127.0.0.1', ...)` supaya antrian perintah dev tidak bisa diisi dari LAN.

---

## D16. CodeQL `js/remote-property-injection` di `mobile/scripts/loadenv.js:12`: FALSE POSITIVE

**Step 0.** Klaimnya: kunci dari file `.env` dipakai sebagai nama properti `process.env[k]`, jadi rawan prototype pollution.

**Fase 1-2.** Sumbernya adalah `mobile/.env` lokal milik developer (di-gitignore). File itu dibaca skrip lab/test Node di Mac. Penyerang yang bisa menulis `.env` sudah punya akses file lokal. Selain itu `process.env` adalah objek eksotis Node yang mengubah semua nilai jadi string. `process.env['__proto__'] = 'x'` hanya membuat env var bernama `__proto__` dan tidak mencemari `Object.prototype`.

**Fase 3-4.** Tidak ada dampak. Negative PoC (mental, bisa diverifikasi di node): `process.env.__proto__='x'; ({}).polluted === undefined`.

**Fase 5, DA.** DA1: loader env standar. DA4: ya, pola. DA6: `.env` adalah data tepercaya. DA10: semantik `process.env` di Node mencegah pollution. DA11: bukan vuln. DA12: dicek apakah skrip ini ikut ke app. Tidak, ini Node-only. DA13: dibaca. (sisanya n/a.)

**Gate.** 2 **FAIL**, 3 **FAIL**, 4 **FAIL**, 6 **FAIL**, sisanya PASS.

**D16 FALSE POSITIVE.**

---

## D17. CodeQL `js/user-controlled-bypass` di `mobile/lib/labCek.ts:21`: FALSE POSITIVE

**Step 0.** Klaimnya: `process.argv[3] !== 'paksa'` adalah cek keamanan yang bisa dibypass input user.

**Fase 1-3.** Ini "rem tangan" biaya di skrip lab yang dijalankan developer sendiri (`npm run cek`). User dan pemilik kuncinya adalah orang yang sama. Cek ini UX, bukan otorisasi. Skrip juga tidak ikut ke app (cuma `mobile/package.json` scripts). (Skrip ini memanggil OpenAI, jadi **tidak dijalankan** di audit ini.)

**Fase 4.** Negative PoC: tidak ada batas kepercayaan antara pemanggil dan sumber daya.

**Fase 5, DA.** DA1: konfirmasi biaya. DA6: argv berasal dari developer. DA9: bukan kontrol keamanan. DA11: bukan vuln. DA12: dicek apakah bisa dipicu dari CI/otomasi. Tidak ada workflow yang menjalankannya. DA13: dibaca. (sisanya n/a.)

**Gate.** 2 **FAIL**, 3 **FAIL**, 4 **FAIL**, sisanya PASS.

**D17 FALSE POSITIVE.**

---

## D18. CodeQL `js/log-injection` di `mobile/lib/labCek.ts:35` dan `mobile/lib/promptLab.ts:140`: FALSE POSITIVE

**Step 0.** Klaimnya: output OpenAI (remote) di-`console.log` tanpa disanitasi, sehingga log bisa dipalsukan atau terminal bisa kena escape sequence.

**Fase 1-2.** Keduanya skrip lab developer di terminal Mac. Inputnya kasus uji hardcoded (`'Kaos oversized ...'`, array `KASUS`). Output OpenAI-nya hasil `analyzeProduct`, dan `JSON.stringify` di `promptLab.ts:141` meng-escape karakter kontrol. Penyerang tidak mengontrol prompt, dan untuk memengaruhi respons dia harus mengendalikan OpenAI. Log ini tidak dipakai sistem lain (bukan log audit/SIEM).

**Fase 3-4.** Paling buruk: warna terminal developer kacau. Tidak ada dampak keamanan. Negative PoC: tidak ada jalur penyerang ke input.

**Fase 5, DA.** DA1: debug print. DA4: ya. DA6: respons OpenAI bukan kontrol penyerang di sini. DA11: bukan vuln. DA12: lokasi server yang relevan (`supabase/functions/llm/index.ts:178`) berada di batch lain (L4/insecure-defaults). DA13: dibaca. (sisanya n/a.)

**Gate.** 2 **FAIL**, 3 **FAIL**, 4 **FAIL**, sisanya PASS.

**D18 FALSE POSITIVE** (dua lokasi, satu kelas: print di skrip lab).

---

## D19. Cek ulang bantahan insecure-defaults yang bergantung pada "anonymous sign-in off by default"

Fakta: app **memakai** anonymous sign-in. `mobile/lib/llm.ts:94` `signInAnonymously()`, dan `mobile/SUPABASE.md:69` menyatakan "Allow anonymous sign-ins = **on**" wajib. Server membedakan `is_anonymous` di `llm/index.ts:134`. Jadi premis "off by default" salah untuk project ini.

| Bantahan (insecure-defaults §5) | Bergantung pada premis anon off? | Hasil cek ulang |
|---|---|---|
| `llm/index.ts:134`: "anonymous sessions are a product decision. Anonymous sign-in is off by default..." | **Ya, langsung** | **BERBALIK → TRUE POSITIVE.** Siapa pun yang memegang anon key publik bisa mencetak sesi anonim tanpa batas, masing-masing dapat 60/hari. Sekitar 84 sesi menghabiskan `AI_BATAS_GLOBAL` 5000 → `kuota_global` 503 untuk semua user sampai ganti hari. Batasnya cuma rate-limit GoTrue per IP. Ini **duplikat SE-1 / L1**. Tingkat ikut keputusan batch pemilik SE-1. Usul saya **Sedang** (biaya OpenAI dibatasi 5000/hari, dampaknya DoS harian fitur inti). Perbaikannya sudah disepakati: AI wajib login, matikan anonymous sign-in, pisahkan kuota global tamu/akun |
| `llm/index.ts:19`: verify_jwt off tapi token dicek sendiri | Tidak | Tetap berlaku. Token anonim memang valid by design. Masalahnya ada di kuota (baris di atas), bukan di autentikasi |
| `llm/index.ts:70`: CORS `*` (dua entri) | Tidak | Tetap berlaku. Sesi anonim bisa dibuat langsung via curl, jadi CORS tidak menambah kemampuan penyerang |
| `hapus-akun/index.ts:9` | Tidak | Tetap berlaku. Sesi anonim cuma bisa menghapus dirinya sendiri (uid dari token) |
| `0005_ai_kuota.sql:48`, `0006`: grant service_role saja | Tidak | Tetap berlaku |
| `llm/index.ts:45`: `angka()` fallback kuota terbatas | Sebagian (kuota tamu 60 dianggap aman) | Tetap berlaku sebagai temuan "insecure default". Angkanya terbatas. Penyalahgunaannya lewat jumlah identitas anonim sudah ditangkap baris pertama |
| Finding yang **dikonfirmasi** `llm/index.ts:179` (error OpenAI mentah) | n/a | Penegasan: memang bisa dijangkau tamu anonim tanpa login, jadi tetap TP (batch lain) |

**Gate untuk bagian yang berbalik (`llm:134`).** 1 PASS (kode `llm/index.ts:105-142`, `mobile/lib/llm.ts:94`, `SUPABASE.md:69` dibaca). 2 PASS (anon key publik di bundle, `signInAnonymously` terbuka). 3 PASS (DoS fitur AI untuk semua user + biaya). 4 PASS (pseudocode: `for i<84: token=signup_anon(); for j<60: POST /llm`). 5 PASS (84×60 = 5040 ≥ 5000). 6 PASS (tidak ada CAPTCHA; rate-limit GoTrue per IP bisa dilewati dengan rotasi IP). DA singkat: DA2 "fitur tamu demi onboarding" adalah alasan produk yang sah, tapi kuota global yang dipakai bersama mengubahnya jadi tombol DoS. DA13: tidak ada CAPTCHA di repo.

**D19: bantahan `llm/index.ts:134` BERBALIK menjadi TRUE POSITIVE (duplikat SE-1/L1, Sedang). Bantahan lain tetap berlaku.**

---

## Exploit chain

1. **D4 + D2 (+D3).** Penyerang memakai D4 untuk mengisi tabel `tester` dengan ribuan alamat korban (race). Kalau token admin lemah (D2), satu request `kirim-tertunda` mengirim ulang maksimal 200 email per panggilan ke baris `baru`/`gagal`. Itu baris yang gagal terkirim, misalnya karena SMTP diblokir Hostinger akibat langkah pertama. Rantai ini memperbesar volume D4, tapi tetap butuh token lemah. Dengan token acak, rantai putus. **Tidak menaikkan tingkat D4.**
2. **D4 + konfigurasi SMTP_PORT=587 (catatan D7).** Kalau port diubah ke 587 tanpa `requireTLS`, burst D4 membuat ratusan koneksi SMTP. MITM di jalur (misal jaringan penyedia edge) bisa men-strip STARTTLS dan menangkap SMTP_PASS info@affili.id, dan GHSA-4g23/4ffr jadi terjangkau. Rantai ini **kondisional pada salah konfigurasi**. Saat ini port didokumentasikan 465. Jaga dengan `requireTLS: true`.
3. **D8 (tanpa lock) + function memegang service-role.** Kompromi upstream nodemailer 6.x/supabase-js 2.x ditambah deploy ulang berarti kunci service-role, SMTP dan OpenAI dieksfiltrasi. Ini hipotetis (butuh kompromi npm), tapi alasan kuat untuk pin + lock.
4. **D19 (anon) + D4.** Tidak terhubung. `daftar-tester` tidak memakai sesi. Rantai tidak terbentuk.
5. **D15 (devserver bind 0.0.0.0) + dev build.** Orang di LAN yang sama bisa mengirim `kosong`/`keluar` ke Simulator yang sedang polling. Itu hanya data uji. Info.

Tidak ada rantai yang mengubah FP lain menjadi TP.

## Final summary
- **TRUE POSITIVE (2):**
  - **D4**: batas `daftar-tester` tidak atomik dan memakai kuota harian bersama. Email dari info@affili.id bisa dipicu melewati batas lewat burst paralel, dan pendaftaran tester bisa dimatikan sampai 24 jam oleh satu IP dalam 100 menit. **Sedang**. XFF palsu tidak diperlukan, dan statusnya belum terverifikasi.
  - **D19-flip**: bantahan insecure-defaults `llm/index.ts:134` gugur karena app memang menyalakan anonymous sign-in. Duplikat SE-1/L1, **Sedang**.
- **FALSE POSITIVE (17):** D1 (timing `!==` tidak terukur), D2 (butuh token lemah, dampak rendah), D3 (error tidak bisa dipicu, cek harian fail-closed), D5 (tidak ada sink HTML), D6 (header = defense-in-depth), D7 (22 advisory tidak terjangkau, terbukti dengan fuzz), D8 (hipotetis supply chain, tapi tetap pin + lock), D9 (tidak masuk bundle, `__DEV__`), D10 (devDep), D11 (literal data), D12 (idiom Homebrew), D13 (token read, 0 secret), D14 (callback fungsi), D15 (origin kosong; Info bind LAN), D16 (.env lokal, `process.env` tidak bisa dicemari), D17 (rem biaya dev), D18 (print skrip lab).
