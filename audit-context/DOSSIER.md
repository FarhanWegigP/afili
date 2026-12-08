# Afili: system model dossier

This is context, not findings. It describes structure, cross-function invariants and assumptions. Where something is not enforced, it is recorded as an **unenforced assumption**, not as a bug. Severity is not assigned here.

Per-function prose: `/Users/wegig/afili/audit-context/functions/01..12-*.md`. Line numbers for the shared AI code are given for the server copy (`supabase/functions/_shared/ai/*`). The mobile canonical copy (`mobile/lib/*`) is one line lower (the server copy has an extra header line from `sync-prompt.mjs`).

---

## 1. System at a glance

- **Client.** Expo/React Native iOS app (`mobile/`). It is offline-first: scripts live in AsyncStorage per owner uid and are synced to Postgres through PostgREST (`mobile/lib/sync.ts`).
- **Server.** Supabase: Postgres with RLS (migrations 0001-0007), Storage bucket `foto`, GoTrue Auth, and three Deno Edge Functions:
  - `llm`: OpenAI proxy with a per-user/day and global/day quota.
  - `hapus-akun`: account deletion.
  - `daftar-tester`: public web sign-up form plus an admin re-send action.
- **Shared AI contract.** `mobile/lib/{promptData,prompt,analyze,permintaanAI}.ts` is the canonical code. `mobile/scripts/sync-prompt.mjs` copies it into `supabase/functions/_shared/ai/`, rewriting import paths to `.ts`. `--cek` fails if the copies differ, and it runs as the last step of `npm test` (`mobile/package.json` L54). Nothing runs it at deploy time.
- **Identity kinds.**
  1. Local guest (`local-<djb2("demo@afili.local")>`). Device only, never synced (`sync.ts` L200).
  2. Anonymous Supabase session, minted lazily by `tokenSesi` (`llm.ts` L85-L110) the first time a guest uses AI. Its role is `authenticated` and `is_anonymous=true`.
  3. Real account (Google OAuth PKCE or native id-token, Apple id-token with nonce). `loadAuth` only accepts a Supabase session that has an email (`auth.ts` L80), so an anonymous session is never treated as an app user.

---

## 2. Trust boundaries (actor -> entrypoint -> what it reaches)

| Actor | Entrypoint | Reaches |
|---|---|---|
| Anyone with the bundled anon key | GoTrue `signInAnonymously`, signup, OAuth, id-token | A new `auth.users` row (`is_anonymous` for anonymous), the `handle_new_user` trigger (SECURITY DEFINER, inserts into `profil` with `raw_user_meta_data.name`), and an access token for role `authenticated` |
| Any token holder (anonymous or real) | `POST /functions/v1/llm` (verify_jwt off, CORS `*`) | `getUser` -> `bacaPermintaan` -> `susunPesan` -> RPC `pakai_ai` (service_role) -> OpenAI with server keys -> `periksaJawaban` -> client. It writes `ai_kuota` and `ai_kuota_global` |
| Any token holder (anonymous or real) | `POST /functions/v1/hapus-akun` | Deletes Storage `foto/<uid>/*` (direct children only) and then `auth.admin.deleteUser(uid)`, which cascades to profil, script, simpanan, chat_kuota and ai_kuota, and sets `laporan.user_id` to null |
| Any token holder (anonymous or real) | PostgREST `/rest/v1/{profil,script,simpanan}` | Rows where the owner column equals `auth.uid()`. The grants are SELECT, INSERT, UPDATE and DELETE on all columns. RLS does not inspect `is_anonymous` |
| Any token holder (anonymous or real) | Storage `foto` bucket | Objects whose first path folder equals the uid, at any depth. Limits are 5 MiB and image MIME types. No app code uploads here today |
| Unauthenticated internet client | `POST /functions/v1/daftar-tester` | Honeypot and email regex checks -> per-IP-hash count and daily count -> upsert into `tester` (service_role) -> SMTP send through the operator's account |
| Holder of `TESTER_ADMIN_TOKEN` (anyone can attempt it) | `daftar-tester {aksi:'kirim-tertunda'}` with `x-admin-token` | Selects up to 200 `tester` rows with status `baru` or `gagal` and sends SMTP to each in sequence |
| Edge Functions (service_role) | RPC `pakai_ai`, `sapu_ai`, `pakai_kuota`, `sapu_kuota` | EXECUTE is revoked from public, anon and authenticated and granted to service_role (0005 L70, 0006 L11). The deployed ACL is not verifiable from the repo |
| Other apps or web pages on the device | `affili://` URL scheme (`affili://auth` OAuth return; `affili://dev/*`) | The OAuth code exchange depends on the PKCE verifier in AsyncStorage. The dev command handler runs only when `__DEV__` is true |
| Local process on port 8099 (DEV builds only) | 500ms poll of `http://localhost:8099/cmd` (`App.tsx` L347-L358) | `devJalan` commands: sign in or out, rename, add scripts, delete all scripts |
| OpenAI (semi-trusted) | Response to `tembak` | `periksaJawaban` shapes the output, which then goes to the app and is stored in the store, synced to `script`, and rendered |
| Developer | Lab scripts (`npm run lab`, `cek`, `lab:v3`) | Calls OpenAI directly with `mobile/.env` keys, skipping `bacaPermintaan`, the quota and the server |
| Edge proxy (trust unclear) | `x-forwarded-for` header | The first element is the identity for the daftar-tester per-IP limit |

