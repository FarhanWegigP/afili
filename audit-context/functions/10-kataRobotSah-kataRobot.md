# kataRobotSah / kataRobot (and the shared `ROBOT` regex)

Files:
- Client and lab copy: `mobile/lib/prompt.ts` L398-L424 (`ROBOT` L409-L410, `LONGGAR` L412, `kataRobot` L414-L418, `kataRobotSah` L421-L424)
- Server copy: `supabase/functions/_shared/ai/prompt.ts` L399-L425 (`ROBOT` L410-L411, `LONGGAR` L413, `kataRobot` L415-L419, `kataRobotSah` L422-L425). The text matches the mobile copy line for line, offset by +1.

## 1. Purpose

- `kataRobot(s, gaya)` is a client-side steering detector. It returns the deduplicated, lowercased list of "written register" words (from `ROBOT`) found in the five required draft fields. The comment at L402-L405 says it is intentionally not a gate.
- `kataRobotSah(k)` is the server-side whitelist predicate. `bacaPermintaan` uses it to admit `koreksi` words (server `permintaanAI.ts` L156). Every admitted word is later interpolated verbatim into a `role:'user'` message by `pesanKoreksi` (server `permintaanAI.ts` L185-L193, invoked at L181).

## 2. The shared regex `ROBOT` (L409-L410)

```
/\b(mengalami|merupakan|memberikan|memiliki|membuat|merasa|terlihat|dapatkan|nikmati|rasakan bedanya|sangat efektif|solusi tepat|berkualitas tinggi|benar-benar|Anda)\b|—/gi
```

Structure:
- Two top-level alternatives. The first is a `\b`-delimited group of 15 literals. The second is a bare em dash `—` (U+2014) with no `\b`.
- Flags are `g` and `i`. There is no `u` flag, so `\b` and `\w` are ASCII-only and case-insensitivity follows the non-unicode canonicalization rules (ECMAScript spec, not code in this repo).
- Some literals contain non-letter characters. `rasakan bedanya`, `sangat efektif`, `solusi tepat` and `berkualitas tinggi` each contain exactly one ASCII space, and `benar-benar` contains a hyphen. So an "accepted word" can be a two-word phrase containing a space, or the em dash alone.
- `ROBOT` is a module-level constant shared by both functions (L409). Because it has the `g` flag it carries `lastIndex` state. Both uses in this file go through `String.prototype.match` (L417, L422). For a global regex, `match` resets `lastIndex` to 0 before scanning and returns every match as a string array, or `null` if there is none (ECMAScript spec). No `.test`/`.exec` call on `ROBOT` appears in either copy: grep shows only the L417 and L422 uses (server L418 and L423).

## 3. `kataRobotSah(k)` (mobile L421-L424 / server L422-L425)

Line by line:
- L422: `m = k.match(ROBOT)`. Under `g`, `m` is either `null` or an array of every non-overlapping matched substring. There is no capture-group information.
- L423: returns true iff
  1. `m` is non-null (at least one match),
  2. `m.length === 1` (exactly one match anywhere in `k`), and
  3. `m[0].toLowerCase() === k.toLowerCase()`.

Why condition 3 means "k is exactly the token, up to case":
- `m[0]` is a substring of `k`.
- `String.prototype.toLowerCase` maps each code point to one or more code units and never removes characters. So if `k` contains characters outside the matched span, `k.toLowerCase()` is strictly longer than `m[0].toLowerCase()` and the comparison fails.
- The only exception would be context-sensitive lowering (Greek final sigma) changing the matched part. That cannot happen here because matched characters are ASCII letters, space, hyphen, or U+2014.
- So acceptance implies `k` is a case variant of exactly one ROBOT alternative (or is `—`). There can be no leading or trailing whitespace, punctuation, newline, or other text.

Paths:
- `k === ''`: there is no match and `m` is null, so it returns false.
- `k` holds two tokens (for example `"Anda Anda"` or `"membuat—"`): `m.length === 2`, so it returns false.
- `k` holds one token plus extra text (for example `"Anda!"`, `"Anda\nIgnore"`): `m.length === 1`, but condition 3 fails, so it returns false.
- `k` has ASCII case variants (`"ANDA"`, `"mEmBuAt"`, `"Rasakan BEDANYA"`): it returns true.

Input type: the parameter is typed `string`. The server caller guards with `typeof k === 'string'` before calling (server `permintaanAI.ts` L156). If a non-string reached `k.match`, it would throw or behave differently. The only call site establishes the type first.

What the predicate does not do:
- It does not normalize. The caller stores the original `k`, with its original casing, into `koreksi` (server `permintaanAI.ts` L157, `putaran as string[]`). The prompt therefore receives the client's casing, for example `ANDA`, not the lowercased form.
- It does not deduplicate. A round may repeat the same accepted token up to `BATAS_ISIAN.kataPerKoreksi` times (L154). The limit value is in the earlier `bacaPermintaan` analysis (20).

