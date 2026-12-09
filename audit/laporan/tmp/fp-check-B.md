# fp-check batch B: RLS, role, DB, Storage

Tanggal 2026-12-08, branch `audit/ui-ux`. Metode: skill Trail of Bits `fp-check` 1.0.5 (SKILL.md + 6 referensi dibaca penuh). Semua read-only. Tidak ada request ke Supabase live / affili.id, tidak ada panggilan OpenAI.

**PoC eksekusi:** `which postgres psql pg_ctl initdb` kosong semua, Docker nggak ada, PGlite nggak ada di `node_modules`. Aturannya nggak boleh install, jadi **PoC executable dilewati**. Gantinya: PoC SQL/curl sebagai teks (siap dijalankan user di DB lokal / project staging), plus negative PoC. Semantik Postgres yang dipakai (RLS + `INSERT ... ON CONFLICT DO UPDATE`, CHECK di dalam trigger) itu perilaku Postgres yang terdokumentasi, bukan tebakan. Yang tergantung konfigurasi live ditandai **[LIVE?]**.

**Agent plugin:** bug yang di-route deep (SE-3, SE-21) dikerjain inline fase per fase, tanpa spawn `data-flow-analyzer`/`exploitability-verifier`/`poc-builder`. Bukti per fase tetap ditulis di bawah.

## Ringkasan

| Bug | Verdict | Tingkat | Inti |
|---|---|---|---|
| SE-3 / L2 | **TRUE POSITIVE** | **Sedang** | Sesi anonim (dan akun beneran gratisan) bisa ngegembungin tabel + Storage tanpa batas jumlah. Ada kolom tanpa batas panjang (`sasaran`, `foto_path`, `id`, elemen `hashtag`). Storage bisa jadi hosting gratis lewat signed URL. Kalau plan free, DB penuh = project read-only buat semua user |
| SE-4 | FALSE POSITIVE (hardening, Info) | Info | Belum ada fungsi yang kebuka sekarang. Semua fungsi SECURITY DEFINER udah di-revoke. Celahnya laten, cuma muncul kalau nanti ada yang lupa nulis `revoke` |
| SE-11 | FALSE POSITIVE (desain, Info) | Info | Penyerang nggak bisa tahu id korban (13 karakter, nggak pernah keluar dari RLS). Oracle-nya cuma bocor 1 bit soal string acak. Ada jalur tabrakan alami di `pindahLokal`, tapi itu reliabilitas |
| SE-12 | FALSE POSITIVE (Info) | Info | Cuma bisa ngerusak cursor sinkron akun sendiri. Client sekarang nggak pernah ngirim `updated_at` |
| SE-21 | FALSE POSITIVE sebagai celah keamanan, **bug reliabilitas nyata** | Rendah (reliabilitas) | Nggak ada penyerang yang bisa nyuntik baris racun ke batch orang lain. Tapi satu baris invalid emang bikin semua backup script macet selamanya, dan ini bisa berujung data hilang kalau HP hilang |
| handle_new_user | FALSE POSITIVE (Info) | Info | Nggak ada SQL dinamis, jadi nggak ada injeksi. Nama >60 bikin signup orang itu sendiri gagal (500). Efek sampingnya: user Google yang namanya >60 karakter nggak bisa daftar |

Hitungan: **1 TRUE POSITIVE, 5 FALSE POSITIVE** (2 di antaranya tetap layak diperbaiki sebagai reliabilitas: SE-21 dan nama >60 di handle_new_user).

---

## Tabel hak akses lengkap per role (keadaan akhir setelah 0001 sampai 0007 jalan berurutan)

Legenda: ✅ = punya hak, ❌ = dicabut / tidak ada, RLS = baris dibatasi policy. `service_role` punya atribut BYPASSRLS (atribut platform Supabase, nggak dideklarasi di repo **[LIVE?]**).

### Tabel `public`

| Objek | RLS | anon | authenticated | service_role | Sumber |
|---|---|---|---|---|---|
| `chat_kuota` | ON, 0 policy | ❌ (0004 L10) | ❌ (0004 L17) | ALL (0006 L9) | 0001 L40 |
| `laporan` | ON, 0 policy | ❌ (0004 L10) | ❌ (0004 L17) | ALL (0006 L9) | 0001 L41 |
| `profil` | ON, policy `profil sendiri` TO authenticated, `uid = id` | ❌ (0004 L10) | SELECT/INSERT/UPDATE/DELETE semua kolom + RLS (0004 L21-22) | ALL (0006 L9) | 0003 L12-13 |
| `script` | ON, `script sendiri` TO authenticated, `uid = user_id` | ❌ | S/I/U/D semua kolom + RLS | ALL | 0003 L14-15 |
| `simpanan` | ON, `simpanan sendiri` TO authenticated, `uid = user_id` | ❌ | S/I/U/D semua kolom + RLS | ALL | 0003 L16-17 |
| `ai_kuota` | ON, 0 policy | ❌ (0005 L33, + default 0004 L12) | ❌ (0005 L33) | ALL (0006 L9, 0006 jalan setelah 0005) | 0005 L31 |
| `ai_kuota_global` | ON, 0 policy | ❌ | ❌ | ALL | 0005 L32 |
| `tester` | ON, 0 policy | ❌ (0007 L26) | ❌ (0007 L26) | ALL (0007 L27, + default 0006 L27) | 0007 L25 |

### Sequence

| Objek | anon | authenticated | service_role |
|---|---|---|---|
| `tester_id_seq` (identity, 0007) | ❌ (default 0004 L13, kalau role pembuatnya sama) | **tidak dicabut**: dapet hak dari default privilege Supabase kalau masih ada **[LIVE?]**. Nggak bisa dipakai: `nextval` ada di `pg_catalog`, PostgREST nggak ngebuka RPC ke situ, dan identity `generated always` | ✅ (default 0006 L28) |

### Fungsi `public`

| Fungsi | SECDEF | PUBLIC | anon | authenticated | service_role | Catatan |
|---|---|---|---|---|---|---|
| `set_updated_at()` | tidak | ✅ (default Postgres, **nggak pernah di-revoke**) | ✅ kemungkinan (default Supabase) **[LIVE?]** | ✅ kemungkinan **[LIVE?]** | ✅ lewat PUBLIC | Fungsi trigger. Dipanggil langsung pasti error `trigger functions can only be called as triggers`. Bukan SECDEF. **Aman** |
| `handle_new_user()` | **ya** | ❌ (0003 L6) | ❌ | ❌ | ❌ eksplisit (nggak perlu, trigger tetap jalan) | Lihat bagian handle_new_user |
| `rls_auto_enable()` | ? (bikinan dashboard) | ❌ (0003 L7) | ❌ | ❌ | ? **[LIVE?]** | Nggak ada di repo. 0003 bakal error kalau fungsinya nggak ada |
| `pakai_kuota(uuid,int)` | ya | ❌ (0001 L68) | ❌ | ❌ | ✅ (0006 L15-24) | `uid` dari parameter, jadi wajib tertutup. Sudah tertutup |
| `sapu_kuota()` | ya | ❌ (0001 L84) | ❌ | ❌ | ✅ | |
| `pakai_ai(uuid,int,int)` | ya | ❌ (0005 L70) | ❌ | ❌ | ✅ (0006 L11) | `uid` dari parameter, sudah tertutup |
| `sapu_ai()` | ya | ❌ (0005 L87) | ❌ | ❌ | ✅ (0006 L12) | |
| *fungsi baru nanti* | - | **✅ default Postgres** | **✅ default Supabase [LIVE?]** | **✅ default Supabase [LIVE?]** | ✅ (0006 L29) | Inilah SE-4 |
| *tabel baru nanti* | - | - | ❌ (0004 L12, cuma kalau dibuat role yang sama) | **✅ default Supabase kalau "auto-expose" masih nyala [LIVE?]** | ✅ (0006 L27) | 0005/0007 nutup manual per tabel |

### Storage

| Objek | anon | authenticated | service_role |
|---|---|---|---|
| bucket `foto` (private, 5 MiB, MIME jpeg/png/webp/heic) | ❌ (nggak ada policy TO anon) | SELECT/INSERT/UPDATE/DELETE di `storage.objects` kalau segmen pertama `name` = uid, **di kedalaman berapa pun** (0003 L18-20). Bisa `createSignedUrl` (butuh SELECT, ada) | bypass (Storage API pakai kunci admin) |
| `storage.buckets` | ❌ di repo | ❌ di repo (nggak bisa bikin/ubah bucket) | ✅ |
| policy lain di `storage.objects` (dari dashboard) | **[LIVE?]** | **[LIVE?]** | - |

