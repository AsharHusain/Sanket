import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { extract } from './extract.ts';
import type { Channel, Lang } from '../src/lib/types.ts';
import { EXTRACTION_KEYS } from '../src/lib/extraction.ts';

const PORT = Number(process.env.PORT ?? 8787);
const HOST = process.env.HOST ?? '127.0.0.1';
const DIST = join(import.meta.dirname, '..', 'dist');
const MIME: Record<string, string> = { '.html':'text/html; charset=utf-8', '.js':'text/javascript', '.css':'text/css', '.json':'application/json', '.svg':'image/svg+xml', '.png':'image/png', '.wav':'audio/wav', '.woff2':'font/woff2', '.woff':'font/woff', '.ico':'image/x-icon' };
/** Serves the built frontend from dist/, falling back to index.html. */
async function serveStatic(pathname: string, res: import('node:http').ServerResponse) {
  const file = normalize(join(DIST, decodeURIComponent(pathname)));
  const target = file.startsWith(DIST + '/') && extname(file) ? file : join(DIST, 'index.html');
  try { const data = await readFile(target); res.writeHead(200, { 'content-type': MIME[extname(target)] ?? 'application/octet-stream' }); res.end(data); }
  catch { if (target.endsWith('index.html')) return json(res, 404, { error: 'Frontend not built: run npm run build' }); await serveStatic('/', res); }
}
const json = (res: import('node:http').ServerResponse, status: number, body: unknown) => { res.writeHead(status, { 'content-type': 'application/json; charset=utf-8' }); res.end(JSON.stringify(body)); };
async function body(req: import('node:http').IncomingMessage): Promise<Buffer> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  return Buffer.concat(chunks);
}
const lang = (code: unknown): Lang | null => {
  if (typeof code !== 'string') return null;
  const c = code.toLowerCase().split(/[-_]/)[0];
  const names: Record<string,Lang>={hindi:'hi',malayalam:'ml',bengali:'bn',english:'en'};
  return ['hi','ml','bn','en'].includes(c) ? c as Lang : names[c] ?? null;
};
async function keyterms(): Promise<string[]> {
  try {
    const [landmarkData,teamData] = await Promise.all(['data/landmarks.json','data/teams.json'].map(async path => JSON.parse(await readFile(new URL(`../${path}`, import.meta.url), 'utf8')) as unknown));
    const terms: string[] = [];
    if(Array.isArray(teamData)) for(const team of teamData) if(team && typeof team.callSign==='string') terms.push(team.callSign);
    if(Array.isArray(landmarkData)) for(const landmark of landmarkData) if(landmark) {
      if(landmark.names && typeof landmark.names==='object') terms.push(...Object.values(landmark.names).filter((x):x is string=>typeof x==='string'));
      if(Array.isArray(landmark.aliases)) terms.push(...landmark.aliases.filter((x:unknown):x is string=>typeof x==='string'));
    }
    return [...new Set(terms)].filter(s => s.length > 0 && s.length <= 64).slice(0, 50);
  } catch { return ['Alpha','Bravo','Charlie','temple','mandir','ambalam','school','palli koodam','church','palli']; }
}
async function llmHints(): Promise<string> {
  try {
    const [lms, teams] = await Promise.all(['data/landmarks.json','data/teams.json'].map(async path => JSON.parse(await readFile(new URL(`../${path}`, import.meta.url), 'utf8')) as Array<{names?:{en?:string};callSign?:string}>));
    return `Known landmarks (English names): ${lms.map(l => l.names?.en).filter(Boolean).join(', ')}. Rescue call signs: ${teams.map(t => t.callSign).filter(Boolean).join(', ')}.`;
  } catch { return 'Rescue call signs: Alpha, Bravo, Charlie.'; }
}
const extFor = (mime: string) => mime.includes('webm') ? 'webm' : mime.includes('wav') ? 'wav' : mime.includes('ogg') ? 'ogg' : mime.includes('mp4') ? 'm4a' : 'webm';
async function sarvamStt(audio: Buffer, mime: string, terms: string[]) {
  if (!process.env.SARVAM_API_KEY) throw new Error('SARVAM_API_KEY missing');
  const ext = extFor(mime);
  const form = new FormData();
  form.append('file', new Blob([new Uint8Array(audio).buffer as ArrayBuffer], { type: mime || 'audio/webm' }), `recording.${ext}`);
  form.append('model', 'saaras:v4');
  form.append('mode', 'transcribe');
  form.append('keyterms', JSON.stringify(terms));
  const r = await fetch('https://api.sarvam.ai/speech-to-text', { method: 'POST', headers: { 'api-subscription-key': process.env.SARVAM_API_KEY }, body: form });
  if (!r.ok) throw new Error(`Sarvam STT ${r.status}: ${await r.text()}`);
  return await r.json() as { transcript?: string; language_code?: string | null };
}
// Whisper over the OpenAI-compatible API: Groq's free tier first, then OpenAI.
const whisperProvider = () => process.env.GROQ_API_KEY
  ? { name: 'Groq', url: 'https://api.groq.com/openai/v1/audio/transcriptions', key: process.env.GROQ_API_KEY, model: 'whisper-large-v3' }
  : process.env.OPENAI_API_KEY
    ? { name: 'OpenAI', url: 'https://api.openai.com/v1/audio/transcriptions', key: process.env.OPENAI_API_KEY, model: 'whisper-1' }
    : null;
