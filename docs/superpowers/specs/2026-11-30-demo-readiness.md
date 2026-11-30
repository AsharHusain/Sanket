# Sanket demo-readiness spec

**Status:** draft · **Date:** 2026-11-30 · **Source:** two-axis code review of `main` @ 6aa6e8c against `docs/superpowers/plans/2026-11-30-sanket-prototype.md`

## Problem

All 11 plan tasks are merged and 145 tests, `tsc` and `vite build` pass. But Play demo is not yet what we promised the judges in `submissions/round1/`:

- no caller audio plays
- read-backs mispronounce landmarks
- a live run can halt mid-script
- the voice I/O layer has no tests

## Goal

A judge presses **Play demo**, in offline or live mode. They then:

- hear every scripted caller line
- hear native-script replies under 20 words
- see every beat from the plan's "After execution" checklist

Nothing throws, and the voice I/O code is covered by tests.

## Non-goals

- New features, new languages, or a persistent offline queue (IndexedDB).
- Refactors beyond the de-duplication listed in R8.

## Requirements

Each requirement is one ticket. P0 blocks the demo, P1 should land before demo day, and P2 is cleanup.

### R1 — Record and ship demo clips (P0, human + script)
The plan's Task 11 requires `ls public/demo/clips/*.wav | wc -l` to print `9`. `public/` does not exist yet.
- **Acceptance:**
  - The 9 clips named in `demo/script.json` exist under `public/demo/clips/` with rain or static mixed in, produced by `scripts/make-clips.ts`.
  - Play demo plays each one before its step.
- **Note:** a person records the voice lines, and then the script mixes in the noise.

### R2 — Read-backs speak the landmark in native script (P0)
- **Problem:** `store.ts:120` passes the raw `x.landmark` into `readBack`, which yields "3 लोग, … mandir ke peeche।". TTS mispronounces the Latin text.
- **Fix:** when `matchLandmark` hits, use `landmark.names[lang]` plus the relation word in that language, as `relayBrief` already does. Fall back to the raw text only when there is no match.
- **Acceptance:**
  - The Hindi temple read-back equals `3 लोग, दादी चल नहीं सकती, मंदिर के पीछे। टीम को बता दिया। गलत हो तो 'गलत' बोलिए।`
  - The Malayalam read-back contains no Latin letters.
  - Update the plan's Task 4 test (line ~292), which currently expects the raw text.

### R3 — Play demo never halts on an unresolved action (P0)
- **Problem:** `resolveAction` throws when it finds no target (`demo.ts`), and `useDemo.ts` doesn't catch it.
- **Acceptance:**
  - An unresolved action step is skipped with a `console.warn`, and the script continues.
  - A test runs the script with one action step whose landmark is absent and asserts the remaining steps still dispatch.

### R4 — Voice I/O tests (P1, owner Niranjan)
Tasks 8 and 9 named `tests/extract.test.ts` and `tests/pipeline.test.ts`, and neither file exists.
- **Acceptance (extract):**
  - `validate` rejects a missing key, a bad enum and an out-of-range confidence.
  - `extract` retries exactly once and then returns `GREY_EXTRACTION`.
  - A valid first answer returns after a single call.
- **Acceptance (pipeline):**
  - `toReport` returns the fixture when the fetch fails.
  - With `offline=true` and a fixture, it makes no fetch.
  - `createUploader` queues on `TypeError` and drains on the `online` event.
  - `silenceTracker` follows the plan's frames: stop after 2 s of silence once speech has started, prompt at 8 s of silence, call back at 16 s.

### R5 — Family search returns up to 3 candidates (P1)
- **Problem:** the human check expects "3 family candidates with reasons", but the script yields only 1, because only step 9 carries a `person`.
- **Acceptance:**
  - `demo/script.json` gives `person` data to at least 3 victim or radio steps.
  - The family step produces exactly 3 matches.
  - The top match has score ≥ 3 and has reasons.
  - `tests/acceptance.test.ts` asserts all of this.

### R6 — Spoken request age matches the script (P1)
- **Problem:** seeds are timestamped at page load but the ask report uses `Date.now()`, so the spoken age reads "22 + minutes since load".
- **Fix:** seed with `createdAt` relative to the ask time. For example, the demo sets `now` once at Play and passes it through.
- **Acceptance:** the sector answer says "22 मिनट" whenever Play is pressed.

### R7 — Cap `vulnerability_note` at 5 words (P1)
- **Problem:** the 20-word read-back limit depends on this cap, but only the prompt enforces it.
- **Acceptance:**
  - `validate` (or `readBack`) truncates the note to 5 words.
  - A test with a 12-word note produces a read-back under 20 words.

### R8 — De-duplicate shared helpers (P2)
- **Acceptance:**
  - One `greyExtraction(transcript)` in `src/lib/`, used by `server/extract.ts`, `pipeline.ts` and `App.tsx`.
  - `isGrey` exported from `store.ts` and used by `App.tsx`.
  - One mime→extension helper in `server/index.ts`.
  - The schema's `required` list derived from the same key list `validate` uses.
  - The schema is formatted one field per line.

### R9 — Decide the step-9 second temple pin (P2, decision)
- **Problem:** the rescue report's count differs, so it creates a GREEN pin at the temple that overlaps the rescued one.
- **Decide one:**
  - **(a)** It's intended (a rescue is a separate record). Then offset the pin and label it.
  - **(b)** Merge rescued radio reports into a rescued request at the same landmark, whatever the count.
- **Acceptance:** the chosen behaviour is pinned by a test.

### R10 — Human checks (P1, human only)
- A native speaker reviews the ml and bn reply templates (the `TODO` markers in `replies.ts`).
- Run a live mic test with keys: a Hindi report, then "galat", then a corrected count.
- Walk the plan's "After execution" checklist end to end.
- Clear the TODOs at `README.md:28-30`.

## Suggested order
R2 → R3 → R7 → R6 → R5 (all touch store and demo; one owner, one branch) ∥ R4 (Niranjan) ∥ R1 + R10 (humans) → R8 → R9.
