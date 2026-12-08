# susunPesan / buildMessages / loadToneCard

## Scope and files

Two copies of the code exist. The deployed one is the server copy; the mobile copy is the source of truth, and the sync script copies it over.

| Function | Source of truth (mobile) | Deployed copy (Edge Function) |
|---|---|---|
| `susunPesan` | mobile/lib/permintaanAI.ts L165-L182 | supabase/functions/_shared/ai/permintaanAI.ts L166-L183 |
| `pesanKoreksi` (callee) | mobile/lib/permintaanAI.ts L184-L193 | _shared/ai/permintaanAI.ts L185-L194 |
| `loadToneCard` | mobile/lib/prompt.ts L135-L144 | _shared/ai/prompt.ts L136-L145 |
| `buildMessages` | mobile/lib/prompt.ts L212-L353 | _shared/ai/prompt.ts L213-L354 |
| `premisKolam`, `kategoriDef`, `CTA_GAYA` | mobile/lib/prompt.ts | _shared/ai/prompt.ts L104-L107, L210-L211, L80-L91 |
| `buildAnalyzeMessages`, `groundingBlock` | mobile/lib/analyze.ts | _shared/ai/analyze.ts L50-L108, L166-L224 |

The server copies have a one-line header (`// SALINAN dari mobile/lib ...`, server permintaanAI.ts L1), so their line numbers are one higher than the mobile ones. I compared the target functions side by side (mobile permintaanAI.ts L165-L182 against server L166-L183, and mobile prompt.ts L135-L144 against server L136-L145). The bodies match. `mobile/scripts/sync-prompt.mjs` L28 copies `promptData.ts, prompt.ts, analyze.ts, permintaanAI.ts`, and `npm test` runs `sync-prompt.mjs --cek` (mobile/package.json L54), which reports a stale server copy (sync-prompt.mjs L60). Line citations below refer to the **server copy** unless marked otherwise.

## Purpose

`susunPesan(p)` turns a validated `Permintaan` into the chat-completions `messages` array that the `llm` Edge Function sends to OpenAI (llm/index.ts L129, then L154 → `tembak` L84-L103). The server builds the whole prompt. The client contributes only the form fields that `bacaPermintaan` (permintaanAI.ts L112-L163) has already checked.

## Callers

1. `supabase/functions/llm/index.ts` L129, `const messages: Pesan[] = susunPesan(permintaan);`. `permintaan` is the non-null return of `bacaPermintaan(JSON.parse(mentah))` (L124). The raw body is at most 32,000 chars (L67, L124). The call sits **outside** the `try` block at L122-L127, so anything `susunPesan` throws escapes the `Deno.serve` handler. The call also happens **before** the quota RPC `pakai_ai` (L135).
2. `mobile/lib/llm.ts` L250, the lab path: when `LAB.keys.length` is non-zero, `susunPesan(k)` runs on a `Permintaan` built by the app. **`bacaPermintaan` is not called here.** This path needs a developer's local OPENAI key.
3. `mobile/lib/selftest.ts` L1118, L1138, L1154, `mobile/lib/labBench.ts` L79-L97 (calls `buildMessages` directly). These are tests and lab only.

## Inputs and the validation each field received (from `bacaPermintaan`)

| Field | Validation (permintaanAI.ts) | Where it lands in the prompt |
|---|---|---|
| `produk` | `teks(...,300,true)` L115: string, trimmed, non-empty, ≤300 UTF-16 units after trim (L72-L77). No character-class restriction. | user msg `PRODUK   : ${produk}` (prompt.ts L281), unquoted. Analysis path: `produk: ${produk}` (analyze.ts L100) |
| `kategori` | `teks(...,40,true)` L116, same rules | user msg L282 `${kategori \|\| '-'}` plus `kategoriDef(kategori)`. It also drives `premisKolam` (L104-L107). Analysis path: analyze.ts L101 |
| `notes` | `teks(...,1000)` L117: optional, so null/undefined → `''`; otherwise a trimmed string ≤1000 | user msg `CATATAN DARI USER: "${notes}"` (L264), only when `notes.trim()` is non-empty (L262). Analysis path: analyze.ts L102 |
| `gaya` | `teks(...,40,true)` L123: non-empty trimmed string ≤40. **It is not checked against the known tone list.** | **system msg** `## GAYA BAHASA YANG DIPILIH: ${gaya}` (L233). user msg `GAYA     : ${gaya}` (L283). Also the lookup key for `loadToneCard` (L225) |
| `durasi` | null, or an integer from 5 to 600 (L126-L130) | `~${durasi ?? dur} detik` (L287) |
| `premis` | a string equal to `p[1]` of some entry in `premisKolam(kategori)` (L132) | used only to look up `slot`. The emitted text comes from the constant `PREMIS` table (L15-L76) |
| `cta` | an integer, `0 ≤ cta < CTA_GAYA.length` (L135) | `CTA_GAYA[p.cta]` (L177) → user msg L301, constant text |
| `sebelumnya` | an array of length ≤1 (L138). Each item has `hook`, `reveal`, `cta` via `teks(...,600)`, so each is a trimmed string ≤600 or `''` (L140-L148) | user msg, inside double quotes (L241) |
| `paham` | optional. `rapikanPaham` → `parsePaham` normalizes it. Each scalar is sliced to 300 and each list to 15 items × 300 (L79-L106; analyze.ts L110-L146) | user msg via `groundingBlock` (L179; analyze.ts L166-L224) |
| `koreksi` | ≤3 rounds (L151). Each round is a non-empty array of ≤20 strings, and each string passes `kataRobotSah` (L154-L156) | separate user messages through `pesanKoreksi` (L181, L185-L194) |