async function whisper(audio: Buffer, mime: string, terms: string[]) {
  const p = whisperProvider();
  if (!p) throw new Error('GROQ_API_KEY or OPENAI_API_KEY missing');
  const ext = extFor(mime);
  const form = new FormData();
  form.append('file', new Blob([new Uint8Array(audio).buffer as ArrayBuffer], { type: mime || 'audio/webm' }), `recording.${ext}`);
  form.append('model', p.model);
  form.append('response_format', 'verbose_json');
  form.append('prompt', terms.join(', '));
  const r = await fetch(p.url, { method: 'POST', headers: { Authorization: `Bearer ${p.key}` }, body: form });
  if (!r.ok) throw new Error(`${p.name} Whisper ${r.status}: ${await r.text()}`);
  return await r.json() as { text?: string; language?: string };
}
const REPORT_SCHEMA = { type: 'object', required: [...EXTRACTION_KEYS], properties: {
  language: { anyOf: [{ type:'string', enum:['hi','ml','bn','en'] },{type:'null'}] },
  people:{ anyOf:[{type:'integer',minimum:0},{type:'null'}] },
  triage:{type:'string',enum:['RED','YELLOW','GREEN','BLACK','GREY']},
  vulnerability:{type:'array',items:{type:'string',enum:['elderly','wheelchair','pregnant','child']}},
  vulnerability_note:{type:['string','null']},
  hazard:{type:['string','null']},
  need:{type:['string','null']},
  landmark:{type:['string','null']},
  relation:{anyOf:[{type:'string',enum:['behind','near','front','inside']},{type:'null'}]},
  sector:{anyOf:[{type:'integer',enum:[1,2,3,4]},{type:'null'}]},
  status:{type:'string',enum:['open','assigned','rescued']},
  confidence:{type:'number',minimum:0,maximum:1},
  english:{type:'string'},
  team:{type:['string','null']},
  deceased:{type:'integer',minimum:0},
  empty:{type:'boolean'},
  person:{anyOf:[{type:'object',required:['age_band','gender','clothing'],properties:{age_band:{anyOf:[{type:'string',enum:['child','adult','elderly']},{type:'null'}]},gender:{anyOf:[{type:'string',enum:['f','m']},{type:'null'}]},clothing:{type:'array',items:{type:'string'}}},additionalProperties:false},{type:'null'}]},
  destination:{type:['string','null']},
  }, additionalProperties:false };

async function anthropic(system: string, user: string): Promise<unknown> {
  const r = await fetch('https://api.anthropic.com/v1/messages', { method:'POST', headers:{'content-type':'application/json','x-api-key':process.env.ANTHROPIC_API_KEY!,'anthropic-version':'2023-06-01'}, body:JSON.stringify({model:process.env.ANTHROPIC_MODEL ?? 'claude-sonnet-5-5',max_tokens:1024,system,messages:[{role:'user',content:user}],tools:[{name:'report',description:'Extract a structured rescue report',input_schema:REPORT_SCHEMA}],tool_choice:{type:'tool',name:'report'}}) });
  if (!r.ok) throw new Error(`Anthropic ${r.status}: ${await r.text()}`);
  const data = await r.json() as {content?: Array<{type:string;input?:unknown}>};
  return data.content?.find(c => c.type === 'tool_use')?.input;
}

// Groq's free tier, OpenAI-compatible tool calling. Each model has its own 8K tokens/minute
// allowance, so a 429 moves on to the next model instead of failing the report.
const GROQ_MODELS = (process.env.GROQ_MODEL ?? 'openai/gpt-oss-120b,openai/gpt-oss-20b,qwen/qwen3.8-27b').split(',')
async function groq(system: string, user: string): Promise<unknown> {
  let last = 'no Groq model configured'
  for (const model of GROQ_MODELS) {
    const r = await fetch('https://api.groq.com/openai/v1/chat/completions', { method:'POST', headers:{'content-type':'application/json',Authorization:`Bearer ${process.env.GROQ_API_KEY}`}, body:JSON.stringify({model,temperature:0,messages:[{role:'system',content:system},{role:'user',content:user}],tools:[{type:'function',function:{name:'report',description:'Extract a structured rescue report',parameters:REPORT_SCHEMA}}],tool_choice:{type:'function',function:{name:'report'}}}) });
    if (r.status === 429) { last = `Groq ${model} rate-limited`; continue }
    if (r.status === 400) { const t = await r.text(); if (t.includes('tool_use_failed')) { last = `Groq ${model} produced an invalid report`; continue } throw new Error(`Groq ${model} 400: ${t}`) }
    if (!r.ok) throw new Error(`Groq ${model} ${r.status}: ${await r.text()}`);
    const data = await r.json() as {choices?: Array<{message?:{tool_calls?:Array<{function?:{arguments?:string}}>}}>};
    const args = data.choices?.[0]?.message?.tool_calls?.[0]?.function?.arguments;
    return args ? JSON.parse(args) : undefined;
  }
  throw new Error(last);
}

