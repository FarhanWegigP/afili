# Variant Analysis Report: silent supabase-js `{error}` failures

## Summary

| Field | Value |
|-------|-------|
| **Original Bug** | Silent failure: supabase-js result `{data, error}` ignored before a security/privacy/quota/deletion decision |
| **Analysis Date** | 2026-12-08 |
| **Codebase** | /Users/wegig/afili (mobile/, supabase/functions/, web/) |
| **Variants Found** | 20 confirmed (3 medium, 14 low, 3 informational); 12 ruled out |
| **Coverage** | 8/8 axes swept, 2 rounds. The run stopped at the 2-round cap, so the sweep was **not exhausted**. Round 2 found no new call sites, but the cap ended it before a third round could confirm that. |

Several hapus-akun findings (lines 49, 50, 52, 53, 60, 63) are views of one defect at different points: the list/remove error branch, the irreversible sink (`deleteUser`), and the success response. They are listed separately because the tooling needs one block per confirmed site. Fix them together (see Recommendations). The same goes for sync.ts:141/146/183, which share one root cause, the missing session-identity guard.

## Original Vulnerability

**Root Cause:** supabase-js calls (`from/select/insert/upsert/update/delete/rpc/storage/functions.invoke/auth.*`) return failures inside `{data, error}` and do not throw. When the caller ignores `error`, or wraps the call in a `.catch()` that never fires for these results, a failed result reaches a security, privacy, quota, deletion or auth decision. A null or empty result is then read as success or as 0.

**Location:** `supabase/functions/daftar-tester/index.ts:149` in the request handler (public signup)

```ts
const { count } = await admin.from('tester').select('id', { count: 'exact', head: true }).eq('ip_hash', ipHash).gte('dibuat', sejak);
if ((count ?? 0) >= BATAS_PER_IP) return json({ error: 'terlalu-sering' }, 429);
```

A query error gives `count = null`, then `null ?? 0`, so the per-IP rate limit fails open. The daily check right below (`errHarian`, line 156) does handle its error, which makes this line inconsistent with its neighbour.

Seed instances also given: `supabase/functions/hapus-akun/index.ts:48-63`, `mobile/lib/auth.ts:372-375`.

## Search Methodology

The full ladder ran across 8 axes (destructure-without-error, awaited-result-discarded, catch-on-supabase-promise, error-check-then-continue, null-to-zero-coercion, rpc-quota-and-auth, functions-invoke-result, sync-and-session-paths). Each axis started with the level-0 calibration pattern, which matched only the origin (1 match, 1 TP). Representative rows:

