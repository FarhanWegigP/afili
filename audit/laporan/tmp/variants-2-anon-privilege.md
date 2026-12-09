# Variant Analysis Report: anonymous (guest) identities with account-level rights

## Summary

| Field | Value |
|-------|-------|
| **Original Bug** | Anonymous Supabase sessions (`signInAnonymously`, `is_anonymous=true`, role `authenticated`) get the same rights as real accounts, and anyone can mint them with the public anon key. Limits are counted per `user_id`, and the one global AI budget is shared between guests and real users. |
| **Analysis Date** | 2026-12-09 |
| **Codebase** | /Users/wegig/afili (supabase/migrations, supabase/functions, mobile/) |
| **Variants Found** | 36 confirmed (23 medium, 12 low, 1 informational); 37 ruled out |
| **Coverage** | 10/10 axes swept, 2 rounds. The run stopped at the 2-round cap, so the sweep was **not exhausted**. |

Many of the 36 blocks below describe the same defect from a different spot. The tooling needs one block per confirmed site, so they are listed separately. In practice they collapse into **five fixes**:

1. **AI budget** (llm/index.ts:134/138/142, 0005:60/65, SUPABASE.md:22/69/106): guests draw from the shared `ai_kuota_global`. About 84 fresh anonymous uids (5000 / 60) exhaust it for everyone for the day.
2. **Table writes** (0002:53/130/156/160/164/171/172/173, 0004:22 x2, 0004:36/38, sync.ts:148/164, auth.ts:342, plus the column-size gaps at 0002:57/62/94/131): RLS and grants are `to authenticated` with no `is_anonymous` check and no row-count cap.
3. **Storage** (0002:178/186, 0004:56, hapus-akun:48): the `foto` bucket accepts unlimited 5 MB files from any guest.
4. **Public tester form** (daftar-tester:146/157): the per-IP key can be spoofed, so one actor can drain the shared daily cap. Same pattern: a limit keyed on a rotatable identity, plus a global cap shared with real users.
5. **Latent defaults** (0001:51/58, 0002:36, 0006:29): unused or not-yet-exploitable spots that would repeat the bug if code were added.

Severity is capped at medium because RLS ownership checks still hold. No finding gives cross-user read or write access. The impact is availability and cost: the shared AI budget, database storage, Storage quota, and the tester signup funnel.

## Original Vulnerability

**Root Cause:** Anyone can mint anonymous identities freely (`signInAnonymously` with the public anon key gives role `authenticated` with `is_anonymous=true`). These identities reach account-level capabilities without any check of the `is_anonymous` claim and without any limit that is not tied to one identity. That covers AI calls drawing on `ai_kuota_global`, RLS insert/update on profil/script/simpanan, and writes to the storage bucket `foto`. Each limit is counted per `user_id`, so minting a new identity resets it, and the single global counter is shared with real accounts.

**Location:** `supabase/functions/llm/index.ts:134` in the `Deno.serve` request handler

```ts
const batas = data.user.is_anonymous ? BATAS.tamu : BATAS.akun;
const { data: status, error: errKuota } = await admin.rpc('pakai_ai', {
  uid: data.user.id,
  batas,
  batas_global: BATAS.global,
});
if (errKuota) return json({ error: 'server' }, 500);
if (status === 'user') return json({ error: 'kuota_user', tamu: !!data.user.is_anonymous }, 429);
if (status === 'global') return json({ error: 'kuota_global' }, 503);
```

`is_anonymous` only picks the per-uid limit (60 vs 200). Guests pass the same `BATAS.global` (5000) as real accounts, and nothing is keyed by IP or device. The seed instances are `0005_ai_kuota.sql:45-68`, `0002_data.sql:155-189`, `0003_rapikan_keamanan.sql:12-20` and `0004_kunci_akses.sql:56-59`.

## Search Methodology

Ten axes, each climbing from the exact seed line (level 0) to a semantic pass (level 3). Every axis re-ran the level 0 calibration, and each run hit only `llm/index.ts:134`. Those duplicate rows are left out below.

