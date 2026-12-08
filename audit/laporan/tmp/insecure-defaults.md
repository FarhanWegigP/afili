# Insecure-Defaults Audit Report

Scope: `.` (repo root)

## 1. Summary

| Severity | Count |
|---|---|
| HIGH | 0 |
| MEDIUM | 0 |
| LOW | 1 |

The only confirmed exposure is verbose upstream error passthrough in the `llm` edge function. Any caller with a Supabase JWT, including an anonymous guest, can read OpenAI's raw error text. That text can leak the model name, the masked key suffix and org or project details.

- **Unconditional (1):** the verbose error passthrough is insecure as written. No configuration changes it, so it needs a code fix.
- **Configurable (0):** no fallback-secret or fail-open default was confirmed. Every missing-variable path was traced and fails closed or falls back to a bounded value.

## 2. Findings

### Finding: Raw upstream OpenAI error returned to client
Location: `supabase/functions/llm/index.ts:179`
Pattern: `json({error:'openai', status, sebab}, 502)`

Verification:
- For any upstream status other than 2xx or 429, the handler returns `sebab` in the response body.
- `sebab` is OpenAI's `error.message`. If the body does not parse, it is the first 200 characters of the raw body (`index.ts:172-177`).
- The in-code comment says this is deliberate, for tracing.
- This matches the corpus "Verbose error messages" pattern.
- Callers need only a valid Supabase JWT, and anonymous sessions qualify (`index.ts:16, 111-117, 134`).
- The full API key is not leaked, because OpenAI masks it.
- The message can still contain:
  - the key's last characters on a 401 ("Incorrect API key provided: sk-...xxxx");
  - the model name or context limits on a 400 or 404;
  - organization or project identifiers;
  - provider status text.

Production Impact: Unconditional. No environment variable or manifest setting can mitigate it. It fires whenever OpenAI returns a non-2xx, non-429 status.

Exploitation: An anonymous guest signs in automatically and calls `llm` with input that makes OpenAI return a 400, such as a malformed or over-long prompt. If the configured key or model is invalid (401 or 404), any call triggers it. The 502 body then carries OpenAI's raw message. It reveals the backend model, the masked key suffix and org or project details.

## 3. Remediation

**Sanitize the upstream error (fixes the one finding).**
- File: `supabase/functions/llm/index.ts`, around lines 172-179.
- Log `sebab` server-side only (`console.error`).
- Return a generic body to the client, such as `{error:'openai', status}` with no upstream text.
- If client tracing is still needed, return a short mapped code per status instead of free text.

No other changes are warranted by this audit.

## 4. Coverage and limits

- **Scope:** `.`
- **Files scanned:** 1363 (union). Per category:

| Category | Files scanned |
|---|---|
| fallback-secrets | 159 |
| default-credentials | 287 |
| fail-open-security | 287 |
| weak-crypto | 364 |
| permissive-access | 146 |
| debug-features | 120 |

- **Categories run:** all six: fallback-secrets, default-credentials, fail-open-security, weak-crypto, permissive-access, debug-features.
- **Patterns run:** 76 distinct patterns. I don't have the seed count, so I can't say how far the sweeps adapted to this stack.
- **Candidates:** 25 raw, 25 unique, across 8 files. 1 was confirmed and 24 were refuted. The refuted ones are listed in section 5.
- **Verification:** 5 of 5 batches verified.

**Not searched:** none. Every category scanned more than 0 files.

**Not verified:** none. `unadjudicated` is empty.

**Batch shortfall:** none. `batches_verified` equals `batches_run`.

**Seed-only sweeps:** none.

Limits:
- The default-credentials category produced no candidates, so it reports nothing, not a confirmed clean result.
- Only candidates raised by the sweeps were adjudicated. This is a pattern-driven audit, not a full code review.
- Several refutations rest on deployment facts taken from repo docs, such as `mobile/SUPABASE.md` saying anonymous sign-in is off by default. Those facts were not checked against the live Supabase project.

## 5. Refuted candidates