## Block-by-block analysis

### susunPesan (permintaanAI.ts L166-L183)

- **L167** `tugas === 'analisis'`: returns `buildAnalyzeMessages(p.produk, p.kategori, p.notes)` directly. This returns two messages: a constant system prompt (analyze.ts L55-L98) and a user prompt that interpolates the three strings without quoting (L100-L102). `notes.trim() || '-'` (L102) and `kategori || '-'` (L101) only substitute a placeholder.
- **L168** `slot = premisKolam(p.kategori).find(x => x[1] === p.premis)`. `premisKolam` (prompt.ts L104-L107) has no randomness: it lowercases and trims `kategori`, then keeps every `PREMIS` row whose tag is `'umum'` or whose tag is a **substring** (`tag.includes(p[0])`) of the lowercased kategori. One kategori string such as `"fashion skincare f&b gadget home"` (32 chars, within the 40 limit) therefore enables premises from every category. `bacaPermintaan` L132 evaluated the same predicate on the same `kategori` value, so `slot` is non-undefined whenever `p` came from `bacaPermintaan`.
- **L169** `throw new Error('premis nggak dikenal')`. `bacaPermintaan` L132 makes this unreachable for server input. On the lab path (llm.ts L250), which skips `bacaPermintaan`, the throw can be reached.
- **L170-L180** `buildMessages(...)`. `p.sebelumnya as Draft[]` (L177) is only a type cast. The objects carry only `hook/reveal/cta` (L147), while `Draft` declares `premis` and `body` as required (prompt.ts L147-L162). `buildMessages` reads only `hook/reveal/cta` (L241), so the missing fields go unread. `CTA_GAYA[p.cta]` (L178) is in bounds because of L135. `grounding` is passed only when `p.paham` is truthy (L179).
- **L181** pushes one `role:'user'` message per koreksi round. The array has at most 2 + 3 = 5 messages.
- **L182** returns the array. The array is mutable, and `buildMessages` allocates a fresh one on every call (L350-L353), so callers share no state.

### pesanKoreksi (L185-L194)

It interpolates `kena.join(', ')` into a fixed sentence. Each element is one ROBOT-regex word: `kataRobotSah` (prompt.ts L422-L425) requires the regex to match exactly once and the match to equal the whole string, case-insensitively. Element text is therefore limited to the 16 alternatives of `ROBOT` (L411), case variants of them, and `—`. Note that `ROBOT` has the `g` flag (L411) and `String.prototype.match` with a `g` regex ignores and resets `lastIndex`, so `kataRobotSah` keeps no state between calls.

### loadToneCard (prompt.ts L136-L145)

- **L137** `want = gaya.trim().toLowerCase()`. `gaya` has already been trimmed (L74), so the trim here does nothing on the server path.
- **L138** `TONE_CARDS.split(/^## /m).slice(1)`. `TONE_CARDS` is a build-time constant (promptData.ts L8, generated by sync-prompt.mjs L32-L37). Its `## ` headers are `fun`, `racun`, `storytelling`, `edukatif`, `formal` (promptData.ts L8). No user data reaches the split. `slice(1)` drops the preamble before the first header.
- **L139-L141** compares the trimmed, lowercased first line of each block with `want` using `===`. On a match it returns the rest of the block, trimmed, or `''` if the block has no newline. Because the comparison is string equality and there is no regex, a user `gaya` cannot change the lookup beyond choosing which constant block comes back. The comment at L133-L134 states this design intent.
- **L144** returns `''` for any unknown `gaya`. selftest.ts L225 and L277 assert this, and L277 notes that a custom tone (`TONE_KUSTOM`) is expected to have no card. **The function's output is always either a substring of the constant `TONE_CARDS` or `''`.**
- The function has no I/O, no shared state, and no throw path for a string argument. A non-string argument would throw at `.trim()` (L137), but every caller passes a string: `teks` (L72-L77) and `BuildArgs.gaya: string` (L173).