| Version | Axis | Pattern | Tool | Matches | Outcome |
|---------|------|---------|------|---------|---------|
| v0 | all | `const batas = data\.user\.is_anonymous \? BATAS\.tamu : BATAS\.akun;` | ripgrep | 1 | Calibration only (original) |
| v1 | rls / grants | `is_anonymous\|auth\.jwt` over *.sql + *.ts | grep | 3 | **0 SQL hits.** No policy, grant or RPC checks the claim. That one negative result is what drives every table and storage finding. |
| v2 | rls | `create policy\|alter policy\|drop policy` | grep | 14 | 4 policies (profil, script, simpanan, foto), each created in 0002 and altered in 0003. All are owner-only. |
| v3 | rls | `to authenticated\|grant .* to authenticated\|alter default privileges\|enable row level security\|revoke` | grep | 22 | Tables with RLS on and no policy (chat_kuota, laporan, ai_kuota*, tester) are closed. Excluded. |
| v1 | grants | `grant select, insert, update, delete on public\.\w+ +to authenticated` | grep | 4 | 0002:171-173, 0004:22. All TP. |
| v2 | grants | `(grant\|revoke) .* (from\|to) (anon\|authenticated\|public)\|alter default privileges` | grep | 29-30 | Default privileges are revoked only from anon (0004:12-13). Revokes on 0005:33 / 0007:26 are correct (FP). |
| v3 | grants | functions and tables cross-checked against `revoke execute` | manual | 13 | Default function EXECUTE for PUBLIC is never revoked: 0006:29 (TP, latent). set_updated_at is FP. |
| v1 | storage | `storage\.(objects\|buckets)\|bucket_id\|file_size_limit\|allowed_mime\|foldername` | grep | 9 | 0002:178/186, 0003:18, 0004:56. TP. |
| v3 | storage | `storage\.from\(\|\.upload\(\|signInAnonymously\|foto_path` | grep | 3 | The app never uploads. The bucket is reachable only through the API, and still writable by guests. |
| v1 | quota RPCs | `pakai_ai\|pakai_kuota\|chat_kuota\|ai_kuota_global\|batas_global\|BATAS\.tamu\|is_anonymous` | grep | 30 | pakai_ai (live), pakai_kuota (no caller). |
| v2 | quota RPCs | `on conflict \(user_id, hari\)` / `on conflict \(hari\)` | grep + read | 3 | Two per-uid counters and one shared global row. |
| v2 | quota RPCs | `x-forwarded-for\|ip_hash` in functions | grep | 3 | Only daftar-tester limits by IP. llm has no limit that is not tied to one identity. |
| v2 | edge fns | `admin\.auth\.getUser\(\|auth\.getUser\(` | ripgrep | 2 | llm:116 (dup of original) and hapus-akun:39 (self-scoped, FP). |
| v3 | edge fns | `Deno\.serve\|kunciAdmin\(\|SERVICE_ROLE\|auth\.admin\.` | ripgrep | 3 | 3 service-role handlers. daftar-tester takes no user token. |
| v1 | auth triggers | `handle_new_user\|on_auth_user_created\|after insert on auth\.users` | ripgrep | 4 | 0002:36-48. No WHEN clause, no is_anonymous filter (low). |
| v1 | auth config | `config.toml / enable_anonymous_sign_ins / rate_limit` | ls + ripgrep | 0 | No config.toml. Auth settings exist only in the dashboard. |
| v1 | auth config | `captcha\|hcaptcha\|turnstile\|captchaToken` | ripgrep | 1 | SUPABASE.md:106 says outright that there is no CAPTCHA. |
| v3 | auth config | `Allow anonymous\|Confirm email\|rate-limit` (docs) | ripgrep | 3 | SUPABASE.md:22/69/106. TP (config layer). |
| v2 | client flows | `supabase\.(from\|rpc\|storage\|functions\|auth)\(\|\.upsert\(\|\.update\(` in mobile/ | grep | 17 | Every guest/account gate lives only in the client (`user.local`, email present). |
| v2 | non-identity limits | `x-forwarded-for\|x-real-ip\|cf-connecting-ip\|remoteAddr` | ripgrep | 1 | daftar-tester:146 takes the leftmost XFF entry, which the caller can spoof. TP. |
| v2 | non-identity limits | `429\|503\|terlalu-sering\|count: 'exact'\|onConflict` | ripgrep + read | 8 | daftar-tester:157 is a global cap anyone can drain (TP). :149 fail-open and :162 email dedup are FP. |
| v1 | row size/count | `char_length\(\|add constraint\|coalesce\(` | ripgrep | 14 | All per-row CHECKs. None caps rows per user. |
| v2 | row size/count | guest-writable columns without a CHECK (manual diff 0002 vs 0004) | ripgrep + manual | 6 | sasaran, foto_path, script.id, simpanan.id, hashtag elements and dimensions. TP (low). |
| v3 | row size/count | `count\(\|trigger .* before insert\|is_anonymous\|cron\|purge` | ripgrep | 4 | No per-user row cap and no purge of stale anonymous users anywhere. |

**Patterns that produced mostly noise:** client-side matches (`mobile/lib/llm.ts`, `auth.ts`, `supabase.ts`, `config.ts`, `.env`). The client is not a trust boundary, so these were duplicates or preconditions, not sinks (see False Positive Patterns).

**Final Pattern (the one that found the most variants):** a policy or grant aimed at `authenticated` that allows INSERT/UPDATE (or `for all`) in a migration that never mentions `is_anonymous`.

```bash
# Policies/grants giving write to `authenticated` with no guest gate anywhere in the migration set
rg -n "(for all|for insert|for update|grant .*(insert|update).* to authenticated|on storage\.objects)" supabase/migrations \
  && ! rg -q "is_anonymous" supabase/migrations
```

## Findings

### Variant #1: `script sendiri` policy gives guests unlimited writes

| Severity | Confidence | Status |
|----------|------------|--------|
| Medium | High | Confirmed |

**Location:** `supabase/migrations/0002_data.sql:160`

```sql
create policy "script sendiri" on public.script
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
-- effective form, 0003_rapikan_keamanan.sql:14
alter policy "script sendiri" on public.script to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
```

**Analysis:** The policy checks ownership and nothing else. Anonymous sessions have role `authenticated`, and 0004:22 grants them full CRUD. No row cap exists, so a guest can insert unlimited rows of about 23 KB each into shared database storage. The "defaults to PUBLIC" part of the original claim is wrong: anon has `uid = NULL` and is revoked in 0004. The guest path is the real issue. A side effect is that `script.id` is a global, client-chosen PK, so a guest can take ids before real users do.

**Exploitability:**
- [x] Reachable from external input: `signInAnonymously` → `POST /rest/v1/script`
- [x] User-controlled data: row content and row count
- [x] No sanitization: no `is_anonymous` check, no per-IP or global guest cap

---

### Variant #2: `simpanan sendiri` policy gives guests unlimited writes

| Severity | Confidence | Status |
|----------|------------|--------|
| Medium | High | Confirmed |

**Location:** `supabase/migrations/0002_data.sql:164`

```sql
create policy "simpanan sendiri" on public.simpanan
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
```

**Analysis:** Same structure as script. The effective policy is at 0003:16 (`to authenticated`, owner only) and the grant at 0004:22. Rows are capped at 10000 chars each (0004:46) but there is no cap on row count, so storage grows without bound.

**Exploitability:**
- [x] Reachable from external input: anon sign-in → `/rest/v1/simpanan`
- [x] User-controlled data
- [x] No sanitization: no guest gate, no row cap

