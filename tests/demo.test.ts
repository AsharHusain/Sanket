import { expect, test } from 'vitest'
import seed from '../demo/seed.json'
import script from '../demo/script.json'
import { runScript } from '../src/lib/demo'
import type { SeedRequest, Step } from '../src/lib/types'

test('unresolved action is skipped, later steps still run', () => {
  const clip = (script as Step[]).find(s => 'clip' in s)!
  const base = runScript([], seed as SeedRequest[], 1)
  const s = runScript([{ action: 'relay', landmark: 'nowhere' }, clip], seed as SeedRequest[], 1)
  expect(s.requests).toHaveLength(base.requests.length + 1)
})
