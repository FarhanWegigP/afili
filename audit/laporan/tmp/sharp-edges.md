# Audit Sharp Edges: Affili (langkah 3)

**Cakupan:** semua yang diminta (`mobile/lib/**`, `supabase/functions/**`, `supabase/migrations/**`, `mobile/app.json`), plus `mobile/App.tsx` L290-367, `mobile/eas.json` dan `mobile/SUPABASE.md` buat konteks gate DEV dan langkah deploy.
**Cara kerja:** read only. Nggak ada server live atau OpenAI yang dipanggil. Referensi yang kepakai: `lang-javascript.md`, `config-patterns.md`, `auth-patterns.md`. Buat perilaku supabase-js, aku cek langsung di `mobile/node_modules/@supabase/auth-js/src/GoTrueClient.ts`.
**Status validasi:** "Divalidasi" artinya alur kodenya udah aku baca ujung ke ujung di repo. Yang bergantung ke setelan project Supabase yang live aku tandai **Tergantung config live**.

---

## Ringkasan

| ID | Sev | Kategori | Inti |
|---|---|---|---|
| SE-1 | **High** | Dangerous Default / Config Cliff | Rem global AI dipakai bareng, padahal identitas anonim bisa dibikin bebas. Siapa pun bisa matiin AI buat semua user seharian |
| SE-2 | Medium | Config Cliff | `AI_BATAS_*=0` atau negatif diam-diam balik ke default, jadi nggak bisa dipakai buat matiin AI. Desimal atau angka kegedean malah bikin semua AI 500 |
| SE-3 | Medium | Dangerous Default | Sesi anonim punya hak tulis penuh ke `script`/`simpanan`/`profil` dan Storage `foto`, tanpa batas jumlah dan tanpa dibersihin |
| SE-4 | Medium | Dangerous Default | Default privileges buat fungsi baru nggak dicabut dari PUBLIC/anon/authenticated. Tiap SECURITY DEFINER baru harus inget nulis `revoke` sendiri |
| SE-5 | Low | Silent Failure (fail-open) | `llm` lanjut kalau status kuota bukan 'user'/'global'. `pakai_ai` dengan batas NULL balikin 'ok' |
| SE-6 | Low | Dangerous Default | `is_anonymous` nggak ada, hasilnya dapet jatah akun (200), bukan tamu |
| SE-7 | Low | Dangerous Default | Pesan error OpenAI diterusin mentah ke pemegang token mana pun, termasuk anonim |
| SE-8 | Low (jadi Medium begitu ada upload) | Silent Failure | `hapus-akun` tetap `{ok:true}` walau foto gagal dihapus atau ada di subfolder |
| SE-9 | Low | Config Cliff (auth) | Hapus akun cuma butuh access token, tanpa re-auth |
| SE-10 | Low | Silent Failure | Hapus akun tamu nggak pernah ngecek hasil `hapus-akun`, jadi user anonim tertinggal |
| SE-11 | Low | Primitive / Stringly-typed | `script.id`/`simpanan.id` itu teks global pilihan client. Kalau tabrakan atau di-squat, semua upload perangkat itu macet selamanya, dan error-nya bisa dipakai nebak id ada atau nggak |
| SE-12 | Low | Dangerous Default | `updated_at`/`created_at`/`deleted_at` bisa diisi client waktu INSERT (trigger cuma jalan di UPDATE) |
| SE-13 | Low | Auth / Silent Failure | Token admin `daftar-tester`: banding nggak constant-time, nggak ada panjang minimum, nggak ada rate limit. Cek per-IP lolos kalau query-nya error. IP diambil dari XFF |
| SE-14 | Low | Config Cliff | "Skip nonce check" buat Google berlaku ke seluruh project |
| SE-15 | Low | Dangerous Default | Refresh token disimpan polos di AsyncStorage |
| SE-16 | Low | Silent Failure | Penanda pindah tamu nggak pernah dibatalin. Script tamu bisa nyasar ke akun siapa pun yang login berikutnya |
| SE-17 | Low | Config Cliff | Deep link `affili://dev/*` (termasuk `kosong`) aktif di build development/internal |
| SE-18 | Low | Stringly-typed | `gaya` teks bebas masuk system message. `kategoriDef` lookup ke plain object (kena kunci prototype) |
| SE-19 | Low | Silent Failure | `periksaJawaban` bisa throw di luar try setelah jatah kepotong |
| SE-20 | Low | Dangerous Default | CORS `*` di `llm` nggak diperlukan app native |
| SE-21 | Low | Silent Failure | Sinkron: satu baris rusak bikin semua upload gagal selamanya, cuma kelihatan dari `status.gagal` |

