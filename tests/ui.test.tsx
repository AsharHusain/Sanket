import { isValidElement, type ReactElement, type ReactNode } from 'react'
import { expect, test, vi } from 'vitest'
import { renderToString } from 'react-dom/server'
import seed from '../demo/seed.json'
import script from '../demo/script.json'
import { runScript } from '../src/lib/demo'
import type { SeedRequest, State, Step } from '../src/lib/types'
import { clock, LANG_NAME, mergeBadge, STATUS_LABEL, TRIAGE_COLOUR } from '../src/ui/labels'
import { MapView } from '../src/ui/MapView'
import { RightPanel } from '../src/ui/RightPanel'
import { TopBar } from '../src/ui/TopBar'
import { Card } from '../src/ui/Card'
import { fetchClip } from '../src/ui/useDemo'
import { rep } from './helpers'

vi.mock('react-leaflet', () => {
  const passthrough =
    (name: string) =>
    (props: { pathOptions?: { className?: string }; children?: ReactNode }) => (
      <div data-rl={name} data-class={props.pathOptions?.className ?? ''}>
        {props.children}
      </div>
    )
  return {
    MapContainer: passthrough('MapContainer'),
    TileLayer: passthrough('TileLayer'),
    Polygon: passthrough('Polygon'),
    Circle: passthrough('Circle'),
    CircleMarker: passthrough('CircleMarker'),
    Tooltip: passthrough('Tooltip'),
    Marker: passthrough('Marker'),
    Polyline: passthrough('Polyline'),
    useMap: () => ({ panBy: () => {}, fitBounds: () => {} }),
  }
})

// Leaflet touches `window` on import; the node env has none.
vi.mock('leaflet', () => ({ default: { divIcon: (o: object) => o } }))

const NOW = 1_800_000_000_000
const S = runScript(script as Step[], seed as SeedRequest[], NOW)

test('merge badge', () => {
  const twoReports = runScript((script as Step[]).slice(0, 2), seed as SeedRequest[], NOW)
  const templeTwo = twoReports.requests.find(r => r.landmarkId === 'temple' && r.reportIds.length >= 2)!
  expect(mergeBadge(templeTwo, twoReports.reports)).toBe('2 reports, Hindi + Malayalam')

  const templeFinal = S.requests.find(r => r.landmarkId === 'temple' && r.reportIds.length >= 2)!
  expect(mergeBadge(templeFinal, S.reports)).toBe('3 reports, Hindi + Malayalam')
})

test('single report → no badge', () => {
  expect(mergeBadge({ ...S.requests[0], reportIds: ['a'] }, S.reports)).toBeNull()
})

test('triage colours and language names', () => {
  expect(TRIAGE_COLOUR).toEqual({
    RED: '#ff3b4a',
    YELLOW: '#f5c518',
    GREEN: '#2bd47d',
    BLACK: '#e8eef0',
    GREY: '#9aa7ad',
  })
  expect(STATUS_LABEL).toEqual({ open: 'Open', assigned: 'Team assigned', rescue_pending: 'Rescue pending', rescued: 'Rescued' })
  expect(clock(new Date(2026, 10, 30, 19, 42, 7).getTime())).toBe('19:42:07')
  expect(LANG_NAME).toEqual({
    hi: 'Hindi',
    ml: 'Malayalam',
    bn: 'Bengali',
    en: 'English',
  })
})

test('panel shows counter', () => {
  expect(renderToString(<RightPanel state={S} dispatch={() => {}} />)).toContain('Callers told safe')
  expect(renderToString(<RightPanel state={S} dispatch={() => {}} />)).toContain('>02<')
})

test('rescue_pending card shows Confirm rescue', () => {
  const pending = runScript((script as Step[]).slice(0, 4), seed as SeedRequest[], NOW)
  const html = renderToString(<RightPanel state={pending} dispatch={() => {}} />)
  expect(html).toContain('Confirm rescue')
})

test('contradiction shown on a school card', () => {
  expect(renderToString(<RightPanel state={S} dispatch={() => {}} />)).toContain('Contradiction')
})

test('top bar labels', () => {
  const html = renderToString(<TopBar onMic={() => {}} onDemo={() => {}} />)
  for (const label of ['Victim SOS', 'Rescue radio', 'Family search', 'Ask Sanket', 'Play demo']) {
    expect(html).toContain(label)
  }
})

test('card button rules and match/alert rendering', () => {
  const beforeMatch = runScript((script as Step[]).slice(0, 10), seed as SeedRequest[], NOW)
  const templeMatchReq = beforeMatch.requests.find(
    r => r.landmarkId === 'temple' && beforeMatch.matches.some(m => !m.confirmed && r.reportIds.includes(m.reportId)),
  )!
  const matchHtml = renderToString(<Card request={templeMatchReq} state={beforeMatch} dispatch={() => {}} />)
  expect(matchHtml).toContain('Confirm match')

  const greyReq = S.requests.find(r => r.triage === 'GREY')!
  const greyHtml = renderToString(<Card request={greyReq} state={S} dispatch={() => {}} />)
  expect(greyHtml).not.toContain('Relay')
  expect(greyHtml).not.toContain('Confirm rescue')
  expect(greyHtml).not.toContain('Confirm death')

  const deathState: State = {
    ...S,
    requests: [{ ...S.requests[0], deceased: 1, triage: 'RED', status: 'open' }],
  }
  const deathHtml = renderToString(<Card request={deathState.requests[0]} state={deathState} dispatch={() => {}} />)
  expect(deathHtml).toContain('Confirm death')
  expect(deathHtml).toContain('Relay')

  const blackState: State = {
    ...S,
    requests: [{ ...S.requests[0], deceased: 1, triage: 'BLACK', status: 'open' }],
  }
  const blackHtml = renderToString(<Card request={blackState.requests[0]} state={blackState} dispatch={() => {}} />)
  expect(blackHtml).not.toContain('Confirm death')
})

