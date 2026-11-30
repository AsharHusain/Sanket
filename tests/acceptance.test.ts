import { expect, test } from 'vitest'
import seed from '../demo/seed.json'
import script from '../demo/script.json'
import { runScript } from '../src/lib/demo'
import { wordCount } from '../src/lib/replies'
import type { SeedRequest, Step } from '../src/lib/types'

const NOW = 1_800_000_000_000
const s = runScript(script as Step[], seed as SeedRequest[], NOW)
const temple = s.requests.filter(r => r.landmarkId === 'temple' && r.reportIds.length >= 2)

test('one merged bilingual pin', () => {
  expect(temple).toHaveLength(1)
  expect(temple[0].senders.map(x => x.lang)).toEqual(['hi', 'ml'])
})

test('assigned then rescued with two voice replies', () => {
  expect(temple[0]).toMatchObject({ status: 'rescued', triage: 'GREEN', team: 'Bravo' })
  expect(s.notified).toBe(2)
})

test('one GREY card', () => expect(s.requests.filter(r => r.triage === 'GREY')).toHaveLength(1))
test('one contradiction alert', () => expect(s.alerts.filter(a => a.kind === 'contradiction')).toHaveLength(1))
test('no spurious alerts', () => expect(s.alerts.filter(a => a.kind !== 'contradiction')).toHaveLength(0))
test('one family match, confirmed by tap', () => expect(s.matches.filter(m => m.confirmed)).toHaveLength(1))
test('relay brief was spoken to Bravo', () =>
  expect(s.spoken.some(x => x.to === 'Bravo' && x.text.startsWith('Bravo, मंदिर के पीछे 3 लोग'))).toBe(true))
test('correct spoken answer', () =>
  expect(s.spoken.at(-1)!.text).toBe('सेक्टर 3 में 5 लोग, 2 क्रिटिकल, सबसे पुरानी रिक्वेस्ट 22 मिनट की।'))
test('every spoken reply < 20 words', () => s.spoken.forEach(x => expect(wordCount(x.text)).toBeLessThan(20)))

const familyId = s.reports.find(r => r.channel === 'family')!.id
const fm = s.matches.filter(m => m.familyReportId === familyId)
test('family search returns 3 candidates, best first', () => {
  expect(fm).toHaveLength(3)
  expect(fm.map(m => m.score)).toEqual([...fm.map(m => m.score)].sort((a, b) => b - a))
  expect(fm[0].score).toBeGreaterThanOrEqual(3)
  expect(fm[0].reasons.length).toBeGreaterThan(0)
  expect(s.reports.find(r => r.id === fm[0].reportId)!.transcript).toContain('hari saree')
})
test('second temple pin is the separate GREEN rescued 1-person record', () => {
  const t = s.requests.filter(r => r.landmarkId === 'temple')
  expect(t).toHaveLength(2)
  expect(t.filter(r => r.reportIds.length === 1)[0]).toMatchObject({ triage: 'GREEN', status: 'rescued', people: 1 })
})