| Version | Pattern | Tool | Matches | TP | FP |
|---------|---------|------|---------|----|----|
| v0 | `const \{ count \} = await admin\.from\('tester'\)\.select\('id', \{ count: 'exact', head: true \}\)\.eq\('ip_hash'` (exact) | ripgrep | 1 | 1 | 0 |
| v1 | `const \{\s*(data\|count)...\}\s*=\s*await` on lines without `error` | ripgrep | 5 | 5 (daftar-tester:125, :149, auth.ts:372, llm.ts:88; auth.ts:78 later ruled out) | 1 |
| v2 | multiline `(const\|let\|var)\s*\{[^}]*\}\s*=\s*(\n\s*)?await`, `-v error` | ripgrep -U | 8 | 4 | 4 (labCek, CreateScriptScreen, promptLab: non-supabase; auth.ts:78) |
| v2 | `\{[^}]*\b(data\|count)\b[^}]*\}\s*=\s*await`, error included (inventory) | ripgrep | 17 | 0 new | 17 (all destructure and check `error`) |
| v3 | `.then(({data` / `(await ...).data` / non-destructured result | ripgrep | 3 | 0 | 3 (auth.ts:152, hapus-akun:60 check `.error`; llm.ts:272 not supabase) |
| v1 | `^\s*await\s+[\w.]*\s*\.?(from\(\|storage\|auth\.signOut\|rpc\()` bare await | ripgrep | 5 | 3 (daftar-tester:130, :173; auth.ts:342) | 2 (daftar-tester:133, :175) |
| v2 | multiline bare `(await\|void)` on `.from/.rpc/.storage/.auth/.functions` | ripgrep -U | 7 | 5 (adds auth.ts:265, :374) | 2 |
| v3 | `\.(update\|insert\|upsert\|delete\|remove\|signOut\|rpc\|invoke\|upload\|updateUser\|deleteUser)\(` | ripgrep | 22-36 | hapus-akun storage path, auth.ts:301 | rest (Map/Set.delete, listener remove, error-checked sync.ts/llm calls) |
| v1 | `\.catch\(\s*\(\s*\w*\s*\)\s*=>\s*(\{\s*\}\|null\|undefined)` | grep | 31-35 | 4 on supabase promises (auth.ts:265, :301, :374; llm/index.ts:145, later ruled out) | 27+ (AsyncStorage, Asset, fetch, expo) |
| v2 | `.then(` / `.catch(` on supabase lines | git grep | 38 | 0 new | llm.ts:94 (catch mapped to `{error}`, checked), auth.ts:314 (AsyncStorage) |
| v1 | `auth.admin.deleteUser\|storage\.from\(\|ok: ?true\|console\.error\(\|break;?$` | ripgrep | 13-25 | hapus-akun loop | llm/index.ts console.error paths (return 5xx) |
| v2 | manual read of all 3 edge functions (435 lines): error branch, then break, then success | manual | 3 | 3 (hapus-akun:50, :52/53, loop-cap exit) | 0 |
| v2 | `if \(.*error.*\) *(break\|continue\|console)` | grep | 1 | 0 | 1 (VideoBox.tsx:62, no supabase) |
| v2 | `\?\? 0 \| \?\? \[\] \| \?\.length` | ripgrep | 45 | 3 (hapus-akun:50, daftar-tester:127/136) | 42 (UI/regex coalescing; sync.ts:186 checks error first) |
| v2 | rpc denylist vs allowlist (`status === 'deny'`), plus pakai_ai SQL contract | manual + 0005_ai_kuota.sql | 1 | 0 | 1 (llm/index.ts:141 errKuota checked; SQL always returns a literal) |
| v1 | `functions\.invoke\(` | grep | 2 | 1 (auth.ts:374) | 1 (auth.ts:366 checks error) |
| v2 | `functions/v1\|hapus-akun\|daftar-tester\|'llm'` raw fetch | grep | 3 | 0 | 3 (web/app.js, llm.ts:119 use fetch with `r.ok` checks) |
| v3 | `(supabase\|admin\|client\|sb)\??\.(from\|rpc\|storage\|functions\|auth)`, every call site | ripgrep + manual | 27-37 | 0 new in round 2 | the rest check `error` |
| v3 | RLS `script sendiri` + grants (anon revoked) joined with sync.ts `putaran` | manual | 3 | 3 (sync.ts:141, :146, :183) | 0 |
| v3 | callers of swallowing wrappers (signOut, hapusAkun, jalankanPindah) | grep + trace | 3 | 0 | 3 (AkunScreen:180, auth.ts:328, :395) |

What worked: the level-1 "destructure without `error`" and "bare await" patterns found almost every distinct site. Level 3 call-site inventories added nothing new in round 2, but they gave the evidence for ruling sites out. What produced noise: generic `.catch(() => {})`, `?? 0` and `.delete(` patterns (mostly AsyncStorage, Map/Set and UI code). The sync.ts findings only came from a manual semantic pass (RLS filtering returns no error), and no grep pattern can find that class.

**Final Pattern:**
```yaml
# supabase-js result with error neither destructured nor checked
pattern-either:
  - pattern: 'const { data } = await $C.$M(...)'
  - pattern: 'const { count } = await $C.$M(...)'
  - pattern: 'await $C.from(...).$OP(...);'
  - pattern: 'await $C.$NS.$M(...).catch(() => {});'
```

## Findings

### Variant #1: hapus-akun treats a Storage list() failure as an empty folder, then deletes the account

| Severity | Confidence | Status |
|----------|------------|--------|
| Medium | High | Confirmed |

**Location:** `supabase/functions/hapus-akun/index.ts:50`

```ts
const { data: files, error: errList } = await admin.storage.from('foto').list(uid, { limit: 1000 });
if (errList || !files?.length) break;
...
const hapus = await admin.auth.admin.deleteUser(uid);
if (hapus.error) return json({ error: 'gagal' }, 500);
return json({ ok: true });
```