Nggak ada temuan Critical. Default yang paling kepake (login, RLS, kunci OpenAI di server, PKCE/nonce) udah benar.

---

## Temuan

### SE-1: Rem global AI dipakai bareng, identitas anonim bisa dibikin bebas (High)
- **Kategori:** Dangerous Default / Configuration Cliff
- **Lokasi:** `supabase/functions/llm/index.ts:45-48` (default `tamu 60`, `global 5000`), `:134-142`. `supabase/migrations/0005_ai_kuota.sql:45-68`. Anonymous sign-in wajib ON menurut `mobile/SUPABASE.md:68-69`. `mobile/lib/llm.ts:92-108` (`signInAnonymously`).
- **Edge/misuse (Scoundrel):** pakai anon key publik dari bundle app. Panggil `POST /auth/v1/signup` (anonim) sekitar 84 kali, lalu tiap token nembak `llm` 60 kali. Totalnya 5000, dan itu langsung nyentuh `ai_kuota_global`.
- **Akibat:** setelah itu semua user, termasuk akun beneran, dapet `kuota_global` 503 ("AI tidak tersedia") sampai `current_date` ganti. Penahan pembuatan akun anonim cuma rate-limit bawaan GoTrue per IP (SUPABASE.md:106-107 ngakuin belum ada CAPTCHA). Kalau ganti IP, ini gampang. Satu rem dipakai bareng tamu dan akun, jadi rem yang niatnya ngebatesin tagihan sekaligus jadi tombol DoS.
- **Divalidasi:** ya, untuk kode. Urutan per-user lalu global (0005 L53-65) dan pemetaan 503 di client (`llm.ts:165-168`) udah aku baca. Status anonymous sign-in di project live: **tergantung config live**.
- **Catatan:** rencana di memori ("AI wajib login, matikan anonymous sign-in") nutup jalur anonim. Tapi kalau signup email/password lewat `/auth/v1/signup` hidup dengan autoconfirm, 25 akun x 200 tetap bisa ngabisin 5000. Status provider Email belum bisa aku cek.
- **Fix:** pisahin anggaran global jadi dua (`ai_kuota_global` per `jenis` tamu/akun), dengan rem tamu jauh lebih kecil. Matiin anonymous sign-in atau pasang CAPTCHA (Turnstile/hCaptcha di GoTrue). Tambah batas per IP/perangkat di `llm`. Pertimbangin juga minimal umur akun buat jatah penuh.

### SE-2: `angka()` ngubah 0, negatif, dan typo jadi default diam-diam (Medium)
- **Kategori:** Configuration Cliff (zero/negative/NaN semantics)
- **Lokasi:** `supabase/functions/llm/index.ts:38-41`, dipakai di L46-48 dan L58-63. `supabase/functions/daftar-tester/index.ts:22`.
- **Edge input dan akibat:**
  - `AI_BATAS_TAMU=0` atau `AI_BATAS_GLOBAL=0` (operator mau matiin AI darurat) jadi `n > 0` false, lalu **balik ke 60/5000**. Rem darurat nggak bisa ditarik, dan nggak ada log apa pun.
  - `-1`, `""`, `"5OOO"` (typo huruf O) juga diam-diam jadi default.
  - `AI_BATAS_AKUN=1.5` atau `1e10` lolos `isFinite && >0`, lalu dikirim sebagai JSON number ke parameter `int`. Kemungkinan besar PostgREST/Postgres nolak (`invalid input syntax for type integer` / out of range), jadinya `errKuota` dan **semua panggilan AI 500**. Ini fail-closed, tapi tetap jurang config: satu nilai salah, AI mati total. (Cara PostgREST mengoersi angka ini belum diverifikasi.)
  - `OPENAI_TEMPERATURE=0` nggak bisa dipakai (jadi 1). Ini fungsional, bukan celah.
  - `TESTER_BATAS_HARIAN` maknanya beda lagi: `0` jadi 50, `-1` **blokir semua pendaftar** (karena `harian >= -1` selalu true), `1e9` praktis tanpa batas.
