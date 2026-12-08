# pakai_ai(uid uuid, batas int, batas_global int) — supabase/migrations/0005_ai_kuota.sql L45-L70

## 1. Purpose

A per-user daily counter and a global daily counter for calls to the `llm` Edge Function, plus the check against both, done in one function call. It returns `'ok'`, `'user'` or `'global'` (comment L42). Its only caller is `supabase/functions/llm/index.ts` L135-L142, and it runs **before** OpenAI is contacted (L131-L133). Both the per-user limit and the global limit (the "rem darurat", comment L21-L23) depend on this function. Because the caller passes the limits in as arguments, the function stores no policy of its own.

## 2. Inputs and preconditions

| Param | Source at caller | Constraint inside pakai_ai |
|---|---|---|
| `uid` | `data.user.id` from `admin.auth.getUser(token)` (llm/index.ts L116-L117, L136) | NOT NULL (L15) and FK to `auth.users` (L15). If either fails, the INSERT raises an error. No other check is made. |
| `batas` | `BATAS.tamu` (60) if `is_anonymous`, otherwise `BATAS.akun` (200) (llm L134, L45-L47) | None. It is compared with `n > batas` (L58). |
| `batas_global` | `BATAS.global` (5000) (llm L48, L138) | None. It is compared with `n > batas_global` (L65). |

`angka()` (llm L38-L41) returns either a finite number greater than 0 taken from the env, or the default. It does **not** guarantee an integer or a value that fits in int4 (examples: `AI_BATAS_TAMU=60.5`, `1e12`). Conversion from the JSON number to `int` happens in PostgREST/Postgres. What that conversion does with fractional or out-of-range values is listed in the open questions.

Inside the function, `batas` and `batas_global` are never NULL-checked. `n > NULL` evaluates to NULL, and `IF NULL` does not take the branch (L58, L65). The function would therefore return `'ok'` if a NULL limit ever arrived. The current caller always sends numbers (llm L38-L41), so this is a property of the function, not of the current call path.

## 3. Privilege and execution context

- `security definer` (L48). The function runs as its owner, and the owner is whoever ran the migration in the SQL Editor (SUPABASE.md, 0005 comment L5). The owner is not specified in the repo, which is an open question. As definer it bypasses RLS on `ai_kuota` and `ai_kuota_global`. Both tables have RLS enabled with no policies (L31-L32), and `anon` and `authenticated` have all privileges revoked (L33).
- `set search_path = ''` (L49). Every object is schema-qualified: `public.ai_kuota` (L53, L56) and `public.ai_kuota_global` (L60, L63). `current_date` is SQL syntax, not a function looked up through search_path.
- EXECUTE is revoked from `public, anon, authenticated` (L70) and granted to `service_role` (0006 L11). `alter default privileges ... grant execute on functions to service_role` (0006 L29) applies only to functions created later. `create or replace` on this signature keeps the existing ACL. Postgres does not apply default privileges on replace, and nothing in the repo inspects the deployed ACL.
- The function is reachable only through `admin.rpc` with the service key (llm L113-L115, L135).

## 4. Block-by-block

### L53-L57: per-user upsert
```
insert into public.ai_kuota (user_id, hari, jumlah) values (uid, current_date, 1)
on conflict (user_id, hari) do update set jumlah = public.ai_kuota.jumlah + 1
returning jumlah into n;
```
- The conflict target `(user_id, hari)` is the primary key (L18), so the upsert matches at most one row.
- Under READ COMMITTED, ON CONFLICT DO UPDATE takes a row lock and updates the latest committed version. Concurrent calls for the same uid and day therefore serialize on that row, and each one gets a distinct `n`. This is the atomicity the comment at L38-L40 relies on. The lock is held until the RPC transaction commits, which happens after the global upsert (L60-L64).
- The counter goes up **unconditionally**, even when the call is already over the limit. After the user reaches the limit, every further call still increments `jumlah` and still returns `'user'`. `jumlah` is `int` (L17). Nothing caps it (no saturation, no `least()`).
- Nothing in the function ever decrements a counter. The caller documents that attempts are counted, not successes (llm L131-L133).

### L58: per-user decision
`if n > batas then return 'user'`. The comparison is strict, so call number `batas` is the last one allowed. Returning here skips the global upsert entirely (L60-L64): calls rejected for the per-user limit do not increment the global counter. This matches the comment at L43-L44.

### L60-L64: global upsert
The same shape as the per-user upsert, on the single row `hari = current_date` (PK L25). Every call that passes L58 serializes on this one row. The global counter also goes up unconditionally once reached, including calls that will then return `'global'`.

### L65: global decision
`if n > batas_global then return 'global'`. Strict comparison again.

Order of effects: when the function returns `'global'`, it has already incremented the per-user counter (L53-L57) as well. A user who is refused because of the global limit still uses up one call of their own quota.

### L67: `return 'ok'`

## 5. Day boundary