**Analysis:** `errList` is read but handled the same way as "no files left", with no log. Execution goes on to `deleteUser` (line 60) and `{ok:true}` (line 63). The account is reported deleted while the photos stay under `uid/`. Once the auth user is gone, no RLS path can reach those objects (policy keyed on `auth.uid()` = folder), and nothing records the orphaned prefix.

**Exploitability:**
- [x] Reachable from external input (any authenticated user, POST /hapus-akun)
- [ ] User-controlled data (needs a transient Storage error or timeout)
- [x] No sanitization (no abort before the irreversible deleteUser)

Impact: privacy and erasure (App Store 5.1.1(v)). The bucket is private, so nothing is exposed.

---

### Variant #2: hapus-akun remove() error logged, then account still deleted with ok:true

| Severity | Confidence | Status |
|----------|------------|--------|
| Medium | High | Confirmed |

**Location:** `supabase/functions/hapus-akun/index.ts:52`

```ts
const { error: errHapus } = await admin.storage.from('foto').remove(files.map((f) => `${uid}/${f.name}`));
if (errHapus) {
  console.error('hapus foto', errHapus.message);
  break;
}
```

**Analysis:** The error is noticed but only logged. `break` falls through to `deleteUser` and `ok:true`. The comment at lines 46-47 ("Gagal di tengah = berhenti, tapi akunnya tetap dihapus") shows the fall-through is intentional, but the result is still the root cause's own example: account reported deleted while the data remains, with no durable record of the leftovers and no retry.

**Exploitability:**
- [x] Reachable from external input (any authenticated user deleting their own account)
- [ ] User-controlled data
- [x] No sanitization

---

### Variant #3: sync soft-delete UPDATE matches 0 rows under a swapped session, queue cleared as done

| Severity | Confidence | Status |
|----------|------------|--------|
| Medium | Medium | Confirmed |

**Location:** `mobile/lib/sync.ts:146`

```ts
const { error } = await supabase
  .from('script')
  .update({ deleted_at: new Date().toISOString() })
  .in('id', hapus);
if (error) throw error;
if (uid !== u) return;
catatan.hapus = catatan.hapus.filter((h) => !hapus.includes(h));
simpanCatatan();
```

**Analysis:** Only `error` is checked. Under the `script sendiri` RLS policy, an UPDATE whose rows are all filtered out returns `{data:null, error:null}`, and nothing confirms the affected rows. Trigger path: (1) a non-retryable refresh failure drops the supabase-js session, but there is no `onAuthStateChange` listener, so the app's `uid` still holds the real user. (2) An AI call reaches `llm.ts:88` `tokenSesi`, which sees no session and calls `signInAnonymously()`. (3) The next `putaran` sends the UPDATE as the anonymous user, 0 rows match, and the delete queue is cleared for good. The script stays live on the server and comes back on other devices. With no session at all, the `anon` role has no grants, so you get 42501 and that path is safe.

**Exploitability:**
- [x] Reachable from normal client flows (refresh failure, then AI use)
- [ ] User-controlled data
- [x] No sanitization (no affected-row check, no session-user == uid check)

---

### Variant #4: per-IP signup rate-limit count error ignored (original)

| Severity | Confidence | Status |
|----------|------------|--------|
| Low | High | Confirmed |

**Location:** `supabase/functions/daftar-tester/index.ts:149`

```ts
const { count } = await admin.from('tester').select('id', { count: 'exact', head: true }).eq('ip_hash', ipHash).gte('dibuat', sejak);
if ((count ?? 0) >= BATAS_PER_IP) return json({ error: 'terlalu-sering' }, 429);
```

**Analysis:** A query error gives `count = null`, which becomes 0, so the per-IP limit fails open. Nothing earlier rate-limits (the honeypot and email regex do not). The impact is bounded: a DB fault bad enough to fail this query probably also fails the daily count (which fails closed at line 156) and the upsert.

**Exploitability:**
- [x] Reachable from external input (public, unauthenticated)
- [ ] User-controlled data (the failure needs a DB/network fault)
- [x] No sanitization

---

### Variant #5: guest account delete ignores getSession error, skips server-side anon delete

| Severity | Confidence | Status |
|----------|------------|--------|
| Low | Medium | Confirmed |

**Location:** `mobile/lib/auth.ts:372`

```ts
const { data } = await supabase.auth.getSession();
if (data.session?.user.is_anonymous) {
  await supabase.functions.invoke('hapus-akun', { method: 'POST' }).catch(() => {});
}
```