---

### Variant #3: `foto sendiri` storage policy lets guests upload without limit

| Severity | Confidence | Status |
|----------|------------|--------|
| Medium | High | Confirmed |

**Location:** `supabase/migrations/0002_data.sql:186`

```sql
create policy "foto sendiri" on storage.objects
  for all
  using      (bucket_id = 'foto' and (storage.foldername(name))[1] = auth.uid()::text)
  with check (bucket_id = 'foto' and (storage.foldername(name))[1] = auth.uid()::text);
```

**Analysis:** The bucket is `foto` (the task text said `foo`). The effective policy is 0003:18-20, scoped `to authenticated`, and it checks only the bucket and the first folder segment. 0004:56 later caps each file at 5 MB and limits it to image MIME types, but nothing caps file count or total bytes per user or across guests. Storage quota and egress are per project, so this is the strongest "guest exhausts a shared resource" case among the table and storage findings.

**Exploitability:**
- [x] Reachable from external input: guest JWT → `PUT /storage/v1/object/foto/<uid>/*`
- [x] User-controlled data: file count, content up to 5 MB, number of identities
- [x] No sanitization: no `is_anonymous` in the policy, no per-user or guest quota

---

### Variant #4: live grant of full CRUD to `authenticated` (guests included)

| Severity | Confidence | Status |
|----------|------------|--------|
| Medium | High | Confirmed |

**Location:** `supabase/migrations/0004_kunci_akses.sql:22`

```sql
revoke all on public.profil, public.script, public.simpanan from authenticated;
grant select, insert, update, delete on public.profil, public.script, public.simpanan to authenticated;
```

**Analysis:** This is the grant in force today. No later migration (0005-0007) adds a RESTRICTIVE policy or an `auth.jwt()->>'is_anonymous'` check. The CHECKs in the same migration (lines 30-46) limit row size, not row count. One guest identity can fill the database by itself; minting more identities only spreads the load. Confidentiality and integrity are intact because RLS still isolates rows.

**Exploitability:**
- [x] Reachable from external input: PostgREST on all three tables
- [x] User-controlled data
- [x] No sanitization: no guest gate, no row quota. GoTrue's per-IP anonymous limit (about 30/h by default) only slows down minting.

---

### Variant #5: original grant in 0002 (superseded by an identical one)

| Severity | Confidence | Status |
|----------|------------|--------|
| Medium | High | Confirmed |

**Location:** `supabase/migrations/0002_data.sql:171`

```sql
grant select, insert, update, delete on public.profil   to authenticated;
grant select, insert, update, delete on public.script   to authenticated;
grant select, insert, update, delete on public.simpanan to authenticated;
```

**Analysis:** This is where the over-broad grant first appears. 0004 revokes it and grants back the same rights, so the effective privilege is unchanged. A fix here alone does nothing. The fix belongs in RLS (a RESTRICTIVE policy using `coalesce((auth.jwt()->>'is_anonymous')::boolean,false)=false`). Treat this as a duplicate root location of Variant #4.

**Exploitability:**
- [x] Reachable from external input
- [x] User-controlled data
- [x] No sanitization

---

### Variant #6: hardening in 0004 treats "without login" as only the `anon` role

| Severity | Confidence | Status |
|----------|------------|--------|
| Medium | High | Confirmed |

**Location:** `supabase/migrations/0004_kunci_akses.sql:22`

```sql
-- Ternyata `anon` (siapa pun, tanpa login) punya SELECT/INSERT/UPDATE/DELETE di
-- semua tabel public ...
revoke all on all tables in schema public from anon;
...
grant select, insert, update, delete on public.profil, public.script, public.simpanan to authenticated;
```

**Analysis:** The revoke at line 10 is correct. The flaw is the assumption in the comment at lines 6-9: it equates "without logging in" with `anon`. Self-minted anonymous users carry `authenticated`, so they land on line 22. The app never needs guest writes: sync.ts and auth.ts:342 run only for real accounts, and auth.ts:369-371 says the anonymous account holds only quota counters. Guests therefore hold rights they never use.

**Exploitability:**
- [x] Reachable from external input: `/rest/v1/{script,simpanan,profil}`, `/storage/v1/object/foto/<uid>/…`
- [x] User-controlled data
- [x] No sanitization: no RESTRICTIVE `is_anonymous` policy

---

### Variant #7: `foto` bucket has per-file limits only

| Severity | Confidence | Status |
|----------|------------|--------|
| Medium | High | Confirmed |

**Location:** `supabase/migrations/0004_kunci_akses.sql:56`

```sql
update storage.buckets
set file_size_limit = 5 * 1024 * 1024,
    allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp', 'image/heic']
where id = 'foto';
```

**Analysis:** The only limits are 5 MB per file and the image type. Nothing caps object count or bytes per user, per guest or across guests. The app has no `.upload` call, so honest clients never write here, and the bucket is an API-only attack surface. Fix: add `and coalesce((select (auth.jwt()->>'is_anonymous')::boolean), false) = false` to the policy's check, or drop write access until photos ship.

**Exploitability:**
- [x] Reachable from external input
- [x] User-controlled data: file count, content up to 5 MB each
- [x] No sanitization: no per-user, byte or guest cap

---

### Variant #8: `pakai_ai` increments one global counter shared by guests and accounts

| Severity | Confidence | Status |
|----------|------------|--------|
| Medium | High | Confirmed |

**Location:** `supabase/migrations/0005_ai_kuota.sql:60`

```sql
  insert into public.ai_kuota_global (hari, jumlah)
  values (current_date, 1)
  on conflict (hari)
    do update set jumlah = public.ai_kuota_global.jumlah + 1
  returning jumlah into n;
```