---

## 3. State: who reads and writes it, and the invariant that follows

### 3.1 `auth.users`
- **Writers.** GoTrue (signup, anonymous, OAuth, id-token); `auth.updateUser` from `ubahNama` (`auth.ts` L338) and `signInWithApple` (L265); `hapus-akun` `deleteUser`.
- **Readers.** `llm` and `hapus-akun` through `admin.auth.getUser(token)`, which supplies `id` and `is_anonymous`; the `handle_new_user` trigger; and FK cascades.
- **Cross-function invariant.** Every server-side authority decision (quota key, quota limit, deletion target, RLS row scope) comes from the same `sub`/`id` that GoTrue gives for the presented token. No function accepts a uid from the request body.
- **Unenforced assumption** (records 01 and 05). Tokens of signed-out or revoked sessions are rejected. The edge functions rely on GoTrue `/user`. PostgREST validates the JWT itself (signature and expiry), so the two paths may treat an unexpired token of a revoked session differently. This is unverified.
- **Lifecycle across functions.** The app's `signOut()` (`auth.ts` L301) calls `supabase.auth.signOut()`. That also discards an anonymous session the guest may hold. The next AI use runs `tokenSesi` again, which mints a new anonymous identity. Anonymous `auth.users` rows are removed only when a guest deletes their account while the anonymous session is still current (`auth.ts` L372-L375). When a guest signs into a real account, the earlier anonymous identity is neither linked nor deleted by any code found.

### 3.2 `public.ai_kuota` and `public.ai_kuota_global`
- **Writers.** `pakai_ai` (from `llm` L135 only), `sapu_ai` (about 1% of calls, deletes rows older than 7 or 30 days), and the FK cascade from `auth.users` (`ai_kuota` only).
- **Readers.** `pakai_ai` only.
- **Cross-function invariants.**
  - Every OpenAI request from the `llm` function is preceded by exactly one `pakai_ai` increment for the token's uid, counted once per HTTP request and not once per key tried (01; 03 L53-L57).
  - The per-user counter is charged before the global counter. Calls rejected with `user` never touch global. Calls rejected with `global` have already used one unit of the user's quota (03).
  - The quota counts calls, not tokens. Cost per call is bounded only by the env `maxTokens` (01 L62, 03).
  - The quota is spent before the upstream call and is never refunded, including when the handler later throws (01; 08 open question).
  - **Cross-identity.** The per-user bound is keyed on uid. Anonymous uids can be minted by anyone (section 3.1), so only `ai_kuota_global` bounds spend across identities (01, 03).
- **Unenforced assumptions.** batas and batas_global are non-NULL and are int4 integers (`angka()` at llm L38-L41 accepts any finite value > 0). The `current_date` timezone defines the day window. The handler proceeds on any status other than `user` or `global`; it has no explicit `ok` check (01 L141-L142). This is safe today only because `pakai_ai` always returns a literal (03).
- **Disagreement on limits.** The orientation says "guest limit" and "account limit 200". The code has defaults `AI_BATAS_TAMU=60`, `AI_BATAS_AKUN=200` and `AI_BATAS_GLOBAL=5000` (`llm/index.ts` L45-L48). The deployed secrets may differ.

### 3.3 `public.script` (global text primary key `id`)
- **Writers.**
  - `sync.ts putaran`: soft deletes through `update deleted_at ... in(id)` (L146-L149), and upserts through `upsert(baris, {onConflict:'id'})` (L164).
  - Any `authenticated` client directly through PostgREST (any column; DELETE is also granted).
  - The `set_updated_at` trigger (BEFORE UPDATE only).
  - The FK cascade.
