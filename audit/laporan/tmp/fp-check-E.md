# fp-check batch E — sync.ts / llm.ts:88 / auth.ts / daftar-tester

Metode: skill Trail of Bits **fp-check 1.0.5** (SKILL.md + standard/deep-verification, gate-reviews, false-positive-patterns, bug-class-verification, evidence-templates). Step 0 dulu buat semua kandidat, lalu rute per bug. Fase deep dikerjain inline (tanpa spawn agen plugin).

Aturan: read-only di kode app. Nggak ada OpenAI, nggak ada request ke Supabase live / affili.id, nggak ada Simulator. PoC executable cuma node lokal pakai mock di `/private/tmp/claude-501/s/425039439954/scratchpad/fpcheck-E/`.

PoC: `poc.mjs` (hasil di `poc.out`). Isinya salinan verbatim logika `putaran` (sync.ts:139-192), `tokenSesi` (llm.ts:85-110), `signOut` (auth.ts:300-306), dan cabang admin daftar-tester (:125-136), dijalankan pakai mock PostgREST yang meniru RLS `script sendiri` dan mock GoTrue. Jalan: `node poc.mjs`.

---

## Kontrak API yang dicek di `mobile/node_modules/@supabase` (v2.111.0)

Semua verdict di bawah bergantung ke fakta-fakta ini, jadi ditaruh di depan:

| # | Fakta | Bukti |
|---|---|---|
| K1 | postgrest-js **nggak pernah throw** kalau `throwOnError()` nggak dipanggil. Fetch gagal juga diubah jadi `{error}` | `postgrest-js/dist/index.cjs:328` `if (!this.shouldThrowOnError) res = res.catch((fetchError) => …)` |
| K2 | auth-js `throwOnError` default `false`, app nggak nyetel. Semua `AuthError` dibalikin lewat `{error}`. Akibatnya `.catch(() => {})` di `updateUser`/`signOut` cuma nangkep error non-Auth | `GoTrueClient.ts:207`, `:566-568` `_returnResult` |
| K3 | `getSession()` → `__loadSession`: kalau token kedaluwarsa dan refresh gagal, hasilnya `{session:null, error}`. Kalau errornya **retryable** (status 0 / 5xx / 52x), sesi **tetap tersimpan** di AsyncStorage. Kalau **non-retryable** dan access token udah kedaluwarsa, sesi dihapus (`_removeSession`, event SIGNED_OUT) | `GoTrueClient.ts:3092-3113`, `:5080-5106`; `lib/fetch.ts:72-86` |
| K4 | Refresh yang gagal di-*cache* 60 dtk (`REFRESH_FAILURE_COOLDOWN_MS = 2×30s`). Selama itu `getSession()` langsung balikin error yang sama **tanpa nyoba jaringan**, walau jaringan udah pulih | `GoTrueClient.ts:4977-4984`, `lib/constants.ts:22` |
| K5 | `signInAnonymously()` POST `/signup` pakai header apikey (bukan sesi lama), lalu `_saveSession` **menimpa** sesi yang tersimpan | `GoTrueClient.ts:804-826` |
| K6 | `signOut()` default `scope: 'global'`, jadi logout di satu HP mencabut refresh token semua sesi user itu. `_signOut` balik lebih awal **tanpa menghapus sesi lokal** kalau `_useSession` ngasih `sessionError` selain SessionMissing | `GoTrueClient.ts:4043`, `:4056-4064` |
| K7 | Postgres/PostgREST: UPDATE/SELECT yang semua barisnya disaring RLS `USING` **nggak error**, hasilnya 0 baris. INSERT/ON CONFLICT yang melanggar `WITH CHECK`/`USING` → 42501 | `0002_data.sql:159-161` `for all using (auth.uid() = user_id) with check (…)` |
| K8 | Role `anon` nggak punya grant di `script/profil` (dicabut 0004:10). Tanpa sesi → 42501, bukan 0 baris | `0004_kunci_akses.sql:10,21-22` |
| K9 | Nggak ada `onAuthStateChange` di mana pun di `mobile/` (grep). State app (`auth.ts` `state.user`) dan `sync.ts` `uid` nggak tau kalau sesi supabase-js hilang atau berganti | grep `onAuthStateChange` → 0 hit |

## Prekondisi bersama: "sesi tertukar ke anonim"

sync.ts:141/146/183 dan llm.ts:88 berbagi satu prekondisi: app masih nganggep user = akun email `U`, padahal sesi di supabase-js udah jadi sesi **anonim** `A`. Ada dua jalan ke sana, dua-duanya dipicu **user sendiri / kejadian jaringan**, bukan penyerang:

- **Jalan (a), lewat llm.ts:88.** Refresh gagal retryable (HP baru resume dari background >1 jam, jaringan belum nyambung, atau GoTrue 5xx). Sesi tetap tersimpan (K3), tapi `getSession` ngasih `{session:null,error}` selama 60 dtk (K4). Kalau user mencet AI di jendela itu dan `/signup` sukses, `tokenSesi` nganggep "nggak ada sesi" → `signInAnonymously` → sesi email ketimpa (K5). PoC: `refreshGagal=true -> token=JWT-anon, sesi tersimpan sekarang=U-anon`.
- **Jalan (b), tanpa llm.ts:88.** User pencet "Keluar" di HP/iPad lain. `signOut()` app pakai scope `global` (K6), jadi refresh token HP ini ikut dicabut. Begitu access token HP ini kedaluwarsa, refresh dapet 400 (non-retryable) → sesi dihapus (K3), SIGNED_OUT nggak didengar siapa pun (K9). Pemakaian AI berikutnya: `getSession` = `{session:null, error:null}` → `tokenSesi` bikin sesi anonim. Di jalan ini error-nya **nggak** diabaikan (memang nggak ada error). Akarnya `tokenSesi` nggak tau user app itu akun beneran, plus nggak ada listener.

Jalan (b) lebih realistis buat user multi-perangkat, padahal multi-perangkat itu memang tujuan sync.

---

## BUG E-1 — `mobile/lib/sync.ts:141` putaran nggak cocokin identitas sesi dengan `uid`

### Step 0
- **Klaim:** guard `if (!u || !supabase || pemilikSekarang() !== u) return;` cuma bandingin pemilik store lokal dengan `uid`. Nggak ngecek `session.user.id === u && !is_anonymous`. Kalau sesi tertukar, semua request sync jalan atas nama identitas lain.
- **Akar:** asumsi implisit "sesi supabase-js = `uid`", padahal nggak ada yang menjaganya (K9).
- **Pemicu:** prekondisi bersama (a) atau (b), lalu `putaran` jalan (debounce 2 dtk setelah edit, AppState `active`, atau `mulaiSync`).
- **Dampak yang diklaim:** lihat E-2 (antrean hapus ilang) dan E-3 (status "tersinkron" palsu). Guard ini akar keduanya.
- **Threat model:** proses app di HP user sendiri. Nggak ada aktor luar yang ngontrol data. Penyerang jarak jauh nggak bisa milih sesi apa yang dipegang app korban.
- **Kelas bug:** logic bug (state transition / identity confusion). Ada unsur async, tapi bukan race antar-thread: JS single-thread, pergantian sesinya kejadian berurutan.
- **Konteks eksekusi:** tiap putaran sync akun remote.
- **Pemanggil:** `sinkronSekarang` ← `jadwalkan`, AppState, `mulaiSync`.
- **Arsitektur:** proteksi utama pemisahan data antar-user adalah **RLS server**, bukan guard ini. Guard ini cuma konsistensi sisi klien.
- **Sejarah:** DOSSIER §3.10 nyatet invariant `pemilikSekarang() === uid` dan re-check `uid` setelah tiap await. Soal identitas sesi nggak disebut.

**Rute: DEEP.** Lintas komponen (auth-js → AsyncStorage → sync → PostgREST/RLS), async, dan logic bug tanpa spec.

### Fase 1 — Data flow
```
Source: sesi di AsyncStorage (ditulis auth-js; trusted, nggak dikontrol penyerang)
Path: supabase.from('script') pakai access token dari sesi tersimpan
  → sync.ts:141 guard: cuma uid vs pemilik store — LOLOS walau sesi = A
  → :146 UPDATE … in(id)  (RLS saring ke baris milik A = 0)
  → :164 UPSERT user_id=U  (WITH CHECK gagal → 42501)
  → :183 SELECT *         (RLS saring ke baris A = [])
Validasi: hanya RLS (server). Klien nggak punya cek identitas sama sekali.
```
- Trust boundary: klien ↔ PostgREST (1), klien ↔ GoTrue (1). Nggak ada data penyerang yang lewat.
- Kontrak API: K1, K7, K8. Tanpa sesi sama sekali (role anon) → 42501 → aman (PoC `NEG tanpa sesi`). Jadi celahnya cuma ada di kondisi **sesi anonim lain** (jalan a/b).
- Proteksi lingkungan: RLS mencegah kebocoran/penulisan lintas-user secara **penuh**. Sesi A nggak bisa baca/ubah baris U, dan U juga nggak bisa ketulis ke milik A.
- Cross-ref: `gabung`/`pasangDariServer` dijaga `untuk === owner`. Upsert gagal-aman (42501).