**Analysis:** Every call that passes the per-uid check adds to the same daily row. Guests below 60 calls always reach it. About 84 fresh guests exhaust 5000, after which every caller gets 503 `kuota_global`. The cap bounds cost but gives real users no reserved capacity. This is where the "guest exhausts shared resource" half of the bug should be fixed, with a separate guest counter or a guest-specific cap.

**Exploitability:**
- [x] Reachable from external input: anon key → `signInAnonymously` → llm → `pakai_ai`
- [x] User-controlled data: number of identities and calls
- [x] No sanitization: no guest global cap, no IP or device limit

---

### Variant #9: llm passes the same `batas_global` for guests and accounts

| Severity | Confidence | Status |
|----------|------------|--------|
| Medium | High | Confirmed |

**Location:** `supabase/functions/llm/index.ts:138`

```ts
    batas_global: BATAS.global,
```

**Analysis:** Before the RPC, the handler checks only the token, the body shape and the per-uid quota. It never reads `x-forwarded-for` or a device ID, unlike daftar-tester:146. That allows up to about 5000 OpenAI completions per day (up to 2500 output tokens each) billed to the owner, then a denial of service for real accounts. The 0005 comment presents the global counter as the defense against anonymous farming, but because guests share it, it becomes the DoS lever. Same call as the original. Merge it with that finding.

**Exploitability:**
- [x] Reachable from external input: public function, `--no-verify-jwt`, any valid JWT
- [x] User-controlled data: identity count
- [x] No sanitization: no guest-only global cap, no per-IP limit

---

### Variant #10: daftar-tester per-IP limit keyed on the spoofable leftmost XFF entry

| Severity | Confidence | Status |
|----------|------------|--------|
| Medium | High | Confirmed |

**Location:** `supabase/functions/daftar-tester/index.ts:146`

```ts
const ip = (req.headers.get('x-forwarded-for') ?? '').split(',')[0].trim() || 'tanpa-ip';
const ipHash = await sha256(`${ip}:affili-tester`);
```

**Analysis:** The caller controls the leftmost XFF entry, because proxies append the real address to the right. The code comment admits this (QA ISSUE-012). It is the same root cause: a per-identity limit where the identity can be rotated for free. Impact is bounded by `BATAS_HARIAN`, but this bypass is what makes Variant #11 possible.

**Exploitability:**
- [x] Reachable from external input: unauthenticated `POST /functions/v1/daftar-tester`
- [x] User-controlled data: a random `X-Forwarded-For` per request
- [x] No sanitization: no captcha. The honeypot field `situs` stops only naive bots.

---

### Variant #11: daftar-tester global daily cap drainable by one actor

| Severity | Confidence | Status |
|----------|------------|--------|
| Medium | High | Confirmed |

**Location:** `supabase/functions/daftar-tester/index.ts:157`

```ts
  if ((harian ?? 0) >= BATAS_HARIAN) return json({ error: 'terlalu-sering' }, 429);
```

**Analysis:** This is the only limit not tied to one identity, and it is shared with every real applicant. About 50 POSTs, each with a fresh XFF and a fresh email, fill it. Real testers then get 429 for a rolling 24 hours, and the attacker can repeat this daily. The attacker can also make the server send up to 50 emails a day to arbitrary addresses. This is the same pattern as `ai_kuota_global`, and it hits the pre-launch TestFlight funnel.

**Exploitability:**
- [x] Reachable from external input
- [x] User-controlled data: email and XFF
- [x] No sanitization: no per-source reservation, captcha or proof-of-work

---

### Variant #12: llm returns 503 to everyone once guests drain the global budget

| Severity | Confidence | Status |
|----------|------------|--------|
| Medium | High | Confirmed |

**Location:** `supabase/functions/llm/index.ts:142`

```ts
  if (status === 'global') return json({ error: 'kuota_global' }, 503);
```

**Analysis:** This is where the denial of service shows up. `BATAS.tamu = 60` (line 47), and the per-uid check runs first, so each new guest uid adds 60 to the global count. ceil(5000/60) = 84 sign-ins exhaust AI for the day. The finding is the same as Variants #8, #9 and the original. Merge them.

**Exploitability:**
- [x] Reachable from external input
- [x] User-controlled data
- [x] No sanitization

---

### Variant #13: global comparison in `pakai_ai` has no guest bucket

| Severity | Confidence | Status |
|----------|------------|--------|
| Medium | High | Confirmed |

**Location:** `supabase/migrations/0005_ai_kuota.sql:65`

```sql
  if n > batas_global then return 'global'; end if;
```

**Analysis:** `ai_kuota_global` is keyed only on `hari`, and `pakai_ai(uid, batas, batas_global)` takes no guest flag. The migration's own comment (lines 21-23) says the cap exists because guests can be minted endlessly, yet guests and accounts share it. Merge with Variant #8.

**Exploitability:**
- [x] Reachable from external input: only through llm, since EXECUTE is revoked from client roles (line 70)
- [x] User-controlled data
- [x] No sanitization

---

### Variant #14: `script` table has no row-count cap

| Severity | Confidence | Status |
|----------|------------|--------|
| Medium | High | Confirmed |

**Location:** `supabase/migrations/0002_data.sql:53`

```sql
create table if not exists public.script (
  ...
  id          text primary key,
  user_id     uuid not null references auth.users on delete cascade,
```

**Analysis:** No migration (0001-0007) adds a count trigger, a row-cap function or a per-user quota on script. The client's own deletes are soft deletes (`deleted_at`), so they never reclaim space. A guest can upsert unlimited rows, each about 23 KB plus the unbounded columns in Variants #30-#32.

**Exploitability:**
- [x] Reachable from external input: PostgREST upsert with `user_id` = own uid
- [x] User-controlled data
- [x] No sanitization: no `is_anonymous` in WITH CHECK, no row cap, no IP or global limit

---

### Variant #15: `simpanan` table has no row-count cap