| Location | Step | Reason |
|---|---|---|
| `generate.py:55` | 1 | Local dev script, not deployed. Defaults are a model name and the public OpenAI URL, not secrets. |
| `supabase/functions/daftar-tester/index.ts:22` (fallback-secrets) | 3 | `TESTER_BATAS_HARIAN` is a numeric cap, not a secret. The fallback of 50 is restrictive. |
| `supabase/functions/daftar-tester/index.ts:92` | 3 | `SMTP_PORT` defaults to 465, which turns on implicit TLS. SMTP credentials have no fallback. |
| `supabase/functions/daftar-tester/index.ts:121` (fallback-secrets) | 2 | `TESTER_ADMIN_TOKEN` has no literal fallback. An unset token returns 401 at `:123`. |
| `supabase/functions/llm/index.ts:52` | 3 | `OPENAI_BASE_URL` falls back to the public `api.openai.com`. That is the secure state. |
| `supabase/functions/llm/index.ts:53` | 2 | Unset `OPENAI_API_KEY` gives an empty key list. Every request gets 503 at `:108`, so it fails closed. |
| `supabase/functions/daftar-tester/index.ts:17` | 3 | `BATAS_PER_IP=5` is a throttle, not a fail-open switch. The global daily cap and send-once upsert still bound abuse. |
| `supabase/functions/daftar-tester/index.ts:22` (fail-open) | 3 | An unset cap becomes a finite 50 per day, which is restrictive, not disabled. |
| `supabase/functions/daftar-tester/index.ts:38` | 3 | CORS is a strict allowlist with no credentials header. This is the secure pattern. |
| `supabase/functions/hapus-akun/index.ts:9` | 3 | The function always checks the bearer token with `admin.auth.getUser`, whatever `verify_jwt` is. The uid comes from the token. |
| `supabase/functions/llm/index.ts:45` | 3 | `angka()` falls back to finite documented quotas (200, 60, 5000), enforced by the RPC. |
| `supabase/functions/llm/index.ts:70` (fail-open) | 3 | Wildcard `Access-Control-Allow-Origin` without credentials. Auth is a bearer header, so cross-origin reads give an attacker nothing extra. |
| `supabase/functions/llm/index.ts:134` | 3 | Anonymous sessions are a product decision. Anonymous sign-in is off by default in Supabase, and per-user and global quotas apply. |
| `mobile/lib/image.ts:40` | 3 | `Math.random` builds an on-device storage and cache key. It is never used as a credential. |
| `supabase/functions/daftar-tester/index.ts:123` | 2 | An unset token fails closed. The non-constant-time `!==` is a timing weakness, not weak crypto, and is impractical to exploit remotely. |
| `supabase/functions/daftar-tester/index.ts:22` (permissive-access) | 3 | A bounded abuse throttle on an intentionally public form. It grants no access. |
| `supabase/functions/daftar-tester/index.ts:121` (permissive-access) | 2 | An unset token returns 401, so it fails secure. |
| `supabase/functions/llm/index.ts:19` | 3 | Platform `verify_jwt` is off, but the function checks the token itself (401 on a missing or invalid token). The quota RPC uses the verified user id. |
| `supabase/functions/llm/index.ts:70` (permissive-access) | 3 | `*` without credentials, with bearer-token auth. This is not the credentialed CORS case. |
| `supabase/migrations/0005_ai_kuota.sql:48` | 3 | `EXECUTE` is revoked from public, anon and authenticated, and granted only to `service_role`. `search_path` is pinned. |
| `supabase/migrations/0006_hak_service_role.sql:9` | 3 | Grants go only to `service_role`. Nothing is granted to anon or authenticated. |
| `mobile/App.tsx:349` | 1 | The effect returns when `__DEV__` is false, and the dev poll goes only to loopback. |
| `supabase/functions/daftar-tester/index.ts:133` | 3 | The SMTP error is written only to a service-role-only table and is not returned in the response. The path is behind the admin token. |
| `supabase/functions/llm/index.ts:70` (debug-features) | 3 | Wildcard CORS is not debug exposure. The endpoint is bearer-authenticated and the header leaks no internals. |
