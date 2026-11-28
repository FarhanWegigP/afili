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
