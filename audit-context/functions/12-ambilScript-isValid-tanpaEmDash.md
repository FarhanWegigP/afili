# `tanpaEmDash` / `ambilScript` / `isValid`: model-JSON shaping helpers

- Client copy: `mobile/lib/prompt.ts`. `tanpaEmDash` is at L368-L377, `ambilScript` at L379-L389, `WAJIB` at L391, `isValid` at L394-L396.
- Server copy: `supabase/functions/_shared/ai/prompt.ts`. The same text is shifted by one line: `tanpaEmDash` at L369-L378, `ambilScript` at L380-L390, `WAJIB` at L392, `isValid` at L395-L397. The bodies are textually identical in the ranges read. Nothing found enforces that the two copies stay identical; the header comment at L1-L4 only asks for that by convention. A `sync-prompt` npm script is named in system context, but this analysis did not inspect it.
- `Draft` type: `mobile/lib/prompt.ts` L146-L160. Required fields are `premis`, `hook`, `body`, `reveal` and `cta`. Optional fields are `sasaran`, `visual`, `caption` and `hashtag?: string[]`.

## 1. Purpose

These helpers turn untrusted JSON from the model into one `Partial<Draft>`.
- `tanpaEmDash` replaces U+2014 EM DASH and the whitespace around it with `", "` in every string value, recursing through arrays and objects.
- `ambilScript` parses the JSON, runs `tanpaEmDash`, and picks a single script object out of whatever wrapper the model used.
- `isValid` is a structural gate. Each of the five `WAJIB` fields has to stringify to something non-blank.

None of the three checks types. The TypeScript casts (`as T`, `as Partial<Draft>`, `s is Draft`) are compile-time only.

## 2. Callers

| Caller | Line | What reaches it |
|---|---|---|
| server `periksaJawaban` | `supabase/functions/_shared/ai/permintaanAI.ts` L219 | `JSON.stringify(data)`, where `data = JSON.parse(isi)` (L211) and `isi` is the raw model text. The call sits inside a try at L218-L222. |
| server `periksaJawaban` → `isValid` | permintaanAI.ts L236 | `bersih`, which is rebuilt from `d` with type-checked strings (L223-L235) |
| client mirror `periksaJawaban` | `mobile/lib/permintaanAI.ts` L218, L235 | the same as the server path. Used on the lab path (`mobile/lib/llm.ts` L250 when `LAB.keys.length`) |
| client `callOnce` | `mobile/lib/llm.ts` L283-L284 | `JSON.stringify(await callJson(...))`. `callJson` → `sekaliJalan` (L244-L257) returns `JSON.parse(isi)`, where `isi` is either the server `content` string (`lewatServer` L137) or the output of the local `periksaJawaban` (L250). There is no try around `ambilScript` at L284. |
| client `generateScripts` → `isValid` | llm.ts L412 | the result of `callOnce` |
| `ambilV3` → `tanpaEmDash` | `mobile/lib/promptV3.ts` L160 | the raw v3 model JSON (lab-only path, see llm.ts L246-L248) |
| selftest | `mobile/lib/selftest.ts` L231-L238, L776-L788 | fixed literals |

## 3. `tanpaEmDash` (L368-L377)

### Control flow
1. **String** (L369-L370): `v.replace(/\s*—\s*/g, ', ')`. Only the U+2014 code point is matched. U+2013 EN DASH, U+2015, `--` and other dash-like code points are left alone. The selftest at L781 confirms an ASCII hyphen with spaces is left alone. Leading or trailing whitespace next to the dash is consumed, so `"a  —  b"` becomes `"a, b"` (selftest L779). A dash at the end gives a trailing `", "`. Each replacement turns 1 char into 2, plus whatever whitespace was absorbed, so a string can get longer.
2. **Array** (L371-L372): `v.map(tanpaEmDash)`. This creates a new array with each element recursed. Holes cannot occur because the input comes from `JSON.parse`.
3. **Object, non-null** (L373-L376): `Object.fromEntries(Object.entries(v).map(([k,x]) => [k, tanpaEmDash(x)]))`. Keys are not transformed, so an em dash in a key survives. Only own enumerable string keys are kept. `Object.fromEntries` uses CreateDataProperty, so a key named `"__proto__"` becomes an own data property and does not change the prototype. `JSON.parse` already does the same.
4. **Anything else** (L377): returned unchanged. This covers `null`, numbers, booleans and `undefined`.

