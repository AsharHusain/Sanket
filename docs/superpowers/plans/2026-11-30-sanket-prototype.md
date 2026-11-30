# Sanket Prototype Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A one-page web prototype of Sanket, a voice-first rescue map for one flooded village (Chengannur, Kerala). Pressing "Play demo" must pass the Round 1 acceptance test.

**Architecture:** A React + Leaflet single page talks to a small Node server (`/api/stt`, `/api/extract`, `/api/tts`), so API keys never reach the browser. All of the rescue logic (merging, lifecycle, contradictions, family matching, sector counts) lives in one pure reducer, `src/lib/store.ts`. The reducer outputs an `outbox` of spoken replies, and the UI speaks them. Each demo clip comes with a recorded fixture (expected transcript and extraction). That means the acceptance test runs offline in vitest, and the live demo can fall back to the fixture if an API fails.

**Tech Stack:** Vite, React, TypeScript, react-leaflet + OpenStreetMap tiles, vitest. Node ≥ 24 runs `server/*.ts` natively (type stripping, no build). APIs: Sarvam (STT and TTS), OpenAI Whisper as the STT fallback, Anthropic `claude-sonnet-5-5` for extraction. ffmpeg mixes noise into the clips.

**Spec:** `submissions/round1/2-prompt.txt` (build spec, authoritative), with `submissions/round1/1-idea.txt` and `submissions/round1/3-impact.txt` for context.

## Global Constraints

Hand this block to every implementer and reviewer.

- Copied from the spec: "Spoken replies are under 20 words, in the speaker's language."
- Pins use triage colours `RED, YELLOW, GREEN, BLACK, GREY` and a confidence ring: "50 m for an exact landmark, 300 m when only the sector is known."
- "Recording stops after 2 seconds of silence." On silence: "after 8 seconds prompt once, then log for callback."
- "Never drop a report." Every utterance ends up as a card, a GREY card included.
- "Deaths and family matches always need a human tap."
- Ask Sanket answers are "counted from data, not the LLM."
- "If the JSON is invalid, retry once, then create a GREY card."
- Mixed languages: "transcribe as spoken; reply in the caller's main language." Supported reply languages are `hi, ml, bn, en`.
- Every card plays its original audio and shows the transcript and an English translation.
- API keys (`SARVAM_API_KEY`, `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`) are read only by `server/`. They are never shipped to the client.
- Reply templates are written in native script (Devanagari, Malayalam, Bengali) so TTS pronounces them correctly. Numbers are spoken as digits.
- No new dependencies beyond: `react`, `react-dom`, `leaflet`, `react-leaflet`, `@types/leaflet`, `vite`, `@vitejs/plugin-react`, `typescript`, `vitest`, plus types-only `@types/react`, `@types/react-dom`, `@types/node`. No schema libraries, no test-DOM libraries.
- **Fixes from the plan review, applied here** (deliberate departures from the spec):
  1. Read-back copy is `"{n} लोग, {note}, {landmark}। टीम को बता दिया। गलत हो तो 'गलत' बोलिए।"`. The spec's version was 21 words and promised a team before one was assigned.
  2. "Always repeat the people count and the landmark" applies to SOS read-backs and relay briefs only.
  3. The counter label is "senders notified: N" instead of "forwards stopped".
  4. The rescued voice note also exists in Malayalam and Bengali.
  5. The demo seeds Sector 3 (5 people, 2 critical, oldest request 22 min old) and adds one rescuer radio clip so the family search has a report to match against.

## Review Focus

1. **A duplicate SOS arrives after the request was rescued.** This is the Kerala forwarding problem. Expected: no new pin. The report attaches to the rescued request and the sender gets the rescued voice note. (Task 4)
2. **Same landmark, different count.** Expected: no merge, plus a `possible_duplicate` alert so nobody dispatches twice. (Task 4)
3. **Landmark unknown and no sector heard.** Expected: pin at the village centre with a 600 m ring, keep the triage, ask for a landmark. Never drop it. (Task 4)
4. **The rescue report's count doesn't match the request.** Expected: the request stays `assigned` and a `count_mismatch` alert is raised. (Task 5)
5. **"palli" vs "palli koodam".** In Malayalam "palli" means church, but "palli koodam" means school. Expected: the longest alias wins. (Task 2)

## Team Split

Three people, five branches. Each person runs `/superpowers:subagent-driven-development` on their own branch and tells it which tasks to run, e.g. *"Execute only Tasks 4 and 5 of docs/superpowers/plans/2026-11-30-sanket-prototype.md on branch feat/store."* When the branch is green, push it and open a PR to `main`.

| Who | Branch | Tasks | Can start when | Merge order |
|---|---|---|---|---|
| Ashar | `feat/foundation` | 1, 2, 3 | now | **1st.** Everyone else branches from `main` after this lands. |
| Athul | `feat/queries` | 6 | foundation merged | 2nd (small, fast) |
| Ashar | `feat/store` | 4, 5 | foundation merged | any order with voice-io |
| Niranjan | `feat/voice-io` | 8, 9, then 11 | foundation merged. Task 11 needs `feat/queries` on `main` (rebase first) | any order with store |
| Athul | `feat/demo-ui` | 7, then 10 | Task 7: `feat/store` + `feat/queries` merged. Task 10: also `feat/voice-io` | **last** |

**Critical path:** foundation, then store (Ashar), then demo-ui (Athul). Ashar's Tasks 4–5 are the longest pole, so keep them moving. While Athul waits on `feat/store`, he takes the human-only checks below (the native-speaker review, recording real clips).

**File ownership** (so the branches never conflict):
- **`feat/foundation` only:** `package.json`, `vite.config.ts`, `tsconfig.json`, `src/lib/types.ts`, `geo.ts`, `text.ts`, `replies.ts`, `data/*`, `tests/helpers.ts`. A later change to any of these goes in its own tiny PR to `main`, announced in the team chat, and everyone rebases.
- **Ashar:** `src/lib/store.ts`. Athul edits it in Task 7 only, after `feat/store` has merged.
- **Niranjan:** `server/*`, `src/lib/recorder.ts`, `src/lib/pipeline.ts`, `scripts/*`, `public/demo/clips/*`.
- **Athul:** `src/lib/query.ts`, `src/lib/demo.ts`, `demo/*.json`, `src/App.tsx`, `src/main.tsx` after foundation, `src/ui/*`.