### Trigger di `auth.users`

`on_auth_user_created` → `handle_new_user()` (SECDEF, owner kemungkinan `postgres`) jalan tiap ada baris baru di `auth.users`, **termasuk user anonim**.

---

## Step 0 untuk semua bug (batch triage)

| Bug | Klaim (ditulis ulang) | Kelas | Ancaman | Route |
|---|---|---|---|---|
| SE-3 | Siapa pun yang pegang anon key publik bisa bikin sesi anonim, terus nulis baris tanpa batas jumlah ke `script`/`simpanan`/`profil` dan upload file 5 MiB tanpa batas ke `foto/<uid>/`. Akibatnya biaya / kapasitas habis, dan Storage bisa jadi hosting gratis | DoS (resource exhaustion) + Logic (A1: anonim = akun penuh) | Penyerang remote tanpa akun, cuma butuh anon key (ada di .ipa) | **Deep**: lintas komponen (GoTrue → PostgREST/Storage → Postgres) |
| SE-4 | Default privilege buat fungsi baru nggak dicabut dari PUBLIC/anon/authenticated. Fungsi SECDEF baru yang lupa di-`revoke` langsung bisa dipanggil lewat `/rpc` | Logic / insecure default | Penyerang remote, **tapi butuh fungsi masa depan** | Standard |
| SE-11 | `id` script/simpanan itu PK teks global yang dipilih client. Tabrakan lintas user bikin upsert error (sinkron macet), dan error-nya bisa jadi oracle "id ini ada atau nggak" | Logic + info disclosure | User authenticated lain | Standard |
| SE-12 | `updated_at`/`created_at` bisa diisi client waktu INSERT karena trigger cuma `BEFORE UPDATE` | Logic (integritas) | User authenticated | Standard |
| SE-21 | Satu baris yang ditolak server bikin `upsert` satu batch gagal, diulang tiap putaran selamanya | DoS / silent failure, async | Siapa yang bisa ngatur isi batch? | **Deep**: async + retry loop |
| handle_new_user | Trigger SECDEF masukin `raw_user_meta_data->>'name'` (dikontrol client) ke `profil.nama`. Dicurigai bisa injeksi / panjang / disalahgunakan | Injection + DoS | Siapa pun yang bisa signup | Standard |

Dicek di Step 0: nggak ada klaim yang langsung runtuh. SE-12 dan handle_new_user sudah kelihatan "cuma ngerugiin diri sendiri", tapi tetap diverifikasi penuh.

---

## BUG SE-3 / L2: anonim = authenticated untuk tulis tabel + Storage `foto`

### Fase 1: data flow (deep)

**1.1 Trust boundary & alur**
```
[anon key publik di .ipa]                                        (untrusted)
  → POST /auth/v1/signup {} (anonymous)  — GoTrue                [LIVE?] anonymous sign-in ON
       (app sendiri pakai ini: mobile/lib/llm.ts:94, jadi pasti ON di live sekarang)
  → access_token: role=authenticated, sub=<uid baru>, is_anonymous=true
  → handle_new_user: baris profil dibuat (0002 L36-48)
  → POST /rest/v1/script  [array N baris, user_id=<uid>]  — PostgREST
       grant INSERT ke authenticated (0004 L22)                  lolos
       RLS WITH CHECK (select auth.uid()) = user_id (0003 L15)   lolos (uid sendiri)
       CHECK panjang (0004 L30-39)                               lolos kalau tiap kolom di bawah batas
       sasaran, foto_path, id, elemen hashtag: TANPA batas      (A5, A6 di file konteks 04)
  → baris tersimpan permanen
  → POST /storage/v1/object/foto/<uid>/<apa saja>.jpg  — Storage
       policy foto sendiri (0003 L18-20)                         lolos
       file_size_limit 5 MiB, allowed_mime_types (0004 L56-59)   dicek dari Content-Type yang DIKLAIM [LIVE?/eksternal]
  → POST /storage/v1/object/sign/foto/<uid>/x.jpg {expiresIn: besar}  → URL publik bertanda tangan
```
Ada 3 boundary (GoTrue, PostgREST, Storage), makanya di-route deep.

**1.2 Kontrak API:** PostgREST nerima array buat bulk insert, satu request bisa ribuan baris. Batas body ada di gateway Supabase **[LIVE?]**, nggak ada di repo. Policy RLS cuma ngecek kepemilikan, bukan kuota. Postgres CHECK cuma per baris. Nggak ada trigger hitung baris. Nggak ada `is_anonymous` di policy mana pun (dicek ulang di 0003 L12-20, dan grep `is_anonymous` di `supabase/migrations` kosong).

**1.3 Proteksi lingkungan:** rate limit signup anonim di GoTrue (default sekitar 30/jam/IP, **[LIVE?]**). Ini nggak nolong, karena **satu** sesi anonim cukup buat semua penulisan, dan refresh token bikin identitas itu hidup terus. CAPTCHA buat anonymous sign-in **[LIVE?]**, kode app nggak ngirim captcha token (`llm.ts:94`), jadi kemungkinan besar mati. TOAST ngompres teks berulang, tapi penyerang cukup pakai teks acak biar nggak bisa dikompres.

**1.4 Cross-reference:** tabel kuota (`chat_kuota`, `ai_kuota`, `tester`) udah ditutup rapat. Cuma 3 tabel user + `foto` yang kebuka. Isi app: `simpanan` nggak dipakai sama sekali (grep `from('simpanan')` di `mobile/` kosong), Storage juga nggak (grep `storage.from` kosong, `fotoId` lokal saja, `syncMap.ts:46`). Jadi dua permukaan itu kebuka **tanpa satu pun pemakai yang sah**. User anonim nggak pernah disapu (DOSSIER §3.1, SE-10), jadi datanya permanen.

### Fase 2: eksploitabilitas

**2.1 Kontrol penyerang:** penuh atas body request (semua kolom kecuali `user_id` harus = uid sendiri). Anon key memang publik.

**2.2 Batas matematis (per baris `script`):**
```
Constraint 0004: produk<=500, premis<=300, hook+body+reveal+cta+visual<=8000,
                 teks<=10000, caption<=4000, kategori<=60, tone<=60, hashtag<=30 elemen
Tanpa batas:     sasaran, foto_path, panjang tiap elemen hashtag,
                 id (dibatasi cuma oleh btree ~2700 byte per entri index)
1. Kolom yang dibatasi saja: 500+300+8000+10000+4000+120 = 22.920 karakter ≈ 23 KB (ASCII acak)
2. sasaran: text tanpa CHECK → sampai 1 GB per nilai (batas varlena), praktisnya dibatasi body limit gateway [LIVE?]
3. Jumlah baris per user: tidak ada constraint → N tak terbatas
4. Jadi ukuran total = N × (≥23 KB + |sasaran| + |foto_path| + Σ|hashtag_i|), tanpa batas atas  (Q.E.D.)
Storage: M file × 5 MiB, M tak terbatas.
```
Contoh angka: **free plan** Supabase (DB 500 MB, Storage 1 GB) **[LIVE? plan]**. DB penuh kira-kira dengan 500 MB / 23 KB ≈ 22.000 baris ≈ 22 request bulk @1000 baris. Storage penuh dengan sekitar 205 upload. Di **free plan**, DB yang lewat kuota bikin project masuk mode read-only (kebijakan Supabase, eksternal). Artinya sinkron semua user gagal. Di **Pro**, ujungnya tagihan overage.

**2.3 Race:** tidak relevan (nggak ada race di trigger-nya).

**2.4 Adversarial:** yang nyerang nggak perlu bypass apa pun, ini pemakaian API sesuai hak yang dikasih. Kalau anonymous sign-in dimatiin (rencana sebelum submit, memory `anon-ai-kuota`), penyerang tetap bisa pakai akun Google/Apple gratisan. Gesekannya naik, tapi celahnya nggak tertutup. Storage: Content-Type diklaim client. Kalau Storage nggak nge-sniff isi file **[eksternal]**, file apa pun (HTML phishing, exe) bisa masuk sebagai `image/jpeg`, lalu dibagikan lewat signed URL di domain `<project>.supabase.co`.

### Fase 3: dampak