**Analysis:** auth-js returns `{session: null, error}` when the token has expired and the refresh fails retryably, and the session stays in storage. `is_anonymous` is then falsy, so the server delete is skipped. Local data is wiped and `signOut()` runs (line 395), leaving the anonymous auth user and its quota rows behind while the UI says the account is deleted. Mitigation: the comment says failure is deliberately non-blocking, and the data is only AI quota counters.

**Exploitability:**
- [ ] Reachable from external input (guest deleting while offline or flaky, token older than about 1 hour)
- [ ] User-controlled data
- [x] No sanitization

---

### Variant #6: tokenSesi ignores getSession error and silently creates an anonymous identity

| Severity | Confidence | Status |
|----------|------------|--------|
| Low | Medium | Confirmed |

**Location:** `mobile/lib/llm.ts:88`

```ts
const { data } = await supabase.auth.getSession();
if (data.session) return data.session.access_token;
...
const { data: d, error } = await supabase.auth.signInAnonymously().catch(...)
```

**Analysis:** A `getSession` error (refresh failed, session still stored) is read as "no session", and `signInAnonymously()` replaces the stored session. For an email user, the client silently switches identity while the app state still shows the remote user. That is the enabler for Variant #3. The window is narrow: when the device is offline, the anonymous sign-in also fails and throws. It does not add a new quota bypass beyond the known anonymous-quota gap.

**Exploitability:**
- [ ] Reachable from external input (needs a retryable auth-server failure, then a successful anon sign-in)
- [ ] User-controlled data
- [x] No sanitization

---

### Variant #7: admin batch select error reported as ok with zero pending testers

| Severity | Confidence | Status |
|----------|------------|--------|
| Low | High | Confirmed |

**Location:** `supabase/functions/daftar-tester/index.ts:125`

```ts
const { data } = await admin.from('tester').select('id,email').in('status', ['baru', 'gagal']).limit(200);
...
return json({ ok: true, terkirim: ok, total: data?.length ?? 0 });
```

**Analysis:** A failed select gives `data = null`, then `[]`, and the handler returns HTTP 200 `{ok:true, terkirim:0, total:0}`. The admin is told nobody is waiting, so testers can silently never get their invite. The impact is operational, not a security boundary.

**Exploitability:**
- [ ] Reachable from external input (gated by `x-admin-token`, lines 121-123)
- [ ] User-controlled data
- [x] No sanitization

---

### Variant #8: admin batch status update error ignored, so the row is counted sent and later re-emailed

| Severity | Confidence | Status |
|----------|------------|--------|
| Low | High | Confirmed |

**Location:** `supabase/functions/daftar-tester/index.ts:130`

```ts
await kirim(r.email);
await admin.from('tester').update({ status: 'terkirim', terkirim: new Date().toISOString(), catatan: null }).eq('id', r.id);
ok++;
```

**Analysis:** supabase-js does not throw, so the `catch` at line 132 never sees a failed write and `ok++` counts it. The row stays `baru`/`gagal` and is selected again by the next batch, which sends a duplicate TestFlight email, and the `terkirim` count is wrong.

**Exploitability:**
- [ ] Reachable from external input (admin token)
- [ ] User-controlled data
- [x] No sanitization

---

### Variant #9: public signup "terkirim" update error ignored, causing a later duplicate invite

| Severity | Confidence | Status |
|----------|------------|--------|
| Low | High | Confirmed |

**Location:** `supabase/functions/daftar-tester/index.ts:173`

```ts
await kirim(email);
await admin.from('tester').update({ status: 'terkirim', terkirim: new Date().toISOString() }).eq('id', baris.id);
```

**Analysis:** After a successful send, a failed status write leaves the row at `baru`, so the next admin batch emails the address again. There is no quota bypass: the rate limits count by `dibuat`, not by status.

**Exploitability:**
- [x] Reachable from external input (public endpoint)
- [ ] User-controlled data (the attacker controls only the email, not the failure)
- [x] No sanitization

---

### Variant #10: guest hapus-akun invoke wrapped in a .catch that never fires

| Severity | Confidence | Status |
|----------|------------|--------|
| Low | High | Confirmed |

**Location:** `mobile/lib/auth.ts:374`

```ts
await supabase.functions.invoke('hapus-akun', { method: 'POST' }).catch(() => {});
```

