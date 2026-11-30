# Sanket UI Redesign Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

> **Direction changed (2026-11-30):** the user chose **Option B, the surveillance HUD** (Person of Interest reference). It's on the canvas as the `Machine` board at https://claude.ai/artifact/SecKahBfJFZVgmzhjFdVZH.
> - It replaces the "survey sheet" palette, type and card treatment below.
> - Tokens live in `src/ui/styles/tokens.css`. Fonts are Jost, Share Tech Mono and Anek (native scripts).
> - The map is standard OpenStreetMap tiles (`https://tile.openstreetmap.org/{z}/{x}/{y}.png`) made dark with a CSS filter on `.osm-dark`. CARTO now returns an "API KEY REQUIRED" tile.
> - Triage colours are RED `#ff3b4a`, YELLOW `#f5c518`, GREEN `#2bd47d`, BLACK `#e8eef0` (dashed white) and GREY `#9aa7ad`.
> - The task split, interfaces, tests and QA steps below still apply.

**Goal:** Turn the working-but-plain prototype into a distinctive, projector-ready flood-rescue console whose Play demo reads at a glance to a judge 5 metres from the screen.

**Architecture:** Same React tree (`TopBar`, `MapView`, `RightPanel`, `Card`). Add one new overlay, `LiveStrip`, plus one pure helper, `spreadPins`. A shared token sheet (Task 1) is the only cross-task contract. After it, the top bar, the map and the panel are separate files with separate CSS, so Tasks 2–4 can run in parallel. Task 5 is visual QA in a real browser.

**Tech Stack:** Vite 8, React 19, TypeScript, react-leaflet 5, vitest (node env, `renderToString`), and `@fontsource` (new, bundled fonts).

## Plugin & Skill Map (binding: every task invokes what its row says)

Each implementer or reviewer subagent loads the listed skills via the `Skill` tool **before writing code**. It calls the listed MCP tools by their exact names; load them first with `ToolSearch("select:<name>")`. Every task ends with a **live look**: a Playwright screenshot that the implementer views and critiques against the Design Direction before committing. A task isn't done on green tests alone.

| Plugin | What it's used for | Skills / tools | Tasks |
|---|---|---|---|
| **frontend-design** | Design direction, and a self-critique ("remove one accessory") on every screenshot | Skill `frontend-design:frontend-design` | 1, 2, 3, 4, 5 |
| **modern-web-guidance** | Modern CSS, chosen over hacks: `@layer`, native nesting, `oklch()` tints via `color-mix()`, container queries on cards, `:has()` for state, `@starting-style` and view transitions for the pin drop and strip cross-fade, `prefers-reduced-motion`, `text-wrap: balance/pretty` | Skill `modern-web-guidance:modern-web-guidance` | 1, 2, 3, 4 |
| **playwright** (MCP) | Drive the real app, click Play demo, take screenshots at each beat, block font requests, test keyboard reach, read the console | `browser_navigate`, `browser_resize`, `browser_click`, `browser_wait_for`, `browser_take_screenshot`, `browser_snapshot`, `browser_press_key`, `browser_evaluate`, `browser_run_code_unsafe` (route blocking), `browser_console_messages`, `browser_emulate_media` (reduced motion) | live look in 1–4; full pass in 5 |
| **chrome-devtools-mcp** | Accessibility audit, contrast, LCP, a performance trace during Play, and a memory check across repeated Plays | Skills `chrome-devtools-mcp:chrome-devtools`, `chrome-devtools-mcp:a11y-debugging`, `chrome-devtools-mcp:debug-optimize-lcp`, `chrome-devtools-mcp:memory-leak-debugging`. Tools: `lighthouse_audit`, `performance_start_trace` / `performance_stop_trace` / `performance_analyze_insight`, `emulate` (CPU 4× throttle, reduced motion), `take_heapsnapshot`, `list_console_messages`, `get_css_styles` | 4 (a11y spot check), 5 |
| **superpowers** | Process: SDD execution, parallel dispatch, review, finishing the branch | `subagent-driven-development`, `dispatching-parallel-agents`, `verification-before-completion`, `finishing-a-development-branch` | all |
| **figma** (already installed) | Optional: after Task 5, push the final screens into a Figma file for the pitch deck | `figma:figma-generate-design` | after 5, only if you want it |

