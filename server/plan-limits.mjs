import { randomUUID } from "node:crypto";
import { transaction } from "./database.mjs";
export const PLAN_LIMITS = Object.freeze({
  free: Object.freeze({
    feedback: 2,
    debates: 1,
    coaching: 2,
    transcriptions: 3,
    samples: 1,
    ttsCharacters: 3000,
    aiRequests: 12,
    voiceSeconds: 120,
    voicePerCall: 120,
  }),
  pro: Object.freeze({
    feedback: 10,
    debates: 3,
    coaching: 10,
    transcriptions: 15,
    samples: 5,
    ttsCharacters: 15000,
    aiRequests: 60,
    voiceSeconds: 540,
    voicePerCall: 180,
  }),
});
const labels = {
  feedback: "AI practices",
  debates: "debates",
  coaching: "AI coach requests",
  transcriptions: "transcriptions",
  samples: "example readings",
  ttsCharacters: "generated voice",
  aiRequests: "AI requests",
  voiceSeconds: "live voice time",
};
export function serviceDay(instant = Date.now()) {
  const day = new Date(instant + 8 * 3600000).toISOString().slice(0, 10);
  return {
    day,
    resetsAt: new Date(
      Date.parse(day + "T00:00:00Z") + 86400000 - 8 * 3600000,
    ).toISOString(),
  };
}
const fail = (message, code = "plan_limit", status = 429, details = {}) =>
  Object.assign(new Error(message), { status, code, ...details });
