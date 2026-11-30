import { matchLandmark, parseCount } from './text.ts'
import type { Match, Report, SectorId, State } from './types.ts'

const ACTIVE_STATUSES = new Set(['open', 'assigned', 'rescue_pending'])
const SECTOR_WORDS = new Set(['sector', 'सेक्टर', 'സെക്ടർ'])

/**
 * Counts active (non-GREY, open/assigned/rescue_pending) requests in a sector.
 */
export function sectorStats(
  s: State,
  sector: SectorId,
  now: number,
): { people: number; critical: number; oldestMin: number } {
  const active = s.requests.filter(
    r => r.sector === sector && r.triage !== 'GREY' && ACTIVE_STATUSES.has(r.status),
  )
  if (active.length === 0) return { people: 0, critical: 0, oldestMin: 0 }

  let people = 0
  let critical = 0
  let oldestAt = active[0].createdAt
  for (const r of active) {
    people += r.people
    if (r.triage === 'RED') critical += r.people
    if (r.createdAt < oldestAt) oldestAt = r.createdAt
  }

  return {
    people,
    critical,
    oldestMin: Math.floor((now - oldestAt) / 60000),
  }
}

/**
 * Extracts a spoken sector number (1–4) following `sector`, `सेक्टर`, or `സെക്ടർ`.
 */
export function parseSector(t: string): SectorId | null {
  const tokens = t
    .toLowerCase()
    .replace(/[\u200c\u200d]/g, '')
    .replace(/[^\p{L}\p{M}\p{N}\s]/gu, ' ')
    .split(/\s+/)
    .filter(Boolean)

  for (let i = 0; i < tokens.length - 1; i++) {
    if (!SECTOR_WORDS.has(tokens[i])) continue
    const n = parseCount(tokens[i + 1])
    if (n !== null && n >= 1 && n <= 4) return n as SectorId
  }
  return null
}

/**
 * Scores candidate reports with `x.person` or `x.destination` against a family inquiry report.
 * Returns up to the top 3 matches with score > 0, sorted descending by score.
 */
export function familyMatches(s: State, fam: Report): Match[] {
  const famLm = matchLandmark(fam.x.landmark)
  const famPerson = fam.x.person
  const matches: Match[] = []

  for (const r of s.reports) {
    if (r.id === fam.id || (!r.x.person && !r.x.destination)) continue

    let score = 0
    const reasons: string[] = []

    if (famPerson && r.x.person) {
      if (famPerson.gender && r.x.person.gender === famPerson.gender) {
        score += 1
        reasons.push(famPerson.gender === 'f' ? 'female' : 'male')
      }
      if (famPerson.age_band && r.x.person.age_band === famPerson.age_band) {
        score += 1
        reasons.push(famPerson.age_band)
      }
      const rClothing = new Set(r.x.person.clothing.map(c => c.trim().toLowerCase()).filter(Boolean))
      const shared: string[] = []
      const seen = new Set<string>()
      for (const raw of famPerson.clothing) {
        const token = raw.trim().toLowerCase()
        if (token && rClothing.has(token) && !seen.has(token)) {
          seen.add(token)
          shared.push(token)
        }
      }
      if (shared.length > 0) {
        score += shared.length
        reasons.push(shared.join(' '))
      }
    }

    if (famLm) {
      const rLm = matchLandmark(r.x.landmark)
      if (rLm && rLm.id === famLm.id) {
        score += 1
        reasons.push(`near ${famLm.names.en}`)
      }
    }

    if (score > 0) {
      matches.push({
        id: crypto.randomUUID(),
        familyReportId: fam.id,
        reportId: r.id,
        score,
        reasons,
        confirmed: false,
      })
    }
  }

  return matches.sort((a, b) => b.score - a.score).slice(0, 3)
}
