import type { Dispatch } from 'react'
import type { Action, Channel, Report, Request, State } from '../lib/types'
import {
  ALERT_LABEL,
  clock,
  landmarkLabel,
  LANG_CODE,
  LANG_NAME,
  mergeBadge,
  STATUS_LABEL,
  TRIAGE_COLOUR,
  TRIAGE_LABEL,
} from './labels'
import './styles/panel.css'

export const CHANNEL_NAME: Record<Channel, string> = {
  victim: 'Victim',
  radio: 'Rescue radio',
  family: 'Family',
  ask: 'Ask Sanket',
}

export interface CardProps {
  request: Request
  state: State
  dispatch: Dispatch<Action>
}

const two = (n: number) => String(n).padStart(2, '0')

function ReportBody({ rep }: { rep: Report }) {
  const lang = rep.x.language
  return (
    <div className="card-report">
      <p className="report-meta">{`${CHANNEL_NAME[rep.channel]} // ${rep.sender} // ${lang ? LANG_NAME[lang] : 'Unknown'}`}</p>
      <p className="report-transcript" lang={lang ?? undefined}>{`"${rep.transcript}"`}</p>
      {rep.x.english && <p className="report-english">{rep.x.english}</p>}
      {rep.audioUrl && <audio controls preload="none" src={rep.audioUrl} aria-label={`Audio from ${rep.sender}`} />}
    </div>
  )
}

/**
 * Incident dossier: triage header, key facts, alerts, matches, reports and operator actions.
 */
export function Card({ request, state, dispatch }: CardProps) {
  const reports = request.reportIds
    .map(id => state.reports.find(r => r.id === id))
    .filter((r): r is Report => !!r)
  const badge = mergeBadge(request, state.reports)
  const alerts = state.alerts.filter(a => a.reportIds.some(id => request.reportIds.includes(id)))
  const matches = state.matches.filter(m => !m.confirmed && request.reportIds.includes(m.reportId))

  const showConfirmRescue = request.status === 'rescue_pending'
  const showConfirmDeath = request.deceased > 0 && request.triage !== 'BLACK'
  const showRelay = request.status === 'open' && request.triage !== 'GREY'
  const compact = request.status === 'rescued' && matches.length === 0

  const sub = [
    `Landmark: ${landmarkLabel(request.landmarkId, request.sector)}`,
    request.sector !== null ? `Sector ${request.sector}` : null,
    clock(request.createdAt),
  ]
    .filter(Boolean)
    .join(' // ')

  const langs = [...new Set(reports.map(r => (r.x.language ? LANG_CODE[r.x.language] : '??')))]
  const latest = reports[reports.length - 1]
  const earlier = reports.slice(0, -1)

  return (
    <article
      className={compact ? 'card compact' : 'card'}
      data-status={request.status}
      data-triage={request.triage}
      style={{ ['--tri' as string]: TRIAGE_COLOUR[request.triage] }}
    >
      <h3 className="hud-hd card-hd">
        <span>{`/// ${TRIAGE_LABEL[request.triage]}`}</span>
        <span className="card-status">{STATUS_LABEL[request.status]}</span>
      </h3>
      <p className="hud-sub">{sub}</p>

      <dl className="kv">
        <dt>Persons</dt>
        <dd>{two(request.people)}</dd>
        {!compact && (
          <>
            {request.vulnerability.length > 0 && (
              <>
                <dt>Vulnerable</dt>
                <dd className="hot">{request.vulnerability.join(', ')}</dd>
              </>
            )}
            {request.deceased > 0 && (
              <>
                <dt>Deceased</dt>
                <dd className="hot">{two(request.deceased)}</dd>
              </>
            )}
            {reports.length > 0 && (
              <>
                <dt>Sources</dt>
                <dd>{`${reports.length} // ${langs.join(' + ')}${badge ? ` // ${badge}` : ''}`}</dd>
              </>
            )}
            <dt>Team</dt>
            <dd>{request.team ?? 'Not assigned'}</dd>
          </>
        )}
      </dl>

      {!compact && alerts.map(alert => (
        <p key={alert.id} className={`card-alert alert-${alert.kind}`}>
          <b>{ALERT_LABEL[alert.kind]}</b>
        </p>
      ))}

      {!compact && matches.map(match => {
        const fam = state.reports.find(r => r.id === match.familyReportId)
        return (
          <div key={match.id} className="card-match">
            <p>
              <b>{`Possible match // family caller ${fam?.sender ?? ''}`}</b>
              <br />
              {match.reasons.join(', ')}
            </p>
            <button type="button" className="hud-btn ghost" onClick={() => dispatch({ type: 'confirmMatch', matchId: match.id })}>
              Confirm match
            </button>
          </div>
        )
      })}

      {!compact && latest && (
        <div className="card-reports">
          <ReportBody rep={latest} />
          {earlier.length > 0 && (
            <details className="earlier">
              <summary>{earlier.length === 1 ? '1 earlier report' : `${earlier.length} earlier reports`}</summary>
              {earlier.reverse().map(rep => (
                <ReportBody key={rep.id} rep={rep} />
              ))}
            </details>
          )}
        </div>
      )}

      {(showConfirmRescue || showConfirmDeath || showRelay) && (
        <div className="card-actions">
          {showRelay && (
            <button type="button" className="hud-btn" onClick={() => dispatch({ type: 'relay', requestId: request.id })}>
              Relay to team
            </button>
          )}
          {showConfirmRescue && (
            <button type="button" className="hud-btn" onClick={() => dispatch({ type: 'confirmRescue', requestId: request.id })}>
              Confirm rescue
            </button>
          )}
          {showConfirmDeath && (
            <button type="button" className="hud-btn danger" onClick={() => dispatch({ type: 'confirmDeath', requestId: request.id })}>
              Confirm death
            </button>
          )}
        </div>
      )}
    </article>
  )
}
