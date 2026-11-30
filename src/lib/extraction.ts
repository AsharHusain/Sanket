import type { Extraction } from './types.ts';

export const EXTRACTION_KEYS = ['language','people','triage','vulnerability','vulnerability_note','hazard','need','landmark','relation','sector','status','confidence','english','team','deceased','empty','person','destination'] as const;
export const LANGS = ['hi', 'ml', 'bn', 'en'];
export const TRIAGES = ['RED', 'YELLOW', 'GREEN', 'BLACK', 'GREY'];
export const VULNS = ['elderly', 'wheelchair', 'pregnant', 'child'];

export function greyExtraction(transcript: string): Extraction {
  return { language: null, people: null, triage: 'GREY', vulnerability: [], vulnerability_note: null, hazard: null, need: null, landmark: null, relation: null, sector: null, status: 'open', confidence: 0, english: transcript, team: null, deceased: 0, empty: false, person: null, destination: null };
}
