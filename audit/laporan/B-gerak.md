# B — Audit Gerak & Interaksi (mobile/)

Scope: /Users/wegig/afili/mobile, RN 0.88 plain `Animated` + PanResponder. Read-only.
Skills applied (label in brackets per finding): [transitions-polish] [transitions-dev] [remove-animations] [find-animation-opportunities] [choreograph] [gestures] [animate] [animation-performance] [apple-design] [interaction-design] [emil-design-eng] [animation-vocabulary].
`review-animations` could NOT be loaded (it is flagged disable-model-invocation; only the user can run `/review-animations`). Its checklist overlaps emil-design-eng, which was applied instead.

Note: App.tsx is modified in the working tree and its line numbers moved during the audit. The line numbers below come from the latest read. Search for the quoted code if a line has moved.

Verdict up front: the token system (lib/motion.ts), reduce-motion hook and haptic policy are well above average. The weak spots are (1) the **release phase of the edge-swipe nav**: fixed duration, it ignores velocity, can't be caught mid-flight and has a stale-callback bug; (2) **button-back has no exit**, which breaks spatial consistency; (3) **discrete swipes that never track the finger** (week strip, month grid, Calendar detail card); (4) **AI generation has no skeleton** for a wait of about 10s.

---

## 1. Inventory

| # | file:line | What it animates | Duration | Easing | Native | Interruptible | Reduce Motion | Token |
|---|---|---|---|---|---|---|---|---|
| 1 | App.tsx:135 | Layar enter: push translateX lebar→0, pop -25%→0, tab opacity 0→1 + translateY 10→0 (l.190,197) | 250 | GERAK.halus | yes | no (mount-only, separate instance) | yes (→0, hard cut) | DURASI.sedang |
| 2 | App.tsx:459 `batal` | Edge-swipe cancel back to 0/lebar | 150 | halus | yes | **no** (see H2) | yes | DURASI.cepat |
| 3 | App.tsx:508 | Edge-swipe complete to lebar/0 | 250 fixed | halus | yes | **no** | yes | DURASI.sedang |
| 4 | App.tsx:471 PanResponder | Edge pan back/forward, track `geser.setValue(dx)` 1:1 | – | – | JS setValue | – | tracking stays (correct) | EDGE=28, 30% / 0.5 px/ms |
| 5 | App.tsx:~205 | Back-layer dimming `GELAP` 0.16→0, linked to `geser` | linked | – | yes | yes (one source) | – | hardcoded 0.16 (ok) |
| 6 | App.tsx:180-186 | Shadow on the front layer during slide | – | – | – | – | – | **no backgroundColor → expensive shadow** (H4) |
| 7 | App.tsx:228 Splash | ActivityIndicator | system | – | native | – | – | – |
| 8 | components/Tap.tsx:35 | Press scale 1→0.96 (`tekan`) | spring k439 c42 (critically damped, ~0.3s) | spring | yes | yes (spring retargets) | not gated (ok: feedback) | hardcoded PEGAS |
| 9 | components/Tap.tsx:50 | Press opacity →`dim` (0.55) | instant both ways | – | style | – | – | – |
| 10 | screens/LoginScreen.tsx:468 | Toast opacity + translateY 14→0 | in 350 / out 250 | halus | yes | yes (timing from current value) | yes | BUKA_TUTUP.toast |
| 11 | screens/LoginScreen.tsx:457 | Toast auto-hide setTimeout | 2400 | – | – | reset per message | – | hardcoded |
| 12 | components/Marquee.tsx:77 | Watermark loop translateX | w/speed·1000 | linear | yes | stop on unmount | yes (static) | Easing.linear ≈ GERAK.rata |
| 13 | screens/OnboardingScreen.tsx:193 | LayoutAnimation dot width | 250 | easeInEaseOut | native (Core Anim) | – | yes | DURASI.sedang |
| 14 | screens/OnboardingScreen.tsx:350 | Character float loop ±13px | 6200–7000/cycle | inOut(sin) | yes | stop | yes (`aktif && !pelan`) | documented exception |
| 15 | screens/OnboardingScreen.tsx:184 | Paging scrollTo animated | system | – | native | – | **no** (LOW) | – |
| 16 | screens/RecordScreen.tsx:571 | Progress line scaleX | remaining duration | linear | yes | stop+resume | n/a (functional) | ok |
| 17 | screens/RecordScreen.tsx:584, 857 | Teleprompter auto-scroll | durasi/speed | linear | yes | yes (stopAnimation in grant) | n/a (functional) | ok |
| 18 | screens/RecordScreen.tsx:625 gulungPan | Manual prompter scroll + momentum fling, projection 0.998, ease-out cubic, velocity-matched duration 220–1200 | dynamic | out(cubic) | yes | **yes** (stopAnimation→value) | no (LOW) | hardcoded (ok, physics) |
| 19 | screens/RecordScreen.tsx:475 dragPan | Drag prompter panel, `pos` → **left/top** | – | – | **JS, layout** | – | – | M3 |
| 20 | screens/RecordScreen.tsx:492 resizePan | Resize panel width/height | – | – | JS, layout (unavoidable) | – | – | – |
| 21 | screens/RecordScreen.tsx:683 speedPan | Scrub speed ruler, `setSpeed` per move | – | – | React state | – | – | – |
| 22 | screens/RecordScreen.tsx:1616 | Shutter circle 58 → square 28 | **instant** | – | – | – | – | P5 |
| 23 | components/Preview.tsx:128 | Trim handle drag, **setTrim + seekTo per move** | – | – | React state | – | – | M4 |
| 24 | lib/swipe.ts:36 (Home:98, Calendar:276/293/306, MonthGrid:74) | Discrete swipe week/month/script, projection 0.99 | **no motion** | – | – | – | – | H5 |
| 25 | components/VideoBox.tsx:70 | Modal slide | system | – | native | – | **no** | M5 |
| 26 | components/IzinAI.tsx:40 | Modal pageSheet slide | system | – | native | system sheet (drag-dismiss) | yes | – |
| 27 | components/PasswordBaru.tsx:39 | Modal fullScreen slide | system | – | native | – | yes | – |
| 28 | screens/CalendarScreen.tsx:831 | Schedule popup Modal fade | system (~300) | – | native | – | fade = ok | – |
| 29 | screens/CreateScriptScreen.tsx:213 | scrollTo results animated | system | – | native | – | ok (scroll) | – |
| 30 | ActivityIndicator | CreateScript:766, Login:315, Akun:267/403, Preview:274/313, VideoBox:82, PasswordBaru:73 | system | – | native | – | – | – |
| 31 | Haptics lib/getar.ts | Kuat: Record:843 (start), 890 (stop). Ringan: Record:911 (pause), CreateScript:382 (copy), Calendar:725 (copy caption). Sukses: Record:982, CreateScript:302, PasswordBaru:30. Gagal: Record:990, CreateScript:303 | – | – | – | – | – | M6 |
| 32 | setTimeout UI | Login toast 2400, Onboarding:175 scrollTo(0), App:262 splash race 5000 | – | – | – | – | – | – |

