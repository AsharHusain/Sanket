import landmarks from '../../data/landmarks.json'
import type { Alert, Lang, Landmark, Report, Request, SectorId, Triage } from '../lib/types'

/** HUD colours on the dark map; BLACK (deceased) renders as dashed white. */
export const TRIAGE_COLOUR: Record<Triage, string> = {
  RED: '#ff3b4a',
  YELLOW: '#f5c518',
  GREEN: '#2bd47d',
  BLACK: '#e8eef0',
  GREY: '#9aa7ad',
}

export const TRIAGE_LABEL: Record<Triage, string> = {
  RED: 'Life at risk',
  YELLOW: 'Trapped, stable',
  GREEN: 'Safe or rescued',
  BLACK: 'Deceased',
  GREY: 'Unverified',
}

export const STATUS_LABEL: Record<Request['status'], string> = {
  open: 'Open',
  assigned: 'Team assigned',
  rescue_pending: 'Rescue pending',
  rescued: 'Rescued',
}

export const LANG_CODE: Record<Lang, string> = { hi: 'HI', ml: 'ML', bn: 'BN', en: 'EN' }

/** 24h wall clock for HUD readouts, e.g. 19:42:07. */
export function clock(ms: number): string {
  return new Date(ms).toTimeString().slice(0, 8)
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
