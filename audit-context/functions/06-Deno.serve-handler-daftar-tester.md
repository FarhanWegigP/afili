# Deno.serve handler — daftar-tester

File: `supabase/functions/daftar-tester/index.ts` L99-L179 (module helpers L17-L97)
Related schema: `supabase/migrations/0007_tester.sql` L11-L27
Known caller: `web/app.js` L66-L99 (browser form on affili.id); any HTTP client.

## 1. Purpose

A single public HTTP entrypoint with two modes, selected by the request body:

- **Admin mode** (`body.aksi === 'kirim-tertunda'`, L120-L137): re-send the TestFlight email to up to 200 rows whose status is `baru` or `gagal`. It is gated by the `x-admin-token` header.
- **Public sign-up** (all other bodies, L139-L178): validate an email, apply a per-IP-hash rate limit and a global 24h cap, insert the email into `public.tester` if it is new, and send the TestFlight email when SMTP is configured.

The file comment at L13 says `verify_jwt` is disabled. No `config.toml` exists in the repo (Glob of `supabase/**/config.toml` returned nothing), so this rests only on that comment and on the deploy flag.

## 2. Inputs and actors

| Input | Source | Trust |
|---|---|---|
| `req.method` | client | untrusted |
| `Origin` header | client (browser sets it, other clients choose it) | untrusted |
| JSON body (`aksi`, `situs`, `email`, `sumber`) | client | untrusted |
| `x-forwarded-for` header | edge proxy and/or client | unclear (system context) |
| `x-admin-token` header | client | untrusted until compared |
| Env: `SUPABASE_URL`, `SUPABASE_SECRET_KEYS`, `SUPABASE_SERVICE_ROLE_KEY`, `SMTP_*`, `TESTFLIGHT_LINK`, `TESTER_ADMIN_TOKEN`, `TESTER_BATAS_HARIAN` | operator | trusted |

## 3. Block-by-block

### L100-L102 CORS and response helper
`cors()` (L37-L42) echoes the Origin only when it is in `ASAL_BOLEH` (L17). Otherwise it returns `https://affili.id`. Either way the request is still processed. CORS only limits whether a browser page can read the response, and it has no effect on non-browser clients. `Access-Control-Allow-Headers` (L40) does not list `x-admin-token`, so a browser preflight for the admin header would fail. That does not matter for non-browser callers.

### L104-L105 Method gate
OPTIONS returns 204. Any method other than POST returns 405.

### L107-L112 Body parse
`req.json()` is wrapped in try/catch, and a parse failure returns 400. **The result is not type-checked.** Valid JSON such as `null`, `5`, `"x"` or `[]` is assigned to `body` even though it is annotated `Record<string, unknown>`. For `null`, the property access at L120 (`body.aksi`) throws a TypeError, and nothing in the handler catches it. The outcome then depends on how the Deno.serve runtime handles an uncaught exception (open question). Numbers, strings and arrays do not throw: their property reads give `undefined`, which falls to the email check at L144 and returns 400.

No body size limit is enforced in this handler.

### L114-L117 Client and mailer construction (every request)
- `createClient(SUPABASE_URL!, kunciAdmin(), …)`. `kunciAdmin` (L24-L35) takes `.default` from the JSON in `SUPABASE_SECRET_KEYS`. If that variable is missing, is not valid JSON, or has no `default`, it falls back to `SUPABASE_SERVICE_ROLE_KEY!`. The non-null assertions are compile-time only. If both are unset, the key is `undefined`, and whether `createClient` then throws is not established here (open question). The resulting client bypasses RLS: the table grants are service_role only (0007 L25-L27).
- `pengirim()` (L86-L97) returns `null` unless SMTP_HOST, SMTP_USER, SMTP_PASS and TESTFLIGHT_LINK are all set (L91). Otherwise it builds a nodemailer transport (L93) and returns a closure. The closure sends a fixed subject and body to the argument `ke` (L95-L96). `SMTP_PORT` goes through `Number()`. A non-numeric value gives `NaN`, and `secure` becomes `false` (L92-L93). `TESTFLIGHT_LINK` is interpolated without escaping into the text body (L59) and into an HTML `href` (L78). It is operator-supplied.
- Both are constructed before the mode is known, so a honeypot request or an invalid one still builds them. `createTransport` does not open a connection at construction time; that is nodemailer behaviour and is not verified in-repo.

