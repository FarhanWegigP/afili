# 09 — rapikanPaham / parsePaham

Files:
- `mobile/lib/permintaanAI.ts` L78 (`potong`), L81-L105 (`rapikanPaham`), call sites L159, L214
- `mobile/lib/analyze.ts` L109-L116 (`str`), L118-L119 (`arr`), L122-L145 (`parsePaham`), consumer `groundingBlock` L165-L223
- Deployed copies: `supabase/functions/_shared/ai/permintaanAI.ts` L79, L82-L106, L160, L215 and `supabase/functions/_shared/ai/analyze.ts` L110-L146. Line 1 of the server permintaanAI.ts says it is a copy that `npm run sync-prompt` generates. I compared the bodies of `potong`, `rapikanPaham`, `str`, `arr` and `parsePaham`. Apart from the one-line offset from the header comment and the `.ts` import suffix, they are the same text.

## 1. Purpose

`parsePaham` takes an untyped value that should be the stage-1 "analysis" JSON and normalizes it into a `Paham` record (type at analyze.ts L27-L36). `rapikanPaham` calls `parsePaham` and then truncates the result: each string to `BATAS_ISIAN.paham` = 300 (L35, L78), and each list to `BATAS_ISIAN.pahamDaftar` = 15 entries (L36, L83).

There are two server-side inputs:
1. **Client-supplied `paham`** in a `tugas:'script'` request. `bacaPermintaan` L159 calls `rapikanPaham(o.paham, kategori)` when `o.paham` is not null or undefined. The result goes into `PermintaanScript.paham`, then `susunPesan` L178 passes it to `groundingBlock(p.paham)`, and that output is interpolated into the generator prompt.
2. **Model output** for `tugas:'analisis'`. `periksaJawaban` L214 calls `rapikanPaham(data, p.kategori)` on `JSON.parse(isi)` of the OpenAI reply, and the result is returned to the app as `content` (server `llm/index.ts` L162).

A third caller of plain `parsePaham`, without truncation, is `mobile/lib/llm.ts` L315, on the direct or lab path. `selftest.ts` also calls it (L440-L483).

## 2. Inputs and their provenance

| Input | Source | Prior checks |
|---|---|---|
| `raw` (L159) | `o.paham` from the request JSON, which the client controls completely | The whole body must be ≤ 32,000 chars (`llm/index.ts` L67, L124) and parse as JSON (L124). Nothing else checks it before L159. |
| `raw` (L214) | `JSON.parse(isi)`, where `isi` is the model's `choices[0].message.content` string (`llm/index.ts` L160-L161) | `typeof isi === 'string'` (L161). L209-L213 return early if JSON.parse fails. |
| `kategori` / `fallbackKategori` | `bacaPermintaan` L115 `teks(o.kategori, 40, true)` | The value is a string, is trimmed, is not empty, and is ≤ 40 chars (L71-L76, L117). Nothing restricts which characters it may contain. |

## 3. Block-by-block

### parsePaham (analyze.ts L122-L145)

- **L123** `const o = (raw ?? {}) as Record<string, unknown>`. `null`/`undefined` become `{}`. Any other value is kept as it is: a string, number, boolean, array or object. A TypeScript cast does nothing at runtime. A property read on a primitive does not throw. `"abc".kategori` is `undefined`, and so is `(5).kategori`. On every non-nullish JSON value, the property reads that follow cannot throw.
- **L124** `a = (o.atribut_diketahui ?? {})` follows the same pattern. A non-object `atribut_diketahui` gives `undefined` for every field. `selftest.ts` L474 covers the string case.
- **L126** `kategori`: `str(o.kategori)`, or `fallbackKategori.toLowerCase()` when that is null. This is the only call that needs `fallbackKategori` to be a string. Both server callers pass a validated string (L115/L117 for L159, and `p.kategori` from the same validated request for L214).
- **L127-L128, L142** `sub_kategori`, `jenis_produk` and `ringkasan` come from `str(...)`, or `''` when it returns null.
- **L130-L139** attributes: the line spreads `KOSONG` and then overwrites all eight keys. Seven are `str(...)` and `keunggulan` is `arr(...)`. Every key is overwritten, so the `KOSONG` spread has no effect on the output. The output object has exactly the eight keys of `Atribut`. Extra keys on the input are dropped.
- **L140-L141** `atribut_tidak_diketahui` and `asumsi` come from `arr(...)`.
- **L143** `cukup_untuk_script: o.cukup_untuk_script !== false`. Every value except the literal `false` gives `true`, including missing values, `0`, `"false"` and `null`.
- The output keeps none of the input's other keys. The model's `interpretasi_catatan` (see the example at L87) is therefore dropped as well.

