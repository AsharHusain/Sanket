import { initialState, reduce } from './store.ts'
import { matchLandmark } from './text.ts'
import type { Action, SeedRequest, State, Step } from './types.ts'

/**
 * Resolves a scripted UI action step targeting a landmark into a concrete store Action.
 */
export function resolveAction(s: State, step: Extract<Step, { action: string }>): Action {
  if (step.action === 'relay' || step.action === 'confirmRescue') {
    const candidates = s.requests.filter(r => r.triage !== 'GREY' && r.landmarkId === step.landmark)
    const preferred = step.action === 'relay'
      ? candidates.find(r => r.status === 'open' || r.status === 'assigned')
      : candidates.find(r => r.status === 'rescue_pending')
    const req = preferred ?? candidates[0]
    if (!req) throw new Error(`No ${step.action} target found for landmark "${step.landmark}"`)
    return { type: step.action, requestId: req.id }
  }

  const match = s.matches
    .filter(m => !m.confirmed)
    .filter(m => {
      const rep = s.reports.find(r => r.id === m.reportId)
      return matchLandmark(rep?.x.landmark ?? null)?.id === step.landmark
    })
    .sort((a, b) => b.score - a.score)[0]
  if (!match) throw new Error(`No unconfirmed match found for landmark "${step.landmark}"`)
  return { type: 'confirmMatch', matchId: match.id }
}

/**
 * Folds a demo script over an initial seeded state, draining the outbox after each step.
 */
export function runScript(steps: Step[], seed: SeedRequest[] = [], now = Date.now()): State {
  let s = initialState(seed, now)
  for (const step of steps) {
    const action: Action = 'clip' in step
      ? {
          type: 'report',
          report: {
            id: crypto.randomUUID(),
            channel: step.channel,
            sender: step.sender,
            at: now,
            audioUrl: null,
            transcript: step.fixture.transcript,
            x: step.fixture.x,
          },
        }
      : resolveAction(s, step)
    s = reduce(s, action)
    s = reduce(s, { type: 'drainOutbox' })
  }
  return s
}
