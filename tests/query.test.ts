import { expect, test } from 'vitest'
import seed from '../demo/seed.json'
import script from '../demo/script.json'
import { familyMatches, parseSector, sectorStats } from '../src/lib/query.ts'
import { initialState } from '../src/lib/store.ts'
import type { SeedRequest, Step } from '../src/lib/types.ts'
import { rep } from './helpers.ts'

const NOW = 1_800_000_000_000
const S = initialState(seed as SeedRequest[], NOW)
const KEYS = [
  'confidence', 'deceased', 'destination', 'empty', 'english', 'hazard', 'landmark',
  'language', 'need', 'people', 'person', 'relation', 'sector', 'status', 'team',
  'triage', 'vulnerability', 'vulnerability_note',
]

test('seeded sector 3 → 5 people, 2 critical, 22 min', () =>
  expect(sectorStats(S, 3, NOW)).toEqual({ people: 5, critical: 2, oldestMin: 22 }))

test('GREY and rescued requests are not counted', () => {
  const g = { ...S.requests[0], id: 'g', triage: 'GREY' as const, people: 4 }
  const r = { ...S.requests[0], id: 'r', status: 'rescued' as const, people: 1 }
  expect(sectorStats({ ...S, requests: [...S.requests, g, r] }, 3, NOW).people).toBe(5)
})

test('empty sector → zeros', () =>
  expect(sectorStats(S, 4, NOW)).toEqual({ people: 0, critical: 0, oldestMin: 0 }))

test.each([
  ['Sector 3 mein kitne log abhi bhi phase hain?', 3],
  ['सेक्टर तीन', 3],
  ['സെക്ടർ രണ്ട്', 2],
  ['how many in sector two', 2],
  ['kitne log phase hain', null],
  ['sector 9', null],
  ['sector 0', null],
])('%s', (t, n) => expect(parseSector(t)).toBe(n))

test('green saree mother matches the hospital report first', () => {
  const hosp = rep('radio', {
    status: 'rescued',
    people: 1,
    landmark: 'mandir ke paas',
    person: { gender: 'f', age_band: 'elderly', clothing: ['green', 'saree'] },
    destination: 'district hospital',
  })
  const other = rep('radio', {
    landmark: 'school',
    person: { gender: 'm', age_band: 'adult', clothing: ['blue', 'shirt'] },
  })
  const fam = rep('family', {
    landmark: 'mandir ke paas',
    person: { gender: 'f', age_band: 'elderly', clothing: ['green', 'saree'] },
  })
  const m = familyMatches({ ...S, reports: [other, hosp] }, fam)
  expect(m[0]).toMatchObject({ reportId: hosp.id, familyReportId: fam.id, score: 5, confirmed: false })
  expect(m[0].reasons).toEqual(expect.arrayContaining(['female', 'elderly', 'green saree', 'near temple']))
  expect(m.every(x => x.score > 0)).toBe(true)
})

test('at most 3 matches, highest first', () => {
  const fam = rep('family', {
    landmark: 'mandir ke paas',
    person: { gender: 'f', age_band: 'elderly', clothing: ['green', 'saree'] },
  })
  const r1 = rep('radio', { person: { gender: 'f', age_band: null, clothing: [] } }) // score 1
  const r2 = rep('radio', { person: { gender: 'f', age_band: 'elderly', clothing: [] } }) // score 2
  const r3 = rep('radio', { person: { gender: 'f', age_band: 'elderly', clothing: ['green'] } }) // score 3
  const r4 = rep('radio', { person: { gender: 'f', age_band: 'elderly', clothing: ['green', 'saree'] } }) // score 4
  const r5 = rep('radio', {
    landmark: 'mandir ke paas',
    person: { gender: 'f', age_band: 'elderly', clothing: ['green', 'saree'] },
  }) // score 5
  const m = familyMatches({ ...S, reports: [r1, r3, r5, r2, r4] }, fam)
  expect(m).toHaveLength(3)
  expect(m.map(x => x.score)).toEqual([5, 4, 3])
  expect(m[0].score).toBeGreaterThanOrEqual(m[1].score)
  expect(m[1].score).toBeGreaterThanOrEqual(m[2].score)
  expect(m.map(x => x.reportId)).toEqual([r5.id, r4.id, r3.id])
})

test('reports without person or destination are ignored', () => {
  const fam = rep('family', {
    landmark: 'mandir ke paas',
    person: { gender: 'f', age_band: 'elderly', clothing: ['green', 'saree'] },
  })
  const plainVictim = rep('victim', {
    landmark: 'mandir ke paas',
    person: null,
    destination: null,
  })
  const destOnly = rep('radio', {
    landmark: 'mandir ke paas',
    person: null,
    destination: 'district hospital',
  })
  const m = familyMatches({ ...S, reports: [plainVictim, destOnly] }, fam)
  expect(m.find(x => x.reportId === plainVictim.id)).toBeUndefined()
  expect(m).toHaveLength(1)
  expect(m[0]).toMatchObject({ reportId: destOnly.id, score: 1, reasons: ['near temple'] })
})

test('deduplicates shared clothing tokens when scoring', () => {
  const fam = rep('family', {
    person: { gender: null, age_band: null, clothing: ['green', 'green', 'saree'] },
  })
  const r = rep('radio', {
    person: { gender: null, age_band: null, clothing: ['green', 'saree', 'saree'] },
  })
  const m = familyMatches({ ...S, reports: [r] }, fam)
  expect(m).toHaveLength(1)
  expect(m[0].score).toBe(2)
  expect(m[0].reasons).toEqual(['green saree'])
})

test('script has 12 steps, 9 clips named NN-channel.wav', () => {
  const clips = (script as Step[]).filter(s => 'clip' in s)
  expect(script).toHaveLength(12)
  expect(clips).toHaveLength(9)
  clips.forEach((c, idx) => {
    expect(c.clip).toMatch(/^\d\d-(victim|radio|family|ask)\.wav$/)
    expect(c.clip.startsWith(String(idx + 1).padStart(2, '0') + '-')).toBe(true)
  })
})

test('every clip fixture has every Extraction field', () =>
  (script as Step[]).forEach(s =>
    'clip' in s && expect(Object.keys(s.fixture.x).sort()).toEqual(KEYS),
  ))

test('seed rows are valid SeedRequests in sector 3', () =>
  (seed as SeedRequest[]).forEach(r => expect(r.sector).toBe(3)))