### L120-L137 Admin mode
1. L121-L123: `token = env TESTER_ADMIN_TOKEN`, and `dari = header x-admin-token`, trimmed. If the token is unset or empty, every caller is rejected (`!token`). Otherwise the check is a plain `!==` string compare. The header is trimmed and the env value is not, so an env value with surrounding whitespace can never match. The comparison is not constant-time. Nothing in this handler limits the rate of attempts at this branch: the per-IP and daily limits live only in the public path.
2. L124: SMTP missing returns 500 `smtp-belum-diset`.
3. L125: selects `id,email` where status ∈ {baru, gagal}, `limit(200)`. **The `error` is not destructured.** On a query error `data` is null, the loop runs zero times, and the function returns `{ok:true, terkirim:0, total:0}`.
4. L127-L135: a sequential loop. For each row it sends, then updates to `terkirim` (L130). If the send throws, it updates to `gagal` with `catatan = String(e).slice(0,300)` (L133). Errors returned by the update calls are not inspected. If `kirim` succeeds and the L130 update then fails (returns an error object without throwing), the row stays `baru`/`gagal` and is selected again on the next admin call. If the update itself throws, control goes to the catch and the row is marked `gagal` even though the email was sent.
5. Nothing claims rows (no status transition before sending, no row lock). Two admin calls running at the same time can select the same rows and each send to them.
6. Run time grows with the row count (up to 200 SMTP round trips) and has no internal time budget. How this interacts with the edge-function wall-clock limit is an open question. If the function is killed mid-loop, rows already sent but not yet updated stay in their old status.
7. Admin mode skips the honeypot, the email regex, both rate limits and the daily cap. It sends to whatever is stored in `tester.email`. The stored values were validated at insert time only if every writer is this function's public path, which is what the table grants imply (0007 L3-L5, L26-L27).

### L141 Honeypot
If `body.situs` is a non-blank string, the handler returns `{ok:true}` without writing or sending. Only well-behaved bots are filtered: a client that omits `situs` passes.

### L143-L144 Email normalisation and validation
- `String(body.email ?? '')`: non-strings are coerced (objects become `[object Object]`, which fails the regex).
- `.trim().toLowerCase()`, then a length check of ≤254 JS UTF-16 code units and the `POLA_EMAIL` test (L46).
- `POLA_EMAIL` excludes whitespace (`\s`, which covers CR/LF), `@ < > ( ) [ ] \ , ; : "`, requires exactly one `@`, and requires a final label of at least 2 characters after a dot. It does **not** exclude other control characters (for example `\x00`-`\x08`, `\x7F`), non-ASCII code points, or characters such as `' ! % / | = ? { } ~ $ & * + #`, and it puts no limit on local-part or label length. What nodemailer does with addresses that pass this regex is an open question.
- DB constraint (0007 L13): `char_length(email) between 5 and 254 and email = lower(email)`. JS `toLowerCase()` and Postgres `lower()` (which depends on the DB collation/ctype) can disagree for some non-ASCII characters. If they disagree, the insert fails the CHECK and the handler returns 500 `gagal-simpan` (L165). Whether they agree for every input that passes the regex is not established.

### L146-L150 Per-IP rate limit
- `ip` = the first comma-separated element of `x-forwarded-for`, trimmed, or `'tanpa-ip'` when that is empty. Every request without the header shares one bucket.
- `ipHash = sha256(ip + ':affili-tester')` (L48-L51). The salt is a constant written in the source, not a secret, so an enumerable input space (IPv4) maps back from hash to IP.
- The count of rows with this `ip_hash` and `dibuat >= now-10min` is compared against 5. **The `error` from this query is not checked (L149).** On error, `count` is null, `(count ?? 0)` is 0, and the limit passes.
- What the limit counts is *inserted rows*. Duplicate emails insert nothing (L162), so repeated sign-ups with an already registered email never use up this budget.
- Whether the first XFF element is set by the client or by the Supabase edge proxy is not established anywhere in the repo.

### L151-L157 Global 24h cap
Counts all rows with `dibuat >= now-24h` and compares against `BATAS_HARIAN` (L22: `Number(env) || 50`, so 0, NaN or unset gives 50, and negative values are kept as-is). This query's error **is** checked (L156). The window rolls (now minus 24h), not by calendar day. The cap counts inserts, whatever their send status. It does not apply to admin mode.

### L149-L162 Count-then-insert (non-atomic)
Both counts (L149, L152-L155) and the upsert (L160-L164) are separate PostgREST requests. There is no transaction, no lock, and no DB-side constraint that enforces either limit. N concurrent requests can all read the same count below the limit and all insert. Both limits are therefore advisory under concurrency.

### L159 `sumber`
Strings are truncated to 40 UTF-16 code units, which can split a surrogate pair. Non-strings become `'web'`. It is stored without other validation.

### L160-L168 Upsert
`upsert({email, sumber, ip_hash}, {onConflict:'email', ignoreDuplicates:true}).select('id').maybeSingle()`. This relies on supabase-js translating it to `INSERT … ON CONFLICT (email) DO NOTHING RETURNING id`, and on `maybeSingle()` giving `data=null, error=null` when no row is returned. That library behaviour is outside the repo (open question). `tester_email_unik` (0007 L22) backs the conflict target. On a conflict the handler returns `{ok:true}` without sending (L168), and the comment says this is so the response does not reveal whether an email is registered. The new-row path awaits an SMTP send before responding (L172) and the duplicate path does not, so the two paths do different work before they respond. Status codes do still differ between `ok`, 429 and 500.

