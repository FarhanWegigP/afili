# Deno.serve handler: `llm` Edge Function

- File: `supabase/functions/llm/index.ts`, handler L105-L192 (module setup L25-L103)
- Caller: `mobile/lib/llm.ts` `lewatServer` (L113-L173), which POSTs `JSON.stringify(permintaan)` with `Authorization: Bearer <access_token>`. The token comes from `tokenSesi` (L85-L110), which falls back to `supabase.auth.signInAnonymously()` (L94).
- Any HTTP client holding a Supabase access token can reach the handler. `verify_jwt` is off according to the comment at L19-L21, so the platform does not check the JWT first. CORS is `*` (L70).

## 1. Purpose

The handler sits between a Supabase session and the paid OpenAI chat-completions API. It validates the token, parses a form-shaped request, builds the prompt on the server, charges one unit of daily quota, then tries each configured OpenAI key in turn. Only a shape-filtered model answer goes back to the client.

## 2. Module-level state read by the handler (computed once per isolate)

| Item | Line | Notes |
|---|---|---|
| `kunciAdmin()` | L25-L36 | Reads `SUPABASE_SECRET_KEYS` JSON `.default`. Falls back to `SUPABASE_SERVICE_ROLE_KEY!` (non-null assertion, no check). Evaluated per request at L113. |
| `angka()` | L38-L41 | Accepts any finite positive `Number(env)`, including non-integers such as `1.5`. Otherwise uses the default. |
| `BATAS` | L45-L49 | Defaults: akun 200, tamu 60, global 5000. Values can be non-integer (see `angka`). They are passed to `pakai_ai(int,int)` at L135-L139. |
| `OPENAI` | L51-L64 | `baseUrl` (trailing slashes stripped), `keys` (comma-split and trimmed), `model`, `temperature`, `maxTokens`, `timeoutMs`. All come from env. |
| `MAKS_BADAN` | L67 | 32,000. Compared against the JS string `.length` (UTF-16 code units) at L124. |
| `CORS` | L69-L73 | `*` origin. Allowed headers are authorization, apikey and content-type. |
| `json()` | L75-L79 | Every response gets the CORS headers. |
| `tembak()` | L84-L103 | One fetch to `${baseUrl}/chat/completions` with an AbortController timer. The `finally` at L100-L102 clears the timer as soon as `fetch` resolves, which happens once the headers arrive. |

## 3. Control flow, block by block

### 3.1 Method and readiness gates (L106-L108)
- OPTIONS returns 200 `ok` with CORS (L106). Non-POST returns 405 (L107).
- If no OpenAI key is configured, the handler returns 503 `belum_siap` (L108). This check runs before any auth, so an unauthenticated caller can see whether keys are configured.

### 3.2 Token extraction (L110-L111)
- Reads the `Authorization` header and strips a case-insensitive `Bearer ` prefix (L110). If the header has no `Bearer ` prefix, the whole header value is used as the token.
- An empty token returns 401 (L111).

### 3.3 Identity: `admin.auth.getUser(token)` (L113-L117)
- Builds a service-key client on every request (L113-L115). `SUPABASE_URL!` is assumed to be present.
- `getUser(token)` belongs to supabase-js (external, source not read here). It sends the JWT to GoTrue `/auth/v1/user`, and the server validates the token and returns the user record. The handler accepts any user for whom `error` is falsy and `data.user` is truthy (L117).
- There are no further checks on the user. Nothing looks at email confirmation, `banned_until`, role, AAL or provider. An anonymous user (`is_anonymous=true`) is accepted by design (comment L15-L17).
- What the handler relies on getUser for: the token is authentic and unexpired, and `data.user.id` / `data.user.is_anonymous` reflect GoTrue's server-side record and not unverified JWT claims. This holds only if getUser makes a network call and does not decode locally. That is the documented behavior of supabase-js v2 `getUser(jwt)`, but the installed version was not inspected (see open questions). Whether a revoked or logged-out session's still-unexpired JWT is rejected depends on GoTrue's session check, which was not inspected.

### 3.4 Body read, size cap and parse (L121-L129)
- `req.text()` reads the entire body into memory (L123) before the length comparison (L124). The 32k cap is applied to a string that is already fully buffered. The handler places no read-time bound on body size. Any platform limit is outside this file.
- The cap is applied after authentication (order L116 then L123), so an unauthenticated caller cannot make the handler buffer a body.
- `JSON.parse` and `bacaPermintaan` run inside the try block. Any throw, or a null result, gives 400 `bentuk` (L128).
- Quota has not been charged yet at this point (comment L119-L120; the order is L128 then L135).
- `susunPesan(permintaan)` at L129 runs outside any try. It throws `premis nggak dikenal` if the premis is not in `premisKolam(kategori)` (permintaanAI.ts L168-L169). `bacaPermintaan` has already enforced the same membership with the same `kategori` value (permintaanAI.ts L132), so this throw cannot occur on the current code path. Both sides call `premisKolam` on the trimmed kategori.