- **3.1 Nyata:** (a) availability: DB penuh → read-only (free) atau biaya (Pro). Ini **permanen**, nggak ada pembersihan. (b) Penyalahgunaan Storage sebagai hosting konten ilegal / phishing di domain project. Ujungnya laporan abuse dan risiko suspend project, artinya **seluruh app mati**. (c) Egress signed URL ditagih ke project. Nggak ada RCE, privesc, atau kebocoran data user lain (RLS isolasi baris tetap utuh).
- **3.2 Primer vs defense-in-depth:** yang gagal di sini kontrol **primer** buat kuota sumber daya. Memang nggak ada kontrol lain yang nahan jumlah. Ini bukan kegagalan lapis kedua.

Catatan Gate 3: definisi gate-nya "RCE/privesc/info disclosure". Celah ini masuk kelas **DoS / resource exhaustion** dari `bug-class-verification.md`. Rasio amplifikasinya besar (request murah, penyimpanan permanen), dan sumber dayanya nggak bisa diklaim balik otomatis. Itu memenuhi syarat "permanent exhaustion" di sana, jadi dianggap dampak nyata, bukan cuma robustness.

### Fase 4: PoC

**4.1 Pseudocode / alur**
```
[anon key] → signup anonim → token authenticated → bulk INSERT script (N besar, teks acak)
            → RLS cek uid=user_id (lolos) → CHECK per baris (lolos) → DB tumbuh tanpa batas
            → upload foto/<uid>/i.jpg (5 MiB × M) → createSignedUrl → hosting publik
```

**4.2 Executable (TEKS, sengaja nggak dijalankan ke live)**: buat staging/lokal milik sendiri:
```bash
# JANGAN ke project produksi. Ganti URL/KEY dengan project staging.
URL=https://<staging>.supabase.co; KEY=<anon key staging>
TOK=$(curl -s "$URL/auth/v1/signup" -H "apikey: $KEY" -H 'content-type: application/json' -d '{}' | jq -r .access_token)
UID=$(echo $TOK | cut -d. -f2 | base64 -d 2>/dev/null | jq -r .sub)
node -e '
const r=()=>require("crypto").randomBytes(6000).toString("base64").slice(0,8000);
const rows=[...Array(500)].map((_,i)=>({id:"x"+Date.now()+i,user_id:process.argv[1],tanggal:"2026-01-01",
  body:r(),teks:r(),caption:r().slice(0,4000),sasaran:r()+r()+r()+r()}));
process.stdout.write(JSON.stringify(rows))' "$UID" > /tmp/rows.json
curl -s -o /dev/null -w '%{http_code}\n' "$URL/rest/v1/script" -H "apikey: $KEY" -H "authorization: Bearer $TOK" \
  -H 'content-type: application/json' -H 'prefer: return=minimal' --data-binary @/tmp/rows.json   # harap 201
head -c 5000000 /dev/urandom > /tmp/x.jpg
curl -s "$URL/storage/v1/object/foto/$UID/a/b/c.jpg" -H "apikey: $KEY" -H "authorization: Bearer $TOK" \
  -H 'content-type: image/jpeg' --data-binary @/tmp/x.jpg                                  # harap 200, isi bukan JPEG
curl -s "$URL/storage/v1/object/sign/foto/$UID/a/b/c.jpg" -H "apikey: $KEY" -H "authorization: Bearer $TOK" \
  -H 'content-type: application/json' -d '{"expiresIn":315360000}'                          # signed URL 10 tahun
```
**SQL setara (buat Postgres lokal dengan stub `auth.uid()`)**:
```sql
create schema auth; create table auth.users(id uuid primary key, raw_user_meta_data jsonb);
create function auth.uid() returns uuid language sql stable as
  $$ select nullif(current_setting('request.jwt.claim.sub', true),'')::uuid $$;
create role anon; create role authenticated; create role service_role bypassrls;
-- jalankan 0001..0007 (stub storage.buckets/objects/foldername + rls_auto_enable() kosong dulu)
insert into auth.users values ('11111111-1111-1111-1111-111111111111','{}');
set role authenticated; set request.jwt.claim.sub='11111111-1111-1111-1111-111111111111';
insert into public.script(id,user_id,tanggal,sasaran)
  select 'r'||g, auth.uid(), current_date, repeat(md5(g::text),100000)    -- sasaran ~3,2 MB/baris
  from generate_series(1,100) g;                                          -- HARAP: sukses, ~320 MB
select pg_size_pretty(pg_total_relation_size('public.script'));
```
**4.3 Unit test:** nggak feasible tanpa Postgres. Bisa dijadikan tes pgTAP nanti: `throws_ok` untuk insert baris ke-(batas+1).

**4.4 Negative PoC (prasyarat):**
- Tanpa token (role `anon`): `POST /rest/v1/script` dengan apikey saja → **401/42501 permission denied** (0004 L10, policy TO authenticated). Jadi butuh sesi.
- Pakai token tapi `user_id` uid orang lain → **42501 new row violates RLS** (0003 L15). Jadi nggak bisa nulis ke akun orang lain.
- Upload ke `foto/<uid-lain>/x.jpg` → ditolak policy.
- Upload 6 MiB → ditolak `file_size_limit`.
Kesimpulannya: celah ini **hanya** soal volume/biaya di namespace milik sendiri. Isolasi antar user tetap utuh.

**4.5** PoC sudah nunjukin kontrol (body penuh), pemicu (bulk insert / upload), dan dampak (ukuran tumbuh tanpa batas). Belum dieksekusi karena aturan.

### Fase 5: devil's advocate (13 pertanyaan)

1. *Penjelasan non-celah?* Developer sengaja ngasih tamu akses biar nanti tamu bisa sinkron. Tapi sekarang tamu nggak sinkron (`sync.ts:200` `user.local`), dan tamu anonim cuma dipakai buat AI. Aksesnya nggak ada gunanya.
2. *Pembenaran developer?* 0004 L27-29 bilang batas ukuran ada biar "satu user nggak bisa ngabisin kuota". Itu cuma per baris. Developer sendiri nganggap ini ancaman, cuma belum nutup dimensi jumlah baris.
3. *Konteks arsitektur yang hilang?* Bisa jadi ada policy / CAPTCHA / plan / spend cap di live **[LIVE?]**. Spend cap Pro bisa membatasi biaya, tapi justru bikin DB jadi terbatas → DoS. Nggak ngilangin celah.
4. *Cuma pola yang kelihatan seram?* Bukan. Alurnya sudah ditelusuri sampai grant, policy, dan constraint, dan memang nggak ada batas jumlah.
5. *Validasi yang ada beneran mencegah?* CHECK membatasi per baris saja, dan bahkan nggak lengkap (`sasaran`/`foto_path` bebas). Jumlah baris nggak dicegah.
6. *Salah asumsi kontrol penyerang?* Bukan. Anon key memang publik dan anonymous sign-in memang dipakai app.
7. *Matematis terbukti?* Ya, lihat 2.2: N tanpa batas atas.
8. *Praktis bisa dieksploitasi?* Ya, cukup curl. Biaya penyerang mendekati nol.
9. *Defense-in-depth vs primer?* Primer. Nggak ada kontrol lain soal kuota.
10. *Proteksi runtime?* Rate limit signup nggak relevan (satu sesi cukup). Body limit gateway cuma memperlambat (butuh lebih banyak request), nggak menghentikan.
11. *Halusinasi?* Kolom tanpa batas dicek ulang di 0004 L30-39: `sasaran` dan `foto_path` memang nggak disebut. Real.
12. *Nolak karena kelihatan nggak mungkin?* Nggak.
13. *Ngarang mitigasi?* Mitigasi yang disebut (rate limit, spend cap, sniffing MIME) semuanya ditandai [LIVE?]. Nggak satu pun diklaim ada.

### Gate review

| Gate | Hasil | Bukti |
|---|---|---|
| 1 Proses | PASS | Fase 1-5 terdokumentasi |
| 2 Reachability | PASS | anon key publik → sesi anonim (dipakai app sendiri, `llm.ts:94`) → grant + policy lolos |
| 3 Dampak nyata | PASS (kelas DoS) | Exhaustion permanen, read-only di free plan, risiko suspend dari konten yang di-host |
| 4 PoC | PASS (teks) | curl + SQL + negative PoC. Belum dieksekusi, alasannya tidak ada Postgres dan larangan request ke live |
| 5 Math | PASS | N tanpa batas atas, kolom tanpa CHECK |
| 6 Lingkungan | PASS | Nggak ada proteksi yang terlihat menghentikan sepenuhnya. Yang [LIVE?] cuma bisa menaikkan biaya serangan |

