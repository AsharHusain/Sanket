import { useEffect, useState } from 'react'
import type { Channel } from '../lib/types'
import { clock } from './labels'
import './styles/topbar.css'

export interface TopBarProps {
  onMic: (channel: Channel) => void
  onDemo: () => void
  activeChannel?: Channel | null
  demoRunning?: boolean
  demoStep?: number
  demoTotal?: number
  offline?: boolean
  /** Connected voice services from /api/health, e.g. "Sarvam + Groq"; empty string = none configured. */
  liveServices?: string | null
}

const CHANNELS: Array<{ channel: Channel; label: string }> = [
  { channel: 'victim', label: 'Victim SOS' },
  { channel: 'radio', label: 'Rescue radio' },
  { channel: 'family', label: 'Family search' },
  { channel: 'ask', label: 'Ask Sanket' },
]

const pad = (n: number) => String(n).padStart(2, '0')

/**
 * Top rail: wordmark, four voice channels, mode readout, wall clock, demo progress and Play.
 */
export function TopBar({
  onMic, onDemo, activeChannel = null, demoRunning = false, demoStep = 0, demoTotal = 12, offline = false, liveServices = null,
}: TopBarProps) {
  const busy = activeChannel !== null || demoRunning
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(id)
  }, [])
  const step = demoRunning ? demoStep : 0
  return (
    <header className="rail">
      <div className="rail-mark"><b>Sanket</b><span>/// Flood desk</span></div>
      <div className="rail-channels" role="group" aria-label="Speak on a channel">
        {CHANNELS.map(({ channel, label }, i) => (
          <button
            key={channel}
            type="button"
            className="rail-ch"
            aria-pressed={activeChannel === channel}
            disabled={busy}
            onClick={() => onMic(channel)}
          >
            <i>{pad(i + 1)}</i>{label}
            {activeChannel === channel && <span className="rail-dot" aria-hidden="true" />}
          </button>
        ))}
      </div>
      <div className="rail-spacer" />
      {offline ? (
        <span className="rail-ro">Offline // scripted</span>
      ) : liveServices === '' ? (
        <span className="rail-ro rail-warn" role="status">Live // no API keys: scripted fallback</span>
      ) : (
        <span className="rail-ro">{`Live // ${liveServices ?? 'checking'}`}</span>
      )}
      <span className="rail-ro rail-clock">{clock(now)}</span>
      <div className="rail-ticks" role="img" aria-label={`Demo step ${step} of ${demoTotal}`}>
        {Array.from({ length: demoTotal }, (_, i) => <i key={i} className={i < step ? 'on' : undefined} />)}
      </div>
      <button type="button" className="rail-play" disabled={busy} onClick={onDemo}>
        {demoRunning ? `Step ${pad(demoStep)}/${pad(demoTotal)}` : 'Play demo'}
      </button>
    </header>
  )
}