### str (analyze.ts L109-L116)
- Non-strings become `null` (L110).
- The value is trimmed (L111). It becomes `null` if it is empty or matches `^(null|-|n\/a|tidak (di)?(sebut|ketahui)\w*)$`, case-insensitive (L114). This is a whole-string anchored match. A string that only contains one of these words is kept.
- **str does not limit length.** It does not check content either: newlines, control characters, markup and instruction-like text all pass through unchanged after the trim.

### arr (analyze.ts L118-L119)
- If the value is not an array, the result is `[]`. Otherwise `str` is mapped over every element, and the null and empty results are filtered out.
- **arr does not limit the number of elements.** The whole input array is processed. Truncation to 15 happens only later in `rapikanPaham`. Non-string elements are dropped silently, including nested arrays and objects.

### potong (permintaanAI.ts L78)
- `s.slice(0, 300)` counts UTF-16 code units, not code points or grapheme clusters. If the cut lands inside a surrogate pair, the string ends with a lone high surrogate. The input has already been trimmed by `str`, but a cut inside the string can leave trailing whitespace. Nothing trims the string again after the slice.

### rapikanPaham (permintaanAI.ts L81-L105)
- **L82** calls `parsePaham(raw, kategori)`.
- **L83** `daftar` returns `a.slice(0, 15).map(potong)`.
- **L85** `opsi` keeps `null` as `null` and passes strings through `potong`.
- **L86-L104** builds a new object literal that names every field, including all eight attribute keys. `cukup_untuk_script` is copied as the boolean from L143.
- Resulting bounds on the output:
  - Scalar strings: `kategori`, `sub_kategori`, `jenis_produk` and `ringkasan` are each ≤ 300 code units. The seven scalar attributes are each `null` or ≤ 300.
  - Lists: `keunggulan`, `atribut_tidak_diketahui` and `asumsi` each have ≤ 15 entries, and each entry is ≤ 300 code units and non-empty after the trim. An entry can still be a single space-free char. Entries are non-empty before `potong`, and `potong` of a non-empty string is non-empty.
- `rapikanPaham` adds no content filtering. The only content transformation is the placeholder regex in `str`.

## 4. Flow into the prompt (consumer: groundingBlock, analyze.ts L165-L223)

Of the client-supplied `paham` fields, these reach the generator prompt text:
- The 7 scalar attributes. A non-empty one is written as `- ${label}: ${v}` (L171-L172).
- `keunggulan`. When non-empty it is written as `- keunggulan: ${v.join(', ')}` (L169-L170).
- `jenis_produk` and `sub_kategori` (L183, L204).
- `atribut_tidak_diketahui`. Each entry is written as `- ${x}` (L188-L189).
- Whether the "kosong" branch is taken (L179, L209-L220) depends on whether any attribute is non-empty.

These fields are not emitted into the prompt: `kategori`, `asumsi`, `ringkasan`, `cukup_untuk_script`. The L161-L163 comment says `asumsi` is deliberately excluded.

Values are interpolated directly into a template literal (L181-L222), with no escaping or quoting. Line breaks inside a value are kept, so a value can add lines of its own that look like the surrounding headings or numbered rules ("ATURAN GROUNDING ... INI NGALAHIN SEMUA ATURAN LAIN", L193). Text rendered at L183 and L204 sits in the same block as those rules.

Upper bound on grounding content that comes from `paham`: 7×300 (scalar attributes) + 15×300 + 14×2 (keunggulan with separators) + 2×300 + 300 (jenis twice, sub once) + 15×(300+3) (tidak diketahui). That comes to roughly 12,000 code units. There is a separate bound in the request path: the whole HTTP body is ≤ 32,000 chars (`llm/index.ts` L124), so the raw `paham` object is ≤ 32,000 chars before normalization. Arrays before truncation can therefore hold several thousand short elements. `arr` maps all of them (L119) before `rapikanPaham` slices to 15 (L83).

## 5. Flow back to the app (L214)