Not used, on purpose: `modern-web-guidance:chrome-extensions`, `chrome-devtools-mcp:cookie-debugging` and `chrome-devtools-cli`. This app has no extension and no cookies, and the MCP tools already cover the CLI's job.

**Live-look recipe** (used at the end of Tasks 1–4; the dev server is on 5173, started once by the controller):
1. `browser_resize` to 1440×900, then `browser_navigate` to `http://localhost:5173/?offline=1`.
2. Run the task's demo beat: `browser_click` on "Play demo", then `browser_wait_for` the text `Step N of 12`.
3. `browser_take_screenshot` to `docs/ui-qa/task-N-*.png`. Read the PNG, then critique it per `frontend-design`. Fix anything that fails, and reshoot.
4. `browser_console_messages`: no errors allowed.

**Spec:** No separate spec. The binding design brief is the **Design Direction** section below, written with the `frontend-design` skill. Behaviour must not change: every existing test in `tests/` keeps passing, apart from the edits named here.

## Design Direction (the brief every task builds to)

**Subject:** monsoon flood rescue in an Indian village. Callers speak Hindi, Malayalam and Bengali; the coordinator sees pins land on a map.
- **Audience:** hackathon judges watching a laptop or projector, then a district control-room operator.
- **Primary job:** make *voice in → pin on map → native-language reply out* unmistakable within 3 seconds.

**Concept: "Survey sheet in the rain."** It looks like a Survey of India topo sheet: cool, water-washed paper, ink-blue linework, and sectors drawn as survey grid lines. The triage colours are the only loud colour on screen. It's a light theme on purpose, because dark UIs wash out on projectors, and a dark theme would also land on the "near-black plus one acid accent" cliché.

**Palette (tokens in Task 1):**

| Token | Hex | Role |
|---|---|---|
| `--paper` | `#E9EFEE` | App background (cool sage-grey, not cream) |
| `--sheet` | `#F7FAF9` | Panels and cards |
| `--ink` | `#17303B` | Text, the top bar (deep river ink, not black) |
| `--ink-soft` | `#4F6670` | Secondary text |
| `--silt` | `#C9D6D4` | Rules, borders, sector lines |
| `--water` | `#2D6E8E` | Interactive accent, focus ring, channel buttons |
| `--red` | `#D7263D` | Triage RED |
| `--yellow` | `#E3A008` | Triage YELLOW |
| `--green` | `#1A7D52` | Triage GREEN |
| `--black` | `#232A2E` | Triage BLACK |
| `--grey` | `#9AA5AA` | Triage GREY (unverified) |

**Type:** one family across scripts, from **Anek** by Ek Type, an Indian foundry. Anek Latin, Anek Devanagari, Anek Malayalam and Anek Bangla share one design across all four scripts. That choice comes from the subject itself, not a default.
- Bundle the fonts via `@fontsource-variable/anek-*` so they still load in `?offline=1` with no network.
- Scale (1.25 ratio, 16px base): 12.8 / 16 / 20 / 25 / 31.25 / 39px.
- Use sentence case everywhere, with no ALL-CAPS labels.
- Set the `lang` attribute on any native-script text so the right Anek face renders.

**The one bold thing:** the **Live strip**, a wide caption band pinned to the bottom of the map. Each time a report lands, it shows two lines:
- the caller's words, with the English underneath;
- Sanket's spoken reply in native script, at 31px.

Everything else stays quiet.

**Layout (≥ 1100px):**
```
┌──────────────────────────────────────────────────────────────────┐
│ Sanket  [● Victim][● Radio][● Family][● Ask]   step 4/12  [Play] │  ink bar, 56px
├────────────────────────────────────────────┬─────────────────────┤
│                                            │ 2 notified · 3 open │
│        map (muted tiles, survey grid,      │ ┃RED  Temple    ... │
│        triage pins with head-counts)       │ ┃GRN  Temple  ✓     │
│                                            │ ┃GRY  Unknown  ...  │
│ ┌────────────────────────────────────────┐ │─ Call log ──────────│
│ │ "Paani seedhi tak…"  (English below)   │ │ newest first        │
│ │ 3 लोग, दादी चल नहीं सकती, मंदिर के पीछे। │ │                     │
│ └────────────────────────────────────────┘ │                     │
└────────────────────────────────────────────┴─────────────────────┘
```
- Below 1100px, the panel stacks under the map, and the map takes 55vh.
- Text is left-aligned throughout.