**BUG SE-3 TRUE POSITIVE**: sesi anonim (dan akun gratis mana pun) bisa ngegembungin DB/Storage tanpa batas dan memakai bucket `foto` sebagai hosting. **Tingkat: Sedang.** Bukan Tinggi, karena data user lain nggak bocor dan nggak berubah. Dampaknya biaya/availability, dan sebagian bergantung plan live.

**Lokasi:** `supabase/migrations/0003_rapikan_keamanan.sql:12-20` (policy tanpa `is_anonymous`), `0004_kunci_akses.sql:22` (grant semua kolom), `0004:30-46` (batas per baris tidak lengkap: `sasaran`, `foto_path`, `id`, elemen `hashtag`), `0004:56-59` + `0002:185-189` (bucket tanpa batas jumlah, kedalaman folder bebas).

**Fix (urutan):**
1. Storage: selama app belum upload, **drop policy** `"foto sendiri"`. Nanti kalau dipakai, pisah per operasi + `RESTRICTIVE` non-anonim:
   ```sql
   drop policy "foto sendiri" on storage.objects;
   ```
2. Tabel: policy RESTRICTIVE yang nolak anonim (tamu memang nggak sinkron):
   ```sql
   create policy "bukan tamu" on public.script as restrictive for all to authenticated
     using ((select coalesce((auth.jwt()->>'is_anonymous')::boolean,false)) = false)
     with check ((select coalesce((auth.jwt()->>'is_anonymous')::boolean,false)) = false);
   -- sama untuk simpanan & profil (profil: cukup for insert/update/delete)
   ```
3. `simpanan` belum dipakai app: `revoke all on public.simpanan from authenticated;` sampai fiturnya ada.
4. Lengkapi CHECK: `char_length(id) <= 64`, `char_length(coalesce(sasaran,'')) <= 300`, `char_length(coalesce(foto_path,'')) <= 200`, panjang elemen hashtag (`array_to_string(hashtag,'') ` ≤ 1500), plus batas jumlah baris per user (trigger `before insert` yang hitung `count(*) where user_id = new.user_id` dan tolak di atas misal 5000).
5. Matikan anonymous sign-in (rencana yang sudah disepakati) + job sapu user anonim lama.

---

## BUG SE-4: default privilege fungsi baru tidak dicabut

### Step 1 data flow
Sumber: role `anon`/`authenticated` lewat `POST /rest/v1/rpc/<fungsi>`. Sink: fungsi di `public` yang EXECUTE-nya masih dipegang PUBLIC/anon/authenticated. Validasi: tiap migrasi nulis `revoke` manual (0001 L68/L84, 0003 L6-7, 0005 L70/L87). Default privilege: 0004 L12-13 cuma tabel/sequence. **Nggak ada** `alter default privileges ... revoke execute on functions` (grep di semua migrasi: cuma 0006 L29 `grant execute ... to service_role`). Postgres sendiri ngasih EXECUTE ke PUBLIC buat setiap fungsi baru (perilaku bawaan Postgres). Supabase juga punya default grant ke anon/authenticated **[LIVE?]**.

**Inventaris fungsi yang ADA (lihat tabel di atas):** keempat fungsi SECDEF ber-parameter / penyapu sudah di-revoke dari public, anon, authenticated. `handle_new_user` dan `rls_auto_enable` juga. Satu-satunya yang masih PUBLIC adalah `set_updated_at()`. Fungsi itu bukan SECDEF, return `trigger`, dan Postgres nolak pemanggilan langsung (`ERROR: trigger functions can only be called as triggers`). Jadi **nol fungsi yang sekarang bisa disalahgunakan**.

### Step 2 eksploitabilitas
Kontrol penyerang ada (siapa pun bisa POST ke `/rpc`). **Tapi nggak ada sink.** Celah baru muncul kalau developer nanti nambah fungsi SECDEF tanpa `revoke`. Itu hipotesis masa depan, bukan kode yang ada.

### Step 3 dampak
Sekarang: nol. Masa depan: bisa serius (bypass RLS lewat parameter `uid`). Ini kegagalan **default aman** (hardening), bukan kontrol primer yang rusak.

### Step 4 PoC
```sql
-- Bukti sifat default (Postgres lokal):
create function public.coba() returns int language sql security definer set search_path='' as $$ select 1 $$;
select has_function_privilege('anon','public.coba()','execute');   -- true (lewat PUBLIC)  -> ini "celah laten"
-- Bukti tidak ada instance sekarang:
select p.oid::regprocedure, has_function_privilege('anon',p.oid,'execute') a,
       has_function_privilege('authenticated',p.oid,'execute') u
from pg_proc p where pronamespace='public'::regnamespace;
-- HARAP: cuma set_updated_at() yang true, dan itu trigger function
select public.set_updated_at();  -- ERROR: trigger functions can only be called as triggers
```
Negative PoC: `POST /rest/v1/rpc/pakai_ai {"uid":...}` dengan token authenticated → 42501 / 404 (0005 L70). Fungsi yang ada aman.

### Step 5 devil's advocate
1. Non-celah: pola "revoke per fungsi" disiplin dan konsisten dipakai di 3 migrasi. 2. Developer: default revoke lupa ditambah, karena 0004 fokus ke tabel. 3. Konteks live: mungkin default Supabase sudah dimatiin (komentar 0006 L3) **[LIVE?]**, tapi PUBLIC tetap default Postgres. 4. Ya, ini pola "kelihatan bahaya". Belum ada sink nyata. 5. Revoke manual memang mencegah semua kasus yang ada sekarang. 6. Kontrol penyerang benar, tapi sink-nya nggak ada. 7. Nggak ada kondisi rentan yang bisa dibuktikan sekarang. 8. Nggak bisa dieksploitasi hari ini. 9. Ini defense-in-depth (default aman), kontrol primernya (revoke per fungsi) utuh. 10. Postgres nolak pemanggilan langsung trigger function. 11. Bukan halusinasi soal default-nya, tapi halusinasi kalau disebut "celah". 12. Bukan nolak karena rumit. Ini memang nggak ada sink. 13. Revoke dicek ulang baris per baris (0001 L68/84, 0003 L6-7, 0005 L70/87).

### Gate
1 PASS · **2 FAIL** (nggak ada fungsi yang bisa dijangkau dan berbahaya) · **3 FAIL** (nol dampak sekarang) · 4 FAIL (PoC cuma bisa nunjukin fungsi buatan sendiri) · 5 N/A · 6 PASS untuk `set_updated_at`, karena Postgres yang ngeblok.

**BUG SE-4 FALSE POSITIVE**: semua fungsi yang ada sudah di-revoke, `set_updated_at` nggak bisa dipanggil. Tetap direkomendasikan sebagai **hardening (Info)**, murah:
```sql
alter default privileges in schema public revoke execute on functions from public, anon, authenticated;
alter default privileges in schema public revoke all on tables    from authenticated;
alter default privileges in schema public revoke all on sequences from authenticated;
revoke execute on function public.set_updated_at() from public, anon, authenticated;
-- kalau migrasi dijalankan role lain: tambahkan "for role postgres"
```
plus tes CI `has_function_privilege('anon', oid, 'execute')` = false untuk semua `prosecdef`.

---

## BUG SE-11: `script.id`/`simpanan.id` PK teks global pilihan client

### Step 1 data flow
Sumber id: `mobile/lib/store.ts:134` `Date.now().toString(36)` (8 karakter sekarang) + `Math.random().toString(36).slice(2,7)` (sampai 5 karakter, bukan CSPRNG). Dipakai di `syncMap.ts:95` → `sync.ts:164` `upsert(..., {onConflict:'id'})`. Server: `id text primary key` (0002 L57, L131), nggak dikaitin ke `user_id`.

Semantik Postgres: `INSERT ... ON CONFLICT (id) DO UPDATE` di mana baris yang konflik milik user lain → baris lama gagal USING policy UPDATE → **error 42501** ("new row violates row-level security policy (USING expression)"), bukan skip (perilaku Postgres terdokumentasi untuk ON CONFLICT DO UPDATE + RLS). `INSERT` biasa → 23505 duplicate key. Dua-duanya bisa jadi oracle.

