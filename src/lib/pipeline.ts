import type { Channel, Extraction, Lang, Report, Spoken, Step } from './types.ts';
import { cleanRadio } from './text.ts';

function grey(transcript: string): Extraction {
  return { language:null, people:null, triage:'GREY', vulnerability:[], vulnerability_note:null, hazard:null, need:null, landmark:null, relation:null, sector:null, status:'open', confidence:0, english:transcript, team:null, deceased:0, empty:false, person:null, destination:null };
}
const newId = () => globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`;

export async function toReport(blob: Blob, channel: Channel, sender: string, fixture?: Extract<Step, { clip: string }>['fixture'], offline = false): Promise<Report> {
  const audioUrl = URL.createObjectURL(blob);
  const fallback = (transcript = fixture?.transcript ?? '(unintelligible audio)'): Report => ({ id:newId(), channel, sender, at:Date.now(), audioUrl, transcript, x:fixture?.x ?? grey(transcript) });
  if (offline && fixture) return fallback();
  try {
    const stt = await fetch(`/api/stt?channel=${encodeURIComponent(channel)}`, { method:'POST', headers:{'content-type':blob.type || 'application/octet-stream'}, body:blob });
    if (!stt.ok) throw new Error(`STT failed (${stt.status})`);
    const speech = await stt.json() as {transcript?:string; language?:Lang | null};
    if (typeof speech.transcript !== 'string' || !speech.transcript.trim()) throw new Error('STT returned no transcript');
    const transcript = speech.transcript;
    const forExtraction = channel === 'radio' ? cleanRadio(transcript).text : transcript;
    const extracted = await fetch('/api/extract', { method:'POST', headers:{'content-type':'application/json'}, body:JSON.stringify({ transcript:forExtraction, channel, language:speech.language ?? null }) });
    if (!extracted.ok) throw new Error(`Extraction failed (${extracted.status})`);
    const x = await extracted.json() as Extraction;
    return { id:newId(), channel, sender, at:Date.now(), audioUrl, transcript, x };
  } catch {
    return fallback();
  }
}

export function createUploader(send: (b: Blob, c: Channel) => Promise<void>, online: EventTarget): { upload(b: Blob, c: Channel): Promise<void>; pending(): number } {
  // ponytail: in-memory queue, lost on reload; IndexedDB if field use needs it
  const queue: Array<{blob:Blob; channel:Channel}> = [];
  let draining = false;
  async function drain() {
    if (draining) return;
    draining = true;
    try {
      while (queue.length) {
        try { await send(queue[0].blob, queue[0].channel); queue.shift(); }
        catch (e) { if (!(e instanceof TypeError)) queue.shift(); else break; }
      }
    } finally { draining = false; }
  }
  online.addEventListener('online', () => { void drain(); });
  return {
    async upload(blob, channel) {
      try { await send(blob, channel); }
      catch (e) { if (e instanceof TypeError) { queue.push({blob,channel}); return; } throw e; }
    },
    pending: () => queue.length,
  };
}

const browserLang: Record<Lang,string> = { hi:'hi-IN', ml:'ml-IN', bn:'bn-IN', en:'en-IN' };
export async function speak(item: Spoken, signal?: AbortSignal): Promise<void> {
  if (signal?.aborted) return;
  let audio: HTMLAudioElement | undefined;
  try {
    const response = await fetch('/api/tts', { method:'POST', headers:{'content-type':'application/json'}, body:JSON.stringify({text:item.text,lang:item.lang}), signal });
    if (!response.ok) throw new Error(`TTS failed (${response.status})`);
    const blob = await response.blob();
    if (signal?.aborted) return;
    audio = new Audio(URL.createObjectURL(blob));
    await new Promise<void>((resolve, reject) => {
      const cleanup = () => signal?.removeEventListener('abort', abort);
      const abort = () => { audio?.pause(); cleanup(); resolve(); };
      audio!.addEventListener('ended', () => { cleanup(); resolve(); }, { once:true });
      audio!.addEventListener('error', () => { cleanup(); reject(new Error('Audio playback failed')); }, { once:true });
      signal?.addEventListener('abort', abort, { once:true });
      void audio!.play().catch(err => { cleanup(); reject(err); });
    });
  } catch (e) {
    if (signal?.aborted) return;
    if (!('speechSynthesis' in window)) throw e;
    await new Promise<void>(resolve => {
      let finished = false;
      const finish = () => {
        if (finished) return;
        finished = true;
        signal?.removeEventListener('abort', abort);
        resolve();
      };
      const utterance = new SpeechSynthesisUtterance(item.text);
      utterance.lang = browserLang[item.lang];
      utterance.onend = finish;
      utterance.onerror = finish;
      const abort = () => { speechSynthesis.cancel(); finish(); };
      if (signal?.aborted) { finish(); return; }
      signal?.addEventListener('abort', abort, { once:true });
      speechSynthesis.speak(utterance);
    });
  } finally {
    if (audio?.src.startsWith('blob:')) URL.revokeObjectURL(audio.src);
  }
}
