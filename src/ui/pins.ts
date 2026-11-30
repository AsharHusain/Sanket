import type { Request } from '../lib/types'

/** Spread radius in degrees (about 34px at zoom 15). */
const R = 0.0015

/**
 * Pin positions by request id. Requests sharing exact coordinates with an earlier one
 * are placed on a circle of radius R around it; singles and the first of a group stay put.
 */
export function spreadPins(requests: Request[]): Map<string, [number, number]> {
  const groups = new Map<string, Request[]>()
  for (const r of requests) {
    const k = `${r.lat},${r.lng}`
    groups.set(k, [...(groups.get(k) ?? []), r])
  }
  const out = new Map<string, [number, number]>()
  for (const [first, ...dupes] of groups.values()) {
    out.set(first.id, [first.lat, first.lng])
    dupes.forEach((r, i) => {
      const a = ((i + 1) * 2 * Math.PI) / dupes.length
      out.set(r.id, [r.lat + R * Math.sin(a), r.lng + R * Math.cos(a)])
    })
  }
  return new Map(requests.map(r => [r.id, out.get(r.id)!]))
}