- **Divalidasi:** ya untuk JS. Bagian koersi PostgREST belum diverifikasi.
- **Fix:** satu parser bersama yang `Number.isInteger`, punya rentang eksplisit (misal `0 <= n <= 100000`), dan **menolak start (throw) atau log keras** kalau nilainya nggak valid. Jadikan `0` artinya "mati" secara eksplisit, dan tangani di handler sebelum RPC.

### SE-3: Anonim = authenticated buat tulis data dan Storage (Medium)
- **Kategori:** Dangerous Default
- **Lokasi:** `0002_data.sql:155-189`, `0003_rapikan_keamanan.sql:12-20` (policy `to authenticated` tanpa cek `is_anonymous`), `0004_kunci_akses.sql:22`, `:56-59` (5 MiB per file, jumlah file bebas).
- **Misuse:** token anonim yang dibikin bebas bisa langsung `POST /rest/v1/script` (baris sampai sekitar 30 KB teks), `simpanan` (10k), dan upload gambar 5 MiB tanpa batas jumlah ke `foto/<uid>/`. App memang nggak sinkron buat tamu (`sync.ts:200`), tapi itu cuma pilihan client.
- **Akibat:** database dan Storage bisa digembungin dengan biaya nol, dari identitas yang nggak pernah dibersihin. User anonim yang ditinggal (lihat SE-10, DOSSIER 3.1) nggak pernah lewat `hapus-akun`, jadi objeknya tinggal selamanya.
- **Divalidasi:** ya (policy + grant + bucket). Ada atau nggaknya policy tambahan di live: belum diverifikasi.
- **Fix:** di policy tulis tambahin `and coalesce((select auth.jwt()->>'is_anonymous')::boolean, false) = false` (pola restrictive policy dari Supabase). Selama app belum upload foto, hapus dulu policy tulis Storage (`for all` jadi nggak ada sama sekali). Tambah batas jumlah baris per user (trigger atau cek count). Jadwalkan juga pembersihan user anonim lama.

### SE-4: Default privileges fungsi baru masih terbuka (Medium)
- **Kategori:** Dangerous Default (pola "inget revoke")
- **Lokasi:** `0004_kunci_akses.sql:12-13` cuma nyabut default **tabel/sequence** dari `anon`. `0006_hak_service_role.sql:29` nambah `grant execute on functions to service_role`, tapi nggak ada `revoke execute on functions from public, anon, authenticated`. Polanya ada di 0001 L68/L84, 0003 L6-7, 0005 L70/L87: tiap fungsi harus ditulisin `revoke` manual.
- **Misuse (Lazy Developer):** bikin `create function public.reset_kuota(uid uuid) ... security definer` dengan copy-paste dari 0005 tapi lupa baris `revoke`. Postgres ngasih EXECUTE ke PUBLIC secara default, dan Supabase biasanya juga ngasih ke `anon`/`authenticated`. Hasilnya fungsi itu langsung bisa dipanggil lewat `/rest/v1/rpc/...` oleh siapa aja yang pegang anon key.
- **Akibat:** jalan pintas lewat RLS, atau penulisan kuota/data atas nama user lain lewat parameter `uid`.
- **Divalidasi:** dari repo, ya. Default privileges project live: **belum diverifikasi** (DOSSIER §6 nyatat ini sebagai asumsi yang nggak ditegakkan). Semua fungsi yang ada **sekarang** udah di-revoke dengan benar.
- **Fix:** di migrasi baru, `alter default privileges in schema public revoke execute on functions from public, anon, authenticated;` (dan `for role postgres` kalau perlu). Buat tabel, tambah juga `revoke ... on tables from authenticated`, lalu grant eksplisit per tabel. Bisa ditambah tes CI yang query `pg_proc` + `has_function_privilege('anon', ...)`.

### SE-5: Cek status kuota default-allow (Low)
- **Kategori:** Silent Failure / fail-open
- **Lokasi:** `llm/index.ts:140-142`, `0005_ai_kuota.sql:58,65`.
- **Edge:** RPC balikin `null` atau string lain (fungsi diganti, overload lain, versi lama ke-deploy), atau `batas`/`batas_global` NULL (`n > NULL` hasilnya NULL, IF dilewati) jadi `'ok'`, dan handler lanjut ke OpenAI.
- **Akibat:** kuota bolong tanpa tanda apa pun. Sekarang aman karena `angka()` selalu ngasih angka dan fungsinya selalu balikin literal.
- **Divalidasi:** ya.
- **Fix:** di handler tulis `if (status !== 'ok') return json({error: status === 'user' ? ... : 'server'}, ...)`. Di SQL tambah `if batas is null or batas_global is null then raise exception ...;`.

