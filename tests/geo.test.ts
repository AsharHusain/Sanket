import { expect, test } from 'vitest'
import landmarks from '../data/landmarks.json'
import teams from '../data/teams.json'
import { SECTORS, haversineM, sectorCentre, sectorOf } from '../src/lib/geo.ts'
import { initialState } from '../src/lib/store.ts'
import { rep } from './helpers.ts'

test('temple is in sector 1', () => { const t = landmarks.find(l => l.id === 'temple')!; expect(sectorOf(t.lat, t.lng)).toBe(1) })
test('every landmark sits in its declared sector', () => landmarks.forEach(l => expect(sectorOf(l.lat, l.lng)).toBe(l.sector)))
test('15 landmarks, unique ids', () => { expect(landmarks).toHaveLength(15); expect(new Set(landmarks.map(l => l.id)).size).toBe(15) })
test('haversine ~111 km per degree lat', () => expect(haversineM([0,0],[1,0])).toBeCloseTo(111195, -2))
test('outside village → null', () => expect(sectorOf(0, 0)).toBeNull())
test('sector centre lies in its sector', () => ([1,2,3,4] as const).forEach(id => expect(sectorOf(...sectorCentre(id))).toBe(id)))
test('seed → request aged by ageMin', () => { const s = initialState([{ landmarkId: 'bridge', sector: 3, lat: 0, lng: 0, ringM: 50, people: 2, triage: 'RED', vulnerability: [], deceased: 0, status: 'open', team: null, ageMin: 22 }], 1_000_000_000); expect(s.requests[0]).toMatchObject({ people: 2, createdAt: 1_000_000_000 - 22 * 60000, reportIds: [], senders: [] }); expect(s.outbox).toEqual([]) })
test('rep() fills defaults', () => expect(rep('victim', { people: 3 })).toMatchObject({ channel: 'victim', sender: 'u1', x: { people: 3, triage: 'YELLOW', confidence: 0.9 } }))
test('team nearest the temple is Bravo, within 300 m', () => {
  const t = landmarks.find(l => l.id === 'temple')!
  const [d, name] = teams.map(m => [haversineM([t.lat, t.lng], [m.lat, m.lng]), m.callSign] as const).sort((a, b) => a[0] - b[0])[0]
  expect(name).toBe('Bravo'); expect(d).toBeLessThanOrEqual(300)
})
test('SECTORS exported', () => expect(SECTORS.map(s => s.id)).toEqual([1, 2, 3, 4]))
