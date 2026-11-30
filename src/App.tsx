import { useCallback, useEffect, useReducer, useRef, useState } from 'react'
import seed from '../demo/seed.json'
import { greyExtraction } from './lib/extraction'
import { createUploader, speak, toReport } from './lib/pipeline'
import { record } from './lib/recorder'
import { silencePrompt } from './lib/replies'
import { initialState, isGrey, reduce } from './lib/store'
import { isCorrection } from './lib/text'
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
    x: greyExtraction(transcript),
  }
}

/**
 * Root Sanket emergency coordinator console combining map, controls, live mic, and Play demo.
 */
export default function App() {
  const [state, dispatch] = useReducer(reduce, undefined, () => initialState(seed as SeedRequest[], Date.now()))
  if (import.meta.env.DEV) (window as unknown as { __sanket: unknown }).__sanket = state // QA hook, dev builds only
  const [activeChannel, setActiveChannel] = useState<Channel | null>(null)
  const forcedOffline = typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('offline') === '1'
  const [liveServices, setLiveServices] = useState<string | null>(null)
  const offline = forcedOffline || liveServices === '' // no API keys → scripted demo
  useEffect(() => {
    if (forcedOffline) return
    fetch('/api/health')
      .then(r => r.json() as Promise<{ stt: string[]; llm: string | null; tts: string | null }>)
      .then(h => setLiveServices([...new Set([...h.stt, h.llm, h.tts].filter(Boolean))].join(' + ')))
      .catch(() => setLiveServices(''))
  }, [forcedOffline])

  const speakingRef = useRef(false)
  const drainingRef = useRef(false)
  const ttsAbortRef = useRef<AbortController | null>(null)
  const quietResolversRef = useRef<Array<() => void>>([])
  const outboxLenRef = useRef(state.outbox.length)
  const outboxRef = useRef(state.outbox)
  const senderSeqRef = useRef(0)
  const nextSender = (channel: Channel) => `${channel}-${++senderSeqRef.current}`
  const lastVictimSenderRef = useRef<string | null>(null)
  const uploaderRef = useRef<ReturnType<typeof createUploader> | null>(null)
  outboxLenRef.current = state.outbox.length
  outboxRef.current = state.outbox

  const dispatchReport = useCallback((report: Report) => {
    let nextReport = report
    if (report.channel === 'victim') {
      const grey = isGrey(report)
      if (isCorrection(report.transcript) && lastVictimSenderRef.current) {
        nextReport = { ...report, sender: lastVictimSenderRef.current }
      } else if (!grey && !isCorrection(report.transcript)) {
        lastVictimSenderRef.current = report.sender
      }
    }
    dispatch({ type: 'report', report: nextReport })
  }, [])

  useEffect(() => () => ttsAbortRef.current?.abort(), [])

  useEffect(() => {
    if (typeof window === 'undefined' || uploaderRef.current) return
    uploaderRef.current = createUploader(async (blob, channel) => {
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        throw new TypeError('offline')
      }
      const sender = nextSender(channel)
      const report = await toReport(blob, channel, sender, undefined, false)
      if (isGrey(report) && typeof navigator !== 'undefined' && !navigator.onLine) {
        if (report.audioUrl && typeof URL.revokeObjectURL === 'function') {
          URL.revokeObjectURL(report.audioUrl)
        }
        throw new TypeError('offline')
      }
      dispatchReport(report)
    }, window)
  }, [dispatchReport])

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
    try {
      const blob = await record({
        onSpeech: () => {
          ttsAbortRef.current?.abort()
        },
        onPrompt: () => {
          ttsAbortRef.current?.abort()
          const controller = new AbortController()
          ttsAbortRef.current = controller
          void speak({ to: 'mic', lang: 'hi', text: silencePrompt('hi') }, controller.signal).catch(() => {})
        },
        onCallback: () => {
          const sender = nextSender(channel)
          dispatch({ type: 'report', report: makeCallbackReport(channel, sender) })
        },
      })
      if (blob) {
        if (!offline && uploaderRef.current) {
          await uploaderRef.current.upload(blob, channel)
        } else {
          const sender = nextSender(channel)
          const report = await toReport(blob, channel, sender, undefined, offline)
          dispatchReport(report)
        }
      }
    } catch {
      // Ignore microphone permission or device errors cleanly
    } finally {
      setActiveChannel(null)
    }
  }, [activeChannel, demo.running, dispatchReport, offline])

  return (
    <div className="app-shell">
      <TopBar
        onMic={handleMic}
        onDemo={() => { ttsAbortRef.current?.abort(); void demo.play() }}
        activeChannel={activeChannel}
        demoRunning={demo.running}
        demoStep={demo.step}
        demoTotal={demo.total}
        offline={offline}
        liveServices={liveServices}
      />
      <main className="main-layout">
        <MapView state={state} />
        <RightPanel state={state} dispatch={dispatch} />
      </main>
      <div className="scanlines" aria-hidden="true" />
    </div>
  )
}