const llmName = () => process.env.ANTHROPIC_API_KEY ? 'Claude' : process.env.GROQ_API_KEY ? 'Groq' : null;
async function llm(system: string, user: string): Promise<unknown> {
  system += `\n${await llmHints()}`;
  if (process.env.ANTHROPIC_API_KEY) return anthropic(system, user);
  if (process.env.GROQ_API_KEY) return groq(system, user);
  throw new Error('ANTHROPIC_API_KEY or GROQ_API_KEY missing');
}
async function tts(text: string, language: Lang): Promise<Buffer> {
  if (!process.env.SARVAM_API_KEY) throw new Error('SARVAM_API_KEY missing');
  const speaker:Record<Lang,string>={hi:'shubh',ml:'shubh',bn:'rehan',en:'ratan'};
  const r = await fetch('https://api.sarvam.ai/text-to-speech', { method:'POST', headers:{'content-type':'application/json','api-subscription-key':process.env.SARVAM_API_KEY}, body:JSON.stringify({text,language_code:`${language}-IN`,model:'bulbul:v3',speaker:speaker[language],output_audio_codec:'wav'}) });
  if (!r.ok) throw new Error(`Sarvam TTS ${r.status}: ${await r.text()}`);
  const data = await r.json() as {audios?:string[]};
  if (!data.audios?.[0]) throw new Error('Sarvam TTS returned no audio');
  return Buffer.from(data.audios[0], 'base64');
}

const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url ?? '/', `http://${req.headers.host ?? 'localhost'}`);
    if (req.method === 'GET' && url.pathname === '/api/health') {
      const stt = [process.env.SARVAM_API_KEY && 'Sarvam', whisperProvider()?.name].filter(Boolean);
      return json(res, 200, { stt, llm: llmName(), tts: process.env.SARVAM_API_KEY ? 'Sarvam' : null });
    }
    if (req.method === 'GET' && !url.pathname.startsWith('/api/')) return serveStatic(url.pathname, res);
    if (req.method !== 'POST') return json(res, 405, { error: 'POST required' });
    if (url.pathname === '/api/stt') {
      const audio = await body(req);
      if (!audio.length) return json(res, 400, { error: 'Audio body is empty' });
      const mime = String(req.headers['content-type'] ?? 'audio/webm').split(';')[0];
      const terms = await keyterms();
      const errors: string[] = [];
      try {
        const result = await sarvamStt(audio, mime, terms);
        if (result.transcript?.trim()) return json(res, 200, { transcript: result.transcript, language: lang(result.language_code) });
        errors.push('Sarvam returned an empty transcript');
      } catch (e) { errors.push(e instanceof Error ? e.message : 'Sarvam failed'); } // falls back to Whisper
      try {
        const result = await whisper(audio, mime, terms);
        if (!result.text?.trim()) throw new Error('Whisper returned an empty transcript');
        const code = result.language?.toLowerCase();
        return json(res, 200, { transcript: result.text, language: lang(code) });
      } catch (e) { errors.push(e instanceof Error ? e.message : 'Whisper failed'); }
      return json(res, 502, { error: errors.join(' | ') });
    }
    if (url.pathname === '/api/extract') {
      const input = JSON.parse((await body(req)).toString('utf8')) as {transcript?:unknown;channel?:unknown;language?:unknown};
      if (typeof input.transcript !== 'string' || !['victim','radio','family','ask'].includes(String(input.channel)) || !(input.language === null || input.language === undefined || lang(input.language))) return json(res, 400, {error:'Invalid transcript, channel, or language'});
      const output = await extract(input.transcript, input.channel as Channel, lang(input.language), llm);
      return json(res, 200, output);
    }
    if (url.pathname === '/api/tts') {
      const input = JSON.parse((await body(req)).toString('utf8')) as {text?:unknown;lang?:unknown};
      if (typeof input.text !== 'string' || input.text.length < 1 || input.text.length > 2500 || !lang(input.lang)) return json(res, 400, {error:'Expected text (1–2500 chars) and lang hi/ml/bn/en'});
      try { const audio = await tts(input.text, lang(input.lang)!); res.writeHead(200, {'content-type':'audio/wav','content-length':audio.length}); res.end(audio); }
      catch (e) { json(res, 502, {error:e instanceof Error ? e.message : 'TTS failed'}); }
      return;
    }
    json(res, 404, {error:'Not found'});
  } catch (e) { json(res, 400, {error:e instanceof Error ? e.message : 'Bad request'}); }
});
server.listen(PORT, HOST, () => console.log(`Sanket listening on http://${HOST}:${PORT}`));