- **Readers.** `sync.ts` pull: `select * order updated_at` with `updated_at > tarikan - 5s`. It has no `user_id` filter and relies on RLS for scope (04).
- **Id generation.** `store.ts` L134: `Date.now().toString(36)` plus 5 base36 characters from `Math.random`. The same scheme is used in `image.ts` L40. Ids are unique per device by construction, but nothing makes them unique across users. The primary key is global (0002 L57).
- **Cross-function invariants.**
  - `keBaris` (`syncMap.ts`) truncates fields to mirror the CHECK constraints in 0004 L30-L46: isi 8000 combined, teks 10000, caption 4000, hashtag count 30, label 60, produk 500, premis 300. It also rounds `durasi`. These are the same numbers as the migration. Nothing couples them except a comment.
  - `keBaris` always sends `deleted_at: null`, so an upsert after an edit resurrects a soft-deleted row. Last push wins, including over a delete.
  - `updated_at` is server time only on UPDATE. On INSERT the column default `now()` applies when the client omits it, and `keBaris` omits it. A client that sends `updated_at` on insert has that value stored (04). The pull cursor (`terbaru`) uses the maximum `updated_at` seen, so a far-future value written by the same uid moves that uid's own cursor. RLS keeps this effect within one uid.
  - A batch upsert fails as a whole on any row error (`sync.ts` L165). The failure is swallowed (`sinkronSekarang` L127-L130) and retried every round. One poisoned id, whether an id collision with another user's row (04) or a CHECK violation, blocks the whole upsert batch for that device. The `kotor` entries stay, so the batch is retried forever.
  - **Ordering.** Push runs before pull. `gabung` skips any server row whose id is still in `kotor`.
- **Unenforced assumptions** (04): script.id and simpanan.id never collide across users; rows are only soft-deleted; `foto_path` points into the caller's own folder; per-user row count and volume are bounded; the lengths of `sasaran`, `id`, `foto_path` and each hashtag element are bounded.

### 3.4 `public.profil`
- **Writers.** `handle_new_user` (SECURITY DEFINER, on every `auth.users` insert including anonymous ones; inserts `raw_user_meta_data.name` with no length bound) and `ubahNama` (`auth.ts` L342, error ignored).
- **Cross-function invariant.** The CHECK `nama <= 60` (0004 L42) is enforced inside the auth.users insert trigger. A signup whose metadata name exceeds 60 characters therefore fails the whole signup transaction. This depends on GoTrue metadata limits (unenforced assumption in 04). `ubahNama` writes the name first to auth metadata, where no 60-character check exists in the repo, and then to `profil`, where the CHECK applies. A failure of the second write is silently ignored, so the two names can diverge.
- `setelan jsonb` is bounded by `pg_column_size` (8 KiB), which measures stored size and may be compressed (04).

### 3.5 `public.simpanan`, `chat_kuota`, `laporan`
- `simpanan`: owner RLS is open to `authenticated`. No app writer was found.
- `chat_kuota` and `laporan` are legacy tables with no policies, reachable only by service_role. `laporan.user_id` is set to null on user delete, so laporan rows survive account deletion.

### 3.6 Storage `foto/<uid>/...`
- **Writers.** Authenticated users within their own first folder (no current uploader in the app) and the `hapus-akun` removal loop.
- **Cross-function relation.** The policy allows any depth under `<uid>/` (04). `hapus-akun` lists only direct children (`list(uid)`) and removes them by exact name (05).
- **Disagreement.** The orientation says hapus-akun "deletes everything under foto/<uid>/". Record 05 says only direct children are listed and removed, and that nested objects or folder placeholders may survive while the loop repeats up to its cap of 100. The two are cited here as they stand; the record is closer to the code.
- After `deleteUser`, any object left in Storage has no owning user, and `hapus-akun` reports `{ok:true}` either way (05 L63).

### 3.7 `public.tester`
- **Writers.** `daftar-tester` only: the public upsert with `ignoreDuplicates`, status updates after sending, and the admin re-send. anon and authenticated have no grants (0007 L25-L27).
- **Cross-function invariant.** The per-IP check, the daily-cap check and the upsert are three separate requests (06 L149, L152-L155, L160) with no transaction or DB constraint. The rate limits are therefore advisory under concurrency, and the email unique index is the only hard per-email bound. Admin mode does not re-validate stored emails. It relies on the public path having been the only writer.

### 3.8 Edge Function secrets
- `OPENAI_API_KEY` (a list, rotated on 429), `SUPABASE_SECRET_KEYS` and `SUPABASE_SERVICE_ROLE_KEY` (`kunciAdmin` falls back silently and may produce `undefined`), `SMTP_*`, `TESTFLIGHT_LINK`, `TESTER_ADMIN_TOKEN`, `AI_BATAS_*` and `OPENAI_*`.
- `kunciAdmin` is duplicated in `llm`, `hapus-akun` and `daftar-tester` with the same fallback logic.

### 3.9 Device AsyncStorage
| Key | Writers | Notes |
|---|---|---|
| Supabase session + PKCE verifier | supabase-js | The anonymous session also lives here. It is discarded by `signOut` |
| `affili.session.v1` | `loadAuth`, `localSession`, `masukRemote`, `ubahNama`, `signOut`, `hapusAkun`, `devJalan` | A saved session is restored only when `local` is true (`auth.ts` L97). A remote session is trusted only while supabase-js holds one with an email |
| `affili.namaTamu.v1` | `ubahNama` (guest), `hapusAkun` | |
| `affili.scripts.v1.<uid>` | store `jadwalTulis` and `tulisSekarang` (400 ms debounce, owner captured at schedule time), `pasangDariServer`, `jalankanPindah`, `hapusAkun` | |
| `affili.sync.v1.<uid>` (`tarikan`, `kotor`, `hapus`) | `catatPerubahan`, `putaran`, `mulaiSync`, `jalankanPindah` (removes it), `hapusAkun` | |
| `affili.pindah.v1` | `catatPindah` (from `daftarDariTamu`), `jalankanPindah`, `batalPindah` | |
| Photo data URLs, `drafBikin:<owner>`, setelan (including AI consent), notify flags | Their own modules | Device only, never synced |

