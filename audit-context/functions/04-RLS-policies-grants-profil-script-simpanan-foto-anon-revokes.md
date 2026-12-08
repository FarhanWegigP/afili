# 04 — RLS policies and grants: profil / script / simpanan / foto, anon revokes, service_role defaults

Unit: the access-control surface declared in
- `supabase/migrations/0002_data.sql` (L1-L190)
- `supabase/migrations/0003_rapikan_keamanan.sql` (L1-L24)
- `supabase/migrations/0004_kunci_akses.sql` (L1-L60)
- `supabase/migrations/0006_hak_service_role.sql` (L1-L30)

Related context read: `0001_chatbot.sql`, `0005_ai_kuota.sql` (grep), `0007_tester.sql` (grep),
`mobile/lib/sync.ts` L139-L192, `mobile/lib/auth.ts` L342, `mobile/lib/syncMap.ts` L80-L124 (grep),
`supabase/functions/hapus-akun/index.ts` L1-L64.

This is not one function. It is a set of declarative statements whose combined effect is the
"function" that decides, for each PostgREST / Storage request, whether a row or object is visible
or writable. The analysis treats the final state after migrations 0001-0007 run in order.

---

## 1. Purpose

Give the mobile app direct PostgREST access to three user-owned tables (`profil`, `script`,
`simpanan`) and one private Storage bucket (`foto`), limited to rows/objects the caller owns.
Every other table in `public` is closed to `anon` and `authenticated` and open only to
`service_role` (Edge Functions).

## 2. Inputs and actors

| Actor | Postgres role at PostgREST | Relevant identity value |
|---|---|---|
| No session, public anon key | `anon` | `auth.uid()` = NULL |
| Anonymous sign-in guest | `authenticated` | `auth.uid()` = guest uuid; JWT claim `is_anonymous=true` |
| Signed-in user | `authenticated` | `auth.uid()` = user uuid |
| Edge Function with secret key | `service_role` | bypasses RLS (Supabase role attribute; external, not declared in these files) |

Attacker-controlled inputs per request: table, HTTP verb, every column value in the body
(including `id`, `user_id`, `created_at`, `updated_at`, `deleted_at`, `foto_path`), filters,
`on_conflict` target, Storage object name and declared content-type.

## 3. Final state, statement by statement

### 3.1 Tables

**profil** (0002 L23-L32): `id uuid PK references auth.users on delete cascade`, `nama text`,
`setelan jsonb`, `created_at`, `updated_at`. No `updated_at` trigger is defined on `profil`
(only `script_updated` L114 and `simpanan_updated` L143 exist). Constraints added 0004 L41-L43:
`char_length(nama) <= 60`, `pg_column_size(setelan) <= 8192`.

**script** (0002 L53-L107): `id text primary key` (L57) — a single global namespace across all
users, not `(user_id, id)`. `user_id uuid not null references auth.users on delete cascade` (L58).
Soft delete via `deleted_at` (L106). `updated_at` set by `BEFORE UPDATE` trigger only (L113-L115);
there is no `BEFORE INSERT` trigger, so on INSERT the `updated_at` column takes whatever value the
client sends, falling back to `default now()` (L97). Length constraints 0004 L30-L39 cover
`produk`, `premis`, `hook+body+reveal+cta+visual`, `teks`, `caption`, `hashtag` element count,
`kategori`, `tone`. No constraint covers: `id` length, `sasaran` (L62), `foto_path` (L94), individual
`hashtag` element length, `durasi`, `trim_*`, `tanggal` range, or row count per user.

**simpanan** (0002 L130-L137): `id text primary key` (L131) — same global namespace pattern.
`user_id` FK cascade (L132). Constraint 0004 L45-L46 on `teks` length only. `updated_at` trigger is
`BEFORE UPDATE` only (L142-L144).

**set_updated_at()** (0002 L13-L18): `set search_path = ''`, not SECURITY DEFINER, sets
`new.updated_at = now()`. No revoke of EXECUTE on it appears in 0003/0004 (0003 L6-L7 revoke only
`handle_new_user` and `rls_auto_enable`).

### 3.2 handle_new_user trigger (0002 L36-L48, 0003 L6)

