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

---

## BUG E-4 — `mobile/lib/llm.ts:88` `tokenSesi` buang `error` dari `getSession()` → sesi akun ditimpa sesi anonim

### Step 0
- **Klaim:** `const { data } = await supabase.auth.getSession(); if (data.session) return …`. Error refresh yang retryable dibaca sebagai "nggak ada sesi", jadi `signInAnonymously()` jalan dan **menimpa** sesi akun email yang sebenarnya masih tersimpan.
- **Akar:** `error` dibuang, dan `tokenSesi` nggak tau user app itu akun remote.
- **Pemicu:** refresh gagal retryable (offline sesaat / GoTrue 5xx) saat token kedaluwarsa, lalu dalam ≤60 dtk (cooldown K4) user mencet fitur AI dan `/signup` sukses.
- **Dampak yang diklaim:** pergantian identitas diam-diam. Ini enabler E-2 dan rantai hapus-akun. Bukan bypass kuota baru.
- **Threat model:** klien user sendiri. Penyerang paling kuat yang relevan: pengontrol jaringan (Wi-Fi) yang bisa nge-drop koneksi.
- **Kelas:** logic bug (auth state transition).
- **Pemanggil:** `lewatServer` ← semua fitur AI.
- **Arsitektur:** server `llm` pakai `getUser(token)`. Kuota dihitung per uid token.

**Rute: DEEP** (lintas komponen auth-js ↔ GoTrue ↔ storage, async, dan ada cooldown berbasis waktu).

### Fase 1 — Data flow
```
AsyncStorage sesi U (trusted) → getSession → __loadSession: expired → _callRefreshToken → /token 503/NET
 → AuthRetryableFetchError, sesi TETAP disimpan (K3) → {session:null, error}
 → llm.ts:88 ambil data saja → :89 false → :94 signInAnonymously → /signup 200 → _saveSession(A) MENIMPA U (K5)
```
- Proteksi lingkungan: kalau offline total, `/signup` juga gagal → `putusKoneksi` → throw, dan sesi U utuh (Negative PoC). Jadi jendela bahayanya cuma "token gagal, signup sukses". Cooldown 60 dtk (K4) memperlebar jendela itu: server udah pulih tapi `getSession` tetap balikin error cache.

