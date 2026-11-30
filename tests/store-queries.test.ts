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

test('resolveAction returns null when no target exists', () => {
  const s = initialState(seed as SeedRequest[], NOW)
  expect(resolveAction(s, { action: 'relay', landmark: 'temple' })).toBeNull()
  expect(resolveAction(s, { action: 'confirmRescue', landmark: 'temple' })).toBeNull()
  expect(resolveAction(s, { action: 'confirmMatch', landmark: 'temple' })).toBeNull()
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

test('ask and family fall back to hi when language is null', () => {
  const s0 = initialState(seed as SeedRequest[], NOW)
  const askRep = rep('ask', { language: null }, { transcript: 'Sector 3 mein kitne log hain?', at: NOW })
  const s1 = reduce(s0, { type: 'report', report: askRep })
  expect(s1.outbox.at(-1)).toEqual({
    to: askRep.id,
    lang: 'hi',
    text: 'सेक्टर 3 में 5 लोग, 2 क्रिटिकल, सबसे पुरानी रिक्वेस्ट 22 मिनट की।',
  })

  const famRep = rep('family', { language: null, landmark: 'mandir ke paas' })
  const s2 = reduce(s1, { type: 'report', report: famRep })
  expect(s2.outbox.at(-1)).toEqual({
    to: famRep.id,
    lang: 'hi',
    text: familyNone('hi'),
  })
})

test('resolveAction selects highest-scoring unconfirmed match at landmark', () => {
  const lowRadio = rep('radio', {
    status: 'rescued',
    people: 1,
    landmark: 'mandir ke paas',
    person: { gender: 'f', age_band: null, clothing: [] },
    destination: 'relief camp',
  })
  const highRadio = rep('radio', {
    status: 'rescued',
    people: 1,
    landmark: 'mandir ke paas',
    person: { gender: 'f', age_band: 'elderly', clothing: ['green', 'saree'] },
    destination: 'district hospital',
  })
  const famLow = rep('family', {
    landmark: 'mandir ke paas',
    person: { gender: 'm', age_band: null, clothing: [] },
  })
  const famHigh = rep('family', {
    landmark: 'mandir ke paas',
    person: { gender: 'f', age_band: 'elderly', clothing: ['green', 'saree'] },
  })

  let s = initialState(seed as SeedRequest[], NOW)
  s = reduce(s, { type: 'report', report: lowRadio })
  s = reduce(s, { type: 'report', report: famLow })
  s = reduce(s, { type: 'report', report: highRadio })
  s = reduce(s, { type: 'report', report: famHigh })

  const topMatch = [...s.matches].sort((a, b) => b.score - a.score)[0]
  const lowMatch = s.matches.find(m => m.reportId === lowRadio.id && m.familyReportId === famLow.id)!
  expect(s.matches[0].id).toBe(lowMatch.id)
  expect(topMatch.score).toBeGreaterThan(lowMatch.score)

  const firstAction = resolveAction(s, { action: 'confirmMatch', landmark: 'temple' })
  expect(firstAction).toEqual({ type: 'confirmMatch', matchId: topMatch.id })

  const sConfirmed = reduce(s, firstAction!)
  const secondBest = sConfirmed.matches.filter(m => !m.confirmed).sort((a, b) => b.score - a.score)[0]
  const secondAction = resolveAction(sConfirmed, { action: 'confirmMatch', landmark: 'temple' })
  expect(secondAction).toEqual({ type: 'confirmMatch', matchId: secondBest.id })
})

test('ask and family GREY reports create open GREY request with empty outbox', () => {
  const s0 = initialState(seed as SeedRequest[], NOW)
  const askGrey = rep('ask', { language: null, triage: 'GREY', confidence: 0 }, { transcript: '(silent — callback)', at: NOW })
  const s1 = reduce(s0, { type: 'report', report: askGrey })
  expect(s1.outbox).toHaveLength(0)
  expect(s1.requests).toHaveLength(s0.requests.length + 1)
  const askReq = s1.requests.at(-1)!
  expect(askReq.triage).toBe('GREY')
  expect(askReq.status).toBe('open')
  expect(askReq.reportIds).toEqual([askGrey.id])

  const famGrey = rep('family', { language: null, triage: 'GREY', confidence: 0.2 }, { transcript: '...', at: NOW })
  const s2 = reduce(s1, { type: 'report', report: famGrey })
  expect(s2.outbox).toHaveLength(0)
  expect(s2.requests).toHaveLength(s1.requests.length + 1)
  const famReq = s2.requests.at(-1)!
  expect(famReq.triage).toBe('GREY')
  expect(famReq.status).toBe('open')
  expect(famReq.reportIds).toEqual([famGrey.id])
})

const noIds = (s: ReturnType<typeof initialState>) => ({ ...s, requests: s.requests.map(({ id, ...r }) => r) })

test('reset → initialState(seed, now), and spoken age is the seeded 22 min', () => {
  const dirty = reduce(initialState(seed as SeedRequest[], NOW - 9e6), { type: 'report', report: rep('ask', {}, { transcript: 'Sector 3 mein kitne log?', at: NOW - 9e6 }) })
  const s = reduce(dirty, { type: 'reset', seed: seed as SeedRequest[], now: NOW })
  expect(noIds(s)).toEqual(noIds(initialState(seed as SeedRequest[], NOW)))
  const r = rep('ask', {}, { transcript: 'Sector 3 mein kitne log abhi bhi phase hain?', at: NOW })
  expect(reduce(s, { type: 'report', report: r }).outbox.at(-1)?.text).toContain('सबसे पुरानी रिक्वेस्ट 22 मिनट')
})

test('a low-confidence question that names a sector is still answered, not filed as an incident', () => {
  const s0 = initialState(seed as SeedRequest[], NOW)
  const ask = rep('ask', { language: 'hi', triage: 'GREY', confidence: 0.3 }, { transcript: 'सेक्टर 3 में कितने लोग अभी भी फंसे हैं?', at: NOW })
  const s1 = reduce(s0, { type: 'report', report: ask })
  expect(s1.requests).toHaveLength(s0.requests.length)
  expect(s1.flashSector).toBe(3)
  expect(s1.outbox.at(-1)?.text).toContain('सेक्टर 3')
})
