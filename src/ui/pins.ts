import type { Request } from '../lib/types'

/** Vertical gap in degrees between stacked duplicates (about one 80px bracket box at the fitted zoom). */
const R = 0.0036

/**
 * Pin positions by request id. Requests sharing exact coordinates with an earlier one
 * are stacked due south of it, R apart, so their side tags never collide; singles and the first stay put.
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
    dupes.forEach((r, i) => out.set(r.id, [r.lat - (i + 1) * R, r.lng]))
  }
  return new Map(requests.map(r => [r.id, out.get(r.id)!]))
}
