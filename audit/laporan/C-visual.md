# C: Visual, accessibility and design-system audit (mobile/)

**Scope:** `mobile/App.tsx`, `mobile/theme.ts`, `mobile/screens/*.tsx` (9 screens), `mobile/components/*.tsx` (16 components, including the new `IzinAI.tsx`). This was a read-only code-level audit on branch `audit/ui-ux`, dated 2026-11-29.

**Method:** I read the source code and ran static scans and computed contrast. I did NOT inspect the app on a simulator or device. Every visual claim that depends on rendering (for example truncation at a given width) is marked *inferred*. The helper scripts are in `audit/laporan/tmp/`:
- `contrast.js`: WCAG 2.x contrast, compositing rgba layers over the real background. Output is in `contrast.md`.
- `scan.js`: counts hardcoded values.

**Project guidance read:** `mobile/CLAUDE.md` → `AGENTS.md` (only "read the Expo v58 docs"). The design rules live in comments in `theme.ts`, which is the de-facto design-system doc. A key rule in it: "SHADOW for white surfaces, use WARNA instead of hex".

**Skills applied, and the label used on each finding:**

| Label | Skill | Used for |
|---|---|---|
| `[interface]` | better-interface | Orchestration, shared severity, escalation triggers, top-15 ranking |
| `[ui]` | better-ui | Concentric radius, optical alignment, hit areas, press scale, states |
| `[layout]` | better-layout | Grouping, alignment, reading order, gutter, primary action placement |
| `[type]` | better-typography | Type scale, line-height, truncation, input size, selectable |
| `[color]` | better-colors | Tokens/ramps, semantic roles, measured contrast |
| `[shadow]` | beautiful-shadows | Tinted vs neutral elevation, SHADOW.sm/md/lg usage |
| `[shadcn]` | shadcn (styling rules only) | Component variants, complete states, semantic tokens only |
| `[ds]` | design:design-system | Token coverage, naming, component completeness |
| `[a11y]` | design:accessibility-review | WCAG 2.1 AA: 1.1.1, 1.3.1, 1.4.3, 1.4.11, 2.5.5, 3.3.1, 4.1.2 |
| `[native]` | mobile-native (RN-relevant parts) | Safe area, keyboard, status bar, selectable text |
| `[break]` | break-ui (code-level) | numberOfLines/flexShrink, 320pt width, long data, Dynamic Type |

**Severity** follows better-interface. `HIGH` means a task is blocked, a control is unreachable or has no name, text contrast fails, or a systemic repeated failure. `MEDIUM` means consistency or adaptability is meaningfully hurt. `LOW` means polish.

**What is already good (do not touch):**
- `Tap.tsx` gives every control the button role, press feedback, and a 0.96 spring.
- `Segmen.tsx` is a model control: radio role + `selected` + `hitSlop` + `maxFontSizeMultiplier`.
- `DashboardScreen` uses `header` roles, `progressbar` + `accessibilityValue`, and a data table as the chart's twin.
- `JadwalPicker` has `adjustable` + increment/decrement actions.
- Reduce Motion is honoured everywhere (`useGerakPelan`).
- `ChipStatus` and the calendar's ✓ do not rely on colour alone.
- The Preview play triangle is optically nudged (`paddingLeft: 6`).
- `allowFontScaling` is never turned off.
- The Apple button uses the native component.
- `IzinAI` uses `pageSheet` + a header role + labelled rows.

---
## 0. Top 15 fixes (ranked)

Escalation triggers come first. Within each severity, fixes that touch a token or shared component come first.