### buildMessages (prompt.ts L213-L354)

- **L224** destructures `slot`. Every element is a constant from `PREMIS`.
- **L225** `tone = loadToneCard(gaya)`, which is constant text or `''`.
- **L227-L233 system message.** Constant text, then `PLAYBOOK`, `CONTOH_EMAS` (constants, promptData.ts L4, L6), then `## GAYA BAHASA YANG DIPILIH: ${gaya}\n${tone}`. **This is the only place where client-supplied text enters the `system` role.** `gaya` is ≤40 chars. `teks` only trims the ends (L74), so internal newlines, `#`, quotes and other characters pass through. When `gaya` matches no card, `tone` is `''` and nothing follows the raw `gaya` text in the system message.
- **L236-L259 `hindari`.** Only emitted when `sebelumnya.length` (≤1 on the server). It interpolates `x.hook`, `x.reveal`, `x.cta` inside literal double quotes. **The values are not escaped**, so a `"` or newline inside a value ends the quoted region in the text the model sees. Each value is ≤600 chars (L34, L143-L145).
- **L261-L277 `notesBlok`.** Emitted when `notes.trim()` is non-empty. Same double-quote wrapping with no escaping (L264). The constant text after it says the notes are binding ("Ini mengikat", L265).
- **L279-L348 user message.** It interpolates `produk` (L281, unquoted), `kategori` and `kategoriDef(kategori)` (L282), `gaya` (L283), the constant slot fields (L285-L288), `durasi ?? dur` (L287), `grounding ?? ''`, `notesBlok`, `hindari` (L295), `ctaGaya` (L301, constant) and `nama` (L347, constant). The user-controlled sections come before the constant BAGIAN, YANG BIKIN GAGAL and output-format instructions (L296-L348).
- **`kategoriDef` (L210-L211)** is `KATEGORI_DEF[k] ?? default`, where `KATEGORI_DEF` is a plain object literal (L192-L208). The key `k` is the client-supplied `kategori` string. A plain-object index also resolves inherited `Object.prototype` members: `constructor`, `toString`, `hasOwnProperty`, `valueOf`, `__proto__`, and so on are not nullish. For those keys the `??` default does not apply, and the template literal at L282 stringifies the inherited value. Nothing restricts `kategori` to the keys of `KATEGORI_DEF`: `bacaPermintaan` L116 checks only length and non-emptiness. The output is a fixed native-function or object string. This is a structural fact about the lookup. It does not let any data outside the prompt flow in.
- **L282** `kategori || '-'`. `kategori` is non-empty (L116, `wajib=true`), so the `'-'` branch is unreachable on the server path.
- **`grounding`** comes from `groundingBlock(p.paham)` (analyze.ts L166-L224). It interpolates `jenis_produk`, `sub_kategori`, every `atribut_diketahui` value and the `atribut_tidak_diketahui` items. All of these are client-supplied when the request is `tugas:'script'` with a `paham` object, bounded by `rapikanPaham` (≤300 chars each, ≤15 list items). `asumsi` and `ringkasan` are **not** emitted (analyze.ts L162-L164 says so; L166-L224 never references them). The constant text in this block says "ATURAN GROUNDING - INI NGALAHIN SEMUA ATURAN LAIN DI ATAS" (L194), so this text, which the client supplies, is explicitly ranked above the other user-message rules. `paham.kategori` is computed (permintaanAI.ts L88) but `groundingBlock` does not emit it.
- **L350-L353** returns `[system, user]` as fresh objects.

## Size envelope (server path)

User-controlled characters per prompt, upper bound: produk 300, kategori 40 (once in the user message), gaya 40 × 2 (system + user), notes 1000, sebelumnya 3 × 600, paham fields (3 scalars + 6 optional scalars + 2 emitted lists of ≤15 × 300; `asumsi` is truncated but not emitted) ≈ 3,000 + 9,000 at most, koreksi ≤ 3 × 20 constant words. The constant parts (PLAYBOOK, CONTOH_EMAS, tone, the user template) make up the rest. `MAKS_BADAN` = 32,000 (llm/index.ts L67) bounds the raw body before parsing. Output tokens are bounded separately by `max_completion_tokens` (L62, L95).

## Invariants (what holds, with lines)

