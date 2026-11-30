import sectors from '../../data/sectors.json'
import type { SectorId } from './types.ts'

type Pt = [number, number]

export const VILLAGE_CENTRE: Pt = [9.3180, 76.6110]

export function pointInPolygon(pt: Pt, poly: Pt[]): boolean {
  const [x, y] = pt
  let inside = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j]
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside
  }
  return inside
}

export function haversineM(a: Pt, b: Pt): number {
  const r = (d: number) => (d * Math.PI) / 180
  const h = Math.sin(r(b[0] - a[0]) / 2) ** 2 + Math.cos(r(a[0])) * Math.cos(r(b[0])) * Math.sin(r(b[1] - a[1]) / 2) ** 2
  return 2 * 6371000 * Math.asin(Math.sqrt(h))
}

export const SECTORS = sectors as { id: SectorId; polygon: Pt[] }[]

export function sectorOf(lat: number, lng: number): SectorId | null {
  return SECTORS.find(s => pointInPolygon([lat, lng], s.polygon))?.id ?? null
}

export function sectorCentre(id: SectorId): Pt {
  const p = SECTORS.find(s => s.id === id)!.polygon
  return [p.reduce((a, v) => a + v[0], 0) / p.length, p.reduce((a, v) => a + v[1], 0) / p.length]
}
