# Inworld live debate

The Arena now uses Inworld Realtime over WebRTC. After the stance wheel and preparation, the learner starts the microphone once. Inworld STT with `semantic_vad` detects end-of-turn, automatically creates the opponent response, and allows interruptions. No Send button or opening/rebuttal/closing steps are shown. The UI has a countdown, Mute and End debate; expiry stops the mic and call before generating feedback.

## Configuration

Set server-only environment variables in `.env.local`, then restart `npm run dev`:

- `INWORLD_API_KEY`: Base64 credential from the Inworld Portal, with Realtime API access. Never use an `EXPO_PUBLIC_` prefix.
- `INWORLD_REALTIME_MODEL`: defaults to `openai/gpt-4o-mini`, accessed through Inworld.
- `INWORLD_VOICE_ID`: defaults to `Ashley`.
- `INWORLD_TTS_MODEL`: defaults to `inworld-tts-2`.

The independent judge configuration supplies end-of-debate feedback through a judge and devil's advocate review (see below). Missing judge credentials use the existing unscored local fallback. Missing Inworld credentials disable Start live debate explicitly; the app does not substitute a manual recording flow and label it live.

## Judge and devil's advocate

After the call ends, the configured OpenAI model runs in separate roles:

1. **Judge:** scores both sides on relevance, claim clarity, reasoning, examples, rebuttal and coherence. Every numeric score must cite an exact quote from the correct speaker.
2. **Devil's advocate:** checks the assessment against the transcript for missed evidence, inconsistent standards, AI-favouring bias and unsupported uncertainty. Each material objection requires a verified transcript quote.
3. **Final judge, when needed:** resolves every objection explicitly and rechecks an uncertain assessment even when the reviewer raised no objections. A challenge can be accepted or rejected; the reviewer cannot directly change the outcome.

The server validates quotes, speaker ownership, rebuttal chronology, rubric coverage and review resolutions, then computes the result using the existing equal weights and two-point draw margin. Low-quality answers can receive low scores without making the entire match uncertain. Genuinely insufficient evidence, unusable transcripts and interrupted calls still cannot produce a competitive result; they now have concrete explanations. An unavailable or invalid reviewer leaves completion retryable rather than publishing an unchecked verdict.

New result details and history reports include a compact **Judge + Devil’s advocate** section. Existing saved verdicts are not silently rewritten. The roles use separate calls to the same configured model, not independent human judges or independently trained models. This provides a second check, not a guarantee of correctness. A review uses two calls, or three when final adjudication is needed; the existing saved final evaluation is reused if reward persistence must be retried.

Validation: `node --test tests/debate-review.test.mjs tests/debate.test.mjs tests/debate-api.test.mjs`; UI review coverage: `tests/debate-review.spec.ts`.

## Transport and integrity

Authenticated signaling is proxied by the app server; the browser receives an SDP answer and ICE configuration, never the API key. A server sideband WebSocket records completed Inworld transcript events. Client-submitted transcripts, scores and models are not accepted. The user's saved stance determines the opposite AI stance. The API rate-limits call creation, checks microphone consent and uses a database lease to prevent simultaneous calls for the same account.

Only final transcript text is persisted; this integration does not save raw voice recordings. Truncated/interrupted AI items are omitted rather than treating unheard text as evidence. Technical disconnects mark the result uncertain and do not award a competitive win or loss. Very short calls receive an unscored explanation. End requests and completion rewards are idempotent; opening the report does not grant rewards again.

The server timer and browser countdown share a persisted deadline. Reloading never resets it. On leaving the page the browser stops microphone tracks and requests server hangup. Server expiry remains a fallback if that request cannot arrive. Transcripts already received survive a disconnected client.

## Hosting and compatibility

Local/persistent Node servers allow five-minute debates. The existing Vercel function has a 300-second maximum; on Vercel the call duration is four minutes to reserve time for setup, sideband draining and shutdown. `waitUntil` keeps the sideband request alive within that bound. End-of-match judging is a separate request. A longer production debate needs a longer-lived backend or an appropriate function-duration configuration; no deployment has been performed.

WebRTC currently runs in supported desktop and mobile browsers. Native Expo screens show a browser-only notice; no unsupported native WebRTC module was added. Browser autoplay restrictions expose an Enable opponent audio control when needed. Real credentials and actual microphone/audio latency still need a live-device check. Automated tests use synthetic Inworld signaling/sideband events and exercise countdown expiry, server-owned transcripts, authorization and completion.

The earlier saved-reply Inworld TTS endpoints remain compatible for existing consumers, but the live Arena does not use that recording/transcription/TTS sequence.

## Audio playback and turn timing

The browser primes one attached, inline audio element from the Start/Allow click before asynchronous setup, then reuses it for the remote WebRTC track. If browser sound permissions still block playback, **Enable opponent audio** retries it directly from a user gesture. Ending or leaving removes the player and stops the microphone.

The speaking indicator follows received audio energy rather than `response.done`: generation can finish while several seconds of voice remain to play. Turn detection keeps semantic VAD and explicitly sets a 400 ms minimum silence and 1,200 ms maximum silence fallback; these are detection thresholds, not guaranteed end-to-end latency. Opponent instructions favour one concrete counterargument in one or two short sentences.

`tests/realtime-audio.spec.ts` covers gesture-based audio activation, blocked playback recovery, speaking indicators after generation completes, and player cleanup. Live checks should stream speech **and trailing silence**, wait for the entire opponent audio, then send a second spoken turn; stopping the synthetic audio source immediately can trigger the provider's inactivity timeout instead of normal turn detection.

Official references:
- https://docs.inworld.ai/realtime/connect/webrtc
- https://docs.inworld.ai/realtime/connect/call-control
- https://docs.inworld.ai/realtime/usage/using-realtime-models

### Background-noise tuning

The microphone requests mono audio, echo cancellation and noise suppression, with automatic gain control disabled so pauses do not boost room noise. Browsers can ignore unsupported capture constraints. The Inworld speech/silence VAD cutoff is explicitly 0.50 (previously 0.30), independent of the existing 400–1,200 ms end-of-turn silence settings. Automatic replies and genuine speech interruptions remain enabled.

This is sensitivity tuning, not speaker identification: nearby conversations can still count as speech, and very quiet or distant voices may be harder to detect. Validate with normal and quiet speech, keyboard/fan noise and speaker playback on the target device. Automated capture/configuration checks cannot certify real-room noise rejection. These settings apply when starting a new live call.