### Fase 2 — Exploitability
- **2.1 Kontrol penyerang:** **Nggak ada.** Sesi tertukar karena event jaringan atau aksi user sendiri di perangkat lain. Penyerang luar nggak bisa nyuntik sesi ke AsyncStorage korban (perlu akses app sandbox). Satu-satunya "aktor" yang bisa mancing jalan (b) adalah orang yang udah login di akun yang sama, dan dia udah punya akses penuh.
- **2.2 Math bounds:** n/a (bukan bug aritmetika). Kondisinya biner: `session.user.id !== u` → reachable, dibuktikan K3+K5 dan PoC.
- **2.3 Race:** bukan race. Urutannya deterministik: sesi tertukar dulu, baru putaran berikutnya. JS single-thread.
- **2.4 Adversarial:** penyerang yang ngontrol jaringan (Wi-Fi publik) bisa bikin refresh gagal (drop koneksi ke `*.supabase.co`) → jalan (a). Tapi dia juga harus bikin `/signup` **sukses** dalam 60 dtk dan user mencet AI. Hasilnya cuma kerusakan integritas data milik korban sendiri, bukan akses buat penyerang.

### Fase 3 — Dampak
- **3.1:** nggak ada RCE / privesc / info disclosure. Efeknya: hapus nggak tersampaikan (E-2), status palsu (E-3), dan rantai hapus-akun (lihat Exploit chains).
- **3.2:** RLS (kontrol utama) tetap utuh. Guard klien ini defense-in-depth / konsistensi.

### Fase 4 — PoC
```
[sesi=A anon] → putaran(uid=U) → guard :141 LOLOS → UPDATE 0 baris, error null → antrean hapus dikosongin
                                                   → SELECT [] → status "tersinkron"
```
- Executable: `poc.mjs` skenario `POS sesi anon tertukar` → `OK, turun=0 … antrean hapus sisa=[] | s1.deleted_at di server=null`.
- **Negative PoC:** `NEG normal` (sesi=U → hapus kena, turun 2 baris) dan `NEG tanpa sesi` (42501 → antrean tetap). Jadi bug ini **butuh** sesi anonim pengganti. Sesi hilang doang nggak cukup.
- Unit test di app nggak dibuat (read-only). Simulasinya ada di poc.mjs.

### Fase 5 — Devil's advocate (13)
1. *Penjelasan non-celah?* Penulis nganggep sesi supabase-js dan `uid` selalu sinkron karena semua login lewat `masukRemote`. Itu benar kecuali di dua jalan (a)/(b).
2. *Justifikasi dev?* RLS jaga server. Klien fokus konsistensi `uid` vs store.
3. *Konteks yang hilang?* Udah dicek: nggak ada listener (K9), nggak ada cek `is_anonymous` di sync.
4. *Cuma "keliatan bahaya"?* Nggak. Dibuktiin lewat kontrak auth-js dan simulasi.
5. *Validasi cukup?* Buat keamanan server iya (RLS). Buat integritas antrean nggak.
6. *Salah asumsi kontrol penyerang?* Iya kalau dianggap celah. Penyerang nggak ngontrol apa pun di sini.
7. *Kondisi matematis terbukti?* Kondisi identitasnya terbukti reachable (K3/K5/K6).
8. *Praktis?* Jalan (b) cukup realistis (logout di perangkat lain + pakai AI di HP ini sebelum restart app). Dampaknya ke data user sendiri.
9. *Defense-in-depth?* **Iya.** Kontrol utama (RLS) nggak gagal.
10. *Proteksi runtime?* RLS + grant anon dicabut. Ini nutup semua dampak lintas-user.
11. *Halusinasi?* Bukan, perilakunya nyata. Yang dibantah cuma label "celah keamanan".
12. *Dismiss karena rumit?* Nggak. Dampaknya tetap dicatat sebagai bug integritas.
13. *Mitigasi karangan?* Dicek ulang sync.ts:139-192, supabase.ts, auth.ts. Nggak ada cek identitas yang kelewat.

