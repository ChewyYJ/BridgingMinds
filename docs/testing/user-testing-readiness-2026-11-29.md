# User-testing readiness — 29 November 2026

Status: the hardened build is deployed. Core web flows passed; use a small supervised pilot and complete the voice/billing checks below before a wider release. This is not a guarantee of a fixed maximum invoice or a native iOS/Android certification.

## Verification and changes

- API regression suite: 468 tests, 464 passed, 4 optional checks skipped, no failures. Covers authentication/ownership, consent, deletion/export, private recordings, daily practice, coaching, reading, debate/judging, rewards, per-account quotas, concurrent admission, Singapore reset, expired Pro grants, shared capacity, guest blocking and waitlist privacy/idempotency.
- Three opt-in live Supabase checks passed separately, including the new concurrent $2 reservation test: private direct upload/owner playback/account deletion, and concurrent persistence/row locking across two database connections. The latter now also proves that six competing practice requests admit only two and roll back denied request units. Synthetic records were cleaned up.
- Production dollar guard: verified through the ChatGPT Sites domain after rollout. A depleted budget returned HTTP 429 / plan_service_capacity before live dispatch, preserved all personal voice/debate allowance, and used zero AI request units. The synthetic account was deleted.
- Production smoke: both published domains returned HTTP 200 with valid OpenAI configuration and Supabase storage. The deployed decoder rejected a 181-second, 41,253-byte Ogg recording with HTTP 422; AI request usage stayed zero and all three transcription allowances remained. Synthetic production accounts/objects were deleted. Production model names and the shared 40-unit cap were verified.
- Real media suite: all 8 passed. Actual WebM/Opus, Ogg/Opus, MP3, fragmented AAC/MP4, ordinary M4A and stereo WAV decode successfully. Corrupt and overlong compressed media are rejected. A real AAC upload passes through private reading jobs without additional XP.
- Browser: 11 checks passed across the three current pilot flows, seven room flows and one tournament flow. Tournament covers preparation persistence, automatic voice end, server judging, rewards without duplicate credit, history and reports. Also covers topic wheel including failure recovery; daily planning/recording/processing/feedback/rewards; exhausted Free allowance and persisted Pro waitlist; all 7 room flows including mobile/touch, stale drafts, purchases, sign-out and account deletion. These use synthetic accounts and offline providers.
- Browser test expectations were updated for the current wheel step, collapsed speaking notes and debate record navigation; old labels did not represent application failures.
- Lint, TypeScript and web export checked. Paid provider calls are replaced by offline fixtures. No live provider scoring accuracy or pronunciation accuracy is certified by these tests.

Fixed during audit:

1. Transcription now decodes the actual recording before paid admission, rejects recordings over 180 seconds, and sends only the validated mono 16 kHz WAV stream. A small compressed upload cannot conceal hours of audio. Invalid audio spends no plan credit.
2. A bundled server-side FFmpeg binary is installed and included in the Vercel function, instead of assuming the deployment has an executable on PATH. An explicit FFMPEG_PATH remains supported.
3. Example-reading character reservations include the Inworld steering prefix and match the text actually submitted.
4. Text requests are bounded to 65,536 UTF-8 bytes including schemas/history. Output limits already range from 450 to 6,000 tokens. No automatic paid retries are added.
5. Live-call monitoring ends calls on reported model/output escalation, limits response starts to one per ten reserved seconds on average, and retries failed provider hangups three times. These are reactive safeguards, not proof that a malicious direct WebRTC client or a failed provider hangup cannot incur extra spend.
6. Updated @vercel/functions to 3.12.0, reducing the production dependency audit from 11 findings (7 high) to 7 findings (3 high, 4 moderate). Remaining router decoder and Expo build-tool transitive findings need a separately verified compatible upgrade; no forced Expo major upgrade was attempted. Existing server URL validation rejects malformed percent escapes before routing.

## Maximum admitted usage per account per Singapore day

| Resource | Free | Pro |
|---|---:|---:|
| Distinct AI practice assessments | 2 | 10 |
| Distinct debates, text and live shared | 1 | 3 |
| Voice per call | 120 seconds | 180 seconds |
| Total reserved live time | 120 seconds | 540 seconds |
| Extra coaching requests | 2 | 10 |
| Transcriptions | 3 | 15 |
| Maximum duration per transcription/reading assessment | 180 seconds | 180 seconds |
| Transcription audio, if all attempts use maximum duration | 9 minutes | 45 minutes |
| New example readings | 1 | 5 |
| Standalone generated speech, including reading steering text | 3,000 characters | 15,000 characters |
| Internal AI request units (failures count too) | 12 | 60 |

A complete debate judgment reserves three request units before its two or three model calls. A failed/retried reading can consume another request unit on the same practice; up to three retries are allowed per reading job. Cached successful results do not redispatch or spend capacity. These internal units are not avatar Coins and are not a dollar wallet.

All ordinary accounts are Free. Pro subscription checkout is not active; joining the waitlist neither charges nor upgrades an account.

Shared service limits: US$2 in conservative USD reservations, 40 AI request units, 1,200 reserved live seconds (20 minutes), and 20,000 standalone TTS characters each day. These apply across all accounts/server instances and can stop a user before their own allowance is exhausted. The shared 40-unit limit also bounds a Pro account below its nominal 60-unit allowance. Multiple signups do not bypass these shared caps, but per-account quotas cannot identify one person using multiple accounts.