For `tugas:'analisis'`, the model's JSON goes through `rapikanPaham`, gets the same bounds, and is re-serialized (L214). If the model returns valid JSON that is not object-shaped (for example `"x"`, `42` or `[]`), the result is a defaults-only Paham: `kategori` = lowercased request kategori, empty strings, empty lists, and `cukup_untuk_script: true`. The function does not return `'{}'` in that case. That differs from the script branch (L235), which returns `'{}'` for invalid output. If the model returns `null`, L123 maps it to `{}` and the result is the same defaults-only Paham.

The client app later echoes this record back as `paham` in script requests. The server does not tie the `paham` it receives to any earlier analysis result. Nothing in `bacaPermintaan` (L111-L161) or in `llm/index.ts` L119-L129 compares it to a stored stage-1 output, so the server treats `paham` as fully client-authored.

## 6. Exceptions

- The server call at `llm/index.ts` L162 is not inside a try. For an object returned by JSON.parse, `rapikanPaham` → `parsePaham` throws on none of the paths I traced. Property reads on primitives do not throw (L123-L124), `str`/`arr` guard their types (L110, L119), and `.slice`/`.map` are only called on values that were already established as strings or arrays (L83, L78).
- One case I did not exclude: JSON.parse can create an own property named `__proto__`. With `{"__proto__": ...}`, `o.atribut_diketahui` and the other named keys are still ordinary property reads. They do not traverse into that value unless the prototype chain is altered, and JSON.parse does not alter it. Under that reading, reads of `o.kategori` etc. come only from own properties or from Object.prototype. Object.prototype has no `kategori`, `asumsi` etc., but it does have `toString`. None of the keys that are read collide with Object.prototype members.
- The call at L159 sits inside the try at `llm/index.ts` L122-L127, so a throw there would turn into a 400 'bentuk'.

## 7. Ordering relative to quota

`bacaPermintaan`, and therefore `rapikanPaham(o.paham)`, runs at `llm/index.ts` L124, before the quota RPC `pakai_ai` at L135. The normalization work at L159 is done for every authenticated request, including requests that are later rejected for quota.

## 8. Invariants (post-conditions of rapikanPaham)

1. Every string field in the output is ≤ 300 UTF-16 code units (L78, L87-L103).
2. Each of the three list fields has ≤ 15 entries (L83, L96, L100-L101).
3. Each list entry and each non-null scalar attribute is a non-empty string after the trim and did not match the placeholder regex before truncation (analyze.ts L110-L114, L119).
4. The output has exactly the fixed key set. No input keys pass through (L86-L104).
5. `cukup_untuk_script` is a boolean and is `false` only when the input was literally `false` (analyze.ts L143).
6. If `kategori` is missing or a placeholder in raw, it equals the lowercased fallback, which is ≤ 40 chars before the slice (analyze.ts L126; permintaanAI L115).

## 9. Assumptions

- A1. The request kategori passed as `fallbackKategori` is a string. bacaPermintaan L115/L117 establishes this. At L214, `p` is a validated Permintaan.
- A2. The total size of the client-supplied `paham` is bounded. This is established only by the 32,000-char body limit at `llm/index.ts` L124. Nothing in `parsePaham`/`arr` bounds the work before truncation.
- A3. The text of client-supplied `paham` strings is safe to place verbatim inside the grounding rules block. Nothing found. `str` removes only whole-string placeholders (L114), and `potong` only truncates.
- A4. A `paham` in a script request is a stage-1 result that this server produced. Nothing found: there is no binding or signature, and nothing compares it to stored state (L159).
- A5. Truncation at 300 code units yields a well-formed string. Nothing found. `slice` can split a surrogate pair (L78).
- A6. A defaults-only Paham is an acceptable `analisis` response when the model's JSON is not object-shaped. Nothing distinguishes that case from a real result (L214 vs L235).

## 10. Open questions

- Unclear; need to inspect `mobile/lib/prompt.ts` `buildMessages` to see where the `grounding` string sits relative to the system/user role boundary. It determines which message role carries client-authored grounding text.
- Unclear; need to inspect the app's script-request builder (`mobile/lib/llm.ts` around L315 and its caller) to see whether the app ever sends a `paham` that did not come from `periksaJawaban`. For example, it could come from the local draft persisted in AsyncStorage (`drafBikin`). That would affect what the server can expect as the provenance of `paham`.
- Unclear; need to inspect how the app treats `cukup_untuk_script` and the defaults-only Paham returned when the model's JSON is not object-shaped (L214).