### L170-L177 Send for a new row
Same structure as admin mode: send, then update to `terkirim`, or on a throw update to `gagal` with `catatan = String(e)` (up to 300 chars, which can include SMTP server response text). Update errors are ignored. If SMTP is not configured, the row stays `baru` for a later admin run. The error is not returned to the client: the response is always `{ok:true}` (L178).

## 4. Invariants

- I1. The public path writes to `tester` only after the email passes the length check and `POLA_EMAIL` (L144 before L160).
- I2. An email address gets at most one row (unique index 0007 L22 plus ON CONFLICT DO NOTHING L162). The public path sends only when a new row was returned (L168-L172).
- I3. Admin mode runs only when `TESTER_ADMIN_TOKEN` is non-empty and equals the trimmed header (L123).
- I4. Every write uses the service-role client (L114). The `anon`/`authenticated` roles have no table privileges (0007 L26).
- I5. Responses always carry CORS headers from `cors()` (L100-L102). The Origin is echoed only when it is in the allowlist (L38).

## 5. Assumptions

| # | Assumption | Established by |
|---|---|---|
| A1 | The first `x-forwarded-for` element identifies the real client | nothing found |
| A2 | Per-IP and daily limits hold under concurrency | nothing found (separate queries L149/L152/L160, no transaction) |
| A3 | Per-IP count query succeeds | nothing found (error ignored L149) |
| A4 | `req.json()` yields an object | nothing found (L109, no type check; `null` makes L120 throw) |
| A5 | Upsert with ignoreDuplicates + maybeSingle returns null data on conflict | supabase-js / PostgREST (outside repo) |
| A6 | JS `toLowerCase` agrees with Postgres `lower()` for every regex-accepted email | nothing found (CHECK at 0007 L13 rejects on mismatch) |
| A7 | Addresses that pass `POLA_EMAIL` reach nodemailer as a single recipient with no header injection | partly: L46 excludes whitespace/CRLF, `,`, `;`, `<>`, `"`, `:`. Remaining handling is inside nodemailer |
| A8 | Admin re-send does not double-send | nothing found (no claim/lock, L125-L135) |
| A9 | Admin select succeeds | nothing found (error not read, L125) |
| A10 | Status updates after a send succeed | nothing found (results ignored L130, L133, L173, L175) |
| A11 | `tester.email` values were validated before storage | the public path L144 is the only writer in the repo. Grants 0007 L26-L27 |
| A12 | `TESTFLIGHT_LINK` is safe to interpolate into HTML/text | operator secret only. No escaping at L59/L78 |
| A13 | Admin token attempts are bounded | nothing found in this handler |
| A14 | The SUPABASE_URL and key env vars are present | nothing found (non-null assertions L34/L114) |

## 6. Calls

- `cors` (internal, L37): header set. Does not reject requests.
- `req.json` (Deno runtime): parse only.
- `kunciAdmin` (internal, L24): picks the service key. Falls back silently when the JSON is malformed.
- `createClient` (supabase-js, npm): a service-role client that bypasses RLS.
- `pengirim` / `isiEmail` (internal, L86/L53): a mailer closure or null. Fixed content. The recipient is the only variable.
- `nodemailer.createTransport` / `sendMail` (npm, outside repo): an SMTP send. It can throw, and String(e) is persisted.
- `sha256` (internal, L48, WebCrypto): a deterministic hash with a constant suffix.
- `admin.from('tester')` select/count/upsert/update (PostgREST): see A3, A5, A9, A10.

## 7. Open questions

- Unclear: whether the Supabase edge proxy overwrites, or only appends to, a client-supplied `x-forwarded-for`. Need to inspect platform docs or observe headers in a deployed function.
- Unclear: how the Deno.serve/edge runtime responds to the uncaught TypeError from a `null` JSON body (L120), and whether CORS headers are present on that response.
- Unclear: whether `createClient` throws when the key is `undefined` (both key env vars unset). Need to inspect supabase-js source.
- Unclear: whether `maybeSingle()` after `upsert(..., {ignoreDuplicates:true})` returns null data and no error on conflict. Need to inspect supabase-js/postgrest-js for the version pinned at `npm:@supabase/supabase-js@2`.
- Unclear: how nodemailer@6 parses `to` strings that contain characters the regex allows (control chars other than whitespace, `'`, `%`, `!`, `/`, non-ASCII). Need to inspect nodemailer's addressparser.
- Unclear: the edge-function wall-clock limit compared with a 200-row sequential SMTP loop in admin mode.
- Unclear: the database collation/ctype that determines `lower()` behaviour for the CHECK at 0007 L13.
- Unclear: whether `verify_jwt` is actually disabled at deploy time. Only the comment at L13 says so, and the repo has no config.toml.