Not animated (checked): TabBar, Segmen, ChartBatang, QuestScreen progress bar, HomeScreen progress, JadwalPicker wheel (native snap), MonthGrid, KartuSegera, ChipStatus.

Bare `Pressable` outside Tap: VideoBox.tsx:85 (close X, **no feedback**), Preview.tsx:186 (full-screen play/pause, OK: the play icon is the feedback), ChartBatang.tsx:195 (bar selection, OK: the selected state is the feedback). No TouchableOpacity/Highlight.

---

## 2. Findings

### HIGH

**H1 — Edge-swipe release ignores velocity and runs a fixed 250ms** [gestures] [apple-design §5 velocity handoff] [emil-design-eng]
App.tsx:508 (and `batal` App.tsx:459). Release from 90% → 250ms to cover the last 10%: it creeps, and there is a velocity break (the finger was fast, the screen suddenly slows). A fast flick and a slow drag land with the same timing, which reads as fake.
Fix: a critically damped spring seeded with the release velocity. `Animated.spring` in RN integrates in **seconds** (node_modules/react-native/Libraries/Animated/animations/SpringAnimation.js:283 `deltaTime/1000`), so `vx` (px/ms) must be ×1000. Move PEGAS from Tap into a token:
```ts
// lib/motion.ts
/** Critically damped, ~0.3s response (Apple: damping 1.0). For gesture releases and press feedback. */
export const PEGAS = { stiffness: 439, damping: 42, mass: 1 } as const;

// App.tsx — replace Animated.timing in onPanResponderRelease & batal
const lepas = (toValue: number, vx: number, selesai: (ok: boolean) => void) =>
  kini.current.pelan
    ? Animated.timing(geser, { toValue, duration: 0, useNativeDriver: true }).start(({ finished }) => selesai(finished))
    : Animated.spring(geser, {
        toValue, velocity: vx * 1000, ...PEGAS,
        overshootClamping: true,          // full page: no bounce past the edge (a gap would show)
        restDisplacementThreshold: 0.5, restSpeedThreshold: 5,
        useNativeDriver: true,
      }).start(({ finished }) => selesai(finished));
```