| Severity | Confidence | Status |
|----------|------------|--------|
| Medium | High | Confirmed |

**Location:** `supabase/migrations/0002_data.sql:130`

```sql
create table if not exists public.simpanan (
  id         text primary key,
  user_id    uuid not null references auth.users on delete cascade,
  teks       text not null,
```

**Analysis:** The only control is `simpanan_teks_panjang` (10000 chars per row, 0004:46). Rows are soft-deleted and never purged. Unlimited rows per identity, times unlimited identities, means storage grows without bound.

**Exploitability:**
- [x] Reachable from external input
- [x] User-controlled data
- [x] No sanitization

---

### Variant #16: `script_hashtag_jumlah` bounds only the first array dimension

| Severity | Confidence | Status |
|----------|------------|--------|
| Medium | High | Confirmed |

**Location:** `supabase/migrations/0004_kunci_akses.sql:38`

```sql
  add constraint script_hashtag_jumlah check (coalesce(array_length(hashtag, 1), 0) <= 30),
```

**Analysis:** `text[]` accepts multi-dimensional arrays, so a 30 x 100000 array passes. No CHECK limits element length either. This defeats the stated purpose of the 0004 block (line 27: "satu user bisa nulis baris berukuran megabyte lewat API"). Guests reach it through `script sendiri`. The practical bound is only the gateway or PostgREST body limit.

**Exploitability:**
- [x] Reachable from external input: guest POST/PATCH `/rest/v1/script`
- [x] User-controlled data: the whole array literal
- [x] No sanitization: no `array_ndims(hashtag) = 1`, no element-length CHECK, no guest gate

---

### Variant #17: script per-row CHECKs do not bound the row

| Severity | Confidence | Status |
|----------|------------|--------|
| Medium | High | Confirmed |

**Location:** `supabase/migrations/0004_kunci_akses.sql:36`

```sql
  add constraint script_teks_panjang check (char_length(coalesce(teks, '')) <= 10000),
```

**Analysis:** The checked columns add up to about 23k chars (produk 500 + premis 300 + isi 8000 + teks 10000 + caption 4000 + labels). `foto_path`, `sasaran` and hashtag elements are unchecked, so one row can approach the request body limit. Combined with no row cap and guest write access, guests can fill the shared database.

**Exploitability:**
- [x] Reachable from external input
- [x] User-controlled data: every column and the row count
- [x] No sanitization

---

### Variant #18: `foto` objects of abandoned guests are never purged

| Severity | Confidence | Status |
|----------|------------|--------|
| Medium | High | Confirmed |

**Location:** `supabase/functions/hapus-akun/index.ts:48`

```ts
  for (let putaran = 0; putaran < 100; putaran++) {
    const { data: files, error: errList } = await admin.storage.from('foto').list(uid, { limit: 1000 });
```