### SE-6: `is_anonymous` nggak ada, jatahnya jadi jatah akun (Low)
- **Lokasi:** `llm/index.ts:134`.
- **Edge:** objek user dari GoTrue tanpa field `is_anonymous` (versi lama/berubah) bikin semua tamu dapet 200.
- **Divalidasi:** ya (logikanya). Bentuk respons GoTrue di live nggak dicek.
- **Fix:** `const tamu = data.user.is_anonymous !== false;`. Arah gagalnya ke jatah yang lebih kecil.

### SE-7: Pesan error upstream diteruskan mentah (Low)
- **Lokasi:** `llm/index.ts:171-179`.
- **Misuse:** pemegang token mana pun (termasuk anonim) yang memicu respons non-429 bakal nerima `error.message` OpenAI apa adanya. Kalau ada kunci yang dicabut atau salah, setahuku pesan 401 OpenAI berbentuk "Incorrect API key provided: sk-…****abcd" (prefix + 4 karakter terakhir), dan pesan lain bisa nyebut org/model/limit.
- **Akibat:** bocor info konfigurasi dan potongan kunci. Kuncinya nggak bocor penuh.
- **Divalidasi:** jalur kodenya ya. Format pesan OpenAI dari pengetahuanku, belum diverifikasi.
- **Fix:** cukup `console.error` di server, client dapet `{error:'openai', status}` tanpa `sebab`. Kalau dapet 401/403 dari satu kunci, lanjut ke kunci berikutnya.

### SE-8: `hapus-akun` bilang sukses walau foto tersisa (Low, jadi Medium begitu ada uploader)
- **Kategori:** Silent Failure
- **Lokasi:** `supabase/functions/hapus-akun/index.ts:48-63`.
- **Edge:**
  - `list()` error di putaran pertama langsung `break`, lalu `deleteUser`, lalu `{ok:true}`.
  - `remove` error: di-log, `break`, tetap `{ok:true}`.
  - Objek di subfolder (`uid/a/b.jpg`, policy ngizinin kedalaman berapa pun): `list(uid)` balikin entri folder `a`, `remove('uid/a')` nggak ngehapus apa-apa, jadi loop muter 100x dengan hasil sama, lalu `{ok:true}`.
- **Akibat:** foto user yang udah "dihapus" tetap ada tanpa pemilik. Ini privasi dan App Store 5.1.1(v). User dibilangin sukses. Sekarang app belum upload ke `foto`, jadi dampaknya rendah.
- **Divalidasi:** ya (kodenya). Perilaku `remove` di storage live buat prefix folder belum diverifikasi.
- **Fix:** list rekursif (atau query `storage.objects where name like uid || '/%'` pakai service role), hapus semuanya, cek list kosong. Kalau masih ada sisa, balikin 500 dan **jangan** `deleteUser` (atau catat ke tabel "pembersihan tertunda").

### SE-9: Hapus akun tanpa re-auth (Low)
- **Lokasi:** `hapus-akun/index.ts:32-41`.
- **Misuse:** access token curian (berlaku sekitar 1 jam, ada di AsyncStorage, lihat SE-15) cukup buat ngehapus akun permanen. Nggak ada cek `iat`/umur sesi.
- **Divalidasi:** ya.
- **Fix:** tolak kalau sesi lebih tua dari N menit (cek `iat` JWT atau `last_sign_in_at`), dan minta login ulang di app sebelum hapus.

### SE-10: Hapus akun tamu nggak ngecek hasil (Low)
- **Kategori:** Silent Failure
- **Lokasi:** `mobile/lib/auth.ts:372-375`.
- **Edge:** `supabase.functions.invoke` **nggak throw**, dia balikin `{error}`. `.catch(() => {})` di situ nggak berefek apa-apa dan `error` nggak dibaca. Kalau offline atau 500, lanjut `signOut()`, lalu sesi anonim dibuang. User anonim + baris `profil` + `ai_kuota` tertinggal dan nggak ada yang bisa ngehapusnya lagi.
- **Divalidasi:** ya.
- **Fix:** baca `error`, dan kalau gagal jangan `signOut` dulu (atau tampilin pesan). Di server, pasang job sapu user anonim yang lebih tua dari X hari.