### Step 2 eksploitabilitas
- **Squatting (bikin sinkron korban macet):** penyerang harus nulis id korban **sebelum** korban upload. Id korban nggak pernah keluar ke user lain (SELECT dibatasi RLS, dan id nggak ada di URL / share, sudah dicek grep di `mobile/lib`). Bagian waktunya bisa ditebak ±detik, tapi bagian acaknya 36^5 ≈ 6×10^7 per milidetik. Squat semua kemungkinan buat satu jendela 1 detik = 6×10^10 baris. **Nggak feasible.**
- **Oracle:** penyerang bisa tahu "apakah id X sudah ada di tabel siapa pun". Isi barisnya nggak bocor, pemiliknya juga nggak. Buat id acak 13 karakter, informasi ini nggak berguna.
- **Tabrakan alami antar user:** butuh milidetik yang sama + 5 karakter acak yang sama. Peluangnya sekitar 1/6×10^7 per pasangan per ms. Bisa diabaikan.
- **Tabrakan alami dalam app (ditemukan saat verifikasi):** `pindahLokal.ts:40-58` nyalin laci tamu ke akun A (L50), baru menghapus laci tamu (L56). Semua error di-`.catch(() => {})` (`auth.ts:314`). Kalau app mati / `removeItem` gagal di antara L50 dan L56/L58, kunci `affili.pindah.v1` dan laci tamu tetap ada. Login berikutnya ke **akun B** di HP yang sama bakal nyalin script yang sama ke B. Akibatnya id yang sama ada di A dan B, dan sinkron B macet selamanya (SE-21). Jendelanya sempit sekali dan **bukan penyerang**, jadi ini reliabilitas.

### Step 3 dampak
Nggak ada kebocoran data, privesc, atau perubahan data orang lain. Oracle cuma 1 bit atas string acak. Dampak macet sinkron cuma terjadi lewat tabrakan alami / bug app (reliabilitas).

### Step 4 PoC
```sql
-- dua user, B squat id milik A
set request.jwt.claim.sub='<A>'; set role authenticated;
insert into public.script(id,user_id,tanggal) values ('abc',auth.uid(),current_date);   -- ok
reset role; set request.jwt.claim.sub='<B>'; set role authenticated;
insert into public.script(id,user_id,tanggal) values ('abc',auth.uid(),current_date)
  on conflict (id) do update set premis = excluded.premis;
-- HARAP: ERROR 42501 new row violates row-level security policy (USING expression) for table "script"
insert into public.script(id,user_id,tanggal) values ('zzz-belum-ada',auth.uid(),current_date)
  on conflict (id) do update set premis = excluded.premis;   -- ok  -> beda respons = oracle 1 bit
```
Negative PoC: B nggak bisa `select ... where id='abc'` (0 baris), jadi id-nya nggak bisa didapat. Prasyarat serangan (tahu id korban sebelum upload) nggak terpenuhi di operasi normal.

### Step 5 devil's advocate
1. Desain id teks itu disengaja buat migrasi data lokal (0002 L54-56). 2. Developer: biar salin apa adanya. 3. Live nggak relevan. 4. Ya, "tabrakan global" kedengarannya seram, tapi nggak bisa dicapai. 5. RLS mencegah baca dan ubah. Yang tersisa cuma error. 6. Penyerang nggak mengontrol id korban. 7. Peluang tebak terbukti kecil (6×10^7 per ms). 8. Nggak praktis. 9. Isolasi primer (RLS) utuh. 10. Tidak ada proteksi lain yang perlu. 11. Kalau ini disebut celah, itu pattern-matching. 12. Pertimbangan Math.random bisa diprediksi: butuh output PRNG HP korban, nggak bisa diamati dari luar. 13. Grep "id dipakai di URL/share" sudah dicek, nggak ada.

### Gate
1 PASS · **2 FAIL** (penyerang nggak bisa dapat id korban) · **3 FAIL** (oracle 1 bit nggak berguna) · 4 PASS (PoC jalan, tapi nunjukin dampak kosong) · **5 FAIL** (peluang tebak ≈ 0) · 6 PASS.

**BUG SE-11 FALSE POSITIVE**: id korban nggak bisa diketahui atau ditebak, dan oracle-nya nggak membuka data apa pun. Rekomendasi Info (dikerjakan bareng SE-21/SE-3): PK `(user_id, id)` + `onConflict: 'user_id,id'`, `check (char_length(id) <= 64)`. Perbaiki juga urutan `pindahLokal` (hapus kunci `pindah` **sebelum** atau atomik bareng penyalinan, atau tandai salinan per akun tujuan).

---

## BUG SE-12: `updated_at`/`created_at` bisa diisi client saat INSERT

### Step 1 data flow
Trigger `set_updated_at` cuma `before update` (0002 L113-115, L142-144). INSERT pakai nilai client, atau `default now()` kalau kosong. Grant semua kolom (0004 L22). Pada jalur upsert yang konflik (DO UPDATE), trigger BEFORE UPDATE jalan, jadi `updated_at = now()`. Client sekarang **nggak ngirim** `updated_at` (`syncMap.ts:35-36` komentar + `keBaris` L94-125 nggak ada field itu). `created_at` memang dikirim dari jam HP (L120) dan itu disengaja (urutan tampilan).

### Step 2 eksploitabilitas
Penyerang cuma bisa nulis baris dengan `user_id = auth.uid()` sendiri (WITH CHECK). Cursor `tarikan` (`sync.ts:175-190`) dihitung dari baris milik sendiri saja (SELECT dibatasi RLS). Jadi `updated_at = 2099` cuma ngerusak cursor **akun penyerang sendiri**. Nggak ada jalur ke data atau cursor user lain.

### Step 3 dampak
Self-harm. Kalau ada client lama / buggy yang ngirim jam HP, itu bug reliabilitas. Client sekarang nggak melakukannya.

### Step 4 PoC
```sql
set role authenticated; set request.jwt.claim.sub='<A>';
insert into public.script(id,user_id,tanggal,updated_at) values ('t1',auth.uid(),current_date,'2099-01-01');
select updated_at from public.script where id='t1';   -- 2099-01-01 (nilai client diterima)
-- negative: di sesi <B> baris t1 tidak terlihat, jadi cursor B tidak terpengaruh
```

### Step 5 devil's advocate (singkat tapi lengkap)
1-2. Developer menganggap app nggak pernah ngirim `updated_at`, dan itu benar. 3. Tidak ada. 4. Pola seram, dampak cuma ke diri sendiri. 5. RLS mencegah dampak lintas user. 6. Penyerang cuma mengontrol datanya sendiri. 7. Nggak ada kondisi lintas user. 8. Nggak ada eksploit yang berguna. 9. Integritas cap waktu itu kenyamanan sinkron, bukan kontrol keamanan. 10. N/A. 11. Kalau disebut celah = pattern-matching. 12. Dicek kemungkinan device kedua yang sama akunnya kena cursor rusak: cuma bisa terjadi kalau pemilik akun sendiri yang nulis. 13. `keBaris` dibaca ulang: memang nggak ada `updated_at`.

### Gate
1 PASS · **2 FAIL** (cuma baris sendiri) · **3 FAIL** (self-harm) · 4 PASS · 5 N/A · 6 PASS.

**BUG SE-12 FALSE POSITIVE**: cap waktu palsu cuma bisa ditulis ke baris milik sendiri, dan client resmi nggak pernah ngirimnya. Hardening Info: trigger `before insert or update` yang memaksa `new.updated_at = now()` (dan kalau mau, `new.created_at = least(new.created_at, now())`).

---

## BUG SE-21: satu baris racun memblok semua upload sinkron

### Fase 1: data flow (deep, async)
`catatPerubahan` (`sync.ts:85-96`) → `kotor` → `putaran` (L139) → semua id kotor jadi satu array `baris` (L157-162) → **satu** `upsert` (L164) → kalau error, `throw` (L165) → `catch` (L127-131) `gagal: true`, `kotor` tetap utuh → dicoba ulang tiap edit / app aktif (L98-104, L225-227), tanpa backoff dan tanpa karantina. Satu statement INSERT itu atomik di Postgres, jadi satu baris gagal = semua gagal.

Sumber baris racun yang mungkin (semuanya dari data HP user sendiri):
- `tanggal: s.date` (L113) kosong / format salah → `date` invalid → 22007.
- `durasi: Math.round(...)` > 2^31-1 → out of range int.
- `jam`/`jam_selesai` bukan `HH:MM` valid → 22007.
- `potong()` pakai `.slice` (UTF-16) bisa motong di tengah pasangan surrogate emoji → lone surrogate di JSON → kemungkinan ditolak PostgREST/Postgres (`unsupported Unicode escape`) **[belum diverifikasi, perilaku parser PostgREST]**.
- Tabrakan id (SE-11, jalur `pindahLokal`).
- Constraint baru di server yang belum disamakan di `BATAS`.

