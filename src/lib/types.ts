export type Lang = 'hi' | 'ml' | 'bn' | 'en';
export type Channel = 'victim' | 'radio' | 'family' | 'ask';
export type Triage = 'RED' | 'YELLOW' | 'GREEN' | 'BLACK' | 'GREY';
export type Vuln = 'elderly' | 'wheelchair' | 'pregnant' | 'child';
export type Relation = 'behind' | 'near' | 'front' | 'inside' | null;
export type SectorId = 1 | 2 | 3 | 4;
export interface Person { age_band: 'child' | 'adult' | 'elderly' | null; gender: 'f' | 'm' | null; clothing: string[] } // lowercase English tokens
export interface Extraction {
  language: Lang | null; people: number | null; triage: Triage; vulnerability: Vuln[];
  vulnerability_note: string | null; // caller's language, ≤5 words, e.g. "दादी चल नहीं सकती"
  hazard: string | null; need: string | null;
  landmark: string | null; relation: Relation; sector: SectorId | null; // landmark as spoken; sector only if said aloud
  status: 'open' | 'assigned' | 'rescued'; confidence: number; // 0..1
  english: string; team: string | null; deceased: number; empty: boolean;
  person: Person | null; destination: string | null;
}
export interface Report { id: string; channel: Channel; sender: string; at: number; audioUrl: string | null; transcript: string; x: Extraction }
export interface Landmark { id: string; sector: SectorId; lat: number; lng: number; names: Record<Lang, string>; aliases: string[] }
export interface Request {
  id: string; reportIds: string[]; senders: { reportId: string; lang: Lang }[];
  landmarkId: string | null; sector: SectorId | null; lat: number; lng: number; ringM: 50 | 300 | 600;
  people: number; triage: Triage; vulnerability: Vuln[]; deceased: number;
  status: 'open' | 'assigned' | 'rescue_pending' | 'rescued'; team: string | null; createdAt: number;
}
export interface Alert { id: string; kind: 'contradiction' | 'possible_duplicate' | 'count_mismatch'; reportIds: string[]; landmarkId: string }
export interface Spoken { to: string /* reportId or team call sign */; lang: Lang; text: string }
export interface Match { id: string; familyReportId: string; reportId: string; score: number; reasons: string[]; confirmed: boolean }
export interface State {
  reports: Report[]; requests: Request[]; alerts: Alert[]; matches: Match[];
  outbox: Spoken[]; spoken: Spoken[]; // outbox = pending; spoken = append-only log of drained items
  notified: number; lastBySender: Record<string, string>; // sender → requestId
  flashSector: SectorId | null;
}
export type Action =
  | { type: 'report'; report: Report } | { type: 'relay'; requestId: string } | { type: 'confirmRescue'; requestId: string }
  | { type: 'correct'; requestId: string; people: number; lang: Lang } | { type: 'confirmDeath'; requestId: string }
  | { type: 'confirmMatch'; matchId: string } | { type: 'drainOutbox' }
  | { type: 'reset'; seed: SeedRequest[]; now: number };
export type SeedRequest = Omit<Request, 'id' | 'createdAt' | 'reportIds' | 'senders'> & { ageMin: number };
export type Step =
  | { clip: string; channel: Channel; sender: string; fixture: { transcript: string; x: Extraction } }
  | { action: 'relay' | 'confirmRescue' | 'confirmMatch'; landmark: string };