**Motion:** only one moment is orchestrated. When a report arrives:
- its pin drops in (scale 0.4 → 1, 220ms);
- the Live strip text cross-fades;
- RED pins that are still `open` ring 3 times over 6s and then stop. A loop longer than 5s would need a pause control (WCAG 2.2.2, per modern-web-guidance `motion`). The sector flash likewise runs 3 times, at 1.2s each, not `infinite`.

The sector flash keeps its existing class. Everything is disabled under `prefers-reduced-motion: reduce`.

**Avoid (frontend-design tells):**
- identical rounded cards with grey shadows, or coloured side stripes: each card wears a full-width **tear-off triage tag** (triage word and status on a coloured band with a dashed bottom edge);
- fading rescued cards with opacity, which fails contrast (Lighthouse measured 2.6:1): rescued cards get a dashed outline and a white tag with green text instead;
- gradient washes;
- `→` in button text;
- monospace data labels;
- emoji icons.

## Mockup

The approved look is the Design canvas at https://claude.ai/artifact/SecKahBfJFZVgmzhjFdVZH. Its boards are: step 2, step 10, the final step, and tokens and components. It was built from real `runScript` output. Implementers match it; where it and this plan differ, the mockup wins on look and this plan wins on behaviour.

**Copy changes from the mockup:** the request counter reads `N open requests` and `N callers told they are safe` (replacing `senders notified: N`). The feed heading is `Call log` (replacing `Transcript feed`). The relay button is `Relay to team`. Task 4 updates the `panel shows counter` and `transcript feed is newest first` tests to the new strings.

## Global Constraints

- Every commit is authored by the user's own git identity, with **no `Co-Authored-By` trailer and no mention of Claude** in commits or PRs.
- Work on branch `feat/ui-redesign` off `origin/main`, in `/home/ash/Projects/Sanket-foundation`.
- `npm test`, `npx tsc --noEmit` and `npm run build` all pass after every task.
- Only one new runtime dependency family is allowed: `@fontsource-variable/anek-latin`, `-anek-devanagari`, `-anek-malayalam` and `-anek-bangla`. No UI kits, CSS frameworks or icon packages; icons are inline SVG.
- Don't change reducer, pipeline or demo logic (`src/lib/*`). The one exception is the `useDemo` return shape in Task 2.
- These visible strings stay, because tests assert them:
  - `Victim SOS`, `Rescue radio`, `Family search`, `Ask Sanket`, `Play demo`
  - `Confirm rescue`, `Confirm death`, `Relay`, `Confirm match`, `Contradiction`
- Map tiles are CARTO Positron no-labels, `https://{s}.basemaps.cartocdn.com/light_nolabels/{z}/{x}/{y}{r}.png`. The attribution is `&copy; OpenStreetMap contributors &copy; CARTO`.
- Accessibility floor: a visible `:focus-visible` ring (2px `--water`), text contrast ≥ 4.5:1 on `--sheet`, every button has an accessible name, and `prefers-reduced-motion` is respected.

## Review Focus