1. `slot` is always a constant `PREMIS` row on the server path. Established by `bacaPermintaan` L132 and re-checked at susunPesan L168-L169.
2. `CTA_GAYA[p.cta]` is defined. bacaPermintaan L135.
3. `loadToneCard` returns only a substring of the constant `TONE_CARDS` or `''` (prompt.ts L138-L144).
4. The `system` message has exactly one client-derived component, `gaya` (≤40 chars), at prompt.ts L233. Everything else in it is constant (L227-L232).
5. Every text value from the client in the prompt is a trimmed string of bounded length (permintaanAI.ts L72-L77, L28-L41, L79-L106). No escaping, quoting discipline or character-class filter is applied to `produk`, `kategori`, `gaya`, `notes`, the `sebelumnya.*` fields or the `paham` strings (prompt.ts L233, L241, L264, L281-L283; analyze.ts L171-L190).
6. The text of koreksi messages comes only from the ROBOT word list (permintaanAI.ts L156; prompt.ts L411, L422-L425).
7. At most 5 messages are produced (2 from L350-L353 plus ≤3 from L181 and L151).
8. These functions do no I/O and keep no persistent or module-level mutable state. The only module-level data read is the `const` strings and tables (prompt.ts L7, L15, L80, L192).

## Assumptions and where they are established

| Assumption | Established by |
|---|---|
| `p` passed `bacaPermintaan`, so the field bounds above hold | llm/index.ts L124-L128 on the server. **Nothing found** on the lab path, mobile/lib/llm.ts L250 |
| `premis` matches a slot, so the L169 throw cannot happen | bacaPermintaan L132, which uses the same `premisKolam` and the same trimmed `kategori` |
| An exception from `susunPesan` would be caught | **nothing found**. llm/index.ts L129 is outside the `try` at L122-L127. Unreachable for validated input, per the row above |
| `gaya` names a known tone | **nothing found**. bacaPermintaan L123 checks only length. `loadToneCard` returns `''` for an unknown value and the raw `gaya` still goes into the system message (prompt.ts L233) |
| `kategori` is one of the `KATEGORI_DEF` keys | **nothing found**. bacaPermintaan L116 checks only length. `kategoriDef` (L210-L211) falls back with `??`, which does not catch inherited prototype members |
| Client-supplied text stays inside its labeled or quoted section of the prompt | **nothing found**. No escaping at prompt.ts L241, L264, L281-L283 or analyze.ts L171-L190. Bounded only by length |
| `paham` reflects a TAHAP 1 analysis the server actually produced | **nothing found**. It is accepted from the client body (bacaPermintaan L160). The comment at L81 acknowledges this ("app bisa aja dibongkar"). `rapikanPaham` bounds only shape and length |
| The server copy matches mobile/lib | `npm test` → `sync-prompt.mjs --cek` (package.json L54; sync-prompt.mjs L60). This is enforced at test time, not at deploy time |
| Model output that results from these prompts is constrained | Outside this function: `periksaJawaban` (permintaanAI.ts L208-L237) and `response_format: json_object` (llm/index.ts L96) |

## Callees

- `premisKolam` (internal, prompt.ts L104-L107): a deterministic filter on constant data that uses a substring match on the lowercased kategori.
- `buildAnalyzeMessages` (internal, analyze.ts L50-L108): a constant system prompt plus a user prompt with raw interpolation.
- `buildMessages` (internal): described above.
- `loadToneCard` (internal): returns constant text or `''`.
- `kategoriDef` (internal, prompt.ts L210-L211): plain-object lookup with `??` default.
- `groundingBlock` (internal, analyze.ts L166-L224): emits client-supplied `paham` strings and drops `asumsi`/`ringkasan`.
- `pesanKoreksi` (internal, L185-L194): wraps constant-list words.
- `CTA_GAYA`, `PREMIS`, `PLAYBOOK`, `CONTOH_EMAS`, `TONE_CARDS`: constants.

None of these functions calls an external or black-box function. The output goes to OpenAI through `tembak` (llm/index.ts L84-L103), which is outside this unit.

## Open questions

- Unclear whether production `supabase/functions/_shared/ai/*` matches the checked-in copy. Need to inspect the deploy procedure (mobile/SUPABASE.md L88) and whether `sync-prompt --cek` runs before `supabase functions deploy`.
- Unclear how the app restricts `gaya` on the client, for example whether custom tones are free text. Need to inspect mobile/lib/options.ts (L14 comment) and the CreateScriptScreen custom-tone input to see which values legitimate clients send.
- Unclear whether `teks` length limits (UTF-16 code units, L75) match the form's `maxLength` semantics. Need to inspect the CreateScriptScreen TextInput `maxLength` usage.