**H2 — Swipe nav can't be caught mid-flight, and the completion callback ignores `finished`** [gestures: interruptibility] [apple-design §3]
App.tsx:492 `geser.setValue(ke === 'balik' ? 0 : width)` in grant: when the user grabs the screen again while the release animation is still running, the screen **jumps** back to 0/lebar. setValue also stops the running animation, so its `.start(() => { back?.() ... setMenggeser(null) })` callback (App.tsx:516, :466) **still runs** (finished=false). The result: it navigates back anyway and resets `menggeser` to null right after the new grant set it.
Fix:
```ts
const basis = useRef(0);
const lagiJalan = useRef(false);
onPanResponderGrant: () => {
  const ke = sedang.current;
  if (lagiJalan.current) {              // an animation is in flight: continue from the on-screen position
    geser.stopAnimation((v) => (basis.current = v));
  } else {
    basis.current = ke === 'balik' ? 0 : kini.current.width;
    geser.setValue(basis.current);
  }
  setMenggeser(ke);
},
onPanResponderMove: (_e, g) => {
  const w = kini.current.width;
  geser.setValue(Math.min(w, Math.max(0, basis.current + g.dx)));
},
// every start callback:
.start(({ finished }) => { lagiJalan.current = false; if (!finished) return; /* back()/majuLagi() */ });
```
(Set `lagiJalan.current = true` right before `lepas(...)`.) Note: during a release, `onMoveShouldSetPanResponderCapture` requires the touch to start at the edge (EDGE 28pt). For a real catch, also accept the gesture anywhere while `lagiJalan.current`.

