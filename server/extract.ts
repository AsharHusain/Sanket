import type { Channel, Extraction, Lang } from '../src/lib/types.ts';

const langs = ['hi', 'ml', 'bn', 'en'];
const triages = ['RED', 'YELLOW', 'GREEN', 'BLACK', 'GREY'];
const vulns = ['elderly', 'wheelchair', 'pregnant', 'child'];
const sectors = [1, 2, 3, 4];
const has = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const nullableString = (v: unknown) => v === null || typeof v === 'string';

export function validate(o: unknown): Extraction | null {
  if (!has(o)) return null;
  const keys = ['language','people','triage','vulnerability','vulnerability_note','hazard','need','landmark','relation','sector','status','confidence','english','team','deceased','empty','person','destination'];
  if (keys.some(k => !(k in o))) return null;
  if (!(o.language === null || langs.includes(String(o.language)))) return null;
  if (!(o.people === null || (Number.isInteger(o.people) && (o.people as number) >= 0))) return null;
  if (!triages.includes(String(o.triage)) || !Array.isArray(o.vulnerability) || !o.vulnerability.every(v => vulns.includes(String(v)))) return null;
  if (!nullableString(o.vulnerability_note) || !nullableString(o.hazard) || !nullableString(o.need) || !nullableString(o.landmark) || !nullableString(o.team) || !nullableString(o.destination)) return null;
  if (!(o.relation === null || ['behind','near','front','inside'].includes(String(o.relation)))) return null;
  if (!(o.sector === null || sectors.includes(Number(o.sector)))) return null;
  if (!['open','assigned','rescued'].includes(String(o.status)) || typeof o.confidence !== 'number' || o.confidence < 0 || o.confidence > 1) return null;
  if (typeof o.english !== 'string' || !Number.isInteger(o.deceased) || (o.deceased as number) < 0 || typeof o.empty !== 'boolean') return null;
  if (!(o.person === null || (has(o.person) && (o.person.age_band === null || ['child','adult','elderly'].includes(String(o.person.age_band))) && (o.person.gender === null || ['f','m'].includes(String(o.person.gender))) && Array.isArray(o.person.clothing) && o.person.clothing.every(x => typeof x === 'string')))) return null;
  return o as unknown as Extraction;
}

export function GREY_EXTRACTION(transcript: string): Extraction {
  return { language: null, people: null, triage: 'GREY', vulnerability: [], vulnerability_note: null, hazard: null, need: null, landmark: null, relation: null, sector: null, status: 'open', confidence:  0, english: transcript, team: null, deceased: 0, empty: false, person: null, destination: null };
}

export async function extract(transcript: string, channel: Channel, language: Lang | null, call: (system: string, user: string) => Promise<unknown>): Promise<Extraction> {
  const system = `Extract a rescue report from the ${channel} transcript. Caller language: ${language ?? 'unknown'}. Numbers in every language count equally. Keep confidence low for fragments/static. Translate the transcript into english. Keep vulnerability_note in caller language, at most 5 words. Sector must only be set if spoken aloud. Set empty=true for a report that says nobody is there. Clothing must be lowercase English tokens. Keep the speaker's spoken landmark. Return every required field in the report schema.`;
  for (let attempt = 0; attempt < 2; attempt++) {
    try { const result = validate(await call(system, transcript)); if (result) return result; } catch { /* retry once */ }
  }
  return GREY_EXTRACTION(transcript);
}
