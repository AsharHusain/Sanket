import landmarks from '../../data/landmarks.json'
import type { Alert, Lang, Landmark, Report, Request, SectorId, Triage } from '../lib/types'

export const TRIAGE_COLOUR: Record<Triage, string> = {
  RED: '#d32f2f',
  YELLOW: '#f9a825',
  GREEN: '#2e7d32',
  BLACK: '#212121',
  GREY: '#9e9e9e',
}

export const LANG_NAME: Record<Lang, string> = {
  hi: 'Hindi',
  ml: 'Malayalam',
  bn: 'Bengali',
  en: 'English',
}

export const ALERT_LABEL: Record<Alert['kind'], string> = {
  contradiction: 'Contradiction',
  possible_duplicate: 'Possible duplicate',
  count_mismatch: 'Count mismatch',
}

const LANDMARKS = landmarks as Landmark[]

/**
 * Returns a human-readable location label for a request's landmark or sector.
 */
export function landmarkLabel(landmarkId: string | null, sector: SectorId | null): string {
  const lm = landmarkId ? LANDMARKS.find(l => l.id === landmarkId) : undefined
  if (lm) return lm.names.en
  if (sector !== null) return `Sector ${sector}`
  return 'Unknown location'
}

/**
 * Formats a merge badge string when multiple reports are merged into a single request.
 */
export function mergeBadge(r: Request, reports: Report[]): string | null {
  if (r.reportIds.length <= 1) return null
  const seen = new Set<string>()
  const langNames: string[] = []
  for (const id of r.reportIds) {
    const rep = reports.find(x => x.id === id)
    if (!rep?.x.language) continue
    const name = LANG_NAME[rep.x.language]
    if (!seen.has(name)) {
      seen.add(name)
      langNames.push(name)
    }
  }
  const langText = langNames.length ? langNames.join(' + ') : 'Unknown'
  return `${r.reportIds.length} reports, ${langText}`
}
