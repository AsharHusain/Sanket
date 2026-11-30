import { useCallback, useEffect, useReducer, useRef, useState } from 'react'
import seed from '../demo/seed.json'
import { speak, toReport } from './lib/pipeline'
import { record } from './lib/recorder'
import { silencePrompt } from './lib/replies'
import { initialState, reduce } from './lib/store'
import type { Channel, Report, SeedRequest } from './lib/types'
import { MapView } from './ui/MapView'
import { RightPanel } from './ui/RightPanel'
import { TopBar } from './ui/TopBar'
import { useDemo } from './ui/useDemo'

function makeCallbackReport(channel: Channel, sender: string): Report {
  const transcript = '(silent — callback)'
  return {
    id: crypto.randomUUID(),
    channel,
    sender,
    at: Date.now(),
    audioUrl: null,
    transcript,
    x: {
      language: null,
      people: null,
      triage: 'GREY',
      vulnerability: [],
      vulnerability_note: null,
      hazard: null,
      need: null,
      landmark: null,
      relation: null,
      sector: null,
      status: 'open',
      confidence: 0,
      english: transcript,
      team: null,
      deceased: 0,
      empty: false,
      person: null,
      destination: null,
    },
  }
}

/**
 * Root Sanket emergency coordinator console combining map, controls, live mic, and Play demo.
 */
export default function App() {
  const [state, dispatch] = useReducer(reduce, undefined, () => initialState(seed as SeedRequest[], Date.now()))
  const [activeChannel, setActiveChannel] = useState<Channel | null>(null)
  const offline = typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('offline') === '1'

  const speakingRef = useRef(false)
  const drainingRef = useRef(false)
  const ttsAbortRef = useRef<AbortController | null>(null)
  const quietResolversRef = useRef<Array<() => void>>([])
  const outboxLenRef = useRef(state.outbox.length)
  const outboxRef = useRef(state.outbox)
  const senderSeqRef = useRef(0)
  outboxLenRef.current = state.outbox.length
  outboxRef.current = state.outbox

  const flushQuiet = useCallback(() => {
    if (outboxLenRef.current === 0 && !speakingRef.current && quietResolversRef.current.length > 0) {
      const resolvers = quietResolversRef.current.splice(0)
      resolvers.forEach(resolve => resolve())
    }
  }, [])

  useEffect(() => {
    if (state.outbox.length === 0) {
      flushQuiet()
      return
    }
    if (drainingRef.current) return
    drainingRef.current = true
    speakingRef.current = true
    const controller = new AbortController()
    ttsAbortRef.current = controller

    void (async () => {
      try {
        let idx = 0
        while (idx < outboxRef.current.length && !controller.signal.aborted) {
          const item = outboxRef.current[idx++]
          try {
            await speak(item, controller.signal)
          } catch {
            // Keep draining even if browser TTS is unavailable
          }
        }
      } finally {
        if (ttsAbortRef.current === controller) ttsAbortRef.current = null
        speakingRef.current = false
        drainingRef.current = false
        dispatch({ type: 'drainOutbox' })
      }
    })()
  }, [state.outbox, flushQuiet])

  const waitForQuiet = useCallback(async () => {
    await new Promise(resolve => setTimeout(resolve, 30))
    if (outboxLenRef.current === 0 && !speakingRef.current) return
    await new Promise<void>(resolve => {
      quietResolversRef.current.push(resolve)
    })
  }, [])

  const demo = useDemo(dispatch, waitForQuiet, offline, state)

  const handleMic = useCallback(async (channel: Channel) => {
    if (activeChannel !== null || demo.running) return
    setActiveChannel(channel)
    const sender = `${channel}-${++senderSeqRef.current}`
    try {
      const blob = await record({
        onSpeech: () => {
          ttsAbortRef.current?.abort()
        },
        onPrompt: () => {
          const controller = new AbortController()
          ttsAbortRef.current = controller
          void speak({ to: 'mic', lang: 'hi', text: silencePrompt('hi') }, controller.signal).catch(() => {})
        },
        onCallback: () => {
          dispatch({ type: 'report', report: makeCallbackReport(channel, sender) })
        },
      })
      if (blob) {
        const report = await toReport(blob, channel, sender, undefined, offline)
        dispatch({ type: 'report', report })
      }
    } catch {
      // Ignore microphone permission or device errors cleanly
    } finally {
      setActiveChannel(null)
    }
  }, [activeChannel, demo.running, offline])

  return (
    <div className="app-shell">
      <TopBar
        onMic={handleMic}
        onDemo={() => void demo.play()}
        activeChannel={activeChannel}
        demoRunning={demo.running}
        offline={offline}
      />
      <main className="main-layout">
        <MapView state={state} />
        <RightPanel state={state} dispatch={dispatch} />
      </main>
    </div>
  )
}
