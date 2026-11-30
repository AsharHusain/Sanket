import type { Action, Lang, Landmark, Report, SeedRequest, State } from './types.ts'
import { haversineM, sectorCentre, sectorOf, VILLAGE_CENTRE } from './geo.ts'
import { isCorrection, matchLandmark, parseCount } from './text.ts'
import { familyMatches, parseSector, sectorStats } from './query.ts'
import { askLandmark, askLanguage, askSector, familyFound, familyNone, landmarkPhrase, readBack, relayBrief, rescued, sectorAnswer } from './replies.ts'
import landmarks from '../../data/landmarks.json'
import teams from '../../data/teams.json'

export function initialState(seed: SeedRequest[] = [], now = Date.now()): State {
  return {
    reports: [], alerts: [], matches: [], outbox: [], spoken: [], notified: 0, lastBySender: {}, flashSector: null,
    requests: seed.map(({ ageMin, ...r }) => ({ ...r, id: crypto.randomUUID(), createdAt: now - ageMin * 60000, reportIds: [], senders: [] })),
  }
}

export const isGrey = (r: Report) => r.x.confidence < 0.6 || !r.transcript.trim() || r.x.triage === 'GREY'
const lmId = (r: Report) => matchLandmark(r.x.landmark)?.id ?? null
const isEmpty = (r: Report) => r.channel === 'radio' && r.x.empty
// a rescue report agrees with "empty", so it never counts as occupied
const isOccupied = (r: Report) => !isEmpty(r) && !(r.channel === 'radio' && r.x.status === 'rescued') && (r.x.people ?? 0) >= 1
const LIVE = ['open', 'assigned', 'rescue_pending']

// people := n, then read the request back to report `to` (default: its last sender), in that sender's language,
// using that report's note/landmark, else the sender's first report on the request; `lang` is only a fallback
function correct(s: State, requestId: string, people: number, lang: Lang, to?: string): State {
  const i = s.requests.findIndex(r => r.id === requestId)
  if (i < 0) return s
  const r = s.requests[i]
  to ??= r.senders.at(-1)?.reportId
  const t = s.reports.find(x => x.id === to)
  const own = t && s.reports.find(x => r.reportIds.includes(x.id) && x.sender === t.sender)
  const l = t?.x.language ?? r.senders.find(x => x.reportId === own?.id)?.lang ?? lang
  const requests = s.requests.map((q, j) => j === i ? { ...q, people } : q)
  const src = t?.x.landmark != null ? t.x : own?.x
  const lm = matchLandmark(src?.landmark ?? null)
  const outbox = to ? [...s.outbox, { to, lang: l, text: readBack(l, people, t?.x.vulnerability_note ?? own?.x.vulnerability_note ?? null, lm ? landmarkPhrase(l, lm, src!.relation) : src?.landmark ?? '') }] : s.outbox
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
  // A correction names no place, so extraction scores it low; it still corrects the caller's own request.
  const prevId = victim && isCorrection(report.transcript) ? s.lastBySender[report.sender] : undefined
  if (prevId && s.requests.some(r => r.id === prevId && r.status !== 'rescued')) {
    const requests = s.requests.map(r => r.id === prevId ? { ...r, reportIds: [...r.reportIds, report.id] } : r)
    const cur = s.requests.find(r => r.id === prevId)!
    return correct({ ...s, reports: [...s.reports, report], requests }, prevId, parseCount(report.transcript) ?? cur.people, lang, report.id)
  }
  const st: State = { ...s, reports: [...s.reports, report], requests: [...s.requests], alerts: [...s.alerts], outbox: [...s.outbox], lastBySender: { ...s.lastBySender } }
  const say = (text: string, l = lang) => st.outbox.push({ to: report.id, lang: l, text })
  const lm = matchLandmark(x.landmark), landmarkId = lm?.id ?? null
  const place = lm ? { lat: lm.lat, lng: lm.lng, ringM: 50 as const, sector: sectorOf(lm.lat, lm.lng) ?? lm.sector }
    : x.sector ? { lat: sectorCentre(x.sector)[0], lng: sectorCentre(x.sector)[1], ringM: 300 as const, sector: x.sector }
    : { lat: VILLAGE_CENTRE[0], lng: VILLAGE_CENTRE[1], ringM: 600 as const, sector: null }
  const sender = { reportId: report.id, lang }
  const byId = (id: string) => st.reports.find(y => y.id === id)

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
    if (i >= 0) { attach(i); st.requests[i] = { ...st.requests[i], status: 'rescue_pending', team: st.requests[i].team ?? x.team } }
    else if (live.length) {
      const o = live[0]
      st.alerts.push({ id: crypto.randomUUID(), kind: 'count_mismatch', reportIds: [o.reportIds[o.reportIds.length - 1], report.id].filter(Boolean), landmarkId: landmarkId! })
    } else st.requests.push({ id: crypto.randomUUID(), reportIds: [report.id], senders: [], landmarkId, ...place, people, triage: 'GREEN',
      vulnerability: x.vulnerability, deceased: x.deceased, status: 'rescued', team: x.team, createdAt: report.at })
  } else if (!isEmpty(report)) {
    if (victim && landmarkId) {
      // also match a count any attached report gave (forwards of a pre-correction message)
      const i = st.requests.findIndex(r => r.status === 'rescued' && r.landmarkId === landmarkId
        && (r.people === people || r.reportIds.some(id => byId(id)?.x.people === people)))
      if (i >= 0) {
        const told = st.requests[i].senders.some(x => byId(x.reportId)?.sender === report.sender)
        reqId = attach(i); rescuedHit = true
        if (!told) { say(rescued(lang)); st.notified++ }
      }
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
          vulnerability: x.vulnerability, deceased: x.deceased, status: 'open', team: null, createdAt: report.at })
      }
    }
    if (victim) {
      if (!rescuedHit) {
        if (x.language) say(readBack(lang, people, x.vulnerability_note, lm ? landmarkPhrase(lang, lm, x.relation) : x.landmark ?? ''))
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
      // an occupied report whose request is already being/been rescued agrees with "empty"
      const occ = empty ? o.id : report.id
      if (st.requests.some(r => (r.status === 'rescue_pending' || r.status === 'rescued') && r.reportIds.includes(occ))) continue
      if (st.alerts.some(a => a.kind === 'contradiction' && a.reportIds.includes(o.id) && a.reportIds.includes(report.id))) continue
      st.alerts.push({ id: crypto.randomUUID(), kind: 'contradiction', reportIds: [o.id, report.id], landmarkId })
    }
  }
  return st
}

