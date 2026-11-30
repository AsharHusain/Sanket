import type { Action, SeedRequest, State } from './types.ts'

export function initialState(seed: SeedRequest[] = [], now = Date.now()): State {
  return {
    reports: [], alerts: [], matches: [], outbox: [], spoken: [], notified: 0, lastBySender: {}, flashSector: null,
    requests: seed.map(({ ageMin, ...r }) => ({ ...r, id: crypto.randomUUID(), createdAt: now - ageMin * 60000, reportIds: [], senders: [] })),
  }
}

// stub: tasks 4, 5 and 7 fill in the branches
export function reduce(s: State, _a: Action): State {
  return s
}
