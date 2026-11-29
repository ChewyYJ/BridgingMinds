import test from "node:test";
import assert from "node:assert/strict";
import { openDatabase } from "../server/database.mjs";
import { createPlanService, serviceDay } from "../server/plan-limits.mjs";
import { createUsageService } from "../server/usage.mjs";
async function setup(t, options = {}) {
  const db = openDatabase(":memory:");
  t.after(() => db.close());
  const time = { now: Date.parse("2026-11-29T10:00:00Z") };
  for (const uid of ["a", "b", "guest"])
    await db
      .prepare(
        "INSERT INTO users(id,email,profile,wallet,plots,created_at) VALUES(?,?,?,?,?,?)",
      )
      .run(
        uid,
        uid === "guest" ? null : uid + "@test.example",
        "{}",
        "{}",
        "[]",
        new Date(time.now).toISOString(),
      );
  const plans = createPlanService({
    db,
    enabled: true,
    clock: () => time.now,
    ...options,
  });
  return { db, time, plans };
}
test("free feedback is atomic under concurrency, retries reuse practice slots, and reset is fixed to Singapore", async (t) => {
  const { db, time, plans } = await setup(t);
  const r = await Promise.allSettled(
    Array.from({ length: 8 }, (_, i) =>
      plans.admitAI("a", { kind: "evaluation", attemptId: "attempt-" + i }),
    ),
  );
  assert.equal(r.filter((v) => v.status === "fulfilled").length, 2);
  assert.equal((await plans.snapshot("a")).remaining.feedback, 0);
  const rows = await db
    .prepare(
      "SELECT resource_key FROM plan_usage WHERE user_id='a' AND feature='feedback'",
    )
    .all();
  await plans.admitAI("a", {
    kind: "evaluation",
    attemptId: rows[0].resource_key,
  });
  assert.equal((await plans.snapshot("a")).used.feedback, 2);
  await db
    .prepare("UPDATE users SET profile=? WHERE id=?")
    .run('{"timezone":"Pacific/Kiritimati","plan":"pro"}', "a");
  assert.equal((await plans.snapshot("a")).tier, "free");
  assert.equal((await plans.snapshot("a")).remaining.feedback, 0);
  const restarted = createPlanService({
    db,
    enabled: true,
    clock: () => time.now,
  });
  assert.equal((await restarted.snapshot("a")).remaining.feedback, 0);
  time.now = Date.parse("2026-11-29T16:00:00Z");
  assert.equal((await plans.snapshot("a")).remaining.feedback, 2);
  assert.equal(serviceDay(time.now).day, "2026-11-30");
});
test("Pro is server-owned and expires; guests cannot spend provider credits", async (t) => {
  const { db, time, plans } = await setup(t);
  await assert.rejects(
    plans.admitVoice("guest", "s", 120),
    (e) => e.status === 403 && e.code === "plan_account_required",
  );
  assert.deepEqual((await plans.snapshot("guest")).used, {});
  await db
    .prepare(
      "INSERT INTO plan_entitlements(user_id,plan,valid_until,updated_at) VALUES(?,?,?,?)",
    )
    .run(
      "a",
      "pro",
      new Date(time.now + 60000).toISOString(),
      new Date(time.now).toISOString(),
    );
  assert.equal((await plans.snapshot("a")).limits.feedback, 10);
  assert.equal(await plans.voiceDuration("a", 240), 180);
  time.now += 60000;
  assert.equal((await plans.snapshot("a")).tier, "free");
});
test("voice reserves a whole short call, limits concurrent starts, and shares a global time budget", async (t) => {
  const { plans } = await setup(t, { globalVoiceSeconds: 120 });
  const r = await Promise.allSettled([
    plans.admitVoice("a", "one", 120),
    plans.admitVoice("a", "two", 120),
  ]);
  assert.equal(r.filter((x) => x.status === "fulfilled").length, 1);
  await assert.rejects(
    plans.admitVoice("b", "other", 120),
    (e) => e.code === "plan_service_capacity",
  );
  assert.deepEqual((await plans.snapshot("b")).used, {});
  assert.equal(await plans.voiceDuration("a", 240), 120);
});
test("TTS characters include retries, sample slots reuse one passage, and global rejection rolls back", async (t) => {
  const { plans } = await setup(t, { globalTtsCharacters: 150 });
  await plans.admitTts("a", {
    resourceKey: "read",
    characters: 100,
    sample: true,
  });
  await plans.admitTts("a", {
    resourceKey: "read",
    characters: 30,
    sample: true,
  });
  assert.equal((await plans.snapshot("a")).used.samples, 1);
  assert.equal((await plans.snapshot("a")).used.ttsCharacters, 130);
  await assert.rejects(
    plans.admitTts("b", { resourceKey: "other", characters: 30, sample: true }),
    (e) => e.code === "plan_service_capacity",
  );
  assert.deepEqual((await plans.snapshot("b")).used, {});
});
test("every model request is bounded and multi-pass judges reserve three requests", async (t) => {
  const { db, plans } = await setup(t);
  await db
    .prepare(
      "INSERT INTO sessions(id,user_id,mode,data,created_at) VALUES(?,?,?,?,?)",
    )
    .run("match", "a", "ai_debate_v1", "{}", new Date().toISOString());
  for (let i = 0; i < 4; i++)
    await plans.admitAI("a", { sessionId: "match", kind: "debate_judge" });
  assert.equal((await plans.snapshot("a")).used.aiRequests, 12);
  await assert.rejects(
    plans.admitAI("a", { kind: "transcription" }),
    (e) => e.feature === "aiRequests",
  );
  assert.equal((await plans.snapshot("a")).used.transcriptions, undefined);
});
test("shared AI service cap atomically rolls back plan admissions and reserves worst-case review cost", async (t) => {
  const { db, time, plans } = await setup(t);
  await db
    .prepare(
      "INSERT INTO sessions(id,user_id,mode,data,created_at) VALUES(?,?,?,?,?)",
    )
    .run("match", "a", "ai_debate_v1", "{}", new Date(time.now).toISOString());
  const usage = createUsageService({
    db,
    plans,
    enabled: true,
    dailyRequests: 3,
    clock: () => time.now,
  });
  await usage.allowRequest("a", { sessionId: "match", kind: "debate_judge" });
  await assert.rejects(
    usage.allowRequest("b", { kind: "transcription" }),
    (e) => e.code === "usage_limit",
  );
  assert.deepEqual((await plans.snapshot("b")).used, {});
  assert.equal((await plans.snapshot("a")).used.aiRequests, 3);
});