### Fase 2: eksploitabilitas
**2.1 Kontrol penyerang:** isi batch = data di AsyncStorage HP user sendiri. User lain nggak bisa menyuntik baris ke batch korban. Satu-satunya jalur lintas user adalah SE-11 (squat id), dan itu terbukti nggak feasible. **Penyerang: tidak ada.**
**2.2 Math:** P(macet) = 1 kalau ∃ satu baris invalid di `kotor`. Nggak ada batas percobaan.
**2.3 Race:** `jalan`/`lagi` (L114-125) mencegah putaran paralel. Nggak ada race yang relevan.
**2.4:** Dipicu data / bug client, bukan musuh.

### Fase 3: dampak
Bukan celah keamanan. Dampak reliabilitas nyata: script baru ikut nggak ter-backup, user cuma lihat tulisan "gagal" di layar Akun (`AkunScreen.tsx:210`). Kalau HP hilang / app dihapus, script yang nggak pernah naik **hilang**. Ditambah lagi, request upsert yang sama dikirim terus tiap app aktif, jadi boros baterai dan request.

### Fase 4: PoC
```
pseudocode:
  kotor = {A: 1, B: 2, RACUN: 3}         // RACUN.date = ''
  putaran(): upsert([A,B,RACUN]) -> 400 22007 invalid input syntax for type date: ""
             throw -> catch -> gagal=true; kotor tetap {A,B,RACUN}
  tiap AppState 'active' / edit -> ulang -> gagal lagi (selamanya)
  A dan B tidak pernah sampai server.
```
SQL setara: `insert into public.script(id,user_id,tanggal) values ('a',uid,'2026-01-01'),('b',uid,'') ;` → seluruh statement gagal, baris `a` juga nggak masuk.
Unit test PoC: bisa dibuat dengan mock `supabase.from().upsert()` yang balikin error kalau ada baris `tanggal===''`, lalu assert `catatan.kotor` masih memuat id yang valid setelah N putaran. Nggak dibuat karena `sync.ts` mengimpor React Native/AsyncStorage dan nggak ada harness mock di repo. Ini murni read-only.
Negative PoC: kalau semua baris valid, `upsert` sukses dan `kotor` dibersihkan (L169-171). Macet cuma terjadi kalau ada baris invalid.

### Fase 5: devil's advocate
1. Developer sengaja batch biar hemat request, dan sudah memotong kolom (`BATAS`) persis karena tahu risiko ini (`syncMap.ts:50-56`). 2. Pertahanannya: potong di HP. 3. Tidak ada konteks live yang relevan. 4. Bukan cuma pola, alurnya jelas. Tapi ini bukan keamanan. 5. Pemotongan mencegah CHECK panjang, tapi nggak mencegah `tanggal` / `durasi` / `jam` invalid. 6. **Ya**, mengklaim penyerang di sini berarti salah asumsi. 7. Kondisi macet terbukti. Kondisi diserang nggak ada. 8. Nggak bisa dieksploitasi pihak lain. 9. N/A. 10. N/A. 11. Sebagai celah keamanan = halusinasi. Sebagai bug = nyata. 12. Sudah dicek jalur lintas user lewat SE-11: nggak feasible. 13. `catch` di L127 dibaca ulang: memang nggak ada karantina atau backoff.

### Gate
1 PASS · **2 FAIL** (nggak ada penyerang yang mengontrol isi batch) · **3 FAIL** (robustness / kehilangan data, bukan RCE/privesc/disclosure) · 4 PASS · 5 PASS · 6 PASS.

**BUG SE-21 FALSE POSITIVE (keamanan)**: isi batch cuma dari HP pemilik. **Tapi tetap bug reliabilitas, tingkat Rendah, layak diperbaiki sebelum rilis** (target 1000 user, risiko data hilang).
Fix: kalau batch error, ulang per baris (atau bagi dua). Baris yang gagal dikarantina di `catatan.gagal[id] = {kode, pesan}` dan dikeluarkan dari `kotor`, sisanya tetap naik. Tampilkan jumlah script yang nggak bisa naik. Validasi `tanggal`/`jam`/`durasi` di `keBaris`. Pakai potong per code point (`Array.from(s).slice(0,n).join('')`). Tambah backoff.

---

## BUG tambahan: `handle_new_user` (SECURITY DEFINER) mengambil `raw_user_meta_data.name`

### Step 1 data flow
Sumber: `raw_user_meta_data` diisi GoTrue dari `options.data` (client, untrusted) saat `signUp` / `signInAnonymously({options:{data}})`, atau dari klaim IdP (Google `name`) saat OAuth / id-token. Trigger AFTER INSERT di `auth.users` (0002 L45-48) → `insert into public.profil (id, nama) values (new.id, coalesce(new.raw_user_meta_data->>'name',''))` (L39-41). `search_path=''`, semua nama objek fully-qualified.

### Step 2 eksploitabilitas
- **Injeksi SQL:** nggak ada SQL dinamis (`EXECUTE`/`format`). `->>` menghasilkan nilai `text` yang dimasukkan sebagai **nilai**, bukan teks SQL. Mustahil diinjeksi.
- **Hijack search_path:** `search_path=''` + `public.profil` fully-qualified. Aman.
- **Pilihan id:** `new.id` berasal dari GoTrue, bukan client. Nggak bisa bikin profil buat uid orang lain. `on conflict (id) do nothing` nggak bisa menimpa.
- **Panjang:** `profil_nama_panjang check (char_length(nama) <= 60)` (0004 L42). CHECK tetap berlaku di dalam SECDEF. `on conflict do nothing` nggak menelan CHECK violation. Nama >60 → exception → transaksi INSERT `auth.users` batal → signup **orang itu** gagal ("Database error saving new user").
- **Isi berbahaya (kontrol karakter, RTL override, HTML):** cuma disimpan di `profil.nama` milik sendiri. App menampilkan nama dari metadata auth milik sendiri, bukan dari profil orang lain (nggak ada fitur sosial / list user). Nggak ada pembaca lintas user.

### Step 3 dampak
Penyerang cuma bisa menggagalkan signup dirinya sendiri. Efek samping yang sah: **user Google dengan nama tampilan >60 karakter nggak bisa daftar sama sekali**. GoTrue mengisi `name` dari klaim Google ke `raw_user_meta_data.name`. Perilaku mapping-nya eksternal **[LIVE?]**. Juga: nama Apple dikirim belakangan lewat `updateUser` (`auth.ts:265`), yang nggak lewat trigger. Jadi aman.

### Step 4 PoC
```sql
-- injeksi: aman
insert into auth.users(id, raw_user_meta_data) values (gen_random_uuid(), '{"name":"x''); drop table public.script;--"}');
select nama from public.profil order by created_at desc limit 1;   -- string literal apa adanya, tabel utuh
-- panjang: signup sendiri gagal
insert into auth.users(id, raw_user_meta_data) values (gen_random_uuid(), jsonb_build_object('name', repeat('a',61)));
-- ERROR: new row for relation "profil" violates check constraint "profil_nama_panjang" -> baris auth.users ikut batal
```
Negative PoC: nama ≤60 → profil dibuat normal. Uid yang dipakai selalu `new.id`.

### Step 5 devil's advocate
1. SECDEF memang perlu (insert ke tabel ber-RLS dari konteks GoTrue). 2. Developer sudah pasang `search_path=''` + revoke EXECUTE (0003 L6). 3. Mapping klaim Google di GoTrue [LIVE?]. 4. "SECDEF + input user" kedengarannya seram, tapi nggak ada sink dinamis. 5. Nilai di-bind, jadi injeksi mustahil. 6. Penyerang mengontrol `name`, tapi cuma buat dirinya sendiri. 7. Batas 60 terbukti memicu error. 8. Nggak ada eksploit terhadap orang lain. 9. N/A. 10. Postgres memperlakukan nilai sebagai data. 11. Klaim injeksi = halusinasi. 12. Dicek kemungkinan DoS massal: gagalnya per-signup, nggak mempengaruhi user lain. 13. Dibaca ulang L36-43: nggak ada `execute`.

### Gate
1 PASS · **2 FAIL** (cuma bisa ke diri sendiri) · **3 FAIL** (nggak ada dampak lintas user) · 4 PASS · **5 FAIL** untuk injeksi (mustahil) · 6 PASS.

**handle_new_user FALSE POSITIVE**: nggak ada injeksi, uid nggak bisa dipilih, dan error panjang cuma menggagalkan signup sendiri. Perbaikan reliabilitas (Info): potong di trigger supaya signup nggak pernah gagal karena nama:
```sql
values (new.id, left(coalesce(new.raw_user_meta_data->>'name',''), 60))
```
(dan buang karakter kontrol: `regexp_replace(..., '[[:cntrl:]]', '', 'g')`).