### 3.10 Module singletons
- **sync.ts**: `uid`, `catatan`, `nomor`, `tunda`, `jalan`, `lagi`.
- **store.ts**: `owner`, `bukaKe`, `tundaOwner`, `tundaData`, `pengamat`.
- **auth.ts**: `state`, `loading`.
- **llm.ts**: `masukTamu`.
- **Cross-function invariant.** `putaran` acts only when `pemilikSekarang() === uid` (`sync.ts` L141). It re-checks `uid` after every await (L151, L167, L185). `pasangDariServer` drops results whose `untuk` does not equal the current owner. `openStore` discards stale reads by comparing `bukaKe`. Together these keep one account's data from being written under another account's key, provided every path that changes the owner goes through `openStore` and then `mulaiSync` (`App.tsx` L303-L309), and `hapusAkun` runs `flushStore` and `hentikanSync` first (`auth.ts` L379-L380).

---

## 4. End-to-end flows

### F1. AI script generation (app -> llm -> OpenAI)
1. In `CreateScriptScreen`, the user gives AI consent (`IzinAI`, stored in setelan) and fills the form (maxLength fields).
2. `generateScripts` (`llm.ts`) fans out several calls. Each call: `lewatServer` -> `tokenSesi`. A guest without a session triggers `signInAnonymously`, deduplicated by the `masukTamu` promise.
3. `POST /functions/v1/llm`. The handler (01) runs, in order:
   1. Bearer -> `admin.auth.getUser`, or 401.
   2. `req.text()`; length must be at most 32,000 after the full read.
   3. `bacaPermintaan`, or 400.
   4. `susunPesan`. This is outside the try (L129); it throws only on an unknown premis, which step 3 already excludes.
   5. `pakai_ai(uid, batas by is_anonymous, global)`, or 429 `kuota_user` / `kuota_global`, or 500.
   6. `tembak` key loop. Timeout or 429 moves to the next key. Any other non-ok status returns 502 with the upstream `error.message` verbatim.
   7. `res.json()`. This is unguarded, and the abort timer has already been cleared.
   8. `periksaJawaban(p, content)`, outside any try.
   9. `{content}`.
4. The client maps error codes (`llm.ts` L139-L172). A successful `content` is parsed again by `ambilScript` and checked with `isValid` on the client (12; `llm.ts` L283-L284, L412). `kataRobot` may then trigger a correction round, a new request with `koreksi` words chosen from the ROBOT list.
5. Results go into the store (`addScript` -> `kabari('ubah')`), then into `sync` `kotor`, and are then upserted to `script`.

**Analysis stage (TAHAP 1).** `tugas:'analisis'` returns a Paham. The app then sends that Paham back in a later `tugas:'script'` request as `paham`. The server neither binds nor compares it to its earlier output (02, 09). Once accepted, it is rendered by `groundingBlock` into a block whose text says it overrides the other rules (07; analyze.ts L194).

### F2. Offline-first sync (real accounts only)
`App.tsx`: `loadAuth` -> `openStore(uid)` -> `mulaiSync(user)`.
- On the first sync on a device (no catatan), every local script is marked dirty.
- Edits go through `amatiPerubahan` -> `catatPerubahan`, then a 2 s debounce -> `putaran`.
- `putaran` pushes deletes, then upserts, then pulls (`updated_at > tarikan-5s`; on the first pull, only `deleted_at is null`). The pull result goes through `gabung`, skipping dirty ids, into `pasangDariServer`, which does not notify the observer.
- An AppState change to `active` triggers a round.
- Errors are swallowed, recorded as `status.gagal`, and retried on the next trigger.

### F3. Guest -> account migration
1. A guest taps Daftar. `daftarDariTamu` -> `catatPindah(localId)` -> `signOut({keDaftar})`, which also discards any anonymous Supabase session.
2. On a successful real login, `masukRemote` -> `jalankanPindah(uid)`:
   - Guest scripts are merged into `affili.scripts.v1.<uid>`, deduplicated by id.
   - `affili.sync.v1.<uid>` is removed.
   - The guest drawer and the pindah key are removed.
3. Only then does `set(user)` run, so `openStore` reads the merged drawer.
4. `mulaiSync` finds no catatan and marks every script dirty, so the merged scripts are upserted with `user_id = uid` and their original guest-generated ids. Those ids come from the same `newId` scheme as in section 3.3, which ties this flow to the global primary key assumption.
5. `jalankanPindah` errors are swallowed (`auth.ts` L314).

