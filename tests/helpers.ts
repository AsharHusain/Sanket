import type { Channel, Extraction, Report } from '../src/lib/types.ts'

export function rep(channel: Channel, x: Partial<Extraction>, o: { transcript?: string; sender?: string; at?: number } = {}): Report {
  return {
    id: crypto.randomUUID(), channel, sender: o.sender ?? 'u1', at: o.at ?? 0, audioUrl: 'blob:test', transcript: o.transcript ?? 'x',
    x: {
      language: 'hi', people: null, triage: 'YELLOW', vulnerability: [], vulnerability_note: null, hazard: null, need: null,
      landmark: null, relation: null, sector: null, status: 'open', confidence: 0.9, english: '', team: null, deceased: 0,
      empty: false, person: null, destination: null, ...x,
    },
  }
}