### Gate review
| Gate | Hasil |
|---|---|
| 1 Process | PASS — semua fase ada buktinya |
| 2 Reachability | **FAIL** — nggak ada data/aksi yang dikontrol penyerang. Pemicunya event user/jaringan sendiri |
| 3 Real impact | **FAIL** — nggak ada RCE/privesc/disclosure. Integritas data milik user sendiri |
| 4 PoC | PASS — simulasi nunjukin jalur dan efek |
| 5 Math | PASS — kondisi identitas tertukar bisa terjadi (K3/K5/K6) |
| 6 Environment | FAIL sebagian — RLS memblokir semua dampak lintas-user sepenuhnya |

**BUG E-1 FALSE POSITIVE (sebagai celah keamanan) — bug integritas nyata, Rendah (reliabilitas).** RLS tetap jadi batas. Tapi guard ini akar E-2/E-3 dan rantai hapus-akun (lihat bawah), jadi tetap layak diperbaiki sebelum rilis.

**Perbaikan:** di awal `putaran`: `const { data:{session} } = await supabase.auth.getSession(); if (!session || session.user.id !== u || session.user.is_anonymous) { setStatus({gagal:true}); return; }`. Tambah `supabase.auth.onAuthStateChange` di `supabase.ts`/`auth.ts`: kalau `SIGNED_OUT` atau user id berubah dari akun app, jalankan `hentikanSync()` + `set({user:null})`. Di `llm.ts` `tokenSesi`: jangan `signInAnonymously` kalau `state.user` adalah akun remote (lempar "Sesi habis, masuk lagi").

---

## BUG E-2 — `mobile/lib/sync.ts:146` UPDATE soft-delete cuma cek `error`, antrean hapus dikosongin walau 0 baris kena

### Step 0
- **Klaim:** UPDATE `deleted_at … in(id)` tanpa `.select()`/count. Di sesi tertukar, RLS nyaring semua baris → `{data:null,error:null}` → `catatan.hapus` dibersihin permanen → script yang user hapus tetap hidup di server dan muncul lagi di HP lain / setelah instal ulang.
- **Akar:** nggak ada konfirmasi baris yang kena (K7), plus prekondisi E-1.
- **Pemicu:** sesi tertukar (a/b) + ada id di antrean hapus.
- **Dampak:** penghapusan nggak nyampe server. Konten yang user kira udah dihapus tetap tersimpan.
- **Threat model / kelas:** sama dengan E-1. Logic bug, data integrity.
- **Pemanggil / konteks:** `putaran` bagian "naik: hapus".

**Rute: DEEP** (warisan dari E-1, bukti Fase 1-2 dipakai ulang).

### Fase 1 — Data flow
```
catatan.hapus (lokal, trusted) → :146 UPDATE (token sesi A) → RLS USING (auth.uid()=user_id) saring → 0 baris
→ PostgREST 204 return=minimal → {error:null} (K1/K7) → :150 lolos → :152 hapus dibuang → :153 simpanCatatan (permanen)
```
Validasi: cuma `if (error)`. Nggak ada pembanding jumlah baris.

### Fase 2 — Exploitability
- 2.1: nggak ada kontrol penyerang (sama E-1).
- 2.2: `|kena| = |{r : r.user_id = A ∧ r.id ∈ hapus}| = 0` karena semua id di `hapus` milik U ≠ A (id dibuat di akun U, dan RLS nolak U nulis ke A). Jadi 0 baris pasti kena, error null. Q.E.D.
- 2.3: bukan race.
- 2.4: nggak ada jalan buat pihak lain ngambil keuntungan.

### Fase 3 — Dampak
- Data yang dihapus user tetap ada di server, cuma bisa dibaca pemiliknya (RLS). Nggak ada disclosure ke pihak ketiga. Ini retensi data yang nggak diinginkan + "zombie script" muncul lagi. Bukan celah.
- Pulih? Di HP ini script-nya udah ilang dari store lokal, dan tarikan berikutnya (`gt updated_at`) nggak narik baris yang nggak berubah. Jadi zombie-nya cuma muncul di perangkat lain atau tarikan pertama. Antreannya udah hilang permanen, nggak dicoba ulang.

### Fase 4 — PoC
- Executable: `POS sesi anon tertukar` → `antrean hapus sisa=[] | s1.deleted_at di server=null`. Varian `POS sesi anon + ada kotor`: upsert-nya gagal 42501 (status gagal), tapi antrean hapus **udah** kebuang duluan.
- Negative: `NEG normal` → `deleted_at=T`. `NEG tanpa sesi` → 42501, antrean utuh.