### F4. Account deletion
- **Real account** (`auth.ts` L364-L367): `functions.invoke('hapus-akun')`. Any error stops before local cleanup. The server side (05) is: `getUser` -> Storage loop over direct children (up to 100 rounds of 1000) -> `deleteUser`, which cascades. A Storage failure does not block `deleteUser`. A `deleteUser` failure returns 500 after Storage has already been emptied.
- **Guest** (L368-L375): if the current Supabase session is anonymous, `hapus-akun` is invoked and its errors are swallowed.
- **Then, for both:** `flushStore` -> `hentikanSync` -> multiRemove of the scripts, sync, photo, guest-name and draft keys -> `signOut`.
- **Cross-function note.** `hapus-akun` accepts any valid token, including an anonymous one, with no recency or re-authentication check (unenforced, 05). Rows outside the FK graph survive: `tester` rows (keyed by email) and `laporan` rows (user_id set to null).

### F5. Tester sign-up (web -> daftar-tester)
1. `web/app.js` -> POST.
2. Honeypot check -> email length (at most 254) and `POLA_EMAIL` -> sha256(first `x-forwarded-for` element + constant suffix) -> per-IP count -> global daily count (`TESTER_BATAS_HARIAN`) -> upsert with `ignoreDuplicates`.
3. If a new row came back and the SMTP config is complete, `sendMail`. Then the status is updated to `terkirim` or `gagal`, with `String(e)` (at most 300 characters) stored in `catatan`.
4. **Admin re-send:** a header compare -> select status in (`baru`,`gagal`) limit 200 -> sequential `sendMail` + update. There is no claim or lock, and no results are checked.

### F6. Prompt-copy lifecycle (build time)
Edit `mobile/lib` -> `npm run sync-prompt` -> deploy the functions. `--cek` runs only inside `npm test`. All server-side input validation (`bacaPermintaan`) and output shaping (`periksaJawaban`) live in the copied files, so the deployed behaviour equals the mobile source only if the sync step ran before deploy (02, 07, 09, 10, 11, 12).

---

## 5. Cross-function invariants (hold only across functions)

1. **Premis membership round-trip.** `bacaPermintaan` L132 and `susunPesan` L168 call the same pure `premisKolam(kategori)`. The throw at `susunPesan` L169 is unreachable from validated input only because (a) `premisKolam` is deterministic, (b) `PREMIS` is not mutated between the calls (mutable array, not frozen; no writer found), and (c) premis names are unique, so `.some` and `.find` agree (02, 07, 11).
2. **Validation precedes charge, and charge precedes spend.** auth -> body bound -> `bacaPermintaan` -> `susunPesan` -> `pakai_ai` -> OpenAI (01). Invalid bodies cost no quota. Upstream failures, and a throw in `periksaJawaban` after the response, do cost quota.
3. **Client text reaches the model, model text reaches the client.** Server-side, client strings are length-bounded and trimmed but have no character filter: produk, kategori, notes, gaya (also in the system message), sebelumnya.*, and paham.* through `groundingBlock`. Model output is restricted to known keys with length caps (`periksaJawaban`) but has no content filter. The app then stores it, syncs it into `script` (truncated by `keBaris`), and renders it (02, 07, 08, 09).
4. **The koreksi channel is closed.** The only client words that reach `pesanKoreksi` are exact ROBOT tokens or the em dash (10). The same ROBOT list drives `kataRobot` on the client, which generates those words.
5. **kategori has two meanings.** `premisKolam` matches lowercase substrings, so one kategori can unlock several tag sets (up to all 56 entries). `kategoriDef` uses a case-sensitive exact plain-object key, so inherited prototype names bypass the `??` fallback. The same kategori string can therefore pick a premis pool and a category guidance that disagree (07, 11).
6. **`periksaJawaban` totality depends on `ambilScript`.** The handler places `periksaJawaban` outside any try. It is total on the parse-error and analisis paths (09). On the script path it is total only if `ambilScript` returns a property-readable value, and `ambilScript` can return `null` (`typeof null === 'object'`, prompt.ts L384/L385) (01, 08, 12).
7. **Two parsers of the same model text.** The server `periksaJawaban` re-serializes shaped JSON. The client then runs `ambilScript` and `isValid` on that string again (12). Server shaping guarantees that fields are strings of at most 2000 characters, so the client's `String()` coercion in `isValid` is redundant on the app path but not on the lab path.
8. **DB constraints are mirrored client-side.** `syncMap.BATAS` must equal the 0004 CHECKs, otherwise a batch upsert fails permanently. This is coupled only by a comment.
9. **Identity scoping is RLS-only on reads.** `sync.ts` queries carry no `user_id` filter. Isolation depends entirely on the policies (0003 L12-L17) plus the absence of any other permissive policy in the live project (unverified).
10. **Anonymous equals authenticated for data.** Anonymous sessions get the same PostgREST and Storage rights as real accounts. The app never syncs for guests (`sync.ts` L200), but that is a client choice, not a server rule (04).
11. **Server time cursor.** The pull cursor is correct only while every `updated_at` is server-assigned. That holds on UPDATE (trigger), and on INSERT only when the client omits the column. The app's `keBaris` omits it (04, `syncMap.ts`).
12. **Account deletion covers the FK graph only.** The graph covers profil, script, simpanan, chat_kuota and ai_kuota. Storage cleanup is best-effort over direct children. `tester` and `laporan` are outside it (05).