### Structural facts
- Recursion depth equals the nesting depth of the input. No depth bound exists (L372, L375). Excessive nesting ends in a `RangeError` from stack exhaustion, which propagates to the caller. On the server, the `ambilScript` call is inside a try (permintaanAI.ts L218-L222). On the client at llm.ts L284, `callOnce` has no local try.
- The regex `\s*—\s*` is unanchored and global. On a long run of whitespace that contains no `—`, each start position in the run rescans the leading `\s*` before failing, so the work grows quadratically with the length of that run. The input size depends on the model's output cap (`OPENAI.maxTokens`, see analysis 01) on the server path. It depends on the server's 2000-char-per-field slice (permintaanAI.ts L197, L223) when the client reprocesses server output.
- The function always returns a fresh structure for arrays and objects and never mutates its input (L372, L374-L376).
- Comment L359-L363 claims that no em dash can reach the screen. That holds only for paths that call it. In `ambilV3`, `promptV3.ts` L164-L165 falls back to the **unsanitized** `raw` when `raw` is a bare array, because `o.variasi` is read from the sanitized `o`, but the array branch returns `raw`. Analysis of `teks()` in promptV3 is out of scope here.

## 4. `ambilScript` (L379-L389)

### Control flow
1. L380: `JSON.parse(teks)`. A parse error throws `SyntaxError` and is not caught locally. The result goes through `tanpaEmDash`.
2. L381, **top-level array**: returns `data[0] ?? {}`. `data[0]` can be any JSON value. `null` or an empty array (`undefined`) gives `{}`. A string, number, boolean, array or object is returned **as-is**, cast to `Partial<Draft>`.
3. L382-L386, **top-level non-null object**:
   - L383-L385 loops over `Object.values(data)` in insertion order. The **first** property whose value is a non-empty array with `typeof v[0] === 'object'` wins, and `v[0]` is returned. `typeof null === 'object'`, so `{"x":[null]}` returns `null`. A nested array also counts, so `{"x":[[...]]}` returns an array.
   - That precedence applies even when the top-level object is itself a complete script. Any array-of-objects property, at any position, replaces the top-level object.
   - L386: if no such property exists, the whole object is returned. Unknown keys stay attached.
4. L388: for a top-level string, number, boolean or `null`, it returns `{}`.

### Return-value shapes
`ambilScript` can return `{}`, any object (including one with unknown keys or non-string `hook` and others), an array, a primitive (string, number or boolean, from the L381 branch), or `null` (from the L384 branch). The declared type `Partial<Draft>` does not constrain this.

### Callee
- `JSON.parse`: a built-in (external, spec-defined). The caller depends on it to produce a tree of plain objects, arrays and primitives with no prototype mutation. It throws on malformed input.
- `tanpaEmDash`: internal, read above. The caller depends on it to preserve shape (array stays array, object stays object, `null` stays `null`) so that the L381-L388 dispatch sees the same structure the model emitted.

## 5. `isValid` (L391-L396)

- `WAJIB = ['hook','body','reveal','cta','premis']` (L391).
- L395: `WAJIB.every((f) => String(s[f] ?? '').trim() !== '')`.
  - `s[f]` is a property read on `s`. If `s` is `null` or `undefined`, it throws `TypeError`. A primitive `s` yields `undefined`, which makes the check false. An array `s` yields `undefined`, so false.
  - `String(...)` coerces any type. A number such as `0`, a boolean `false`, an object (giving `"[object Object]"`) and an array with content all pass. `null`/`undefined` become `''` and fail.
  - Only presence and non-blankness are checked. Type, length and content are not.