#### `bacaPermintaan` (permintaanAI.ts L112-L163), every exit
- Rejects input that is not a plain object or is an array (L113).
- `teks(v, maks, wajib)` (L72-L77): a non-string gives null if required. If optional, null/undefined becomes `''` and any other type gives null. Strings are trimmed, then the length is checked against `maks` after trimming. A required field must be non-empty.
- Common fields: `produk` up to 300, `kategori` up to 40 (both required) and `notes` up to 1000 (L115-L118). The content of these strings is not restricted. They are interpolated verbatim into the prompt (analyze.ts L100-L102, prompt.ts L264, L281-L283).
- `tugas === 'analisis'` returns early with just those three fields (L120). Any other `tugas` except `'script'` gives null (L121).
- Script path:
  - `gaya` is required, up to 40 chars, with free content (L123). It is not checked against the known tone cards. `loadToneCard` returns `''` when nothing matches (prompt.ts L136-L145), and `gaya` is interpolated verbatim into both the system prompt (prompt.ts L233) and the user prompt (L283).
  - `durasi` is null or an integer from 5 to 600 (L126-L130).
  - `premis` must equal a name in `premisKolam(kategori)` (L132). `premisKolam` always includes the `umum` premises (prompt.ts L104-L107). The kategori match uses `tag.includes(p[0])`, so a kategori string can contain several category tags.
  - `cta` is an integer in the range 0 to `CTA_GAYA.length-1` (L135). Indexing at permintaanAI.ts L178 is in range.
  - `sebelumnya` is an array of length 0 or 1. Its elements are objects whose hook/reveal/cta strings are each at most 600 chars or empty (L137-L148). The check is `typeof x === 'object'`, so an array element is accepted and its fields then read as undefined, which gives `''`.
  - `koreksi` holds up to 3 rounds of 1-20 words each. Each word must pass `kataRobotSah` (L150-L158), which is an exact single-match test against the `ROBOT` regex (prompt.ts L410-L425).
  - `paham` is optional. Any non-null value goes through `rapikanPaham` → `parsePaham` (analyze.ts L123-L146). That normalizes it to fixed keys, then truncates each string to 300 and each list to 15 items (permintaanAI.ts L82-L106). `parsePaham` tolerates non-object input because `raw ?? {}` and property access on primitives do not throw. Its output goes into the prompt through `groundingBlock` (analyze.ts L166+).
- Prompt size bound: the request is at most 32,000 chars and each field is individually capped. The assembled prompt also contains large constants (PLAYBOOK, CONTOH_EMAS, tone card), so the per-call input token count is bounded but not small. `max_completion_tokens` bounds the output (L95).

### 3.5 Quota charge: `pakai_ai` (L134-L142)
- `batas` is chosen from `data.user.is_anonymous` (L134). If the value is falsy or undefined, the account limit (200) applies and not the guest limit.
- RPC `pakai_ai(uid, batas, batas_global)` (0005_ai_kuota.sql L45-L68, SECURITY DEFINER, `search_path=''`):
  - It atomically upserts `ai_kuota(user_id, current_date)` with `jumlah+1` and returns n (L53-L57). If `n > batas` it returns `'user'` (L58). The per-user counter is still incremented on rejected calls.
  - Otherwise it atomically upserts `ai_kuota_global(current_date)` and returns `'global'` if `n > batas_global` (L60-L65). The global counter is incremented only when the user is under their limit.
  - Otherwise it returns `'ok'` (L67).
  - `current_date` is the DB session's date, so the daily reset follows the DB timezone.
  - EXECUTE is revoked from public/anon/authenticated (L70) and granted to service_role (0006 L11).
  - `ai_kuota.user_id` references `auth.users` with `on delete cascade` (L15). Deleting the user deletes that user's counter rows.
- Handler branches:
  - `errKuota` gives 500 `server` (L140).
  - `'user'` gives 429 `kuota_user` with `tamu` boolean (L141).
  - `'global'` gives 503 (L142).
  - Every other value of `status`, including `'ok'`, `null` and anything unexpected, falls through to the OpenAI call. There is no explicit `=== 'ok'` check.