### SE-11: ID script/simpanan teks global yang dipilih client (Low)
- **Kategori:** Primitive vs Semantic / Stringly-typed
- **Lokasi:** `0002_data.sql:57,131` (`id text primary key`, tanpa batas panjang). `mobile/lib/store.ts:134` dan `image.ts:40` (`Date.now().toString(36)` + 5 karakter `Math.random`, bukan CSPRNG; `slice(2,7)` bisa lebih pendek dari 5). `mobile/lib/sync.ts:164-165`.
- **Edge/misuse:** user A upsert dengan id yang udah dimiliki user B. `ON CONFLICT DO UPDATE` + RLS: baris yang ada gagal di USING, jadi **error** (bukan di-skip). Seluruh batch A gagal, `kotor` tetap ada, dan diulang tiap putaran **selamanya** (SE-21). Error yang sama juga jadi oracle buat nebak id tertentu udah ada atau belum di tabel. Squatting butuh tahu id calon korban sebelum korban upload, dan id itu nggak pernah diekspos, jadi praktisnya sulit.
- **Divalidasi:** ya (kode + semantik Postgres buat UPSERT dengan RLS).
- **Fix:** PK komposit `(user_id, id)` dan `onConflict: 'user_id,id'`, atau id berupa `crypto.randomUUID()` dengan kolom `uuid`. Tambah `check (char_length(id) <= 64)`.

### SE-12: Timestamp bisa diisi client waktu INSERT (Low)
- **Lokasi:** `0002_data.sql:113-115,143-144` (trigger cuma `before update`). `syncMap.ts:120,124` (app ngirim `created_at`, `deleted_at`; nggak ngirim `updated_at`).
- **Misuse:** `POST /rest/v1/script` dengan `updated_at: '2099-01-01'`. Cursor `tarikan` (`syncMap.terbaru`) loncat ke 2099, dan semua perubahan berikutnya (stempel `now()`) nggak pernah ketarik lagi di perangkat itu. RLS ngebatesin efeknya ke uid sendiri, jadi ini lebih ke "client buggy/lama bisa ngerusak sinkron diam-diam".
- **Divalidasi:** ya.
- **Fix:** trigger `before insert or update` yang maksa `updated_at = now()`. Pertimbangin juga `created_at` dibatasi ke `<= now()`.

### SE-13: `daftar-tester`: token admin dan cek per-IP (Low)
- **Lokasi:** `supabase/functions/daftar-tester/index.ts:121-123`, `:146-150`.
- **Edge:**
  - `dari !== token`: banding nggak constant-time, nggak ada panjang minimum (`TESTER_ADMIN_TOKEN=a` diterima), percobaan nggak dibatasi. Header di-`trim()` tapi env nggak, jadi secret yang ada spasi/newline nggak akan pernah cocok (fail-closed, tapi bikin bingung). Token kosong udah benar ditolak (`!token`).
  - Query count per-IP: `error` diabaikan, `count` jadi null lalu 0, jadi **lolos**. Bandingin sama cek harian yang benar fail-closed (L156).
  - Identitas IP diambil dari elemen pertama `x-forwarded-for`, yang mungkin bisa dipalsukan (udah diakui di komentar L19-21).
- **Akibat:** brute-force token secara online praktis susah kalau tokennya panjang. Bolongnya per-IP masih ketahan sama batas harian.
- **Divalidasi:** ya.
- **Fix:** bandingin SHA-256 kedua nilai pakai `crypto.subtle.timingSafeEqual` (Deno std), wajibkan panjang 32+ karakter, `trim()` keduanya, cek `error` di count per-IP, dan pakai IP dari header platform yang terpercaya.

