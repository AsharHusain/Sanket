import { useCallback, useRef, useState } from 'react'
import type { Dispatch } from 'react'
import script from '../../demo/script.json'
import { resolveAction } from '../lib/demo'
import { toReport } from '../lib/pipeline'
import type { Action, State, Step } from '../lib/types'

const delay = (ms: number) => new Promise<void>(resolve => setTimeout(resolve, ms))

async function playAudioBlob(blob: Blob): Promise<void> {
  if (typeof Audio === 'undefined' || blob.size === 0) return
  const url = URL.createObjectURL(blob)
  try {
    const audio = new Audio(url)
    await new Promise<void>(resolve => {
      audio.addEventListener('ended', () => resolve(), { once: true })
      audio.addEventListener('error', () => resolve(), { once: true })
      void audio.play().catch(() => resolve())
    })
  } finally {
    URL.revokeObjectURL(url)
  }
}

/**
 * Drives the scripted Play demo sequence step-by-step against live app state.
 */
export function useDemo(
  dispatch: Dispatch<Action>,
  waitForQuiet: () => Promise<void>,
  offline: boolean,
  state: State,
) {
  const [running, setRunning] = useState(false)
  const runningRef = useRef(false)
  const stateRef = useRef(state)
  stateRef.current = state

  const play = useCallback(async () => {
    if (runningRef.current) return
    runningRef.current = true
    setRunning(true)
    try {
      for (const step of script as Step[]) {
        if ('clip' in step) {
          let blob = new Blob([], { type: 'audio/wav' })
          let hasClip = false
          try {
            const res = await fetch(`/demo/clips/${step.clip}`)
            if (res.ok) {
              blob = await res.blob()
              hasClip = true
            }
          } catch {
            // Fall back to empty wav blob when clips are absent
          }
          if (hasClip) await playAudioBlob(blob)
          const report = await toReport(blob, step.channel, step.sender, step.fixture, offline)
          dispatch({ type: 'report', report })
          await waitForQuiet()
        } else {
          await delay(1500)
          dispatch(resolveAction(stateRef.current, step))
          await waitForQuiet()
        }
      }
    } finally {
      runningRef.current = false
      setRunning(false)
    }
  }, [dispatch, offline, waitForQuiet])

  return { running, play }
}
