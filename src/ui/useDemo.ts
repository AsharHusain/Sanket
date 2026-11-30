import { useCallback, useRef, useState } from 'react'
import type { Dispatch } from 'react'
import script from '../../demo/script.json'
import seed from '../../demo/seed.json'
import { resolveAction } from '../lib/demo'
import { toReport } from '../lib/pipeline'
import type { Action, SeedRequest, State, Step } from '../lib/types'

const delay = (ms: number) => new Promise<void>(resolve => setTimeout(resolve, ms))

/** Each beat stays on screen at least this long, so the demo is watchable even with no audio. */
export const MIN_STEP_MS = 4000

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
 * Fetches an audio clip, rejecting non-OK or HTML SPA fallback responses.
 */
export async function fetchClip(url: string): Promise<{ blob: Blob; hasClip: boolean }> {
  try {
    const res = await fetch(url)
    const ct = res.headers.get('content-type') ?? ''
    if (res.ok && !ct.toLowerCase().includes('text/html')) {
      return { blob: await res.blob(), hasClip: true }
    }
  } catch {
    // Fall back to empty wav blob when clips are absent
  }
  return { blob: new Blob([], { type: 'audio/wav' }), hasClip: false }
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
  const [step, setStep] = useState(0)
  const runningRef = useRef(false)
  const stateRef = useRef(state)
  stateRef.current = state

  const play = useCallback(async () => {
    if (runningRef.current) return
    runningRef.current = true
    setRunning(true)
    try {
      const t0 = Date.now()
      dispatch({ type: 'reset', seed: seed as SeedRequest[], now: t0 })
      await waitForQuiet()
      const steps = script as Step[]
      for (const [i, step] of steps.entries()) {
        setStep(i + 1)
        const stepStart = Date.now()
        if ('clip' in step) {
          const { blob, hasClip } = await fetchClip(`/demo/clips/${step.clip}`)
          if (hasClip) await playAudioBlob(blob)
          const report = await toReport(blob, step.channel, step.sender, step.fixture, offline)
          dispatch({ type: 'report', report: { ...report, at: t0 } })
          await waitForQuiet()
        } else {
          await delay(1500)
          const action = resolveAction(stateRef.current, step)
          if (action) dispatch(action)
          else console.warn('demo: skipped', step)
          await waitForQuiet()
        }
        await delay(Math.max(0, MIN_STEP_MS - (Date.now() - stepStart)))
      }
    } finally {
      runningRef.current = false
      setStep(0)
      setRunning(false)
    }
  }, [dispatch, offline, waitForQuiet])

  return { running, play, step, total: (script as Step[]).length }
}
