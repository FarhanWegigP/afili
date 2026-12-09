# Variant Analysis Report: Untrusted Data Crossing the Edge-Function Boundary

## Summary

| Field | Value |
|-------|-------|
| **Original Bug** | Variant class 3: untrusted or internal data crosses a trust boundary unsanitised (error echo, prototype-key lookup, user text in the LLM system role) |
| **Analysis Date** | 2026-12-09 |
| **Codebase** | /Users/wegig/afili (supabase/functions, mobile/lib, mobile/screens) |
| **Variants Found** | 19 confirmed (1 medium, 15 low, 3 informational); 85 ruled out |
| **Coverage** | 8/8 axes swept, 2 rounds. **The run stopped at the 2-round cap, so the sweep is not exhausted.** |

Many of the 19 confirmed entries are not separate bugs. They are the source, the sink, and the synced `mobile/lib` copy of five underlying defects:

1. Free-text `gaya` goes into the system role (F1, F6).
2. Upstream OpenAI error text is returned in the 502 body (F2, F3).
3. `KATEGORI_DEF[k] ?? default` resolves prototype keys (F4, F5, F7, F16, plus the dormant F18; F15 is the same pattern in the UI).
4. Client-sent `paham` is trusted as analysis output under "overrides all rules" framing (F8, F9, F10, F11).
5. A null element in model output crashes `periksaJawaban` (F12, F13, F14).

`mobile/lib/*.ts` is the source of truth. `npm run sync-prompt` copies it into `supabase/functions/_shared/ai/`, and `npm test` runs `sync-prompt --cek`. Fixes must be made in `mobile/lib` and then synced.

## Original Vulnerability

**Root Cause:** Data crossing the edge-function boundary is used without boundary sanitisation:
- (a) Upstream or internal error text reaches a client-visible response or a DB column.
- (b) Attacker-controlled strings, from the request or from LLM output, index a plain-object `Record` with `MAP[k] ?? default`, so inherited keys (`constructor`, `__proto__`, `toString`) resolve and bypass `??`.
- (c) Free-text user input reaches the LLM `system` role or server logs without an allowlist.

**Location:** `supabase/functions/llm/index.ts:179` in the `Deno.serve` handler. Seed sites are also at `supabase/functions/_shared/ai/prompt.ts:211` (`kategoriDef`) and `:233` (`buildMessages`).

```ts
// llm/index.ts:171-179
// Pesan OpenAI ikut dibawa (tanpa kuncinya) biar error bisa dilacak.
let sebab = '';
try {
  sebab = JSON.parse(teks)?.error?.message ?? '';
} catch {
  sebab = teks.slice(0, 200);
}
console.error('openai', res.status, sebab);
return json({ error: 'openai', status: res.status, sebab }, 502);

// _shared/ai/prompt.ts:210-211
export const kategoriDef = (k: string) =>
  KATEGORI_DEF[k] ?? 'Fokus ke masalah nyata yang diselesaikan produk ini buat pemakainya.';

// _shared/ai/prompt.ts:233 (inside `const system = ...`)
  `## GAYA BAHASA YANG DIPILIH: ${gaya}\n${tone}`;