---

## 6. Unenforced assumptions (carried verbatim; not findings)

**Deno.serve handler (llm)**
- Tokens of signed-out or revoked sessions are rejected.
- is_anonymous is present on the user object. If it is missing, the account limit (200) applies instead of the guest limit.
- Per-identity quota bounds total spend, but anonymous identities can be minted freely and each gets a fresh per-user allowance.
- The request body is bounded before buffering.
- A 2xx upstream response body is JSON.
- Reading the upstream body is time-bounded.
- Upstream error.message forwarded to the client contains nothing sensitive.
- BATAS values are integers acceptable to pakai_ai(int,int).

**bacaPermintaan**
- Free text in produk, notes, kategori, gaya, sebelumnya.* and paham.* is safe to interpolate raw into the prompt templates (no escaping or character filter)
- gaya is a known tone name
- kategori restricts premis to a single category's set
- paham input is an object
- The server copy matches the mobile canonical copy

**pakai_ai**
- batas/batas_global are non-NULL. A NULL limit makes `n > NULL` NULL, so the IF is skipped and the function returns 'ok'.
- batas/batas_global are integers within int4 range
- The database current_date day boundary matches the intended per-day quota window

**RLS policies + grants for profil/script/simpanan/foto, anon revokes, service_role defaults**
- Anonymous-sign-in users get the same direct DB/Storage rights as full accounts (policies do not inspect is_anonymous)
- script.id and simpanan.id never collide across users (global text PK; sync upsert onConflict id at sync.ts L164 hits another user's row via DO UPDATE arm and errors, blocking whole batch, retried each round)
- Rows are only soft-deleted
- script.foto_path points into caller's own foto folder
- Per-user row count / total volume bounded; sasaran, id, foto_path, hashtag element length bounded
- Signup raw_user_meta_data.name <= 60 chars so handle_new_user insert succeeds
- Future public functions not executable by anon/authenticated/PUBLIC
- Future public tables closed to authenticated
- No other permissive policy on storage.objects or on the three tables widens access
- Bucket foto was not pre-existing with public=true
- rls_auto_enable() exists when 0003 runs

**Deno.serve handler (hapus-akun)**
- Unexpired tokens from logged-out or revoked sessions are rejected
- Holding any valid access token, including an anonymous one, is enough authority to delete the account. No server-side re-auth or recency check.
- The foto folder holds only one level of objects, so exact-name remove of the listed entries empties it
- External grants (Apple Sign in token) need no revocation

**Deno.serve handler (daftar-tester)**
- The first x-forwarded-for element is the real client IP (it is the basis of the per-IP limit)
- The per-IP limit and the daily cap hold under concurrent requests
- The per-IP count query succeeds (on error count is null, treated as 0, and the limit passes)
- req.json() returns an object (a null body makes body.aksi at L120 throw outside any catch)
- JS toLowerCase matches Postgres lower() for every regex-accepted email, otherwise the CHECK fails and the handler returns 500
- Admin re-send does not send twice to the same row (no claim or lock before sending)
- The admin select succeeds (on error the result is reported as ok with total 0)
- Status updates after a send succeed; on failure the row keeps baru/gagal and is re-sent on the next admin run
- The number of admin token guessing attempts is bounded
- SUPABASE_URL and a service key env var are set

**susunPesan / buildMessages / loadToneCard**
- The input p has passed bacaPermintaan, so field bounds and types hold.
- gaya names a known tone card.
- kategori is a KATEGORI_DEF key, or the ?? default applies.
- Client-supplied text stays inside its labeled or quoted section of the prompt.
- paham comes from a server-side TAHAP 1 analysis.

**periksaJawaban**
- ambilScript returns a property-readable value; d.premis read at L224 is outside the L217 try
- ambilScript selects the intended script object
- isi size bounded before JSON.parse
- Model premis matches requested p.premis
- Analisis answer is a meaningful object
- Field content is safe for downstream rendering

**rapikanPaham / parsePaham**
- The text of client-supplied paham strings can be interpolated verbatim into the grounding rules block (newlines and rule-like text included).
- The paham in a script request is a stage-1 result that this server produced earlier.
- Truncating to 300 code units gives a well-formed string.
- For tugas analisis, valid JSON from the model that is not object-shaped is still acceptable to return as a Paham with defaults only.

**kataRobotSah / kataRobot (+ ROBOT regex)**
- Accepted words go into the prompt with their original client casing, and no normalization is needed
- Duplicate accepted words within a round are acceptable
- /i without the u flag does not admit non-ASCII lookalikes of the ASCII literals
- The server and mobile prompt.ts copies stay in sync

**premisKolam**
- kategori names a single category, so only one tag set is unlocked.
- PREMIS is not mutated at runtime, in particular between the bacaPermintaan L132 call and the susunPesan L168 call.
- The premis pool and the category guidance (kategoriDef) refer to the same category.

**tanpaEmDash / ambilScript / isValid**
- Input nesting depth fits in the JS call stack during recursion
- ambilScript returns a non-null object
- A null return from ambilScript is handled by the server caller
- Draft fields are strings once isValid returns true
- The top-level object is the intended script even when the model adds an array-of-objects property

**Added at synthesis (cross-function, not enforced by code found)**
- Prompt copies are synced before every `supabase functions deploy`. Only `npm test` runs `--cek`.
- `syncMap.BATAS` equals the 0004 CHECK numbers.
- Client-generated `newId()` ids (`store.ts` L134) are globally unique across all users and devices, including guest ids migrated by `jalankanPindah`.
- Orphaned anonymous `auth.users` rows (left by a guest sign-out or by a guest becoming a real account) are acceptable and bounded.
- PostgREST and GoTrue `/user` agree on which tokens are valid.

---

## 7. Disagreements between records and the orientation

- **hapus-akun Storage scope.** The orientation says it "deletes everything under foto/<uid>/". Record 05 says it removes direct children only and that nested objects may survive (05; StorageFileApi.ts L1394-L1410). Record 04 also notes that the bucket policy permits nested paths.
- **Copy-sync enforcement.** Record 10 states as an invariant that the mobile and server prompt.ts copies have identical text. Records 02, 07, 09 and 11 list "copies stay in sync" as unestablished. Both are true: the copies are identical today (10), and nothing enforces this at deploy time (02, 07). `sync-prompt.mjs --cek` exists and runs in `npm test`.
- **Quota limit naming.** Record 01 says "account limit (200)". The guest default is 60 and the global default is 5000 (`llm/index.ts` L45-L48). Deployed values are unknown.
- **Line numbering.** Records 08 and 12 cite mobile lines (`periksaJawaban` d.premis at L224, try at L217). Record 01 cites server lines (L225, try at L218-L222). These are the same code at a one-line offset, not a disagreement in substance.
- **Where `periksaJawaban` can throw.** Record 01 says it holds on the parse-error and analisis paths. Record 09 independently confirms `rapikanPaham` is total. Records 08 and 12 identify the one script-path throw. They are consistent.
- **The sync.ts comment and RLS record 04.** `sync.ts` L11-L12 says the clock is server time (trigger). Record 04 says the trigger fires only on UPDATE and a client-supplied `updated_at` is accepted on INSERT. The column default covers the app's own inserts because `keBaris` omits the field.

---

## 8. Where complexity concentrates

See the structured output `fragilityClusters`. In short:

1. The `llm` handler pipeline: ordering, an unguarded tail, key rotation and error passthrough.
2. Shared prompt validation and shaping as a whole: substring premis matching, the client-supplied paham, `ambilScript` dispatch, and two parse passes.
3. The quota model under free anonymous identity minting.
4. Offline-first sync bookkeeping: a global primary key, client ids, batch-fail-forever, the `updated_at` cursor, soft-delete resurrection, and singleton races.
5. Auth state sequencing: local, anonymous and real identities; migration ordering; signOut discarding anonymous sessions; deletion ordering.
6. `daftar-tester`: rate limits without transactions, XFF trust, admin compare, unchecked results.
7. Migrations and default privileges: dependence on project state (role ownership, platform defaults, live policies).
8. `hapus-akun` partial-completion semantics.

---

## 9. Unresolved (carried forward from every record, plus synthesis)

**Platform and runtime**
- Does the resolved `npm:@supabase/supabase-js@2` `getUser(jwt)` always call GoTrue rather than decoding locally? (01)
- Does GoTrue reject unexpired access tokens of signed-out sessions or deleted users? Do outstanding JWTs of a deleted uid stay usable against PostgREST and other functions until `exp`? (01, 05)
- What body size limit does the Supabase edge runtime enforce before `req.text()` (llm L123)? (01)
- What status, body, CORS headers and stack detail does the edge runtime emit when a handler throws? Cases: llm L160 non-JSON 2xx, llm L162 `periksaJawaban` null path, daftar-tester L120 null body, a missing env key at hapus-akun L23/L35. (01, 05, 06, 08)
- Is anonymous sign-in still enabled in the project? What are the GoTrue signup metadata length limits? (01, 04)
- Does the edge proxy preserve or overwrite a client-supplied `x-forwarded-for` first element? (06)
- What is the edge-function wall-clock limit, compared with the 200-row sequential SMTP loop in admin mode? (06)
- verify_jwt is disabled per code comments only; there is no `config.toml` in the repo. (06)
- How does supabase-js `createClient` behave with an undefined key? (05, 06)
- Which supabase-js and storage-js version is resolved at deploy time? The source read was `mobile/node_modules`. (05)
- Does the deployed Storage `remove` delete nested objects under a folder-like prefix (affects termination of the hapus-akun loop)? (05)
- Does `deleteUser` hard-delete by default in the deployed version? (05)

**Database**
- What is the deployed TimeZone for the `current_date` day boundary in `pakai_ai`? (01, 03)
- How does PostgREST coerce a non-integer or out-of-int4 JSON number (from `AI_BATAS_*`) into the int params? (01, 03)
- Who is the deployed owner of `pakai_ai` (the SECURITY DEFINER identity)? What is its actual ACL compared with 0005 L70 and 0006 L11? Do other overloads exist? (03)
- What is the statement or lock timeout for the PostgREST role, given contention on the single `ai_kuota_global` row? (03)
- Are there additional live policies on `storage.objects` or on profil, script and simpanan? (04)
- Which role ran 0004 and 0006, and which role creates later objects? This bounds the reach of `alter default privileges`. (04)
- What EXECUTE grants exist on `set_updated_at()` and on any public function created outside migrations? (04)
- What is the project setting for default grants to `authenticated` on new tables? (04)
- What DB collation and ctype govern `lower()` in the tester CHECK (0007 L13)? (06)
- What are the characteristics of script.id collisions, given `newId()` = base36 ms timestamp plus 5 base36 random chars (`store.ts` L134)? (04; partially resolved at synthesis)
- Does any code fetch Storage by a `foto_path` read from a row? (04)

**Upstream and provider**
- Can the upstream 401/403 `error.message` at the configured baseUrl include partial key material? (01)
- What does postgrest-js return for upsert with `ignoreDuplicates` + `select` + `maybeSingle` on a conflict? (06)
- How does the nodemailer@6 addressparser handle characters the regex accepts (control characters other than whitespace, quotes, `%`, `!`, `/`, non-ASCII)? (06)

**Shared AI code**
- Which gaya values do legitimate clients send (a free-text custom tone)? Check `mobile/lib/options.ts`, the CreateScriptScreen custom-tone input and `TONE_CARDS`. (02, 07)
- Does any built-in `options.ts` KATEGORI label contain more than one tag substring? (11)
- Does a test asserting unique premis names exist? `iteration_log.md` L285 claims one; `selftest.ts` L194-L250 does not show it. (11)
- `KOSONG` in analyze.ts: are there keys that parsePaham does not overwrite? (02)
- Which `groundingBlock` fields reach the prompt, in which message role and position? Partially answered: jenis_produk, sub_kategori, atribut values and atribut_tidak_diketahui go into the user message; asumsi and ringkasan are dropped. (02, 07, 09)
- Is gaya or koreksi used again after `susunPesan`, for example in `kataRobot` LONGGAR? (02)
- Do the `teks` UTF-16 length limits match the form's TextInput `maxLength` semantics? (07)
- Does the deployed `_shared/ai` copy equal the checked-in copy? (02, 07, 09, 10, 12)
- What do `tembak`'s `max_tokens` and `response_format` imply for the size of `isi`? (08)
- How does the app consume an analisis default Paham, including `cukup_untuk_script` defaulting to true? Can it be told apart from a real one? (08, 09)
- How does the app render caption, hashtag and visual, which `isValid` does not check? (08)
- Does the app's script request always send a `paham` produced by an earlier `periksaJawaban`, or can it be a persisted draft (`drafBikin`)? (09)
- Are exceptions thrown from `callOnce`, `ambilScript` or `isValid` caught in `generateScripts` beyond `llm.ts` L429? (12)
- Is the unsanitized raw-array branch in `promptV3.ts` `ambilV3` (L164-L165) cleaned elsewhere? Is `labV3.ts` L40 ROBOT lab-only? (10, 12)
- Does V8 `JSON.parse` throw before `tanpaEmDash` on deeply nested input? (12)

**Added at synthesis**
- Is an anonymous identity ever linked to, or cleaned up after, a guest's later real account? No code was found. How many orphaned anonymous `auth.users` rows, each with a `profil` row from `handle_new_user`, accumulate?
- Is there any deploy script or CI that runs `sync-prompt --cek` before `supabase functions deploy`? `mobile/SUPABASE.md` L88 describes the deploy procedure and was not inspected here.
- Does the OAuth return path (`affili://auth`) have any defence beyond the PKCE verifier, given that other apps can open the scheme? How do `exp+affili` and `com.affili.app` registrations interact?
- Is `__DEV__` reliably false in every distributed build (EAS profiles in `eas.json`), so that the 8099 poll and `affili://dev/*` are absent?
- Are `affili.session.v1` contents (the `local` flag) ever trusted for anything server-side? None was found. The server sees only the token.