**Before anyone starts:**
  1. Ashar, in the repo root: run `git init`, add a `.gitignore` (`node_modules/`, `dist/`, `.env`, `.superpowers/`), commit `README.md`, `submissions/` and `docs/`, create the GitHub repo, push `main`, and add Athul and Niranjan as collaborators.
  2. Each person creates their own `.env` with the three API keys (Niranjan needs them; for the others they're optional). Without keys, the live steps in Tasks 8 and 11 can't run. The implementer then reports `DONE_WITH_CONCERNS` naming the skipped step, and every offline step still has to pass.
  3. Protect `main`: PRs only, and `npm test` must pass before merging.
- **Shared context:** `src/lib/types.ts`, `store.ts` stubs and `tests/helpers.ts` (committed in Task 1) is the type contract. Every implementer from Task 2 on reads it before writing code. Briefs name the functions they consume, and the source is in the repo.
- **Model tier:** cheap for Tasks 1, 2, 3, 11. Standard for Tasks 4, 6, 8, 9, 10. Most capable for Tasks 5 and 7 (the reducer rules interact, and Task 7 may expose gaps in Tasks 4–5).
- **Human-only checks** (not done by any subagent): listening to the clips, a live mic test, and a native-speaker review of the ml and bn copy. These are listed at the end under "After execution".

---

## File Structure

```
package.json, vite.config.ts, tsconfig.json, index.html, .env.example
data/landmarks.json      15 landmarks: id, sector, lat, lng, names{hi,ml,bn,en}, aliases[]
data/sectors.json        [{ id, polygon: [[lat,lng],...] }] — read via geo.ts SECTORS, VILLAGE_CENTRE
data/teams.json          [{ callSign, lat, lng }] for Alpha, Bravo, Charlie
demo/seed.json           SeedRequest[]: pre-existing requests (Sector 3 numbers)
demo/script.json         Step[]: ordered demo steps
public/demo/clips/*.wav  one clip per clip step (served at /demo/clips/)
scripts/make-clips.ts    TTS + ffmpeg noise mix to placeholder clips
server/index.ts          http server :8787: /api/stt, /api/extract, /api/tts
server/extract.ts        validate, extract (LLM call + retry-once)
src/lib/types.ts         shared types (the contract)
src/lib/geo.ts           pointInPolygon, haversineM, sectorOf, sectorCentre
src/lib/text.ts          parseCount, matchLandmark, cleanRadio, isCorrection
src/lib/replies.ts       every spoken template
src/lib/store.ts         initialState, reduce (stubs in Task 1)
src/lib/query.ts         sectorStats, parseSector, familyMatches
src/lib/demo.ts          runScript, resolveAction
src/lib/recorder.ts      silenceTracker, record
src/lib/pipeline.ts      toReport, createUploader, speak
src/App.tsx, src/ui/*    TopBar, MapView, RightPanel, Card, useDemo
tests/helpers.ts         rep() report factory
tests/*.test.ts(x)       one file per lib module + acceptance + ui
```

---

### Task 1: Scaffold, types, geo data

**Owner:** Ashar · branch `feat/foundation`

**Model tier:** cheap

**Files:**
- Create: `package.json`, `vite.config.ts`, `tsconfig.json`, `index.html`, `.env.example`, `src/main.tsx` (renders `<App/>`), `src/App.tsx` (placeholder `<h1>Sanket</h1>`), `data/landmarks.json`, `data/sectors.json`, `data/teams.json`, `src/lib/types.ts`, `src/lib/geo.ts`, `src/lib/store.ts` (stubs), `tests/helpers.ts`
- Test: `tests/geo.test.ts`

**Interfaces:**
- Produces: `src/lib/types.ts`, exactly this:
```ts
export type Lang = 'hi' | 'ml' | 'bn' | 'en';
export type Channel = 'victim' | 'radio' | 'family' | 'ask';
export type Triage = 'RED' | 'YELLOW' | 'GREEN' | 'BLACK' | 'GREY';
export type Vuln = 'elderly' | 'wheelchair' | 'pregnant' | 'child';
export type Relation = 'behind' | 'near' | 'front' | 'inside' | null;
export type SectorId = 1 | 2 | 3 | 4;
export interface Person { age_band: 'child' | 'adult' | 'elderly' | null; gender: 'f' | 'm' | null; clothing: string[] } // lowercase English tokens
export interface Extraction {
  language: Lang | null; people: number | null; triage: Triage; vulnerability: Vuln[];
  vulnerability_note: string | null; // caller's language, ≤5 words, e.g. "दादी चल नहीं सकती"
  hazard: string | null; need: string | null;
  landmark: string | null; relation: Relation; sector: SectorId | null; // landmark as spoken; sector only if said aloud
  status: 'open' | 'assigned' | 'rescued'; confidence: number; // 0..1
  english: string; team: string | null; deceased: number; empty: boolean;
  person: Person | null; destination: string | null;
}
export interface Report { id: string; channel: Channel; sender: string; at: number; audioUrl: string | null; transcript: string; x: Extraction }
export interface Landmark { id: string; sector: SectorId; lat: number; lng: number; names: Record<Lang, string>; aliases: string[] }
export interface Request {
  id: string; reportIds: string[]; senders: { reportId: string; lang: Lang }[];
  landmarkId: string | null; sector: SectorId | null; lat: number; lng: number; ringM: 50 | 300 | 600;
  people: number; triage: Triage; vulnerability: Vuln[]; deceased: number;
  status: 'open' | 'assigned' | 'rescue_pending' | 'rescued'; team: string | null; createdAt: number;
}
export interface Alert { id: string; kind: 'contradiction' | 'possible_duplicate' | 'count_mismatch'; reportIds: string[]; landmarkId: string }
export interface Spoken { to: string /* reportId or team call sign */; lang: Lang; text: string }
export interface Match { id: string; familyReportId: string; reportId: string; score: number; reasons: string[]; confirmed: boolean }
export interface State {
  reports: Report[]; requests: Request[]; alerts: Alert[]; matches: Match[];
  outbox: Spoken[]; spoken: Spoken[]; // outbox = pending; spoken = append-only log of drained items
  notified: number; lastBySender: Record<string, string>; // sender → requestId
  flashSector: SectorId | null;
}
export type Action =
  | { type: 'report'; report: Report } | { type: 'relay'; requestId: string } | { type: 'confirmRescue'; requestId: string }
  | { type: 'correct'; requestId: string; people: number; lang: Lang } | { type: 'confirmDeath'; requestId: string }
  | { type: 'confirmMatch'; matchId: string } | { type: 'drainOutbox' };
export type SeedRequest = Omit<Request, 'id' | 'createdAt' | 'reportIds' | 'senders'> & { ageMin: number };
export type Step =
  | { clip: string; channel: Channel; sender: string; fixture: { transcript: string; x: Extraction } }
  | { action: 'relay' | 'confirmRescue' | 'confirmMatch'; landmark: string };
```
- Produces (`store.ts`, stubs that let every branch start in parallel):
  - `initialState(seed: SeedRequest[] = [], now = Date.now()): State`. Each seed becomes a Request with `createdAt = now - ageMin * 60000`, a fresh `crypto.randomUUID()` id and empty `reportIds`/`senders`. Every other State field starts empty, `0` or `null`.
  - `reduce(s: State, a: Action): State` returns `s` unchanged. Tasks 4, 5 and 7 fill in the branches.
- Produces (`tests/helpers.ts`): `rep(channel: Channel, x: Partial<Extraction>, o?: { transcript?: string; sender?: string; at?: number }): Report`. Fresh uuid id. Extraction defaults: `language 'hi'`, `people null`, `triage 'YELLOW'`, `vulnerability []`, `confidence 0.9`, `status 'open'`, `empty false`, `deceased 0`, `english ''`, null for the rest. Report defaults: `transcript 'x'`, `sender 'u1'`, `at 0`, `audioUrl 'blob:test'`.
- Produces (`geo.ts`): `pointInPolygon(pt: [number, number], poly: [number, number][]): boolean`, `haversineM(a: [number, number], b: [number, number]): number` (R = 6371000), `sectorOf(lat: number, lng: number): SectorId | null`, `sectorCentre(id: SectorId): [number, number]` (mean of the polygon vertices), `VILLAGE_CENTRE: [number, number]`

- [ ] **Step 1:** Scaffold the Vite react-ts files and install only the dependencies in Global Constraints. In `vite.config.ts`, proxy `/api` to `http://localhost:8787`. Scripts: `"dev": "node --env-file=.env server/index.ts & vite"`, `"build": "tsc --noEmit && vite build"`, `"test": "vitest run"`. Turn on `resolveJsonModule` and `allowImportingTsExtensions` in tsconfig. `.env.example` lists the 3 key names with empty values.
- [ ] **Step 2:** Write `data/`. The village centre is `[9.3180, 76.6110]`. Sectors are 4 quadrant polygons of about 1.5 km around it (1 = NE, 2 = NW, 3 = SW, 4 = SE). Required landmarks:
  - `temple`, sector 1; names hi `मंदिर`, ml `അമ്പലം`, bn `মন্দির`, en `temple`; aliases `mandir, mandhir, ambalam, ambalathinte, ambalathil, temple, मंदिर, അമ്പലം`
  - `school`, sector 2; aliases `school, palli koodam, pallikoodam, स्कूल, സ്കൂൾ`
  - `church`, sector 2; aliases `palli, church, പള്ളി`
  - `bridge` and `market`, sector 3

  Make up 10 more with the same fields, for 15 in total. `teams.json`: Alpha (sector 2), Bravo (within 300 m of `temple`), Charlie (sector 4).
- [ ] **Step 3: Write the failing tests** in `tests/geo.test.ts`
```ts
test('temple is in sector 1', () => { const t = landmarks.find(l => l.id === 'temple')!; expect(sectorOf(t.lat, t.lng)).toBe(1) })
test('every landmark sits in its declared sector', () => landmarks.forEach(l => expect(sectorOf(l.lat, l.lng)).toBe(l.sector)))
test('15 landmarks, unique ids', () => { expect(landmarks).toHaveLength(15); expect(new Set(landmarks.map(l => l.id)).size).toBe(15) })
test('haversine ~111 km per degree lat', () => expect(haversineM([0,0],[1,0])).toBeCloseTo(111195, -2))
test('outside village → null', () => expect(sectorOf(0, 0)).toBeNull())
test('sector centre lies in its sector', () => ([1,2,3,4] as const).forEach(id => expect(sectorOf(...sectorCentre(id))).toBe(id)))
test('seed → request aged by ageMin', () => { const s = initialState([{ landmarkId: 'bridge', sector: 3, lat: 0, lng: 0, ringM: 50, people: 2, triage: 'RED', vulnerability: [], deceased: 0, status: 'open', team: null, ageMin: 22 }], 1_000_000_000); expect(s.requests[0]).toMatchObject({ people: 2, createdAt: 1_000_000_000 - 22 * 60000, reportIds: [], senders: [] }); expect(s.outbox).toEqual([]) })
test('rep() fills defaults', () => expect(rep('victim', { people: 3 })).toMatchObject({ channel: 'victim', sender: 'u1', x: { people: 3, triage: 'YELLOW', confidence: 0.9 } }))
```
- [ ] **Step 4:** Run `npm test`. Expected: FAIL (`geo.ts` missing).
- [ ] **Step 5:** Implement `geo.ts` (ray casting), the `store.ts` stubs and `tests/helpers.ts`.
- [ ] **Step 6:** Run `npm test` and `npx tsc --noEmit`. Expected: tests PASS, no type errors.
- [ ] **Step 7:** Commit `feat: scaffold, types, village data`.

### Task 2: Text utilities

**Owner:** Ashar · branch `feat/foundation`

**Model tier:** cheap

**Files:** Create `src/lib/text.ts`. Test `tests/text.test.ts`.

**Interfaces:**
- Consumes: `Landmark` from `src/lib/types.ts`, `data/landmarks.json`, `data/teams.json`.
- Produces: `parseCount(s: string): number | null`, `matchLandmark(phrase: string | null): Landmark | null`, `cleanRadio(t: string): { text: string; callSign: string | null }`, `isCorrection(t: string): boolean`

- [ ] **Step 1: Write the failing tests**
```ts
test.each(['teen log','moonu peru','tin jon','three people','മൂന്ന്','तीन','তিন','3'])('%s = 3', s => expect(parseCount(s)).toBe(3))
test('galat, chaar log hain → 4', () => expect(parseCount('Galat, chaar log hain')).toBe(4))
test('do log → 2', () => expect(parseCount('do log')).toBe(2))
test('no number → null', () => expect(parseCount('paani bahut hai')).toBeNull())
test('Manglish temple', () => expect(matchLandmark('Ambalathinte purakile veettil')?.id).toBe('temple'))
test('fuzzy transliteration', () => expect(matchLandmark('mandiir ke peeche')?.id).toBe('temple'))
test('palli koodam is school, palli is church', () => { expect(matchLandmark('palli koodam')?.id).toBe('school'); expect(matchLandmark('palli')?.id).toBe('church') })
test('unknown → null', () => expect(matchLandmark('neeli building')).toBeNull())
test('null → null', () => expect(matchLandmark(null)).toBeNull())
test('radio cleanup', () => expect(cleanRadio('Bravo, mandir wale ghar se teen log nikal liye. Over.')).toEqual({ text: 'mandir wale ghar se teen log nikal liye', callSign: 'Bravo' }))
test('strips copy', () => expect(cleanRadio('Copy, Alpha. School khali hai. Over').text).toBe('School khali hai'))
test.each(['Galat, chaar log hain','galat hai','തെറ്റ്, നാല് പേർ','wrong, four','ভুল'])('%s is correction', t => expect(isCorrection(t)).toBe(true))
test('not a correction', () => expect(isCorrection('Paani seedhi tak aa gaya')).toBe(false))
```
- [ ] **Step 2:** Run `npx vitest run tests/text.test.ts`. Expected: FAIL.
- [ ] **Step 3:** Implement.
  - `parseCount`: a word table for 1–10 in hi, ml, bn and en, each romanized (`ek do teen chaar paanch…`, `onnu randu moonu naalu anju…`, `ek dui tin char panch…`) and in native script, plus digits. Scan the tokens left to right and return the first hit.
  - `matchLandmark`: normalize (lowercase, strip punctuation). For each alias, compare against each window of the same number of words. An exact match scores distance 0. Otherwise use Levenshtein and accept distance ≤ `floor(alias.length / 5)`. The longest accepted alias wins, and ties go to the lower distance. Return null if nothing is accepted.
  - `cleanRadio`: remove `over`, `copy`, `roger` and the call signs from `teams.json` (case-insensitive, plus the surrounding punctuation and spaces), then trim. `callSign` is the first call sign found, in its `teams.json` spelling.
  - `isCorrection`: the trimmed, lowercased text starts with one of `galat`, `गलत`, `thettu`, `തെറ്റ്`, `bhul`, `ভুল`, `wrong`.
- [ ] **Step 4:** Run the tests. Expected: PASS.
- [ ] **Step 5:** Commit `feat: count, landmark, radio text utils`.

### Task 3: Reply templates

**Owner:** Ashar · branch `feat/foundation` (push and open the PR to `main` after this task)

**Model tier:** cheap

**Files:** Create `src/lib/replies.ts`. Test `tests/replies.test.ts`.

**Interfaces:**
- Consumes: `Lang`, `Landmark`, `Relation`, `SectorId` from `types.ts`; `data/landmarks.json`.
- Produces: `readBack(lang: Lang, people: number, note: string | null, landmarkPhrase: string): string`, `askLandmark(lang)`, `askLanguage(): string`, `askSector(lang)`, `relayBrief(team: string, lm: Landmark, rel: Relation, people: number, note: string | null): string` (always Hindi), `rescued(lang)`, `familyFound(lang, destination: string)`, `familyNone(lang)`, `sectorAnswer(lang, sector: SectorId, people: number, critical: number, oldestMin: number)`, `silencePrompt(lang)`, `wordCount(s: string): number` (counts whitespace-separated tokens)

- [ ] **Step 1: Write the failing tests.** The exact Hindi strings below are the spec copy in Devanagari, with the review fixes applied. Copy them byte for byte.
```ts
const temple = landmarks.find(l => l.id === 'temple')!
test('read-back', () => expect(readBack('hi',3,'दादी चल नहीं सकती','मंदिर के पीछे')).toBe("3 लोग, दादी चल नहीं सकती, मंदिर के पीछे। टीम को बता दिया। गलत हो तो 'गलत' बोलिए।"))
test('read-back without note', () => expect(readBack('hi',3,null,'मंदिर के पीछे')).toBe("3 लोग, मंदिर के पीछे। टीम को बता दिया। गलत हो तो 'गलत' बोलिए।"))
test('relay', () => expect(relayBrief('Bravo', temple, 'behind', 3, 'एक बुज़ुर्ग चल नहीं सकती')).toBe('Bravo, मंदिर के पीछे 3 लोग, एक बुज़ुर्ग चल नहीं सकती। Over.'))
test('rescued hi', () => expect(rescued('hi')).toBe('आपके लोग बचा लिए गए। यह संदेश आगे मत भेजिए।'))
test('rescued ml', () => expect(rescued('ml')).toBe('നിങ്ങളുടെ ആളുകളെ രക്ഷിച്ചു. ഈ സന്ദേശം ഇനി ഫോർവേഡ് ചെയ്യരുത്.'))
test('family', () => expect(familyFound('hi','district hospital')).toBe('एक मिलती-जुलती रिपोर्ट मिली, district hospital भेजी गई। वॉलंटियर पुष्टि करके कॉल करेगा।'))
test('sector', () => expect(sectorAnswer('hi',3,5,2,22)).toBe('सेक्टर 3 में 5 लोग, 2 क्रिटिकल, सबसे पुरानी रिक्वेस्ट 22 मिनट की।'))
test('ask language is bilingual', () => expect(askLanguage()).toBe('कौनसी भाषा? Which language?'))
test('ask landmark', () => expect(askLandmark('hi')).toBe('पास में कोई स्कूल या मंदिर है?'))
test('every template, every lang, < 20 words', () => (['hi','ml','bn','en'] as const).forEach(l =>
  [readBack(l,3,'दादी चल नहीं सकती','मंदिर के पीछे'), rescued(l), familyFound(l,'district hospital'), familyNone(l), sectorAnswer(l,3,5,2,22), askLandmark(l), askSector(l), silencePrompt(l)]
    .forEach(s => expect(wordCount(s)).toBeLessThan(20))))
test('ml, bn, en are translated, not copies of hi', () => (['ml','bn','en'] as const).forEach(l => [rescued, askLandmark, familyNone, silencePrompt].forEach(f => expect(f(l)).not.toBe(f('hi')))))
```
- [ ] **Step 2:** Run `npx vitest run tests/replies.test.ts`. Expected: FAIL.
- [ ] **Step 3:** Implement as one table indexed by `Lang`. Hindi relation words: `behind: 'के पीछे', near: 'के पास', front: 'के सामने', inside: 'में'`, with `null` giving `'के पास'`. Bengali rescued: `আপনার লোকজনকে উদ্ধার করা হয়েছে। এই বার্তা আর ফরোয়ার্ড করবেন না।`. Write the other ml, bn and en strings so they say the same thing as the hi ones. Hindi silence prompt: `कृपया बोलिए, हम सुन रहे हैं।`. Hindi `askSector`: `कौनसा सेक्टर?`. `familyNone` hi: `अभी कोई मिलती रिपोर्ट नहीं। मिलते ही कॉल करेंगे।`. Put `// TODO native-speaker check` above the ml and bn entries.
- [ ] **Step 4:** Run the tests. Expected: PASS.
- [ ] **Step 5:** Commit `feat: spoken reply templates`. Push `feat/foundation` and open a PR to `main`, and tell the team once it's merged.

### Task 4: Store, ingestion (pins, merge, GREY, alerts)

**Owner:** Ashar · branch `feat/store`

**Model tier:** standard

**Files:** Modify `src/lib/store.ts` (stubbed in Task 1). Test `tests/store-ingest.test.ts`.

**Interfaces:**
- Consumes: `State`, `Action`, `Report`, `Request`, `SeedRequest` from `types.ts`; `sectorOf`, `sectorCentre`, `VILLAGE_CENTRE` (geo); `matchLandmark` (text); `readBack`, `askLandmark`, `askLanguage`, `rescued` (replies).
- Consumes also: `initialState` and `rep()` from Task 1.
- Produces:
  - `reduce(s: State, a: Action): State`, pure (no mutation of `s`). This task does the `report` branch for channels `victim` and `radio`, plus `drainOutbox`. Other actions return `s` unchanged.
  - `drainOutbox` appends `outbox` to `spoken` and clears `outbox`.

Ingestion rules for `report` on channels `victim` and `radio`. The rescued-status radio path belongs to Task 5. In this task, a radio report with `x.status === 'rescued'` only appends to `reports`.
1. Every report is appended to `reports`.
2. **GREY:** if `x.confidence < 0.6`, the transcript is blank, or `x.triage === 'GREY'`, create a request with `triage: 'GREY'`, placed by rule 4. No reply, no merge and no alerts, and later reports never merge into GREY requests.
3. **Priority bump:** a non-empty `vulnerability` with triage YELLOW becomes RED.
4. **Placement:** if `matchLandmark(x.landmark)` hits, use its lat/lng, ring 50 m and its sector. With no hit but `x.sector` set, use `sectorCentre`, ring 300 m and that sector. With neither, use `VILLAGE_CENTRE`, ring 600 m and `sector: null`. A victim report with no hit queues `askLandmark(lang)`.
5. **Empty:** radio with `x.empty` creates no request (go to rule 9).
6. **Merge:** a request that isn't GREY or rescued, with the same `landmarkId` (non-null) and the same `people`, absorbs the report. Append to `reportIds`, and for a victim report also to `senders`. No new request is made. Same landmark with a different count makes a new request plus a `possible_duplicate` alert holding both report ids.
7. **After rescue:** a victim report matching a `rescued` request (same landmark and count) is appended to its `reportIds`/`senders`. It queues `rescued(lang)` to this sender, adds 1 to `notified`, and skips rule 8.
8. **Victim read-back:** queue `readBack(lang, people, x.vulnerability_note, x.landmark ?? '')` to the report id. If `x.language` is null, queue `askLanguage()` (lang `'hi'`) instead. Set `lastBySender[sender]` to the request id.
9. **Contradiction:** when a radio report with `x.empty` and a non-GREY report with `people ≥ 1` both sit at landmark L, in either order, raise one `contradiction` alert. Keep both reports, and never raise a second alert for the same pair.

New requests take `status 'open'`, `team null`, `deceased x.deceased`, `createdAt report.at`, and `senders` holding the report if it's a victim report.

- [ ] **Step 1: Write the failing tests.** Each test starts from `initialState()` and folds reports through `reduce`.
```ts
test('SOS with elder → one RED pin at temple, 50 m, read-back queued', () => {
  const s = reduce(initialState(), { type: 'report', report: rep('victim', { people: 3, vulnerability: ['elderly'], vulnerability_note: 'दादी चल नहीं सकती', landmark: 'mandir ke peeche' }) })
  expect(s.requests).toHaveLength(1); expect(s.requests[0]).toMatchObject({ landmarkId: 'temple', triage: 'RED', ringM: 50, sector: 1, people: 3 })
  expect(s.outbox[0].text).toBe(readBack('hi', 3, 'दादी चल नहीं सकती', 'mandir ke peeche'))
})
test('Malayalam duplicate merges', () => { /* hi people 3 'mandir ke peeche', then ml people 3 'Ambalathinte purakile', sender 'u2' */
  // expect requests length 1, reportIds length 2, senders.map(lang) toEqual ['hi','ml'], outbox length 2
})
test('static radio → GREY, no reply, audio kept', () => { /* radio confidence 0.3 people 2 landmark 'school' */
  // expect requests[0].triage 'GREY', outbox length 0, reports[0].audioUrl 'blob:test'
})
test('blank transcript → GREY, not dropped', () => { /* victim, transcript '' */ /* expect 1 GREY request */ })
test('unknown landmark, sector 2 said → sector centre, ring 300, askLandmark', () => { /* landmark 'neeli building', sector 2 */
  // expect lat/lng toEqual sectorCentre(2), ringM 300, outbox texts contain askLandmark('hi')
})
test('unknown landmark, no sector → village centre, ring 600, triage kept', () => { /* RED, landmark null */
  // expect lat/lng VILLAGE_CENTRE, ringM 600, sector null, triage 'RED'        — Review Focus 3
})
test('same landmark different count → 2 requests + possible_duplicate', () => { /* temple 3, temple 4 */ })  // Review Focus 2
test('duplicate after rescue → no new request, rescued() to sender', () => {
  // seed a rescued temple request (people 3) via initialState([{...status:'rescued', landmarkId:'temple', people:3, ...}]); then victim temple 3
  // expect requests length 1, outbox[0].text === rescued('hi'), notified 1                  — Review Focus 1
})
test('empty then occupied → 1 contradiction, both kept', () => { /* radio 'school' empty:true people 0; radio 'school' people 1 */
  // expect alerts.filter(kind contradiction) length 1, reports length 2, requests length 1
})
test('occupied then empty → also 1 contradiction', () => {})
test('GREY at landmark does not trigger contradiction or duplicate', () => { /* GREY school 2, empty school, school 1 → contradiction 1, possible_duplicate 0 */ })
test('language null → askLanguage instead of read-back', () => {})
test('drainOutbox moves outbox to spoken', () => {})
test('reduce does not mutate input', () => { const s0 = initialState(); const snap = structuredClone(s0); reduce(s0, { type: 'report', report: rep('victim', { people: 1, landmark: 'school' }) }); expect(s0).toEqual(snap) })
```
Fill each commented test with the `expect` calls named in its comment.
- [ ] **Step 2:** Run `npx vitest run tests/store-ingest.test.ts`. Expected: FAIL.
- [ ] **Step 3:** Implement. Make ids with `crypto.randomUUID()`.
- [ ] **Step 4:** Run `npm test`. Expected: all PASS (including Tasks 1–3).
- [ ] **Step 5:** Commit `feat: report ingestion, merge, alerts`.

### Task 5: Store, lifecycle (relay, rescue, correction, death)

**Owner:** Ashar · branch `feat/store` (push and open the PR after this task)

**Model tier:** most capable

**Files:** Modify `src/lib/store.ts`. Test `tests/store-lifecycle.test.ts`.

**Interfaces:**
- Consumes: `reduce` (Task 4), `initialState` and `rep()` (Task 1), `haversineM` (geo), `parseCount`, `isCorrection` (text), `relayBrief`, `rescued`, `readBack` (replies), `data/teams.json`, `data/landmarks.json`.
- Produces: the `relay`, `confirmRescue`, `correct` and `confirmDeath` branches of `reduce`, plus two additions to the `report` branch (rescued radio, victim corrections).

Rules:
- **`relay`:** set `team` to the call sign nearest the request (`haversineM`) and `status: 'assigned'`. Queue `relayBrief(team, landmark, relation, people, note)` with `to: team, lang: 'hi'`. `relation` comes from the request's first report. `note` is the `vulnerability_note` of the request's first report with `x.language === 'hi'`, or null. A request with no landmark uses `{ names: { hi: 'सेक्टर ' + sector } }` as the landmark, and relation null.
- **Radio report with `x.status === 'rescued'`**, after the landmark matches (non-null):
  - An `open`/`assigned` request with the same landmark and the same `people` goes to `status: 'rescue_pending'`, and the report is appended to its `reportIds`.
  - If such a request exists but the count differs, raise a `count_mismatch` alert and leave the status alone.
  - If no open or assigned request exists at that landmark, create a request with `triage: 'GREEN'`, `status: 'rescued'` and no reply (a found-person record).
- **`confirmRescue`** (ignored unless `rescue_pending`): set `status: 'rescued'` and `triage: 'GREEN'`. Queue `rescued(lang)` to every sender, and add the number of senders to `notified`.
- **`correct`:** change only `people`, then queue `readBack(lang, newPeople, firstReport.x.vulnerability_note, firstReport.x.landmark ?? '')` to the request's last sender.
- **Victim report where `isCorrection(transcript)` is true** and `lastBySender[sender]` exists: append it to `reports` but don't create a request. If `parseCount(transcript)` hits, apply `correct` with that count. Otherwise re-queue `readBack` with the current values. With no `lastBySender` entry, fall through to normal ingestion.
- **`deceased > 0`:** never sets BLACK on ingest. `confirmDeath` sets the request to `triage: 'BLACK'`.

- [ ] **Step 1: Write the failing tests.** Fixture: SOS hi (temple, 3, sender u1) then ml (temple, 3, sender u2), giving state `S`.
```ts
test('relay assigns Bravo and queues the Hindi brief', () => {
  const s = reduce(S, { type: 'relay', requestId: S.requests[0].id })
  expect(s.requests[0]).toMatchObject({ status: 'assigned', team: 'Bravo' })
  expect(s.outbox.at(-1)).toMatchObject({ to: 'Bravo', lang: 'hi', text: relayBrief('Bravo', temple, 'behind', 3, 'दादी चल नहीं सकती') })
})
test('rescue radio → rescue_pending, not rescued', () => { /* after relay: radio status 'rescued', landmark 'mandir wale ghar', people 3 → status 'rescue_pending', triage unchanged */ })
test('confirmRescue → GREEN, hi + ml notes, notified 2', () => {
  // expect status 'rescued', triage 'GREEN', notified 2, last two outbox texts [rescued('hi'), rescued('ml')]
})
test('confirmRescue on assigned (not pending) is ignored', () => {})
test('rescue count mismatch → stays assigned + count_mismatch', () => { /* radio rescued temple people 2 */ })    // Review Focus 4
test('rescued radio with no open request → GREEN rescued record, no reply', () => { /* radio rescued 'school' people 1 on empty state */ })
test('"Galat, chaar log hain" → people 4 only, read-back says 4', () => {
  // victim sender u1 transcript 'Galat, chaar log hain' → requests length still 1, people 4, triage/landmark unchanged, outbox last text readBack('hi',4,...)
})
test('correction without number → people unchanged, read-back repeated', () => {})
test('deceased 1 → not BLACK until confirmDeath', () => {})
```
Fill each commented test with the `expect` calls named in its comment.
- [ ] **Step 2:** Run `npx vitest run tests/store-lifecycle.test.ts`. Expected: FAIL.
- [ ] **Step 3:** Implement the branches.
- [ ] **Step 4:** Run `npm test`. Expected: all PASS, Task 4 tests included.
- [ ] **Step 5:** Commit `feat: relay, rescue, correction, death confirm`. Push `feat/store` and open a PR to `main`.

### Task 6: Demo data and query functions

**Owner:** Athul · branch `feat/queries` (a small PR: merge it as soon as it's green, because Tasks 7, 10 and 11 read its data)

**Model tier:** standard

**Files:** Create `demo/seed.json`, `demo/script.json`, `src/lib/query.ts`. Test `tests/query.test.ts`.

**Interfaces:**
- Consumes: `State`, `Report`, `Match`, `SectorId`, `SeedRequest`, `Step`, `Extraction` (types); `initialState` (`store.ts`, Task 1); `rep()` (`tests/helpers.ts`, Task 1); `parseCount`, `matchLandmark` (text).
- Produces:
  - `sectorStats(s: State, sector: SectorId, now: number): { people: number; critical: number; oldestMin: number }`
  - `parseSector(t: string): SectorId | null`
  - `familyMatches(s: State, fam: Report): Match[]`. Pure. It doesn't modify state or queue replies (Task 7 wires it into the reducer).
  - `demo/seed.json` (`SeedRequest[]`): `bridge` RED, 2 people, `ageMin: 22`; `market` YELLOW, 3 people, `ageMin: 10`. Both sector 3, lat/lng copied from `landmarks.json`, `ringM 50`, `status 'open'`, `team null`, `vulnerability []`, `deceased 0`, `landmarkId` set.
  - `demo/script.json` (`Step[]`): the 12 steps below, in order. The quoted transcripts are verbatim, and steps 1–8, 10 and 12 come from the spec. Write a full `Extraction` (all 18 fields) for each fixture, with the values a correct LLM would give and `english` filled. Clip filenames are `NN-<channel>.wav` (e.g. `01-victim.wav`).

| # | Step | Transcript / action | Key fixture fields |
|---|---|---|---|
| 1 | victim, sender `v1` | "Paani seedhi tak aa gaya, ghar mein teen log hain, dadi chal nahi sakti, mandir ke peeche wala ghar." | hi, people 3, vulnerability [elderly], note `दादी चल नहीं सकती`, landmark `mandir ke peeche`, relation behind, YELLOW, hazard flood |
| 2 | victim, sender `v2` | "Ambalathinte purakile veettil moonu peru kudungi." | ml, people 3, landmark `Ambalathinte purakile`, relation behind, YELLOW |
| 3 | action | relay temple | |
| 4 | radio, sender `Bravo` | "Bravo, mandir wale ghar se teen log nikal liye. Over." | hi, people 3, landmark `mandir wale ghar`, status rescued, team Bravo |
| 5 | action | confirmRescue temple | |
| 6 | radio, sender `Charlie` | "Charlie... [static] ...school... do log..." | people 2, landmark `school`, confidence 0.3 |
| 7 | radio, sender `Alpha` | "Alpha, school khali hai. Over." | landmark `school`, people 0, empty true, GREEN |
| 8 | radio, sender `Alpha` | "School mein ek aadmi mila. Over." | landmark `school`, people 1, YELLOW |
| 9 | radio, sender `Alpha` | "Alpha, buzurg mahila, hari saree, mandir ke paas mili, district hospital bheji. Over." | people 1, landmark `mandir ke paas`, status rescued, person {f, elderly, [green, saree]}, destination `district hospital` |
| 10 | family, sender `f1` | "Meri maa, 65 saal, hari saree, mandir ke paas thi." | hi, person {f, elderly, [green, saree]}, landmark `mandir ke paas` |
| 11 | action | confirmMatch temple | |
| 12 | ask, sender `c1` | "Sector 3 mein kitne log abhi bhi phase hain?" | hi |

Rules:
- **`sectorStats`** counts requests in the sector that aren't GREY and have status `open`, `assigned` or `rescue_pending`. `people` is the sum. `critical` is the sum of `people` over RED requests. `oldestMin` is `floor((now - min createdAt) / 60000)`, or 0 if there are none.
- **`parseSector`** looks for `sector`, `सेक्टर` or `സെക്ടർ` (case-insensitive) followed by a token that `parseCount` reads as 1–4.
- **`familyMatches`** scores every report in `s.reports` that has `x.person` or `x.destination`:
  - +1 and reason `'female'`/`'male'` for the same gender
  - +1 and reason `age_band` for the same age band
  - +1 per shared clothing token, with one reason holding the shared tokens joined by a space (e.g. `'green saree'`)
  - +1 and reason `'near ' + landmark.names.en` for the same `matchLandmark` id

  Return the top 3 with score > 0, highest first, as `Match { id: crypto.randomUUID(), familyReportId: fam.id, reportId, score, reasons, confirmed: false }`.

- [ ] **Step 1: Write the failing tests**
```ts
const NOW = 1_800_000_000_000
const S = initialState(seed as SeedRequest[], NOW)
const KEYS = ['confidence','deceased','destination','empty','english','hazard','landmark','language','need','people','person','relation','sector','status','team','triage','vulnerability','vulnerability_note']
test('seeded sector 3 → 5 people, 2 critical, 22 min', () => expect(sectorStats(S, 3, NOW)).toEqual({ people: 5, critical: 2, oldestMin: 22 }))
test('GREY and rescued requests are not counted', () => {
  const g = { ...S.requests[0], id: 'g', triage: 'GREY' as const, people: 4 }, r = { ...S.requests[0], id: 'r', status: 'rescued' as const, people: 1 }
  expect(sectorStats({ ...S, requests: [...S.requests, g, r] }, 3, NOW).people).toBe(5)
})
test('empty sector → zeros', () => expect(sectorStats(S, 4, NOW)).toEqual({ people: 0, critical: 0, oldestMin: 0 }))
test.each([['Sector 3 mein kitne log abhi bhi phase hain?',3],['सेक्टर तीन',3],['how many in sector two',2],['kitne log phase hain',null],['sector 9',null]])('%s', (t,n) => expect(parseSector(t)).toBe(n))
test('green saree mother matches the hospital report first', () => {
  const hosp = rep('radio', { status: 'rescued', people: 1, landmark: 'mandir ke paas', person: { gender: 'f', age_band: 'elderly', clothing: ['green','saree'] }, destination: 'district hospital' })
  const other = rep('radio', { landmark: 'school', person: { gender: 'm', age_band: 'adult', clothing: ['blue','shirt'] } })
  const fam = rep('family', { landmark: 'mandir ke paas', person: { gender: 'f', age_band: 'elderly', clothing: ['green','saree'] } })
  const m = familyMatches({ ...S, reports: [other, hosp] }, fam)
  expect(m[0]).toMatchObject({ reportId: hosp.id, familyReportId: fam.id, score: 5, confirmed: false })
  expect(m[0].reasons).toEqual(expect.arrayContaining(['female','elderly','green saree','near temple']))
  expect(m.every(x => x.score > 0)).toBe(true)
})
test('at most 3 matches, highest first', () => { /* 5 reports each sharing ≥1 feature with fam, different scores → length 3, scores non-increasing */ })
test('reports without person or destination are ignored', () => { /* report with person null, destination null → no match for it */ })
test('script has 12 steps, 9 clips named NN-channel.wav', () => { const clips = (script as Step[]).filter(s => 'clip' in s); expect(script).toHaveLength(12); expect(clips).toHaveLength(9); clips.forEach(c => expect(c.clip).toMatch(/^\d\d-(victim|radio|family|ask)\.wav$/)) })
test('every clip fixture has every Extraction field', () => (script as Step[]).forEach(s => 'clip' in s && expect(Object.keys(s.fixture.x).sort()).toEqual(KEYS)))
test('seed rows are valid SeedRequests in sector 3', () => (seed as SeedRequest[]).forEach(r => expect(r.sector).toBe(3)))
```
Fill each commented test with the `expect` calls named in its comment.
- [ ] **Step 2:** Run `npx vitest run tests/query.test.ts`. Expected: FAIL.
- [ ] **Step 3:** Write `seed.json`, `script.json` and `query.ts`.
- [ ] **Step 4:** Run `npm test`. Expected: all PASS.
- [ ] **Step 5:** Commit `feat: demo data and query functions`. Push `feat/queries` and open a PR to `main`.

### Task 7: Wire queries into the reducer, acceptance test

**Owner:** Athul · branch `feat/demo-ui`. Start it only once `feat/store` and `feat/queries` are both merged: branch from the updated `main`.

**Model tier:** most capable

**Files:** Modify `src/lib/store.ts` (the `report` branch for channels `family` and `ask`, plus `confirmMatch`). Create `src/lib/demo.ts`. Test `tests/store-queries.test.ts`, `tests/acceptance.test.ts`. If the acceptance test exposes a gap in the Task 4/5 rules, fix it in `store.ts`, add a regression test to `tests/store-ingest.test.ts` or `tests/store-lifecycle.test.ts`, and list it in the report under "gaps found" (tell Ashar).

**Interfaces:**
- Consumes: `reduce`, `initialState` (Tasks 1, 4, 5); `sectorStats`, `parseSector`, `familyMatches` (Task 6); `sectorAnswer`, `askSector`, `familyFound`, `familyNone`, `wordCount` (replies); `rep()`; `demo/seed.json`, `demo/script.json`.
- Produces:
  - **`ask` report:** `lang = x.language ?? 'hi'`. With `parseSector(transcript)` hitting, queue `sectorAnswer(lang, sector, …sectorStats(s, sector, report.at))` to the report id and set `flashSector`. With no hit, queue `askSector(lang)` and leave `flashSector` alone.
  - **`family` report:** append `familyMatches(s, report)` to `matches`. If the top score is ≥ 3, queue `familyFound(lang, topReport.x.destination ?? '')`. Otherwise queue `familyNone(lang)`.
  - **`confirmMatch`:** sets `confirmed: true` on that match only.
  - **`resolveAction(s: State, step: Extract<Step, { action: string }>): Action`**, exported (Task 10 reuses it). `relay`/`confirmRescue` target the non-GREY request whose `landmarkId === step.landmark`. `confirmMatch` targets the highest-scoring unconfirmed match whose report's landmark matches `step.landmark`.
  - **`runScript(steps: Step[], seed: SeedRequest[], now: number): State`.** A clip step dispatches `report` with `Report { id: crypto.randomUUID(), channel, sender, at: now, audioUrl: null, transcript: fixture.transcript, x: fixture.x }`. An action step dispatches `resolveAction`. `drainOutbox` runs after every step.

- [ ] **Step 1: Write the failing reducer tests** in `tests/store-queries.test.ts`
```ts
const NOW = 1_800_000_000_000
test('ask report → spoken answer + flash', () => {
  const s = reduce(initialState(seed as SeedRequest[], NOW), { type: 'report', report: rep('ask', {}, { transcript: 'Sector 3 mein kitne log abhi bhi phase hain?', at: NOW }) })
  expect(s.outbox.at(-1)!.text).toBe('सेक्टर 3 में 5 लोग, 2 क्रिटिकल, सबसे पुरानी रिक्वेस्ट 22 मिनट की।'); expect(s.flashSector).toBe(3)
})
test('ask without sector → askSector, no flash', () => {})
test('strong family match → familyFound queued, unconfirmed', () => { /* hospital report then family report as in Task 6 → outbox last text familyFound('hi','district hospital'), matches[0].confirmed false */ })
test('weak family match → familyNone', () => {})
test('confirmMatch flips only that match', () => {})
```
Fill each commented test with the `expect` calls named in its comment.
- [ ] **Step 2: Write the failing acceptance test** in `tests/acceptance.test.ts`. This is the spec's acceptance sentence, asserted directly:
```ts
const NOW = 1_800_000_000_000
const s = runScript(script as Step[], seed as SeedRequest[], NOW)
const temple = s.requests.filter(r => r.landmarkId === 'temple' && r.reportIds.length >= 2)
test('one merged bilingual pin', () => { expect(temple).toHaveLength(1); expect(temple[0].senders.map(x => x.lang)).toEqual(['hi','ml']) })
test('assigned then rescued with two voice replies', () => { expect(temple[0]).toMatchObject({ status: 'rescued', triage: 'GREEN', team: 'Bravo' }); expect(s.notified).toBe(2) })
test('one GREY card', () => expect(s.requests.filter(r => r.triage === 'GREY')).toHaveLength(1))
test('one contradiction alert', () => expect(s.alerts.filter(a => a.kind === 'contradiction')).toHaveLength(1))
test('no spurious alerts', () => expect(s.alerts.filter(a => a.kind !== 'contradiction')).toHaveLength(0))
test('one family match, confirmed by tap', () => expect(s.matches.filter(m => m.confirmed)).toHaveLength(1))
test('relay brief was spoken to Bravo', () => expect(s.spoken.some(x => x.to === 'Bravo' && x.text.startsWith('Bravo, मंदिर के पीछे 3 लोग'))).toBe(true))
test('correct spoken answer', () => expect(s.spoken.at(-1)!.text).toBe('सेक्टर 3 में 5 लोग, 2 क्रिटिकल, सबसे पुरानी रिक्वेस्ट 22 मिनट की।'))
test('every spoken reply < 20 words', () => s.spoken.forEach(x => expect(wordCount(x.text)).toBeLessThan(20)))
```
- [ ] **Step 3:** Run `npx vitest run tests/store-queries.test.ts tests/acceptance.test.ts`. Expected: FAIL.
- [ ] **Step 4:** Implement the reducer branches and `demo.ts`.
- [ ] **Step 5:** Run `npm test`. Expected: all PASS, Ashar's store tests included.
- [ ] **Step 6:** Commit `feat: wire queries, offline acceptance test`. Don't open the PR yet: Task 10 goes on the same branch.

### Task 8: Server (STT, extraction, TTS)

**Owner:** Niranjan · branch `feat/voice-io`

**Model tier:** standard

**Files:** Create `server/index.ts`, `server/extract.ts`, `server/README.md`. Test `tests/extract.test.ts`.

**Interfaces:**
- Consumes: `Extraction`, `Channel`, `Lang` (`import type` only, from `../src/lib/types.ts`); `data/landmarks.json`, `data/teams.json` (for hints).
- Produces HTTP on port 8787:
  - `POST /api/stt?channel=<Channel>` takes the raw audio body and returns `{ transcript: string; language: Lang | null }`
  - `POST /api/extract` takes JSON `{ transcript, channel, language }` and returns `Extraction`
  - `POST /api/tts` takes JSON `{ text, lang }` and returns `audio/wav` bytes, or 502 on failure
- `server/extract.ts`: `validate(o: unknown): Extraction | null`, `extract(transcript: string, channel: Channel, language: Lang | null, call: (system: string, user: string) => Promise<unknown>): Promise<Extraction>`, `GREY_EXTRACTION(transcript: string): Extraction` (triage GREY, confidence 0, `english: transcript`, everything else null or empty)

- [ ] **Step 1: Write the failing tests** (no network; `call` is a mock)
```ts
const goodX: Extraction = { language: 'hi', people: 3, triage: 'RED', vulnerability: ['elderly'], vulnerability_note: 'दादी चल नहीं सकती', hazard: 'flood', need: 'evacuation', landmark: 'mandir ke peeche', relation: 'behind', sector: null, status: 'open', confidence: 0.9, english: 'Water up the stairs...', team: null, deceased: 0, empty: false, person: null, destination: null }
test('valid passes', () => expect(validate(goodX)).toEqual(goodX))
test.each([['triage','PURPLE'],['confidence',2],['people',-1],['vulnerability',['alien']],['language','fr']])('bad %s rejected', (k,v) => expect(validate({ ...goodX, [k]: v })).toBeNull())
test('missing field rejected', () => { const { english, ...rest } = goodX; expect(validate(rest)).toBeNull() })
test('invalid twice → GREY confidence 0', async () => { const call = vi.fn().mockResolvedValue({ nope: 1 }); const x = await extract('t','radio','hi',call); expect(call).toHaveBeenCalledTimes(2); expect(x).toMatchObject({ triage: 'GREY', confidence: 0 }) })
test('invalid then valid → retried once', async () => { const call = vi.fn().mockResolvedValueOnce({}).mockResolvedValueOnce(goodX); expect(await extract('t','victim','hi',call)).toEqual(goodX); expect(call).toHaveBeenCalledTimes(2) })
test('call throws → GREY, never throws', async () => { const call = vi.fn().mockRejectedValue(new Error('down')); expect((await extract('t','victim','hi',call)).triage).toBe('GREY') })
```
- [ ] **Step 2:** Run `npx vitest run tests/extract.test.ts`. Expected: FAIL.
- [ ] **Step 3:** Implement `extract.ts`.
  - `validate` is a hand-written check of every `Extraction` field and enum.
  - The production `call` POSTs to `https://api.anthropic.com/v1/messages` with headers `x-api-key` and `anthropic-version: 2023-06-01`, body model `claude-sonnet-5-5` and `max_tokens 1024`. It sends one tool `report` whose `input_schema` mirrors `Extraction`, with `tool_choice: { type: 'tool', name: 'report' }`, and returns the `tool_use` block's `input`.
  - The system prompt states:
    - the channel
    - that numbers in any language count the same
    - low confidence for fragmentary or static transcripts
    - `english` as a translation
    - `clothing` as lowercase English tokens
    - `vulnerability_note` in the caller's language, ≤ 5 words
    - `sector` only if it's said aloud
    - `empty: true` for "no one here" reports
    - the landmark aliases, as hints
- [ ] **Step 4:** Run the tests. Expected: PASS.
- [ ] **Step 5:** Implement `server/index.ts` with `node:http`.
  - **STT:** Sarvam speech-to-text with language auto-detect first. On error or an empty transcript, fall back to OpenAI `whisper-1` (`/v1/audio/transcriptions`), passing landmark aliases plus call signs as `prompt`. Map the language codes to `Lang`, and anything unsupported to null.
  - **TTS:** Sarvam text-to-speech with the target language `<lang>-IN`.
  - Check the current Sarvam docs for endpoint paths, model names and field names, and write what you used into `server/README.md`. Include whether Sarvam STT accepts vocabulary hints (if it does, pass them too).
- [ ] **Step 6: Live check** (needs `.env`; if it's missing, skip and report DONE_WITH_CONCERNS). Run `node --env-file=.env server/index.ts`, then:
  `curl -s -X POST localhost:8787/api/extract -H 'content-type: application/json' -d '{"transcript":"Paani seedhi tak aa gaya, ghar mein teen log hain, dadi chal nahi sakti, mandir ke peeche wala ghar","channel":"victim","language":"hi"}'`
  Expected: JSON with `"people":3`, `vulnerability` containing `elderly`, and `landmark` containing `mandir`. Then `curl -s -X POST localhost:8787/api/tts -H 'content-type: application/json' -d '{"text":"आपके लोग बचा लिए गए।","lang":"hi"}' -o /tmp/t.wav && file /tmp/t.wav`. Expected: `RIFF ... WAVE`.
- [ ] **Step 7:** Commit `feat: stt, extraction, tts server`.

### Task 9: Client audio (recorder, pipeline, speaker)

**Owner:** Niranjan · branch `feat/voice-io`

**Model tier:** standard

**Files:** Create `src/lib/recorder.ts`, `src/lib/pipeline.ts`. Test `tests/pipeline.test.ts`.

**Interfaces:**
- Consumes: `Report`, `Channel`, `Extraction`, `Spoken`, `Step` (types); `cleanRadio` (text); the Task 8 HTTP endpoints (`/api/stt`, `/api/extract`, `/api/tts`) and their JSON shapes; `GREY_EXTRACTION` behaviour (re-create it client-side as a local helper; don't import from `server/`).
- Produces:
  - `silenceTracker(opts: { stopAfterMs: number; noSpeechMs: number; threshold: number }): (rms: number, t: number) => 'continue' | 'stop' | 'prompt' | 'callback'`. Pure. Called with `stopAfterMs: 2000, noSpeechMs: 8000`.
  - `record(on: { onSpeech(): void; onPrompt(): void; onCallback(): void }): Promise<Blob | null>`. Uses `getUserMedia({ audio: { noiseSuppression: true, echoCancellation: true } })`, `MediaRecorder` and an `AnalyserNode` sampled every 100 ms into `silenceTracker`. Resolves to a Blob on `'stop'` and null on `'callback'`.
  - `toReport(blob: Blob, channel: Channel, sender: string, fixture?: Extract<Step, { clip: string }>['fixture'], offline?: boolean): Promise<Report>`. With `offline` and a fixture, it skips the network. Otherwise it calls stt then extract, and radio transcripts go through `cleanRadio` before extract. On any failure it uses the fixture if there is one, else returns a GREY report. `audioUrl` is always `URL.createObjectURL(blob)`.
  - `createUploader(send: (b: Blob, c: Channel) => Promise<void>, online: EventTarget): { upload(b: Blob, c: Channel): Promise<void>; pending(): number }`. A `TypeError` from `send` queues the blob, and every `online` event retries the queue. Add `// ponytail: in-memory queue, lost on reload; IndexedDB if field use needs it`.
  - `speak(item: Spoken, signal?: AbortSignal): Promise<void>`. POSTs `/api/tts` and plays the result with `new Audio`. On a non-200 or a throw, falls back to `speechSynthesis` with lang `hi-IN`/`ml-IN`/`bn-IN`/`en-IN`. An aborted signal stops playback (barge-in: the UI aborts when `onSpeech` fires).

`silenceTracker` semantics: a sample is speech if `rms ≥ threshold`. Once speech has been seen, return `'stop'` when `t − lastSpeechT ≥ stopAfterMs`. If no speech has been seen yet, return `'prompt'` once when `t − startT ≥ noSpeechMs`, then `'callback'` when `t − startT ≥ 2 × noSpeechMs`. Otherwise return `'continue'`.

- [ ] **Step 1: Write the failing tests** (vitest node env; stub `fetch` and `URL.createObjectURL` with `vi.stubGlobal`)
```ts
const feed = (f: ReturnType<typeof silenceTracker>, frames: [number, number][]) => frames.map(([r, t]) => f(r, t))
test('stops 2 s after speech ends, not before', () => {
  const f = silenceTracker({ stopAfterMs: 2000, noSpeechMs: 8000, threshold: 0.05 })
  expect(feed(f, [[0.2,0],[0.2,1000],[0.01,2900]])).toEqual(['continue','continue','continue']); expect(f(0.01,3000)).toBe('stop')
})
test('no speech: prompt once at 8 s, callback at 16 s', () => {
  const f = silenceTracker({ stopAfterMs: 2000, noSpeechMs: 8000, threshold: 0.05 })
  expect(feed(f, [[0,0],[0,8000],[0,9000],[0,16000]])).toEqual(['continue','prompt','continue','callback'])
})
test('API down with fixture → fixture used', async () => { /* fetch rejects; toReport(blob,'victim','v1',fixture) → transcript === fixture.transcript, x === fixture.x */ })
test('API down, no fixture → GREY with audioUrl', async () => { /* → x.triage 'GREY', audioUrl 'blob:x' */ })
test('offline flag never calls fetch', async () => {})
test('radio transcript is cleaned before extract', async () => { /* stt returns 'Bravo, ... Over.'; assert extract body transcript has no 'Over' */ })
test('upload queued on TypeError, sent on online', async () => {
  const send = vi.fn().mockRejectedValueOnce(new TypeError('net')).mockResolvedValue(undefined); const on = new EventTarget()
  const u = createUploader(send, on); await u.upload(new Blob(), 'victim'); expect(u.pending()).toBe(1)
  on.dispatchEvent(new Event('online')); await vi.waitFor(() => expect(u.pending()).toBe(0)); expect(send).toHaveBeenCalledTimes(2)
})
```
Fill each commented test with the `expect` calls named in its comment.
- [ ] **Step 2:** Run `npx vitest run tests/pipeline.test.ts`. Expected: FAIL.
- [ ] **Step 3:** Implement. `record` and `speak` touch browser-only APIs and aren't unit-tested. Keep their logic in the tested pieces.
- [ ] **Step 4:** Run `npm test` and `npx tsc --noEmit`. Expected: all PASS, no type errors.
- [ ] **Step 5:** Commit `feat: recorder, pipeline, speaker`. Don't open the PR yet: Task 11 goes on the same branch.

### Task 10: UI and Play demo

**Owner:** Athul · branch `feat/demo-ui` (after Task 7; rebase on `main` once `feat/voice-io` has merged)

**Model tier:** standard

**Files:** Create `src/App.tsx` (replace the placeholder), `src/ui/TopBar.tsx`, `src/ui/MapView.tsx`, `src/ui/RightPanel.tsx`, `src/ui/Card.tsx`, `src/ui/useDemo.ts`, `src/ui/labels.ts`. Test `tests/ui.test.tsx`.

**Interfaces:**
- Consumes: `State`, `Action`, `Step` (types); `reduce`, `initialState` (store); `runScript`, `resolveAction` (demo, Task 7); `record`, `toReport`, `speak`, `createUploader` (pipeline, Task 9); `silencePrompt`, `askLanguage` (replies); `demo/seed.json`, `demo/script.json`, `public/demo/clips/*` (served at `/demo/clips/`), `data/*.json`.
- Produces:
  - `labels.ts`: `mergeBadge(r: Request, reports: Report[]): string | null` (e.g. `'2 reports, Hindi + Malayalam'`; null for a single report), `TRIAGE_COLOUR: Record<Triage, string>` (RED `#d32f2f`, YELLOW `#f9a825`, GREEN `#2e7d32`, BLACK `#212121`, GREY `#9e9e9e`), `LANG_NAME: Record<Lang, string>` (`Hindi`, `Malayalam`, `Bengali`, `English`)
  - `RightPanel({ state, dispatch })` is pure presentational. For each request it renders a `Card`, and shows the text `senders notified: {state.notified}` and the transcript feed (newest first).
  - `Card` buttons: `Confirm rescue` (only `rescue_pending`), `Confirm death` (only `deceased > 0` and not BLACK), `Relay` (only `open`, not GREY), `Confirm match` (per unconfirmed match whose report is in this card). It also shows the play-audio control, the transcript, `english`, and alert texts (`Contradiction`, `Possible duplicate`, `Count mismatch`).
  - `App`: `useReducer(reduce, initialState(seed, Date.now()))`.
    - One effect drains `outbox` through `speak` sequentially, then dispatches `drainOutbox`.
    - Mic buttons call `record`. On `onPrompt` the app speaks `silencePrompt('hi')`. On `onCallback` it dispatches a GREY report with the transcript `'(silent — callback)'`. On a Blob it calls `toReport` and dispatches.
    - `?offline=1` sets `offline`.
  - `useDemo(dispatch, waitForQuiet, offline)` walks `script.json`. For a clip step it fetches `/demo/clips/<clip>`, plays it aloud, runs `toReport(blob, channel, sender, fixture, offline)`, dispatches, and awaits `waitForQuiet()` (resolves when the outbox is empty and nothing is speaking). For an action step it waits 1.5 s, then dispatches `resolveAction(state, step)` (Task 7, `src/lib/demo.ts`).
  - `MapView`: OSM tiles centred on `VILLAGE_CENTRE` at zoom 15, the 4 sector polygons from `SECTORS` in geo.ts (the one equal to `flashSector` gets a flash CSS animation), a `CircleMarker` per request in `TRIAGE_COLOUR`, an `L.circle` of radius `ringM`, a tooltip with the team tag and `mergeBadge`.
  - `TopBar`: four large buttons labelled exactly `Victim SOS`, `Rescue radio`, `Family search`, `Ask Sanket`, plus `Play demo`.

- [ ] **Step 1: Write the failing tests** with `react-dom/server` `renderToString` (no DOM library):
```tsx
const S = runScript(script as Step[], seed as SeedRequest[], NOW)       // final acceptance state
test('merge badge', () => expect(mergeBadge(S.requests.find(r => r.landmarkId === 'temple' && r.reportIds.length >= 2)!, S.reports)).toBe('2 reports, Hindi + Malayalam'))
test('single report → no badge', () => expect(mergeBadge({ ...anyReq, reportIds: ['a'] }, S.reports)).toBeNull())
test('panel shows counter', () => expect(renderToString(<RightPanel state={S} dispatch={() => {}} />)).toContain('senders notified: 2'))
test('rescue_pending card shows Confirm rescue', () => { /* state after script steps 1–4 only (runScript(script.slice(0,4)…)) → html contains 'Confirm rescue' */ })
test('contradiction shown on a school card', () => expect(renderToString(<RightPanel state={S} dispatch={() => {}} />)).toContain('Contradiction'))
test('top bar labels', () => ['Victim SOS','Rescue radio','Family search','Ask Sanket','Play demo'].forEach(l => expect(renderToString(<TopBar onMic={() => {}} onDemo={() => {}} />)).toContain(l)))
```
Fill each commented test with the `expect` calls named in its comment.
- [ ] **Step 2:** Run `npx vitest run tests/ui.test.tsx`. Expected: FAIL.
- [ ] **Step 3:** Implement the components.
- [ ] **Step 4:** Run `npm test`. Expected: all PASS (the acceptance test is unchanged).
- [ ] **Step 5:** Run `npm run build`. Expected: exit 0.
- [ ] **Step 6:** Commit `feat: map UI and Play demo`. Rebase on `main`, run `npm test` and `npm run build` again, then push `feat/demo-ui` and open the PR. This is the last merge.

### Task 11: Demo clips

**Owner:** Niranjan · branch `feat/voice-io` (rebase on `main` once `feat/queries` has merged, then push and open the PR after this task)

**Model tier:** cheap

**Files:** Create `scripts/make-clips.ts`, `public/demo/clips/*.wav` (Vite serves `public/` at the site root, so they load from `/demo/clips/<clip>`).

**Interfaces:**
- Consumes: `demo/script.json` (`Step[]`), `POST http://localhost:8787/api/tts` (`{ text, lang }` → wav).

- [ ] **Step 1:** Write `scripts/make-clips.ts`. For each clip step, TTS the fixture transcript using `fixture.x.language ?? 'hi'`, then run ffmpeg (via `node:child_process` `execFileSync`) to mix in noise and write `public/demo/clips/<clip>`:
  - victim and family clips get rain: `anoisesrc=color=pink:amplitude=0.15`, `lowpass=f=2500`
  - radio clips get static: `anoisesrc=color=white:amplitude=0.08`, the voice band-passed with `highpass=f=300,lowpass=f=3400`, and a 400 ms noise-only burst before and after
  - ask clips stay clean
  - mix with `amix=inputs=2:duration=first`
- [ ] **Step 2:** Run `node --env-file=.env server/index.ts &` then `node scripts/make-clips.ts` (needs `.env`; if it's missing, report DONE_WITH_CONCERNS). Expected: 9 files, all valid wavs: `ls public/demo/clips/*.wav | wc -l` prints `9`, and `ffprobe -v error -show_entries format=duration -of csv=p=0 public/demo/clips/01-victim.wav` prints a duration > 1.
- [ ] **Step 3:** Run `npm test`. Expected: all PASS.
- [ ] **Step 4:** Commit `chore: placeholder demo clips`. Push `feat/voice-io` and open a PR to `main`.

---

## After execution (human only)

1. Open `npm run dev` at `/?offline=1` and press Play demo. Check, in order:
   - a RED temple pin
   - the merge badge, with no second pin
   - the Bravo tag
   - the tap on Confirm rescue turning the pin GREEN
   - the two voice notes and "senders notified: 2"
   - a GREY school card and the contradiction alert
   - 3 family candidates with reasons
   - Sector 3 flashing while the answer is spoken
2. Repeat without `offline`, with real keys. Note any step that fell back to its fixture.
3. Live mic: say the step 1 line, then "Galat, chaar log hain". The count should change to 4.
4. Replace the placeholder clips with human recordings. Have a Malayalam speaker check the step 2 line and the ml and bn templates (README TODO).

**Skipped on purpose** (they're in `1-idea.txt` but not in the build spec): 15-minute situation reports, silent-sector alerts, auto-escalation on deaths, drill mode, a real WhatsApp/helpline intake. Add them after the 2 Dec shortlist if the finale needs them.
