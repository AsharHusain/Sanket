import type { Dispatch } from 'react'
import type { Action, State } from '../lib/types'
import { Card } from './Card'
import { LANG_NAME } from './labels'

export interface RightPanelProps {
  state: State
  dispatch: Dispatch<Action>
}

/**
 * Pure presentational sidebar displaying notified count, request cards, and newest-first transcript feed.
 */
export function RightPanel({ state, dispatch }: RightPanelProps) {
  const requests = [...state.requests].reverse()
  const reportsNewestFirst = [...state.reports].reverse()

  return (
    <aside className="right-panel">
      <div className="panel-summary">
        <span>{`senders notified: ${state.notified}`}</span>
        <span>{`active requests: ${state.requests.filter(r => r.status !== 'rescued').length}`}</span>
      </div>

      <section className="cards-section">
        <h2>Incidents</h2>
        <div className="cards-list">
          {requests.map(request => (
            <Card key={request.id} request={request} state={state} dispatch={dispatch} />
          ))}
        </div>
      </section>

      <section className="feed-section">
        <h2>Transcript feed</h2>
        <div className="feed-list">
          {reportsNewestFirst.map(report => (
            <div key={report.id} className="feed-item">
              <div className="feed-meta">
                <strong>{report.channel}</strong>
                <span>{report.sender}</span>
                <span>{report.x.language ? LANG_NAME[report.x.language] : 'Unknown'}</span>
              </div>
              <p className="feed-transcript">{report.transcript}</p>
              {report.x.english && <p className="feed-english">{report.x.english}</p>}
              {report.audioUrl && <audio controls preload="none" src={report.audioUrl} />}
            </div>
          ))}
        </div>
      </section>
    </aside>
  )
}