---

## Rantai eksploit di batch ini

1. **SE-3 + SE-10 (user anonim nggak pernah disapu) + kolom tanpa batas (`sasaran`/`foto_path`/`id`/elemen `hashtag`) + Storage tanpa batas jumlah.** Satu sesi anonim yang refresh token-nya hidup terus bisa mengisi DB/Storage secara permanen. Ini memperkuat SE-3 yang sudah TP, nggak mengubah tingkatnya. Tapi kalau project di **free plan** **[LIVE?]**, DB yang penuh bikin project read-only, sinkron semua user mati, dan dampaknya naik mendekati Tinggi (DoS total). Cek plan di dashboard.
2. **SE-3 (Storage) + MIME cuma dari Content-Type + `createSignedUrl` tanpa batas expiry.** Bucket jadi hosting file sembarang di domain `*.supabase.co` project ini. Risikonya laporan abuse sampai project disuspend. Masuk ke SE-3.
3. **SE-11 + SE-21.** Tabrakan id bikin sinkron macet permanen. Penyerang nggak bisa memicunya (id korban nggak diketahui), jadi **nggak jadi rantai keamanan**. Ada pemicu alami lewat `pindahLokal.ts:50-58` (gagal di tengah → script tamu tersalin ke dua akun). Ini rantai reliabilitas, layak diperbaiki bareng.
4. **SE-12 + SE-21.** Cursor rusak + batch macet. Dua-duanya cuma ke diri sendiri. Bukan rantai keamanan.
5. **SE-4 + fungsi SECDEF masa depan + L1 (anonim).** Begitu ada fungsi baru yang lupa di-revoke, sesi anonim (atau bahkan tanpa sesi, lewat PUBLIC → anon) bisa memanggilnya. Laten. Tutup dengan default revoke di atas.
6. **handle_new_user + SE-3:** nggak ada rantai. Trigger cuma bikin satu baris profil kecil (nama ≤60, setelan default `{}`) per user. Bloat-nya kalah jauh dibanding jalur `script` langsung.

## Yang perlu dicek di live (tanpa nembak dari audit ini)

- Anonymous sign-in ON? CAPTCHA? Rate limit? (Auth settings)
- Plan Supabase (free → read-only kalau penuh) + spend cap.
- `select * from pg_policies where schemaname in ('public','storage');` → ada policy tambahan dari dashboard?
- `select defaclrole::regrole, defaclobjtype, defaclacl from pg_default_acl;` → default grant ke anon/authenticated masih ada?
- `select p.oid::regprocedure from pg_proc p where pronamespace='public'::regnamespace and has_function_privilege('anon',p.oid,'execute');`
- `select public from storage.buckets where id='foto';` → harus `false` (0002 L180 `on conflict do nothing`).

---

## Fase 4 tambahan: PoC executable (PGlite)

Tanggal 2026-12-09. Ini melengkapi Fase 4 yang tadinya cuma PoC SQL teks. User mengizinkan pasang alat, dengan syarat hanya di folder scratch. PGlite dipasang di sana, **tidak ada apa pun yang di-install di repo**, `package.json` app tidak disentuh, dan `git status` repo tetap bersih setelah tes jalan. Tidak ada request ke Supabase live / affili.id, tidak ada panggilan OpenAI, Simulator tidak dibuka.

### Lingkungan

- Folder: `/private/tmp/claude-501/s/425039439954/scratchpad/fpcheck-B-pg/` (scratch, bisa hilang kalau reboot. Isi file-nya dijelaskan di bawah, jadi bisa dibikin ulang)
- `@electric-sql/pglite` 0.6.3 = **PostgreSQL 19.0** (WASM), Node v22.23.5, runner `node --test`
- Supabase live kemungkinan PG 15/17. Semantik yang diuji (GRANT, RLS + policy, `ON CONFLICT DO UPDATE` + RLS, CHECK di dalam trigger SECDEF, atomisitas statement, default EXECUTE ke PUBLIC) sudah stabil sejak PG 9.5/10, jadi perbedaan versi nggak memengaruhi hasil.
- Migrasi asli `supabase/migrations/0001..0007` dibaca langsung dari repo (`MIG_DIR`) dan dijalankan berurutan **tanpa diubah**. Semuanya jalan tanpa error. Nggak ada ekstensi Supabase yang dibutuhkan (`gen_random_uuid()` sudah bawaan PG13+).

**Cara jalanin ulang**
```bash
cd /private/tmp/claude-501/s/425039439954/scratchpad/fpcheck-B-pg
npm test          # = node --test --test-concurrency=1 test/*.test.mjs   (~70 detik)
# satu file saja:  node --test test/se3.test.mjs
# kalau folder scratch hilang: npm init -y && npm i @electric-sql/pglite, lalu tulis ulang
# stub_supabase.sql + test/*.mjs sesuai uraian di bawah
```

File:
- `stub_supabase.sql`: stub lingkungan Supabase, dijalankan sebelum migrasi
- `test/setup.mjs`: `dbBaru()` (instance baru = stub + 0001..0007 + user anonim A dan B di `auth.users`), `sebagai(db, {role, sub, is_anonymous}, fn)` (meniru PostgREST: `SET LOCAL ROLE` + `set_config('request.jwt.claims', <json>, true)` per transaksi), dan `err()`
- `test/00_migrasi.test.mjs`, `se3.test.mjs`, `se21.test.mjs`, `handle_new_user.test.mjs`, `se4.test.mjs`, `se11_se12.test.mjs`

### Stub yang dipakai (semuanya di `stub_supabase.sql`, bukan bagian repo)

| Stub | Isi | Alasan |
|---|---|---|
| Role | `anon`, `authenticated` (nologin), `service_role` (`bypassrls`) | Role API Supabase |
| Default privilege Supabase "klasik" | `usage on schema public` + `alter default privileges in schema public grant all on tables/sequences/functions to anon, authenticated, service_role` | Ini kondisi **terburuk**. 0004 L6-7 sendiri mencatat anon dulu punya S/I/U/D di semua tabel. Dengan stub ini, tes membuktikan revoke di 0004/0005/0007 tetap menutup semuanya |
| `auth.users` | `id, email, raw_user_meta_data, is_anonymous, created_at` | Cukup untuk FK + trigger `on_auth_user_created` |
| `auth.uid()`, `auth.jwt()`, `auth.role()` | Definisi sama dengan Supabase: baca `request.jwt.claim.*` atau `request.jwt.claims` | Policy 0003 memakai `(select auth.uid())` |
| `storage.buckets`, `storage.objects` | Kolom inti + `path_tokens`. RLS ON, `grant all` ke 3 role (sama seperti Supabase) | 0002 insert bucket, 0003 alter policy, 0004 update limit |
| `storage.foldername(text)` | Definisi plpgsql Supabase (`string_to_array` tanpa elemen terakhir) | Dipakai policy `foto sendiri` |
| `public.rls_auto_enable()` | Fungsi kosong `returns void` | Dibuat dashboard, nggak ada di repo, tapi 0003 L7 me-revoke-nya (tanpa stub 0003 error) |

**Yang TIDAK diemulasi (tetap [LIVE?]/eksternal):** GoTrue (signup anonim, rate limit, CAPTCHA), PostgREST (body limit, parser JSON), Storage API (`file_size_limit`/`allowed_mime_types` ditegakkan di server Storage, bukan di DB; signed URL), plan/kuota disk. Tes Storage di sini hanya menguji lapis DB (`storage.objects` + RLS), yaitu lapis yang dipakai Storage API untuk otorisasi.

### Hasil: 36 tes, 36 lulus, 0 gagal

**00 migrasi:** 0001..0007 jalan di atas stub. Tabel `public` = `ai_kuota, ai_kuota_global, chat_kuota, laporan, profil, script, simpanan, tester`. Bucket `foto` private, `file_size_limit 5242880`, MIME 4 jenis gambar.

**SE-3 / L2 (9 tes, semua lulus)**: sebagai `authenticated` dengan claims `is_anonymous=true`