function handleAsk(s: State, report: Report): State {
  const lang = report.x.language ?? 'hi'
  const sector = parseSector(report.transcript)
  const reports = [...s.reports, report]
  if (sector !== null) {
    const { people, critical, oldestMin } = sectorStats(s, sector, report.at)
    return {
      ...s,
      reports,
      flashSector: sector,
      outbox: [...s.outbox, { to: report.id, lang, text: sectorAnswer(lang, sector, people, critical, oldestMin) }],
    }
  }
  return {
    ...s,
    reports,
    outbox: [...s.outbox, { to: report.id, lang, text: askSector(lang) }],
  }
}

function handleFamily(s: State, report: Report): State {
  const lang = report.x.language ?? 'hi'
  const hits = familyMatches(s, report)
  const top = hits[0]
  const topReport = top && top.score >= 3 ? s.reports.find(r => r.id === top.reportId) : undefined
  const text = top && top.score >= 3 ? familyFound(lang, topReport?.x.destination ?? '') : familyNone(lang)
  return {
    ...s,
    reports: [...s.reports, report],
    matches: [...s.matches, ...hits],
    outbox: [...s.outbox, { to: report.id, lang, text }],
  }
}

export function reduce(s: State, a: Action): State {
  if (a.type === 'reset') return initialState(a.seed, a.now)
  if (a.type === 'drainOutbox') return { ...s, spoken: [...s.spoken, ...s.outbox], outbox: [] }
  if (a.type === 'report') {
    const r = a.report
    // A usable question or family description goes to its handler even when the extraction is unsure
    // (a question has no head-count, so models score it low); only an unusable call becomes a GREY callback card.
    if (r.channel === 'ask' && (!isGrey(r) || parseSector(r.transcript) !== null)) return handleAsk(s, r)
    if (r.channel === 'family' && (!isGrey(r) || r.x.person !== null)) return handleFamily(s, r)
    return ingest(s, r)
  }
  if (a.type === 'relay') return relay(s, a.requestId)
  if (a.type === 'correct') return correct(s, a.requestId, a.people, a.lang)
  if (a.type === 'confirmRescue') {
    const r = s.requests.find(q => q.id === a.requestId)
    if (r?.status !== 'rescue_pending') return s
    const seen = new Set<string>()
    const once = r.senders.filter(x => { const u = s.reports.find(y => y.id === x.reportId)?.sender ?? x.reportId; return !seen.has(u) && !!seen.add(u) })
    return {
      ...s, notified: s.notified + once.length,
      requests: s.requests.map(q => q === r ? { ...q, status: 'rescued', triage: 'GREEN' } : q),
      outbox: [...s.outbox, ...once.map(x => ({ to: x.reportId, lang: x.lang, text: rescued(x.lang) }))],
    }
  }
  if (a.type === 'confirmDeath') return { ...s, requests: s.requests.map(q => q.id === a.requestId ? { ...q, triage: 'BLACK' } : q) }
  if (a.type === 'confirmMatch') return { ...s, matches: s.matches.map(m => m.id === a.matchId ? { ...m, confirmed: true } : m) }
  return s
}