- The quota is keyed only on `data.user.id`. Each new anonymous user gets a fresh per-user allowance. The only cross-identity limit is the global counter (comment 0005 L21-L23).
- One unit is charged per HTTP request regardless of how many keys are tried (L151 loop) or whether OpenAI succeeds (comment L131-L133).

### 3.6 Sweep (L145)
- With probability 0.01, `admin.rpc('sapu_ai')` runs as fire-and-forget with both outcomes swallowed. `sapu_ai` deletes per-user rows older than 7 days and global rows older than 30 days (0005 L77-L85). It is not awaited, and the handler may return before it completes.

### 3.7 Key loop (L148-L191)
For each key, in configured order:
- **fetch throws** (network error, or abort at `timeoutMs`): sets `putus` and continues to the next key (L153-L158).
- **`res.ok`**: `await res.json()` at L160 is outside any try. If OpenAI or the configured `baseUrl` returns non-JSON with a 2xx status, the throw escapes the handler and Deno.serve's default error response is used. The abort timer was cleared at L101, so reading this body has no timeout. Then:
  - If `choices[0].message.content` is not a string, the response is 502 `format` (L161).
  - Otherwise the response is `json({content: periksaJawaban(permintaan, isi)})` (L162).
- **status 429**: reads the text (L164, errors swallowed). It sets `kuotaOpenAI` if the text mentions insufficient quota (L166) and records the max finite positive `retry-after` (L167-L168). Then it continues to the next key.
- **any other non-OK status** (400/401/403/404/5xx...): returns immediately with 502 `{error:'openai', status, sebab}` (L172-L179) and does not try the remaining keys. `sebab` is `JSON.parse(teks).error.message` (L174) with no length cap on that path. On a parse failure it is the first 200 chars of the raw body (L176). The comment at L171 says the key is not included. The handler does not redact anything in `sebab`; what it contains is whatever the upstream wrote in `error.message`. The same text is logged at L178. The client (`mobile/lib/llm.ts` L159-L164) only `console.warn`s it, but a non-app caller receives it in full.

After the loop:
- `kuotaOpenAI` gives 503 `billing` (L182-L185).
- `putus && !retryAfter` gives 504 `putus` (L186).
- Otherwise the response is 429 `limit`, with a `Retry-After` header of `ceil(retryAfter)` when it is non-zero (L187-L191). The upstream `retry-after` header value is reflected as a number (L167-L168, L190).

#### `periksaJawaban` (permintaanAI.ts L208-L237), every exit
- `JSON.parse(isi)` failure gives `'{}'` (L210-L214).
- `analisis`: returns `JSON.stringify(rapikanPaham(data, kategori))` (L215). `parsePaham` does not throw on any JSON value (analyze.ts L124-L125, L110-L120), and string lengths are capped at 300.
- `script`: `ambilScript(JSON.stringify(data))` sits inside try/catch (L218-L222). `ambilScript` (prompt.ts L380-L390) can return `null`. On the object branch, `v[0]` passes `typeof v[0] === 'object'` when `v[0] === null` (L385). The array branch returns `data[0] ?? {}` and so cannot be null. `d.premis` is then read at L225, outside the try. A `null` `d` therefore throws from `periksaJawaban`, which propagates out of the handler at L162 without being caught. Model output of the form `{"x":[null]}` produces this path.
- After that, only known fields are copied: strings are sliced to 2000, and `hashtag` is filtered to strings, at most 10 entries of 60 chars each (L223-L235). If `isValid` fails (any of hook/body/reveal/cta/premis empty), the result is `'{}'` (L236).
- The returned value is always a JSON string and never raw model text. Field contents (up to 2000 chars each) are model-controlled.

## 4. Invariants (hold on every path)

1. No OpenAI call happens without a GoTrue-validated user: L116-L117 come before L151.
2. No OpenAI call happens without a successfully parsed `Permintaan`: L128 comes before L151.
3. Every request that reaches OpenAI has incremented `ai_kuota` for its uid: L135 comes before L151. The increment itself is atomic (0005 L53-L57).
4. The client never chooses the prompt text, model, temperature or token limit. Messages come only from `susunPesan` (L129). Model params come from env (L92-L96). The client-controlled parts are free-text fields interpolated into server templates.
5. On success, the `content` sent back to the client is the output of `periksaJawaban`, never raw model output (L162).
6. OpenAI keys appear only in outbound headers (L90). No branch of the handler echoes a key value itself, though see `sebab` in 3.7.

## 5. Assumptions and where they are established