`SECURITY DEFINER`, `search_path = ''`, fires `AFTER INSERT ON auth.users` for each row (L46-L48).
Inserts `(new.id, coalesce(raw_user_meta_data->>'name',''))` into `public.profil`
`on conflict (id) do nothing` (L39-L41). `raw_user_meta_data` is supplied by the signing-up client
(Supabase Auth `options.data`) or by the IdP. The `profil_nama_panjang` check (0004 L42) applies
to this insert; `on conflict do nothing` (L41) does not suppress CHECK violations, so a
`name` longer than 60 chars makes the trigger raise inside the `auth.users` insert. Anonymous
sign-ins also insert into `auth.users`, so every guest gets a `profil` row via this path.
0003 L6 revokes EXECUTE from `public, anon, authenticated`; trigger firing does not depend on the
caller holding EXECUTE.

### 3.3 RLS policies (0002 L151-L165, rewritten by 0003 L12-L17)

RLS enabled on all three tables (0002 L151-L153). One policy per table, `FOR ALL`, after 0003
scoped `TO authenticated`:

| Policy | USING | WITH CHECK |
|---|---|---|
| `profil sendiri` (0003 L12-L13) | `(select auth.uid()) = id` | same |
| `script sendiri` (0003 L14-L15) | `(select auth.uid()) = user_id` | same |
| `simpanan sendiri` (0003 L16-L17) | `(select auth.uid()) = user_id` | same |

None of the predicates reference `auth.jwt()->>'is_anonymous'`, `aal`, or any other claim; a guest
session and a full account are indistinguishable to these policies (0003 L12-L17).

`FOR ALL` with a single policy means SELECT, INSERT, UPDATE and DELETE are all governed by the
same owner predicate. `WITH CHECK` on UPDATE prevents changing `user_id`/`id` to a value other
than the caller's uid (0003 L13/L15/L17). DELETE is permitted for owned rows: the soft-delete
convention described at 0002 L99-L105 is a client convention, not an enforced rule — the
`delete` privilege is granted (0004 L22) and the policy allows it.

### 3.4 Table grants

- 0002 L171-L173: `select, insert, update, delete` on the three tables to `authenticated`.
- 0004 L21-L22: `revoke all` then re-grant the same four, removing TRUNCATE/REFERENCES/TRIGGER.
  The grant is table-level, not column-level: `authenticated` can write every column, including
  `created_at`, `updated_at` (on INSERT), `deleted_at`, `foto_path`.
- 0004 L10-L11: `revoke all on all tables/sequences in schema public from anon` — applies to
  objects existing at 0004 time (chat_kuota, laporan, profil, script, simpanan).
- 0004 L12-L13: `alter default privileges in schema public revoke all on tables/sequences from anon`.
  No `FOR ROLE` clause, so it applies only to objects later created by the role executing 0004.
  Functions are not covered: no default-privilege revoke of EXECUTE from `anon`/`PUBLIC` appears.
- 0004 L17: `revoke all on chat_kuota, laporan from authenticated`.
- 0004 does not touch `authenticated` default privileges; later tables are individually revoked
  (0005 L33 ai_kuota*, 0007 L26 tester).

### 3.5 service_role (0006)

- L8-L10: `usage on schema public`, `all on all tables`, `all on all sequences` to `service_role`
  (includes TRUNCATE, REFERENCES, TRIGGER).
- L11-L12: EXECUTE on `pakai_ai(uuid,int,int)`, `sapu_ai()`.
- L15-L24: DO-block grants EXECUTE on every `pakai_kuota`/`sapu_kuota` overload found in
  `pg_proc` in `public`; `format('%s', regprocedure)` renders the signature, identifiers come
  from the catalog, not user input.
- L27-L29: default privileges — `all on tables`, `all on sequences`, `execute on functions` to
  `service_role` for future objects created in `public` by the executing role (no `FOR ROLE`).
- 0006 does not grant anything on `storage` schema; Edge Functions use the Storage API
  (hapus-akun L49-L51) which is a separate service.

### 3.6 Storage bucket `foto` (0002 L178-L189, 0003 L18-L20, 0004 L56-L59)