### SE-14: "Skip nonce check" Google itu saklar se-project (Low)
- **Kategori:** Configuration Cliff
- **Lokasi:** `mobile/lib/auth.ts:181-202` (komentar minta "Skip nonce check" dinyalain, dan `signInWithIdToken` tanpa nonce).
- **Edge:** saklar ini di setelan provider Google, jadi berlaku ke semua alur id-token Google di project. ID token Google yang bocor (aud = salah satu client ID yang terdaftar) bisa di-replay ke `/token?grant_type=id_token` selama tokennya masih berlaku, karena nggak ada nonce yang ngiket token ke sesi.
- **Divalidasi:** kode ya. Saklar di live: **tergantung config live**. Apple udah benar (lihat bagian OK).
- **Fix:** di `@react-native-google-signin/google-signin` versi baru ada opsi `nonce` di `signIn` (iOS SDK 7+ mendukung). Pakai pola yang sama kayak Apple, lalu matiin "Skip nonce check".

### SE-15: Sesi Supabase polos di AsyncStorage (Low)
- **Lokasi:** `mobile/lib/supabase.ts:22`.
- **Edge:** refresh token yang umurnya panjang ada di file app tanpa enkripsi app-level, dan ikut backup perangkat. Siapa pun yang dapet backup atau akses file punya sesi penuh, termasuk bisa manggil `hapus-akun` (SE-9).
- **Divalidasi:** ya. Kelas proteksi file iOS yang dipakai belum diverifikasi.
- **Fix:** adaptor storage yang nyimpen kunci enkripsi di `expo-secure-store` (Keychain), pola "LargeSecureStore" dari dokumentasi Supabase.

### SE-16: Penanda pindah tamu nempel terus (Low)
- **Kategori:** Silent Failure
- **Lokasi:** `mobile/lib/pindahLokal.ts:21-24,40-58`. `auth.ts:314,324-329`. `batalPindah` **nggak pernah dipanggil** (grep di seluruh `mobile/` di luar node_modules).
- **Misuse:** tamu tap "Daftar", lalu batal dan balik jadi tamu, lalu (bisa berminggu-minggu kemudian, misal di HP bareng) orang lain login akun Google/Apple-nya. `jalankanPindah` ngegabungin semua script tamu ke akun itu dan sinkron ke server. Laci tamu dikosongin.
- **Akibat:** data tamu nyasar ke akun orang lain, plus kejutan buat dua-duanya.
- **Divalidasi:** ya.
- **Fix:** simpan `{idTamu, waktu}`, kasih kedaluwarsa (misal 30 menit), panggil `batalPindah` waktu tamu masuk lagi lewat "Coba tanpa akun", dan konfirmasi ke user sebelum gabung.

### SE-17: Deep link dev di build development/internal (Low)
- **Lokasi:** `mobile/App.tsx:348-367`, `mobile/lib/devJalan.ts:113-163` (`kosong` = hapus semua script, `keluar`, `nama`), `mobile/eas.json:7-11` (`developmentClient`, `distribution: internal`).
- **Edge:** di build development yang dibagi ke tester internal, halaman web atau app lain yang ngebuka `affili://dev/kosong` bakal ngehapus semua script. Kalau akunnya akun beneran, itu ikut jadi soft-delete di server. iOS memang nampilin prompt "Open in Affili?". Selain itu ada poll `localhost:8099` tiap 500 ms.
- **Production:** `__DEV__` false dan cabangnya keluar lebih awal (L349). Aman. `require` statis bikin modulnya tetap ikut ke-bundle, tapi nggak bisa dijangkau.
- **Divalidasi:** ya.
- **Fix:** di `devJalan`, batasi perintah destruktif ke `local` user saja, atau wajibkan token acak per sesi dev di URL.

### SE-18: Input prompt stringly-typed (Low)
- **Lokasi:** `supabase/functions/_shared/ai/prompt.ts:210-211` (`KATEGORI_DEF[k] ?? ...`), `:233` (`## GAYA BAHASA YANG DIPILIH: ${gaya}` di system message). Validasinya di `permintaanAI.ts:122` (gaya cuma dibatasi 40 karakter, sengaja buat fitur tone "Lainnya", lihat `selftest.ts:271-277`).
- **Edge:**
  - `kategori: "constructor"` jadi `KATEGORI_DEF.constructor` = fungsi `Object`, dan string `function Object() { [native code] }` masuk prompt. `"__proto__"` jadi `[object Object]`. `??` nggak jalan karena nilainya bukan null. Ini sesuai bagian "Object Property Access" di referensi JS.
  - `gaya` bebas berisi instruksi di role **system**.