```

## Search Methodology

The baseline exact pattern matched 10 locations. TP and FP below count triaged candidates that came from each step. Calibration rows only re-found the known seeds.

| Version | Axis | Pattern (abbrev.) | Tool | Matches | TP | FP |
|---------|------|-------------------|------|---------|----|----|
| v0 | all | exact seed regex (`return json({ error: 'openai' ... sebab }, 502)` \| `KATEGORI_DEF[k] ??` \| `## GAYA ... ${gaya}`) | ripgrep | 1-3 per axis | seeds | 0 |
| v1 | A1 error echo | `json\(\|new Response\(` | grep | 40 | 1 (llm:179) | 39 (constant codes, counters) |
| v2 | A1 | `catch\|message\|String\(e\|sebab\|catatan\|res\.text\|console\.` | grep | 30 | 2 (llm:176, daftar-tester:133) | rest |
| v3 | A1 | unguarded throws in `_shared/ai` reaching the runtime 500 | manual | 3-6 | 1 (llm:162) | 2 (llm:129, llm:160, generic 500 with no text) |
| v1 | A2 persisted/logged | `catatan: String\(e\)` | ripgrep | 2 | 1 | 1 (public path, same column) |
| v2 | A2 | `console\.(error\|warn\|log)\(.*(\.message\|sebab\|String\()` + Sentry etc. | ripgrep | 4-80 | 0 | all (operator-only logs, lab scripts, device console) |
| v2 | A2 | `raise (notice\|exception)\|sqlerrm` | ripgrep | 0 | 0 | 0 (**failed pattern**: no SQL-side error persistence) |
| v1 | A3 prototype lookup | `KATEGORI_DEF\[\|kategoriDef\(` | ripgrep | 5 | 5 (server 211/282, mobile 210/281, promptV3:101) | 0 |
| v2 | A3 | `Record<string\|\[k\]\|Object\.(entries\|values)\|\]\s*\?\?` | ripgrep | 19-30 | 0 | all (fixed keys, enum keys, typeof-guarded) |
| v3 | A3 | `[A-Za-z_]{3,}\[ident\]` over UI | grep | 40 | 1 (CalendarScreen:124) | 39 |
| v1 | A4 membership | `premisKolam\(\|loadToneCard\(\|kataRobotSah\(\|CTA_GAYA\[` | grep | 9-24 | 1 (permintaanAI:123 gate) | rest (allowlist works, or duplicate) |
| v2 | A4 | `\.includes\(\|startsWith\|toLowerCase\(\)\|\.has\(\|\.test\(` | grep | 13-35 | 0 | all |
| v1 | A5 system role | `role: 'system'\|const system =` | grep | 6 | 3 (prompt 233/mobile 232, promptV3:100) | 3 (static analyze prompt) |
| v3 | A5 | taint of each `bacaPermintaan` field to the role it lands in | manual | 5 | 1 (grounding framing, analyze:194) | 4 (user role: notes, sebelumnya) |
| v1-v3 | A6 client-trusted model output | `o\.paham\|rapikanPaham\(\|groundingBlock\(\|sebelumnya` + round-trip trace | ripgrep + manual | 36 | 4 (analyze:194, prompt:295, permintaanAI:215, mobile permintaanAI:159) | ~8 |
| v1-v3 | A7/A8 model output shape | `typeof v\[0\] === 'object'`, `d\.premis` outside try | grep + node repro | 9 | 3 (prompt:385, permintaanAI:225, llm:162) | rest (downstream allowlist) |

**Most productive pattern:** v1 of A3 (`KATEGORI_DEF\[|kategoriDef\(`) with 5/5 TP, then the A6 manual round-trip trace.
**Noisiest:** generic `Record<string`/`console.*` sweeps. Almost every hit used fixed keys or operator-only sinks.

## Findings

### Variant #1: `gaya` accepted with a length check only, then placed in the system role (source gate)

| Severity | Confidence | Status |
|----------|------------|--------|
| Medium | High | Confirmed (input side of the seed at prompt.ts:233) |

**Location:** `supabase/functions/_shared/ai/permintaanAI.ts:123`

```ts
const gaya = teks(o.gaya, BATAS_ISIAN.gaya, true);
if (gaya == null) return null;
```

**Analysis:** `teks()` checks the type, trims, rejects an empty value, and caps it at 40 characters. Nothing checks `gaya` against the TONE_CARDS headings. Compare `premis` (line 132, exact match against the pool) and `cta` (line 135, integer bounds). `susunPesan` passes `p.gaya` to `buildMessages`, which interpolates it after a markdown heading in the `system` string. Newlines survive, because `teks()` only trims the ends, so `x\n## ATURAN BARU: ...` can pose as an operator section. This is the place to fix it: add an allowlist against the tone-card names.

