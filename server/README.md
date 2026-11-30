# Voice API

Run with Node 24+ and `node --env-file=.env server/index.ts`. The server binds to `127.0.0.1:8787` by default; set `PORT` to override. It reads `SARVAM_API_KEY`, `OPENAI_API_KEY`, and `ANTHROPIC_API_KEY` only in the server process.

## Sarvam endpoints used (checked 30 Nov 2026)

- STT: `POST https://api.sarvam.ai/speech-to-text`, `multipart/form-data`, fields `file`, `model=saaras:v4`, `mode=transcribe`, and `keyterms`. Response fields are `transcript` and `language_code`. Sarvam documents automatic language detection and keyterm prompting for Saaras v4, up to 50 terms of 64 characters each; landmarks and call signs are passed as keyterms.
- TTS: `POST https://api.sarvam.ai/text-to-speech`, JSON fields `text`, `language_code`, `model=bulbul:v3`, a language-compatible `speaker` (`shubh` for Hindi/Malayalam, `rehan` for Bengali, `ratan` for English), and `output_audio_codec=wav`. The JSON response contains base64 audio in `audios[0]`, returned by this service as `audio/wav`.

Sarvam STT failures and empty transcripts fall back to OpenAI `whisper-1`, with landmarks and call signs passed through its `prompt` field. Unsupported detected languages map to `null`.

References: [Sarvam STT REST API](https://docs.sarvam.ai/api/api-guides-tutorials/speech-to-text/rest-api), [Sarvam TTS REST API](https://docs.sarvam.ai/api/api-guides-tutorials/text-to-speech/rest-api).
