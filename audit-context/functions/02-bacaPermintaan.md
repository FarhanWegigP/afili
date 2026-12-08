# bacaPermintaan — micro-analysis

- Canonical source: `mobile/lib/permintaanAI.ts` L111-L162
- Server copy (the one that runs): `supabase/functions/_shared/ai/permintaanAI.ts` L112-L163
- The two bodies match line for line. The server copy has one extra header line (L1, "SALINAN dari mobile/lib") and imports end in `.ts` (server L15/L25 vs mobile L14/L24). Line numbers below refer to the **server copy** unless marked `mobile:`.
- Caller: `supabase/functions/llm/index.ts` L124. Selftests: `mobile/lib/selftest.ts` L1111-L1152.

## 1. Purpose

This function turns an untrusted JSON value into a typed `Permintaan` (`PermintaanAnalisis | PermintaanScript`, L43-L70), or returns `null`. Its comment (L108-L111) calls it "the only door for outside input". It never fixes up a bad value. Every rejection returns `null`, and the caller maps `null` to HTTP 400 `bentuk` (llm/index.ts L128). The returned object goes straight to `susunPesan` (llm/index.ts L129), which builds the OpenAI messages from it (L166-L183).

## 2. Inputs and context

- `raw: unknown`. This is `JSON.parse(mentah)` of the request body, parsed only when `mentah.length <= MAKS_BADAN` (llm/index.ts L67 sets 32_000 and L124 does the check). That length is counted in UTF-16 code units of the decoded text. `req.text()` (L123) reads the whole body before the check runs.
- Order at the call site: auth (`admin.auth.getUser`, L116-L117), then `bacaPermintaan` (L124), then `susunPesan` (L129), then the quota RPC `pakai_ai` (L135). So validation and prompt assembly run before quota is charged.
- Reachable by any holder of a Supabase access token, anonymous sessions included (system context).

## 3. Block-by-block

### 3.1 Top-level shape (L113-L114)
`!raw || typeof raw !== 'object' || Array.isArray(raw)` rejects falsy values, primitives and arrays. After that, `o` is any plain object from JSON.parse. JSON.parse cannot produce getters or prototype-carrying objects. A JSON key `__proto__` becomes an own property, and `o.x` reads below only look at named keys.

### 3.2 Helper `teks` (L72-L77)
- Non-string `v`:
  - if `wajib`, it returns `null` (reject);
  - else if `v == null` (null or undefined), it returns `''`;
  - else (number, object, boolean) it returns `null` (reject).
- String `v`: the value is trimmed (L74). It is rejected if `t.length > maks`, or if `wajib` and the trimmed value is empty (L75). Otherwise the **trimmed** string comes back.
- Length is in UTF-16 code units after trimming. There is **no character-class filter**. Newlines, quotes (`"`), backticks, `#`/`##`, `---` and control characters inside the string all pass unchanged.

### 3.3 Common fields (L115-L118)
| field | max | required | source line |
|---|---|---|---|
| produk | 300 | yes | L115, BATAS L29 |
| kategori | 40 | yes | L116, BATAS L30 |
| notes | 1000 | no (missing/null becomes '') | L117, BATAS L31 |

### 3.4 Task dispatch (L120-L121)
- `tugas === 'analisis'` returns `{tugas, produk, kategori, notes}` right away (L120). No other field is looked at, and extra keys are dropped because the object is rebuilt.
- Any other `tugas` except `'script'` is rejected (L121).

### 3.5 gaya (L123-L124)
`teks(o.gaya, 40, true)`. This is the only check: a string of 1 to 40 characters after trimming. **There is no whitelist.** Downstream:
- `buildMessages` puts `gaya` into the **system** message (prompt.ts L233, `## GAYA BAHASA YANG DIPILIH: ${gaya}`) and into the user message (prompt.ts L283).
- `loadToneCard(gaya)` (prompt.ts L136-L145) compares it case-insensitively against `## ` headings in `TONE_CARDS` and returns `''` when nothing matches. An unknown gaya therefore makes the tone block empty, and the raw gaya string still appears in both messages.
- The comment at prompt.ts L134 says "nama gaya datang dari user", so the authors know gaya comes from the user.

### 3.6 durasi (L126-L130)
When `o.durasi` is not null/undefined, it must be a number with `Number.isInteger` true and lie in `[5, 600]` (L128). `null` or a missing value gives `durasi = null`, and prompt.ts L287 then falls back to the premis default `dur`. JSON cannot encode NaN or Infinity, and `Number.isInteger` would reject them anyway.