**H3 — Button-back has no exit. The top screen vanishes, so the path is not symmetric** [apple-design §7 spatial consistency] [choreograph Step 5 "an exit matches its entry"] [transitions-polish: page slide symmetric 250ms]
App.tsx:339 `back` only pops the stack. The old screen unmounts in a single frame and the screen below slides in from -25%. Push enters from the right, so pop should leave **toward the right**, the same way swipe-back does. The two-layer infrastructure already exists; reuse it:
```ts
const backBeranimasi = () => {
  const b = kini.current.geserBalik;
  if (!b) return;
  if (kini.current.pelan) return b();
  sedang.current = 'balik'; lagiJalan.current = true;
  geser.setValue(0); setMenggeser('balik');
  Animated.timing(geser, { toValue: kini.current.width, duration: DURASI.sedang, easing: GERAK.halus, useNativeDriver: true })
    .start(({ finished }) => { lagiJalan.current = false; if (finished) b(); sedang.current = null; setMenggeser(null); });
};
// pass to screens: nav={{ ...actions, back: backBeranimasi, ... }}
```
Same 250ms both ways (the page slide is the symmetric exception, so don't split it). keHome from a tab also gets the exit.

**H4 — Full-screen shadow with no background, recomputed every frame** [animation-performance: "paint tier", "name the cause"]
App.tsx:180-186 the front layer gets `shadowOpacity .18 / shadowRadius 12` but the Animated.View has **no `backgroundColor`**. RN iOS can only build `shadowPath` from bounds when the background is opaque. Without one, Core Animation renders the shadow offscreen from the content's alpha on every frame of the slide (RN logs "has a shadow set but cannot calculate shadow efficiently"). That cost lands on every push/pop/swipe.
Fix (1 line): add `backgroundColor: PALET.bg` to the `!bawah` style at App.tsx:181. Verified: from code. Needs a recording (Instruments → Core Animation, "Color Offscreen-Rendered") on a real device.

**H5 — Week strip, month grid and Calendar detail card swipe without any motion. The content teleports** [gestures: track phase 1:1] [find-animation-opportunities: "teleporting state", "gesture seams"] [apple-design §2]
lib/swipe.ts:36 only has `onPanResponderRelease`. There is no move and nothing follows the finger. HomeScreen.tsx:98, CalendarScreen.tsx:276/293/306, MonthGrid.tsx:74. The decision (projection 0.99 + direction sign) is already correct. What's missing is the track and release phases. Concrete fix: see Proposal P2.

**H6 — AI generation: about 10s with no placeholder in the results area** [interaction-design: skeleton screens] [transitions-dev: skeleton loader and reveal / thinking states] [find-animation-opportunities: preventing a jarring change]
CreateScriptScreen.tsx:261 `keHasil()` scrolls to the results anchor, but `hasil` is still empty until the first card arrives (its own comment says "~10 detik"). The only loading signal is the spinner + text inside the CTA (l.766-777), and that can scroll out of view. Cards then pop in all at once with no bridge. See Proposal P1.

### MEDIUM

**M1 — Tab switch animates something used tens to hundreds of times a day** [remove-animations: gate "seen 100+ times a day → DELETE"] [apple-design §16 Familiarity: UITabBarController switches instantly]
App.tsx:190 + :197 (arah 0): opacity 0→1 + translateY 10→0 over 250ms on every tab tap. Verdict **DELETE**: `arah === 0` → `anim` starts at 1 (`useRef(new Animated.Value(bawah || diam || arah === 0 ? 1 : 0))`) and drop the translateY interpolation. Hazard: no other code waits on it (checked: the effect has no callback). If a total cut feels too abrupt on device, the REDUCE option is opacity only, `DURASI.cepat` (150), no translateY.

**M2 — Reduce Motion on navigation = hard cut, not a crossfade** [apple-design §14] [choreograph: "collapse, don't just shorten"] [gestures: reduced motion]
`durasiGerak(pelan, …)` returns 0 for push/pop (App.tsx:139). Apple and gerakPelan.ts's own philosophy ("the journey is removed, not the destination") call for a non-vestibular replacement: opacity. Proposal in Layar:
```ts
// pelan: no translateX, opacity 0→1 over DURASI.cepat
const x = pelan ? 0 : /* existing formula */;
opacity: pelan && !bawah ? anim : (existing),
duration: pelan ? DURASI.cepat : DURASI.sedang,   // instead of durasiGerak(pelan, DURASI.sedang)
```
A gesture under pelan still tracks the finger (correct). Its release can stay duration 0.

**M3 — The prompter panel moves through `left/top` (layout every frame) and teleports when it's let go out of bounds** [animation-performance: layout tier → translate] [gestures: rubber-band, release spring]
RecordScreen.tsx:1206 `{ left: pos.x, top: pos.y, ... }` + dragPan :482 `pos.setValue`: every pointermove relays out the panel subtree (FlatList + text) while the camera is live. :485 `commit` → `clampBox` → `applyBox` → `pos.setValue` = an instant jump when the panel is dropped past the edge.
Fix: (a) `left: 0, top: 0, transform: [{ translateX: pos.x }, { translateY: pos.y }]` (size stays width/height). (b) rubber-band during the move: `x = clamp + rubber(over, stage.w)` with `const rubber = (o, d, c = 0.55) => (o * d * c) / (d + c * Math.abs(o))`. (c) on release: `Animated.spring(pos, { toValue: { x: c.x, y: c.y }, velocity: { x: g.vx * 1000, y: g.vy * 1000 }, ...PEGAS, useNativeDriver: false /* this ValueXY is shared with setValue-only callers */ }).start(() => setBox(c))`.

**M4 — Trim handle: React re-render + video seek on every move event** [animation-performance: "Don't animate through state"] [gestures: "No React state per move event"]
components/Preview.tsx:144-145 `setTrim(...)` + `seekTo(t)` per move re-renders the whole Preview (VideoView + filmstrip) and floods AVPlayer with seeks. Fix: handle positions through `Animated.Value` (`translateX`), commit `setTrim` in `onPanResponderRelease`, and throttle seeks to at most one per 1/30s of video change: `if (Math.abs(t - lastSeek.current) >= 1/30) { seekTo(t); lastSeek.current = t; }`. Verified: from code. Needs a device check for the feel.

**M5 — VideoBox modal ignores Reduce Motion, and its close button has no feedback** [apple-design §14] [emil-design-eng: buttons must feel responsive]
components/VideoBox.tsx:70 `animationType="slide"`, so the slide always runs. Make it the same as IzinAI/PasswordBaru: `animationType={pelan ? 'none' : 'slide'}` (add `const pelan = useGerakPelan()`). VideoBox.tsx:85 bare `Pressable` → `Tap` (keep hitSlop + a11y).

**M6 — Haptics aren't consistent between success and failure paths** [apple-design §13 causality/utility] [interaction-design: feedback patterns]
- CreateScriptScreen.tsx:305 `catch` (generation exception: network/LlmError) sets an error but has **no `getarGagal()`**, while the `gagal` path at :303 does buzz. The same failure feels different depending on where it came from. Add `getarGagal()` after `setError(...)` (inside `if (!aborted)`).
- CreateScriptScreen.tsx:374 `simpanManual` catch: same, add `getarGagal()`. Its success path (setHasil) has no `getarSukses()` while AI success does. Add `getarSukses()` after `setHasil([s])`.
- LoginScreen has no haptics at all. A failed sign-in (wrong password) is a "failure that needs to be seen" by getar.ts's own definition, so add `getarGagal()` where the login error is set. Don't add one on success (the screen change is the feedback).
- RecordScreen.tsx:843 `getarKuat()` fires before `recordAsync` (:867) actually starts. This is acceptable because the delay is tiny, but getar.ts's own rule says "at the moment of the event". Low priority.

**M7 — Swipe-back decision: a "flick back" after passing 30% still commits** [apple-design Quick Ref: "Decide reverse vs. commit — use velocity sign"] [gestures: dismiss on distance OR velocity]
App.tsx:505-506 `g.dx > w*0.3 || g.vx > 0.5`: someone who drags 40% then flicks left (cancel) still goes back. lib/swipe.ts already uses the right projection. Make them the same:
```ts
const arahDx = ke === 'balik' ? g.dx : -g.dx, arahVx = ke === 'balik' ? g.vx : -g.vx;
const ujung = arahDx + (arahVx * 0.99) / (1 - 0.99);   // same as lib/swipe.ts
const jadi = ujung > w / 2 && arahVx > -0.05;           // the velocity sign wins
```
Also the dominance ratio is inconsistent: navigation.ts:30 requires `|dx| > |dy|*2` (~26°) while lib/swipe.ts:31 uses 1.2 (~40°) with a reasoned explanation. The edge is at the screen side, where one-handed thumbs move most diagonally, so use 1.2 there too, or at least 1.5.

### LOW

- **L1 [transitions-polish]** Tap.tsx:20 `PEGAS` is hardcoded in the component. Move it to lib/motion.ts (H1) so the nav, Tap and the panel share one spring.
- **L2 [emil-design-eng / apple-design §10]** Tap dim (Tap.tsx:50) shows instantly on touch-down, which is correct. But inside a ScrollView, rows flash dim as soon as the user starts scrolling (iOS UIScrollView delays content touches ~150ms). For list rows only (not `tekan`): `unstable_pressDelay={80}` (DURASI.mikro). Feel-check on device.
- **L3 [gestures: reduced motion]** Prompter fling RecordScreen.tsx:657-668: under pelan, stop where the finger lets go (skip the momentum). `if (kini.current.pelan) return;` before the projection. Tracking stays.
- **L4 [apple-design §14]** OnboardingScreen.tsx:184 `scrollTo({animated: true})` from the button: under pelan → `animated: !pelan`.
- **L5 [apple-design §9]** The prompter scroll is hard-clamped at both ends (RecordScreen.tsx:648). An optional rubber-band at the ends (`rubber(over, viewH)`) plus a spring back with PEGAS. Low value while recording.
- **L6 [transitions-dev: success check / text swap]** "Tersalin"/"Kesalin" (CreateScript:844, Calendar:~730) and "Tersimpan ke galeri" (Record:1424) swap text/appear in one frame. The haptic already covers the feedback. If you want it: text swap opacity 0→1 + translateY 4→0, DURASI.cepat, GERAK.keluarMasuk. Not required.
- **L7 [apple-design §14]** Onboarding float loop 6.2–7s/cycle (~0.15Hz) is in the slow-oscillation range Apple warns about. It's already off under pelan and only runs on the active slide. Keep it (onboarding = rare delight budget).
- **L8 [animate / interaction-design]** The Calendar schedule popup (CalendarScreen.tsx:831) uses a whole-modal fade with no scale and the same speed open and close. RN Modal can't do asymmetric timing. Leave it as is (a fade is good under Reduce Motion). Don't build a custom modal just for this.

### Kept on purpose [remove-animations Part 2]
- Toast Login (LoginScreen.tsx:468): enters and leaves along the same edge, in 350 / out 250, tokenized. **Kept: prevents a jarring change, occasional.**
- Tap `tekan` scale 0.96 critically damped: **Kept: feedback**, spring = interruptible.
- Teleprompter auto-scroll + progress line linear native: **Kept: functional, linear = time passing.**
- Marquee loop: **Kept, decoration on a banner.** Stops under pelan, linear is correct for a marquee.
- LayoutAnimation onboarding dots: **Kept: state indication, symmetric 250.**

### Rejected [find-animation-opportunities Part 2]
- ChartBatang / Dashboard / Quest / Home progress bars animating from 0 on mount. **Rejected: functional data, re-animating on every mount is decoration.**
- Stagger on Home/Calendar lists. **Rejected [choreograph rule 2]: opened tens of times a day.**
- TabBar active pill slide (tabs sliding). **Rejected: 100+/day, iOS doesn't animate it.**
- Segmen thumb slide (tabs sliding 250). **Rejected for now: high frequency. Low benefit.**
- Celebration/confetti when a quest finishes. **Rejected: completion happens on Record, never seen live on Quest.**

---

## 3. Proposals: new motions (max 5, ordered by leverage)

| # | Location | Purpose | Frequency | Motion (exact values) |
|---|---|---|---|---|
| P1 | CreateScriptScreen.tsx:781 (results area) | Preventing a jarring change + status | Occasional (a few times a day) | **Skeleton card × (variasi − hasil.length)** while `busy`. Pulse opacity 1→0.55→1, each half 600ms, `GERAK.rata` (token: skeleton pulse = linear), `Animated.loop`, native. **Reveal**: real card opacity 0→1 + translateY 8→0, `DURASI.lambat` (400, "skeleton content reveal"), `GERAK.keluarMasuk`, native. No artificial stagger, since the network already staggers arrivals ([choreograph]: order follows the event). Pelan: static skeleton opacity 0.6, the card appears with opacity only, 150ms. |
| P2 | lib/swipe.ts + Home:98, Calendar:276/293/306, MonthGrid:74 | Spatial consistency + direct manipulation | Tens/day (keep it subtle) | `geserSamping` returns `{ pan, x: Animated.Value }`. **Track**: `x.setValue(rubber(g.dx, lebar, 0.55))` (resistance, because the content behind isn't drawn). **Release commit**: `maju(arah)`, then `x.setValue(arah * -24)` (new content enters from the drag direction, [choreograph] direction-aware) → `Animated.spring(x, { toValue: 0, velocity: g.vx * 1000, ...PEGAS, useNativeDriver: true })` + opacity 0.4→1 over DURASI.cepat. **Cancel**: `Animated.spring(x, { toValue: 0, velocity: g.vx * 1000, ...PEGAS })`. Grant: `x.stopAnimation()` so it can be caught. Pelan: tracking stays, commit = `x.setValue(0)` instantly. |
| P3 | CreateScriptScreen.tsx:787 + CalendarScreen detail card (expand `aktif`) | State indication (accordion) | Occasional | Before `setAktif(...)`: `LayoutAnimation.configureNext(LayoutAnimation.create(DURASI.sedang, 'easeInEaseOut', 'opacity'))` when `!pelan`. 250 both ways (accordion = symmetric exception, [transitions-polish]). The same pattern is already used in OnboardingScreen.tsx:193. |
| P4 | components/JadwalPicker.tsx:98 (wheel) + RecordScreen.tsx:683 (speed ruler) | Feedback (detent) | Occasional | Add `export const getarPilih = () => aman(Haptics.selectionAsync());` to lib/getar.ts. Wheel: `onScroll` + `scrollEventThrottle={16}`, call `getarPilih()` when `Math.round(y / ITEM)` changes. Speed ruler: when the 0.1× step changes, plus one at 1.0×. This is the class of haptic iOS UIPickerView uses (selection, not impact), so it doesn't conflict with getar.ts's "important moments only" policy. Write that exception into the comment. |
| P5 | RecordScreen.tsx:1616 shutter | State indication (morph) + causality with the haptic | A few times a session | Fixed 58×58 view. Outer: `scale` 1↔0.483 (28/58), native. Inner: `borderRadius` 29↔14.5 (7/0.483), JS (different nodes, so native and JS don't mix). `DURASI.sedang` 250, `GERAK.halus`, the same both ways (icon-swap family). Start on the same frame as `getarKuat()` ([apple-design §13 harmony]). Use `tekan` on this Tap. Pelan: instant swap. |

---

## 4. Top 10 fixes (priority order)

1. **App.tsx:492 + :466/:516** H2: grant `stopAnimation` instead of `setValue`, callback checks `finished` (bug: an interrupted animation still navigates).
2. **App.tsx:508 + :459** H1: release = `Animated.spring` + `velocity: g.vx*1000` + PEGAS + `overshootClamping`.
3. **App.tsx:181** H4: `backgroundColor: PALET.bg` on the front layer (shadow perf).
4. **App.tsx:339** H3: animated button-back (top screen goes out to the right, 250 halus), reusing `geser`/`menggeser`.
5. **CreateScriptScreen.tsx:781** H6/P1: skeleton cards during generation + card reveal 400 keluarMasuk.
6. **lib/swipe.ts:36** H5/P2: finger tracking with rubber-band + direction-aware spring for week/month/script.
7. **App.tsx:505-506** M7: commit decision with projection + velocity sign. navigation.ts:30 dominance 2 → 1.2.
8. **App.tsx:190/197** M1: remove the fade+rise on tab switch (arah 0). M2: under Reduce Motion, nav = opacity crossfade 150 instead of a hard cut.
9. **RecordScreen.tsx:1206/:485** M3: panel left/top → translate, rubber-band + release spring. **Preview.tsx:144-145** M4: no setTrim/seek per move.
10. **CreateScriptScreen.tsx:305/:374, LoginScreen, VideoBox.tsx:70/85** M5/M6: consistent getarGagal/getarSukses, VideoBox respects pelan, close X uses Tap.

Feel-check needed on a real device (can't be judged from code): spring release on swipe-back (does it feel "thrown"?), the P2 rubber-band constant 0.55, the 80ms pressDelay on list rows, and the skeleton pulse rhythm at 600ms.