**Analysis:** `functions.invoke` resolves with `{error}` for HTTP and network failures. The `.catch` is dead code, which suggests the author believed failures would be caught. A failed server delete is ignored, the local data is wiped, and `signOut()` (line 395) removes the only handle to the anonymous account, so the orphan is permanent. The real-account branch (line 366-367) is correct.

**Exploitability:**
- [ ] Reachable from external input (guest deleting offline or on a 5xx)
- [ ] User-controlled data
- [x] No sanitization

---

### Variant #11: signOut() .catch is dead, so the UI reports signed out even when the local session survives

| Severity | Confidence | Status |
|----------|------------|--------|
| Low | Medium | Confirmed |

**Location:** `mobile/lib/auth.ts:301`

```ts
if (isRemote && supabase) await supabase.auth.signOut().catch(() => {});
...
set({ ready: true, user: null, keDaftar: opsi?.keDaftar });
await persist(null);
```

**Analysis:** In the common failure case, auth-js `_signOut` removes the local session anyway. But when the session lookup itself fails first (refresh fails on the network), `_signOut` returns `{error: sessionError}` early without removing the stored session. The app shows "signed out", and the next `loadAuth` with connectivity refreshes and logs the user straight back in. On a shared device, that is a user who believes they signed out.

**Exploitability:**
- [ ] Reachable from external input (needs a network failure at sign-out plus physical access later)
- [ ] User-controlled data
- [x] No sanitization

---

### Variant #12: hapus-akun storage list/remove loop, the errList path is unlogged and the response hides partial cleanup

| Severity | Confidence | Status |
|----------|------------|--------|
| Low | Medium | Confirmed |

**Location:** `supabase/functions/hapus-akun/index.ts:49`

```ts
const { data: files, error: errList } = await admin.storage.from('foto').list(uid, { limit: 1000 });
```

**Analysis:** This is the source call for Variants #1 and #2. Neither error path reaches the response, and `errList` is not even logged, so the failure leaves no trace. Merge with #1 and #2 when fixing.

**Exploitability:**
- [x] Reachable from external input (authenticated)
- [ ] User-controlled data
- [x] No sanitization

---

### Variant #13: sync pull returns [] under a swapped session and is reported as a successful sync

| Severity | Confidence | Status |
|----------|------------|--------|
| Low | Medium | Confirmed |

**Location:** `mobile/lib/sync.ts:183`

```ts
const { data, error } = await q;
if (error) throw error;
if (uid !== u) return;
const turun = (data ?? []) as BarisScript[];
```

**Analysis:** It has the same precondition as #3. RLS filters the SELECT to `[]` with no error, and `sinkronSekarang` then records `{gagal:false, terakhir:Date.now()}`. The impact is a misleading "synced" status only: `terbaru([], tarikan)` keeps the watermark, so no rows are skipped for good.

