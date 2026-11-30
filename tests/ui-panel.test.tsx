import { expect, test } from 'vitest'
import { renderToString } from 'react-dom/server'
import seed from '../demo/seed.json'
import script from '../demo/script.json'
import { runScript } from '../src/lib/demo'
import type { SeedRequest, State, Step } from '../src/lib/types'
import { Card } from '../src/ui/Card'
import { RightPanel } from '../src/ui/RightPanel'
import { rep } from './helpers'

const NOW = 1_800_000_000_000
const S = runScript(script as Step[], seed as SeedRequest[], NOW)
const noop = () => {}
const html = (s: State) => renderToString(<RightPanel state={s} dispatch={noop} />)

test('rescued temple card sorts after every open card', () => {
  const h = html(S)
  const last = h.lastIndexOf('data-status="open"')
  const temple = S.requests.find(r => r.landmarkId === 'temple' && r.status === 'rescued')
  expect(temple).toBeTruthy()
  expect(h.indexOf('card compact')).toBeGreaterThan(last)
})

test('temple card with unconfirmed match comes before quiet rescued cards', () => {
  const s = runScript((script as Step[]).slice(0, 10), seed as SeedRequest[], NOW)
  const t = s.requests.find(r => r.landmarkId === 'temple' && s.matches.some(m => !m.confirmed && r.reportIds.includes(m.reportId)))!
  const card = renderToString(<Card request={t} state={s} dispatch={noop} />)
  expect(card).toContain('Confirm match')
  expect(card).toContain('Possible match')
  const h = html(s)
  const rescued = h.indexOf('card compact')
  if (rescued > -1) expect(h.indexOf('Possible match')).toBeLessThan(rescued)
})

test('triage copy, never raw status', () => {
  const h = html(S)
  expect(h).toContain('Life at risk')
  expect(h).toContain('Unverified')
  expect(h).not.toContain('rescue_pending')
})

test('earlier reports are collapsed and counted', () => {
  const rs = [1, 2, 3].map(i => rep('victim', {}, { sender: `s${i}`, at: i }))
  const s: State = { ...S, reports: rs, requests: [{ ...S.requests[0], reportIds: rs.map(r => r.id) }] }
  expect(html(s)).toContain('2 earlier reports')
})

test('stats are zero padded', () => {
  const h = html(S)
  expect(h).toContain('Open incidents')
  const open = S.requests.filter(r => r.status !== 'rescued').length
  expect(h).toContain(`>${String(open).padStart(2, '0')}<`)
})
