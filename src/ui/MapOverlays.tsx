import type { Channel, State, Triage } from '../lib/types'
import { headline } from './headline'
import { LANG_NAME, TRIAGE_COLOUR, TRIAGE_LABEL } from './labels'
import './styles/map.css'

const CHANNEL_NAME: Record<Channel, string> = {
  victim: 'Victim SOS',
  radio: 'Rescue radio',
  family: 'Family search',
  ask: 'Ask Sanket',
}

const LEGEND: Triage[] = ['RED', 'YELLOW', 'GREEN', 'GREY', 'BLACK']

/** Dashed corner-bracket glyph in a triage colour. */
function Bracket({ triage }: { triage: Triage }) {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true">
      <path
        d="M1 5V1H5M11 1H15V5M15 11V15H11M5 15H1V11"
        fill="none"
        stroke={TRIAGE_COLOUR[triage]}
        strokeWidth="2"
        strokeDasharray={triage === 'BLACK' ? '2 2' : undefined}
      />
    </svg>
  )
}

/**
 * HUD overlays on the map: newest intercept, colour legend, and the bottom feed
 * with the headline and the latest spoken reply.
 */
export function MapOverlays({ state }: { state: State }) {
  const r = state.reports.at(-1)
  const req = r && state.requests.find(q => q.reportIds.includes(r.id))
  const prev = r && req && req.reportIds[req.reportIds.indexOf(r.id) - 1]
  const prior = prev ? state.reports.find(x => x.id === prev) : undefined
  const lang = (l: keyof typeof LANG_NAME | null) => (l ? LANG_NAME[l] : 'Unknown')
  const h = headline(state)
  const spoken = state.spoken.at(-1)
  const to = spoken && (state.reports.find(x => x.id === spoken.to)?.sender ?? null)

  return (
    <>
      <div className="tick-l" aria-hidden="true" />
      <div className="tick-r" aria-hidden="true" />
      <div className="hud-stack">
      {r && (
        <div className="intercept hud-box">
          <div className="hud-hd">
            Intercept<em>{`/// ${String(state.reports.length).padStart(2, '0')}`}</em>
          </div>
          <div className="hud-sub">{`${CHANNEL_NAME[r.channel]} // caller ${r.sender} // ${lang(r.x.language)}`}</div>
          <div className="intercept-bd">
            <p className="q" lang={r.x.language ?? undefined}>{`"${r.transcript}"`}</p>
            {r.x.english && <p className="en">{r.x.english}</p>}
            {prior && <div className="prior">{`Prior // caller ${prior.sender} // ${lang(prior.x.language)} // same location`}</div>}
          </div>
        </div>
      )}
      <ul className="legend hud-box" aria-label="Target colours">
        {LEGEND.map(t => (
          <li key={t}>
            <Bracket triage={t} />
            {`${t === 'BLACK' ? 'White' : t[0] + t.slice(1).toLowerCase()} // ${TRIAGE_LABEL[t]}`}
          </li>
        ))}
      </ul>
      </div>
      <div className="feed" aria-live="polite">
        <div className={`feed-title tone-${h.tone}`}>{h.title}</div>
        <div className="feed-detail">
          {h.detail}
          <span className="cursor" aria-hidden="true" />
        </div>
        {spoken && (
          <div className="reply">
            <div className="lab">{`Transmitting reply // ${LANG_NAME[spoken.lang]} // to ${to ? `caller ${to}` : spoken.to}`}</div>
            <p lang={spoken.lang}>{spoken.text}</p>
          </div>
        )}
      </div>
    </>
  )
}