test('transcript feed is newest first', () => {
  const html = renderToString(<RightPanel state={S} dispatch={() => {}} />)
  const feedHtml = html.slice(html.indexOf('Intercept log'))
  const askIdx = feedHtml.indexOf('Sector 3 mein kitne log abhi bhi phase hain?')
  const firstIdx = feedHtml.indexOf('Paani seedhi tak aa gaya')
  expect(askIdx).toBeGreaterThan(-1)
  expect(firstIdx).toBeGreaterThan(-1)
  expect(askIdx).toBeLessThan(firstIdx)
})

test('map view remounts flashing sector polygon with sector-flash class', () => {
  const html = renderToString(<MapView state={S} />)
  expect(html).toContain('data-rl="Polygon" data-class="sector-flash"')

  const getPolygonKeys = (state: State) => {
    const root = MapView({ state })
    const mapEl = (root.props as { children: ReactNode }).children
    const raw = isValidElement<{ children?: ReactNode }>(mapEl) ? mapEl.props.children : []
    const mapChildren = (Array.isArray(raw) ? raw : [raw]).flat(2)
    return mapChildren
      .filter((el): el is ReactElement<{ pathOptions?: { className?: string } }> =>
        isValidElement(el) && typeof el.key === 'string' && /^[1-4]-(true|false)$/.test(el.key),
      )
      .map(el => ({ key: el.key, className: el.props.pathOptions?.className ?? '' }))
  }

  expect(getPolygonKeys({ ...S, flashSector: null })).toEqual([
    { key: '1-false', className: '' },
    { key: '2-false', className: '' },
    { key: '3-false', className: '' },
    { key: '4-false', className: '' },
  ])

  expect(getPolygonKeys(S)).toEqual([
    { key: '1-false', className: '' },
    { key: '2-false', className: '' },
    { key: '3-true', className: 'sector-flash' },
    { key: '4-false', className: '' },
  ])
})

test('language null displays Unknown in Card, RightPanel, and mergeBadge', () => {
  const rNull = rep('victim', { language: null, triage: 'GREY', confidence: 0 }, { transcript: '(silent — callback)' })
  const rHi = rep('victim', { language: 'hi' }, { transcript: 'madad chahiye' })
  const rNullTwo = rep('victim', { language: null, triage: 'GREY', confidence: 0 }, { transcript: '(unintelligible)' })

  const reqOnlyNull = { ...S.requests[0], triage: 'GREY' as const, reportIds: [rNull.id, rNullTwo.id] }
  const reqMixed = { ...S.requests[0], reportIds: [rHi.id, rNull.id] }
  expect(mergeBadge(reqOnlyNull, [rNull, rNullTwo])).toBe('2 reports, Unknown')
  expect(mergeBadge(reqMixed, [rHi, rNull])).toBe('2 reports, Hindi')

  const nullState: State = {
    ...S,
    reports: [rNull],
    requests: [{ ...S.requests[0], triage: 'GREY', reportIds: [rNull.id] }],
  }
  const cardHtml = renderToString(<Card request={nullState.requests[0]} state={nullState} dispatch={() => {}} />)
  expect(cardHtml).toContain('Unknown')
  expect(cardHtml).not.toContain('Hindi')

  const panelHtml = renderToString(<RightPanel state={nullState} dispatch={() => {}} />)
  expect(panelHtml).toContain('Unknown')
  expect(panelHtml).not.toContain('Hindi')
})

test('fetchClip rejects 200 text/html SPA fallback responses and accepts audio', async () => {
  const origFetch = globalThis.fetch
  try {
    globalThis.fetch = vi.fn(async (url: string | URL | Request) => {
      if (String(url).includes('missing')) {
        return new Response('<html></html>', { status: 200, headers: { 'content-type': 'text/html; charset=utf-8' } })
      }
      return new Response(new Uint8Array([1, 2, 3]), { status: 200, headers: { 'content-type': 'audio/wav' } })
    }) as typeof fetch

    const htmlRes = await fetchClip('/demo/clips/missing.wav')
    expect(htmlRes.hasClip).toBe(false)
    expect(htmlRes.blob.size).toBe(0)

    const wavRes = await fetchClip('/demo/clips/01-victim.wav')
    expect(wavRes.hasClip).toBe(true)
    expect(wavRes.blob.size).toBe(3)
  } finally {
    globalThis.fetch = origFetch
  }
})
