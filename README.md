# Sanket — voice-first rescue map

Hackathon: India Runs on Voice (Scaler × Wispr Flow), https://hackos.scaler.com/wispr/
Tracks: Civic services · Healthcare · Education · Small business · Everyday access

Sanket ("signal") listens to rescue radio, victim helpline calls / WhatsApp voice notes and
family searches, and turns them into one live rescue map with spoken replies.

## Run it

```bash
docker compose up --build
```

Then open http://localhost:8787. No API keys are needed: without them the top bar shows
"Keys not set" and **Play demo** runs the scripted demo. For live voice, copy
`.env.example` to `.env`, fill in `SARVAM_API_KEY` and `GROQ_API_KEY` (both have free tiers),
and run the command again.

Without Docker (Node 24+): `npm ci && npm run dev`, then open http://localhost:5173
(`?offline=1` forces the scripted demo).

## Status
- [x] Round 1: Idea, Prompt, Impact submitted (29 Nov 2026) — texts in submissions/round1/
- [ ] Round 2 build (problem statement 27 Nov, due 29 Nov; shortlist 2 Dec)
- [ ] Finale on campus, 13 Dec

## Key differentiators (vs Scanner Command, DeepSDR, EdgeTriage, CCAD AI)
1. "Rescued, stop forwarding" — closes the request and voice-replies to the original sender
2. Landmark geocoding without addresses ("mandir ke peeche"), confidence rings
3. Cross-language merge + relay (Malayalam victim ↔ Hindi NDRF team)
4. Family voice search against rescue reports (human-confirmed)
5. Auto-escalation on mentioned deaths; drill mode for daily use

## Evidence used
- Kerala 2018: 45,587 requests, ~25% duplicates, 54,933 volunteers (Kerala SDMA crowdsourcing paper)
- Chengannur: 2,000 of 4,000 requests were repeats (The Hindu)
- Balasore 2023: 150+ bodies unidentified, families searched across hospitals (Telegraph, Indian Express)
- Bengaluru stampede 2025: 3:25 PM event, commissioner told 5:30 PM (D'Cunha commission coverage)
- 13.8 crore 60+ (MoSPI 2021), 2.68 crore PwD, 45.5% illiterate (Census 2011/PIB), PwD disaster mortality 2x (NIDM), ~1,600 flood deaths/yr (NDMA)

## TODO
- Verify Malayalam demo line: "Ambalathinte purakile veettil moonu peru kudungi"
- Record demo clips (every quoted line in 2-prompt.txt) with rain/static