- The type predicate `s is Draft` (L394) tells TypeScript the fields are `string` after it returns true. Nothing at runtime establishes that.

## 6. Path-by-path consumer dependencies

### 6.1 Server (`periksaJawaban`, permintaanAI.ts L208-L237)
- `ambilScript` throwing (parse or RangeError) → `'{}'` (L220-L221).
- `ambilScript` returning `null` → `d.premis` at L225 throws a `TypeError` **outside** the L218-L222 try. Analysis 01 L127 records that this propagates into the handler.
- Any other return → L223-L235 rebuild `bersih`. Only `typeof === 'string'` values survive, each sliced to 2000. `hashtag` becomes at most 10 string entries of at most 60 chars each. Non-string `WAJIB` values become `undefined`, so `isValid(bersih)` at L236 is reached with real strings or `undefined`. The `String()` coercion weakness in `isValid` therefore has no effect on this path, because the type filtering happens in L223 before the call, not in `isValid`.
- Slicing at L223 happens **after** `tanpaEmDash`, so the expansion from `—` to `", "` cannot push a field past 2000.

### 6.2 Client normal path (`callOnce`, llm.ts L283-L284 → `isValid` L412)
- The input is the server's `content` (`lewatServer` L137), which according to 6.1 is `'{}'` or a `bersih` object with string fields and a string-array `hashtag`. Re-running `ambilScript` on it: the L383-L385 loop finds no array-of-objects (`hashtag` holds strings), so L386 returns the object.
- The client trusts that the server's `content` has that shape. Only `typeof body.content === 'string'` is checked (L137), and nothing on the client re-establishes the types. If `content` were something else (another server version, a proxy), `ambilScript` could return `null`/a primitive. Then `isValid(null)` at L412 throws `TypeError`, and a non-string field that passes `String()` coercion goes on into `kataRobot` (L416, which `String()`s again) and into `{...draft}` (L423-L428).
- `ambilScript` exceptions at L284 propagate out of `callOnce` into the retry loop at L409-L415. That loop has no try, so the exception escapes `satu`. Whether `generateScripts` catches it further down was not inspected (beyond L429).

### 6.3 Client lab path (llm.ts L250)
- The mobile `periksaJawaban` mirror (`mobile/lib/permintaanAI.ts` L218-L235) runs locally on the raw model output, so the same 6.1 facts apply. That includes the `null` → `TypeError` at the mirror's `d.premis` line, which surfaces inside `sekaliJalan` before its try at L252.

## 7. Invariants (what holds)
- `tanpaEmDash` preserves the JSON shape and the key set and changes only string values (L369-L377).
- After `tanpaEmDash`, no string value in the tree contains U+2014. Keys can still contain it (L375 maps values only).
- `isValid` returns true only when all five `WAJIB` fields are non-null/undefined and non-blank after `String()` (L395).
- On the server, every field emitted after `isValid` is a string of at most 2000 chars, because of permintaanAI.ts L223. That guarantee comes from the caller, not from these helpers.

## 8. Assumptions
| Assumption | Established by |
|---|---|
| Input nesting depth fits in the JS stack | nothing found (no depth bound in L372/L375). The server catches the throw at permintaanAI.ts L220 and the client `callOnce` does not. |
| `ambilScript` returns a non-null object | nothing found. L381 can return a primitive and L384 can return `null`. |
| The `Draft` fields are strings after `isValid` returns true | nothing found in `isValid` (L395 coerces). On the server, permintaanAI.ts L223 establishes it. On the client, it relies on the server output. |
| The top-level script is the intended one when the model adds an array-of-objects property | nothing found. L383-L385 picks the first such property. |
| Server and client copies are identical | convention only (prompt.ts L1-L4). The `sync-prompt` script was not inspected. |
| The em-dash replacement covers every display path | holds for `ambilScript`. It does not hold for the `ambilV3` bare-array branch (promptV3.ts L164-L165 uses `raw`). |
