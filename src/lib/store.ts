import type { Action, Alert, Report, Request, SeedRequest, Spoken, State } from './types.ts'
import { sectorCentre, sectorOf, VILLAGE_CENTRE } from './geo.ts'
import { matchLandmark } from './text.ts'
import { askLandmark, askLanguage, readBack, rescued } from './replies.ts'

export function initialState(seed: SeedRequest[] = [], now = Date.now()): State {
  return {
    reports: [], alerts: [], matches: [], outbox: [], spoken: [], notified: 0, lastBySender: {}, flashSector: null,
    requests: seed.map(({ ageMin, ...r }) => ({ ...r, id: crypto.randomUUID(), createdAt: now - ageMin * 60000, reportIds: [], senders: [] })),
  }
}

const isGrey = (r: Report) => r.x.confidence < 0.6 || !r.transcript.trim() || r.x.triage === 'GREY'
const lmId = (r: Report) => matchLandmark(r.x.landmark)?.id ?? null

function ingest(s: State, report: Report): State {
  const x = report.x, lang = x.language ?? 'hi', victim = report.channel === 'victim'
  const st: State = { ...s, reports: [...s.reports, report], requests: [...s.requests], alerts: [...s.alerts], outbox: [...s.outbox], lastBySender: { ...s.lastBySender } }
  const say = (text: string, l = lang) => st.outbox.push({ to: report.id, lang: l, text } as Spoken)
  const grey = isGrey(report)
  if (!grey && report.channel === 'radio' && x.status === 'rescued') return st // Task 5
  const lm = matchLandmark(x.landmark), landmarkId = lm?.id ?? null
  const place = lm ? { lat: lm.lat, lng: lm.lng, ringM: 50 as const, sector: sectorOf(lm.lat, lm.lng) ?? lm.sector }
    : x.sector ? { lat: sectorCentre(x.sector)[0], lng: sectorCentre(x.sector)[1], ringM: 300 as const, sector: x.sector }
    : { lat: VILLAGE_CENTRE[0], lng: VILLAGE_CENTRE[1], ringM: 600 as const, sector: null }
  const sender = { reportId: report.id, lang }

  if (grey) {
    st.requests.push({ id: crypto.randomUUID(), reportIds: [report.id], senders: victim ? [sender] : [], landmarkId, ...place, people: x.people ?? 0,
      triage: 'GREY', vulnerability: x.vulnerability, deceased: x.deceased, status: 'open', team: null, createdAt: report.at })
    return st
  }
  const people = x.people ?? 0
  const attach = (i: number) => {
    const r = st.requests[i]
    st.requests[i] = { ...r, reportIds: [...r.reportIds, report.id], senders: victim ? [...r.senders, sender] : r.senders }
    return r.id
  }
  let reqId: string | null = null, rescuedHit = false
  if (!(report.channel === 'radio' && x.empty)) {
    if (victim && landmarkId) {
      const i = st.requests.findIndex(r => r.status === 'rescued' && r.landmarkId === landmarkId && r.people === people)
      if (i >= 0) { reqId = attach(i); rescuedHit = true; say(rescued(lang)); st.notified++ }
    }
    if (!rescuedHit) {
      const i = landmarkId ? st.requests.findIndex(r => r.triage !== 'GREY' && r.status !== 'rescued' && r.landmarkId === landmarkId && r.people === people) : -1
      if (i >= 0) reqId = attach(i)
      else {
        if (landmarkId) {
          const o = st.requests.find(r => r.triage !== 'GREY' && r.status !== 'rescued' && r.landmarkId === landmarkId)
          if (o) st.alerts.push({ id: crypto.randomUUID(), kind: 'possible_duplicate', reportIds: [o.reportIds[o.reportIds.length - 1], report.id].filter(Boolean), landmarkId })
        }
        const triage = x.triage === 'YELLOW' && x.vulnerability.length ? 'RED' : x.triage
        reqId = crypto.randomUUID()
        st.requests.push({ id: reqId, reportIds: [report.id], senders: victim ? [sender] : [], landmarkId, ...place, people, triage,
          vulnerability: x.vulnerability, deceased: x.deceased, status: 'open', team: null, createdAt: report.at } as Request)
      }
    }
    if (victim) {
      if (!rescuedHit) {
        if (x.language) say(readBack(lang, people, x.vulnerability_note, x.landmark ?? ''))
        else say(askLanguage(), 'hi')
        st.lastBySender[report.sender] = reqId!
      }
      if (!lm) say(askLandmark(lang))
    }
  }
  // contradiction: empty radio vs occupied report at same landmark
  if (landmarkId) {
    const empty = report.channel === 'radio' && x.empty
    for (const o of s.reports) {
      if (isGrey(o) || lmId(o) !== landmarkId) continue
      const oEmpty = o.channel === 'radio' && o.x.empty
      if (empty ? oEmpty || (o.x.people ?? 0) < 1 : !oEmpty || (x.people ?? 0) < 1) continue
      if (st.alerts.some(a => a.kind === 'contradiction' && a.reportIds.includes(o.id) && a.reportIds.includes(report.id))) continue
      st.alerts.push({ id: crypto.randomUUID(), kind: 'contradiction', reportIds: [o.id, report.id], landmarkId } as Alert)
    }
  }
  return st
}

export function reduce(s: State, a: Action): State {
  if (a.type === 'drainOutbox') return { ...s, spoken: [...s.spoken, ...s.outbox], outbox: [] }
  if (a.type === 'report' && (a.report.channel === 'victim' || a.report.channel === 'radio')) return ingest(s, a.report)
  return s
}
