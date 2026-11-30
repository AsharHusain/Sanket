import { readFile, mkdir, writeFile, rm } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { basename, resolve } from 'node:path';
import type { Lang } from '../src/lib/types.ts';

type Clip = { clip:string; channel:'victim'|'radio'|'family'|'ask'; fixture:{transcript:string;x:{language:Lang|null}} };
type ScriptStep = Clip | {action:string;landmark:string};
const root = resolve(import.meta.dirname, '..');
const scriptPath = resolve(root, 'demo/script.json');
const outDir = resolve(root, 'public/demo/clips');
const baseUrl = process.env.TTS_URL ?? 'http://127.0.0.1:8787/api/tts';

const script = JSON.parse(await readFile(scriptPath, 'utf8')) as ScriptStep[];
const clips = script.filter((step): step is Clip => 'clip' in step);
if (!clips.length) throw new Error(`No clip steps found in ${scriptPath}`);
await mkdir(outDir, { recursive:true });

for (const step of clips) {
  const response = await fetch(baseUrl, { method:'POST', headers:{'content-type':'application/json'}, body:JSON.stringify({text:step.fixture.transcript.replace(/\[[^\]]*\]/g, ' ').replace(/\s+/g, ' ').trim(),lang:step.fixture.x.language ?? 'hi'}) });
  if (!response.ok) throw new Error(`TTS failed for ${step.clip}: ${response.status} ${await response.text()}`);
  const voice = resolve(outDir, `${step.clip}.voice.wav`);
  const target = resolve(outDir, basename(step.clip));
  await writeFile(voice, Buffer.from(await response.arrayBuffer()));
  try {
    let filter: string;
    if (step.channel === 'ask') {
      execFileSync('ffmpeg', ['-y','-i',voice,'-ac','1','-ar','22050',target], {stdio:'inherit'});
    } else if (step.channel === 'radio') {
      filter = '[0:a]highpass=f=300,lowpass=f=3400[voice];anoisesrc=color=white:amplitude=0.08[noise];[voice][noise]amix=inputs=2:duration=first[static];anoisesrc=color=white:amplitude=0.08:d=0.4,asplit=2[before][after];[before][static][after]concat=n=3:v=0:a=1[out]';
      execFileSync('ffmpeg', ['-y','-i',voice,'-filter_complex',filter,'-map','[out]','-ac','1','-ar','22050',target], {stdio:'inherit'});
    } else {
      filter = '[0:a]lowpass=f=2500[voice];anoisesrc=color=pink:amplitude=0.15[rain];[voice][rain]amix=inputs=2:duration=first[out]';
      execFileSync('ffmpeg', ['-y','-i',voice,'-filter_complex',filter,'-map','[out]','-ac','1','-ar','22050',target], {stdio:'inherit'});
    }
  } finally { await rm(voice, {force:true}); }
  console.log(`Wrote ${target}`);
}
console.log(`Generated ${clips.length} demo clips.`);
