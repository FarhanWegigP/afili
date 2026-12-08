# premisKolam — mobile/lib/prompt.ts L103-L106 (server copy: supabase/functions/_shared/ai/prompt.ts L104-L107)

## 1. Purpose

Returns the subset of the module constant `PREMIS` that is "eligible" for a given kategori string. The doc comment (L102) says it is also used for an "Angle" picker. I grepped and found no UI caller (see section 5). The result serves two different purposes:

- **Generation (client):** `premisBuat` (L114-L123) samples from it to assign premises to slots.
- **Whitelist (server):** `bacaPermintaan` (server permintaanAI.ts L132) accepts a request's `premis` only if its name is in `premisKolam(kategori)`. `susunPesan` (L168-L169) resolves the name back to its tuple through the same call.

## 2. Code, line by line

```ts
103 export function premisKolam(kategori: string): Premis[] {
104   const tag = kategori.trim().toLowerCase();
105   return PREMIS.filter((p) => p[0] === 'umum' || tag.includes(p[0]));
106 }
```

- L104: the input is normalized with `trim()` and a locale-independent `toLowerCase()`. No other normalization happens. Internal whitespace, punctuation and Unicode stay as they are.
- L105: an entry is kept if its tag is `'umum'` or if its tag is a **substring** of the normalized kategori (`String.prototype.includes`). This is not equality, not a word-boundary match, and not a lookup against the label list.
- The function has no branches beyond the filter predicate, makes no external calls and writes no state. It is pure and deterministic given `PREMIS`.

## 3. The data it filters (PREMIS, L14-L75)

- The tuple type is `readonly [tag, nama, sasaran, dur, sapaan]` (L9). `PREMIS` itself is declared `Premis[]` (L14), so the array is mutable at the type level. Each tuple is readonly at the type level only. Nothing calls `Object.freeze`.
- Tags present: `umum` (6 entries, L15-L20), `fashion` (10, L21-L30), `skincare` (10, L32-L41), `f&b` (10, L43-L52), `gadget` (10, L54-L63), `home` (10, L65-L74). That is 56 entries in total.
- All tags are lowercase ASCII (L15-L74), so comparing them with the lowercased `tag` is consistent.
- The tag `umum` matches by equality on `p[0]` (L105), not on the kategori. So the 6 `umum` entries are always returned, whatever the input.

## 4. Consequences of the predicate shape (structural facts)

1. **Lower bound.** The output always has at least the 6 `umum` entries (L105). selftest.ts L248 asserts this for an unknown kategori (`'stik golf'` gives 6). An empty or whitespace-only kategori also gives 6. On the server, `teks(..., wajib=true)` rejects an empty kategori before this call (server permintaanAI.ts L75, L116).
2. **Upper bound is all 56.** A kategori that contains several tag substrings unlocks the union of those sets. One example is `fashionskincaref&bgadgethome`, which is 28 chars and under the server limit `BATAS_ISIAN.kategori = 40` (server permintaanAI.ts L30). Labels like "Home Fashion" unlock two sets. So does any word that contains a tag as a substring, for example "homemade" contains `home`.
3. **The allowed set depends on an untrusted value.** On the server, `kategori` is the client-supplied JSON field. It is trimmed and length-checked only (server permintaanAI.ts L72-L77, L116). Nothing restricts it to the labels in options.ts `KATEGORI`. selftest.ts L240-L243 documents that free-typed kategori is intended.
4. **The output elements are always members of the server constant.** Whatever the input, the function returns references to tuples in `PREMIS`. It never builds new tuples from the input. Callers that match the client `premis` name with `===` (server permintaanAI.ts L132, L168) can therefore only land on a server-defined `nama/sasaran/dur/sapaan`.
5. **Matching rule differs from kategoriDef.** `kategoriDef` (prompt.ts L209-L210) looks the kategori up with a case-sensitive exact key in `KATEGORI_DEF`. `premisKolam` uses a lowercased substring match. For the same kategori string, the premis pool and the category guidance can disagree. For example, `"fashion"` in lowercase unlocks the fashion premises, but `KATEGORI_DEF["fashion"]` is undefined, so the generic fallback text is used.
6. **Same input, same output, across calls.** `bacaPermintaan` (L132) and `susunPesan` (L168) both call this with the same `kategori` string. The server passes the trimmed value (L116), which is stored in the returned Permintaan (L162). Because the function is pure, a name accepted at L132 is found again at L168, so the throw at L169 cannot be reached through `bacaPermintaan`. This holds only while `PREMIS` is not mutated between the two calls. Nothing in the repo mutates it (grep of `PREMIS` writers found none), but nothing freezes it either (L14).
7. **Duplicate names.** If two entries anywhere in `PREMIS` shared a `nama` with different tags, `.some` (L132) and `.find` (L168) could resolve to different tuples depending on which tags the kategori unlocks. I checked L15-L74 by eye and found no duplicate names. iteration_log.md L285 states that a "nama unik" check exists in selftest. I did not find that assertion in selftest.ts L194-L250. L204-L205 check uniqueness only within `premisBuat` output for a single kategori.