- Bucket created `public = false` (0002 L179); `on conflict (id) do nothing` (L180) means an
  existing bucket named `foto` keeps whatever `public` flag it already had.
- Policy `foto sendiri` on `storage.objects`, `FOR ALL TO authenticated` (0003 L18),
  USING and WITH CHECK both `bucket_id = 'foto' and (storage.foldername(name))[1] = (select auth.uid())::text`
  (0003 L19-L20). The `owner`/`owner_id` column of `storage.objects` is not referenced; ownership
  is derived only from the first path segment.
- No anonymous-vs-permanent distinction (0003 L19-L20).
- 0004 L56-L59: `file_size_limit = 5 MiB`, `allowed_mime_types = jpeg/png/webp/heic`. Enforcement
  happens in the Storage service (external); the MIME check is on the declared content-type,
  whose verification against file bytes is not visible in this repo.
- Policies on `storage.objects` are permissive and OR together; this file defines only one.
  Other policies on `storage.objects` (dashboard-created or from other buckets) are not visible.

## 4. Consumers that depend on this surface

- `mobile/lib/sync.ts` L146-L149: `update({deleted_at}).in('id', hapus)` — no `user_id` filter;
  relies on RLS USING to restrict to own rows. Foreign ids match zero rows silently.
- `sync.ts` L164: `upsert(baris, { onConflict: 'id' })` on `script`. `keBaris` sets
  `user_id: userId` (syncMap.ts L96) and `deleted_at: null` (syncMap.ts L124). Because `id` is a
  global PK (0002 L57), an `id` already owned by another user resolves to the DO UPDATE arm, whose
  target row fails that user's USING predicate; Postgres raises an RLS error for
  `INSERT ... ON CONFLICT DO UPDATE` when the existing row fails the UPDATE USING clause
  (Postgres semantics, external). `sync.ts` L165 then throws, and the catch at L127-L130 marks
  `gagal: true` and retains the dirty entry, so the same batch is retried each round.
  The whole batch is one statement, so one colliding id blocks the other rows in the batch.
- `sync.ts` L175-L183: `select('*')` with no `user_id` filter; `gt('updated_at', ...)` uses a value
  that, for INSERTed rows, the inserting client chose (3.1). Isolation of the pull rests on RLS
  alone.
- `mobile/lib/auth.ts` L342: `profil.update({nama}).eq('id', u.id)`; constrained by RLS and by
  `nama <= 60` (0004 L42).
- `hapus-akun/index.ts` L48-L56: lists/removes `foto/<uid>/*` using the admin client (bypasses
  Storage RLS); stops after 100 rounds or first error, then deletes the auth user (L60), which
  cascades `profil`/`script`/`simpanan` via the FKs at 0002 L24/L58/L132. Objects in sub-folders
  `<uid>/a/b.jpg` — `list(uid)` returns folder placeholders, and `remove` of `uid/<folder>` does not
  recurse (Storage API behavior, external); the policy (0003 L19) permits any depth under `<uid>/`.

## 5. Invariants (what must hold)

1. Every read/write of `profil`/`script`/`simpanan` by `authenticated` is limited to rows where
   the owner column equals `auth.uid()` (0003 L12-L17).
2. An authenticated caller cannot create or move a row into another user's ownership:
   WITH CHECK on INSERT and UPDATE (0003 L13/L15/L17).
3. `anon` has no table/sequence privileges on objects in `public` that existed at 0004 time
   (0004 L10-L11) and no matching RLS policy (policies are `TO authenticated`, 0003 L12-L18).
4. `authenticated` cannot TRUNCATE the three tables (0004 L21-L22).
5. `chat_kuota`, `laporan`, `ai_kuota*`, `tester` are unreachable to `authenticated`/`anon`
   (0004 L17, 0005 L33, 0007 L26; RLS enabled with zero policies 0001 L40-L41).
6. `foto` objects are only readable/writable by `authenticated` callers whose uid is the first
   path segment (0003 L18-L20), the bucket is private (0002 L179).
7. `script.updated_at` advances to server `now()` on every UPDATE (0002 L113-L115).

## 6. Assumptions

