import { test, expect } from 'vitest'
import { initialState, reduce } from '../src/lib/store'
import { rep } from './helpers'
import { readBack, askLandmark, askLanguage, rescued } from '../src/lib/replies'
import { sectorCentre, VILLAGE_CENTRE } from '../src/lib/geo'
import type { Report, State } from '../src/lib/types'

const fold = (s: State, ...rs: Report[]) => rs.reduce((a, report) => reduce(a, { type: 'report', report }), s)

test('SOS with elder → one RED pin at temple, 50 m, read-back queued', () => {
  const s = fold(initialState(), rep('victim', { people: 3, vulnerability: ['elderly'], vulnerability_note: 'दादी चल नहीं सकती', landmark: 'mandir ke peeche', relation: 'behind' }))
  expect(s.requests).toHaveLength(1); expect(s.requests[0]).toMatchObject({ landmarkId: 'temple', triage: 'RED', ringM: 50, sector: 1, people: 3 })
  expect(s.outbox[0].text).toBe("3 लोग, दादी चल नहीं सकती, मंदिर के पीछे। टीम को बता दिया। गलत हो तो 'गलत' बोलिए।")
})
test('Malayalam duplicate merges', () => {
  const s = fold(initialState(),
    rep('victim', { people: 3, landmark: 'mandir ke peeche' }),
    rep('victim', { people: 3, landmark: 'Ambalathinte purakile', language: 'ml' }, { sender: 'u2' }))
  expect(s.requests).toHaveLength(1); expect(s.requests[0].reportIds).toHaveLength(2)
  expect(s.requests[0].senders.map(x => x.lang)).toEqual(['hi', 'ml']); expect(s.outbox).toHaveLength(2)
})
test('static radio → GREY, no reply, audio kept', () => {
  const s = fold(initialState(), rep('radio', { confidence: 0.3, people: 2, landmark: 'school' }))
  expect(s.requests[0].triage).toBe('GREY'); expect(s.outbox).toHaveLength(0); expect(s.reports[0].audioUrl).toBe('blob:test')
})
test('blank transcript → GREY, not dropped', () => {
  const s = fold(initialState(), rep('victim', { people: 1, landmark: 'school' }, { transcript: '' }))
  expect(s.requests).toHaveLength(1); expect(s.requests[0].triage).toBe('GREY')
})
test('unknown landmark, sector 2 said → sector centre, ring 300, askLandmark', () => {
  const s = fold(initialState(), rep('victim', { people: 2, landmark: 'neeli building', sector: 2 }))
  expect([s.requests[0].lat, s.requests[0].lng]).toEqual(sectorCentre(2)); expect(s.requests[0].ringM).toBe(300)
  expect(s.outbox.map(o => o.text)).toContain(askLandmark('hi'))
})
test('unknown landmark, no sector → village centre, ring 600, triage kept', () => {
  const s = fold(initialState(), rep('victim', { people: 2, triage: 'RED', landmark: null }))
  expect([s.requests[0].lat, s.requests[0].lng]).toEqual(VILLAGE_CENTRE); expect(s.requests[0]).toMatchObject({ ringM: 600, sector: null, triage: 'RED' })
  expect(s.outbox.map(o => o.text)).toContain(askLandmark('hi'))
})
test('same landmark different count → 2 requests + possible_duplicate', () => {
  const a = rep('victim', { people: 3, landmark: 'mandir' }), b = rep('victim', { people: 4, landmark: 'mandir' }, { sender: 'u2' })
  const s = fold(initialState(), a, b)
  expect(s.requests).toHaveLength(2)
  const d = s.alerts.filter(x => x.kind === 'possible_duplicate'); expect(d).toHaveLength(1); expect(d[0].reportIds).toEqual([a.id, b.id])
})
test('duplicate after rescue → no new request, rescued() to sender', () => {
  const s0 = initialState([{ status: 'rescued', landmarkId: 'temple', people: 3, sector: 1, lat: 0, lng: 0, ringM: 50, triage: 'RED', vulnerability: [], deceased: 0, team: 'Bravo', ageMin: 30 }])
  const s = fold(s0, rep('victim', { people: 3, landmark: 'mandir' }))
  expect(s.requests).toHaveLength(1); expect(s.outbox[0].text).toBe(rescued('hi')); expect(s.notified).toBe(1)
})
test('empty then occupied → 1 contradiction, both kept', () => {
  const s = fold(initialState(), rep('radio', { landmark: 'school', empty: true, people: 0 }), rep('radio', { landmark: 'school', people: 1 }))
  expect(s.alerts.filter(a => a.kind === 'contradiction')).toHaveLength(1); expect(s.reports).toHaveLength(2); expect(s.requests).toHaveLength(1)
})
test('occupied then empty → also 1 contradiction', () => {
  const s = fold(initialState(), rep('radio', { landmark: 'school', people: 1 }), rep('radio', { landmark: 'school', empty: true, people: 0 }))
  expect(s.alerts.filter(a => a.kind === 'contradiction')).toHaveLength(1)
})
test('GREY at landmark does not trigger contradiction or duplicate', () => {
  const s = fold(initialState(), rep('radio', { landmark: 'school', people: 2, confidence: 0.3 }), rep('radio', { landmark: 'school', empty: true, people: 0 }), rep('victim', { landmark: 'school', people: 1 }))
  expect(s.alerts.filter(a => a.kind === 'contradiction')).toHaveLength(1); expect(s.alerts.filter(a => a.kind === 'possible_duplicate')).toHaveLength(0)
})
test('language null → askLanguage instead of read-back', () => {
  const s = fold(initialState(), rep('victim', { people: 2, landmark: 'school', language: null }))
  expect(s.outbox.map(o => o.text)).toEqual([askLanguage()])
})
test('drainOutbox moves outbox to spoken', () => {
  const s = reduce(fold(initialState(), rep('victim', { people: 2, landmark: 'school' })), { type: 'drainOutbox' })
  expect(s.outbox).toHaveLength(0); expect(s.spoken).toHaveLength(1)
})
test('reduce does not mutate input', () => { const s0 = initialState(); const snap = structuredClone(s0); reduce(s0, { type: 'report', report: rep('victim', { people: 1, landmark: 'school' }) }); expect(s0).toEqual(snap) })
test('ml read-back is all native script', () => {
  const s = fold(initialState(), rep('victim', { people: 3, landmark: 'Ambalathinte purakile', relation: 'behind', language: 'ml' }))
  expect(s.outbox[0].text).not.toMatch(/[A-Za-z]/)
})
test('unmatched landmark reads back the raw phrase', () => {
  const s = fold(initialState(), rep('victim', { people: 3, landmark: 'blue gate' }))
  expect(s.outbox[0].text).toBe(readBack('hi', 3, null, 'blue gate'))
})