### Fase 5 — Devil's advocate (13)
1. Non-celah: pola umum "update tanpa returning" untuk hemat bandwidth.
2. Dev: anggapannya sesi selalu milik `uid`, jadi 0 baris = id udah nggak ada (aman dianggap selesai).
3. Konteks hilang: nggak ada. Dicek grep listener + RLS.
4. Pola doang? Nggak, dibuktiin K7 + PoC.
5. Validasi `if (error)` mencegah kasus tanpa sesi (K8), tapi nggak mencegah kasus sesi lain.
6. Kontrol penyerang: nggak ada.
7. Bukti matematis: 2.2.
8. Praktis: butuh jalan (a)/(b) **plus** user ngapus script di jendela itu. Peluangnya rendah.
9. Defense-in-depth: RLS tetap jalan, dan dampaknya ke data sendiri.
10. Runtime: RLS.
11. Halusinasi: perilakunya nyata, labelnya yang dikoreksi.
12. Dismiss karena rumit: nggak, dicatat sebagai bug.
13. Mitigasi karangan: dicek ulang :139-154, nggak ada `.select`/count.

### Gate review
| Gate | Hasil |
|---|---|
| 1 Process | PASS |
| 2 Reachability | **FAIL** — nggak ada penyerang |
| 3 Real impact | **FAIL** — retensi data milik sendiri, bukan disclosure/privesc |
| 4 PoC | PASS |
| 5 Math | PASS (2.2) |
| 6 Environment | PASS buat efek lokal. RLS nggak mencegah kehilangan antrean |

**BUG E-2 FALSE POSITIVE (sebagai celah) — bug integritas/privasi nyata, Rendah.** Penghapusan diam-diam nggak nyampe server.

**Perbaikan:** `.update(...).in('id', hapus).select('id')`, terus buang dari antrean cuma id yang balik. Sisanya biarin di antrean. Kalau sesi nggak cocok, tahan (E-1).

---

## BUG E-3 — `mobile/lib/sync.ts:183` pull balik `[]` di sesi tertukar, dilaporin "tersinkron"

### Step 0
- **Klaim:** SELECT tanpa filter `user_id` (andalkan RLS). Di sesi A hasilnya `[]` tanpa error → `sinkronSekarang:126` nyetel `{gagal:false, terakhir:now}`.
- **Akar:** sama E-1. Plus 0 baris dianggap sah.
- **Dampak:** status "aman di server" yang menyesatkan. `terbaru([], tarikan)` mempertahankan watermark, jadi nggak ada baris yang kelewat permanen.
- **Kelas:** logic / UI integrity. **Rute:** standard (jalurnya pendek, bukti E-1 dipakai ulang). Nggak ada eskalasi: devil's advocate nggak nyisain keraguan.

### Step 1-3
- Data flow: `q` (:175-182) → RLS saring → `{data:[],error:null}` → :186 `turun=[]` → :190 `tarikan` tetap → :126 status sukses.
- Exploitability: nggak ada kontrol penyerang. Bukan bug bounds. Bukan race.
- Dampak: tampilan doang. Nggak ada data yang ketimpa (`turun.length` 0 → `pasangDariServer` nggak dipanggil). Kalau ada `kotor`, upsert gagal duluan → status `gagal:true` yang bener (PoC `POS sesi anon + ada kotor`).

### Step 4 — PoC
`POS sesi anon tertukar` → `turun=0 baris -> status {gagal:false} ("tersinkron")`. Negative: `NEG normal` turun 2 baris.

### Step 5 — Devil's advocate (13)
1. Non-celah: SELECT via RLS adalah pola Supabase yang direkomendasikan. 2. Dev: RLS = filter, nggak perlu `.eq('user_id')`. 3. Konteks: watermark aman (`terbaru`). 4. Pola doang: sebagian iya, efeknya kecil. 5. Validasi: cukup buat mencegah data salah masuk. 6. Kontrol penyerang: nggak ada. 7. Math: n/a, `[]` terbukti. 8. Praktis: cuma status palsu. 9. Defense-in-depth: iya. 10. Runtime: RLS. 11. Halusinasi: efek yang diklaim cocok dan memang kecil. 12. Dismiss karena rumit: nggak. 13. Mitigasi karangan: dicek ulang `terbaru` dan `gabung`. Watermark beneran nggak maju dengan `[]`.

### Step 6 — Gate review
| Gate | Hasil |
|---|---|
| 1 Process | PASS |
| 2 Reachability | **FAIL** |
| 3 Real impact | **FAIL** — status UI doang |
| 4 PoC | PASS |
| 5 Math | PASS |
| 6 Environment | FAIL — RLS mencegah data asing masuk |

**BUG E-3 FALSE POSITIVE — Info.** Status sync menyesatkan. Beres sendiri kalau E-1 diperbaiki.