- **Akibat:** kecil, karena output dibentuk `periksaJawaban`. Paling jauh, isi di dalam field script jadi melenceng atas biaya jatah si pemanggil sendiri.
- **Divalidasi:** ya.
- **Fix:** `Object.hasOwn(KATEGORI_DEF, k) ? KATEGORI_DEF[k] : default` (atau `Map`/`Object.create(null)`). Pindahin `gaya` kustom ke pesan user sebagai data berlabel, bukan di system.

### SE-19: `periksaJawaban` bisa throw setelah jatah terpakai (Low)
- **Lokasi:** `_shared/ai/prompt.ts:383-387` (`typeof null === 'object'`, jadi `{"x":[null]}` balikin `null`). `_shared/ai/permintaanAI.ts` (server copy) membaca `d.premis` di luar try. `llm/index.ts:160-162` (`res.json()` juga nggak dijaga).
- **Akibat:** respons model yang aneh (bisa dipancing lewat notes) bikin exception, lalu runtime balikin 500 (bentuk body dan CORS-nya nggak diketahui), dan jatahnya udah kepotong.
- **Divalidasi:** ya (udah tercatat juga di record 08/12).
- **Fix:** di `ambilScript`, `v[0] && typeof v[0] === 'object'`. Bungkus seluruh ekor handler (L159-162) dalam try yang balikin `{error:'format'}`.

### SE-20: CORS `*` di `llm` (Low)
- **Lokasi:** `llm/index.ts:69-73`.
- **Edge:** app native nggak butuh CORS. Dengan `*`, situs web mana pun bisa bikin sesi anonim di browser (anon key publik) lalu langsung pakai `llm` dari halaman itu, jadi "generator gratis" di atas jatah kita tanpa butuh server. Bukan bypass auth (tokennya bearer, bukan cookie), tapi bikin penyalahgunaan SE-1 jadi lebih gampang.
- **Divalidasi:** ya.
- **Fix:** hapus header CORS (kayak `hapus-akun`, yang memang nggak punya), atau allowlist origin.

### SE-21: Sinkron gagal diam-diam, satu baris racun ngeblok semua (Low)
- **Lokasi:** `mobile/lib/sync.ts:127-131,164-165`.
- **Edge:** satu baris yang ditolak (CHECK, tabrakan id SE-11, `tanggal` kosong/invalid) bikin seluruh `upsert` gagal tiap putaran, tanpa batas. Yang kelihatan cuma `status.gagal` di layar Akun, dan script baru juga ikut nggak naik.
- **Divalidasi:** ya.
- **Fix:** kalau batch gagal, ulang per baris (atau bagi dua), karantina id yang gagal dengan alasannya, dan laporkan.

---

## Permukaan yang diperiksa dan OK