### 3.7 premis (L132-L133)
`o.premis` must be a string that equals `p[1]` (the name) for some `p` in `premisKolam(kategori)`.
- `premisKolam` (prompt.ts L104-L107): `tag = kategori.trim().toLowerCase()`, then filter `PREMIS` to entries where `p[0] === 'umum' || tag.includes(p[0])`.
- So the allowed set is a **substring test** on the user-supplied `kategori`. The tags are `umum`, `fashion`, `skincare`, `f&b`, `gadget`, `home` (prompt.ts L16-L75). A kategori that contains several tags as substrings unlocks all of those sets. For example, `fashionskincaref&bgadgethome` is 28 characters, under the 40 limit, and makes every `PREMIS` name valid. Unrelated words also match by substring (any kategori containing "home").
- Whatever kategori is sent, the accepted `premis` value is always exactly one of the server-defined constant names in `PREMIS` (strict `===`, L132). The premis text that enters the prompt is fixed: `susunPesan` looks the slot up again by name (L168-L169) and uses the slot's `nama`, `sasaran`, `dur` and `sapaan` (prompt.ts L224).
- Lookups use `.some` here and `.find` in `susunPesan`. If two PREMIS entries shared a name, `.find` would pick the first. I checked prompt.ts L16-L75 by eye and saw no duplicate names.
- `kategori` itself is not whitelisted. It goes into the prompt at prompt.ts L282 (`KATEGORI : ${kategori || '-'} | ${kategoriDef(kategori)}`). `kategoriDef` (L210-L211) does an exact-key lookup with a generic fallback.

### 3.8 cta (L135)
Must be an integer number with `0 <= cta < CTA_GAYA.length`. `CTA_GAYA` has 10 entries (prompt.ts L80-L91). Only `CTA_GAYA[p.cta]`, a constant, reaches the prompt (L178). The returned object keeps `cta: o.cta` (L162), and that value is already proven to be a safe integer index.

### 3.9 sebelumnya (L137-L148)
- `o.sebelumnya ?? []`. It must be an array of length 0 or 1 (L138).
- Each element must be truthy and `typeof 'object'` (L141). Arrays pass this check (no `Array.isArray` test), but `d.hook`/`d.reveal`/`d.cta` on an array are undefined, which `teks` turns into `''`.
- `hook`, `reveal`, `cta` each go through `teks(…, 600)` with **wajib=false** (L143-L145). Missing or null becomes `''`, non-strings are rejected, and the length limit is 600 after trimming. Other keys are dropped because a new object is built (L147).
- Downstream: prompt.ts L238-L243 puts each one inside double quotes in the user message (`hook  : "${x.hook ?? ''}"`). Nothing filters characters.
- The selftest at selftest.ts L1142-L1143 confirms that length >1 and an over-limit field are rejected.

### 3.10 koreksi (L150-L158)
- `o.koreksi ?? []`. It must be an array of at most 3 entries (L151, BATAS L39).
- Each `putaran` must be a non-empty array of at most 20 entries (L154, BATAS L40).
- Every element must be a string with `kataRobotSah(k)` true (L156).
  - `kataRobotSah` (prompt.ts L422-L425): `k.match(ROBOT)` with `ROBOT` = `/\b(mengalami|…|Anda)\b|—/gi` (prompt.ts L410-L411). The `g` flag makes `String.prototype.match` return every match and reset `lastIndex`, so no state is shared between calls. It requires exactly one match whose lowercase form equals `k.toLowerCase()`. In effect `k` must be, case-insensitively, exactly one of the listed words or the em-dash `—`. Leading or trailing whitespace makes the match differ from `k`, so such a value is rejected.
- `koreksi.push(putaran as string[])` (L157) pushes the **original array reference** from the parsed JSON, not a copy. The contents are already constrained to whitelisted tokens. The same token may repeat, up to 20 per round, which selftest L1137 shows (the 4-round rejection is about round count, not repeats).
- Downstream: `pesanKoreksi` (L185-L194) joins the words into an extra user message. Up to 3 extra user messages can be added (L181).

