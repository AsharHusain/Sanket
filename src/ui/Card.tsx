import type { Dispatch } from 'react'
import type { Action, Report, Request, State } from '../lib/types'
import { ALERT_LABEL, landmarkLabel, LANG_NAME, mergeBadge, TRIAGE_COLOUR } from './labels'

export interface CardProps {
  request: Request
  state: State
  dispatch: Dispatch<Action>
}

/**
 * Renders an incident card with audio playback, transcripts, alerts, matches, and operator actions.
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

  return (
    <article className="card" data-triage={request.triage}>
      <div className="card-header">
        <span className="triage-pill" style={{ backgroundColor: TRIAGE_COLOUR[request.triage] }}>
          {request.triage}
        </span>
        <strong className="card-title">{landmarkLabel(request.landmarkId, request.sector)}</strong>
        <span className="card-status">{request.status}</span>
      </div>

      <div className="card-meta">
        <span>{`${request.people} people`}</span>
        {request.sector !== null && <span>{`Sector ${request.sector}`}</span>}
        {request.team && <span className="team-tag">{`Team: ${request.team}`}</span>}
        {request.deceased > 0 && <span className="deceased-tag">{`${request.deceased} deceased`}</span>}
        {request.vulnerability.length > 0 && <span>{request.vulnerability.join(', ')}</span>}
        {badge && <span className="merge-badge">{badge}</span>}
      </div>

      {alerts.length > 0 && (
        <div className="card-alerts">
          {alerts.map(alert => (
            <span key={alert.id} className={`alert-pill alert-${alert.kind}`}>
              {ALERT_LABEL[alert.kind]}
            </span>
          ))}
        </div>
      )}

      {reports.length > 0 && (
        <div className="card-reports">
          {reports.map(rep => (
            <div key={rep.id} className="card-report">
              <div className="report-meta">
                <span>{rep.channel}</span>
                <span>{rep.sender}</span>
                <span>{rep.x.language ? LANG_NAME[rep.x.language] : 'Unknown'}</span>
              </div>
              <p className="report-transcript">{rep.transcript}</p>
              {rep.x.english && <p className="report-english">{rep.x.english}</p>}
              {rep.audioUrl ? (
                <audio controls preload="none" src={rep.audioUrl} />
              ) : (
                <button type="button" className="audio-fallback" disabled>
                  Play audio
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      {matches.length > 0 && (
        <div className="card-matches">
          {matches.map(match => (
            <div key={match.id} className="match-row">
              <span>{`Match (${match.reasons.join(', ')})`}</span>
              <button type="button" onClick={() => dispatch({ type: 'confirmMatch', matchId: match.id })}>
                Confirm match
              </button>
            </div>
          ))}
        </div>
      )}

      {(showConfirmRescue || showConfirmDeath || showRelay) && (
        <div className="card-actions">
          {showRelay && (
            <button type="button" onClick={() => dispatch({ type: 'relay', requestId: request.id })}>
              Relay
            </button>
          )}
          {showConfirmRescue && (
            <button type="button" onClick={() => dispatch({ type: 'confirmRescue', requestId: request.id })}>
              Confirm rescue
            </button>
          )}
          {showConfirmDeath && (
            <button type="button" onClick={() => dispatch({ type: 'confirmDeath', requestId: request.id })}>
              Confirm death
            </button>
          )}
        </div>
      )}
    </article>
  )
}
