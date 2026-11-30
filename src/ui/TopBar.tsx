import type { Channel } from '../lib/types'

export interface TopBarProps {
  onMic: (channel: Channel) => void
  onDemo: () => void
  activeChannel?: Channel | null
  demoRunning?: boolean
  offline?: boolean
}

const CHANNELS: Array<{ channel: Channel; label: string }> = [
  { channel: 'victim', label: 'Victim SOS' },
  { channel: 'radio', label: 'Rescue radio' },
  { channel: 'family', label: 'Family search' },
  { channel: 'ask', label: 'Ask Sanket' },
]

/**
 * Top action bar with the four voice input channel buttons and Play demo trigger.
 */
export function TopBar({ onMic, onDemo, activeChannel = null, demoRunning = false, offline = false }: TopBarProps) {
  const busy = activeChannel !== null || demoRunning
  return (
    <header className="topbar">
      <div className="topbar-brand">
        <strong>Sanket</strong>
        {offline && <span className="status-pill offline">Offline fixtures</span>}
        {activeChannel && <span className="status-pill listening">Listening: {activeChannel}</span>}
        {demoRunning && <span className="status-pill running">Demo playing</span>}
      </div>
      <div className="topbar-actions">
        {CHANNELS.map(({ channel, label }) => (
          <button
            key={channel}
            type="button"
            className={`topbar-btn channel-${channel}${activeChannel === channel ? ' active' : ''}`}
            disabled={busy}
            onClick={() => onMic(channel)}
          >
            {label}
          </button>
        ))}
        <button
          type="button"
          className="topbar-btn demo-btn"
          disabled={busy}
          onClick={onDemo}
        >
          Play demo
        </button>
      </div>
    </header>
  )
}
