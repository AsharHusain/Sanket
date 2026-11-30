import type { Channel, Extraction, Lang } from '../src/lib/types.ts';
import { EXTRACTION_KEYS, LANGS, TRIAGES, VULNS, greyExtraction } from '../src/lib/extraction.ts';

export const GREY_EXTRACTION = greyExtraction;

const sectors = [1, 2, 3, 4];
const has = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const nullableString = (v: unknown) => v === null || typeof v === 'string';

export function validate(o: unknown): Extraction | null {
  if (!has(o)) return null;
  if (EXTRACTION_KEYS.some(k => !(k in o))) return null;
  if (!(o.language === null || LANGS.includes(String(o.language)))) return null;
  if (!(o.people === null || (Number.isInteger(o.people) && (o.people as number) >= 0))) return null;
  if (!TRIAGES.includes(String(o.triage)) || !Array.isArray(o.vulnerability) || !o.vulnerability.every(v => VULNS.includes(String(v)))) return null;
  if (!nullableString(o.vulnerability_note) || !nullableString(o.hazard) || !nullableString(o.need) || !nullableString(o.landmark) || !nullableString(o.team) || !nullableString(o.destination)) return null;
  if (!(o.relation === null || ['behind','near','front','inside'].includes(String(o.relation)))) return null;
  if (!(o.sector === null || sectors.includes(Number(o.sector)))) return null;
  if (!['open','assigned','rescued'].includes(String(o.status)) || typeof o.confidence !== 'number' || o.confidence < 0 || o.confidence > 1) return null;
  if (typeof o.english !== 'string' || !Number.isInteger(o.deceased) || (o.deceased as number) < 0 || typeof o.empty !== 'boolean') return null;
  if (!(o.person === null || (has(o.person) && (o.person.age_band === null || ['child','adult','elderly'].includes(String(o.person.age_band))) && (o.person.gender === null || ['f','m'].includes(String(o.person.gender))) && Array.isArray(o.person.clothing) && o.person.clothing.every(x => typeof x === 'string')))) return null;
  return o as unknown as Extraction;
}

export async function extract(transcript: string, channel: Channel, language: Lang | null, call: (system: string, user: string) => Promise<unknown>): Promise<Extraction> {
  const system = `Extract a rescue report from the ${channel} transcript. Caller language: ${language ?? 'unknown'}. Numbers in every language count equally. Keep confidence low for fragments/static. Translate the transcript into english. Keep vulnerability_note in caller language, at most 5 words. Sector must only be set if spoken aloud. Set empty=true for a report that says nobody is there. Clothing must be lowercase English tokens. If the place is one of the known landmarks listed below, set landmark to that landmark's English name exactly (e.g. temple, school); otherwise give just the place noun, without relation words. Set team to the rescue call sign (Alpha, Bravo, Charlie) when the speaker names one. Fill person whenever a specific individual is described (age_band, gender, clothing tokens such as green, saree). For rescue-team radio: status is rescued when people were taken out, evacuated or sent somewhere (e.g. 'nikal liye', 'bacha liya', 'hospital bheji'), with triage GREEN and destination set to where they were taken; a person found but not yet out (e.g. 'ek aadmi mila') is status open, triage YELLOW. triage is never null: RED life at risk, YELLOW trapped but stable, GREEN rescued or safe, BLACK deceased, GREY only for unclear audio. Confidence: 0.8–1 when the count and the place are clearly stated, 0.5–0.7 when one is missing, below 0.4 only for static or fragments. Return every required field in the report schema.`;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const raw = await call(system, transcript)
      const result = validate(raw)
      if (result) return result
      console.warn(`extract: attempt ${attempt + 1} returned an invalid report`, JSON.stringify(raw)?.slice(0, 300))
    } catch (e) { console.warn(`extract: attempt ${attempt + 1} failed:`, e instanceof Error ? e.message.slice(0, 300) : e) }
  }
  return { ...greyExtraction(transcript), language }; // keep the STT language so replies stay in the caller's tongue
}
