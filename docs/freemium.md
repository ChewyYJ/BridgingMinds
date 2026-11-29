# User-testing allowances

Free accounts receive 2 AI practice assessments and 1 debate per Singapore service day. Live voice debates stop after at most 120 seconds. Read Aloud and Spin & Speak share the assessment allowance; text and voice debate share the debate allowance. Reading, self-review, recordings already saved, rooms, and existing feedback remain accessible when AI capacity is exhausted.

Registered accounts are required before dispatching paid provider requests. Guest previews cannot spend provider credits. The account ID owns its counters: editing a profile, timezone, or plan-looking field cannot refresh an allowance. Signup/login throttles and service-wide budgets also remain in force.

| Daily limit | Free | Pro |
| --- | ---: | ---: |
| AI practice assessments | 2 | 10 |
| Debates | 1 | 3 |
| Maximum seconds per live debate | 120 | 180 |
| Total live voice seconds reserved | 120 | 540 |
| Optional coach requests | 2 | 10 |
| Transcriptions | 3 | 15 |
| New example readings | 1 | 5 |
| Generated speech characters | 3,000 | 15,000 |
| AI model request units | 12 | 60 |

These are admission limits, not measured learning targets or dollar guarantees. Pro is bounded too. Entitlements are read only from the server-owned `plan_entitlements` table and expire at `valid_until`; profile fields cannot grant Pro. Payment checkout and automatic subscription activation require the separately provisioned Stripe integration. Until it is connected, all ordinary users remain Free and the app offers no working purchase button.

## Service-wide protection

`AI_DAILY_REQUEST_LIMIT` defaults to **40** model request units per day across all users. A full debate review reserves three units before the judge starts, covering its two or three model calls. Inworld live sessions have a separate `PILOT_DAILY_VOICE_SECONDS` cap of **1,200 seconds** (20 minutes reserved per day). `PILOT_DAILY_TTS_CHARACTERS` defaults to **20,000 characters**. These controls bound admitted workload; provider pricing, failed requests and hangup/network behavior can affect actual charges. Provider-side spending limits are an additional independent control.

Counters and feature reservations are persisted in PostgreSQL, transactionally checked, and shared across server instances. They reset at **00:00 Asia/Singapore** and do not follow the user's editable timezone. A service-cap rejection rolls back the associated user counters. Successful cached responses and already-generated reading audio require no new quota. Once a provider request is dispatched, the request/character budget remains spent even if the provider fails; retrying the same assessment reuses the practice slot but spends another bounded request unit. A voice start reserves its full allowed duration, including a failed connection attempt, to avoid repeated setup attempts escaping the cost cap. Daily habits and rewards still require the existing validated completions.

The plan policy replaces legacy five-per-week and daily-speaking provider allowances when enabled. Constructor-only `enforcePlanLimits` controls isolated tests; it is never accepted in a request. Offline provider-free fixtures retain their previous behavior. Hosted deployments enable plan limits automatically; local development does too when real provider keys are loaded.

## Persistence and rollout

Apply `202611290001_plan_limits.sql` before shipping this code. Both new tables have RLS and revoke browser-role access. Account deletion cascades their user-owned rows. Existing sessions, attempts, and recordings are preserved.

Tests cover concurrent admission, restart durability, the Singapore reset boundary, guest blocking, server-owned/expired Pro grants, weighted global budgets, TTS retries, provider dispatch denial, and profile-based upgrade attempts. All provider calls in these tests are offline fixtures.

## Pro waitlist

Home → Explore Pro and Settings show the Pro benefits and a **Join Pro waitlist** button for registered accounts. Guests are prompted to create a free account or sign in. The authenticated `/api/pro/waitlist` endpoint records only the current account ID and its first join timestamp. Repeated or concurrent joins preserve one row and the original timestamp. Joining does not grant Pro, use AI credits, charge a payment, or send email. Users can leave the waitlist; account deletion removes their entry. Their own join timestamp is included in their account export.

Interest is stored in Supabase under `mindgarden.pro_waitlist`, protected by RLS with browser-role access revoked. Apply `202611290002_pro_waitlist.sql` before deploying this feature. In the Supabase SQL Editor, the owner can count active interested accounts:

```sql
SELECT COUNT(*) AS interested_users FROM mindgarden.pro_waitlist;
```

To see the registered users and join dates (owner/admin access only):

```sql
SELECT u.email, w.created_at AS joined_at
FROM mindgarden.pro_waitlist AS w
JOIN mindgarden.users AS u ON u.id = w.user_id
ORDER BY w.created_at DESC;
```

No public endpoint exposes the waitlist count or other users' details.

## Readiness audit and cost estimates

See [the 29 November user-testing audit](testing/user-testing-readiness-2026-11-29.md) for verified flows, the exact admitted workload, pricing calculations and remaining release checks. The audit distinguishes workload quotas from dollar guarantees; live voice requires an independent provider billing safeguard. Transcription now rejects audio over 180 seconds before paid admission, and standalone reading synthesis counts steering characters as well as passage text.

## US$2 daily pilot reservation budget

The approved production setting is `PILOT_DAILY_BUDGET_USD=2`, shared across all users and OpenAI/Inworld actions, resetting at midnight Singapore time. This adds a transactional USD admission ledger in `rate_limits`; existing per-account and shared workload limits remain active.

Before dispatch, reserve $0.25 per reading audio assessment, $0.02 per text/transcription request, $0.06 for a complete multi-call debate judgment, $0.25 per reserved voice minute, and $25 per million standalone TTS characters including steering text. Failed dispatches retain the reservation; successful cached results do not dispatch again. Concurrent requests cannot reserve over $2. Denied actions roll back personal quotas and return the existing saved-work capacity message. Deployment/restart does not reset the ledger; first activation conservatively seeds from earlier shared request/voice/TTS counters for that Singapore day.

These are conservative reservations, **not a reconciled provider invoice or a guaranteed actual $2 billing ceiling**. Inworld live usage, interrupted generations and hangup failures can differ from the estimate. Other applications sharing a provider key are outside this app's ledger. Verify provider-side enforcement and Inworld auto-reload separately. The app fails startup if an enabled budget uses model settings outside the reviewed pricing profile.

Because reservations include a buffer, testers may reach capacity before the providers actually bill $2. The user-facing notice does not promise that upgrading to Pro bypasses shared capacity. Account deletion does not refund shared budget.
