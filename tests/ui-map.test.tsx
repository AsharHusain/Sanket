import type { ReactNode } from 'react'
import { expect, test, vi } from 'vitest'
import { renderToString } from 'react-dom/server'
import seed from '../demo/seed.json'
import script from '../demo/script.json'
import { runScript } from '../src/lib/demo'
import type { SeedRequest, State, Step } from '../src/lib/types'
import { headline } from '../src/ui/headline'
import { MapOverlays } from '../src/ui/MapOverlays'
import { spreadPins } from '../src/ui/pins'
import { rep } from './helpers'

vi.mock('react-leaflet', () => {
  const passthrough = (name: string) => (props: { children?: ReactNode }) => <div data-rl={name}>{props.children}</div>
  return { MapContainer: passthrough('MapContainer'), TileLayer: passthrough('TileLayer'), Polygon: passthrough('Polygon'),
    Circle: passthrough('Circle'), Marker: passthrough('Marker'), Polyline: passthrough('Polyline'), Tooltip: passthrough('Tooltip'),
    useMap: () => ({ panBy: () => {}, fitBounds: () => {} }) }
})

const NOW = 1_800_000_000_000
const run = (n?: number) => runScript((script as Step[]).slice(0, n), seed as SeedRequest[], NOW)
const S = run()

test('spreadPins separates duplicates and keeps singles', () => {
  const base = S.requests[0]
  const a = { ...base, id: 'a', lat: 1, lng: 2 }
  const b = { ...base, id: 'b', lat: 1, lng: 2 }
  const c = { ...base, id: 'c', lat: 3, lng: 4 }
  const m = spreadPins([a, b, c])
  expect(m.get('a')).toEqual([1, 2])
  expect(m.get('c')).toEqual([3, 4])
  const [lat, lng] = m.get('b')!
  expect(Math.hypot(lat - 1, lng - 2)).toBeCloseTo(0.0036, 6)
  const pos = [...spreadPins(S.requests).values()].map(p => p.join())
  expect(new Set(pos).size).toBe(S.requests.length)
})

test('headline cases', () => {
  const h2 = headline(run(2))
  expect(h2.title).toBe('Incident merged // temple // Sector 1')
  expect(h2.tone).toBe('red')
  expect(headline({ ...S, reports: [] }).title).toBe('Standing by')
  expect(headline(S).title).toMatch(/^Query/)
  const fam = headline(run(10))
  expect(fam.title).toMatch(/^Family search/)
  expect(fam.title).toContain('3 possible matches')
})

test('MapOverlays render', () => {
  const html = renderToString(<MapOverlays state={S} />)
  expect(html).toContain('lang="hi"')
  expect(html).toContain(S.spoken.at(-1)!.text.replace(/&/g, '&amp;').replace(/'/g, '&#x27;'))
  expect(html).toContain('aria-live="polite"')
  expect(renderToString(<MapOverlays state={{ ...S, reports: [], spoken: [] }} />)).toContain('Standing by')
  const r = rep('victim', { language: null, triage: 'GREY' })
  expect(renderToString(<MapOverlays state={{ ...S, reports: [r], requests: [], spoken: [] }} />)).toContain('Unknown')
})