| # | Sev | Skill | Location | Problem | Fix (detail in the sections below) |
|---|---|---|---|---|---|
| 1 | HIGH | a11y, interface | `screens/CreateScriptScreen.tsx:791-800` (results card `<Tap dim={1}>`) | The whole results card is one `Pressable`, so it is a single accessible element on iOS. VoiceOver **cannot reach** the Calendar/Record/Edit/Delete/Copy buttons (`:812-845`) or the edit TextInputs inside it. | Make the card a `View`. Move the open/close toggle to the header (`tag` + `sasaran`) as a `Tap` with `accessibilityState={{expanded: buka}}`. See §4.1 |
| 2 | HIGH | a11y | `LoginScreen.tsx:418-420` (Kolom), `CreateScriptScreen.tsx:502,518,532,606,658,694`, `ScriptSections.tsx:41`, `RecordScreen.tsx:1490` | 10 TextInputs have no accessible name. The label is a sibling `<Text>`, so VoiceOver reads the placeholder ("Opsional", "nama@email.com", "detik"). | `accessibilityLabel={label}` plus `accessibilityHint={salah ?? bantu}` on every input. See §4.2 |
| 3 | HIGH | a11y, shadcn | `CreateScriptScreen.tsx:81` (Pill `disabled={active}`), `:105-117` (Segmented), `:470-480` (mode cards), `RecordScreen.tsx:1452,1466,1507,1526,1553`, `AkunScreen.tsx:80` | The selected state is wrong or missing. The active Pill is announced "dimmed". The selected Segmented option is a `LinearGradient`, not a button at all. The Record chips have no `selected`/`expanded`, and the Akun radiogroup has no name. | Use role `radio` + `accessibilityState={{selected}}` and drop `disabled` for the active item. Replace Create `Segmented` and Akun `Pilihan` with `components/Segmen`. See §4.3 |
| 4 | HIGH | a11y | `LoginScreen.tsx:283-291`, `CreateScriptScreen.tsx:743` | Checkboxes are announced as "button". Login has `checked` but the default role is button. Create "Simpan ke Kalender HP" has no role or state at all. | `accessibilityRole="checkbox"` + `accessibilityState={{checked}}`. See §4.4 |
| 5 | HIGH | break, type, a11y | ~40 controls with a fixed `height` (list in §6.2), plus only **4** `maxFontSizeMultiplier` across 270 `<Text>` | Large Dynamic Type (AX3–AX5 = 2.35–3.1×) clips button and input labels: 17pt × 3.1 = 53pt inside a `height: 52–56` box. Large titles (36–44pt) explode to 110–136pt. | Change `height` to `minHeight` on every text-bearing control. Add a `Teks` wrapper / `TYPE` tokens with a cap per role (display 1.2, title 1.35, chrome 1.5, body uncapped). See §6.2 |
| 6 | HIGH | native | `CalendarScreen.tsx:331`, `AkunScreen.tsx:225` | The keyboard covers inputs. Calendar detail edit mode (script + caption at the bottom of the page) and Akun "Ubah nama" have no `KeyboardAvoidingView` or `automaticallyAdjustKeyboardInsets`. | Add `automaticallyAdjustKeyboardInsets keyboardShouldPersistTaps="handled"` on both ScrollViews. See §7 |
| 7 | HIGH | a11y | `LoginScreen.tsx:112-116, 441-442, 461-494`, `CreateScriptScreen.tsx:761`, `CalendarScreen.tsx:769`, `PasswordBaru.tsx:70` | Errors and the toast are never announced. A VoiceOver user gets no feedback that the form failed or that the reset link was sent. | Call `AccessibilityInfo.announceForAccessibility(...)` when an error or toast appears, and add `accessibilityLiveRegion="polite"` (Android). See §4.5 |
| 8 | HIGH | a11y | `components/Preview.tsx:186` | The full-screen play/pause `Pressable` has no name and no role. It is the only way to play the preview. | `accessibilityRole="button" accessibilityLabel={isPlaying ? 'Jeda pratinjau' : 'Putar pratinjau'}` |
| 9 | HIGH | color, a11y | `theme.ts:108`, `CalendarScreen.tsx:989`, `MonthGrid.tsx:224/243`, `JadwalPicker.tsx:273`, `QuestScreen.tsx:416-417`, `RecordScreen.tsx:1773,1806,1921,1946`, `Preview.tsx:419,494` | **12 text pairs fail 4.5:1** (measured). Worst cases: white on `CARD_GRAD` 4.49, out-of-month dates 1.66 (tappable, styled the same as disabled), picker wheel 1.92, the Quest goal counter straddling the fill boundary at 1.09–1.20, and camera overlays 2.0–3.8 over a bright frame. | Exact replacement values are in §3.2 |
| 10 | MEDIUM | color, a11y, ds | 21 boundary pairs at 1.05–1.74:1 (§3.3), Login focus ring 2.33 (`LoginScreen.tsx:561`) | Control boundaries (checkbox, input, outline button, step, tick) fail 1.4.11. Checkboxes and tick circles are only visible once they are checked. | New token `WARNA.garisKontrol = '#7f8894'` (≥3.24 on every light background) for boundaries that identify a control, and `WARNA.fokus = '#b86a17'` (4.11) |
| 11 | MEDIUM | shadcn, ds, ui | §5: 11 primary button implementations | Primary buttons come in 5 heights (44/52/56/58/62), 3 radii (16/24/pill), 4 fills (aksenIsi, BLUE, BLUE_GRAD, OREN) and 3 label weights. Calendar fills the "+" while "Rekam" is an outline. | A `components/Tombol.tsx` with variants primary/secondary/ghost/destructive and sizes md/lg. See §5 |
| 12 | MEDIUM | shadcn, ui | `components/Tap.tsx:52` + `LoginScreen.tsx:205,352`, `CreateScriptScreen.tsx:563-570`, `Preview.tsx:305`, `PasswordBaru.tsx:75` | `Tap` has no disabled visual, so a disabled control looks active. Google/Apple have no loading spinner (only 50% opacity on the group). | In `Tap`, `rest.disabled && { opacity: 0.45 }` by default (opt-out `redupMati={false}`). `Tombol` gets a `loading` prop. See §5.3 |
| 13 | MEDIUM | a11y, native | `RecordScreen.tsx:2057` (`lenyap`) + `:1120,1133,1259,1651`; no `isReduceTransparencyEnabled` anywhere | Controls hidden while recording are only `opacity: 0`, so VoiceOver still lands on invisible "dimmed" buttons. Reduce Transparency is ignored on every translucent surface. | Add `accessibilityElementsHidden={recording}` + `importantForAccessibility`, and a `useKurangiTembus()` hook (twin of `useGerakPelan`). See §4.6 |
| 14 | MEDIUM | ui, a11y | `CreateScriptScreen.tsx:554,557`, `AkunScreen.tsx:286-291`, `CalendarScreen.tsx:644,407`, `RecordScreen.tsx:2014,1502`, `OnboardingScreen.tsx:296-299` | Touch targets under 44pt: foto "Ganti"/"Hapus foto" ~17pt, "Ubah nama" ~38, the "· ubah" date link ~36, Record chips 34, the custom ✓ button 38, onboarding dots 24. | `minHeight: TAP` / `hitSlop`. Exact numbers are in §2.1 |
| 15 | MEDIUM | ds, type, color, shadow | `theme.ts` + every screen | Tokens are drifting: **181 distinct hex** values in 328 lines, 25 font sizes (4 of them half-points), 69 raw radii, **31 non-token shadows** (including tinted shadows on white surfaces, against `theme.ts`'s own rule), and 64 `S.x ± n` sums. There are 3 different error reds, 6 accent blues, 5 creams, two different `KREM` constants, and `CARD_RADIUS 28` alongside `RADIUS.card 24`. | Add `TYPE`, `PERMUKAAN` and `S['2xl']`; consolidate per §1 |

---

## 1. Hardcoded values vs tokens  `[ds] [color] [type] [shadow] [shadcn]`

Count from `tmp/scan.js` across the 26 files:

| Category | Token available | Hardcoded found |
|---|---|---|
| Colour | `PALET`, `INK`, `WARNA`, `BLUE*` | **328 lines carrying hex, 181 distinct values** (`#fff` alone ×109) |
| Font size | none (no type token) | 236 `fontSize` declarations, **25 distinct sizes** |
| Radius | `RADIUS` (7 steps) + `CARD_RADIUS` | 69 raw `borderRadius` lines (28 distinct numbers), plus `RADIUS.chip - 4/-6/-2` |
| Spacing | `S` (4pt) + `GUTTER` | ~140 raw numbers (2, 3, 5, 6, 7, 9, 10, 14, 18, 22, 26, 30…) plus **64 `S.x ± n`** sums, which are off-scale values in disguise |
| Shadow | `SHADOW.sm/md/lg` | **31** shadows outside the tokens |

### 1.1 Colours that should map to existing tokens (or a new role token)

| Location | Before | After | Why |
|---|---|---|---|
| `CreateScriptScreen.tsx:1144`, `CalendarScreen.tsx:1342`, `HomeScreen.tsx:572` (`#b8402f`), `HomeScreen.tsx:709` (`#a33a24`) | Four different error/danger reds | `WARNA.bahaya` (`#b5452c`, 5.45 on white) | `[color]` one meaning, one colour. Three reds a few degrees apart read as a mistake |
| Error backgrounds `#fdeceb` (Create:1145), `#fdeae5` (Cal:1343), `#fbe8e3` (ChipStatus:40) | 3 values | New `WARNA.bahayaLatar: '#fbe8e3'` | Role token that does not exist yet |
| `#2470b8` (Create:1191,1251), `#1e6cbb` (Create:984), `#1c5893` (Home:750), `#2f76c9` (Cal:1332), `#1d6fc4` (JadwalPicker:256), `#3b8ee0` (App.tsx:228 spinner) | 6 accent blues | `WARNA.aksen` (text) / `WARNA.aksenIsi` (fill) | `theme.ts:122-126` says outright "there used to be five slightly different blues". They have come back |
| `#1f2937` ×6 (Create:960,1043, Cal popupJudul, JadwalPicker:255/274/275, Akun) | Raw | `INK.title` | Same value as the token. Use the token |
| `#3b4553` (Create secBody) | Raw | `INK.body` | Same value |
| `#2b3440` ×10, `#3a3f45` ×5, `#3a4653` ×4, `#26262e` ×3, `#3d3a34` ×4, `#4a5560`, `#5b6376`, `#3f3f4d`, `#2c2f5a` | 9 extra "near-title" neutrals | `INK.title` or `INK.body` | `[color]` a neutral ramp has one step per role, not nine |
| `#f4f6f9` (Akun, Cal, Dashboard `LATAR`), `#f6faff` (Create), `#f7f9fc`, `#f8f9fc`, `#eef2f7` ×6 | Light surfaces | New `PERMUKAAN = { layar:'#f4f6f9', kartu:'#ffffff', redam:'#f7f9fc', isian:'#eef2f7' }` | Surface roles don't exist yet, so every screen picks its own |
| Creams: `PALET.bg #f5f2ec`, Login `#f7f3ea`, Splash `#f4f1ea` (App.tsx:227), Onboarding `KREM #fbf8f3` (Onb:35), Quest `KREM #f9e1b5` (Quest:22) | 5 creams, two of them **both named `KREM`** with different values | `PERMUKAAN.krem = PALET.bg`. Rename Quest's to `BUKIT` (it is a hill colour) | `[ds]` naming collision |
| `BIRU = '#6f9edb'` declared in LoginScreen.tsx:50 and OnboardingScreen.tsx:33 and never used (comment only) | Dead constants | Delete | `[interface]` cheapest fix is deletion |
| Category colours `WARNA_KATEGORI` (Cal:111-117) | Local to one screen | Move to `theme.ts` as `KATEGORI_WARNA` | Used by detail and timeline. A future Create preview would need them |

### 1.2 Shadows outside `SHADOW.sm/md/lg`  `[shadow]`

`theme.ts:146-151` sets the rule: white surfaces use the neutral SHADOW, and only coloured buttons may carry a shadow in their own colour. These break the rule (tinted shadows on white or near-white surfaces):

| Location | Surface | Before | After |
|---|---|---|---|
| `BackButton.tsx:55` | white `#fbfdff` | `0 6px 16px -4px rgba(45,90,140,.28)` | `SHADOW.sm` |
| `BackButton.tsx:65` | white `#fbfaf6` | `rgba(120,100,70,.24)` | `SHADOW.sm` |
| `CalendarScreen.tsx:950` | sheet `#f4f6f9` | `rgba(60,90,130,.45)` | `SHADOW.md` (upward variant: keep the y-offset negative but neutral `rgba(0,0,0,.06)`) |
| `CalendarScreen.tsx:1211` | white fact chip | `rgba(0,0,0,.32)` custom | `SHADOW.sm` |
| `QuestScreen.tsx:277` | streak badge `#fffdf8` | brown tint | `SHADOW.sm` |
| `QuestScreen.tsx:299` | white board | brown tint | `SHADOW.md` (upward) |
| `QuestScreen.tsx:314` | white Kalender button | purple tint | `SHADOW.sm` |
| `HomeScreen.tsx:51` (`TODAY_STYLE`) | `#eaf3f9` chip | blue tint | `SHADOW.sm` (selection is already carried by the border and dot) |
| `RecordScreen.tsx:1789`, `Preview.tsx:466`, `TabBar.tsx:73/84` | dark surfaces on camera/dark bar | custom black | OK to keep (dark context), but name them `SHADOW.gelap` in theme |
| Coloured-button shadows: `HomeScreen.tsx:457,598,667,721`, `LoginScreen.tsx:615`, `OnboardingScreen.tsx:405,417`, `CreateScriptScreen.tsx:1113,1122,1158`, `CalendarScreen.tsx:986,1050,1096,1146,1156`, `MonthGrid.tsx:218`, `QuestScreen.tsx:375`, `KartuSegera.tsx:83,141,164` | Coloured fills | 19 hand-tuned glow strings | Allowed by the rule, but they should be 2 tokens: `SHADOW.isi(rgb)` = `0 12px 26px -12px rgba(rgb,.45)` and `SHADOW.pilih` = `0 6px 14px -4px rgba(33,120,206,.5)` |
| `LoginScreen.tsx:615` | **OREN/BLUE button**, shadow is brown | `rgba(120,90,40,.55)` on a blue "Masuk" button | Brown glow under a blue button. Use the `SHADOW.isi` of the fill |

### 1.3 Radius  `[ds] [ui]`

| Location | Before | After |
|---|---|---|
| `theme.ts:93` `CARD_RADIUS = 28` vs `RADIUS.card = 24` | Two "card" radii. Home cards are 28, every other card is 24 | One value. Make `CARD_RADIUS = RADIUS.card` (or raise `card` to 28 everywhere) |
| `LoginScreen.tsx:552` `16`, `:564` `12`, `:578` `8`, `:610,628` `999` | Raw | `RADIUS.field`, `RADIUS.chip`, `RADIUS.chip - 4` → new `RADIUS.mini: 8`, `RADIUS.pill` |
| `RecordScreen.tsx` `RADIUS.chip - 4` (8), `- 6` (6), `- 2` (10) ×7 | Token arithmetic | Add `RADIUS.mini: 8`, `RADIUS.mikro: 6` |
| `QuestScreen.tsx:294-295` `34`, `TabBar.tsx:67` `44` | Off-ladder | `RADIUS.sheet` (30) for the board. TabBar 44 is fine as a pill but it should be `RADIUS.pill` |
| `CalendarScreen.tsx:1105` shotTag `10`, countPill `8`, Quest goalTrack `10`, `ScriptSections.tsx:239` `12` vs Cal override `14` | Raw | `RADIUS.mini` / `RADIUS.chip` |
| `AkunScreen.tsx:470` inputNama `RADIUS.chip` (12) | Login, Create and PasswordBaru inputs use 16 | `RADIUS.field` |

### 1.4 Spacing  `[layout] [ds]`

- `S.lg + 2` (18), `S.xl + 2` (22), `S.xxl - 4` (24), `S.md + 2` (14), `S.xs + 2` (6) appear 64 times. The scale lacks **24** and **6**, so add `S['2xs']: 6` and `S['2xl']: 24` (keep `xxl: 28` so nothing else moves) and replace the sums.
- `GUTTER` is documented as "never override per screen", but it is overridden in `LoginScreen.tsx:514` (26), `PasswordBaru.tsx:84` (`GUTTER + 6`), `OnboardingScreen.tsx` padX 24/26 and `pilWrap` 28, `QuestScreen.tsx:292` board `marginHorizontal: 14` (+ `paddingHorizontal: 20` = 34 effective), and `RecordScreen.tsx:2112` (24). Either rename it to `GUTTER.konten` and add `GUTTER.form = 26`, or align these screens to 20.
- Near-miss rhythm on Home: the hero has `marginTop: 26` (`HomeScreen.tsx:447`) while sections use `S.xxl` (28), and the hero padding is 26/24/22. Use `S.xxl` / `S.xl`.

### 1.5 Type scale actually used  `[type]`

Every `fontSize`, with the roles observed:

| Size | ×uses | Weights seen | Line-heights seen | Role(s) in code |
|---|---|---|---|---|
| 44 | 1 | xbold | 46 | Calendar sheet title |
| 38 | 1 | xbold | 44 | Dashboard title |
| 36 | 2 | xbold | 38, 40 | Home hero, streak number |
| 32 | 4 | xbold, bold | 34, 37 | Login title, Quest/Rekam card titles, KartuSegera |
| 31 | 1 | xbold | – | Home "Jadwalmu" |
| 30 | 5 | xbold | 32, 34 | Akun title, Cal detail title, Quest streak, Dashboard |
| 28 | 4 | xbold, bold | 32, 34, 40 | dashNum, watermark, PasswordBaru |
| 26 | 3 | regular, xbold, bold | 30, 32 | Cal "+", Quest board title, IzinAI title |
| 24 | 3 | xbold | 30 | dashJudul, Record empty state |
| 22, 21, 20 | 4 | xbold, semibold | 32 | Record prompter body, Akun avatar, picker |
| 19 | 8 | xbold, semibold, bold | 22 | CTA label (Create), timeline title, popup title, Onboarding pill |
| 18 | 5 | xbold | 22, 24 | hello, Quest section, Akun name |
| 17 | 8 | semibold, xbold | 22 | CTA labels (Login/Onb/PasswordBaru/IzinAI), strip date |
| 16 | 13 | xbold, semibold, bold, regular | – | form labels, row labels, inputs (PasswordBaru/Akun) |
| **15.5** | 4 | bold, xbold | – | Quest task, JadwalPicker chip, Preview ghost, MonthGrid month |
| 15 | 28 | all | 19, 22 | inputs (Login/Create), chips, secondary buttons |
| **14.5** | 7 | xbold, bold | 22 | mode titles, captions, done button |
| 14 | 30 | all | 19–22 | body copy of scripts, row text |
| **13.5** | 12 | semibold, bold, regular | 19–21 | tags, warnings, hook |
| 13 | 43 | all | 16–19 | meta, labels, chips, buttons |
| **12.5** | 15 | regular, medium, semibold, bold | 17, 19 | Login helper/links, timer, tool buttons |
| 12 | 24 | semibold, bold | 15–17 | chips, section labels (uppercase), notes |
| 11 | 6 | bold | 14 | badges, count pills, chart axis |

Findings:
- **25 sizes, 4 of them half-points** (38 uses). Half-points are indistinguishable from their neighbours and only exist because there is no scale. `[type]` "Fewer sizes".
- **Body copy is 14–15pt; iOS HIG body is 17.** The script text the user actually reads (`secBody` 14, `captionIsi` 14.5, `detailSecBody` 14) and every input (15) sit below Body. 11pt is the floor and it is respected.
- The same role gets different weights: the primary CTA label is semibold 17 (Login/Onboarding/PasswordBaru/IzinAI), xbold 19 (Create), xbold 16 (Preview/Record) and xbold 15 (Calendar popup, Akun).
- Line-height is missing on most multi-line text (no `lineHeight` on ~60% of declarations). Detail titles at 30 can wrap to 2–3 lines with RN's default leading.
- Heading levels don't descend consistently. Home `sectionTitle` 31 is bigger than the Home `dashJudul` 24 card header below it, which is fine, but Calendar `sheetTitle` 44 > Dashboard 38 > Akun 30 for the same role ("screen title").

**Proposed consolidated scale** (HIG text styles mapped to Plus Jakarta; put this in `theme.ts`):

```ts
import type { TextStyle } from 'react-native';

/** Satu tangga ukuran. Nama = peran (HIG), bukan angka. */
export const TYPE = {
  display:    { fontFamily: FONT.extrabold, fontSize: 36, lineHeight: 40, letterSpacing: -0.8 }, // hero, angka streak
  largeTitle: { fontFamily: FONT.extrabold, fontSize: 32, lineHeight: 36, letterSpacing: -0.6 }, // judul layar (Akun/Dashboard/Kalender/Login), judul kartu bento
  title1:     { fontFamily: FONT.extrabold, fontSize: 28, lineHeight: 32, letterSpacing: -0.5 }, // judul detail, angka dashboard
  title2:     { fontFamily: FONT.extrabold, fontSize: 22, lineHeight: 28, letterSpacing: -0.3 }, // kepala kartu, layar kosong
  title3:     { fontFamily: FONT.extrabold, fontSize: 19, lineHeight: 24, letterSpacing: -0.2 }, // judul seksi, judul timeline, judul popup
  headline:   { fontFamily: FONT.bold,      fontSize: 17, lineHeight: 22 },                      // label tombol utama (SATU bobot)
  body:       { fontFamily: FONT.regular,   fontSize: 17, lineHeight: 24 },                      // isi script, caption, SEMUA TextInput
  callout:    { fontFamily: FONT.semibold,  fontSize: 16, lineHeight: 21 },                      // label baris, label borang
  subhead:    { fontFamily: FONT.semibold,  fontSize: 15, lineHeight: 20 },                      // chip, tombol sekunder, nilai baris
  footnote:   { fontFamily: FONT.medium,    fontSize: 13, lineHeight: 18 },                      // meta, petunjuk, tautan kecil
  caption:    { fontFamily: FONT.bold,      fontSize: 12, lineHeight: 16 },                      // lencana, label seksi uppercase (+letterSpacing 0.5)
  caption2:   { fontFamily: FONT.bold,      fontSize: 11, lineHeight: 14 },                      // angka lencana, sumbu chart (lantai)
} as const satisfies Record<string, TextStyle>;

/** Batas Dynamic Type per peran: judul besar tumbuh lebih sedikit (HIG), isi bebas. */
export const SKALA_MAKS: Record<keyof typeof TYPE, number | undefined> = {
  display: 1.2, largeTitle: 1.2, title1: 1.3, title2: 1.35, title3: 1.5,
  headline: 2, body: undefined, callout: 2, subhead: 2, footnote: 2, caption: 1.6, caption2: 1.4,
};
```

Mapping: 44/38/32/31/30 → `largeTitle`; 28/26/24 → `title1`/`title2`; 22/21/20/19/18 → `title2`/`title3`; 17 → `headline`/`body`; 16 → `callout`; 15.5/15/14.5 → `subhead`; 14 body copy → `body` (17: **design decision**, it makes script cards taller); 13.5/13/12.5 → `footnote`; 12 → `caption`; 11 → `caption2`. The result is 25 sizes → 11. The Record prompter (`blokBody` 22/32) stays its own token, `TYPE.prompter`, because it is read from a distance.

---

## 2. UI polish: hit areas, concentric radius, optical alignment  `[ui] [a11y]`

### 2.1 Touch targets under 44×44pt (effective size = box + `hitSlop`)

| Sev | Location | Effective | Before | After |
|---|---|---|---|---|
| MEDIUM | `CreateScriptScreen.tsx:554` "Ganti", `:557` "Hapus foto" | ~17pt tall (text only, no style) | `<Tap onPress=…>` | `<Tap style={{ minHeight: TAP, justifyContent: 'center', paddingHorizontal: S.sm }} …>`. The destructive "Hapus foto" sits 16pt away from "Ganti", so a miss swaps the action |
| MEDIUM | `CalendarScreen.tsx:644` date "… · ubah" | ~20 + 16 = 36 | `hitSlop={8}` | `style={{ minHeight: TAP, justifyContent: 'center' }}` (keep hitSlop) |
| MEDIUM | `AkunScreen.tsx:286-291` "Ubah nama" | ~19 + 20 = 39 | `hitSlop={10}` | `style={{ minHeight: TAP, justifyContent: 'center' }}` |
| MEDIUM | `RecordScreen.tsx:2014-2020` setting chips (`BAR_H - S.sm` = 34) | 34 | no hitSlop | `hitSlop={{ top: 5, bottom: 5 }}` on each chip (bar is 42, so the slop stays inside the bar) |
| MEDIUM | `RecordScreen.tsx:1502` custom-duration ✓ (`customOk` 26) | 26 + 12 = 38 | `hitSlop={6}` | `hitSlop={9}` (=44) |
| LOW | `CalendarScreen.tsx:407` "Sebulan/Perkecil" | ~25 + 16 = 41 | `paddingVertical: 4` | `minHeight: TAP` on `styles.buka` (`:1043`) |
| LOW | `DashboardScreen.tsx:185` "Balik ke …" | ~26 + 16 = 42 | `paddingVertical: S.xs` | `minHeight: TAP` on `balikSekarang` (`:423`) |
| LOW | `OnboardingScreen.tsx:296-299` pagination dots (8×8 + 8) | 24 | `hitSlop={8}` | Dots are 15pt apart, so 44pt can't fit without overlap. Make the row one `adjustable` element (see §4.7) and keep the dot taps as a bonus with `hitSlop={{ top: 18, bottom: 18, left: 3, right: 3 }}`. "Lanjut" remains the primary path |
| LOW | `HomeScreen.tsx:549-557` week strip (7 cells, `gap: 6`) | ~35pt wide at 320pt | `gap: S.xs + 2` | Accept (calendar density, same as iOS Calendar), but use `gap: 0` with inner padding so there are no dead zones between cells |
| OK | BackButton 48, TabBar 56, Segmen kecil 34+12, Record roundBtn 42+16, ubah/speed 30+16, Preview fine 34+12, iconBtn/toolBtn/editBtn 44, Login links `minHeight: 44` | ≥44 | – | – |

### 2.2 Concentric radius (outer = inner + padding)

| Sev | Location | Outer / padding / inner | Expected inner | Fix |
|---|---|---|---|---|
| LOW | `CreateScriptScreen.tsx:1083-1086` `fotoPreview` inside `fotoWrap` (`:1073`) | 20 / 12 / 14 (`RADIUS.control`) | 8 | `borderRadius: RADIUS.panel - S.md` (8) |
| LOW | `CreateScriptScreen.tsx:1181` `tag` at the top-left corner of the results `card` (`:1165`) | 24 / 18 / 12 | 6 | `borderRadius: RADIUS.card - 18` (6), or make the card padding 12 so `chip` 12 fits |
| LOW | `CalendarScreen.tsx` `popup` (24) / `popupIsi` padding 20 / pill Simpan in the bottom-right corner | 24 / 20 / pill | 4 | Acceptable: a pill near a corner reads fine. Flagged only for consistency |
| LOW | `RecordScreen.tsx` `panel` (24) with `ubahBtn`/`speedBtn` at inset 6 (radius 15) | 24 / 6 / 15 | 18 | Circle inside the corner: fine visually |
| OK | `Segmen` 16/4/12, Akun & Create segment 16/4/12, Record `bar` 12/4/8, `customBox` 8, TabBar 36(pill)/8/28, Home avatar 26/2/24, Onboarding pill-in-pill | match | – | Keep. These show the rule is known |

`[ds]` The card ladder itself is split: `CARD_RADIUS 28` on Home and `RADIUS.card 24` elsewhere (§1.3). Same component family, two shapes.

### 2.3 Optical alignment and icons

| Sev | Location | Issue | Fix |
|---|---|---|---|
| LOW | `CalendarScreen.tsx:597,809` `+` button | A text glyph "+" (`addText` regular 26/30) is used as the icon. Font metrics put it ~1–2pt low and its weight doesn't match the 2px stroke icons elsewhere | `<StrokeIcon name="plus" size={24} color="#fff" strokeWidth={2.4} />` (already used in Home `:135`) |
| LOW | `LoginScreen.tsx:202-203` back chevron drawn with borders (`panah` 10×10 rotated) | A second back-arrow implementation. It differs from `BackButton` (StrokeIcon `back` 24 in a 48 circle) | Use `StrokeIcon name="back"` with the same 44 box (keep the borderless look) |
| LOW | `LoginScreen.tsx:293,586` checkbox tick drawn with borders; Create uses `CheckIcon` (`:745`) | Two tick implementations | `CheckIcon size={14} color="#fff"` |
| LOW | Stroke weights: `BackButton` 2.6, Home plus 2.2, `Detail` chevron 2.4, Record icons 1.8–2.6 next to bold 12–13 text | `[ui]` "one stroke per icon set" | 2px default; 2.4 only beside extrabold ≥17 |
| OK | `Preview.tsx:364` play triangle `paddingLeft: 6`, Dashboard rotates the icon rather than the button (`:179`) | Optical nudges are already applied | – |

### 2.4 Borders vs shadows

- Many cards carry **both** a 1–1.5px light border and `SHADOW.sm/md`: `CreateScriptScreen.tsx:1165` card, `CalendarScreen.tsx` `detailScript`, `caption`, `fact`. `SHADOW.sm/md` already include a 1px ring (`0 0 0 1px rgba(…,.06–.08)`), so the border doubles the edge. `[ui]` "shadows for elevation, borders for structure": drop `borderWidth`/`borderColor` there and keep it only on the open/selected state (`cardOn`).

---

## 3. Contrast (measured)  `[color] [a11y]`

These figures are computed with `tmp/contrast.js`: WCAG 2.x relative luminance, with every rgba layer composited over the background it actually renders on. Thresholds: body text 4.5:1, large text (≥24pt regular / ≥18.66pt bold) 3:1, UI boundaries and icons (WCAG 1.4.11) 3:1. Camera overlays are measured against the **worst case, a pure white video frame**, because the scrim sits over live video. **Result: 37 failing pairs (12 text, 25 non-text), plus 17 pairs passing with less than 0.1 headroom.**

### 3.1 Full table

| Pair | Kind | Ratio | Need | Result | Location |
|---|---|---|---|---|---|
| Create input fill white vs page #f6faff | ui | 1.05:1 | 3:1 | **FAIL** | CreateScriptScreen.tsx:991 |
| Quest goalValue #5b6376 over PURPLE fill | text | 1.09:1 | 4.5:1 | **FAIL** | QuestScreen.tsx:416 |
| Create input border #e8eef5 vs #f6faff | ui | 1.11:1 | 3:1 | **FAIL** | CreateScriptScreen.tsx:990 |
| Home day card fill white vs cream bg | ui | 1.12:1 | 3:1 | **FAIL** | HomeScreen.tsx:47 |
| Cal toolBtn border #e2e9f1 on #f4f6f9 | ui | 1.13:1 | 3:1 | **FAIL** | CalendarScreen.tsx:1361 |
| Home day border #eae3d6 vs bg | ui | 1.14:1 | 3:1 | **FAIL** | HomeScreen.tsx:47 |
| Create pillOff border #e4ebf2 vs #f6faff | ui | 1.15:1 | 3:1 | **FAIL** | CreateScriptScreen.tsx:1109 |
| Quest goalValueOn white over empty track | text | 1.20:1 | 4.5:1 | **FAIL** | QuestScreen.tsx:417 |
| Login input border #e7ded0 vs #f7f3ea | ui | 1.20:1 | 3:1 | **FAIL** | LoginScreen.tsx:554 |
| IzinAI kotak hairline #e7ded0 vs #f7f3ea | ui | 1.20:1 | 3:1 | **FAIL** | IzinAI.tsx:114 |
| Home weekBtn border #cfe0ea vs bg | ui | 1.21:1 | 3:1 | **FAIL** | HomeScreen.tsx:544 |
| Akun chip border #e1e7ee | ui | 1.25:1 | 3:1 | **FAIL** | AkunScreen.tsx:524 |
| Quest stepTodo border #e4e6ee | ui | 1.25:1 | 3:1 | **FAIL** | QuestScreen.tsx:376 |
| Login google border #e2d8c7 vs #f7f3ea | ui | 1.27:1 | 3:1 | **FAIL** | LoginScreen.tsx:630 |
| Quest goalTick #cdd2de on #eef0f6 | ui | 1.33:1 | 3:1 | **FAIL** | QuestScreen.tsx:224 |
| Quest tick border #dcdfe9 | ui | 1.33:1 | 3:1 | **FAIL** | QuestScreen.tsx:353 |
| Create fotoBtn dashed #c6ddf2 vs #f6faff | ui | 1.33:1 | 3:1 | **FAIL** | CreateScriptScreen.tsx:1069 |
| Create iconBtn/copy/done border #cfe0f2 | ui | 1.35:1 | 3:1 | **FAIL** | CreateScriptScreen.tsx:1200 |
| Onboarding inactive dot | ui | 1.43:1 | 3:1 | **FAIL** | OnboardingScreen.tsx:389 |
| Create checkbox border #c9d6e2 | ui | 1.48:1 | 3:1 | **FAIL** | CreateScriptScreen.tsx:1037 |
| Cal recordBtn border #cdd5de | ui | 1.48:1 | 3:1 | **FAIL** | CalendarScreen.tsx:1132 |
| Login checkbox border #ddd2c1 | ui | 1.49:1 | 3:1 | **FAIL** | LoginScreen.tsx:580 |
| Cal timeline node border #a9cef0 | ui | 1.64:1 | 3:1 | **FAIL** | CalendarScreen.tsx:1071 |
| Cal out-of-month date #c4c9d0 (tappable) | text | 1.66:1 | 4.5:1 | **FAIL** | CalendarScreen.tsx:989 |
| MonthGrid out-of-month (enabled) #c4c9d0 | text | 1.66:1 | 4.5:1 | **FAIL** | MonthGrid.tsx:224 |
| Quest gift icon #c3c7d2 | ui | 1.69:1 | 3:1 | **FAIL** | QuestScreen.tsx:180 |
| Cal detail dots 30% (Fashion) on #6fb0f0 | ui | 1.74:1 | 3:1 | **FAIL** | CalendarScreen.tsx:1216 |
| JadwalPicker wheel #aab4c0 19 on #f1f5f9 | text | 1.92:1 | 4.5:1 | **FAIL** | JadwalPicker.tsx:273 |
| Preview timeCut #8fd0ff on black45/WHITE | text | 2.02:1 | 4.5:1 | **FAIL** | Preview.tsx:419 |
| Login focus ring OREN vs white | ui | 2.33:1 | 3:1 | **FAIL** | LoginScreen.tsx:561 |
| MonthGrid dark out-of-month white30/black88 | text | 2.71:1 | 4.5:1 | **FAIL** | MonthGrid.tsx:243 |
| Preview hint white90 on black45/WHITE | text | 3.03:1 | 4.5:1 | **FAIL** | Preview.tsx:494 |
| Rec sourceMeta white92/black45/WHITE video | text | 3.10:1 | 4.5:1 | **FAIL** | RecordScreen.tsx:1773 |
| Rec panelKosongSub white60 on black60/WHITE | text | 3.22:1 | 4.5:1 | **FAIL** | RecordScreen.tsx:1946 |
| Rec timer white on black45/WHITE video | text | 3.35:1 | 4.5:1 | **FAIL** | RecordScreen.tsx:1806 |
| Rec prompter visual white70 on black60/WHITE | text | 3.76:1 | 4.5:1 | **FAIL** | RecordScreen.tsx:1921 |
| white on CARD_GRAD end #2178d2 (active timeline card) | text | 4.49:1 | 4.5:1 | **FAIL** | theme.ts:108 / CalendarScreen.tsx:1120-1122 |
| OREN_TEKS 32 bold on #f7f3ea | large | 3.01:1 | 3:1 | PASS (no headroom) | LoginScreen.tsx:544 |
| Home questTitle #ab7722 32 on oren | large | 3.02:1 | 3:1 | PASS (no headroom) | HomeScreen.tsx:604 |
| Quest streakNum #ce821f 30 on #fffdf8 | large | 3.02:1 | 3:1 | PASS (no headroom) | QuestScreen.tsx:279 |
| white heroTitle 36 on PALET.biru | large | 3.15:1 | 3:1 | PASS | HomeScreen.tsx:465 |
| Chart direkam #eb6834 bar | ui | 3.20:1 | 3:1 | PASS | ChartBatang.tsx:35 |
| Home avatar #8d7a4f 20xb on #e7e3db | large | 3.26:1 | 3:1 | PASS | HomeScreen.tsx:423 |
| Rec roundBtn icon on black45/WHITE | ui | 3.35:1 | 3:1 | PASS | RecordScreen.tsx:1767 |
| Home rekamTitle #17708a 32 on ijo | large | 4.18:1 | 3:1 | PASS | HomeScreen.tsx:669 |
| white on BLUE_GRAD light end | text | 4.50:1 | 4.5:1 | PASS (no headroom) | theme.ts:106 |
| Cat Fashion teks on #3a83d8 | text | 4.52:1 | 4.5:1 | PASS (no headroom) | CalendarScreen.tsx:114 |
| white on BLUE_SOFT light end | text | 4.52:1 | 4.5:1 | PASS (no headroom) | theme.ts:107 |
| Create pillInput placeholder #fff on BLUE_SOFT | text | 4.52:1 | 4.5:1 | PASS (no headroom) | CreateScriptScreen.tsx:611 |
| white on BLUE | text | 4.52:1 | 4.5:1 | PASS (no headroom) | theme.ts:100 |
| Cal BLUE "Sebulan" 13 on white | text | 4.52:1 | 4.5:1 | PASS (no headroom) | CalendarScreen.tsx:1044 |
| Home questSub #7e6028 12 on oren | text | 4.54:1 | 4.5:1 | PASS (no headroom) | HomeScreen.tsx:613 |
| Home dayNum #8e6724 19 semibold on #eaf3f9 | text | 4.54:1 | 4.5:1 | PASS (no headroom) | HomeScreen.tsx:579 |
| Home dayName #377689 on today #eaf3f9 | text | 4.54:1 | 4.5:1 | PASS (no headroom) | HomeScreen.tsx:578 |
| Create tagText #2470b8 on #e8f2fd | text | 4.54:1 | 4.5:1 | PASS (no headroom) | CreateScriptScreen.tsx:1191 |
| white on WARNA.aksenIsi | text | 4.55:1 | 4.5:1 | PASS (no headroom) | theme.ts:134 |
| Create warn #946719 on #fdf4e2 | text | 4.56:1 | 4.5:1 | PASS (no headroom) | CreateScriptScreen.tsx:1133 |
| Quest goalValueOn white on GREEN | text | 4.57:1 | 4.5:1 | PASS (no headroom) | QuestScreen.tsx:417 |
| Home progressText on fill #e5ac3c | text | 4.58:1 | 4.5:1 | PASS (no headroom) | HomeScreen.tsx:629 |
| WARNA.bahaya on #fbe8e3 | text | 4.61:1 | 4.5:1 | PASS | ChipStatus.tsx:40 |
| Cal captionTag #2f76c9 on white | text | 4.61:1 | 4.5:1 | PASS | CalendarScreen.tsx:1332 |
| Home weekBtn icon #3b7d92 on white | ui | 4.63:1 | 3:1 | PASS | HomeScreen.tsx:174 |
| WARNA.aksen 11pt on #e3eefb (count pill) | text | 4.63:1 | 4.5:1 | PASS | CalendarScreen.tsx:1002 |
| Cal error #b4472f on #fdeae5 | text | 4.66:1 | 4.5:1 | PASS | CalendarScreen.tsx:1342 |
| WARNA.sukses on #dcf3e4 | text | 4.70:1 | 4.5:1 | PASS | ChipStatus.tsx:38 |
| white 14 on heroSearch navy29% over biru | text | 4.73:1 | 4.5:1 | PASS | HomeScreen.tsx:472 |
| Quest sectionTag PURPLE 12 on #eceefb | text | 4.76:1 | 4.5:1 | PASS | QuestScreen.tsx:338 |
| Cat Home aksen on white | text | 4.80:1 | 4.5:1 | PASS | CalendarScreen.tsx:117 |
| INK.muted on #eef2f7 (Segmen unselected) | text | 4.81:1 | 4.5:1 | PASS | Segmen.tsx:74 |
| INK.muted on PALET.bg | text | 4.84:1 | 4.5:1 | PASS | theme.ts:119 |
| INK.muted on #f7f3ea | text | 4.88:1 | 4.5:1 | PASS | LoginScreen.tsx:545 |
| WARNA.tautan on #f7f3ea | text | 4.92:1 | 4.5:1 | PASS | LoginScreen.tsx:571 |
| INK.muted on #f4f6f9 | text | 4.99:1 | 4.5:1 | PASS | AkunScreen.tsx:499 |
| Create error #b0402c on #fdeceb | text | 5.08:1 | 4.5:1 | PASS | CreateScriptScreen.tsx:1144 |
| BackButton icon #5a6b7a on #fbfdff | ui | 5.39:1 | 3:1 | PASS | BackButton.tsx:31 |
| INK.muted on white | text | 5.40:1 | 4.5:1 | PASS | theme.ts:119 |
| Create placeholder muted on white | text | 5.40:1 | 4.5:1 | PASS | CreateScriptScreen.tsx:507 |
| Home helloSub #67625a on bg | text | 5.41:1 | 4.5:1 | PASS | HomeScreen.tsx:434 |
| COKLAT on #f7f3ea | text | 5.42:1 | 4.5:1 | PASS | LoginScreen.tsx:548 |
| WARNA.aksen on white | text | 5.44:1 | 4.5:1 | PASS | theme.ts:132 |
| Home dayBadge white 11 on #b8402f | text | 5.51:1 | 4.5:1 | PASS | HomeScreen.tsx:577 |
| labelDiOren on OREN | text | 5.53:1 | 4.5:1 | PASS | LoginScreen.tsx:311 |
| Cat Gadget aksen on white | text | 5.65:1 | 4.5:1 | PASS | CalendarScreen.tsx:116 |
| Rec chip white on black60/WHITE | text | 5.74:1 | 4.5:1 | PASS | RecordScreen.tsx:2027 |
| labelDiOren on PALET.pro | text | 6.21:1 | 4.5:1 | PASS | HomeScreen.tsx:732 |
| Home pil #1d5f66 on white85/ijo | text | 6.97:1 | 4.5:1 | PASS | HomeScreen.tsx:698 |
| INK.body on white | text | 9.71:1 | 4.5:1 | PASS | theme.ts:118 |
| INK.title on #f4f6f9 | text | 13.56:1 | 4.5:1 | PASS | theme.ts:117 |
| TabBar inactive icon | ui | 13.87:1 | 3:1 | PASS | TabBar.tsx:55 |

Candidates:
#7f8894 vs #ffffff 3.59
#7f8894 vs #f6faff 3.42
#7f8894 vs #f7f3ea 3.24
#b86a17 vs #ffffff 4.11
#636b74 vs #f1f5f9 4.93
#1f74c9 (w) vs #1f74c9 4.77
#0c72c6 (w) vs #0c72c6 4.96
white on black 0.55 over white video 4.76
white on black 0.6 over white video 5.74
white on black 0.62 over white video 6.20

### 3.2 Text failures: exact fixes (HIGH, escalation trigger "text contrast fails")

| Location | Before (ratio) | After (ratio) |
|---|---|---|
| `theme.ts:108` `CARD_GRAD` (white tlMeta/tlHook on the active timeline card, `CalendarScreen.tsx:1120-1122`) | `['#0e79d0', '#2178d2']` (4.49 at the light end) | `['#0c72c6', '#1f74c9']` (4.96 / 4.77) |
| `CalendarScreen.tsx:989` `dateTextMuted` (out-of-month dates are **tappable**) | `#c4c9d0` (1.66) | `INK.muted` (5.40). Keep `#c4c9d0` only for genuinely disabled days |
| `MonthGrid.tsx:167,224` `luar \|\| mati` share `angkaRedup` | Enabled and disabled look identical (1.66) | Split: `luar` → `INK.muted`; `mati` → `#c4c9d0` + `accessibilityState.disabled` (already set at `:147`). Dark variant `:243` white .3 (2.71) → `rgba(255,255,255,.62)` for `luar` |
| `JadwalPicker.tsx:273` unselected wheel values | `#aab4c0` 19 semibold on `#f1f5f9` (1.92) | `INK.muted` (4.93). Hierarchy is kept by `angkaOn` 21 xbold `#1f2937` |
| `QuestScreen.tsx:216-219, 416-417` goal counter centred **inside** the track, switching colour at `pct > 55` | Text straddles the fill edge: grey on purple 1.09, white on grey 1.20 | Move the counter out of the bar: `<Text style={styles.goalValue}>{now}/{target}</Text>` beside `goalTitle` (`#5b6376` on `#f8f9fc` = 5.71). Bar height 20 → 8 |
| `RecordScreen.tsx:1767,1800` roundBtn / timer scrim `rgba(0,0,0,.45)` | white text 3.35 on a bright frame | `rgba(0,0,0,.6)` (5.74) |
| `RecordScreen.tsx:1773` `sourceMeta` white .92 on the top scrim | 3.10 | `#fff` + `textShadowColor: 'rgba(0,0,0,.6)', textShadowRadius: 4`, or put the title in a `rgba(0,0,0,.6)` pill |
| `RecordScreen.tsx:1921` prompter `visual` white .7; `:1946` `panelKosongSub` white .6 (panel `.6`) | 3.76 / 3.22 | `rgba(255,255,255,.85)` (4.69) |
| `Preview.tsx` bottom scrim `.45`; `:494` hint white .9; `:419` `timeCut` `#8fd0ff` | 3.03 / 2.02 | Bottom scrim `rgba(0,0,0,.62)` → hint 5.03; `timeCut` `#bfe4ff` (4.65) |

### 3.3 Non-text failures: one token fixes most of them (MEDIUM)

WCAG 1.4.11 applies where the boundary is what identifies the control: an unchecked checkbox, an empty tick circle, an unselected chip whose only shape is its border, an input whose white fill matches the page. Purely decorative separators are exempt and can stay light.

```ts
// theme.ts  (WARNA)
/** Tepi yang NGASIH TAU ini kontrol: kotak centang kosong, lingkaran tick,
 *  chip/pil belum dipilih, kotak isian. ≥3:1 di semua latar terang
 *  (3.59 putih, 3.42 #f6faff, 3.24 #f7f3ea). Garis pemisah TETAP pakai abu muda. */
garisKontrol: '#7f8894',
/** Cincin fokus kotak isian di layar krem: OREN cuma 2.33:1. */
fokus: '#b86a17',
```

Apply to: `LoginScreen.tsx:580` and `CreateScriptScreen.tsx:1037` (checkbox), `QuestScreen.tsx:353` (tick), `:376` (stepTodo), `:224` (empty goal tick icon), `:180` (gift icon), `AkunScreen.tsx:524` (chip), `CreateScriptScreen.tsx:1109` (pillOff), `:990` (input border, or set the input fill to a 3:1-distinct surface), `LoginScreen.tsx:554` and `PasswordBaru.tsx:94` (input), `CalendarScreen.tsx:1132` (outline "Rekam" button), `:1071` (timeline node), `LoginScreen.tsx:561` (focus `borderColor: WARNA.fokus`), `OnboardingScreen.tsx:389` (inactive dots → `rgba(120,110,95,.6)`), `CalendarScreen.tsx:1216` (detail dots: opacity .3 → .55).

Keep light (decorative): `AkunScreen.tsx:514` hairline, `IzinAI.tsx:114/122`, `HomeScreen.tsx:47` day border (the day chip is identified by its text, and today by the dot), `CreateScriptScreen.tsx:1200` iconBtn border (the icon itself passes).

### 3.4 Zero-headroom pairs (LOW, Fragile)

17 pairs pass by less than 0.1. The core fills (`BLUE` 4.52, `BLUE_GRAD` 4.50, `aksenIsi` 4.55, `BLUE_SOFT` 4.52) and several hand-tuned pastel labels sit exactly on the line. Any nudge to a hex, a gradient midpoint (RN interpolates in sRGB, so the midpoint is darker, which is fine) or anti-aliasing at 12–13pt drops them below. Recommendation: target 4.7 for new pairs, and run `tmp/contrast.js` in CI.

### 3.5 Semantic colour use  `[color]`

- `HomeScreen.tsx:572` day-count badge uses a danger red (`#b8402f`) to mean "N scripts", which is neutral information. iOS badges are red by convention, but here the same hue also means "kelewat" (`:709`). Use `WARNA.aksenIsi` for the count and keep red for overdue.
- `CalendarScreen.tsx:580-598` puts the filled gradient on "+" (create) while "Rekam" (the action for the selected script) is a white outline. `[color]` "fill exactly one action per view": the fill should go to Rekam (see §8).
- `LoginScreen.tsx:311` the primary button changes hue by mode (blue "Masuk" / orange "Daftar"). The orange carries the onboarding brand, but it makes the same control look like two different components. Acceptable as brand. Decide deliberately.

---

## 4. Accessibility (VoiceOver / WCAG 2.1 AA)  `[a11y]`

Summary: 8 HIGH, 9 MEDIUM, 5 LOW. Of 140 interactive elements scanned, every `Tap` inherits `role="button"` (good). The failures are names on inputs, states on choices, nesting, announcements and hidden controls.

### 4.1 HIGH: nested controls unreachable (4.1.2 / 2.1.1)
`CreateScriptScreen.tsx:791-800`: the results card is `<Tap dim={1} onPress={toggle} style={styles.card}>` containing icon buttons (`:812-845`), `ScriptSections`/`CaptionBox` TextInputs and "Selesai ngedit". A `Pressable` is `accessible` by default, so iOS collapses the whole subtree into one element and VoiceOver reads all the text as one button.

```tsx
// sebelum: <Tap dim={1} key={s.id} onPress={…} style={[styles.card, buka && styles.cardOn]}>
<View key={s.id} style={[styles.card, buka && styles.cardOn]}>
  <Tap
    onPress={() => !edit && setAktif(buka ? null : s.id)}
    accessibilityState={{ expanded: buka }}
    accessibilityHint={buka ? 'Tutup pilihan' : 'Buka pilihan script'}
  >
    <View style={styles.tag}><Text style={styles.tagText} numberOfLines={2}>{s.premis}</Text></View>
    {s.sasaran ? <Text style={styles.tagSasaran}>buat {s.sasaran}</Text> : null}
  </Tap>
  {buka ? <View style={styles.cardActions}>…</View> : null}
  <View style={styles.cardBody}>…</View>
</View>
```
Calendar's `timelineCardWrap` (`CalendarScreen.tsx:532`) only wraps text, so it is fine there. It does need `accessibilityState={{ selected: isActive }}` and `accessibilityHint={isActive ? 'Buka detail' : 'Pilih'}`, because the select-then-open double-tap pattern is otherwise invisible.

### 4.2 HIGH: TextInputs without a name (1.3.1, 3.3.2, 4.1.2)
| Location | Announced today | Fix |
|---|---|---|
| `LoginScreen.tsx:420` (`Kolom`, used for Nama/Email/Password) | placeholder ("nama@email.com") | `accessibilityLabel={label}`, `accessibilityHint={salah || bantu}` |
| `CreateScriptScreen.tsx:502` Judul / `:518` Isi / `:532` Produk / `:694` Catatan | "Opsional", "Tulis scriptmu…", "Kaos oversized katun, 89rb" | `accessibilityLabel="Judul script"` etc. |
| `CreateScriptScreen.tsx:606, 658` custom category/tone (white placeholder) | "Tulis kategorinya" | `accessibilityLabel="Kategori lain"` / `"Tone lain"` |
| `ScriptSections.tsx:41` `AutoInput` (Hook/Alur/Reveal/CTA/Visual/Caption/Hashtag) | placeholder | Add an `accessibilityLabel` prop. Callers pass the section `label` (`:203`, `:119`, `:133`, `:220`) |
| `RecordScreen.tsx:1490` custom duration | "detik" | `accessibilityLabel="Durasi kustom, detik"` |
| OK: `PasswordBaru.tsx:47`, `AkunScreen.tsx:245` | labelled | – |

```tsx
// LoginScreen.tsx Kolom
<TextInput
  {...rest}
  accessibilityLabel={label}
  accessibilityHint={salah || bantu}
  aria-invalid={!!salah}
  …
/>
```

### 4.3 HIGH: choice controls with a wrong or missing state (4.1.2)
- `CreateScriptScreen.tsx:81` `Pill`: `disabled={active}` makes VoiceOver say "dimmed" for the **selected** option, so it can't be re-announced.
  ```tsx
  <Tap onPress={() => { if (!active) onPress(); }} accessibilityRole="radio" accessibilityState={{ selected: active }}>
  ```
  Also wrap the rows (`:584`, `:634`) in `<View accessibilityRole="radiogroup" accessibilityLabel="Kategori">`.
- `CreateScriptScreen.tsx:93-117` `Segmented`: the selected option is a bare `LinearGradient` (not focusable as a control) and the others are role-less buttons. **Delete it and use `components/Segmen`** (radio + selected + hitSlop + font cap). This is the cheapest fix, a deletion. Same for `AkunScreen.tsx:63-104` `Pilihan segmen`. Segmen's own doc says it is meant to be its twin. Akun's chip mode (`segmen=false`) can become `Segmen` with a `wrap` prop. Pass `judul` so the radiogroup is named (today `AkunScreen.tsx:80` has none).
- `CreateScriptScreen.tsx:470-480` mode cards "Bikin pakai AI / Tulis sendiri": add `accessibilityRole="radio" accessibilityState={{ selected: on }}` and a parent `radiogroup` with the label "Cara bikin".
- `RecordScreen.tsx:1452, 1466, 1507` quality/duration/custom chips: add `accessibilityRole="radio" accessibilityState={{ selected: … }}`. `:1526, :1553` panel openers: `accessibilityState={{ expanded: panel === 'durasi' }}` + `accessibilityLabel={\`Durasi ${durasiTake} detik\`}`.
- `CalendarScreen.tsx:407` Sebulan/Perkecil: `accessibilityState={{ expanded: bulanBuka }}`. `:773` "Tandai selesai": `accessibilityRole="checkbox" accessibilityState={{ checked: !!active.shot }}`, with the label "Sudah direkam".
- `LoginScreen.tsx:270`, `PasswordBaru.tsx:66` "Lihat/Sembunyi": `accessibilityLabel="Tampilkan password" accessibilityState={{ checked: lihatPw }}` + `accessibilityRole="switch"`.

### 4.4 HIGH: checkboxes announced as buttons
`LoginScreen.tsx:283-291` add `accessibilityRole="checkbox"` (it already has `checked`). Fold the label into one element: today the box says "Setuju syarat" while the sentence with the links is a separate Text. `CreateScriptScreen.tsx:743` `sinkron`: `accessibilityRole="checkbox" accessibilityState={{ checked: sinkron }}`.

### 4.5 HIGH: errors and status not announced (3.3.1, 4.1.3)
```ts
// lib/umumkan.ts
import { AccessibilityInfo } from 'react-native';
export const umumkan = (pesan?: string | null) => { if (pesan) AccessibilityInfo.announceForAccessibility(pesan); };
```
- `LoginScreen.tsx:115`: after `setSalah(s)`, `umumkan(Object.values(s).filter(Boolean).join(' '))`.
- `LoginScreen.tsx:449-458` `useToast`: `umumkan(pesan)`. The Toast `View` (`:480`) gets `accessibilityLiveRegion="polite"` (Android).
- `CreateScriptScreen.tsx:761`, `CalendarScreen.tsx:769`, `PasswordBaru.tsx:70`, `Preview.tsx:214`, the Record `error`/`ok` banners: `useEffect(() => umumkan(error), [error])` + `accessibilityLiveRegion="polite"`.
- `AkunScreen.tsx` sync status (`statusSync`): announce on `gagal` only.

### 4.6 MEDIUM: hidden-but-focusable controls and Reduce Transparency
- `RecordScreen.tsx:2057` `lenyap: { opacity: 0 }` is applied at `:1120, 1133, 1259, 1651` and to the settings group (`:1441`). The controls stay in the VoiceOver order as invisible "dimmed" buttons while recording. Add `accessibilityElementsHidden={recording} importantForAccessibility={recording ? 'no-hide-descendants' : 'auto'}` next to each `lenyap`. Same for the shutter when `!script`.
- **Reduce Transparency is never read.** Translucent surfaces: `HomeScreen.tsx:472` hero pill, all Record overlays (`.45–.88`), `Preview.tsx` scrims, `CalendarScreen.tsx` tirai `.45`, `LoginScreen.tsx:645` toast `.9`. Add a hook mirroring `lib/gerakPelan.ts`:
  ```ts
  // lib/kurangiTembus.ts
  export function useKurangiTembus() {
    const [v, set] = useState(false);
    useEffect(() => {
      AccessibilityInfo.isReduceTransparencyEnabled().then(set);
      const s = AccessibilityInfo.addEventListener('reduceTransparencyChanged', set);
      return () => s.remove();
    }, []);
    return v;
  }
  // pakai: backgroundColor: tembus ? 'rgba(0,0,0,.88)' : 'rgba(0,0,0,.6)'
  ```

### 4.7 MEDIUM: gesture-only functions (2.5.1) and missing semantic roles
- `RecordScreen.tsx` prompter: drag via `grip` and resize via the `resize` corner are pan-only. Switching scripts is swipe-only (the dots show position but are not controls). Add `accessibilityActions={[{name:'increment',label:'Script berikutnya'},{name:'decrement',label:'Script sebelumnya'}]}` on the panel (`accessibilityRole="adjustable"`), plus a reset-size action. Speed already has `Penggaris` taps (good).
- `OnboardingScreen.tsx:294`: make `titikBaris` `accessible accessibilityRole="adjustable" accessibilityValue={{ text: \`Slide ${ke+1} dari ${SLIDES.length}\` }}` with increment/decrement → `pindah(ke±1)`, and hide the individual dots.
- Headers: only Dashboard, Akun, PasswordBaru and IzinAI set `accessibilityRole="header"`. Add it to `HomeScreen.tsx:164` "Jadwalmu" and the card titles (`:236`, `:276`), `CalendarScreen.tsx:367` sheet title, `:688` "Isi script", `:716` "Caption & hashtag", `:844` "Ubah jadwal", `QuestScreen.tsx:114,126,163,200`, `LoginScreen.tsx:211`, and the Create form section labels. Rotor navigation by heading is currently impossible on the main screens.
- Progress bars: `HomeScreen.tsx:240` quest track and `QuestScreen.tsx:168-187` stepper, `:211-220` goal tracks. Give each `accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: pct }}` (the pattern from `DashboardScreen.tsx:258-264`). Quest daily `Tap` (`:134`) already has a good label.
- `TabBar.tsx:30` container: `accessibilityRole="tablist"`.
- Modal `CalendarScreen.tsx:831`: the popup title should be a header, and the `tirai` backdrop has no dismiss target (only Batal). Fine, but consider `onPress` on the backdrop with `accessibilityLabel="Tutup"` like Record's `:1172`.

### 4.8 LOW
- Decorative images (mascots, onboarding characters) carry no `accessible`. expo-image is not exposed by default. Good. The onboarding text-as-image slides have `accessibilityLabel` + header (good), but the text **cannot scale with Dynamic Type** because it is a bitmap. Acceptable for marketing slides, but note it.
- `HomeScreen.tsx:234` Quest card `Tap` has no label. VoiceOver concatenates "Quest, Beresin quest harian…, 40%". Add `accessibilityLabel={\`Quest, ${pct} persen selesai\`}`.
- `HomeScreen.tsx:153` hero CTA: the visible text truncates (§6.1) but VoiceOver reads it whole. Fine.
- `selectable` is never used. The script body (`ScriptSections` `bodyStyle` Text), caption and the email in Akun can't be long-pressed to copy a fragment. "Salin" covers the whole, so add `selectable` to `ScriptSections.tsx:190,213,230` and the caption Text (`:129`). `[native]` keep it off controls.
- Focus: RN Pressable shows no focus ring under iOS Full Keyboard Access. Out of scope for touch-first, but Login inputs do show focus (orange border), which needs `WARNA.fokus` (§3.3).

---

## 5. Button variants and states  `[shadcn] [ds] [ui] [color]`

### 5.1 Inventory of every button style in use

**Primary (filled), 12 implementations:**

| Location | Height | Radius | Fill | Label | Shadow | Pressed | Disabled | Loading |
|---|---|---|---|---|---|---|---|---|
| `LoginScreen.tsx:607` kirim | 56 | 999 | `aksenIsi` / `OREN` by mode | semibold 17, white / `labelDiOren` | brown `rgba(120,90,40,.55)` | scale .96 | none (busy only) | spinner + text |
| `OnboardingScreen.tsx:399` next | 56 | 999 | `aksenIsi` | semibold 17 | blue glow | scale .96 | – | – |
| `OnboardingScreen.tsx:412` pil (split Masuk/Daftar) | 62 | 999 | `aksenIsi` + `#ec9a4b` half | semibold **19** | brown | dim | – | – |
| `PasswordBaru.tsx:104` simpan | 56 | pill | `aksenIsi` | semibold 17 | none | dim | **no visual** | spinner replaces label |
| `IzinAI.tsx:129` setuju | 56 | pill | `aksenIsi` | semibold 17 | none | scale | – | – |
| `CreateScriptScreen.tsx:1150` cta | **58** | **16** | `BLUE_GRAD` gradient | **xbold 19** + Sparkle icon | blue + inset | scale | opacity .75 | spinner replaces icon, label changes |
| `CalendarScreen.tsx:1250` popupSimpan | 44 | pill | `BLUE_GRAD` | xbold 15 | – | dim | – | – |
| `CalendarScreen.tsx:1140` addBtn "+" | 52 circle | 26 | `BLUE_GRAD` | regular 26 glyph | blue | dim | – | – |
| `Preview.tsx:509` primary | 52 | **24** | `BLUE` solid | xbold 16 | – | dim | opacity .7 | spinner + label |
| `RecordScreen.tsx:2129` kosongBtn | 52 | **24** | `BLUE` | xbold 16 | – | dim | – | – |
| `AkunScreen.tsx:483` ajakBtn | 44 | pill | `aksenIsi` | xbold 15 | – | dim | – | – |
| `HomeScreen.tsx:468` heroSearch | 46 | pill | navy 29% glass | medium italic 14 | – | dim | – | – |

**Secondary / outline (11):** `LoginScreen.tsx:626` google (52/pill/white/border `#e2d8c7`), `CalendarScreen.tsx:1127` recordBtn (52/pill/border `#cdd5de`/bold 16 `#4a5560`), `CreateScriptScreen.tsx:1059` fotoBtn (52/16/**dashed**), `:1196` iconBtn (44/14), `:1207` copyBtn (44/14), `:1241` doneBtn (44/14, **tinted fill** `#eaf3fd`), `CalendarScreen.tsx:1350` toolBtn (44/14/bold **12.5**), `:1277` editBtn (44/14/bold 13), `QuestScreen.tsx:304` calBtn (44/14 + purple shadow), `Preview.tsx:499` ghost (52/24/white-50% border), `DashboardScreen.tsx:488` bikin.

**Ghost / text (10):** Login `lupa` `:570`, `gantiTap`, `lihat`, `lewati` (uppercase 12.5 + 1.2 tracking); Akun `editBtn` Batal/Simpan `:475`; Calendar `popupBatal` `:1248`, `buka`; Home `dashBuka` `:753`; Dashboard `balikSekarang`; Create foto Ganti/Hapus (no box at all); IzinAI `tolak`.

**Destructive (4 styles for one meaning):** Akun "Hapus akun" (red centred row text), Calendar `toolBtn` "Hapus" (red text in a neutral outline), Create `iconBtn` trash (red icon only), Create "Hapus foto" (red text link). All four are confirmed by `Alert` with `style: 'destructive'` (good).

Inconsistencies:
- 5 primary heights (44/46/52/56/58/62), 3 radii (16, 24, pill), 4 fills (aksenIsi `#2077d0`, BLUE `#2178ce`, `BLUE_GRAD`, `BLUE_SOFT`), 4 label treatments (semibold 17, xbold 19, xbold 16, xbold 15).
- The same "Simpan" is a pill on Calendar and PasswordBaru but a 24-radius block on Preview.
- `CalendarScreen.tsx:579-599`: the visually primary control (gradient "+") is the secondary action, and "Rekam" is an outline.

### 5.2 Proposed variants (one component)

```tsx
// components/Tombol.tsx
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import Tap from './Tap';
import { FONT, RADIUS, S, TAP, TYPE, WARNA, SKALA_MAKS } from '../theme';

type Varian = 'utama' | 'kedua' | 'hantu' | 'bahaya';
type Ukuran = 'md' | 'lg';

const TINGGI: Record<Ukuran, number> = { md: TAP, lg: 52 };

export default function Tombol({
  label, onPress, varian = 'utama', ukuran = 'lg', ikon, loading = false, disabled = false, penuh = true,
}: {
  label: string; onPress: () => void; varian?: Varian; ukuran?: Ukuran;
  ikon?: React.ReactNode; loading?: boolean; disabled?: boolean; penuh?: boolean;
}) {
  const v = VARIAN[varian];
  const mati = disabled || loading;
  return (
    <Tap
      tekan={varian === 'utama'}
      onPress={onPress}
      disabled={mati}
      accessibilityLabel={label}
      accessibilityState={{ disabled: mati, busy: loading }}
      style={[styles.dasar, { minHeight: TINGGI[ukuran] }, v.kotak, penuh && styles.penuh, mati && styles.mati]}
    >
      {loading ? <ActivityIndicator color={v.teks.color} /> : ikon}
      <Text style={[styles.label, v.teks]} maxFontSizeMultiplier={SKALA_MAKS.headline} numberOfLines={2}>
        {label}
      </Text>
    </Tap>
  );
}

const VARIAN = {
  utama:  { kotak: { backgroundColor: WARNA.aksenIsi, boxShadow: '0 12px 26px -12px rgba(32,119,208,.6)' }, teks: { color: '#fff' } },
  kedua:  { kotak: { backgroundColor: '#fff', borderWidth: 1.5, borderColor: WARNA.garisKontrol },         teks: { color: WARNA.aksen } },
  hantu:  { kotak: { backgroundColor: 'transparent' },                                                    teks: { color: WARNA.aksen } },
  bahaya: { kotak: { backgroundColor: '#fff', borderWidth: 1.5, borderColor: WARNA.bahaya },              teks: { color: WARNA.bahaya } },
} as const;

const styles = StyleSheet.create({
  dasar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: S.sm,
           paddingHorizontal: S.xl, paddingVertical: S.sm, borderRadius: RADIUS.pill },
  penuh: { alignSelf: 'stretch' },
  label: { ...TYPE.headline, textAlign: 'center' },
  mati: { opacity: 0.45 },
});
```

Mapping:
- `utama lg`: Login kirim, Onboarding next, PasswordBaru, IzinAI, Create cta (keep `BLUE_GRAD` only if gradients stay brand. Then make `utama` the gradient everywhere, not just on Create/Calendar), Preview Simpan, Record kosong.
- `utama md`: popup Simpan, Akun Daftar.
- `kedua`: Google, Calendar Rekam (→ swap to `utama`), Preview Rekam ulang, tool/edit/copy/done/cal buttons (`md`, radius `RADIUS.control` via an `bentuk="kotak"` prop for dense rows).
- `hantu`: Batal, Lupa password, Detail, Lihat, Balik ke…, foto Ganti.
- `bahaya`: Hapus akun, Calendar Hapus, Hapus foto (as `hantu` + `bahaya` colour).
- The Onboarding split pill stays bespoke (a marketing composition) but uses `TYPE.headline`.

### 5.3 Missing states  `[shadcn]` "complete states"

| State | Gap | Fix |
|---|---|---|
| Disabled | `Tap.tsx:52` applies no style when `disabled`. Disabled controls look live: `LoginScreen.tsx:205` Lewati and `:352` Google during `busy`, `CreateScriptScreen.tsx:563-570` foto buttons during `ambilFoto`, `:554` Ganti, `Preview.tsx:305` ghost, `PasswordBaru.tsx:75` batal, `JadwalPicker` chips under `disabled` | In `Tap`: `style={({ pressed }) => [style, rest.disabled && redupMati && { opacity: 0.45 }, pressed && !rest.disabled && { opacity: dim }]}` with a new prop `redupMati = true`. Opt out where the caller already hides it (`lenyap`) or styles it (`recordBtnOff`) |
| Loading | Google/Apple: only the group dims to .5 (`LoginScreen.tsx:335`), with no spinner on the button that was tapped. "Ubah nama" Simpan swaps the label for a spinner (the label is lost to VoiceOver) | `Tombol loading` keeps the label and adds a spinner + `busy` |
| Pressed | Consistent via `Tap` (good). The results card uses `dim={1}` (no feedback), which is intentional | – |
| Selected | Pill, Segmented, chips: see §4.3 | – |
| Error (input) | Login has `inputSalah` border; Create inputs have no per-field error state (one `error` banner at `:761`) | Per-field `salah` like Login's `Kolom`. Extract `Kolom` to `components/Kolom.tsx` and reuse it in Create/Akun/PasswordBaru |
| Focus | Only Login shows focus (orange border + 4px ring) | Same `Kolom` → every input gets the `WARNA.fokus` border |

---