**Analysis:** The underlying sink is the `foto sendiri` policy (Variant #3). The cleanup side adds to it: only guests that call hapus-akun ever get cleaned up. supabase/ has no cron or purge of `is_anonymous` users, so files uploaded by abandoned guests stay forever. The 100 x 1000 loop bound is a minor secondary issue (orphans above 100k files per user).

**Exploitability:**
- [x] Reachable from external input: direct upload with a guest JWT
- [x] User-controlled data
- [x] No sanitization: no guest gate, no object cap, no anonymous-user purge

---

### Variant #19: setup doc confirms anonymous sign-in has no CAPTCHA

| Severity | Confidence | Status |
|----------|------------|--------|
| Medium | High | Confirmed |

**Location:** `mobile/SUPABASE.md:106`

```md
**Belum dikerjain:** CAPTCHA buat login anonim. Sekarang yang nahan pembuatan
akun tamu massal cuma rate-limit bawaan Supabase per IP plus `AI_BATAS_GLOBAL`.
```

**Analysis:** The code matches the doc. `mobile/lib/llm.ts:94` calls `signInAnonymously()` without `captchaToken`, and nothing under supabase/ sets captcha or rate limits (there is no config.toml). At about 30 anonymous sign-ups per IP per hour, 84 identities need about 3 IPs for one hour.

**Exploitability:**
- [x] Reachable from external input: GoTrue anonymous signup and llm are both public
- [x] User-controlled data: identity count
- [x] No sanitization: no captcha, no guest-specific cap

---

### Variant #20: setup step enables anonymous sign-in with no mitigation alongside it

| Severity | Confidence | Status |
|----------|------------|--------|
| Medium | Medium | Confirmed |

**Location:** `mobile/SUPABASE.md:69`

```md
2. **Login anonim.** Authentication → Sign In / Providers →
   **Allow anonymous sign-ins = on**. Tanpa ini, tamu dapet pesan "butuh akun".
```

**Analysis:** This is the setting that turns the bug on. The step does not tell the operator to enable captcha or tighten `rate_limit.anonymous_users`. Report it together with Variant #19.

**Exploitability:**
- [x] Reachable from external input
- [x] User-controlled data
- [x] No sanitization

---

### Variant #21: "Confirm email = off" gives a second free minting path

| Severity | Confidence | Status |
|----------|------------|--------|
| Medium | Low | Confirmed |

**Location:** `mobile/SUPABASE.md:22`

```md
matiin dulu: **Authentication → Providers → Email → Confirm email = off**.
```

**Analysis:** If the Email provider is still on (it is on by default in Supabase) and confirmation is off, `POST /auth/v1/signup` with the public key returns a session for any made-up email. Those users have `is_anonymous=false`. They get `BATAS.akun` (200), they would pass any `is_anonymous` gate added later, and they draw on the same global budget. The app itself now uses only `signInAnonymously`, `signInWithOAuth` and `signInWithIdToken`. Confidence is low because the real provider state is only in the dashboard. Check Auth → Providers → Email. Fix: disable the Email provider, or turn confirmation back on and add captcha, and update the doc.

**Exploitability:**
- [x] Reachable from external input: GoTrue `/signup` with the bundled key
- [x] User-controlled data: any email and password
- [x] No sanitization: only GoTrue's default per-IP signup limit

---

### Variant #22: script grant in 0002 (guest write the product never intended)

| Severity | Confidence | Status |
|----------|------------|--------|
| Medium | High | Confirmed |

**Location:** `supabase/migrations/0002_data.sql:172`

```sql
grant select, insert, update, delete on public.script   to authenticated;
```

**Analysis:** By design, guest scripts stay on the device (llm.ts:75, and sync.ts returns early when `user.local`), yet the server grants guests full DML. The grant is re-issued unchanged at 0004:22. Even a single identity can insert without limit, so a row cap is needed alongside the `is_anonymous` gate. Free-tier database storage (for example 500 MB) is shared by everyone.

**Exploitability:**
- [x] Reachable from external input
- [x] User-controlled data
- [x] No sanitization

---

### Variant #23: simpanan grant in 0002

| Severity | Confidence | Status |
|----------|------------|--------|
| Medium | High | Confirmed |

**Location:** `supabase/migrations/0002_data.sql:173`

```sql
grant select, insert, update, delete on public.simpanan to authenticated;
```

**Analysis:** Same as Variant #22, for simpanan. Re-granted at 0004:22. The app never syncs simpanan for guests.

**Exploitability:**
- [x] Reachable from external input
- [x] User-controlled data
- [x] No sanitization

---

### Variant #24: `profil sendiri` policy lets guests rewrite their profil row

| Severity | Confidence | Status |
|----------|------------|--------|
| Low | High | Confirmed |

**Location:** `supabase/migrations/0002_data.sql:156`

```sql
create policy "profil sendiri" on public.profil
  for all using (auth.uid() = id) with check (auth.uid() = id);
```

**Analysis:** The effective form is 0003:12, with no `is_anonymous` check. Impact is bounded: `id` is the PK (one row per identity), the trigger creates that row anyway, and the size is capped by 0004:42-43. The policy only adds the ability to rewrite the row.

**Exploitability:**
- [x] Reachable from external input: `/rest/v1/profil`
- [x] User-controlled data: own row only
- [ ] No sanitization: size is capped and the row is 1:1 with the identity

---

### Variant #25: `foto` bucket created where its guest-writable policy is defined

| Severity | Confidence | Status |
|----------|------------|--------|
| Low | Medium | Confirmed |

**Location:** `supabase/migrations/0002_data.sql:178`

```sql
insert into storage.buckets (id, name, public)
values ('foto', 'foto', false)
on conflict (id) do nothing;
```

**Analysis:** The bucket insert on its own is not exploitable today, since 0004:56 adds size and MIME limits. It is a duplicate anchor for Variant #3: the live problem is the policy at lines 185-189.

**Exploitability:**
- [x] Reachable from external input
- [x] User-controlled data
- [ ] No sanitization: per-file limits were added later

---

### Variant #26: `pakai_kuota` is a per-uid-only counter with no global cap (latent)

| Severity | Confidence | Status |
|----------|------------|--------|
| Low | Medium | Confirmed |

**Location:** `supabase/migrations/0001_chatbot.sql:51`

```sql
create or replace function public.pakai_kuota(uid uuid, batas int)
returns boolean
language plpgsql
security definer
```

**Analysis:** Keyed only by `(user_id, hari)`, with no guest awareness and no global cap. It is weaker than `pakai_ai`. There is no caller today, and EXECUTE is revoked from client roles (line 68) but granted to service_role (0006:14-24). Any future chat function that accepts guests would get OpenAI cost with no upper bound.

**Exploitability:**
- [ ] Reachable from external input: no caller today
- [x] User-controlled data: identity, via `signInAnonymously`
- [x] No sanitization: no guest gate, no global cap

---

### Variant #27: `handle_new_user` creates a profil row for every guest

| Severity | Confidence | Status |
|----------|------------|--------|
| Low | High | Confirmed |

**Location:** `supabase/migrations/0002_data.sql:36`

```sql
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profil (id, nama)
  values (new.id, coalesce(new.raw_user_meta_data->>'name', ''))
  on conflict (id) do nothing;
```

**Analysis:** The trigger (lines 46-48) has no `WHEN (new.is_anonymous = false)` condition, and nothing purges stale anonymous users. Each guest leaves a permanent row. It is bounded and 1:1 with `auth.users`, so it adds a constant factor and does not amplify anything.

**Exploitability:**
- [x] Reachable from external input
- [ ] User-controlled data: only how many identities exist
- [x] No sanitization

---

### Variant #28: sync soft-delete update reachable directly by guests

| Severity | Confidence | Status |
|----------|------------|--------|
| Low | Medium | Confirmed |

**Location:** `mobile/lib/sync.ts:148`

```ts
    const { error } = await supabase
      .from('script')
      .update({ deleted_at: new Date().toISOString() })
      .in('id', hapus);
```

**Analysis:** The app gate (`pemilikSekarang() !== u`, `user.local`) exists only on the client. A guest JWT can issue the same PostgREST request. The fix belongs in the RLS policy, not this call site. This is a consumer of Variant #1.

**Exploitability:**
- [x] Reachable from external input
- [x] User-controlled data: own rows only
- [x] No sanitization: server-side

---

### Variant #29: profil update gated only on the client

| Severity | Confidence | Status |
|----------|------------|--------|
| Low | High | Confirmed |

**Location:** `mobile/lib/auth.ts:342`

```ts
  if (!u.local && supabase) {
    ...
    await supabase.from('profil').update({ nama: bersih }).eq('id', u.id);
```

**Analysis:** `!u.local` is enforced only in the app. A guest can PATCH `/rest/v1/profil?id=eq.<own uid>` directly. The impact is storage bloat limited to its own row, which is capped by 0004:42-43. Consumer of Variant #24.

**Exploitability:**
- [x] Reachable from external input
- [x] User-controlled data
- [ ] No sanitization: row size is capped

---

### Variant #30: `script.sasaran` has no length CHECK

| Severity | Confidence | Status |
|----------|------------|--------|
| Low | High | Confirmed |

**Location:** `supabase/migrations/0002_data.sql:62`

```sql
  sasaran     text,
```

**Analysis:** No 0004 constraint references `sasaran`, and the client (`syncMap.ts:98`) does not truncate it. A direct guest write can store a value bounded only by the request body limit, which defeats the per-row budget of 0004. Amplifies Variant #1.

**Exploitability:**
- [x] Reachable from external input
- [x] User-controlled data
- [x] No sanitization: missing `char_length(coalesce(sasaran,''))` CHECK

---

### Variant #31: `script.foto_path` has no length or format CHECK

| Severity | Confidence | Status |
|----------|------------|--------|
| Low | High | Confirmed |

**Location:** `supabase/migrations/0002_data.sql:94`

```sql
  foto_path   text,
```

**Analysis:** The client never writes it (`fotoId` is in `LOKAL_SAJA` in syncMap.ts), so it is pure attack surface. No server code dereferences it today, so there is no path-traversal impact, only payload size. A strict CHECK (for example `<= 200` and a uid prefix) or a column-level revoke would cost nothing.

**Exploitability:**
- [x] Reachable from external input
- [x] User-controlled data
- [x] No sanitization

---

### Variant #32: `script.id` is a client-chosen global text PK with no length cap

| Severity | Confidence | Status |
|----------|------------|--------|
| Low | High | Confirmed |

**Location:** `supabase/migrations/0002_data.sql:57`

```sql
  id          text primary key,
```

**Analysis:** It is bounded only by the btree tuple limit (about 2.7 KB), which adds to both the row and the global PK index. It is also not scoped per user, so a guest that inserts a guessable id first makes a real user's insert fail with a PK conflict.

**Exploitability:**
- [x] Reachable from external input
- [x] User-controlled data
- [x] No sanitization: no length CHECK

---

### Variant #33: `simpanan.id` is a client-chosen global text PK with no length cap

| Severity | Confidence | Status |
|----------|------------|--------|
| Low | High | Confirmed |

**Location:** `supabase/migrations/0002_data.sql:131`

```sql
  id         text primary key,
```

**Analysis:** Same as Variant #32. Low impact per row. What matters is the unbounded row count inherited from the root cause.

**Exploitability:**
- [x] Reachable from external input
- [x] User-controlled data
- [x] No sanitization

---

### Variant #34: sync upsert has a client-only gate

| Severity | Confidence | Status |
|----------|------------|--------|
| Low | Medium | Confirmed |

**Location:** `mobile/lib/sync.ts:164`

```ts
    const { error } = await supabase.from('script').upsert(baris, { onConflict: 'id' });
```

**Analysis:** The guard at line 141 runs in the app. A guest can send the same upsert directly. Note that real accounts also have no row cap. Anonymous sign-in only makes the abuse free and repeatable. Merge with Variant #1.

**Exploitability:**
- [x] Reachable from external input
- [x] User-controlled data
- [x] No sanitization

---

### Variant #35: default EXECUTE on new functions is never revoked from PUBLIC

| Severity | Confidence | Status |
|----------|------------|--------|
| Low | Medium | Confirmed |

**Location:** `supabase/migrations/0006_hak_service_role.sql:29`

```sql
alter default privileges in schema public grant execute on functions to service_role;
```

**Analysis:** Postgres grants EXECUTE to PUBLIC on new functions by default. 0006:3-5 shows that service_role had relied on the PUBLIC grant, so the default is still active. No migration runs `alter default privileges ... revoke execute on functions from public`. Every SECURITY DEFINER RPC so far needed a hand-written revoke (0001:68, 0003:6-7, 0005:70). If one is forgotten, a guest could call something like `pakai_ai(uid, huge_batas, ...)` directly. Nothing is exploitable today.

**Exploitability:**
- [ ] Reachable from external input: not today
- [x] User-controlled data: function arguments, if a revoke were forgotten
- [x] No sanitization: unsafe default

---

### Variant #36: `pakai_kuota` body is an unused per-uid-only counter

| Severity | Confidence | Status |
|----------|------------|--------|
| Informational | High | Confirmed |

**Location:** `supabase/migrations/0001_chatbot.sql:58`

```sql
  insert into public.chat_kuota (user_id, hari, jumlah)
  values (uid, current_date, 1)
  on conflict (user_id, hari)
    do update set jumlah = public.chat_kuota.jumlah + 1
  returning jumlah into n;
  return n <= batas;
```

**Analysis:** This is the unfixed form of what `pakai_ai` later added (a guest limit and a global cap). It is unreachable today. Drop `pakai_kuota`/`sapu_kuota`/`chat_kuota`, or rewrite them in the `pakai_ai` style before reusing them.

**Exploitability:**
- [ ] Reachable from external input
- [x] User-controlled data
- [x] No sanitization

---

## False Positive Patterns

| Pattern | Count | Reason |
|---------|-------|--------|
| Duplicate of the original llm instance or its RPC (llm/index.ts:47, :116, :118; 0005:24, :45, :53, :14) | 7 | Same handler, same `pakai_ai` sink. Constants, auth gate, schema or RPC body of the confirmed finding. They are fix locations, not new variants. |
| Client-side code is not a trust boundary (mobile/lib/llm.ts:88, :91, :94, :119; auth.ts:81, :301, :338; sync.ts:202) | 8 | Attackers call GoTrue and PostgREST directly. These lines either gate correctly on the client or feed the confirmed server-side sink. Fixing them does not stop the attack. |
| Public-by-design publishable/anon key (mobile/lib/supabase.ts:20, config.ts:107, mobile/.env:33) | 3 | Supabase publishable keys are meant to ship in bundles. `.env` is gitignored. The missing control is server-side captcha and guest gating. |
| Self-scoped by the uid of a verified token (hapus-akun:39, :49; auth.ts:374) | 3 | Each only deletes the caller's own data. Resetting quota by deletion is no stronger than minting a new guest, and `ai_kuota_global` is keyed by day, not user. The `list(limit:1000)` call is paginated by a 100-round loop. |
| Locked tables / no grant to authenticated (0004:49 laporan; 0004:11, :13 sequences; 0004:12, 0006:27 default table privileges) | 5 | "Automatically expose new tables" is off (0002:167), automatic RLS is on, and later tables revoke from authenticated explicitly. Sequences give no reachable resource. |
| Privilege-narrowing or trusted-role-only statements (0004:21 revoke; 0006:11 service_role grant) | 2 | A revoke only removes rights. The live over-broad grant is 0004:22. service_role is server-only. |
| Bounded, non-controllable trigger side effects (0002:37, :40, :46) | 3 | Fixed-size row per identity (nama ≤60, default setelan), smaller than the auth.users row itself. Duplicates of Variant #27. |
| Claimed bypass does not hold (0004:43 `pg_column_size` compression) | 1 | CHECKs run on the uncompressed datum before TOAST, so compression cannot get past 8 KB. |
| Not callable through the API (0002:13 `set_updated_at`) | 1 | A trigger-only SECURITY INVOKER function cannot be called through PostgREST. The broader default is recorded as Variant #35. |
| daftar-tester side checks (:141 honeypot, :149 fail-open count, :162 email dedup) | 3 | Different root cause (no identity), already covered by Variants #10-#11. The fail-open is masked by the next query, which fails closed. Dedup is idempotency, not a quota. |
| Non-security artifacts (supabase/.temp/project-ref) | 1 | Gitignored CLI cache. The missing config.toml is a process note covered by Variant #19. |

(37 unique ruled-out sites. One placeholder entry with line 0 was dropped.)

## Recommendations

### Immediate
1. **AI (Variants #8, #9, #12, #13, original):** require a real account for AI (`if (data.user.is_anonymous) return 401`), as already planned in the memory note "Celah AI tamu anonim". If guests must keep AI, add a separate guest global counter (for example `ai_kuota_global_tamu` with a cap well below `BATAS.global`) plus a per-IP limit before `pakai_ai`, so guests can never consume the budget reserved for accounts.
2. **Tables and storage (Variants #1-#7, #14-#17, #22-#25, #28-#34):** add a RESTRICTIVE policy on profil, script, simpanan and `storage.objects` (bucket `foto`):
   ```sql
   create policy "bukan tamu" on public.script as restrictive for all to authenticated
     using (coalesce((select (auth.jwt()->>'is_anonymous')::boolean), false) = false)
     with check (coalesce((select (auth.jwt()->>'is_anonymous')::boolean), false) = false);
   ```
   Repeat it for simpanan, profil and `storage.objects` (adding `bucket_id = 'foto'`). Then add per-user row caps (a BEFORE INSERT count trigger) on script and simpanan, because real accounts are also uncapped.
3. **Column gaps (Variants #16, #30-#33):** add CHECKs for `array_ndims(hashtag) = 1`, hashtag element length, `char_length(sasaran)`, `foto_path`, `script.id` and `simpanan.id`.
4. **Auth config (Variants #19-#21):** turn on captcha for anonymous sign-in (and pass `captchaToken` in llm.ts:94), tighten `rate_limit.anonymous_users`, disable the Email provider or turn confirmation back on, and fix SUPABASE.md.
5. **daftar-tester (Variants #10, #11):** key the per-IP limit on the rightmost (gateway-added) XFF entry and add a captcha. Consider reserving part of the daily cap per source.

### Preventive
1. Add `alter default privileges in schema public revoke execute on functions from public, anon, authenticated;` (Variant #35).
2. Schedule a purge of anonymous users older than N days, together with their `foto/<uid>` objects (Variant #18). Add `WHEN (new.is_anonymous is not true)` to `on_auth_user_created` (Variant #27).
3. Drop `pakai_kuota`, `sapu_kuota` and `chat_kuota`, or rewrite them in the `pakai_ai` style (Variants #26, #36).
4. Commit `supabase/config.toml` with `[auth] enable_anonymous_sign_ins`, `[auth.captcha]` and `[auth.rate_limit]` so auth settings get reviewed in code.
5. CI regression guard, built from the pattern that found the most variants (write policies or grants for `authenticated` with no guest gate):

```bash
#!/usr/bin/env bash
# ci/cek-tamu.sh — fail if any migration lets `authenticated` write without a RESTRICTIVE is_anonymous guard
set -euo pipefail
dir=supabase/migrations
write_sites=$(rg -n -i "(create|alter) policy .*(on public\.\w+|on storage\.objects)|grant .*(insert|update).* to authenticated" "$dir" || true)
if [ -n "$write_sites" ] && ! rg -q -i "as restrictive.*is_anonymous|is_anonymous.*as restrictive|auth\.jwt\(\)->>'is_anonymous'" "$dir"; then
  echo "Write access for 'authenticated' with no is_anonymous guard:"; echo "$write_sites"; exit 1
fi
# per-uid quota RPCs must not be called without a guest-specific global cap
if rg -n "rpc\('pakai_(ai|kuota)'" supabase/functions | rg -v "batas_global_tamu"; then
  echo "Quota RPC called without a separate guest cap"; exit 1
fi
```
