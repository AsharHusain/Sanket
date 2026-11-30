import { test, expect } from 'vitest'
import { initialState, reduce } from '../src/lib/store'
import { rep } from './helpers'
import { readBack, relayBrief, rescued } from '../src/lib/replies'
import landmarks from '../data/landmarks.json'
import type { Landmark, Report, State } from '../src/lib/types'

const fold = (s: State, ...rs: Report[]) => rs.reduce((a, report) => reduce(a, { type: 'report', report }), s)
const temple = (landmarks as Landmark[]).find(l => l.id === 'temple')!
const S = fold(initialState(),
  rep('victim', { people: 3, vulnerability: ['elderly'], vulnerability_note: 'दादी चल नहीं सकती', landmark: 'mandir ke peeche', relation: 'behind' }, { sender: 'u1' }),
  rep('victim', { people: 3, language: 'ml', landmark: 'Ambalathinte purakile', relation: 'behind' }, { sender: 'u2' }))
const id = S.requests[0].id
const relayed = () => reduce(S, { type: 'relay', requestId: id })
const pending = () => fold(relayed(), rep('radio', { status: 'rescued', landmark: 'mandir wale ghar', people: 3 }, { sender: 'Bravo' }))

test('relay assigns Bravo and queues the Hindi brief', () => {
  const s = reduce(S, { type: 'relay', requestId: S.requests[0].id })
  expect(s.requests[0]).toMatchObject({ status: 'assigned', team: 'Bravo' })
  expect(s.outbox.at(-1)).toMatchObject({ to: 'Bravo', lang: 'hi', text: relayBrief('Bravo', temple, 'behind', 3, 'दादी चल नहीं सकती') })
})
test('relay with no landmark uses sector name, relation null', () => {
  const s0 = fold(initialState(), rep('victim', { people: 2, landmark: null, sector: 2 }))
  const s = reduce(s0, { type: 'relay', requestId: s0.requests[0].id })
  expect(s.outbox.at(-1)!.text).toBe(relayBrief(s.requests[0].team!, { names: { hi: 'सेक्टर 2' } }, null, 2, null))
})
test('rescue radio → rescue_pending, not rescued', () => {
  const s = pending()
  expect(s.requests).toHaveLength(1)
  expect(s.requests[0]).toMatchObject({ status: 'rescue_pending', triage: 'RED' })
  expect(s.requests[0].reportIds).toContain(s.reports.at(-1)!.id)
})
test('confirmRescue → GREEN, hi + ml notes, notified 2', () => {
  const s = reduce(pending(), { type: 'confirmRescue', requestId: id })
  expect(s.requests[0]).toMatchObject({ status: 'rescued', triage: 'GREEN' })
  expect(s.notified).toBe(2)
  expect(s.outbox.slice(-2).map(o => o.text)).toEqual([rescued('hi'), rescued('ml')])
  expect(s.outbox.slice(-2).map(o => o.to)).toEqual(S.requests[0].senders.map(x => x.reportId))
})
test('confirmRescue on assigned (not pending) is ignored', () => {
  const s0 = relayed()
  expect(reduce(s0, { type: 'confirmRescue', requestId: id })).toEqual(s0)
})
test('rescue count mismatch → stays assigned + count_mismatch', () => {
  const s = fold(relayed(), rep('radio', { status: 'rescued', landmark: 'mandir', people: 2 }))
  expect(s.requests).toHaveLength(1); expect(s.requests[0].status).toBe('assigned')
  expect(s.alerts.filter(a => a.kind === 'count_mismatch')).toHaveLength(1)
})
test('rescued radio with no open request → GREEN rescued record, no reply', () => {
  const s = fold(initialState(), rep('radio', { status: 'rescued', landmark: 'school', people: 1 }))
  expect(s.requests).toHaveLength(1)
  expect(s.requests[0]).toMatchObject({ triage: 'GREEN', status: 'rescued', landmarkId: 'school', people: 1 })
  expect(s.outbox).toHaveLength(0)
})
test('rescued radio after request rescued → new GREEN record (not matched)', () => {
  const s0 = reduce(pending(), { type: 'confirmRescue', requestId: id })
  const s = fold(s0, rep('radio', { status: 'rescued', landmark: 'mandir', people: 1 }))
  expect(s.requests).toHaveLength(2); expect(s.requests[1]).toMatchObject({ triage: 'GREEN', status: 'rescued', people: 1 })
})
test('rescued radio, no landmark → GREEN record at sector centre', () => {
  const s = fold(initialState(), rep('radio', { status: 'rescued', landmark: null, sector: 3, people: 2 }))
  expect(s.requests[0]).toMatchObject({ triage: 'GREEN', status: 'rescued', ringM: 300, sector: 3 })
})
test('low-confidence rescued radio → GREY card', () => {
  const s = fold(initialState(), rep('radio', { status: 'rescued', landmark: 'school', people: 1, confidence: 0.3 }))
  expect(s.requests[0].triage).toBe('GREY')
})
test('rescued radio then empty at school → no contradiction', () => {
  const s = fold(initialState(), rep('radio', { status: 'rescued', landmark: 'school', people: 1 }), rep('radio', { landmark: 'school', empty: true, people: 0 }))
  expect(s.alerts.filter(a => a.kind === 'contradiction')).toHaveLength(0)
})
test('"Galat, chaar log hain" → people 4 only, read-back says 4', () => {
  const s = fold(S, rep('victim', { people: 4 }, { sender: 'u1', transcript: 'Galat, chaar log hain' }))
  expect(s.requests).toHaveLength(1)
  expect(s.requests[0]).toMatchObject({ people: 4, triage: S.requests[0].triage, landmarkId: S.requests[0].landmarkId })
  expect(s.reports).toHaveLength(3); expect(s.requests[0].reportIds).toContain(s.reports[2].id)
  expect(s.outbox.at(-1)).toMatchObject({ to: s.reports[2].id, lang: 'hi', text: readBack('hi', 4, 'दादी चल नहीं सकती', 'मंदिर के पीछे') })
})
test('correction without number → people unchanged, read-back repeated', () => {
  const s = fold(S, rep('victim', {}, { sender: 'u1', transcript: 'Galat hai' }))
  expect(s.requests).toHaveLength(1); expect(s.requests[0].people).toBe(3)
  expect(s.outbox.at(-1)).toMatchObject({ to: s.reports[2].id, text: "3 लोग, दादी चल नहीं सकती, मंदिर के पीछे। टीम को बता दिया। गलत हो तो 'गलत' बोलिए।" })
})
test('UI correct action → read-back to last sender', () => {
  const s = reduce(S, { type: 'correct', requestId: id, people: 5, lang: 'hi' })
  expect(s.requests[0].people).toBe(5); expect(s.outbox.at(-1)!.to).toBe(S.requests[0].senders[1].reportId)
})
test('correction from unknown sender → normal ingestion', () => {
  const s = fold(S, rep('victim', { people: 2, landmark: 'school' }, { sender: 'u9', transcript: 'galat, do log school' }))
  expect(s.requests).toHaveLength(2)
})
test('deceased 1 → not BLACK until confirmDeath', () => {
  const s0 = fold(initialState(), rep('victim', { people: 2, deceased: 1, triage: 'RED', landmark: 'school' }))
  expect(s0.requests[0].triage).not.toBe('BLACK')
  expect(reduce(s0, { type: 'confirmDeath', requestId: s0.requests[0].id }).requests[0].triage).toBe('BLACK')
})
test('lifecycle actions do not mutate input', () => {
  const s0 = pending(), snap = structuredClone(s0)
  for (const type of ['relay', 'confirmRescue', 'confirmDeath'] as const) reduce(s0, { type, requestId: id })
  reduce(s0, { type: 'correct', requestId: id, people: 5, lang: 'hi' })
  fold(s0, rep('victim', {}, { sender: 'u1', transcript: 'galat, paanch' }), rep('radio', { status: 'rescued', landmark: 'mandir', people: 2 }))
  expect(s0).toEqual(snap)
})
const rescuedAt = (s0: State, n: number) => {
  const rid = s0.requests[0].id
  return reduce(fold(reduce(s0, { type: 'relay', requestId: rid }), rep('radio', { status: 'rescued', landmark: 'mandir', people: n }, { sender: 'Bravo' })), { type: 'confirmRescue', requestId: rid })
}
test('empty radio after rescue → no contradiction', () => {
  const s = fold(rescuedAt(fold(initialState(), rep('victim', { people: 3, landmark: 'mandir' })), 3), rep('radio', { landmark: 'mandir', empty: true, people: 0 }))
  expect(s.alerts.filter(a => a.kind === 'contradiction')).toHaveLength(0)
})
test('forward of pre-correction count after rescue → rescued(), no new request', () => {
  const s0 = rescuedAt(fold(initialState(), rep('victim', { people: 3, landmark: 'mandir' }), rep('victim', { people: 4 }, { transcript: 'Galat, chaar log hain' })), 4)
  const u3 = rep('victim', { people: 3, landmark: 'mandir' }, { sender: 'u3' })
  const s = fold(s0, u3)
  expect(s.requests).toHaveLength(1)
  expect(s.outbox.at(-1)).toMatchObject({ to: u3.id, text: rescued('hi') })
})
test('Malayalam correction → ml read-back with the ml sender\'s own landmark', () => {
  const s = fold(S, rep('victim', { people: 4, language: 'ml' }, { sender: 'u2', transcript: 'thettu, naalu peru' }))
  expect(s.requests[0].people).toBe(4)
  expect(s.outbox.at(-1)).toEqual({ to: s.reports[2].id, lang: 'ml', text: readBack('ml', 4, null, 'അമ്പലം പിന്നിൽ') })
  expect(s.outbox.at(-1)!.text).not.toMatch(/[A-Za-z]/)
})
test('UI correct action → read-back in the target sender\'s language', () => {
  const s = reduce(S, { type: 'correct', requestId: id, people: 5, lang: 'hi' })
  expect(s.outbox.at(-1)).toEqual({ to: S.requests[0].senders[1].reportId, lang: 'ml', text: readBack('ml', 5, null, 'അമ്പലം പിന്നിൽ') })
})
test('correction after rescue does not rewrite the GREEN record', () => {
  const s0 = rescuedAt(fold(initialState(), rep('victim', { people: 3, landmark: 'mandir' })), 3)
  const s = fold(s0, rep('victim', { people: 4, landmark: 'mandir' }, { transcript: 'Galat, chaar log hain' }))
  expect(s.requests[0]).toMatchObject({ people: 3, status: 'rescued' }); expect(s.requests).toHaveLength(2)
})
test('confirmRescue notifies each sender once', () => {
  const s0 = fold(initialState(), rep('victim', { people: 3, landmark: 'mandir' }), rep('victim', { people: 3, landmark: 'mandir' }), rep('victim', { people: 3, landmark: 'mandir' }, { sender: 'u2' }))
  const s = rescuedAt(s0, 3)
  expect(s.notified).toBe(2); expect(s.outbox.filter(o => o.text === rescued('hi'))).toHaveLength(2)
})
test('after-rescue repeat from an already-notified sender → not notified again', () => {
  const s0 = rescuedAt(fold(initialState(), rep('victim', { people: 3, landmark: 'mandir' })), 3)
  const s = fold(s0, rep('victim', { people: 3, landmark: 'mandir' }))
  expect(s.notified).toBe(1); expect(s.outbox.filter(o => o.text === rescued('hi'))).toHaveLength(1)
})
test('rescued radio on an unrelayed request sets its team', () => {
  const s = fold(S, rep('radio', { status: 'rescued', landmark: 'mandir', people: 3, team: 'Charlie' }, { sender: 'Charlie' }))
  expect(s.requests[0]).toMatchObject({ status: 'rescue_pending', team: 'Charlie' })
})
test('second same-count rescued radio → still rescue_pending', () => {
  const s = fold(pending(), rep('radio', { status: 'rescued', landmark: 'mandir', people: 3 }, { sender: 'Bravo' }))
  expect(s.requests).toHaveLength(1); expect(s.requests[0].status).toBe('rescue_pending')
})
test('different-count rescued radio on rescue_pending → count_mismatch, still rescue_pending', () => {
  const s = fold(pending(), rep('radio', { status: 'rescued', landmark: 'mandir', people: 2 }, { sender: 'Bravo' }))
  expect(s.requests).toHaveLength(1); expect(s.requests[0].status).toBe('rescue_pending')
  expect(s.alerts.filter(a => a.kind === 'count_mismatch')).toHaveLength(1)
})

test('a low-confidence "galat" from the same caller still corrects their request', () => {
  const s0 = initialState([], 1_800_000_000_000)
  const first = rep('victim', { language: 'hi', people: 2, landmark: 'मंदिर', relation: 'near', triage: 'YELLOW', confidence: 0.9 }, { sender: 'v9', transcript: 'मंदिर के पास 2 लोग फंसे हैं', at: 1_800_000_000_000 })
  const s1 = reduce(s0, { type: 'report', report: first })
  const fix = rep('victim', { language: 'hi', people: 4, landmark: null, triage: 'GREY', confidence: 0.3 }, { sender: 'v9', transcript: 'गलत, 4 लोग हैं।', at: 1_800_000_000_000 })
  const s2 = reduce(s1, { type: 'report', report: fix })
  expect(s2.requests).toHaveLength(1)
  expect(s2.requests[0].people).toBe(4)
  expect(s2.outbox.at(-1)?.text).toContain('4 लोग')
})