## 5. Callers

| Caller | Location | What it relies on premisKolam for |
|---|---|---|
| `premisBuat` | mobile/lib/prompt.ts L115 (server copy L116) | Non-empty pool to sample from. The L121 loop guard (`slot.length`) and llm.ts L369 handle an empty pool, which cannot happen because `umum` is always present. |
| `bacaPermintaan` | supabase/functions/_shared/ai/permintaanAI.ts L132; mobile/lib/permintaanAI.ts L131 | The whitelist of acceptable `premis` names for this kategori. |
| `susunPesan` | supabase/functions/_shared/ai/permintaanAI.ts L168; mobile/lib/permintaanAI.ts L167 | Resolving the name back to its tuple, which then feeds `buildMessages` (prompt.ts L223). |
| selftest | mobile/lib/selftest.ts L199-L200, L248 | Asserts category isolation for the exact labels (`'F&B'`, `'Fashion'`) and the fallback to 6 entries. No test covers composite or substring kategori. |

The client caller `generateScripts` (mobile/lib/llm.ts L368) passes the user's raw kategori to `premisBuat`, then sends `premis: slots[i][1]` together with the same kategori (llm.ts L395, L399). The server trims kategori again before calling `premisKolam`, and L104 trims too, so the honest client path produces the same tag on both sides.

## 6. Copies

The server file is a generated copy (server prompt.ts L1: "SALINAN dari mobile/lib — jangan diedit di sini", meaning "COPY from mobile/lib, do not edit here"; sync via `npm run sync-prompt`). The function body is identical (mobile L103-L106 vs server L104-L107). The line numbers are shifted by one because of the header. Nothing at runtime checks that the two copies stay identical.

## 7. Invariants

- I1. The output ⊆ `PREMIS` and contains every `umum` entry (L105).
- I2. A non-`umum` entry is in the output iff its tag is a substring of `kategori.trim().toLowerCase()` (L104-L105).
- I3. The output depends only on `kategori` and the current contents of `PREMIS` (L104-L105, no other reads).

## 8. Assumptions

- A1. The caller intends kategori to name a single category, so that only one tag set is unlocked. **Established by: nothing found.** L105 uses `includes`, and the server validator only bounds the length (server permintaanAI.ts L30, L116).
- A2. `PREMIS` is not mutated at runtime between the `bacaPermintaan` call and the `susunPesan` call. Established by: no writer found, but not frozen (L14).
- A3. Premis names are unique across all tags. Established by: the data at L15-L74 as currently written. No runtime or test assertion found in selftest.ts L194-L250.
- A4. `kategori` is a string. Established by: the TypeScript signature (L103), and by `teks` on the server (server permintaanAI.ts L73, L116), which returns null for non-strings.

## 9. Open questions

- unclear; need to inspect the options.ts `KATEGORI` labels and the CreateScript form to see whether any built-in label already contains more than one tag substring.
- unclear; need to inspect whether a selftest assertion for unique premis names exists elsewhere (iteration_log.md L285 claims one, but selftest.ts L194-L250 does not show it).
- unclear; need to inspect `kategoriDef` (prompt.ts L209-L210) for kategori values that match inherited Object properties (e.g. `constructor`), since `KATEGORI_DEF[k] ?? ...` does not exclude prototype keys. This is adjacent to premisKolam, which receives the same kategori.
