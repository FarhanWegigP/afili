# Deno.serve handler — hapus-akun

File: `supabase/functions/hapus-akun/index.ts` (handler L29-L64; helpers `kunciAdmin` L13-L24, `json` L26-L27)

## 1. Purpose

Deletes the calling user's Supabase Auth account. The comment at L4-L7 says the target is taken from the session token and not from the request body. The handler never reads the body (L29-L64 contain no `req.json()` or `req.text()`). Before deletion it empties the user's Storage folder in bucket `foto` (L48-L56). Table rows are removed by FK `ON DELETE CASCADE` (L58-L59, confirmed in migrations below).

## 2. Inputs and actors

- Caller: any HTTP client. Platform JWT verification is off. The comment at L9 says so, and `mobile/SUPABASE.md:84` deploys with `--no-verify-jwt`. No `config.toml` exists in the repo (a Glob for `supabase/**/config.toml` returned nothing), so the deploy flag is the only record of that setting.
- Inputs it uses: `req.method` (L30) and the `Authorization` header (L32). Nothing else from the request is read.
- Environment: `SUPABASE_URL` (L35, non-null asserted), `SUPABASE_SECRET_KEYS` JSON `.default` (L14-L18), and `SUPABASE_SERVICE_ROLE_KEY` as fallback (L23, non-null asserted).
- Known callers: `mobile/lib/auth.ts:366` for real accounts, where an error blocks local cleanup (L367), and `mobile/lib/auth.ts:374` for local guests whose session `is_anonymous` is true, where errors are swallowed.

## 3. Block-by-block

### L30 method gate
Anything other than POST gets 405. There is no OPTIONS/CORS handling and no CORS headers in `json` (L26-L27). The function is not built for browser callers. The native app call through `supabase.functions.invoke` is unaffected.

### L32-L33 token extraction
It takes the `Authorization` header, or `''` when the header is missing, and strips a leading `Bearer\s+`, case-insensitive. If the header has no `Bearer ` prefix, the whole header value is used as the token. An empty result returns 401. No format or length check happens here. Validation is delegated to L39.

### L35-L37 admin client
`createClient(SUPABASE_URL, kunciAdmin(), { persistSession:false, autoRefreshToken:false })`. A new client is built on every request, so no session state is shared between requests.

`kunciAdmin` (L13-L24) has three paths:
1. `SUPABASE_SECRET_KEYS` is set, parses as JSON, and `.default` is truthy: it returns `.default` (L17-L18).
2. It is set, but the parse throws or `.default` is falsy: it falls through to L23.
3. It is not set: L23.
L23 returns `SUPABASE_SERVICE_ROLE_KEY!`. The `!` is a TypeScript assertion only. If that variable is unset too, `undefined` is passed to `createClient`. supabase-js throws on a missing key, so the request fails at L35 as an uncaught exception. The resulting status comes from the Deno runtime (open question). `.default` is cast with `as string` (L18) and its type is never checked.

### L39-L41 identity
`admin.auth.getUser(token)` is a black-box network call to GoTrue `GET /auth/v1/user` with the given JWT. When `error` is set or `data.user` is falsy, the handler returns 401 (L40). After that, `uid = data.user.id` (L41) is the only identity used.
- There is no check on `data.user.is_anonymous`, the provider, `aal`, or how recently the user signed in. Anonymous sessions pass, and the client at `mobile/lib/auth.ts:373-374` depends on that.
- The handler does not require the token to be an access token for this project with role `authenticated`. It relies on GoTrue to reject service-role or anon-key JWTs, which have no `sub`. That rejection happens inside GoTrue (open question).
- Whether a token from a session that was logged out or revoked, but has not yet expired, is accepted is decided by GoTrue (open question).
- No re-authentication step stands between holding a valid access token and deleting the account. The handler never establishes that the caller still has interactive control of the account.

