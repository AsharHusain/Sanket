# Sanket Demo-Readiness Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development to implement this plan task-by-task.

**Goal:** Close the code tickets from the review of `main` (#7–#14) so Play demo speaks native-script replies, never halts, and the voice I/O layer is tested.

**Architecture:** Small, surgical changes to the existing reducer (`src/lib/store.ts`), reply templates (`src/lib/replies.ts`), demo runner (`src/lib/demo.ts`, `src/ui/useDemo.ts`), demo data and the server. No new dependencies.

**Tech Stack:** Vite + React + TypeScript, vitest, Node ≥24 type stripping for `server/*.ts`.

**Spec:** `docs/superpowers/specs/2026-11-30-demo-readiness.md` (one requirement per GitHub issue: R2=#7, R3=#8, R4=#9, R5=#10, R6=#11, R7=#12, R8=#13, R9=#14).

## Global Constraints

- Spoken replies: < 20 words (`wordCount`), native script for hi/ml/bn, numbers as digits.
- API keys stay server-only. No new dependencies.
- `npx vitest run` and `npx tsc --noEmit -p .` pass after every task. The 145 existing tests keep passing, except where a task explicitly updates an assertion.
- `server/*.ts` runs under Node type stripping: files it imports from `src/` must use `import type` for types and explicit `.ts` extensions for value imports, with no JSON imports.
- Commit messages must not mention Claude and must not carry a Co-Authored-By trailer.
- The offline acceptance test (`tests/acceptance.test.ts`) remains the demo's source of truth.

## Review Focus

- A landmark-less victim report must still read back sensibly (raw phrase fallback, or empty when there is none).
- A demo step whose target is missing must not stop the remaining steps.
- Pressing Play twice in one session must restart cleanly from the seed.

---

### Task 1: Read-backs in native script, note capped (R2 #7, R7 #12)

**Files:** Modify `src/lib/replies.ts` and `src/lib/store.ts`. Tests go in `tests/replies.test.ts`, `tests/store-ingest.test.ts` and `tests/acceptance.test.ts`.

**Interfaces:**
- Produces `landmarkPhrase(lang: Lang, lm: { names: Record<Lang, string> }, rel: Relation | null): string` in `replies.ts`.
- Relation words by language:
  - hi uses the existing `REL_HI` (`के पीछे`, `के पास`, `के सामने`, `में`). For hi, ml and bn the phrase is `${name} ${rel}`.
  - ml: behind `പിന്നിൽ`, near `അടുത്ത്`, front `മുന്നിൽ`, inside `ഉള്ളിൽ`.
  - bn: behind `পিছনে`, near `কাছে`, front `সামনে`, inside `ভিতরে`.
  - en: `behind the`, `near the`, `in front of the`, `inside the`. For en the phrase is `${rel} ${name}`.
  - A null `rel` gives just the name. Mark ml/bn with `// TODO native-speaker check`.
- `readBack` keeps its signature. It now also truncates `note` to its first 5 whitespace-separated words before templating. The existing 3-word cap on the landmark phrase stays.
- In `store.ts` ingest, the read-back passes `landmarkPhrase(lang, lm, x.relation)` when `matchLandmark` matched (`lm`). Otherwise it passes the raw `x.landmark ?? ''`.

- [ ] **Step 1: Write failing tests**
  - `landmarkPhrase('hi', temple, 'behind') === 'मंदिर के पीछे'`
  - `landmarkPhrase('ml', temple, 'behind') === 'അമ്പലം പിന്നിൽ'`
  - `landmarkPhrase('en', temple, null) === 'temple'`
  - A readBack with a 12-word note has `wordCount < 20` and contains only the note's first 5 words.
  - Ingest test: a hi victim report with landmark `mandir ke peeche` and relation `behind` reads back exactly `3 लोग, दादी चल नहीं सकती, मंदिर के पीछे। टीम को बता दिया। गलत हो तो 'गलत' बोलिए।` (people 3, note `दादी चल नहीं सकती`).
  - An ml victim report matched to temple produces a read-back with no `[A-Za-z]`.
  - A report whose landmark doesn't match reads back the raw phrase.
  - Update any existing test that asserted the raw-Latin read-back (e.g. `mandir ke peeche` inside a read-back).
- [ ] **Step 2: Run** `npx vitest run tests/replies.test.ts tests/store-ingest.test.ts`. Expect the new tests to FAIL.
- [ ] **Step 3: Implement** the changes above. Optionally let `relayBrief` reuse `landmarkPhrase('hi', …)` if its output stays byte-identical.
- [ ] **Step 4: Run** `npx vitest run && npx tsc --noEmit -p .`. Expect all tests to pass.
- [ ] **Step 5: Commit** `fix: read-backs speak the landmark in native script, cap note at 5 words`

### Task 2: Play demo never halts on an unresolved action (R3 #8)

**Files:** Modify `src/lib/demo.ts` and `src/ui/useDemo.ts`. Test in `tests/acceptance.test.ts`, or a new `tests/demo.test.ts`.

**Interfaces:**
- `resolveAction(s, step): Action | null` returns `null` instead of throwing when no target is found.
- `runScript` skips a `null` action.
- `useDemo` skips a `null` action, calls `console.warn('demo: skipped', step)`, and continues to the next step.

- [ ] **Step 1: Write failing test.** Run `runScript` on `[relay(landmark: 'nowhere'), <the first clip step from demo/script.json>]`. It must not throw, and the resulting state has 1 request created from the clip, on top of the seed.
- [ ] **Step 2: Run** the test. Expect FAIL, because the current code throws.
- [ ] **Step 3: Implement** the changes.
- [ ] **Step 4: Run** the full suite and tsc. Expect PASS.
- [ ] **Step 5: Commit** `fix: demo skips unresolved actions instead of halting`

### Task 3: Spoken request age is stable (R6 #11)

**Files:** Modify `src/lib/types.ts`, `src/lib/store.ts`, `src/ui/useDemo.ts` and `src/App.tsx` (only to pass the seed if needed). Test in `tests/store-queries.test.ts` or a new test.

**Interfaces:**
- New action `{ type: 'reset'; seed: SeedRequest[]; now: number }`. The reducer returns `initialState(seed, now)`.
- `useDemo` captures `t0 = Date.now()` when Play starts.
  - It dispatches `reset` with the demo seed (`demo/seed.json`) and `t0` before the first step.
  - It stamps every scripted report's `at` with `t0`, overriding what `toReport` set. This mirrors `runScript`, which uses one `now` for every step.

- [ ] **Step 1: Write failing tests.**
  - `reduce(anyState, {type:'reset', seed, now})` deep-equals `initialState(seed, now)`, ignoring generated ids: compare with the ids stripped.
  - A state reset at `now`, followed by an ask report about sector 3 with `at: now`, speaks `सबसे पुरानी रिक्वेस्ट 22 मिनट`.
- [ ] **Step 2: Run** the tests. Expect FAIL.
- [ ] **Step 3: Implement** the changes.
- [ ] **Step 4: Run** the full suite and tsc. Expect PASS.
- [ ] **Step 5: Commit** `fix: Play demo resets seed time so spoken ages match the script`

### Task 4: Family search returns 3 candidates; second temple pin pinned (R5 #10, R9 #14)

**Files:** Modify `demo/script.json` and `tests/acceptance.test.ts`.

**Ruling for R9:** the step-9 radio report (1 person rescued near the temple, with `person` and `destination`) is the separate rescued individual that the family search must find. The second temple pin is intended, so keep the behaviour and pin it with a test.

**Interfaces:**
- Give `fixture.x.person` to step 1 (hi victim, `{age_band:'elderly', gender:'f', clothing:[]}`) and to step 4 (radio rescued from the temple house, for example `{age_band:'adult', gender:'f', clothing:['red']}`).
- Keep step 9 the strongest match. Do not change any other field.
- Check the family step (10) fixture's `person` so the three candidates score 5 (step 9), then lower distinct scores, all greater than 0.

- [ ] **Step 1: Write failing acceptance tests.**
  - The family report has exactly 3 matches, sorted descending.
  - The top match's score is ≥ 3, its `reasons` are non-empty, and its `reportId` is step 9's report.
  - There are exactly 2 temple requests. One is the merged bilingual pin, and the other is a GREEN, rescued, 1-person request.
- [ ] **Step 2: Run** `npx vitest run tests/acceptance.test.ts`. Expect FAIL on the match count.
- [ ] **Step 3: Edit** `demo/script.json`.
- [ ] **Step 4: Run** the full suite and tsc. Expect PASS, including all existing acceptance tests (one confirmed match; every reply < 20 words).
- [ ] **Step 5: Commit** `fix: demo family search yields 3 candidates; pin the separate rescue record`

### Task 5: Voice I/O tests (R4 #9)

**Files:** Create `tests/extract.test.ts` and `tests/pipeline.test.ts`. Production code changes only if a test exposes a real bug; report any in DONE_WITH_CONCERNS.

**Interfaces (existing):**
- `server/extract.ts`: `validate(o)`, `extract(transcript, channel, lang, call)` and `GREY_EXTRACTION(transcript)`.
- `src/lib/pipeline.ts`: `toReport(blob, channel, sender, fixture?, offline?)` and `createUploader(send, online)`.
- `src/lib/recorder.ts`: `silenceTracker({stopAfterMs, noSpeechMs, threshold})`.

- [ ] **Step 1: Write the tests.**
  - `validate` rejects a missing key, a bad triage enum, and confidence 1.5. It accepts a full valid object.
  - `extract` with a `call` that throws twice returns `GREY_EXTRACTION(transcript)`, after exactly 2 calls.
  - `extract` with a valid first answer makes 1 call.
  - `toReport` with `globalThis.fetch` stubbed to reject returns the fixture's `x`.
  - `toReport` with `offline=true` plus a fixture never calls fetch.
  - `createUploader` with a `send` that throws `TypeError` keeps `pending() === 1`. After `send` is fixed and `online` dispatches `'online'`, `pending()` reaches 0.
  - A non-TypeError rethrows from `upload`.
  - `silenceTracker({stopAfterMs:2000, noSpeechMs:8000, threshold:0.05})`:
    - speech at t=0 and silence at t=2000 gives `'stop'`
    - silence only gives `'prompt'` at 8000, once
    - silence only gives `'callback'` at 16000
- [ ] **Step 2: Run** `npx vitest run tests/extract.test.ts tests/pipeline.test.ts`. Expect PASS. Restore `fetch` after each test.
- [ ] **Step 3: Run** the full suite and tsc.
- [ ] **Step 4: Commit** `test: cover extraction, pipeline fallback, uploader and silence tracker`

### Task 6: De-duplicate shared helpers (R8 #13)

**Files:** Create `src/lib/extraction.ts`. Modify `server/extract.ts`, `server/index.ts`, `src/lib/pipeline.ts`, `src/App.tsx` and `src/lib/store.ts`.

**Interfaces:**
- `src/lib/extraction.ts` has no value imports (`import type` only) and exports:
  - `EXTRACTION_KEYS` (the 18 keys, `as const`)
  - `LANGS`, `TRIAGES`, `VULNS`
  - `greyExtraction(transcript: string): Extraction`
- Wiring:
  - `server/extract.ts` uses these for `validate`, and `GREY_EXTRACTION` becomes `greyExtraction`. Keep the export name `GREY_EXTRACTION` as an alias only if tests import it.
  - The schema in `server/index.ts` uses `required: [...EXTRACTION_KEYS]` and is formatted one property per line.
  - `pipeline.ts`'s `grey()` and `App.tsx`'s inline literal both use `greyExtraction`.
- `store.ts` exports `isGrey`; `App.tsx` imports it instead of its copy.
- One `extFor(mime)` helper in `server/index.ts` is used by both STT calls. Order: webm → wav → ogg → mp4→m4a, default webm.
- `App.tsx` gets a `nextSender(channel)` helper for the 3 repeated sender expressions.

- [ ] **Step 1: Refactor** with no behaviour change.
- [ ] **Step 2: Run** `npx vitest run && npx tsc --noEmit -p .`. Also check the server still boots: `node server/index.ts & sleep 1; curl -s -XPOST localhost:8787/api/tts -d '{}'; kill %1`. Expect a 400 JSON error, not a crash.
- [ ] **Step 3: Commit** `refactor: share grey extraction, key list and helpers`
