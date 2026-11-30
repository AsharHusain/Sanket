import { renderToString } from 'react-dom/server'
import { expect, test } from 'vitest'
import { TopBar } from '../src/ui/TopBar'

const noop = () => {}

test('running demo shows step and progress', () => {
  const html = renderToString(<TopBar onMic={noop} onDemo={noop} demoRunning demoStep={4} demoTotal={12} />)
  expect(html).toContain('Step 04/12')
  expect(html).toContain('aria-label="Demo step 4 of 12"')
  expect(html).not.toContain('Play demo')
})

test('idle render', () => {
  const html = renderToString(<TopBar onMic={noop} onDemo={noop} />)
  expect(html).toContain('Play demo')
  expect(html).toContain('aria-label="Speak on a channel"')
})

test('active channel is pressed', () => {
  const html = renderToString(<TopBar onMic={noop} onDemo={noop} activeChannel="radio" />)
  expect(html).toMatch(/aria-pressed="true"[^>]*>(?:<i>02<\/i>)Rescue radio/)
  expect(html).toMatch(/aria-pressed="false"[^>]*>(?:<i>01<\/i>)Victim SOS/)
})

test('offline readout', () => {
  expect(renderToString(<TopBar onMic={noop} onDemo={noop} offline />)).toContain('Offline // scripted')
})

test('live readout names connected services, warns when none', () => {
  expect(renderToString(<TopBar onMic={() => {}} onDemo={() => {}} liveServices="Sarvam + Groq" />)).toContain('Live // Sarvam + Groq')
  expect(renderToString(<TopBar onMic={() => {}} onDemo={() => {}} liveServices="" />)).toContain('Keys not set')
  expect(renderToString(<TopBar onMic={() => {}} onDemo={() => {}} offline liveServices="" />)).toContain('Keys not set')
})