### L48-L56 storage cleanup loop
Bounds: at most 100 iterations (L48). Each one is a `list(uid, {limit:1000})` and then a `remove` of up to 1000 paths.
- `list` (storage-js `StorageFileApi.ts:1394-1410`, as vendored in the mobile app's node_modules) POSTs `/object/list/foto` with `prefix: uid` and default options (offset 0 and the default sortBy). It returns the direct children of the prefix. Each entry is either a file or a folder placeholder.
- Exit conditions: a list error, or an empty or null result (L50). Both exit with `break` and nothing is logged.
- `remove` (storage-js `StorageFileApi.ts:1143-1161`) sends DELETE `/object/foto` with `{prefixes: paths}`. Paths are built as `` `${uid}/${f.name}` `` (L51). Removing a folder placeholder name like `uid/sub` does not delete objects under `uid/sub/...`, because the Storage API removes exact object names. A folder entry therefore comes back on every `list`, and the loop runs all 100 iterations without making progress. That matters only if nested paths exist. The bucket policy allows any path whose first folder equals the uid (`0002_data.sql:186-189`), so depth is not restricted. Nothing in the handler compares a list result with the previous one.
- A remove error is logged (L53) and the loop breaks (L54).
- On every exit path, including the 100-iteration cap, execution falls through to L60. The function never establishes that the folder is empty before deletion, and the caller never learns whether Storage cleanup finished, because the response at L63 is the same in every case.
- `uid` comes from GoTrue (L41) and is inserted into the path prefix as-is. The handler assumes it is a UUID with no `/`.
- The admin key bypasses the RLS policy on `storage.objects` (`0002_data.sql:186-189`). Scoping to the caller's folder comes only from the `uid` prefix at L49/L51.
- Upper bound on outbound calls per request: 200 Storage calls plus 2 Auth calls. Any valid token, including an anonymous one, can trigger them.

### L60-L61 deleteUser
`admin.auth.admin.deleteUser(uid)` is a black box (GoTrue admin `DELETE /admin/users/{uid}`). Its default `shouldSoftDelete=false` means a hard delete (open question: verify against the deployed supabase-js version). On error the handler returns 500 `{error:'gagal'}`. By then Storage objects are already removed, so a deleteUser failure leaves an account whose photos are gone. The comment at L46-L47 says this ordering is intended.

Cascade targets that rely on this delete (FKs to `auth.users`):
- `profil.id` cascade: `0002_data.sql:24`
- `script.user_id` cascade: `0002_data.sql:58`
- `simpanan.user_id` cascade: `0002_data.sql:132`
- `chat_kuota.user_id` cascade: `0001_chatbot.sql:12`
- `laporan.user_id` set null: `0001_chatbot.sql:25`
- `ai_kuota.user_id` cascade: `0005_ai_kuota.sql:15`

`ai_kuota_global` has no user key, so it is unaffected. The comment at L58-L59 leaves out `ai_kuota`, but the migration covers it. `tester` rows are keyed by email (system context) and have no FK to `auth.users`, so they stay. Rows in `storage.objects` have no FK cascade, which is why the handler deletes them manually.

### L63
Returns `{ok:true}` with status 200. It says nothing about how far Storage cleanup got.

## 4. Invariants
- I1: The deletion target equals `data.user.id` from GoTrue for the presented token (L39-L41, L49, L51, L60). The request body is never read (L29-L64).
- I2: deleteUser runs only after `getUser` succeeds with a non-null user (L40 returns before L60).
- I3: Storage removal is limited to paths prefixed `uid/` (L49, L51).
- I4: The storage loop runs at most 100 iterations (L48), and every exit leads to deleteUser (L50, L54, then L60).
- I5: No CORS headers are sent and no OPTIONS response is given (L26-L27, L30).

## 5. Assumptions
- A1: GoTrue `getUser(token)` verifies signature, expiry and project, and returns the token's own user. Established by: external black box (L39). Nothing in the handler checks it.
- A2: An unexpired token from a revoked or logged-out session is rejected. Established by: nothing found in the handler. It depends on GoTrue's session check.
- A3: Holding an access token is enough authority to delete the account. No re-authentication, recency (`iat`/`auth_time`) check, or confirmation is required server-side. Established by: nothing found. The only confirmation is client-side (`mobile/screens/AkunScreen.tsx:198` area, per the A-apple report).
- A4: The `foto` folder holds only one level of objects, so `remove` of the listed names empties it. Established by: nothing found. The bucket policy `0002_data.sql:186-189` does not restrict depth.
- A5: The admin key resolves to a usable secret. Established by `kunciAdmin` paths 1 or 3 (L17-L18, L23). If both env vars are missing, nothing handles it.
- A6: `uid` contains no path metacharacters. Established by GoTrue, which issues UUIDs. The handler does not check it.
- A7: All per-user tables are linked to `auth.users` with cascade or set-null. Established by migrations 0001/0002/0005 (lines above). Future tables are not covered.
- A8: Data held by external providers (Apple Sign in token grant, OpenAI) does not need revoking here. Established by: nothing found. `audit/laporan/A-apple.md:17` records that no Apple token revocation happens.

## 6. Calls
- `kunciAdmin` (internal L13-L24): the caller depends on it for a valid privileged key. It has three paths, and the env-missing path yields `undefined`.
- `createClient` (supabase-js, unpinned `@2` from npm at L11, source available in a different copy): no network work at construction. It throws if the key is missing.
- `auth.getUser(token)` (GoTrue black box): sole authentication and identity source.
- `storage.from('foto').list` (storage-js `StorageFileApi.ts:1394-1410`, then Storage API black box): returns direct children only, sorted with offset 0.
- `storage.from('foto').remove` (storage-js `StorageFileApi.ts:1143-1161`, then Storage API): exact-name delete. Partial deletion with no error is possible, and the handler does not compare the returned `data` with the request.
- `auth.admin.deleteUser(uid)` (GoTrue admin black box): hard delete, and it fires the DB cascades.

## 7. Open questions
- unclear; need to inspect the GoTrue `/user` endpoint to see whether it rejects JWTs whose session_id was revoked (logout/refresh-token reuse) before `exp`.
- unclear; need to inspect what status the Deno edge runtime returns when the handler throws (missing env key at L23/L35, or a network exception thrown by supabase-js rather than returned as `error`).
- unclear; need to inspect the supabase-js version resolved by `npm:@supabase/supabase-js@2` at deploy time. The storage-js source read here is the copy in mobile/node_modules, which may differ.
- unclear; need to inspect whether the Storage API `remove` with a folder-like prefix deletes nested objects in the deployed Storage version, which affects A4 and the 100-iteration behaviour.
- unclear; need to inspect whether `deleteUser` defaults to hard delete in the deployed version, and whether the sessions/refresh tokens of the deleted user are invalidated immediately (outstanding access JWTs stay cryptographically valid until `exp`).