- `current_date` gives the date of the **transaction start time**, in the session's `TimeZone` setting. Within one RPC call, both upserts (L54, L61) use the same date. A single call cannot cover two different days.
- Which timezone that is depends on the PostgREST/role/database `TimeZone` setting. Nothing in the repo sets it: a grep for `timezone` in supabase/ returns nothing, and there is no config.toml. The day boundary seen by users (WIB, for example) can therefore differ from the database day. This is an open question.
- The column defaults (L16, L25) also use `current_date`, but the function always passes it explicitly, so the defaults do not matter for this path.
- When the date rolls over, the INSERT creates a new row with `jumlah=1`, which resets both quotas at the database's midnight. Nothing ties quota to a rolling 24-hour window.

## 6. Identity basis of the per-user counter

The counter is keyed only by `user_id` (L18). The function cannot tell real users from anonymous ones. The caller passes the different limit (llm L134). Each new `auth.users` row starts with its own quota, and the comment at L21-L23 says so. Rows are deleted by `on delete cascade` when the auth user is deleted (L15), for example by hapus-akun. A uid that is deleted and recreated within the same day starts from zero. The global counter (L24-L27) has no FK and is not affected by deleting a user.

## 7. Caller contract (llm/index.ts)

- An RPC error makes the caller return 500 without calling OpenAI (L140). Errors include an FK violation, int conversion failure, overflow, and lock or statement timeout.
- `'user'` leads to 429 (L141). `'global'` leads to 503 (L142).
- **Any other value** of `status`, including `null`, falls through to the OpenAI call (L143 onward). The function itself returns only one of the three literals (L58, L65, L67). Whether the caller fails closed therefore depends on the function always returning a non-null value. It does, on every path, because every path ends in an explicit `return`.
- `sapu_ai` runs fire-and-forget on 1% of the calls that get past the quota (L145). It deletes `ai_kuota` rows with `hari < current_date - 7` and `ai_kuota_global` rows with `hari < current_date - 30` (0005 L83-L84). It never touches today's rows, because `current_date - 7` is before today, so it cannot reset a live counter.

## 8. Callees

`pakai_ai` makes no function calls. It runs two DML statements against its own tables. Behavior it relies on from the Postgres engine:
- `INSERT ... ON CONFLICT DO UPDATE ... RETURNING` returns the value written after the update, atomically under the row lock (engine semantics).
- int4 overflow on `jumlah + 1` raises an error and does not wrap.

## 9. Invariants

1. For a given (uid, day), each completed call gets a unique, strictly increasing `n` (L53-L57, PK L18).
2. The global counter goes up only for calls whose per-user `n <= batas` (L58 before L60).
3. The function returns `'ok'` only if the per-user `n <= batas` and the global `n <= batas_global` were both true for this call (L58, L65, L67).
4. Both counters stay incremented whatever the result. Nothing decrements them (L53-L67).
5. Both upserts in one call use the same `current_date` (both are in one transaction, L54 and L61).

## 10. Assumptions

| Assumption | Established by |
|---|---|
| `uid` is the authenticated caller's own id | llm L116-L117, L136 (`getUser(token)`) |
| Only trusted server code can call the function with arbitrary uid/limits | 0005 L70 revoke + 0006 L11 grant. The deployed ACL is not verified from the repo. |
| `batas` and `batas_global` are non-NULL positive integers that fit in int4 | Partly by llm L38-L41 (finite and > 0). Integer and int4 range: nothing found. NULL: nothing found inside the function. |
| The database day matches the intended "per day" | nothing found (no TimeZone setting in repo) |
| The global row is the real ceiling on daily spend | L60-L65, but only for calls that reach the RPC. Calls are counted, not tokens. Per-call token ceiling is llm L62 (`maxTokens`). |
| The tables cannot be written by anyone except this function, sapu_ai and the cascade | 0005 L31-L33 (RLS, no policies, revoke). service_role has `grant all on all tables` (0006 L9), so any service-key holder can also write them directly. |
| The PostgREST RPC runs as a single transaction | PostgREST behavior (external, not in repo) |

## 11. Open questions

- unclear; need to inspect the deployed database/role `TimeZone` setting (`show timezone` under the PostgREST authenticator/service_role) to learn where the day boundary falls.
- unclear; need to inspect how PostgREST converts a non-integer or out-of-int4-range JSON number (from `AI_BATAS_*` env values such as `60.5` or `1e12`) to the `int` params. It may raise an error (which the caller turns into 500) or round.
- unclear; need to inspect which role owns `public.pakai_ai` in the deployed database (the definer identity) and confirm with `\df+` that the ACL matches 0005 L70 + 0006 L11.
- unclear; need to inspect whether an older overload or another signature of `public.pakai_ai` exists in the deployed database with different grants.
- unclear; need to inspect the statement/lock timeout settings for the PostgREST role. Every passing call serializes on the single `ai_kuota_global` row (L60-L63), and under contention a timeout leads to RPC error and then 500 (llm L140).
