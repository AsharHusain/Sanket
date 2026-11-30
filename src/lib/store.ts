import type { Action, Alert, Lang, Landmark, Report, Request, SeedRequest, Spoken, State } from './types.ts'
import { haversineM, sectorCentre, sectorOf, VILLAGE_CENTRE } from './geo.ts'
import { isCorrection, matchLandmark, parseCount } from './text.ts'
import { askLandmark, askLanguage, readBack, relayBrief, rescued } from './replies.ts'
import landmarks from '../../data/landmarks.json'
import teams from '../../data/teams.json'

export function initialState(seed: SeedRequest[] = [], now = Date.now()): State {
  return {
    reports: [], alerts: [], matches: [], outbox: [], spoken: [], notified: 0, lastBySender: {}, flashSector: null,
    requests: seed.map(({ ageMin, ...r }) => ({ ...r, id: crypto.randomUUID(), createdAt: now - ageMin * 60000, reportIds: [], senders: [] })),
  }
}

const isGrey = (r: Report) => r.x.confidence < 0.6 || !r.transcript.trim() || r.x.triage === 'GREY'
const lmId = (r: Report) => matchLandmark(r.x.landmark)?.id ?? null
const isEmpty = (r: Report) => r.channel === 'radio' && r.x.empty
// a rescue report agrees with "empty", so it never counts as occupied
const isOccupied = (r: Report) => !isEmpty(r) && !(r.channel === 'radio' && r.x.status === 'rescued') && (r.x.people ?? 0) >= 1
const LIVE = ['open', 'assigned', 'rescue_pending']

// people := n, then read the request back (in `lang`) to `to` (default: its last sender)
function correct(s: State, requestId: string, people: number, lang: Lang, to?: string): State {
  const i = s.requests.findIndex(r => r.id === requestId)
  if (i < 0) return s
  const r = s.requests[i], first = s.reports.find(x => x.id === r.reportIds[0])
  to ??= r.senders.at(-1)?.reportId
  const requests = s.requests.map((q, j) => j === i ? { ...q, people } : q)
  const outbox = to ? [...s.outbox, { to, lang, text: readBack(lang, people, first?.x.vulnerability_note ?? null, first?.x.landmark ?? '') }] : s.outbox
  return { ...s, requests, outbox }
}

function relay(s: State, requestId: string): State {
  const i = s.requests.findIndex(r => r.id === requestId)
  const r = s.requests[i]
  if (!r || (r.status !== 'open' && r.status !== 'assigned')) return s
  const team = (teams as { callSign: string; lat: number; lng: number }[])
    .reduce((a, b) => haversineM([r.lat, r.lng], [a.lat, a.lng]) <= haversineM([r.lat, r.lng], [b.lat, b.lng]) ? a : b).callSign
  const reps = r.reportIds.map(id => s.reports.find(x => x.id === id)).filter((x): x is Report => !!x)
  const lm = (landmarks as Landmark[]).find(l => l.id === r.landmarkId) ?? { names: { hi: r.sector ? `सेक्टर ${r.sector}` : 'गाँव' } }
  const rel = r.landmarkId ? reps[0]?.x.relation ?? null : null
  const note = reps.find(x => x.x.language === 'hi')?.x.vulnerability_note ?? null
  return {
    ...s, requests: s.requests.map((q, j) => j === i ? { ...q, team, status: 'assigned' } : q),
    outbox: [...s.outbox, { to: team, lang: 'hi', text: relayBrief(team, lm, rel, r.people, note) }],
  }
}

function ingest(s: State, report: Report): State {
  const x = report.x, lang = x.language ?? 'hi', victim = report.channel === 'victim'
  const grey = isGrey(report)
  const prevId = victim && !grey && isCorrection(report.transcript) ? s.lastBySender[report.sender] : undefined
  if (prevId && s.requests.some(r => r.id === prevId)) {
    const requests = s.requests.map(r => r.id === prevId ? { ...r, reportIds: [...r.reportIds, report.id] } : r)
    const cur = s.requests.find(r => r.id === prevId)!
    return correct({ ...s, reports: [...s.reports, report], requests }, prevId, parseCount(report.transcript) ?? cur.people, lang, report.id)
  }
  const st: State = { ...s, reports: [...s.reports, report], requests: [...s.requests], alerts: [...s.alerts], outbox: [...s.outbox], lastBySender: { ...s.lastBySender } }
  const say = (text: string, l = lang) => st.outbox.push({ to: report.id, lang: l, text } as Spoken)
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
  if (report.channel === 'radio' && x.status === 'rescued') {
    const live = landmarkId ? st.requests.filter(r => r.triage !== 'GREY' && LIVE.includes(r.status) && r.landmarkId === landmarkId) : []
    const i = st.requests.findIndex(r => live.includes(r) && r.people === people)
    if (i >= 0) { attach(i); st.requests[i] = { ...st.requests[i], status: 'rescue_pending' } }
    else if (live.length) {
      const o = live[0]
      st.alerts.push({ id: crypto.randomUUID(), kind: 'count_mismatch', reportIds: [o.reportIds[o.reportIds.length - 1], report.id].filter(Boolean), landmarkId: landmarkId! })
    } else st.requests.push({ id: crypto.randomUUID(), reportIds: [report.id], senders: [], landmarkId, ...place, people, triage: 'GREEN',
      vulnerability: x.vulnerability, deceased: x.deceased, status: 'rescued', team: x.team, createdAt: report.at })
  } else if (!isEmpty(report)) {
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
    const empty = isEmpty(report)
    for (const o of s.reports) {
      if (isGrey(o) || lmId(o) !== landmarkId) continue
      if (!(empty ? isOccupied(o) : isEmpty(o) && isOccupied(report))) continue
      if (st.alerts.some(a => a.kind === 'contradiction' && a.reportIds.includes(o.id) && a.reportIds.includes(report.id))) continue
      st.alerts.push({ id: crypto.randomUUID(), kind: 'contradiction', reportIds: [o.id, report.id], landmarkId } as Alert)
    }
  }
  return st
}

export function reduce(s: State, a: Action): State {
  if (a.type === 'drainOutbox') return { ...s, spoken: [...s.spoken, ...s.outbox], outbox: [] }
  if (a.type === 'report' && (a.report.channel === 'victim' || a.report.channel === 'radio')) return ingest(s, a.report)
  if (a.type === 'relay') return relay(s, a.requestId)
  if (a.type === 'correct') return correct(s, a.requestId, a.people, a.lang)
  if (a.type === 'confirmRescue') {
    const r = s.requests.find(q => q.id === a.requestId)
    if (r?.status !== 'rescue_pending') return s
    return {
      ...s, notified: s.notified + r.senders.length,
      requests: s.requests.map(q => q === r ? { ...q, status: 'rescued', triage: 'GREEN' } : q),
      outbox: [...s.outbox, ...r.senders.map(x => ({ to: x.reportId, lang: x.lang, text: rescued(x.lang) }))],
    }
  }
  if (a.type === 'confirmDeath') return { ...s, requests: s.requests.map(q => q.id === a.requestId ? { ...q, triage: 'BLACK' } : q) }
  return s
}