test('the shared $2 admission budget is atomic across users, survives restart and resets only on the Singapore day',async(t)=>{
 const {db,time,plans}=await setup(t,{dailyBudgetUsd:2});
 const attempts=await Promise.allSettled(Array.from({length:20},(_,i)=>plans.admitAI(i%2?'a':'b',{kind:'speech',attemptId:'same-reading'})));
 assert.equal(attempts.filter(x=>x.status==='fulfilled').length,8);
 assert.ok(attempts.filter(x=>x.status==='rejected').every(x=>x.reason.code==='plan_service_capacity'));
 const key=`pilot-global:budget-usd-micros:${serviceDay(time.now).day}`;
 assert.equal((await db.prepare('SELECT count FROM rate_limits WHERE key=?').get(key)).count,2000000);
 assert.equal(((await plans.snapshot('a')).used.aiRequests||0)+((await plans.snapshot('b')).used.aiRequests||0),8);
 const restarted=createPlanService({db,enabled:true,dailyBudgetUsd:2,clock:()=>time.now});
 await assert.rejects(restarted.admitAI('a',{kind:'speech',attemptId:'same-reading'}),{code:'plan_service_capacity'});
 time.now+=86400000;
 await restarted.admitAI('a',{kind:'speech',attemptId:'same-reading'});
 assert.equal((await restarted.snapshot('a')).used.aiRequests,1);
});

test('voice, reading and TTS spend the same budget, and a denial rolls back personal quotas',async(t)=>{
 const {db,time,plans}=await setup(t,{dailyBudgetUsd:2});
 for(let i=0;i<6;i++)await plans.admitAI('a',{kind:'speech',attemptId:'same-reading'});
 await plans.admitVoice('b','one-debate',120);
 await assert.rejects(plans.admitTts('a',{resourceKey:'sample',characters:10,sample:true}),{code:'plan_service_capacity'});
 assert.equal((await plans.snapshot('a')).used.ttsCharacters||0,0);
 assert.equal((await plans.snapshot('a')).used.samples||0,0);
 assert.equal((await db.prepare('SELECT count FROM rate_limits WHERE key=?').get(`pilot-global:budget-usd-micros:${serviceDay(time.now).day}`)).count,2000000);
});

test('enabling the budget conservatively includes requests from earlier today',async(t)=>{
 const {db,time,plans}=await setup(t,{dailyBudgetUsd:2});
 const day=serviceDay(time.now).day;
 await db.consumeRateLimit(`provider-day:${day}`,40,2*86400000,7);
 await db.consumeRateLimit(`pilot-global:tts-characters:${day}`,20000,2*86400000,10000);
 await assert.rejects(plans.admitAI('a',{kind:'speech',attemptId:'new-reading'}),{code:'plan_service_capacity'});
 assert.equal((await plans.snapshot('a')).used.aiRequests||0,0);
 assert.equal((await db.prepare('SELECT count FROM rate_limits WHERE key=?').get(`provider-day:${day}`)).count,7);
});

test('speech, ordinary text, full judging and standalone TTS reserve their configured costs',async(t)=>{
 const {db,time,plans}=await setup(t,{dailyBudgetUsd:2});
 await plans.admitAI('a',{kind:'transcription'});
 await plans.admitAI('a',{kind:'debate_judge'});
 await plans.admitTts('a',{resourceKey:'sample',characters:100,sample:true});
 const row=await db.prepare('SELECT count FROM rate_limits WHERE key=?').get(`pilot-global:budget-usd-micros:${serviceDay(time.now).day}`);
 assert.equal(row.count,20000+60000+2500);
});