1. **Overlapping pins:** two requests at one landmark (step 9's second GREEN temple pin, issue #14). Both must stay visible and clickable, with neither hidden. This is pinned by the `spreadPins` tests in Task 3.
2. **Long native-script text** in the Live strip and on cards, such as a Malayalam reply in a narrow 1100px window. It must wrap, never overflow or clip. Checked in the Task 5 screenshot at 1100×800.
3. **Empty state before Play:** the Live strip with no reports, and a panel holding only the 2 seeds. It must say what to do ("Press Play demo or hold a channel to speak"), not show a blank band. This is pinned by the `LiveStrip` empty test in Task 3.
4. **GREY and unknown-language reports:** no `lang` attribute, the label "Unknown", and no crash in the Live strip. This is pinned by the `LiveStrip` null-language test in Task 3.
5. **Fonts offline:** with `?offline=1` and the network blocked, Devanagari and Malayalam still render in Anek and not tofu. Checked in Task 5 with Playwright request blocking.

---

### Task 1: Design tokens, fonts, shell layout

**Files:**
- Create: `src/ui/styles/tokens.css` (custom properties only), `src/ui/styles/base.css` (reset, body, shell grid, focus, reduced motion)
- Delete: `src/ui/styles.css`. Its component rules move into the per-component sheets made in Tasks 2–4. Until then, keep the current component rules in `base.css` under a `/* legacy: moved by tasks 2-4 */` block, so the app still renders.
- Modify: `src/main.tsx` (import the 4 fontsource packages and the two sheets), `src/ui/labels.ts`, `package.json`
- Test: `tests/ui.test.tsx`

**Interfaces:**
- Produces:
  - the CSS custom properties from the palette table;
  - type-scale vars `--step--1 … --step-4` (12.8 / 16 / 20 / 25 / 31.25 / 39px);
  - `--radius-s: 4px`, `--radius-m: 8px`;
  - `--font: 'Anek Latin Variable', 'Anek Devanagari Variable', 'Anek Malayalam Variable', 'Anek Bangla Variable', system-ui, sans-serif`.
- Produces in `labels.ts`:
  - `TRIAGE_COLOUR` with the new hexes;
  - `STATUS_LABEL: Record<Request['status'], string>`, with values `open` → `Open`, `assigned` → `Team assigned`, `rescue_pending` → `Rescue pending`, `rescued` → `Rescued`.
- Produces the shell classes `.app-shell` (grid rows `56px 1fr`) and `.main-layout` (grid columns `1fr 440px`, stacking below 1100px).

**Load first:** `frontend-design:frontend-design` and `modern-web-guidance:modern-web-guidance`. Use the guidance to pick the cascade-layer setup and the `color-mix(in oklch, …)` tint tokens (`--red-tint`, `--yellow-tint`, and so on, at 12% over `--sheet`). Also confirm `text-wrap: pretty` and `font-display: swap` support.

- [ ] **Step 1: Update the colour test and add the status-label test in `tests/ui.test.tsx`.**
```ts
expect(TRIAGE_COLOUR).toEqual({ RED: '#D7263D', YELLOW: '#E3A008', GREEN: '#1A7D52', BLACK: '#232A2E', GREY: '#9AA5AA' })
test('status labels are sentence case', () => {
  expect(STATUS_LABEL).toEqual({ open: 'Open', assigned: 'Team assigned', rescue_pending: 'Rescue pending', rescued: 'Rescued' })
})
```
- [ ] **Step 2:** Run `npx vitest run tests/ui.test.tsx`. Expected: FAIL (old hexes, no `STATUS_LABEL`).
- [ ] **Step 3:** Run `npm i @fontsource-variable/anek-latin @fontsource-variable/anek-devanagari @fontsource-variable/anek-malayalam @fontsource-variable/anek-bangla`. Then write the two sheets and update `labels.ts` and `main.tsx`. Use `@layer tokens, base, components;` so that later component sheets never fight `base` on specificity.
- [ ] **Step 4:** Run `npm test && npx tsc --noEmit && npm run build`. Expected: all pass.
- [ ] **Step 5: Live look.** Follow the recipe, skipping step 2 (no progress text yet), and save `docs/ui-qa/task-1-start.png`. Then `browser_evaluate` `getComputedStyle(document.body).fontFamily`; it must start with `"Anek Latin Variable"`.
- [ ] **Step 6:** Commit: `git commit -m "feat(ui): design tokens, Anek fonts, shell grid"`.

### Task 2: Top bar as a voice console, with demo progress

**Files:**
- Modify: `src/ui/TopBar.tsx`, `src/ui/useDemo.ts` (return shape only), `src/App.tsx` (pass the new props)
- Create: `src/ui/styles/topbar.css`
- Test: `tests/ui.test.tsx`

**Interfaces:**
- Consumes: Task 1 tokens.
- Produces:
  - `useDemo(...)` returns `{ running: boolean; play: () => Promise<void>; step: number; total: number }`. `step` is 0 before Play and goes 1…`total` as each script step starts; `total` is `script.length` (12).
  - New `TopBarProps` fields: `demoStep?: number`, `demoTotal?: number`.

**Design:**
- Ink bar (`--ink`). Wordmark "Sanket" at `--step-2`, weight 700.
- The four channels form one segmented group (`role="group"`, `aria-label="Speak on a channel"`). Each button has a 16px inline-SVG glyph and its label:
  - Victim: an SOS wave
  - Radio: an antenna
  - Family: two heads
  - Ask: a question bubble
- The active channel shows a pulsing red dot and `aria-pressed="true"`.
- Play demo is the only filled button (`--water`).
- While the demo runs, the button shows `Step 4 of 12` and a 2px progress bar runs along the bottom edge of the bar.
- The offline pill reads `Offline: scripted answers`.

**Load first:** `frontend-design:frontend-design` and `modern-web-guidance:modern-web-guidance`. Use native `:has()` (`.topbar:has([aria-pressed="true"])` tints the bar while recording) rather than extra React state. Drive the progress bar with a CSS custom property `--progress` set inline, plus `transition: inline-size`.

- [ ] **Step 1: Write the failing test.**
```ts
test('top bar shows demo progress and pressed channel', () => {
  const html = renderToString(<TopBar onMic={() => {}} onDemo={() => {}} demoRunning demoStep={4} demoTotal={12} />)
  expect(html).toContain('Step 4 of 12')
  const live = renderToString(<TopBar onMic={() => {}} onDemo={() => {}} activeChannel="radio" />)
  expect(live).toMatch(/aria-pressed="true"[^>]*>[\s\S]*?Rescue radio/)
  expect(live).toContain('aria-label="Speak on a channel"')
})
```
- [ ] **Step 2:** Run `npx vitest run tests/ui.test.tsx -t "demo progress"`. Expected: FAIL.
- [ ] **Step 3:** Implement. In `useDemo`, call `setStep(i + 1)` at the top of each loop iteration, and `setStep(0)` in `finally`.
- [ ] **Step 4:** Run `npm test && npx tsc --noEmit`. Expected: PASS. The existing "top bar labels" test still passes.
- [ ] **Step 5: Live look.**
  - Run the recipe and wait for `Step 4 of 12`, saving `docs/ui-qa/task-2-step4.png`.
  - Then `browser_press_key` Tab ×6 from page load, take a `browser_snapshot`, and confirm focus reaches all 4 channels and Play, with a visible ring in the screenshot.
- [ ] **Step 6:** Commit: `git commit -m "feat(ui): voice-console top bar with demo progress"`.

### Task 3: Map: muted tiles, head-count pins, spread overlaps (#14), Live strip

**Files:**
- Create: `src/ui/pins.ts`, `src/ui/LiveStrip.tsx`, `src/ui/styles/map.css`
- Modify: `src/ui/MapView.tsx`, `src/App.tsx` (render `<LiveStrip state={state} />` inside the map container)
- Test: `tests/ui.test.tsx` (add `Marker` to the `react-leaflet` mock, and add tests)

**Interfaces:**
- Consumes: Task 1 tokens, `TRIAGE_COLOUR`, `STATUS_LABEL`.
- Produces:
  - `spreadPins(requests: Request[]): Map<string, [number, number]>`. Requests sharing identical `lat,lng` after the first are placed on a circle of radius 0.0015° (about 34px at zoom 15; 20m would be only 4px and still overlap) around it, with a dashed tether line back to the true point, at angles `k * 2π / n`. A single request keeps its exact coordinates. Order follows the input array.
  - `pinIcon(req: Request, fresh: boolean): L.DivIcon`. It renders `<span class="pin pin-{triage} [pin-open-red] [pin-fresh]">{people}</span>`; `iconSize` is `[30, 30]`.
  - `LiveStrip({ state }: { state: State })`.

**Design:**
- Tiles: the CARTO URL from Global Constraints.
- Sector polygons: a dashed 1px `--ink-soft` stroke, no fill, plus a permanent sector label tooltip ("Sector 3") in `--ink-soft`. The flash keeps `sector-flash` and remount-by-key, but its colours become `--yellow` stroke 3 and fill opacity 0.25.
- Pins are a 30px circle in the triage colour with a 2px `--sheet` border, showing the head-count in white bold at `--step-0`.
- A rescued request shows a check glyph instead of the count.
- Confidence rings stay as dashed circles at 0.10 fill.
- The tooltip uses `STATUS_LABEL`.
- `fresh` means the request contains the newest report id, which drives the drop-in animation.
- **LiveStrip:** absolutely positioned at bottom 16px, left/right 16px, `z-index: 500`, with a `--sheet` background at 94% opacity and a 4px left edge in the triage colour of the newest report's request. It has three rows:
  - the caller (`channel · sender · language`) and the transcript at `--step-1`, with English beneath in `--ink-soft`;
  - the newest `state.spoken` entry's text at `--step-3`, inside `<p lang={spoken.lang}>`;
  - `aria-live="polite"` on the container.
- **Empty state:** "Press Play demo, or pick a channel and speak."

**Load first:** `frontend-design:frontend-design` and `modern-web-guidance:modern-web-guidance`.
- Use `@starting-style` for the pin drop-in. It needs no JS animation library, and a Leaflet divIcon gets inserted fresh, which is exactly when `@starting-style` fires.
- Use a keyed re-mount plus `@starting-style` for the Live strip cross-fade.
- Use `text-wrap: pretty` on the native-script reply.
- Put the ring pulse in an `@media (prefers-reduced-motion: no-preference)` block.

- [ ] **Step 1: Write the failing tests.**
```ts
test('spreadPins separates same-spot requests and keeps singles exact', () => {
  const a = { ...S.requests[0], id: 'a', lat: 10, lng: 76 }
  const b = { ...a, id: 'b' }, c = { ...a, id: 'c', lat: 11 }
  const out = spreadPins([a, b, c])
  expect(out.get('a')).toEqual([10, 76])
  expect(out.get('c')).toEqual([11, 76])
  expect(out.get('b')).not.toEqual([10, 76])
  const [lat, lng] = out.get('b')!
  expect(Math.hypot(lat - 10, lng - 76)).toBeCloseTo(0.0015, 6)
})
test('final demo state: both temple GREEN pins get distinct positions', () => {
  const temple = S.requests.filter(r => r.landmarkId === 'temple')
  const pos = spreadPins(S.requests)
  expect(new Set(temple.map(r => pos.get(r.id)!.join())).size).toBe(temple.length)
})
test('LiveStrip empty state', () => {
  const empty = { ...S, reports: [], spoken: [] }
  expect(renderToString(<LiveStrip state={empty} />)).toContain('Press Play demo')
})
test('LiveStrip shows newest reply in native script with lang', () => {
  const html = renderToString(<LiveStrip state={S} />)
  const last = S.spoken[S.spoken.length - 1]
  expect(html).toContain(`lang="${last.lang}"`)
  expect(html).toContain(last.text)
  expect(html).toContain('aria-live="polite"')
})
test('LiveStrip with a null-language report shows Unknown', () => {
  const r = rep('victim', { language: null, triage: 'GREY', confidence: 0 }, { transcript: '(unintelligible)' })
  const html = renderToString(<LiveStrip state={{ ...S, reports: [r], spoken: [] }} />)
  expect(html).toContain('Unknown')
  expect(html).toContain('(unintelligible)')
})
```
- [ ] **Step 2:** Run `npx vitest run tests/ui.test.tsx`. Expected: FAIL (modules missing). The existing sector-flash key test must still pass after implementation; don't change polygon keys.
- [ ] **Step 3:** Implement `pins.ts`, `LiveStrip.tsx` and the `MapView` changes. Use `Marker` with `pinIcon` in place of `CircleMarker`, at the position from `spreadPins`.
- [ ] **Step 4:** Run `npm test && npx tsc --noEmit`. Expected: PASS.
- [ ] **Step 5: Live look.**
  - Run the recipe, waiting for `Step 2 of 12` (merged temple pin, Malayalam reply in the strip) and then `Step 10 of 12` (both temple pins). Save `task-3-step2.png` and `task-3-step10.png`.
  - At 1100×800, `browser_take_screenshot` the strip and confirm the Malayalam text wraps without clipping.
  - `browser_emulate_media` `reducedMotion: 'reduce'`, reload, and confirm with `browser_evaluate` that the computed `animation-name` on `.pin-open-red` is `none`.
- [ ] **Step 6:** Commit: `git commit -m "feat(ui): survey-sheet map, head-count pins, live strip; spread overlapping pins (#14)"`. Closes #14.

### Task 4: Incident panel, cards and call log

**Files:**
- Modify: `src/ui/RightPanel.tsx`, `src/ui/Card.tsx`
- Create: `src/ui/styles/panel.css`
- Test: `tests/ui.test.tsx`

**Interfaces:**
- Consumes: Task 1 tokens, `STATUS_LABEL`, `TRIAGE_COLOUR`.
- Produces: no new exports.

**Design:**
- **Panel header:** two inline figures, `3 open requests` and `2 callers told they are safe`, in `--ink` at `--step-1` with a weight contrast. This isn't a big-number hero tile.
- **Card order:** cards needing action first (not `rescued`, or holding an unconfirmed match), newest first; rescued cards sink to the bottom with a dashed outline and keep full text contrast.
- **Card:**
  - white background, a 1px `--silt` border, `--radius-s`, no shadow, topped by the tear-off triage tag (see the `Kit` artboard in the mockup);
  - row 1 holds the triage word (coloured text, weight 700), the landmark at `--step-1`, and the status from `STATUS_LABEL` on the right;
  - row 2 holds the facts as short chips (people, sector, team call sign, vulnerability, merge badge);
  - alerts appear as a full-width `--yellow`-tinted bar ("Contradiction: …") above the reports;
  - transcripts are collapsed to the latest report, with a `<details>` element summarised as "N earlier reports";
  - actions are right-aligned. The primary action (Relay / Confirm rescue / Confirm match) is filled `--water`; Confirm death is outlined `--red`.
  - native `<audio>` stays, styled to 32px height.
- **Call log:** heading `Call log`, newest first. Each entry is one compact row with channel glyph, sender, language and transcript.

**Load first:** `frontend-design:frontend-design`, `modern-web-guidance:modern-web-guidance` and `chrome-devtools-mcp:a11y-debugging`.
- Use a container query on `.cards-list` (`container-type: inline-size`) so chips wrap to two rows under 380px.
- Use `:has(.alert-pill)` to give alerted cards a `--yellow` top edge.
- Use native `<details>`/`<summary>` for earlier reports, with no React state.

- [ ] **Step 1: Write the failing tests.**
```ts
test('rescued cards sink below open ones', () => {
  const html = renderToString(<RightPanel state={S} dispatch={() => {}} />)
  const rescuedIdx = html.indexOf('Rescued')
  const openIdx = html.search(/data-status="(open|assigned|rescue_pending)"/)
  expect(openIdx).toBeGreaterThan(-1)
  expect(openIdx).toBeLessThan(rescuedIdx)
})
test('card shows sentence-case status and collapses earlier reports', () => {
  const temple = S.requests.find(r => r.landmarkId === 'temple' && r.reportIds.length >= 3)!
  const html = renderToString(<Card request={temple} state={S} dispatch={() => {}} />)
  expect(html).not.toContain('rescue_pending')
  expect(html).toContain('earlier reports')
})
```
- [ ] **Step 2:** Run `npx vitest run tests/ui.test.tsx`. Expected: FAIL.
- [ ] **Step 3:** Implement, and add a `data-status` attribute on `<article class="card">`. Remove the `/* legacy */` block from `base.css` once Tasks 2–4 have all landed; whichever of the three lands last does this.
- [ ] **Step 4:** Run `npm test && npx tsc --noEmit && npm run build`. Expected: PASS, including every existing card test.
- [ ] **Step 5: Live look and a11y spot check.**
  - Run the recipe, waiting for `Step 6 of 12` (Contradiction bar plus the GREY Charlie card). Save `task-4-step6.png`.
  - Then use the chrome-devtools MCP: `navigate_page` to the same URL, `get_css_styles` on `.card-status` and `.chip`, and confirm a contrast of ≥ 4.5:1 on `--sheet` per the a11y-debugging skill.
- [ ] **Step 6:** Commit: `git commit -m "feat(ui): triage-edged incident cards, sorted panel, compact call log"`.

### Task 5: Full visual QA with Playwright and Chrome DevTools, then one fix wave

**Files:**
- Modify: only what the findings need, in `src/ui/**`.
- Create: `docs/ui-qa/` (screenshots plus `README.md` with the checklist), committed so the team and judges can see them.

**Load first:**
- `frontend-design:frontend-design` (critique rules)
- `chrome-devtools-mcp:chrome-devtools`
- `chrome-devtools-mcp:a11y-debugging`
- `chrome-devtools-mcp:debug-optimize-lcp`
- `chrome-devtools-mcp:memory-leak-debugging`
- `superpowers:verification-before-completion`

**Playwright pass (`mcp__plugin_playwright_playwright__*`):**
- [ ] **Step 1:** Run `npm run dev` in the background. Then `browser_resize` to 1440×900 and `browser_navigate` to `http://localhost:5173/?offline=1`.
- [ ] **Step 2:** `browser_click` "Play demo". For N = 1…12, `browser_wait_for` the text `Step N of 12`, then `browser_take_screenshot` to `docs/ui-qa/beat-NN.png`. After the run ends, save `docs/ui-qa/final.png`.
- [ ] **Step 3:** Repeat at `browser_resize` 1280×720 (projector) and 1100×800 (narrowest desktop), saving only the start, step 2, step 6 and final shots. Then do 390×844 (phone, stacked layout), final only.
- [ ] **Step 4: Offline fonts.** Use `browser_run_code_unsafe` with `await page.route('**/fonts.googleapis.com/**', r => r.abort())`, as a guard that nothing reaches out to a font CDN. Reload, then `browser_evaluate` `document.fonts.check('16px "Anek Devanagari Variable"', 'मंदिर')`; it must be `true`. Also check the same for Malayalam.
- [ ] **Step 5: Reduced motion.** `browser_emulate_media` `reducedMotion: 'reduce'`, replay to step 2, and screenshot `beat-02-reduced.png`. No pulse and no drop-in.
- [ ] **Step 6:** `browser_console_messages`: 0 errors, and no warnings except the intentional `demo: skipped`.

**Chrome DevTools pass (`mcp__plugin_chrome-devtools-mcp_chrome-devtools__*`):**
- [ ] **Step 7:** `new_page` at the URL, then `lighthouse_audit` (categories: accessibility, best practices). Pass requires accessibility ≥ 95 and best practices ≥ 90. Fix each flagged node using the a11y-debugging skill's method.
- [ ] **Step 8:** `performance_start_trace` with reload, then `performance_stop_trace` and `performance_analyze_insight` for LCP, following debug-optimize-lcp. Target: LCP < 2.5s on localhost with `emulate` CPU throttling 4×. Preload the Anek Latin woff2 if it's the LCP blocker.
- [ ] **Step 9:** Start a trace, `click` Play demo, stop the trace after step 12. There must be no long task over 200ms during pin drops or strip changes.
- [ ] **Step 10: Memory.** `take_heapsnapshot`, press Play 3 times (waiting for each run to end), then `take_heapsnapshot` again. Following memory-leak-debugging, the retained Leaflet layers and `Audio` and blob URLs must not grow per run.

**Critique and fix:**
- [ ] **Step 11:** Write `docs/ui-qa/README.md` as a pass/fail checklist with screenshot references:
  - reply text ≥ 31px and readable at projector size;
  - both temple pins are visible at step 10;
  - the sector flash is visible at step 12;
  - no overflow at 1100px;
  - none of the "Avoid" list appears;
  - the `frontend-design` "remove one accessory" check is done, naming what was removed.
- [ ] **Step 12:** Fix every failing item, re-shoot the affected beats with Playwright, then run `npm test && npx tsc --noEmit && npm run build`.
- [ ] **Step 13:** Commit: `git commit -m "chore(ui): visual QA screenshots, a11y and perf fixes"`.

**Optional (figma):** if you want the screens in your pitch deck, run `figma:figma-generate-design` with `final.png` and `beat-02.png` to make an editable Figma frame.

## Execution notes

- Task 1 must land first. Tasks 2, 3 and 4 touch disjoint files except `App.tsx` (2 and 3) and `tests/ui.test.tsx` (all three). Run them as **parallel subagents in separate worktrees**, then merge in the order 2 → 3 → 4, resolving the trivial test-file and `App.tsx` conflicts at merge. Task 5 runs last on the merged branch.
- Out of scope, still open for 100%:
  - #6, record the 9 demo clips;
  - #15, native-speaker check, live-key mic test, and README TODOs.