**Exploitability:**
- [x] Reachable from normal client flows (same as #3)
- [ ] User-controlled data
- [x] No sanitization

---

### Variant #14: putaran never checks that the session identity matches the sync owner

| Severity | Confidence | Status |
|----------|------------|--------|
| Low | Medium | Confirmed |

**Location:** `mobile/lib/sync.ts:141`

```ts
const u = uid;
if (!u || !supabase || pemilikSekarang() !== u) return;
```

**Analysis:** This is the missing guard that makes #3 and #13 reachable, and the fix belongs here. The guard compares only the local store owner with `uid`. It never confirms that `session.user.id === u && !is_anonymous`, and `mobile/lib/supabase.ts` installs no `onAuthStateChange` handler, so SIGNED_OUT or a user change never stops sync.

**Exploitability:**
- [x] Reachable from normal client flows
- [ ] User-controlled data
- [x] No sanitization

---

### Variant #15: deleteUser runs without confirming the Storage cleanup succeeded

| Severity | Confidence | Status |
|----------|------------|--------|
| Low | Medium | Confirmed |

**Location:** `supabase/functions/hapus-akun/index.ts:60`

```ts
const hapus = await admin.auth.admin.deleteUser(uid);
if (hapus.error) return json({ error: 'gagal' }, 500);
```

**Analysis:** This is the irreversible sink for #1, #2 and the 100-round cap exit. Two things lower the impact. First, the mobile app never writes to Storage (there is no `storage.from('foto')` under mobile/), so in normal use the folder is empty. Second, Supabase documents that `deleteUser` fails while the user still owns objects. That would turn orphans into a 500 here, but it has not been checked against the deployed schema.

**Exploitability:**
- [x] Reachable from external input (authenticated)
- [ ] User-controlled data
- [x] No sanitization

---

### Variant #16: success response ignores the Storage cleanup outcome

| Severity | Confidence | Status |
|----------|------------|--------|
| Low | Medium | Confirmed |

**Location:** `supabase/functions/hapus-akun/index.ts:63`

```ts
return json({ ok: true });
```

**Analysis:** Only the `deleteUser` error reaches the response. After a logged Storage failure, the client still tells the user that the account and all data are gone. Because the server reports success, `auth.ts:366` on the client cannot detect it. Merge with #15.

**Exploitability:**
- [x] Reachable from external input (authenticated)
- [ ] User-controlled data
- [x] No sanitization

---

### Variant #17: remove() error branch logs only, it does not abort

| Severity | Confidence | Status |
|----------|------------|--------|
| Low | Medium | Confirmed |

**Location:** `supabase/functions/hapus-akun/index.ts:53`

```ts
console.error('hapus foto', errHapus.message);
break;
```

**Analysis:** This is where the fix goes for #2: `return json({ error: 'gagal-hapus-foto' }, 500)` before `deleteUser`, so the client can retry. Merge with #2, #15 and #16.

**Exploitability:**
- [x] Reachable from external input (authenticated)
- [ ] User-controlled data
- [x] No sanitization

---

### Variant #18: profil name update result discarded

| Severity | Confidence | Status |
|----------|------------|--------|
| Informational | High | Confirmed |

**Location:** `mobile/lib/auth.ts:342`

```ts
await supabase.from('profil').update({ nama: bersih }).eq('id', u.id);
```

**Analysis:** The coding pattern is the same, but no security decision depends on it. The authoritative write, `auth.updateUser` (lines 338-339), is checked, and the app reads the name from that metadata. A failure only leaves `profil.nama` stale. The comment says this is deliberate.

**Exploitability:**
- [ ] Reachable from external input
- [ ] User-controlled data
- [ ] No sanitization (the authoritative write is checked)

---

### Variant #19: Apple name updateUser .catch never fires

| Severity | Confidence | Status |
|----------|------------|--------|
| Informational | High | Confirmed |

**Location:** `mobile/lib/auth.ts:265`

```ts
await supabase.auth.updateUser({ data: { name: namaApple } }).catch(() => {});
```

**Analysis:** A failed write goes unnoticed. Apple sends the full name only on the first authorization, so a transient failure loses the display name for good on other devices. This is data quality, with no security decision involved.

**Exploitability:**
- [ ] Reachable from external input
- [ ] User-controlled data
- [x] No sanitization

---

### Variant #20: remove() result data never compared with the request; nested folders loop as a no-op

| Severity | Confidence | Status |
|----------|------------|--------|
| Informational | Medium | Confirmed |

**Location:** `supabase/functions/hapus-akun/index.ts:51`

```ts
const { error: errHapus } = await admin.storage.from('foto').remove(files.map((f) => `${uid}/${f.name}`));
```

**Analysis:** `list(uid)` does not recurse, so a subfolder appears as a placeholder entry. `remove(['uid/sub'])` deletes nothing and returns no error, and the loop repeats the same no-op 100 times before `deleteUser` and `ok:true`. The storage policy checks only `foldername[1]`, so a user can create nested paths with direct API uploads. Only the user's own data is affected, and the app itself writes flat paths.

**Exploitability:**
- [x] Reachable from external input (own nested uploads, then delete account)
- [x] User-controlled data (own paths only)
- [x] No sanitization (no recursion, no `data` vs request comparison)

---

## False Positive Patterns

| Pattern | Count | Reason |
|---------|-------|--------|
| Dropped error, but no later decision reads it (`daftar-tester/index.ts:133`, `:175` "gagal" updates; `llm/index.ts:145` `sapu_ai` fire-and-forget) | 3 | `baru` and `gagal` are retried the same way by the line 125 selector, so only the diagnostic `catatan` is lost. `sapu_ai` only prunes past-date rows, and today's quota comes from `pakai_ai`, whose error is checked (line 141). |
| Error is checked, and the result contract makes the rest unreachable (`llm/index.ts:141` pakai_ai denylist; `mobile/lib/auth.ts:366` invoke; `mobile/lib/sync.ts:164` upsert) | 3 | `errKuota` leads to 500, and the SQL always returns a non-null literal. `invoke` sets `error` on every non-2xx, and the server returns 2xx only after deleteUser. An upsert under a mismatched session raises 42501 (WITH CHECK / ON CONFLICT USING) instead of filtering silently. |
| Fails closed / outcome identical either way (`mobile/lib/auth.ts:78` loadAuth getSession; `mobile/screens/AkunScreen.tsx:180` and `mobile/lib/auth.ts:328` signOut reach sites; `mobile/lib/auth.ts:395` trailing signOut) | 4 | An unread session shows as logged out, and the next launch recovers it. auth-js `_signOut` removes the local session on server failure. Sign-out never deletes the anonymous user anyway. The hapusAkun orphan comes from :374, not :395. |
| Not a supabase-js `{error}` result (`mobile/lib/auth.ts:314` jalankanPindah; `supabase/functions/hapus-akun/index.ts:48` loop bound) | 2 | jalankanPindah is AsyncStorage-only, throws on failure, and is ordered so it fails safe. The 100-round cap is a completeness gap and is covered by Variant #20. |
| Non-supabase awaited destructures and generic `.catch(() => {})` (labCek, CreateScriptScreen, promptLab, VideoBox.tsx:62, AsyncStorage/expo/fetch, web/app.js fetch with `r.ok && d.ok`) | many | Outside the root cause: these promises reject on failure, or the result is checked explicitly. |

## Recommendations

### Immediate
1. `supabase/functions/hapus-akun/index.ts:48-63`: on `errList` or `errHapus`, return 5xx **before** `deleteUser` so the client can retry, or persist the leftover `uid/` prefix to a cleanup table. After the loop, re-list (recursively) and abort if anything remains. Fixes #1, #2, #12, #15-#17, #20.
2. `supabase/functions/daftar-tester/index.ts:149`: destructure `error` and `if (errIp) return json({ error: 'gagal-simpan' }, 500);`, the same as `errHarian`.
3. `mobile/lib/sync.ts:141`: before each round, `getSession()` and require `session.user.id === u && !session.user.is_anonymous`. Add `onAuthStateChange` in `mobile/lib/supabase.ts` to stop sync and reset auth on SIGNED_OUT or a user change. At line 146, add `.select('id')` and clear only the ids that came back.
4. `mobile/lib/llm.ts:88`: if `getSession()` returns `error`, throw an `LlmError` instead of falling through to `signInAnonymously()`.
5. `mobile/lib/auth.ts:372-375`: check the `getSession` error and the `invoke` `{error}`. Retry, or tell the user, before wiping and signing out. Replace the dead `.catch(() => {})`.
6. `mobile/lib/auth.ts:301`: check `{error}` from `signOut()`, and on failure fall back to `signOut({ scope: 'local' })` before clearing app state.
7. `supabase/functions/daftar-tester/index.ts:125/130/173`: destructure and check `error`. Return 500 on the select, and do not `ok++` when the update fails.

### Preventive
1. Add the rule below to CI (semgrep). It comes from the level-1 "destructure without error" and "bare await" patterns, which found the most variants.
2. Add a project lint convention: `.catch()` is not allowed on supabase-js promises, and every supabase result must be destructured with `error`.
3. Note that the RLS "0 rows, no error" class (#3, #13) cannot be found by grep. Any mutation that drives a queue or deletion decision should use `.select()` or `count: 'exact'`.

```yaml
rules:
  - id: supabase-result-error-ignored
    languages: [typescript, javascript]
    severity: WARNING
    message: >
      supabase-js returns failures in {error} and does not throw. Destructure and check
      `error` before acting on the result.
    pattern-either:
      - patterns:
          - pattern-either:
              - pattern: 'const { data } = await $C.$...M(...)'
              - pattern: 'const { count } = await $C.$...M(...)'
              - pattern: 'const { data: $D } = await $C.$...M(...)'
          - metavariable-regex:
              metavariable: $C
              regex: ^(supabase|admin)$
      - pattern: 'await $C.from(...).$OP(...);'
      - pattern: 'await $C.functions.invoke(...).catch(...)'
      - pattern: 'await $C.auth.$M(...).catch(...)'
      - pattern: 'await $C.storage.from(...).$M(...).catch(...)'
```