**Exploitability:**
- [x] Reachable from external input (any bearer, including anonymous sign-in, through `llm`, `tugas: 'script'`)
- [x] User-controlled data (up to 40 characters)
- [x] No sanitization (no allowlist, no newline or `#` stripping)
- Limited by the 40-character budget and by `periksaJawaban` keeping only script fields.

---

### Variant #2: OpenAI `error.message` returned in the 502 body

| Severity | Confidence | Status |
|----------|------------|--------|
| Low | High | Confirmed (seed instance) |

**Location:** `supabase/functions/llm/index.ts:179`

```ts
return json({ error: 'openai', status: res.status, sebab }, 502);
```

**Analysis:** For any non-429 upstream failure, `sebab` holds `error.message` from OpenAI (line 174) and is returned verbatim. The only gate is `auth.getUser`, which anonymous sessions pass. The mobile app never shows `sebab` (`lewatServer` only `console.warn`s it), so the field has no product use. Examples of what leaks: an invalid-key 401 includes the masked key with its last 4 characters (`sk-proj-****abcd`), and model or org access errors name the model or org.

**Exploitability:**
- [x] Reachable from external input (any bearer, anonymous included)
- [ ] User-controlled data (the caller cannot easily force a specific upstream error; leaks happen when operator-side conditions fail)
- [x] No sanitization (no opaque error code at the boundary)

---

### Variant #3: Raw upstream body (first 200 characters) returned when it is not JSON