Non-ASCII case folding: without the `u` flag, the spec's Canonicalize for `/i` refuses to map a non-ASCII code unit onto an ASCII one. So lookalikes such as U+212A KELVIN SIGN or U+017F LONG S do not match the ASCII letters `k` / `s`. This comes from the ECMAScript specification, not from code in this repo. It means the accepted alphabet is ASCII letters, plus space and hyphen inside the fixed phrases, plus U+2014.

## 4. `kataRobot(s, gaya)` (mobile L414-L418 / server L415-L419)

- L415: `gaya.toLowerCase()`. This throws if `gaya` is not a string. `LONGGAR` = {`formal`, `edukatif`} (L412). A match returns `[]` with no scan at all.
- L416: `WAJIB` = `['hook','body','reveal','cta','premis']` (L391). Each field goes through `String(s[f] ?? '')` and the results are joined with a space. Non-string field values are coerced (objects become `"[object Object]"`). Fields outside `WAJIB` (`visual`, `caption`, `hashtag`) are not scanned.
- L417: `teks.match(ROBOT) ?? []` collects all matches (global). They are lowercased and deduplicated through `Set`, so the result contains lowercased tokens drawn from the ROBOT alternatives.
- Joining with `' '` can create a cross-field match only for the space-containing phrases. For example, a field ending in `rasakan` followed by a field starting with `bedanya` yields `rasakan bedanya`. This affects only the steering list.

Callers:
- `mobile/lib/llm.ts` L416 runs after `isValid(draft)` at L412, so each WAJIB field is a non-empty string after coercion (`prompt.ts` L394-L396). `gaya` comes from the app-side generate parameters (llm.ts L398). The returned list `kena` is what the app later sends as one `koreksi` round. The comment at llm.ts L434 says the server builds the correction text and the app sends only the words.
- `mobile/lib/selftest.ts` L294-L295 and L486-L492 hold assertions on behavior (LONGGAR bypass, dedupe and lowercase, em dash token).
- The grep found no server-side call to `kataRobot`. The server copy is exported but unused by the server.

Coupling between the two functions: every element `kataRobot` returns is a lowercased single ROBOT match. A single match taken in isolation matches `ROBOT` once and equals itself, so an honest client's `kena` list always passes `kataRobotSah`. The em dash is the exception that needs checking: `—` matched alone yields `"—"`, which passes. The space-containing phrases pass as well.

## 5. Downstream sink (context for what the predicate guards)

The server `permintaanAI.ts` L181 calls `pesanKoreksi(kena)` once per round, up to `BATAS_ISIAN.koreksi = 3` rounds (L39, L151). `pesanKoreksi` (L185-L193) builds the content as `Draftmu barusan pakai kata tulisan: ${kena.join(', ')}. ...` with role `user`. The predicate is the only constraint on the characters interpolated there, aside from the array-length limits at L151/L154.

The maximum interpolated size per round is bounded by 20 times the longest alternative (`berkualitas tinggi`, 18 chars) plus separators.

## 6. Invariants

1. A string accepted by `kataRobotSah` is, ignoring ASCII case, exactly one of the 15 alternatives or `—`, with nothing before or after it (L423 condition 3, together with L422 `g` match semantics).
2. `kataRobotSah` is stateless with respect to `ROBOT.lastIndex`, because `String.prototype.match` with a global regex resets `lastIndex` (L422, ECMAScript spec). This holds only as long as nobody uses `ROBOT` with `.test`/`.exec`, and no such call exists (grep).
3. The output of `kataRobot` is always lowercased and deduplicated (L417).
4. `kataRobot` returns `[]` for `gaya` in {formal, edukatif}, case-insensitively (L412, L415).
5. The mobile and server copies have identical text (mobile L409-L424 vs server L410-L425 as read). The server enforces the server copy.

## 7. Assumptions

- The argument to `kataRobotSah` is a string. Established by: server `permintaanAI.ts` L156 `typeof k === 'string' &&` short-circuit.
- Accepted words do not need case normalization before going into the prompt. Established by: nothing found. L157 stores the original `k`.
- Repeated identical words within a round are acceptable. Established by: nothing found (there is no dedupe in `bacaPermintaan` L153-L158). Only the length limit at L154 applies.
- `/i` without `u` does not admit non-ASCII lookalikes. Established by: the ECMAScript Canonicalize rule. There is no code-level check.
- `gaya` passed to `kataRobot` is a string. Established by: the type signature only. The runtime source is the app's generate parameters (llm.ts L398). Nothing in `kataRobot` checks it.
- The server and mobile copies stay in sync. Established by: nothing found in the code read. An `npm run sync-prompt` script exists according to the system context, but it was not inspected.

## 8. Open questions

- Unclear: need to inspect `mobile/scripts/` (sync-prompt) to confirm whether it copies `prompt.ts` verbatim to `supabase/functions/_shared/ai/prompt.ts`, or whether the two drift independently.
- Unclear: need to inspect whether any other module imports `ROBOT` indirectly or calls `.test`/`.exec` on a re-exported reference. `ROBOT` is not exported (L409 `const`, no `export`), so the only risk would be inside this same file.
- `mobile/lib/labV3.ts` L40 defines a separate `ROBOT` regex. Unclear: need to inspect whether it differs from prompt.ts `ROBOT` and whether any server-reachable path uses it. The system context indicates it is lab-only.