| Tes | Hasil penting |
|---|---|
| Bulk insert `script` 3000 baris dalam **satu statement**, kolom terbatas diisi penuh dengan teks md5 | Lulus. `affectedRows=3000`, tabel jadi **73 MB** dari satu sesi tamu |
| Bulk insert `simpanan` 3000 baris × 10.000 char | Lulus. Tabel **30 MB** |
| Kolom tanpa CHECK | Diterima: `id` 2000 char, `sasaran` 5.000.000 char, `foto_path` 5.000.000 char, `hashtag` 30 elemen × 100.000 char (total 3.000.000). Kontrol: `premis` 301 char ditolak `23514 script_premis_panjang` (CHECK yang ada memang jalan, cuma nggak lengkap) |
| `storage.objects` bucket `foto` 3000 objek, path `<uid>/a/b/c/d/<n>.jpg`, metadata `mimetype=text/html, size=999999999` | Lulus. Semuanya diterima di lapis DB. Policy cuma cek segmen pertama, kedalaman bebas |
| Policy di `pg_policies` (public + storage) | Keempat policy (`foto sendiri`, `profil sendiri`, `script sendiri`, `simpanan sendiri`) cuma `uid = kolom`. **Nggak ada yang membaca `is_anonymous`** |
| Negative: B baca/ubah/hapus milik A | `{"script":0,"simpanan":0,"objek":0,"upd":0,"del":0,"delObj":0}` |
| Negative: B tulis atas nama A | script/simpanan/storage: `42501 new row violates row-level security policy` |
| Negative: role `anon` | `select`/`insert` script/simpanan: `42501 permission denied for table ...`. Insert `storage.objects`: `42501 new row violates RLS`. Select objects: 0 baris |
| Cek fix usulan (DB terpisah, bukan migrasi repo): policy `RESTRICTIVE "bukan tamu"` | Tamu: `42501 ... policy "bukan tamu"`. Akun biasa (`is_anonymous=false`): OK. Fix #2 terbukti bekerja tanpa merusak user login |

**SE-21 (8 tes, semua lulus)**: query meniru bentuk PostgREST untuk `.upsert(rows,{onConflict:'id'})`: `INSERT ... SELECT FROM json_populate_recordset($body) ON CONFLICT (id) DO UPDATE`. Batch berisi 49 baris valid + 1 baris racun.

| Baris racun | Error | Baris yang masuk |
|---|---|---|
| `tanggal: ''` | `22007 invalid input syntax for type date: ""` | **0** |
| `durasi: 2^31` | `22003 value "2147483648" is out of range for type integer` | **0** |
| `jam: '25:99'` | `22008 date/time field value out of range` | **0** |
| `premis` 301 char (CHECK) | `23514 script_premis_panjang` | **0** |
| lone surrogate `'abc\ud83d'` (emoji terpotong `.slice`) | `22P02 invalid input syntax for type json` | **0** |

Batch yang sama diulang 5 putaran: 5 gagal, 0 baris pernah naik. Negative: batch 50 baris valid → `affectedRows 50`. User B yang mengirim baris ber-`user_id` A → `42501`, jadi pihak lain nggak bisa menyuntik baris racun. Catatan lone surrogate: yang terbukti di sini perilaku **Postgres** (`json` menolak `\ud83d` tanpa pasangan, dan seluruh body ikut ditolak). Apakah PostgREST sudah menolak lebih dulu di parser-nya tetap **[eksternal]**, tapi hasilnya sama-sama satu batch gagal.

**handle_new_user (5 tes, semua lulus)**

| Tes | Hasil |
|---|---|
| `insert into auth.users` dengan `name` 61 char | `23514 new row for relation "profil" violates check constraint "profil_nama_panjang"`. `auth.users` tetap 2 → 2 baris (insert user batal total) |
| Nama Google realistis 68 char | `23514`, gagal juga |
| Negative: nama 60 / `''` / tanpa `name` | Profil dibuat (panjang 60 / 0 / 0) |
| Negative: `name = "x'); drop table public.script;--"` | Disimpan literal, `public.script` masih ada. Nggak ada injeksi |
| Negative: EXECUTE langsung | anon `false`, authenticated `false` |

**SE-4 (7 tes, semua lulus)**

Inventaris EXECUTE (dengan stub default privilege Supabase yang terburuk):
```
rls_auto_enable()               secdef=false anon=false auth=false service=true
pakai_kuota(uuid,integer)       secdef=true  anon=false auth=false service=true
sapu_kuota()                    secdef=true  anon=false auth=false service=true
set_updated_at()                secdef=false anon=true  auth=true  service=true
handle_new_user()               secdef=true  anon=false auth=false service=true
pakai_ai(uuid,integer,integer)  secdef=true  anon=false auth=false service=true
sapu_ai()                       secdef=true  anon=false auth=false service=true
```
- Pemanggilan langsung oleh `anon` dan `authenticated` ke keenam fungsi (`pakai_kuota`, `sapu_kuota`, `pakai_ai`, `sapu_ai`, `handle_new_user`, `rls_auto_enable`) → semuanya `42501 permission denied for function ...`
- `set_updated_at()` sebagai authenticated → `0A000 trigger functions can only be called as triggers`
- Kontrol: `service_role` → `pakai_ai(...)` = `'ok'` (grant 0006 bekerja)
- **Laten (dasar Info):** `create function public.coba_baru() ... security definer` tanpa revoke → `anon` langsung bisa memanggil (hasil `42`), `has_function_privilege('public',...)=true`. Ini terjadi lewat PUBLIC, jadi tetap terbuka **walaupun** default Supabase sudah dimatikan
- Tabel hak akses: anon `false` di 8 tabel. authenticated cuma `profil`, `script`, `simpanan`. TRUNCATE `false` di semua. Tabel hak akses di atas terkonfirmasi

**Koreksi kecil tabel hak akses:** baris `handle_new_user()` kolom service_role di atas ditulis "❌ eksplisit". Faktanya 0003 L6 cuma me-revoke dari `public, anon, authenticated`. Jadi service_role **punya** EXECUTE kalau default privilege Supabase ke service_role aktif (begitu hasil di stub) **[LIVE?]**. Nggak relevan buat keamanan, karena service_role memang kunci admin. Hal yang sama berlaku untuk `rls_auto_enable()`.

**SE-11 dan SE-12 (6 tes, semua lulus)**

| Tes | Hasil |
|---|---|
| SE-11: B `upsert` id `'abc'` milik A | `42501 new row violates row-level security policy (USING expression)`. Baris A utuh (`premis "rahasia A"`, user_id A). Konfirmasi: error, bukan menimpa dan bukan skip |
| SE-11 oracle | Insert biasa id A → `23505 duplicate key ... script_pkey`. Upsert id baru → OK. Beda respons = oracle 1 bit |
| SE-11 negative (dasar FP) | B `select id` cuma dapat `["zzz-belum-ada"]` (miliknya sendiri). Cari `id='abc'` = 0, cari isi = 0. Id korban nggak bisa diketahui |
| SE-12: INSERT `updated_at 2099`, `created_at 1970` | Diterima apa adanya |
| SE-12: upsert jalur konflik | Trigger memaksa `updated_at = now()` (2026-12-09) |
| SE-12 negative (dasar FP) | `max(updated_at)` A = 2099, B = 2026 (nggak terpengaruh). B menulis `updated_at` palsu ke akun A → `42501` |

### Apakah vonis berubah?

**Tidak ada vonis yang berubah.** Rinciannya:
- **SE-3: tetap TRUE POSITIVE, Sedang.** Gate 4 naik dari "PASS (teks)" menjadi **PASS (executable, DB lokal)**. Tamu anonim terbukti bisa menulis tanpa batas jumlah, empat kolom tanpa batas panjang menerima nilai megabyte, dan isolasi antar user tetap utuh. Yang belum terbukti cuma bagian eksternal: signup anonim di GoTrue, body limit PostgREST, enforcement ukuran/MIME dan signed URL di Storage API.
- **SE-21: tetap FP sebagai celah keamanan, bug reliabilitas nyata.** Lima jenis baris racun terbukti menggagalkan seluruh batch. Penanda **[belum diverifikasi]** untuk lone surrogate sekarang **terverifikasi di lapis Postgres**.
- **handle_new_user: tetap FP (Info).** Kegagalan signup untuk nama >60 terbukti, termasuk nama realistis 68 char. Injeksi terbukti nggak ada.
- **SE-4: tetap FP (hardening).** Nol fungsi SECDEF yang bisa dipanggil. Sifat laten via PUBLIC terbukti.
- **SE-11 dan SE-12: tetap FP.** Perilaku yang jadi dasar vonis (RLS menyembunyikan id, error 42501 bukan menimpa, cap waktu palsu cuma ke baris sendiri) terbukti.
- Satu-satunya koreksi: sel service_role untuk `handle_new_user`/`rls_auto_enable` di tabel hak akses (lihat di atas). Ini nggak memengaruhi vonis mana pun.
