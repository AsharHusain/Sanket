export type SilenceResult = 'continue' | 'stop' | 'prompt' | 'callback';
export function silenceTracker(opts: { stopAfterMs: number; noSpeechMs: number; threshold: number }): (rms: number, t: number) => SilenceResult {
  let startT: number | undefined;
  let lastSpeechT: number | undefined;
  let prompted = false;
  return (rms, t) => {
    startT ??= t;
    if (rms >= opts.threshold) { lastSpeechT = t; return 'continue'; }
    if (lastSpeechT !== undefined) return t - lastSpeechT >= opts.stopAfterMs ? 'stop' : 'continue';
    const elapsed = t - startT;
    if (elapsed >= opts.noSpeechMs * 2) return 'callback';
    if (elapsed >= opts.noSpeechMs && !prompted) { prompted = true; return 'prompt'; }
    return 'continue';
  };
}

export async function record(on: { onSpeech(): void; onPrompt(): void; onCallback(): void }): Promise<Blob | null> {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { noiseSuppression: true, echoCancellation: true } });
  const context = new AudioContext();
  const source = context.createMediaStreamSource(stream);
  const analyser = context.createAnalyser();
  analyser.fftSize = 512;
  source.connect(analyser);
  const recorder = new MediaRecorder(stream);
  const chunks: BlobPart[] = [];
  recorder.addEventListener('dataavailable', e => { if (e.data.size) chunks.push(e.data); });
  const done = new Promise<Blob | null>((resolve, reject) => {
    let settled = false;
    let heardSpeech = false;
    const finish = (result: Blob | null) => {
      if (settled) return;
      settled = true;
      clearInterval(timer);
      if (recorder.state !== 'inactive') {
        recorder.addEventListener('stop', () => {
          stream.getTracks().forEach(track => track.stop());
          void context.close();
          resolve(result === null ? null : (chunks.length ? new Blob(chunks, { type: recorder.mimeType || 'audio/webm' }) : result));
        }, { once:true });
        recorder.stop();
        return;
      }
      stream.getTracks().forEach(track => track.stop());
      void context.close();
      resolve(result);
    };
    recorder.addEventListener('error', () => { if (!settled) { settled = true; clearInterval(timer); stream.getTracks().forEach(track => track.stop()); void context.close(); reject(new Error('Audio recording failed')); } });
    const samples = new Uint8Array(analyser.fftSize);
    const started = performance.now();
    const tracker = silenceTracker({ stopAfterMs: 2000, noSpeechMs: 8000, threshold: 0.05 });
    const timer = setInterval(() => {
      analyser.getByteTimeDomainData(samples);
      let sum = 0;
      for (const sample of samples) { const v = (sample - 128) / 128; sum += v * v; }
      const result = tracker(Math.sqrt(sum / samples.length), performance.now() - started);
      if (!heardSpeech && result === 'continue' && Math.sqrt(sum / samples.length) >= 0.05) { heardSpeech = true; on.onSpeech(); }
      if (result === 'prompt') on.onPrompt();
      if (result === 'stop') finish(new Blob());
      if (result === 'callback') { on.onCallback(); finish(null); }
    }, 100);
    recorder.start();
  });
  return done;
}