export function createPlanService({
  db,
  enabled = false,
  clock = Date.now,
  globalVoiceSeconds = 1200,
  globalTtsCharacters = 20000,
  dailyBudgetUsd = 0,
} = {}) {
  const dailyBudgetMicros = Math.round(dailyBudgetUsd * 1e6);
  if (!Number.isFinite(dailyBudgetUsd) || dailyBudgetUsd < 0 ||
      !Number.isSafeInteger(dailyBudgetMicros) || (dailyBudgetUsd > 0 && dailyBudgetMicros < 1))
    throw new TypeError("Daily pilot budget must be a nonnegative USD amount.");
  for (const n of [globalVoiceSeconds, globalTtsCharacters])
    if (!Number.isSafeInteger(n) || n < 1)
      throw new TypeError("Service budgets must be positive integers.");
  async function snapshot(uid, instant = clock()) {
    const { day, resetsAt } = serviceDay(instant);
    const user = await db
      .prepare("SELECT email FROM users WHERE id=?")
      .get(uid);
    if (!user) throw fail("Please sign in again.", "plan_account_missing", 401);
    const entitlement = await db
      .prepare("SELECT plan,valid_until FROM plan_entitlements WHERE user_id=?")
      .get(uid);
    const tier =
      entitlement?.plan === "pro" &&
      entitlement.valid_until &&
      Date.parse(entitlement.valid_until) > instant
        ? "pro"
        : "free";
    const waitlist = await db.prepare("SELECT created_at FROM pro_waitlist WHERE user_id=?").get(uid);
    const limits = PLAN_LIMITS[tier];
    const rows = await db
      .prepare(
        "SELECT feature,SUM(units) AS used FROM plan_usage WHERE user_id=? AND service_day=? GROUP BY feature",
      )
      .all(uid, day);
    const used = Object.fromEntries(
      rows.map((r) => [r.feature, Number(r.used)]),
    );
    return {
      tier,
      enabled,
      accountRequired: !user.email,
      waitlistJoinedAt: waitlist?.created_at || null,
      resetsAt,
      limits,
      used,
      remaining: Object.fromEntries(
        Object.entries(limits)
          .filter(([k]) => k !== "voicePerCall")
          .map(([k, v]) => [k, Math.max(0, v - (used[k] || 0))]),
      ),
    };
  }
  async function charge(
    uid,
    features,
    { globalVoice = 0, globalTts = 0, spendMicros = 0 } = {},
  ) {
    if (!enabled) return;
    return transaction(db, async () => {
      if (!(await db.lockUser(uid)))
        throw fail("Please sign in again.", "plan_account_missing", 401);
      const instant = clock(),
        state = await snapshot(uid, instant),
        { day } = serviceDay(instant);
      if (state.accountRequired)
        throw fail(
          "Create a free account or sign in to use AI. Your saved practice is still available.",
          "plan_account_required",
          403,
        );
      if (dailyBudgetMicros && spendMicros) {
        // Integer microdollars, shared across accounts and server instances.
        // Seed from pre-rollout counters so a deploy cannot grant a fresh $2.
        const budgetKey = `pilot-global:budget-usd-micros:${day}`;
        if (!(await db.prepare("SELECT count FROM rate_limits WHERE key=?").get(budgetKey))) {
          const earlier = await db.prepare("SELECT key,count FROM rate_limits WHERE key IN (?,?,?)").all(
            `provider-day:${day}`, `pilot-global:voice-seconds:${day}`, `pilot-global:tts-characters:${day}`);
          const previous = Object.fromEntries(earlier.map(r => [r.key, Number(r.count)]));
          const seed = Math.min(dailyBudgetMicros,
            (previous[`provider-day:${day}`] || 0) * 250000 +
            Math.ceil((previous[`pilot-global:voice-seconds:${day}`] || 0) * 1e6 / 240) +
            (previous[`pilot-global:tts-characters:${day}`] || 0) * 25);
          await db.prepare("INSERT INTO rate_limits(key,count,window_end) VALUES(?,?,?) ON CONFLICT(key) DO NOTHING")
            .run(budgetKey, seed, Date.now() + 2 * 86400000);
        }
        const reserved = await db.consumeRateLimit(budgetKey, dailyBudgetMicros, 2 * 86400000, spendMicros);
        if (!reserved.allowed)
          throw fail(
            "AI is at its pilot capacity today. Your work is saved; please try again after midnight Singapore time.",
            "plan_service_capacity", 429, { resetsAt: state.resetsAt });
      }
      for (const { feature, key = randomUUID(), units = 1 } of features) {
        if (
          !Number.isSafeInteger(units) ||
          units < 1 ||
          !(feature in state.limits) ||
          feature === "voicePerCall"
        )
          throw new TypeError("Invalid usage reservation.");
        if (
          await db
            .prepare(
              "SELECT units FROM plan_usage WHERE user_id=? AND service_day=? AND feature=? AND resource_key=?",
            )
            .get(uid, day, feature, key)
        )
          continue;
        if ((state.used[feature] || 0) + units > state.limits[feature])
          throw fail(
            `You’ve reached your ${state.tier === "pro" ? "Pro" : "Free"} allowance for ${labels[feature]}. It resets at midnight Singapore time. Your work is saved.`,
            "plan_limit",
            429,
            { feature, resetsAt: state.resetsAt },
          );
        await db
          .prepare(
            "INSERT INTO plan_usage(user_id,service_day,feature,resource_key,units,created_at) VALUES(?,?,?,?,?,?)",
          )
          .run(uid, day, feature, key, units, new Date(instant).toISOString());
        state.used[feature] = (state.used[feature] || 0) + units;
      }
      for (const [feature, units, max] of [
        ["voice-seconds", globalVoice, globalVoiceSeconds],
        ["tts-characters", globalTts, globalTtsCharacters],
      ]) {
        // Each dispatched generation/call spends capacity, even on a provider failure.
        if (units) {
          const r = await db.consumeRateLimit(
            `pilot-global:${feature}:${day}`,
            max,
            2 * 86400000,
            units,
          );
          if (!r.allowed)
            throw fail(
              "AI is at its pilot capacity today. Your work is saved; please try again after midnight Singapore time.",
              "plan_service_capacity",
              429,
              { resetsAt: state.resetsAt },
            );
        }
      }
      return state;
    });
  }
  async function admitAI(
    uid,
    { sessionId, attemptId, kind = "practice" } = {},
  ) {
    if (!enabled) return;
    const features = [
      { feature: "aiRequests", units: kind === "debate_judge" ? 3 : 1 },
    ];
    if (kind === "speech" || kind === "evaluation")
      features.push({
        feature: "feedback",
        key: attemptId || sessionId || randomUUID(),
      });
    else if (kind === "transcription")
      features.push({ feature: "transcriptions" });
    else {
      const session = sessionId
        ? await db
            .prepare("SELECT mode FROM sessions WHERE id=? AND user_id=?")
            .get(sessionId, uid)
        : null;
      if (session?.mode === "ai_debate_v1")
        features.push({ feature: "debates", key: sessionId });
      else features.push({ feature: "coaching" });
    }
    // Conservative admission reservations, not a provider invoice ledger.
    // No refund on provider failure: a timed-out request may still be billed.
    return charge(uid, features, { spendMicros: kind === "speech" ? 250000 : kind === "debate_judge" ? 60000 : 20000 });
  }
  async function admitTts(uid, { resourceKey, characters, sample = false }) {
    return charge(
      uid,
      [
        ...(sample ? [{ feature: "samples", key: resourceKey }] : []),
        { feature: "ttsCharacters", units: characters },
      ],
      { globalTts: characters, spendMicros: characters * 25 },
    );
  }
  async function voiceDuration(uid, maximum) {
    return enabled
      ? Math.min(maximum, (await snapshot(uid)).limits.voicePerCall)
      : maximum;
  }
  async function admitVoice(uid, sid, seconds) {
    return charge(
      uid,
      [
        { feature: "debates", key: sid },
        { feature: "voiceSeconds", units: seconds },
      ],
      { globalVoice: seconds, spendMicros: Math.ceil(seconds * 1e6 / 240) },
    );
  }
  return {
    enabled,
    snapshot,
    charge,
    admitAI,
    admitTts,
    voiceDuration,
    admitVoice,
  };
}