## Provider pricing and cost

USD, before tax, hosting, Supabase, storage/egress or any provider subscription fees. List prices checked against primary sources on 29 November 2026. Inworld uses the higher On-Demand rate here; the actual account tier and balance have not been independently verified.

| Provider/model | Published billing basis |
|---|---|
| OpenAI gpt-6-luna (text coaching/judging) | $0.10 per million input tokens, $0.50 per million output tokens |
| OpenAI gpt-transcribe | $0.0045 per audio minute |
| OpenAI gpt-audio-1.5 (reading assessment) | $32 per million input audio tokens; text $2.50 input / $10 output per million |
| Inworld TTS-2 | $25 per million characters |
| Inworld STT 1 | $0.15 per hour |
| Inworld openai/gpt-4o-mini | $0.15 input / $0.60 output per million text tokens |

Sources: [Luna](https://developers.openai.com/api/docs/models/gpt-6-luna), [Transcribe](https://developers.openai.com/api/docs/models/gpt-transcribe), [Audio](https://developers.openai.com/api/docs/models/gpt-audio-1.5), [Inworld pricing](https://inworld.ai/pricing), [Inworld model pricing](https://inworld.ai/models/openai-gpt-4o-mini), [Inworld billing details](https://docs.inworld.ai/portal/billing).

### Parts with a directly calculable limit

- Standalone TTS: Free 3,000 × $25/1M = **$0.075/day**; Pro 15,000 × $25/1M = **$0.375/day**. Live agent speech is separate and is not covered by this character counter.
- Transcription: Free 9 × $0.0045 = **$0.0405/day**; Pro 45 × $0.0045 = **$0.2025/day**, assuming one billed duration per admitted call and the configured model/rates.
- Live STT at reserved duration: Free 2 minutes = approximately **$0.005/day**; Pro 9 minutes = approximately **$0.0225/day**, excluding rounding, streams still running after hangup failure, TTS and LLM cost.
- Shared standalone TTS: 20,000 characters = **$0.50/day**.

Reading assessment cost = input audio tokens × $32/1M + input text tokens × $2.50/1M + output text tokens × $10/1M. Each response is capped at 2,600 output text tokens, or $0.026 in output charges. Audio minutes must not be priced at the much cheaper transcription rate.

### Planning estimates, explicitly not invoice caps

For long normal use without repeated provider failures, allow approximately **$0.50 per Free user/day** and **$2.50 per Pro user/day** as padded planning estimates. Over 30 fully active days that is approximately $15 and $75 respectively. Actual ordinary short practice is expected to cost less; these are calculations, not measured production invoices or a proposed subscription price.

Illustrative calculation for the Free estimate: two three-minute reading assessments, $0.10 maximum text-work allowance, the full standalone TTS/transcription limits, and about $0.06 for the two-minute live debate. Reading uses an assumed 10 input audio tokens/second and 4,000 text input tokens per call: each is about $0.094 including maximum output, giving a total around $0.46 before rounding up to $0.50. The tokenization assumption is an estimate; measure gpt-audio-1.5 usage on representative real recordings before treating it as a budget bound. One read-aloud plus one Spin & Speak is cheaper than two audio assessments.

The Pro illustration uses ten such reading assessments, a padded $0.60 for text work, $0.375 standalone TTS, $0.2025 transcription and approximately $0.30 live voice: about $2.42, rounded to $2.50. Shared service caps can reduce the obtainable usage. Do not multiply a per-user estimate by unlimited users and ignore the shared cap.

Retries and failed provider calls can raise these estimates. A Free account can dispatch up to eight reading assessments across two saved practices (first attempt plus three retries each), subject to its 12-unit total. Pro can use up to the shared 40-unit service budget. Voice TTS bills generated characters, including already-synthesized interrupted speech, and each agent turn bills conversation input again. A time limit alone does not prove a dollar maximum.

## Remaining release checks

- A real microphone/end-to-end Inworld call and confirmed provider hangup at the Free deadline have not been exercised by the offline fixtures. iOS Safari permissions/audio playback and native builds also need device testing.
- A fixed maximum dollar cost per user **cannot honestly be guaranteed yet**. WebRTC session settings can be changed client-side; the new monitor reacts after provider events arrive. Hangup can fail, and provider usage/rounding has billing lag. Conservative pre-dispatch USD reservations are now implemented; a server-controlled transport and independent provider billing enforcement/reconciliation are still needed for a stronger actual-dollar guarantee.
- The user approved US$2/day across all users. A shared conservative admission ledger now enforces that amount in reservations; see [the configured reservation rates](../freemium.md#us2-daily-pilot-reservation-budget). Actual provider-side enforcement and Inworld auto-reload still need verification. No billing settings were changed during this audit. OpenAI now documents a distinct **Enforce a hard limit** switch; spend alerts alone do not block requests, and even hard-limit enforcement can slightly overshoot while state propagates: [official OpenAI documentation](https://developers.openai.com/api/docs/guides/spend-limits).
- Keep the initial test cohort small and scheduled: 40 shared AI units can support only a few heavy users per day; 20 live minutes allows at most ten fully reserved Free calls. Exhaustion is intentional cost protection, not a promise that every registered user will receive their full allowance that day.
