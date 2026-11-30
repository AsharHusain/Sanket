import type { Dispatch } from 'react'
import type { Action, State } from '../lib/types'
import { CHANNEL_NAME, Card } from './Card'
import { clock, LANG_CODE } from './labels'
import './styles/panel.css'

export interface RightPanelProps {
  state: State
  dispatch: Dispatch<Action>
}

const two = (n: number) => String(n).padStart(2, '0')

/**
 * Sidebar: stats, incident dossiers (action-needed first), and the newest-first intercept log.
 */
export function RightPanel({ state, dispatch }: RightPanelProps) {
  const needsAction = (id: string) => {
    const r = state.requests.find(x => x.id === id)!
    return r.status !== 'rescued' || state.matches.some(m => !m.confirmed && r.reportIds.includes(m.reportId))
  }
  const newest = [...state.requests].reverse()
  const requests = [...newest.filter(r => needsAction(r.id)), ...newest.filter(r => !needsAction(r.id))]
  const open = state.requests.filter(r => r.status !== 'rescued').length

  return (
    <aside className="panel" aria-label="Incidents and intercept log">
      <div className="stats">
        <div className="stat">
          <span>Open incidents</span>
          <b>{two(open)}</b>
        </div>
        <div className="stat">
          <span>Callers told safe</span>
          <b>{two(state.notified)}</b>
        </div>
      </div>

      <h2 className="sect">Active incidents // needs action first</h2>
      <div className="cards" aria-live="polite">
        {requests.map(request => (
          <Card key={request.id} request={request} state={state} dispatch={dispatch} />
        ))}
      </div>

      <h2 className="sect">Intercept log</h2>
      <ul className="log">
        {[...state.reports].reverse().map(report => (
          <li key={report.id}>
            <span>{clock(report.at)}</span>
            <span>{`${CHANNEL_NAME[report.channel]} // ${report.sender} // ${report.x.language ? LANG_CODE[report.x.language] : '??'}`}</span>
            <q lang={report.x.language ?? undefined}>{report.transcript}</q>
            {report.x.english && <p>{report.x.english}</p>}
          </li>
        ))}
      </ul>
    </aside>
  )
}