- **Apple Sign In nonce** (`auth.ts:234-256`): `Crypto.randomUUID()` (CSPRNG), SHA-256 ke Apple, nonce mentah ke Supabase. Benar.
- **PKCE** (`supabase.ts:31`, `cryptoPolyfill.ts`): polyfill mastiin `subtle.digest` SHA-256 dan `getRandomValues` ada, jadi supabase-js nggak turun ke `plain`/`Math.random`. Algoritma selain SHA-256 di-throw, bukan dihitung diam-diam. `detectSessionInUrl:false`. OAuth lewat `openAuthSessionAsync` (ASWebAuthenticationSession), jadi redirect ditangkap sesi itu sendiri, bukan handler scheme global. Di produksi nggak ada `Linking` url handler lain yang ngolah `affili://auth`. Verifier di AsyncStorage cukup karena app lain nggak bisa baca sandbox.
- **Identitas server** (`llm`, `hapus-akun`): uid selalu dari `getUser(token)`, nggak pernah dari body. Token dicek sebelum efek samping apa pun. verify_jwt mati tapi dikompensasi dengan benar. Kalau di-deploy ulang **tanpa** `--no-verify-jwt`, hasilnya fail-closed.
- **`kunciAdmin` undefined** bikin `createClient` throw, jadi 500 (fail-closed).
- **SECURITY DEFINER**: `handle_new_user`, `pakai_kuota`, `sapu_kuota`, `pakai_ai`, `sapu_ai` semuanya `set search_path = ''`, nama tabel fully-qualified, EXECUTE dicabut dari public/anon/authenticated, dan grant service_role eksplisit. `set_updated_at` bukan definer dan bertipe trigger (nggak bisa dipanggil lewat RPC).
- **`pakai_ai` dengan 0/negatif**: `n > 0` langsung 'user' (fail-closed). Penambahan atomik lewat `on conflict ... returning` udah benar soal race.
- **RLS** `profil`/`script`/`simpanan`: `to authenticated`, USING dan WITH CHECK sama-sama ada (pindah `user_id` ke user lain ditolak). TRUNCATE/REFERENCES/TRIGGER dicabut. Hak `anon` di tabel dicabut. `chat_kuota`, `laporan`, `ai_kuota*`, `tester`: RLS nyala, tanpa policy, grant dicabut.
- **Storage**: bucket privat. `foldername(name)[1] = uid`, dan objek di root (tanpa folder) menghasilkan NULL, jadi ditolak. MIME dan ukuran dibatasi.
- **`bacaPermintaan`**: tipe, panjang, durasi int 5-600, premis harus anggota pool, cta indeks valid, `sebelumnya` maks 1, koreksi cuma token ROBOT. Body yang ditolak nggak makan jatah.
- **Rahasia**: kunci OpenAI cuma di server. `LAB.keys` dijaga `DI_NODE` dan tanpa prefix `EXPO_PUBLIC_`. Client ID Google memang publik.
- **`config.ts`**: `num`/`nums` nanganin string kosong sebelum `Number`. Knob di sisi client di-clamp (`maxRetry>=1`, `paralel>=1`, dst.). Pengecualiannya `LLM.timeoutMs`: `0` atau negatif bikin abort seketika, tapi efeknya cuma fungsional di client.
- **`loadAuth`**: sesi tanpa email (anonim) nggak dianggap akun. Sesi tersimpan cuma dipulihkan kalau `local:true`. Server sama sekali nggak percaya flag lokal.
- **`signOut`** (auth-js `_signOut`, sudah dicek di node_modules): sesi lokal dihapus walau API signOut error (selain kasus `sessionError` dari `_useSession`, yang belum aku telusuri).
- **`hapus-akun`** tanpa CORS, jadi browser nggak bisa manggil lintas origin.
- **`daftar-tester`**: CORS pakai allowlist (`localhost:4173` ikut di produksi, cuma info), honeypot, regex email + panjang, unique index, token admin kosong ditolak, cek harian fail-closed, respons duplikat seragam (nggak bocorin siapa yang terdaftar).
- **`app.json`**: nggak ada `associatedDomains`/universal link yang perlu diverifikasi. `usesAppleSignIn` benar.
- **Soft delete di sync** (`update ... in(id)`): id milik orang lain cuma kena 0 baris, tanpa efek.

## Yang tidak bisa diperiksa / ketidakpastian

- **Config live Supabase**: anonymous sign-in, provider Email (signup terbuka/autoconfirm), "Skip nonce check" Google, Redirect URL allowlist, ACL fungsi yang ter-deploy, default privileges sebenarnya, keberadaan `rls_auto_enable`, policy tambahan di `storage.objects`, dan TimeZone buat `current_date`. Nggak ada `supabase/config.toml` di repo.
- **Koersi PostgREST** dari JSON `1.5`/`1e10` ke parameter `int` (SE-2): aku asumsikan error, belum diverifikasi.
- **Format pesan error OpenAI** (SE-7): dari pengetahuan, bukan dicek.
- **Perilaku `storage.remove`** buat prefix folder, dan apakah `deleteUser` hard delete di versi yang ter-deploy (SE-8).
- **Apakah kode yang ter-deploy sama dengan repo** (`_shared/ai`). Aku nggak nge-diff penuh salinan mobile vs server; DOSSIER bilang saat ini identik.
- **Jalur `_useSession` error** di `signOut` waktu offline dengan token kedaluwarsa (mungkin sesi lokal nggak kehapus). Nggak aku telusuri sampai tuntas.
- **Hermes `Date.parse`** buat timestamp 6 digit pecahan dari Postgres (dipakai di `sync.ts:177`). Kalau NaN, `toISOString()` throw dan pull macet. Belum diverifikasi.
- **Yang di luar cakupan dan cuma di-grep**: `mobile/screens/**`, `components/**`, dan `web/app.js`. Di `lib` ada beberapa modul yang tidak berhubungan dengan keamanan (agenda, notify, video, gerakPelan, motion, dsb.) yang cuma aku periksa lewat grep, nggak aku baca baris per baris.