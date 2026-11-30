import { describe, it, expect, vi, afterEach } from 'vitest';
import { toReport, createUploader } from '../src/lib/pipeline.ts';
import { silenceTracker } from '../src/lib/recorder.ts';
import { GREY_EXTRACTION } from '../server/extract.ts';

afterEach(() => vi.unstubAllGlobals());
const tick = () => new Promise(r => setTimeout(r, 0));
const fixture = { transcript: 'fixture words', x: { ...GREY_EXTRACTION('fixture words'), triage: 'RED' as const } };

describe('toReport', () => {
  it('returns the fixture extraction when fetch rejects', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('down')));
    const r = await toReport(new Blob(['a']), 'victim', 'me', fixture as never);
    expect(r.x).toBe(fixture.x);
    expect(r.transcript).toBe('fixture words');
  });
  it('never calls fetch when offline with a fixture', async () => {
    const f = vi.fn();
    vi.stubGlobal('fetch', f);
    const r = await toReport(new Blob(['a']), 'victim', 'me', fixture as never, true);
    expect(r.x).toBe(fixture.x);
    expect(f).not.toHaveBeenCalled();
  });
});

describe('createUploader', () => {
  it('queues on TypeError and drains on online', async () => {
    const online = new EventTarget();
    let fail = true;
    const send = vi.fn(async () => { if (fail) throw new TypeError('offline'); });
    const u = createUploader(send, online);
    await u.upload(new Blob(['a']), 'victim');
    expect(u.pending()).toBe(1);
    fail = false;
    online.dispatchEvent(new Event('online'));
    await tick();
    expect(u.pending()).toBe(0);
  });
  it('rethrows non-TypeErrors', async () => {
    const u = createUploader(async () => { throw new Error('bad'); }, new EventTarget());
    await expect(u.upload(new Blob(['a']), 'victim')).rejects.toThrow('bad');
    expect(u.pending()).toBe(0);
  });
});

describe('silenceTracker', () => {
  const mk = () => silenceTracker({ stopAfterMs: 2000, noSpeechMs: 8000, threshold: 0.05 });
  it('stops 2s after speech', () => {
    const t = mk();
    expect(t(0.5, 0)).toBe('continue');
    expect(t(0, 2000)).toBe('stop');
  });
  it('prompts once at 8s of silence', () => {
    const t = mk();
    t(0, 0);
    expect(t(0, 8000)).toBe('prompt');
    expect(t(0, 8100)).toBe('continue');
  });
  it('calls back at 16s of silence', () => {
    const t = mk();
    t(0, 0);
    expect(t(0, 16000)).toBe('callback');
  });
});