| Assumption | Established by |
|---|---|
| The token is authentic and unexpired, and `user.id` / `is_anonymous` come from the server-side user record | `admin.auth.getUser(token)` L116 (external supabase-js → GoTrue; not inspected) |
| A token for a logged-out or revoked session is rejected | nothing found in this file; depends on GoTrue session checks |
| `is_anonymous` is always present as a boolean on the user object | nothing found; if missing, L134 falls through to the account limit |
| `pakai_ai` returns exactly one of `'ok'|'user'|'global'` | `pakai_ai` body 0005 L58/L65/L67. The handler itself does not enforce `'ok'` (L141-L142 fall through) |
| `BATAS.*` are integers acceptable to `pakai_ai(int,int)` | nothing found; `angka` L38-L41 accepts non-integers |
| Request body size is bounded before buffering | nothing found in handler; L123 reads fully, L124 checks after |
| Per-identity limit bounds total spend | nothing found per identity; anonymous identities are freely minted (mobile/lib/llm.ts L94). The only global bound is `ai_kuota_global` (0005 L60-L65) |
| The premis in `permintaan` is valid for its kategori at L129 | `bacaPermintaan` L132, using the same `premisKolam` call as `susunPesan` L168 |
| `cta` index in range | `bacaPermintaan` L135 |
| A 2xx upstream body is JSON | nothing found; L160 is not guarded |
| Upstream body read finishes in bounded time | nothing found; the timer is cleared at L101 before body reads at L160/L164 |
| `periksaJawaban` does not throw | holds for the analisis path and for parse errors; not for the `ambilScript` → `null` case (prompt.ts L385 → permintaanAI.ts L225) |
| Upstream `error.message` contains nothing sensitive | nothing found; it is forwarded verbatim and uncapped (L174, L179) |
| `OPENAI_BASE_URL` points at a trusted endpoint | operator-set env L52; trusted by configuration only |
| `SUPABASE_URL` and the admin key env are present | non-null assertions L35, L113; nothing checks them |

## 6. Calls

- `Deno.env.get` (L26, L35, L39, L52-L57, L113): the operator-controlled config.
- `createClient` (supabase-js, external): builds an admin client with the service key. The handler relies on it to send requests as service_role so that `pakai_ai` EXECUTE succeeds (0006 L11).
- `admin.auth.getUser(token)` (external, supabase-js/GoTrue): see 3.3.
- `req.text()`: unbounded buffering.
- `bacaPermintaan` (internal, read): sole input validator. See 3.4.
- `susunPesan` → `buildAnalyzeMessages` / `buildMessages` / `groundingBlock` / `pesanKoreksi` (internal, read): template interpolation of the validated strings. Can throw only on an unknown premis, which is excluded upstream.
- RPC `pakai_ai` (internal SQL, read): atomic counters and the tri-state result.
- RPC `sapu_ai` (internal SQL, read): retention cleanup, not awaited.
- `tembak` → `fetch(OPENAI.baseUrl/chat/completions)` (external black box): sends the key as a Bearer token along with the prompt. Can fail, time out, return 2xx with a non-JSON body, return arbitrary `error.message`, or return arbitrary `retry-after`.
- `periksaJawaban` → `ambilScript` / `tanpaEmDash` / `isValid` / `rapikanPaham` (internal, read): output shaping. See 3.7.

## 7. Open questions

- Unclear whether the deployed supabase-js version's `getUser(jwt)` always calls GoTrue and never decodes locally. Need to inspect the resolved `npm:@supabase/supabase-js@2` version's `GoTrueClient.getUser`.
- Unclear whether GoTrue rejects a still-unexpired access token whose session was signed out or whose user was deleted. Need to inspect the GoTrue version/config for the project.
- Unclear what request body size limit, if any, the Supabase edge runtime enforces before `req.text()`. Need to inspect platform limits.
- Unclear how PostgREST/`rpc` coerces a non-integer `batas` (from `AI_BATAS_*`) into an `int` parameter. Need to inspect the deployed secret values or the PostgREST casting behavior.
- Unclear what DB timezone `current_date` uses, and so when the daily quota resets. Need to inspect project DB settings.
- Unclear what Deno.serve returns to the client when the handler throws (L160 non-JSON 2xx, or the `periksaJawaban` null path), and whether stack text is exposed. Need to inspect Supabase edge-runtime error handling.
- Unclear what OpenAI-compatible `error.message` strings at the configured `baseUrl` contain for 401/403 (for example partial key echoes). Need to inspect upstream error formats for the configured provider.
- Unclear whether anonymous sign-in is still enabled in the project (user memory notes a plan to disable it). Need to inspect Supabase Auth settings.