### Fase 2 — Exploitability
- 2.1 Kontrol penyerang: **nggak ada** atas isi sesi. Penyerang jaringan bisa bikin `/token` gagal, tapi hasil akhirnya cuma sesi korban berganti ke anonim baru (punya korban sendiri). Penyerang nggak dapet token apa pun.
- 2.2 Math: kondisi jendela waktunya: `t_signup − t_refresh_gagal < 60 dtk` dan `/signup` sukses. Terbukti mungkin (PoC getSession #2 masih error setelah server pulih).
- 2.3 Race: bukan race data. Ini urutan waktu deterministik.
- 2.4 Adversarial: nggak ada keuntungan buat penyerang. Kuota per-akun 200 malah turun ke kuota tamu 60.

### Fase 3 — Dampak
- Refresh token akun email hilang dari HP. Cold start berikutnya `loadAuth` liat sesi tanpa email → user ke-logout diam-diam. Server sesinya nggak dicabut, jadi nggak ada kebocoran.
- Selama sisa proses: sync jalan sebagai A (E-1/E-2), hapus-akun nyasar ke A (rantai di bawah).
- Nggak ada RCE / privesc / disclosure.

### Fase 4 — PoC
- **Executable pakai GoTrueClient asli** (`authjs.cjs`, fetch/storage di-mock; hasil `authjs.out`):
  - `getSession #1 -> session = null | error = AuthRetryableFetchError | storage masih = U-email`
  - `getSession #2 (<60 dtk, server udah pulih) -> session = null | error = AuthRetryableFetchError (cooldown K4)`
  - `signInAnonymously -> sesi tersimpan sekarang = U-anon | refresh token email hilang dari HP = true`
- Simulasi `tokenSesi` verbatim (`poc.mjs`): `refreshGagal=true -> token=JWT-anon`.
- **Negative:** offline total → `signInAnonymously error = AuthRetryableFetchError | storage = U-email` (aman). Sesi sehat → `token=JWT-email`.

### Fase 5 — Devil's advocate (13)
1. Non-celah: maksud kodenya "tamu tanpa sesi → bikin anonim". Kasus akun-dengan-refresh-gagal nggak terpikir.
2. Dev: komentar :98-99 cuma mikirin offline total.
3. Konteks hilang: cooldown K4 baru ada di auth-js versi ini. Sudah dicek di source.
4. Pola doang: nggak, dijalankan di auth-js asli.
5. Validasi `putusKoneksi` nutup kasus offline total, tapi nggak nutup kasus jaringan pulih.
6. Kontrol penyerang: nggak ada atas data. Cuma bisa ganggu jaringan.
7. Math: jendela 60 dtk terbukti.
8. Praktis: butuh resume setelah >1 jam + jaringan putus-nyambung + pakai AI dalam 60 dtk. Lumayan jarang, tapi kejadian alami di HP.
9. Defense-in-depth: server tetap benar memisahkan identitas.
10. Runtime: RLS/getUser server.
11. Halusinasi: nggak, dibuktikan di library asli.
12. Dismiss karena rumit: nggak. Dicatat sebagai bug dan bagian dari rantai.
13. Mitigasi karangan: dicek ulang :85-110. Nggak ada cek `state.user`.

### Gate review
| Gate | Hasil |
|---|---|
| 1 Process | PASS |
| 2 Reachability | **FAIL** — penyerang nggak ngontrol data/hasil. Pemicunya kejadian alami |
| 3 Real impact | **FAIL** — logout diam-diam + identitas klien tertukar, nggak ada disclosure/privesc |
| 4 PoC | PASS (library asli) |
| 5 Math | PASS |
| 6 Environment | PASS — nggak ada proteksi yang mencegah penimpaan |

**BUG E-4 FALSE POSITIVE (sebagai celah) — bug auth-state nyata, Rendah.** Ini enabler rantai di bawah.

**Perbaikan:** `const { data, error } = await supabase.auth.getSession(); if (error) throw new LlmError(putusKoneksi(error) ? 'Gagal nyambung…' : 'Sesi habis, masuk lagi ya.');`. Plus: kalau `state.user` akun remote (`!local`), jangan pernah `signInAnonymously`.

---

## BUG E-5 — `mobile/lib/auth.ts:301` `signOut().catch(()=>{})` mati, UI bilang "keluar" padahal sesi lokal masih ada

### Step 0
- **Klaim:** `supabase.auth.signOut()` nggak pernah reject buat AuthError (K2), jadi `.catch` itu kode mati dan `{error}` nggak dicek. Kalau `_signOut` balik lebih awal karena `sessionError` (K6), sesi (termasuk refresh token) **tetap** di AsyncStorage. App tetap `set({user:null})` + `persist(null)`. Cold start berikutnya (online) `loadAuth` refresh dan login lagi otomatis sebagai user itu.
- **Akar:** error dibuang, dan nggak ada fallback `scope:'local'`.
- **Pemicu:** tombol "Keluar" (AkunScreen:180) atau `daftarDariTamu`/`hapusAkun` saat access token udah kedaluwarsa **dan** refresh gagal retryable (offline, GoTrue 5xx, atau ≤60 dtk sesudah refresh gagal — K4).
- **Dampak:** user yang ngira udah keluar (HP dipinjem / dijual / HP bersama) ninggalin akun yang tetap login. Orang berikutnya buka app → masuk sebagai dia: baca semua script, bisa ganti nama, bahkan **hapus akun** dia.
- **Threat model:** penyerang dengan akses fisik ke HP yang sudah dibuka kuncinya **setelah** korban sign-out. Penyerang yang ada di jaringan yang sama bisa ikut mancing kondisi gagalnya (drop koneksi ke `*.supabase.co`).
- **Kelas:** logic bug — authentication (logout nggak efektif).
- **Konteks eksekusi:** jalur logout normal.
- **Arsitektur:** logout itu satu-satunya kontrol sesi di sisi klien. Server nggak bisa nyabut apa pun kalau permintaan logout nggak pernah nyampe.

**Rute: DEEP** (auth-js internal + async + kondisi jaringan).

### Fase 1 — Data flow
```
AkunScreen:180 → auth.ts:301 supabase.auth.signOut()
 → _signOut → _useSession → __loadSession: token expired → refresh gagal retryable → {session:null, error}
 → :4061-4063 sessionError bukan SessionMissing → return {error} TANPA _removeSession (K6)
 → promise resolve (nggak reject) → .catch mati → :304 set user null → :305 persist(null)
Storage: sb-…-auth-token (refresh token) MASIH ADA
Cold start: loadAuth :78 getSession → refresh sukses → s.user.email ada → :88 login otomatis
```
- Validasi: nggak ada. `loadAuth` justru sengaja mempercayai sesi supabase yang punya email (DOSSIER §1).
- Kontrak API sudah dicek di source (K2, K6).
- Proteksi lingkungan: iOS sandbox ngelindungin dari app lain, tapi **bukan** dari orang yang megang HP itu. Itulah threat model-nya.

### Fase 2 — Exploitability
- 2.1 Kontrol penyerang: penyerang ngontrol **akses fisik berikutnya** (buka app). Kondisi gagalnya muncul alami (offline saat logout), atau bisa dipancing penyerang yang satu jaringan. Datanya (sesi) punya korban, tapi bisa dipakai lewat UI app biasa.
- 2.2 Math/kondisi: perlu `expires_at·1000 ≤ now` (sesi beneran kedaluwarsa, biasanya setelah app di background >1 jam) ∧ refresh gagal retryable. Kalau token masih valid, cabang :4066-4080 ngapus sesi walau server gagal (Negative PoC). Kondisinya terbukti mungkin.
- 2.3 Race: nggak relevan.
- 2.4 Adversarial: setelah login otomatis, penyerang dapet akses penuh akun di UI (lihat script, ubahNama, hapusAkun). Refresh token juga bisa diambil dari AsyncStorage (perlu jailbreak/backup, di luar jalur utama).

### Fase 3 — Dampak
- **3.1:** info disclosure (isi script/akun korban) + pengambilalihan sesi akun di perangkat itu. Ini dampak keamanan beneran: kontrol "Keluar" gagal secara diam-diam, dan UI malah bilang sebaliknya.
- **3.2:** ini **kontrol utama** buat skenario perangkat bersama, bukan defense-in-depth. Nggak ada lapisan lain (nggak ada PIN app, nggak ada cek ulang).
- Pembatas: butuh akses fisik + kondisi jaringan spesifik. Makanya severity rendah.

### Fase 4 — PoC
- **Executable pakai GoTrueClient asli** (`authjs.cjs` → `authjs.out`):
  - `signOut offline+expired -> error = AuthRetryableFetchError | .catch kepanggil = false | sesi masih di storage = U-email`
  - `cold start online -> getSession user = a@b.c (app login lagi sebagai korban)`
- **Negative:** `signOut offline, token masih valid -> sesi di storage = null`. Jadi bug cuma muncul kalau token udah kedaluwarsa.
- Pseudocode serangan:
```
korban: app di background >1 jam → buka di tempat tanpa sinyal / Wi-Fi diblok → Akun → Keluar → layar login (yakin udah keluar)
korban: titip / jual / pinjemin HP
penyerang: buka Affili (online) → loadAuth refresh → masuk sebagai korban → baca script / hapus akun
```

### Fase 5 — Devil's advocate (13)
1. Non-celah? Bisa dibilang "logout offline memang nggak bisa nyabut di server". Tapi di sini sesi **lokal** pun nggak dihapus, dan UI bohong.
2. Justifikasi dev: dev ngira `.catch` nangkep kegagalan dan auth-js selalu ngapus sesi lokal. Itu bener buat kasus umum, tapi nggak buat jalur `sessionError`.
3. Konteks hilang: dicek `loadAuth` (otomatis login dari sesi email) dan AkunScreen. Nggak ada cek lain.
4. Pola doang: nggak, dijalankan di auth-js asli.
5. Validasi: nggak ada.
6. Kontrol penyerang: kontrolnya cuma akses fisik + (opsional) jaringan. Itu threat model yang sah buat fitur logout.
7. Kondisi: terbukti (2.2 + PoC).
8. Praktis: jarang (butuh token kedaluwarsa + gagal jaringan + akses fisik). Makanya Rendah.
9. Defense-in-depth? Bukan. Logout itu kontrol utamanya.
10. Runtime: nggak ada yang mencegah.
11. Halusinasi: nggak, terbukti di library asli.
12. Dismiss karena rumit: nggak, tetap TP walau peluangnya kecil.
13. Mitigasi karangan: dicek ulang auth.ts:300-306 dan auth-js :4056-4087.

### Gate review
| Gate | Hasil |
|---|---|
| 1 Process | PASS |
| 2 Reachability | PASS — akses fisik setelah logout + kondisi jaringan alami/terpancing. PoC konfirmasi |
| 3 Real impact | PASS — akses akun + disclosure isi script di perangkat itu |
| 4 PoC | PASS (library asli + negative) |
| 5 Math | PASS (token kedaluwarsa ∧ refresh gagal retryable) |
| 6 Environment | PASS — sandbox iOS nggak relevan buat ancaman akses fisik |

**BUG E-5 TRUE POSITIVE — Rendah.** `mobile/lib/auth.ts:301`: logout bisa gagal diam-diam, refresh token tetap di HP, dan app login otomatis lagi di cold start berikutnya.

**Skenario:** korban buka app setelah semalam di background di tempat tanpa sinyal → Keluar → HP dipinjamkan → peminjam buka Affili (online) → masuk sebagai korban.

**Perbaikan:** catatan: rekomendasi #6 di laporan variant (`signOut({scope:'local'})` sebagai fallback) **nggak cukup**. `_signOut` dengan scope `local` lewat `_useSession` yang sama, jadi bakal balik lebih awal dengan `sessionError` yang sama (auth-js :4061-4063). Yang bener:
```ts
if (isRemote && supabase) {
  const { error } = await supabase.auth.signOut();
  if (error) {
    // sesi lokal mungkin masih ada: hapus paksa key storage supabase-js
    supabase.auth.stopAutoRefresh();
    await AsyncStorage.removeItem(`sb-${new URL(SUPABASE.url).hostname.split('.')[0]}-auth-token`);
  }
}
```
Setelah itu verifikasi `(await supabase.auth.getSession()).data.session === null` sebelum `set({user:null})`. Kalau mau sekalian nyabut di server, catat "logout tertunda" dan panggil `signOut()` lagi pas online.

---

## BUG E-6 — `mobile/lib/auth.ts:265` `updateUser({name}).catch(()=>{})` (nama Apple)

### Step 0
- **Klaim:** `.catch` mati buat AuthError (K2). Kegagalan nyimpen nama Apple nggak ketahuan. Apple cuma ngirim nama lengkap di otorisasi pertama, jadi namanya hilang permanen di perangkat lain.
- **Kelas:** data quality. Nggak ada keputusan keamanan yang bergantung.
- **Rute:** standard. Nggak ada eskalasi (nggak ada lintas-batas, nggak ada keraguan).

### Step 1-3
- Data flow: `cred.fullName` (dari Apple, tepercaya) → updateUser → kalau gagal `{error}` dibuang. :270 UI tetap pakai `namaApple` lokal. `handle_new_user` udah jalan waktu insert, jadi `profil.nama` kosong/terisi metadata awal.
- Exploitability: penyerang nggak ngontrol apa pun dan nggak dapet apa pun.
- Dampak: nama tampilan hilang di HP lain → fallback ke bagian depan email (`displayName`). Robustness doang.

### Step 4 — PoC
Pseudocode: `/user` PUT 5xx → `{error}` → resolve → `.catch` nggak jalan → lanjut. Executable di-skip: perilaku `.catch` mati udah dibuktikan di library asli (E-5: `.catch kepanggil = false` pada jalur `_returnResult` yang sama).
Negative: sukses → metadata `name` terisi.

### Step 5 — Devil's advocate (13)
1. Non-celah: emang sengaja "jangan blokir login gara-gara nama". 2. Dev: nama itu kosmetik. 3. Konteks: nama nggak dipakai buat otorisasi. 4. Pola doang: iya. 5. n/a. 6. Nggak ada kontrol penyerang. 7. n/a. 8. Nggak bisa dieksploitasi. 9. n/a. 10. n/a. 11. Bukan celah. 12. Nggak relevan. 13. Dicek :259-275.

### Step 6 — Gate
| Gate | Hasil |
|---|---|
| 1 | PASS |
| 2 | **FAIL** — nggak ada penyerang |
| 3 | **FAIL** — kosmetik |
| 4 | PASS (pseudocode) |
| 5 | n/a → PASS (kondisi gagal mungkin) |
| 6 | PASS |

**BUG E-6 FALSE POSITIVE — Info.** Saran: cek `{error}` dan simpan `namaApple` ke AsyncStorage buat dicoba ulang.

---

## BUG E-7 — `mobile/lib/auth.ts:342` update `profil.nama` hasilnya dibuang

### Step 0
- **Klaim:** hasil `update profil` nggak dicek.
- **Konteks:** tulisan otoritatif (`auth.updateUser`, :338-339) dicek. Komentar :340-341 bilang sengaja.
- **Kelas:** data quality. **Rute:** standard.

### Step 1-3
- Data flow: `bersih` (input user sendiri) → `profil.update` (RLS `profil sendiri`). Error → dibuang.
- Pembaca `profil.nama`: grep di `mobile/`, `web/`, `supabase/functions` → **nggak ada pembaca**. App baca nama dari metadata auth.
- Exploitability: nggak ada. Input user sendiri, ke baris sendiri, dan RLS + CHECK ≤60 jaga di server.
- Dampak: `profil.nama` basi. Nggak ada keputusan yang membacanya.

### Step 4 — PoC
Pseudocode: update error → abaikan → UI pakai metadata. Executable di-skip: nggak ada pembaca, jadi nggak ada efek yang bisa diamati. Negative: sukses → kolom terisi.

### Step 5 — Devil's advocate (13)
1-2. Sengaja, didokumentasi di komentar. 3. Dicek: nggak ada pembaca. 4. Pola doang: iya. 5-7. n/a. 8. Nggak bisa dieksploitasi. 9-10. n/a. 11. Bukan celah. 12. Nggak. 13. Dicek ulang :332-348. Catatan kecil: di sesi tertukar (E-4) update ini kena 0 baris dan `auth.updateUser` malah ngubah metadata user **anonim**. Tetap nggak ada dampak keamanan.

### Step 6 — Gate
| Gate | Hasil |
|---|---|
| 1 | PASS |
| 2 | **FAIL** |
| 3 | **FAIL** |
| 4 | PASS |
| 5 | PASS |
| 6 | PASS |

**BUG E-7 FALSE POSITIVE — Info.**

---

## BUG E-8 — `supabase/functions/daftar-tester/index.ts:125` select admin tanpa cek error → `{ok:true, total:0}`

### Step 0
- **Klaim:** `const { data } = await admin.from('tester').select(...)`. Kalau query gagal, `data=null` → loop kosong → HTTP 200 `{ok:true, terkirim:0, total:0}`. Admin ngira nggak ada yang nunggu.
- **Threat model:** cabang ini cuma bisa dipanggil pemegang `TESTER_ADMIN_TOKEN` (:121-123). Itu operator sendiri.
- **Kelas:** error handling / operasional. **Rute:** standard. Nggak ada eskalasi.

### Step 1-3
- Data flow: header `x-admin-token` → dibandingkan persis dengan secret (:123) → select (service_role, tepercaya) → error dibuang (K1) → respon sukses palsu.
- Exploitability: penyerang tanpa token dapet 401 sebelum baris ini. Penyerang nggak bisa bikin query gagal (nggak ada input yang masuk ke query: status & limit itu konstanta).
- Dampak: admin salah info. Tester nggak dikirimi undangan sampai admin coba lagi. Datanya tetap aman (status nggak berubah). Robustness doang.

### Step 4 — PoC
`poc.mjs`: `POS select gagal {"resp":{"ok":true,"terkirim":0,"total":0},"status":"baru","terkirimKe":[]}`. Negative: `NEG normal … "terkirim":1,"total":1`.

### Step 5 — Devil's advocate (13)
1. Non-celah: cuma pelaporan. 2. Dev: tool internal, dijalankan manual. 3. Konteks: gate token di :123. 4. Pola doang: iya, dampaknya kecil. 5. Token mencegah akses publik. 6. Penyerang nggak ngontrol. 7. n/a. 8. Nggak bisa dieksploitasi. 9. n/a. 10. n/a. 11. Bukan celah. 12. Nggak. 13. Dicek ulang :119-137.

### Step 6 — Gate
| Gate | Hasil |
|---|---|
| 1 | PASS |
| 2 | **FAIL** — di balik token admin, input konstan |
| 3 | **FAIL** — operasional |
| 4 | PASS |
| 5 | PASS |
| 6 | PASS |

**BUG E-8 FALSE POSITIVE — Info (operasional).** Fix: `const { data, error } = …; if (error) return json({ error: 'gagal-baca' }, 500);`.

---

## BUG E-9 — `supabase/functions/daftar-tester/index.ts:130` update status admin tanpa cek error → `ok++` + email dobel nanti

### Step 0
- **Klaim:** update `status:'terkirim'` gagal → nggak throw (K1) → `catch` :132 nggak jalan → `ok++`. Baris tetap `baru`/`gagal` → batch berikutnya ngirim email TestFlight lagi ke alamat yang sama.
- **Threat model:** admin-gated. **Kelas:** robustness / duplicate side-effect. **Rute:** standard.

### Step 1-3
- Data flow: `r.id` (dari DB, tepercaya) → update service_role → error dibuang.
- Exploitability: penyerang nggak bisa memicu kegagalan update (nggak ada input penyerang di query, dan cabangnya di balik token). Kalau pun DB error terus, efeknya email dobel ke **pendaftar sah** (maks 200/batch), tiap kali admin menjalankan batch.
- Amplifikasi: nggak ada. Jumlah email = jumlah batch yang dijalankan admin × baris yang gagal di-update.
- Dampak: email dobel + hitungan salah. Bukan RCE/privesc/disclosure. Link TestFlight-nya memang publik.

### Step 4 — PoC
`poc.mjs`: `POS update gagal {"resp":{"ok":true,"terkirim":1,"total":1},"status":"baru","terkirimKe":["x@y.id"]}`. Status tetap `baru` → diambil lagi di batch berikutnya. Negative: `NEG normal … "status":"terkirim"`.

### Step 5 — Devil's advocate (13)
1-2. Penulis ngira supabase-js throw, kebaca dari struktur try/catch. 3. Konteks: token admin. 4. Pola nyata, dampak kecil. 5. n/a. 6. Penyerang nggak ngontrol. 7. n/a. 8. Nggak bisa dieksploitasi. 9-10. n/a. 11. Bukan celah. 12. Nggak. 13. Dicek ulang :127-135. Catatan: update `gagal` di :133 juga dibuang, tapi `baru`/`gagal` diperlakukan sama oleh selector :125, jadi nggak ngaruh.

### Step 6 — Gate
| Gate | Hasil |
|---|---|
| 1 | PASS |
| 2 | **FAIL** |
| 3 | **FAIL** — operasional (email dobel) |
| 4 | PASS |
| 5 | PASS |
| 6 | PASS |

**BUG E-9 FALSE POSITIVE — Info/Rendah (reliabilitas).** Fix: `const { error: eu } = await …; if (eu) throw eu;` di dalam `try`, biar `ok++` cuma kalau sukses (dan catatan error masuk lewat :133).

---

## BUG E-10 — `supabase/functions/daftar-tester/index.ts:173` update `terkirim` jalur publik tanpa cek error

### Step 0
- **Klaim:** setelah `kirim(email)` sukses, update status gagal → baris tetap `baru` → batch admin berikutnya ngirim ulang.
- **Threat model:** endpoint publik, tapi penyerang cuma ngontrol `email`, `sumber`, header IP. Nggak ngontrol sukses/gagalnya update.
- **Kelas:** robustness. **Rute:** standard.

### Step 1-3
- Data flow: `baris.id` (hasil upsert, tepercaya) → update → error dibuang → respon `{ok:true}` (sama untuk sukses/gagal, sengaja anti-enumerasi).
- Exploitability: penyerang nggak bisa bikin update gagal. Kuota pendaftaran dihitung dari `dibuat` (:149, :155), bukan `status`, jadi status yang macet di `baru` **nggak** ngebuka bypass rate-limit. Upsert `ignoreDuplicates` (:162) bikin daftar ulang email yang sama nggak ngirim lagi lewat jalur publik.
- Dampak: maksimal satu email dobel per baris yang kena, cuma pas admin jalanin batch. Operasional.

### Step 4 — PoC
Pseudocode: `kirim OK → update {error} → dibuang → status 'baru' → (nanti) admin batch :125 pilih lagi → kirim kedua`. Logika batch-nya sama dengan yang dibuktikan di E-9 (`poc.mjs`, status tetap `baru`). Executable terpisah di-skip karena isinya identik. Negative: update sukses → `terkirim` → nggak dipilih :125.

### Step 5 — Devil's advocate (13)
1. Pola error-handling. 2. Dev ngira throw. 3. Rate limit pakai `dibuat`, sudah dicek. 4. Nyata, kecil. 5. `ignoreDuplicates` mencegah pengiriman berulang dari publik. 6. Penyerang nggak ngontrol kegagalan. 7. n/a. 8. Nggak bisa dieksploitasi. 9-10. n/a. 11. Bukan celah. 12. Nggak. 13. Dicek ulang :143-178.

### Step 6 — Gate
| Gate | Hasil |
|---|---|
| 1 | PASS |
| 2 | **FAIL** — penyerang nggak bisa memicu |
| 3 | **FAIL** — email dobel |
| 4 | PASS |
| 5 | PASS |
| 6 | PASS |

**BUG E-10 FALSE POSITIVE — Info.** Fix: cek `error`, log-kan, dan simpan `catatan` biar admin tahu.

---

## Exploit chains

1. **E-4/E-1 (sesi tertukar) → `auth.ts:366` hapus-akun nyasar ke identitas anonim — Sedang (privasi/kepatuhan), bukan celah yang bisa dipicu penyerang.**
   Prekondisi jalan (a) atau (b): app masih nganggep user = akun email U, tapi sesi supabase-js = anonim A. User pilih "Hapus akun": `hapusAkun` (`!u.local`) → `functions.invoke('hapus-akun')` bawa token **A** → server `getUser` = A → `deleteUser(A)` → 200 → klien nganggep sukses (:366-367 cek `error`, dan memang nggak ada error) → wipe lokal + signOut. **Akun U dan semua script-nya tetap ada di server**, padahal user udah dikonfirmasi "akun terhapus". Ini nabrak janji App Store 5.1.1(v) dan hak hapus data. Server berperilaku benar. Salahnya ada di klien yang nggak memastikan identitas.
   Jalan (b) cukup alami: logout di iPad (scope global, K6) → di iPhone yang masih kebuka, user pakai AI (`tokenSesi` bikin A) → lalu hapus akun di iPhone.
   Fix: sebelum invoke di cabang `!u.local`, wajib `getSession()` dengan `session.user.id === u.id && !is_anonymous`. Kalau nggak cocok, minta login ulang. Server boleh nerima `expected_uid` di body dan nolak kalau ≠ uid token. **Batch C/D (yang megang auth.ts:366/372-375 dan hapus-akun) sebaiknya cek silang rantai ini.**
2. **E-4/E-1 → E-2:** hapus script nggak nyampe server. Sudah dibahas di E-2 (Rendah).
3. **E-5 + rantai 1:** nggak nyambung. E-5 butuh sesi U yang masih tersimpan, sedangkan rantai 1 butuh sesi U udah diganti.
4. **E-8/E-9/E-10:** gabungannya tetap operasional (email dobel/laporan salah). Nggak ada rantai keamanan.

Akar bersama (K9) layak satu perbaikan: listener `onAuthStateChange` yang nyamain `state.user`/`sync.uid` dengan sesi supabase-js (SIGNED_OUT → logout app; user id beda atau `is_anonymous` padahal app akun remote → hentikan sync + logout), plus `tokenSesi` dilarang bikin sesi anonim saat app login sebagai akun remote.

---

## Ringkasan

| Bug | Lokasi | Verdict | Severity |
|---|---|---|---|
| E-1 | sync.ts:141 | FALSE POSITIVE (celah); bug integritas nyata | Rendah (reliabilitas) |
| E-2 | sync.ts:146 | FALSE POSITIVE (celah); hapus nggak nyampe server | Rendah (integritas/privasi) |
| E-3 | sync.ts:183 | FALSE POSITIVE | Info |
| E-4 | llm.ts:88 | FALSE POSITIVE (celah); sesi akun ketimpa anonim, terbukti di auth-js asli | Rendah (auth-state) |
| E-5 | auth.ts:301 | **TRUE POSITIVE** | **Rendah** |
| E-6 | auth.ts:265 | FALSE POSITIVE | Info |
| E-7 | auth.ts:342 | FALSE POSITIVE | Info |
| E-8 | daftar-tester:125 | FALSE POSITIVE | Info |
| E-9 | daftar-tester:130 | FALSE POSITIVE | Info/Rendah (reliabilitas) |
| E-10 | daftar-tester:173 | FALSE POSITIVE | Info |
| Rantai 1 | E-4/E-1 → auth.ts:366 | bug nyata, bukan celah penyerang | Sedang (privasi/kepatuhan App Store 5.1.1) |

Hitungan: **1 TRUE POSITIVE, 9 FALSE POSITIVE.** E-1, E-2, E-4, E-9 dan rantai 1 tetap layak diperbaiki sebelum rilis.

Koreksi terhadap laporan variant: rekomendasi #6 (`signOut({scope:'local'})` sebagai fallback) nggak nutup E-5, karena jalur `sessionError`-nya sama. Lihat perbaikan di E-5.