| Severity | Confidence | Status |
|----------|------------|--------|
| Low | High | Confirmed (same sink as #2) |

**Location:** `supabase/functions/llm/index.ts:176`

```ts
} catch {
  sebab = teks.slice(0, 200);
}
```

**Analysis:** An HTML or plain-text error page from a gateway, a CDN, or a custom `OPENAI_BASE_URL` proxy goes into `sebab` and is returned at line 179. It leaks infrastructure banners and gateway HTML. The same fix as #2 covers it.

**Exploitability:**
- [x] Reachable from external input
- [ ] User-controlled data (depends on upstream infrastructure)
- [x] No sanitization

---

### Variant #4: `KATEGORI_DEF[k] ??` resolves prototype keys (server copy)

| Severity | Confidence | Status |
|----------|------------|--------|
| Low | High | Confirmed (seed instance) |

**Location:** `supabase/functions/_shared/ai/prompt.ts:211`

```ts
export const kategoriDef = (k: string) =>
  KATEGORI_DEF[k] ?? 'Fokus ke masalah nyata yang diselesaikan produk ini buat pemakainya.';
```

**Analysis:** `KATEGORI_DEF` is a plain object literal, and `kategori` is checked only by `teks()` (40 characters). The premis gate does not stop prototype keys: `premisKolam` always includes the `'umum'` premises (`p[0] === 'umum' || tag.includes(p[0])`), so `kategori: 'constructor'` with any umum premis passes. `kategoriDef('constructor')` returns `Object`, which is interpolated as `function Object() { [native code] }`. `'__proto__'` gives `[object Object]`. Nothing crashes, but the prompt is degraded.

**Exploitability:**
- [x] Reachable from external input (`tugas: 'script'`, any bearer)
- [x] User-controlled data
- [x] No sanitization (no `Object.hasOwn`, `Map`, or allowlist)

---

### Variant #5: `KATEGORI_DEF[k] ??` in the sync source

| Severity | Confidence | Status |
|----------|------------|--------|
| Low | High | Confirmed (fix location for #4) |

**Location:** `mobile/lib/prompt.ts:210`

```ts
export const kategoriDef = (k: string) =>
  KATEGORI_DEF[k] ?? 'Fokus ke masalah nyata yang diselesaikan produk ini buat pemakainya.';
```

**Analysis:** This is the source of the server file. A fix applied only on the server would be overwritten by the next sync, or would fail `sync-prompt --cek`. On the client side the exposure is self-only.

**Exploitability:**
- [x] Reachable from external input (through the synced server copy)
- [x] User-controlled data
- [x] No sanitization

---

### Variant #6: `gaya` in the system role (sync source)

| Severity | Confidence | Status |
|----------|------------|--------|
| Low | High | Confirmed (fix location for the seed at prompt.ts:233) |

**Location:** `mobile/lib/prompt.ts:232`

```ts
    `## GAYA BAHASA YANG DIPILIH: ${gaya}\n${tone}`;
```

**Analysis:** This is the same code as the server's line 233, in the file the fix has to go into. `loadToneCard` returns `''` for an unknown gaya and never rejects it.

**Exploitability:**
- [x] Reachable from external input (through the synced server copy)
- [x] User-controlled data (40 characters)
- [x] No sanitization

---

### Variant #7: Prototype-key output of `kategoriDef` interpolated into the user prompt

| Severity | Confidence | Status |
|----------|------------|--------|
| Low | High | Confirmed (sink of #4) |

**Location:** `supabase/functions/_shared/ai/prompt.ts:282`

```ts
KATEGORI : ${kategori || '-'} | ${kategoriDef(kategori)}
```

**Analysis:** This is where the inherited value from #4 is stringified into the prompt. It is in the user role, and `kategori` is already free text there, so the impact is a degraded prompt with no privilege gain.

**Exploitability:**
- [x] Reachable from external input (`kategori: 'constructor'` plus an umum premis)
- [x] User-controlled data
- [x] No sanitization

---

### Variant #8: Client-sent `paham` placed in grounding text that claims to override every rule

| Severity | Confidence | Status |
|----------|------------|--------|
| Low | Medium | Confirmed |

**Location:** `supabase/functions/_shared/ai/analyze.ts:194`

```ts
YANG KITA NGGAK TAU - HARAM DISEBUT:
${
  p.atribut_tidak_diketahui.length
    ? p.atribut_tidak_diketahui.map((x) => `- ${x}`).join('\n')
    : '- (nggak ada)'
}

ATURAN GROUNDING - INI NGALAHIN SEMUA ATURAN LAIN DI ATAS:
...
4. Produk di script ini adalah: ${p.jenis_produk || 'produk di atas'}.
```

**Analysis:** `paham` comes from the request body (`permintaanAI.ts:160`). `rapikanPaham`/`parsePaham` only check types and truncate (300 characters per string, 15 entries per list). `jenis_produk`, `sub_kategori`, the attribute values and `atribut_tidak_diketahui` are pasted into operator-written text headed "this beats every other rule above". The block is in the user role, so the gain over `notes`/`produk` is authority framing and length (about 25 fields x 300 characters), not a role change.

**Exploitability:**
- [x] Reachable from external input (hand-crafted `paham` on `tugas: 'script'`)
- [x] User-controlled data
- [x] No sanitization (no provenance, no delimiting)

---

### Variant #9: Grounding and `sebelumnya` inserted into the user prompt without delimiters

| Severity | Confidence | Status |
|----------|------------|--------|
| Low | Medium | Confirmed |

**Location:** `supabase/functions/_shared/ai/prompt.ts:295`

```ts
${grounding ?? ''}${notesBlok}${hindari}
```

**Analysis:** The forged `paham` from #8 and the `sebelumnya` text get "fact" standing in the prompt. `sebelumnya` is wrapped in double quotes that the attacker can break out of. Per-field caps exist but there is no total-size cap, so `paham` adds roughly 10k characters of prompt compared with the 1000-character `notes` limit. Anonymous sessions can use this to raise OpenAI cost per call.

**Exploitability:**
- [x] Reachable from external input
- [x] User-controlled data
- [x] No sanitization (no total cap, no quoting)

---

### Variant #10: Analysis output returned unsigned, then accepted back as trusted input

| Severity | Confidence | Status |
|----------|------------|--------|
| Low | High | Confirmed (design gap behind #8 and #9) |

**Location:** `supabase/functions/_shared/ai/permintaanAI.ts:215`

```ts
if (p.tugas === 'analisis') return JSON.stringify(rapikanPaham(data, p.kategori));
```

**Analysis:** The analysis result goes to the client with no HMAC, id, or server-side cache. Line 160 later accepts `paham` from the client, so the server cannot tell model output from attacker input. `rapikanPaham` blocks type and prototype confusion, but it does nothing about where the data came from.

**Exploitability:**
- [x] Reachable from external input (skip the analysis step and send any `paham`)
- [x] User-controlled data
- [x] No sanitization (no integrity binding)

---

### Variant #11: Unbound `paham` trust in the sync source

| Severity | Confidence | Status |
|----------|------------|--------|
| Low | High | Confirmed (fix location for #10) |

**Location:** `mobile/lib/permintaanAI.ts:159`

```ts
const paham = o.paham == null ? undefined : rapikanPaham(o.paham, kategori);
```

**Analysis:** The candidate cited line 159, which is a blank line; the statement shown is on line 160. Apart from import extensions this file is identical to the server copy. It is listed as the place the fix must go, not as an extra instance.

**Exploitability:**
- [x] Reachable from external input (after sync, server-side)
- [x] User-controlled data
- [x] No sanitization

---

### Variant #12: `ambilScript` returns `null` for `{"x":[null]}`

| Severity | Confidence | Status |
|----------|------------|--------|
| Low | High | Confirmed (reproduced in node) |

**Location:** `supabase/functions/_shared/ai/prompt.ts:385`

```ts
if (Array.isArray(v) && v.length && typeof v[0] === 'object') return v[0] as Partial<Draft>;
```

**Analysis:** `typeof null === 'object'`, so a model reply whose first wrapper element is `null` returns `null` without throwing. The array branch (`data[0] ?? {}`) is safe. Fix: `v[0] && typeof v[0] === 'object' && !Array.isArray(v[0])`.

**Exploitability:**
- [x] Reachable from external input (indirectly, by prompt-injecting the model through `produk`/`notes`)
- [ ] User-controlled data (only through model behaviour)
- [x] No sanitization (no null check)

---

### Variant #13: `d.premis` dereferenced outside the try

| Severity | Confidence | Status |
|----------|------------|--------|
| Low | High | Confirmed |

**Location:** `supabase/functions/_shared/ai/permintaanAI.ts:225`

```ts
let d: Partial<Draft>;
try {
  d = ambilScript(JSON.stringify(data));
} catch {
  return '{}';
}
const s = (v: unknown) => (typeof v === 'string' ? v.slice(0, MAKS_FIELD) : undefined);
const bersih: Partial<Draft> = {
  premis: s(d.premis),
```

**Analysis:** The catch covers only throws. A `null` from #12 causes `TypeError: Cannot read properties of null (reading 'premis')`, which breaks the promise that `periksaJawaban` returns the opaque `'{}'`. Fix: `if (!d || typeof d !== 'object') return '{}';`.

**Exploitability:**
- [x] Reachable from external input (same path as #12)
- [ ] User-controlled data (indirect)
- [x] No sanitization

---

### Variant #14: Uncaught `periksaJawaban` error leaves the handler and the client gets an uncontrolled 500

| Severity | Confidence | Status |
|----------|------------|--------|
| Low | Medium | Confirmed (robustness and error contract, no text leak) |

**Location:** `supabase/functions/llm/index.ts:162`

```ts
return json({ content: periksaJawaban(permintaan, isi) });
```

**Analysis:** There is no try/catch, so the TypeError from #13 leaves `Deno.serve`. The runtime answers with a generic 500 that has no CORS headers and no error code, after `pakai_ai` has already charged quota. The error text goes only to operator logs, so this is not disclosure. Fix: wrap the call and return `json({ error: 'format' }, 502)`.

**Exploitability:**
- [x] Reachable from external input (indirect prompt injection)
- [ ] User-controlled data
- [x] No sanitization (no handler-level catch)

---

### Variant #15: `WARNA_KATEGORI[k] ??` in the calendar UI resolves prototype keys

| Severity | Confidence | Status |
|----------|------------|--------|
| Low | Medium | Confirmed |

**Location:** `mobile/screens/CalendarScreen.tsx:124`

```ts
const warnaKategori = (k: string) => WARNA_KATEGORI[k] ?? WARNA_KATEGORI.Fashion;
```

**Analysis:** Users can type a custom kategori ("Lainnya" field, up to 40 characters), and it is saved on the synced script row. `'constructor'`, `'toString'` or `'__proto__'` return a function or `Object.prototype`, so `??` does not fall back. `warna.atas` becomes `undefined` and is passed as `colors={warna.atas}` at line 657, which can be expected to throw while rendering or to lose styling. Because the row syncs, the broken view can persist.

**Exploitability:**
- [ ] Reachable from external input (only the script owner's own input; no cross-user path found)
- [x] User-controlled data
- [x] No sanitization (no `Object.hasOwn`)

---

### Variant #16: `kategoriDef` prototype output in the user prompt (sync source)

| Severity | Confidence | Status |
|----------|------------|--------|
| Low | High | Confirmed (fix location for #7) |

**Location:** `mobile/lib/prompt.ts:281`

```ts
KATEGORI : ${kategori || '-'} | ${kategoriDef(kategori)}
```

**Analysis:** This is the canonical source of the server line 282. It is also used by `promptV3.ts:101` and labBench.

**Exploitability:**
- [x] Reachable from external input (through the synced server copy)
- [x] User-controlled data
- [x] No sanitization

---

### Variant #17: SMTP exception text persisted to `tester.catatan`

| Severity | Confidence | Status |
|----------|------------|--------|
| Informational | High | Confirmed (operator-only sink) |

**Location:** `supabase/functions/daftar-tester/index.ts:133`

```ts
} catch (e) {
  await admin.from('tester').update({ status: 'gagal', catatan: String(e).slice(0, 300) }).eq('id', r.id);
}
```

**Analysis:** This matches arm (a) for a DB column that can be read later. The same write exists on the public path at line 175. `0007_tester.sql` enables RLS with no policies and revokes all access from anon and authenticated, so only service_role can read the column. It becomes a real leak only if a read policy or a view is added later.

**Exploitability:**
- [ ] Reachable from external input (admin path gated by `TESTER_ADMIN_TOKEN`)
- [ ] User-controlled data
- [x] No sanitization (raw `String(e)`)

---

### Variant #18: Dormant V3 prompt passes `kategoriDef` output to the system role

| Severity | Confidence | Status |
|----------|------------|--------|
| Informational | High | Confirmed (not reachable today) |

**Location:** `mobile/lib/promptV3.ts:101`

```ts
Ikuti arahan KATEGORI: ${kategoriDef(kategori)}
```

**Analysis:** This is a second caller of the unguarded `kategoriDef`, and here the result goes into system-role content. `buildV3Messages` is reached only through `generateV3`, whose only caller is `labV3.ts` (fixed fixtures, `LAB.keys` required). The server rejects raw `messages`, so this cannot be reached from outside today.

**Exploitability:**
- [ ] Reachable from external input (lab only)
- [ ] User-controlled data (hardcoded fixtures)
- [x] No sanitization

---

### Variant #19: Dormant V3 prompt puts raw `gaya` in the system role and builds an unescaped RegExp from it

| Severity | Confidence | Status |
|----------|------------|--------|
| Informational | High | Confirmed (not reachable today) |

**Location:** `mobile/lib/promptV3.ts:100`

```ts
Ikuti GAYA: ${toneDef(gaya) || gaya}

// promptV3.ts:17
const m = new RegExp(`^## ${gaya}\\s*\\n([\\s\\S]*?)(?=^## |$)`, 'im').exec(TONE_CARDS);
```

**Analysis:** A gaya that does not match falls back to the raw text in the system role. A crafted gaya can select any tone block, and a malformed one such as `(` throws a SyntaxError. Today it is lab-only (`gaya: 'fun'`), and the file is not in the sync list. It becomes live if `generateV3` is wired to the UI picker or moved to the server.

**Exploitability:**
- [ ] Reachable from external input
- [ ] User-controlled data
- [x] No sanitization (no allowlist, no regex escaping)

---

## False Positive Patterns

| Pattern | Count | Reason |
|---------|-------|--------|
| Duplicate of a seed or a confirmed flow (source or extraction lines llm:164/174, prompt.ts:233, permintaanAI.ts:114, loadToneCard call sites prompt.ts:137/225, mobile prompt.ts 105/136/224, mobile permintaanAI.ts 113/131/167) | ~14 | Same source-to-sink flow as a confirmed finding, or the mobile sync source of an already-known server line. Fix at the sink or the sync source, not here. |
| Text stays in the user role that the same caller already writes (notes prompt.ts:264, sebelumnya prompt.ts:241 and permintaanAI.ts:143, groundingBlock analyze.ts:171/184/190/205, permintaanAI.ts:82/160/179, analyze.ts:123) | ~11 | Self-injection into the user role, equivalent to `notes`/`produk`. It is not elevated to system or logs and has no cross-user effect. Output is bounded by `periksaJawaban`. |
| Fixed-key reads with typeof guards (parsePaham analyze.ts:123/125, LABEL iteration analyze.ts:168, ambilV3, permintaanAI casts 113/141, Object.values/fromEntries in ambilScript/tanpaEmDash, mobile analyze.ts 124/168) | ~13 | No attacker-chosen key indexes a map. `str()`/`arr()`/`teks()` reject non-strings. `JSON.parse` and `Object.fromEntries` make `__proto__` an own property, not pollution. |
| Downstream allowlist sanitiser (`periksaJawaban` rebuilds fixed fields, `rapikanPaham` truncates; llm.ts:284/424, caption.ts:16, prompt.ts:376/382/384, CreateScriptScreen:397, `keBaris` sync allowlist) | ~9 | Model output is reduced to typed, length-capped script fields before any consumer sees it. |
| Working exact allowlist (`kataRobotSah` prompt.ts:424 / permintaanAI.ts:156 / mobile prompt.ts:423, premis equality permintaanAI.ts:132, CTA_GAYA bounds, ASAL_BOLEH, POLA_EMAIL after String() coercion daftar-tester:143, setelan.ts TONE) | ~8 | Input is limited to a fixed vocabulary or regex. Case variants carry no attacker semantics. |
| Not a security gate by design (premisKolam prompt.ts:106, LONGGAR mobile prompt.ts:415, kataRobot prompt.ts:416, `cukup_untuk_script` analyze.ts:144, paham.kategori analyze.ts:127 / mobile 126) | ~6 | Free-text kategori is intentional ("Lainnya"). Advisory steering or values with no prompt, lookup, log or DB sink. |
| Operator-only log or DB sink (llm:178, hapus-akun:53, daftar-tester:175 catatan, sumber daftar-tester:159/162, admin counters daftar-tester:136) | ~6 | Supabase logs or a service_role-only table (RLS on, no policy, grants revoked). Values are upstream-authored or never interpreted. Not log forging. |
| Lab-only / Node-only path gated by `LAB.keys` + `DI_NODE` (mobile llm.ts:219/223/250, CreateScriptScreen:419, llm.ts:464, mobile permintaanAI.ts:214/224, promptV3.ts:104/160/165, tanpaEmDash depth prompt.ts:373) | ~11 | Not in the shipped bundle. The only reader is the developer who owns the OpenAI key. The app path maps errors to fixed strings. |
| Same-device client log, opaque UI message (mobile llm.ts:163/170, auth.ts:195/410, AkunScreen:201, CalendarScreen:262, VideoBox:62, RecordScreen:1059, App.tsx:353 `__DEV__`) | ~10 | The user sees a fixed message and the raw text stays in the same user's device console. No remote log collector (Sentry and similar) exists. |
| Uncaught throw gives a generic runtime 500 with no text (llm:129 unreachable, llm:156/160 `res.json()` on a trusted 2xx, daftar-tester:120 `null` body) | ~4 | The source is trusted upstream, or the failure is self-inflicted. The Deno default 500 does not echo the message. Robustness nit only. |

## Recommendations

### Immediate
1. **llm/index.ts:179 (#2, #3):** return `json({ error: 'openai', status: res.status }, 502)` and keep `sebab` only in `console.error`. The app never reads it.
2. **gaya (#1, #6):** in `mobile/lib/permintaanAI.ts`, allowlist `gaya` against the TONE_CARDS headings. Put a custom "Lainnya" tone in the user role as quoted data, or strip `\n` and `#`, instead of the system string. Then run `npm run sync-prompt`.
3. **kategoriDef (#4, #5, #7, #16):** in `mobile/lib/prompt.ts`, use `Object.hasOwn(KATEGORI_DEF, k) ? KATEGORI_DEF[k] : default`, or build the map with `Object.create(null)`/`Map`, then sync. Apply the same fix to `WARNA_KATEGORI` in `CalendarScreen.tsx:124` (#15).
4. **Null crash (#12-#14):** in `ambilScript` use `v[0] && typeof v[0] === 'object' && !Array.isArray(v[0])`. In `periksaJawaban` add `if (!d || typeof d !== 'object') return '{}'`. In `llm/index.ts:162`, wrap the call in try/catch and return `json({ error: 'format' }, 502)`.
5. **paham trust (#8-#11):** sign the analysis result with an HMAC over the canonical `paham` and verify it before using it as grounding, or keep it server-side keyed by an id. At minimum, add a total-size cap and delimit the user-derived lists as quoted data outside the "INI NGALAHIN SEMUA ATURAN" frame.
6. **Hygiene:** store an opaque code in `tester.catatan` (#17) instead of `String(e)`. Before wiring V3 anywhere, add a gaya allowlist and escape the RegExp in `toneDef` (#18, #19).

### Preventive
1. **Continue the sweep:** it hit the 2-round cap with all 8 axes covered once. Rounds after the cap were not run, so it has not been confirmed that a further round would find nothing new.
2. Add the rules below to CI (`semgrep --config`) and run them over both `mobile/lib` and `supabase/functions`.

```yaml
rules:
  - id: plain-object-lookup-nullish-fallback
    languages: [typescript]
    severity: WARNING
    message: >
      Plain-object lookup with `??`/`||` fallback on a dynamic key. Inherited keys
      ('constructor', '__proto__', 'toString') bypass the fallback. Use Object.hasOwn or a Map.
    patterns:
      - pattern-either:
          - pattern: $MAP[$K] ?? $DEFAULT
          - pattern: $MAP[$K] || $DEFAULT
      - metavariable-regex:
          metavariable: $MAP
          regex: ^[A-Z][A-Z0-9_]+$
      - pattern-not-inside: Object.hasOwn($MAP, $K) ? ... : ...
  - id: upstream-error-in-json-response
    languages: [typescript]
    severity: ERROR
    message: Upstream or exception text returned to the client. Return an opaque error code and log the detail.
    pattern-either:
      - pattern: 'json({..., sebab: $X, ...}, ...)'
      - pattern: 'json({..., sebab, ...}, ...)'
      - pattern: 'json({..., message: $E.message, ...}, ...)'
      - pattern: 'json({..., error: String($E), ...}, ...)'
  - id: interpolation-in-system-prompt
    languages: [typescript]
    severity: WARNING
    message: Template interpolation in a system-role string. Only allowlisted or constant values may appear here.
    patterns:
      - pattern-inside: |
          const system = ...;
      - pattern: '`...${$V}...`'
      - metavariable-regex:
          metavariable: $V
          regex: ^(?!PLAYBOOK$|CONTOH_EMAS$|tone$).+
```