### 3.11 paham (L160)
- `o.paham == null ? undefined : rapikanPaham(o.paham, kategori)`. **Any non-null value** goes to `rapikanPaham`, including numbers, strings, booleans and arrays. There is no `typeof 'object'` gate. Nothing here can make it return `null`: paham is normalized, never rejected.
- `rapikanPaham` (L82-L106) calls `parsePaham` (analyze.ts L123-L146):
  - `o = (raw ?? {})` cast. For a primitive raw, property reads give undefined, so the fields come out empty or default.
  - `a = o.atribut_diketahui ?? {}`, read the same way.
  - `str` (analyze.ts L110-L117) keeps a trimmed non-empty string, and maps `null`, `-`, `n/a` and `tidak disebutkan`/`tidak diketahui…` to null. It does no length check.
  - `arr` (L119-L120) maps over **the full input array** before anything is sliced. Its length is bounded only by the 32,000-character body limit.
  - `kategori` falls back to `fallbackKategori.toLowerCase()` (the user's kategori).
  - `cukup_untuk_script` is `o.cukup_untuk_script !== false`, so it defaults to true.
  - The spread `...KOSONG` (L131) runs before the explicit keys. I did not read what KOSONG holds; every listed key is overwritten after it.
- Back in `rapikanPaham`: each string is cut to 300 characters (`potong`, L79), each list to 15 items and then 300 characters per item (L84). No character filter is applied.
- Downstream: `groundingBlock(p.paham)` (L179, analyze.ts L166+) builds text that is put into the user message at prompt.ts L295. Per its comment (analyze.ts L162-L164), `asumsi` and `interpretasi_catatan` are not forwarded. I did not read the full body of `groundingBlock` past L169.
- Selftest L1145 checks that long ringkasan and long asumsi arrays are truncated, not rejected.

### 3.12 Return (L162)
The result is a freshly built object with exactly the named keys. `cta: o.cta` is the validated number. `koreksi` holds the original inner array references. `paham` may be `undefined`.

## 4. Invariants (on a non-null script return)
1. `produk` is a trimmed non-empty string of at most 300 code units (L115, L75).
2. `kategori` is a trimmed non-empty string of at most 40 code units (L116).
3. `notes` is a trimmed string of at most 1000 code units, possibly empty (L117).
4. `gaya` is a trimmed non-empty string of at most 40 code units. Its content is unconstrained (L123).
5. `durasi` is `null` or an integer in [5, 600] (L126-L130).
6. `premis` is exactly one name in `PREMIS` with `premisKolam(kategori)` containing it (L132). The set it can come from is decided by a substring match on kategori (prompt.ts L106).
7. `cta` is an integer index valid for `CTA_GAYA` (L135).
8. `sebelumnya` has length 0 or 1, and each field is a string of at most 600 code units (L138-L146).
9. `koreksi` has at most 3 rounds. Each round has 1 to 20 strings, and each string is exactly one ROBOT token (L151-L156, prompt.ts L422-L425).
10. `paham` is `undefined` or a normalized `Paham` with every string at most 300 code units and every list at most 15 items (L82-L106).
11. On an analisis return, only produk, kategori and notes are present, under invariants 1-3 (L120).

## 5. Assumptions
- A1. Free-text fields (`produk`, `notes`, `gaya`, `kategori`, `sebelumnya.*`, `paham.*`) can be put into prompt templates without escaping or character filtering. Nothing establishes this: `teks` only trims and checks length (L72-L77), and the templates interpolate the values raw inside quotes or headings (prompt.ts L233, L264, L281-L283, L241).
- A2. `gaya` is one of the app's known tone names. Nothing found: L123 only checks length. `loadToneCard` returns '' for unknown names (prompt.ts L144), and the raw value is still put into the system role (prompt.ts L233).
- A3. `kategori` picks the premis set for one category. It is established only as a substring test in `premisKolam` (prompt.ts L106). Nothing limits kategori to one known label.
- A4. The premis name `bacaPermintaan` accepted still resolves in `susunPesan`. This holds because both call `premisKolam(kategori)` on the same immutable kategori (L132, L168). `susunPesan` throws if it does not (L169). That throw is outside the try/catch in llm/index.ts (L122-L127 cover only parsing, and L129 is after them).
- A5. Request size bounds the cost of the unsliced work in `parsePaham.arr` and in the `koreksi`/`sebelumnya` loops. This is established by `MAKS_BADAN` at llm/index.ts L67/L124, which is checked after `req.text()` has read the whole body (L123).
- A6. The server copy matches the mobile canonical copy. This rests on the `npm run sync-prompt` convention (server L1, L12). Comparing the two copies by hand showed identical bodies today. I found no build-time check.
- A7. The app keeps these limits in step with form maxLength (comment L27). Nothing enforces it server-side, and it does not affect the server.

## 6. Callees
| callee | kind | what the caller depends on |
|---|---|---|
| `teks` (L72-L77) | internal | type, trim and length check. It does not filter characters. Optional fields that are null or missing become '' |
| `premisKolam` (prompt.ts L104-L107) | internal | the allowed premis set. It is a substring test on lowercased, trimmed kategori and always includes 'umum' |
| `CTA_GAYA` (prompt.ts L80-L91) | internal constant | its length (10) bounds cta |
| `kataRobotSah` (prompt.ts L422-L425) | internal | exact-token whitelist for koreksi. The global regex is safe with `String.match` |
| `rapikanPaham` (L82-L106), which calls `parsePaham` (analyze.ts L123-L146) | internal | normalization and truncation, never rejection. It accepts any non-null input |
| `BATAS_ISIAN` (L28-L41) | internal constant | every numeric limit |

## 7. Open questions
- Unclear: need to inspect `groundingBlock` (analyze.ts L166+) in full to list exactly which normalized `paham` fields reach the prompt and how they are formatted.
- Unclear: need to inspect `KOSONG` in analyze.ts for any keys not overwritten in `parsePaham`.
- Unclear: need to inspect `TONE_CARDS` (promptData.ts) for the set of valid gaya headings, and whether the app ever sends a gaya outside that set.
- Unclear: need to inspect `mobile/scripts` sync-prompt and any CI for a check that the server copy matches the mobile copy.
- Unclear: need to inspect the rest of llm/index.ts to see whether anything after `susunPesan` depends on `gaya` (for example `kataRobot`'s LONGGAR handling, prompt.ts L413-L416) server-side.