| # | Assumption | Established by |
|---|---|---|
| A1 | Anonymous-sign-in users should have the same direct-DB/Storage rights as full accounts | nothing found — policies do not inspect `is_anonymous` (0003 L12-L20) |
| A2 | `script.id` / `simpanan.id` values from different users never collide | nothing found — global text PK (0002 L57, L131); client-generated ids |
| A3 | `updated_at` reflects server time for all rows used as the sync cursor | only on UPDATE (0002 L114); INSERT accepts client value (no BEFORE INSERT trigger; table-level grant 0004 L22) |
| A4 | Rows are only soft-deleted | nothing found — DELETE granted (0004 L22) and allowed by `FOR ALL` policy |
| A5 | `foto_path` points inside the caller's own folder | nothing found — no constraint on 0002 L94 |
| A6 | Row volume per user is bounded | nothing found — only per-row length checks (0004 L30-L46) |
| A7 | `profil.setelan` size is bounded to 8 KiB | `pg_column_size` (0004 L43) measures stored, possibly compressed, size; logical size not bounded |
| A8 | Signup metadata `name` is ≤ 60 chars | nothing found — handle_new_user (0002 L40) inserts unbounded value; CHECK (0004 L42) makes the insert raise |
| A9 | Future `public` tables/functions are closed to `anon` | 0004 L12-L13 for tables/sequences, only for objects created by the migrating role; functions: nothing found |
| A10 | Future `public` tables are closed to `authenticated` | nothing found in these files; per-table revokes in 0005 L33, 0007 L26; 0006 L3 comment states new projects no longer auto-grant (platform setting, not declared) |
| A11 | Every future `public` object is intended to be fully accessible to `service_role` | 0006 L27-L29 (default ALL/EXECUTE) |
| A12 | `service_role` bypasses RLS | platform role attribute; not declared in repo |
| A13 | No other permissive policy on `storage.objects` widens access to `foto` | nothing found in repo |
| A14 | The bucket `foto` was not pre-existing with `public = true` | nothing found — `on conflict do nothing` (0002 L180) |
| A15 | Storage enforces MIME allow-list against content, not only declared type | external Storage service; not visible |
| A16 | `rls_auto_enable()` exists when 0003 runs | nothing found — 0003 L7 references a dashboard-created function |
| A17 | Clients filter by owner themselves | not done: sync.ts L146-L149, L175 rely on RLS only |

## 7. Calls / external dependencies

- `auth.uid()` (Supabase, source not in repo): returns `sub` from the request JWT; NULL for `anon`.
  All isolation (invariants 1, 2, 6) depends on it.
- `storage.foldername(name)` (Supabase storage schema): splits object name on `/`; policy depends
  on element [1] being the first segment.
- `set_updated_at()` (0002 L13-L18, internal): establishes invariant 7 on UPDATE only.
- `handle_new_user()` (0002 L36-L43, internal): establishes one `profil` row per auth user, unless
  the CHECK at 0004 L42 raises.
- Storage service (external black box): enforces `file_size_limit`/`allowed_mime_types` (0004 L56-L59).
- PostgREST (external): maps JWT role to `anon`/`authenticated`/`service_role`.

## 8. Open questions

- unclear; need to inspect the live project for other policies on `storage.objects` and on the
  three tables (dashboard-created) that would OR with these.
- unclear; need to inspect which role executed 0004/0006 and which role creates later objects, to
  know the reach of the `alter default privileges` statements (0004 L12-L13, 0006 L27-L29).
- unclear; need to inspect whether `authenticated`/`anon`/`PUBLIC` hold EXECUTE on
  `set_updated_at()` and on any other `public` function created outside these migrations.
- unclear; need to inspect whether the project has the "auto-expose new tables" / default grants
  to `authenticated` disabled (0002 L167-L168, 0006 L3 comments only).
- unclear; need to inspect Supabase Auth settings: whether anonymous sign-in is enabled and
  whether signup metadata length is limited before the trigger (A8).
- unclear; need to inspect how the app generates `script.id` (format/entropy) to characterize A2.
- unclear; need to inspect whether any code reads `foto_path` from a row and fetches it (A5);
  current app does not upload to Storage per system context.
