import { expect, test } from 'vitest'
import seed from '../demo/seed.json'
import { resolveAction } from '../src/lib/demo'
import { initialState, reduce } from '../src/lib/store'
import { askSector, familyFound, familyNone } from '../src/lib/replies'
import type { SeedRequest } from '../src/lib/types'
import { rep } from './helpers'

const NOW = 1_800_000_000_000

test('ask report → spoken answer + flash', () => {
  const s0 = initialState(seed as SeedRequest[], NOW)
  const snap = structuredClone(s0)
  const r = rep('ask', {}, { transcript: 'Sector 3 mein kitne log abhi bhi phase hain?', at: NOW })
  const s = reduce(s0, { type: 'report', report: r })
  expect(s0).toEqual(snap)
  expect(s.reports).toContainEqual(r)
  expect(s.outbox.at(-1)).toEqual({
    to: r.id,
    lang: 'hi',
    text: 'सेक्टर 3 में 5 लोग, 2 क्रिटिकल, सबसे पुरानी रिक्वेस्ट 22 मिनट की।',
  })
  expect(s.flashSector).toBe(3)
})

test('ask without sector → askSector, no flash', () => {
  const s0 = { ...initialState(seed as SeedRequest[], NOW), flashSector: 3 as const }
  const r = rep('ask', { language: 'ml' }, { transcript: 'ethra aalukal undu?', at: NOW })
  const s = reduce(s0, { type: 'report', report: r })
  expect(s.reports).toContainEqual(r)
  expect(s.outbox.at(-1)).toEqual({ to: r.id, lang: 'ml', text: askSector('ml') })
  expect(s.flashSector).toBe(3)
})

test('strong family match → familyFound queued, unconfirmed', () => {
  const hosp = rep('radio', {
    status: 'rescued',
    people: 1,
    landmark: 'mandir ke paas',
    person: { gender: 'f', age_band: 'elderly', clothing: ['green', 'saree'] },
    destination: 'district hospital',
  })
  const fam = rep('family', {
    landmark: 'mandir ke paas',
    person: { gender: 'f', age_band: 'elderly', clothing: ['green', 'saree'] },
  })
  const s1 = reduce(initialState(seed as SeedRequest[], NOW), { type: 'report', report: hosp })
  const snap = structuredClone(s1)
  const s = reduce(s1, { type: 'report', report: fam })
  expect(s1).toEqual(snap)
  expect(s.reports).toContainEqual(fam)
  expect(s.matches).toHaveLength(1)
  expect(s.matches[0].confirmed).toBe(false)
  expect(s.matches[0].score).toBeGreaterThanOrEqual(3)
  expect(s.outbox.at(-1)).toEqual({
    to: fam.id,
    lang: 'hi',
    text: familyFound('hi', 'district hospital'),
  })
})

test('weak family match → familyNone', () => {
  const weak = rep('radio', {
    status: 'rescued',
    people: 1,
    person: { gender: 'f', age_band: null, clothing: [] },
    destination: 'relief camp',
  })
  const fam = rep('family', {
    landmark: 'mandir ke paas',
    person: { gender: 'f', age_band: 'elderly', clothing: ['green', 'saree'] },
  })
  const s1 = reduce(initialState(seed as SeedRequest[], NOW), { type: 'report', report: weak })
  const s = reduce(s1, { type: 'report', report: fam })
  expect(s.reports).toContainEqual(fam)
  expect(s.matches).toHaveLength(1)
  expect(s.matches[0].score).toBeLessThan(3)
  expect(s.matches[0].confirmed).toBe(false)
  expect(s.outbox.at(-1)).toEqual({ to: fam.id, lang: 'hi', text: familyNone('hi') })
})

test('no family match → familyNone', () => {
  const fam = rep('family', {
    landmark: 'mandir ke paas',
    person: { gender: 'f', age_band: 'elderly', clothing: ['green', 'saree'] },
  })
  const s = reduce(initialState(seed as SeedRequest[], NOW), { type: 'report', report: fam })
  expect(s.matches).toHaveLength(0)
  expect(s.outbox.at(-1)).toEqual({ to: fam.id, lang: 'hi', text: familyNone('hi') })
})

test('resolveAction throws when no target exists', () => {
  const s = initialState(seed as SeedRequest[], NOW)
  expect(() => resolveAction(s, { action: 'relay', landmark: 'temple' })).toThrow()
  expect(() => resolveAction(s, { action: 'confirmRescue', landmark: 'temple' })).toThrow()
  expect(() => resolveAction(s, { action: 'confirmMatch', landmark: 'temple' })).toThrow()
})

test('confirmMatch flips only that match', () => {
  const r1 = rep('radio', {
    status: 'rescued',
    people: 1,
    landmark: 'mandir ke paas',
    person: { gender: 'f', age_band: 'elderly', clothing: ['green', 'saree'] },
    destination: 'district hospital',
  })
  const r2 = rep('radio', {
    status: 'rescued',
    people: 1,
    landmark: 'mandir ke paas',
    person: { gender: 'f', age_band: 'elderly', clothing: ['green'] },
    destination: 'school camp',
  })
  const fam = rep('family', {
    landmark: 'mandir ke paas',
    person: { gender: 'f', age_band: 'elderly', clothing: ['green', 'saree'] },
  })
  let s = initialState(seed as SeedRequest[], NOW)
  s = reduce(s, { type: 'report', report: r1 })
  s = reduce(s, { type: 'report', report: r2 })
  s = reduce(s, { type: 'report', report: fam })
  expect(s.matches).toHaveLength(2)

  const snap = structuredClone(s)
  const targetId = s.matches[0].id
  const next = reduce(s, { type: 'confirmMatch', matchId: targetId })
  expect(s).toEqual(snap)
  expect(next.matches.find(m => m.id === targetId)?.confirmed).toBe(true)
  expect(next.matches.find(m => m.id !== targetId)?.confirmed).toBe(false)
})
