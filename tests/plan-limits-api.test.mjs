import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createApp } from "../server/app.mjs";
test("HTTP guest and exhausted voice limits stop dispatch, retain reset metadata and cannot be changed through profile", async (t) => {
  const dir = await mkdtemp(join(tmpdir(), "plan-api-"));
  let calls = 0;
  const service = createApp({
    dbPath: join(dir, "test.sqlite"),
    storageDir: join(dir, "audio"),
    apiKey: "",
    disableWorker: true,
    enforcePlanLimits: true,
    inworldRealtime: {
      key: "offline-fixture",
      fetchImpl: async () => {
        calls++;
        throw new Error("deliberate offline connection failure");
      },
    },
  });
  await service.ready;
  const server = await new Promise((r) => {
    const h = service.app.listen(0, "127.0.0.1", () => r(h));
  });
  t.after(async () => {
    await new Promise((r) => server.close(r));
    await service.close();
    await rm(dir, { recursive: true, force: true });
  });
  const root = "http://127.0.0.1:" + server.address().port + "/api";
  async function req(path, token, method = "GET", body) {
    const r = await fetch(root + path, {
      method,
      headers: {
        ...(token ? { Authorization: "Bearer " + token } : {}),
        ...(body ? { "Content-Type": "application/json" } : {}),
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    return { status: r.status, data: await r.json() };
  }
  const guest = (await req("/auth/guest", null, "POST", {})).data;
  async function session(token, key) {
    await req("/me", token, "PATCH", { consent: { recording: true } });
    const r = await req("/debate/sessions", token, "POST", {
      requestId: key,
      mode: "practice",
      opponentId: "mina",
      topicId: "school-gardens",
      position: "for",
      format: "conversation",
    });
    assert.equal(r.status, 201);
    return r.data.id || r.data.session?.id;
  }
  const g = await session(guest.token, "guest-match-one");
  const denied = await req(
    `/debate/sessions/${g}/realtime`,
    guest.token,
    "POST",
    { sdp: "v=0\r\n" },
  );
  assert.equal(denied.status, 403);
  assert.equal(denied.data.code, "plan_account_required");
  assert.equal(calls, 0);
  const registration = await req("/auth/register", guest.token, "POST", {
    email: "pilot@test.example",
    password: "offline-test-password",
    displayName: "Pilot",
  });
  assert.equal(registration.status, 200);
  const token = registration.data.token;
  const first = await session(token, "registered-match-one");
  const config = await req("/debate/realtime", token);
  assert.equal(config.data.durationSeconds, 120);
  const unavailable = await req(
    `/debate/sessions/${first}/realtime`,
    token,
    "POST",
    { sdp: "v=0\r\n" },
  );
  assert.equal(unavailable.status, 502);
  assert.equal(calls, 1);
  const second = await session(token, "registered-match-two");
  const capped = await req(
    `/debate/sessions/${second}/realtime`,
    token,
    "POST",
    { sdp: "v=0\r\n" },
  );
  assert.equal(capped.status, 429);
  assert.equal(capped.data.code, "plan_limit");
  assert.ok(capped.data.resetsAt);
  assert.equal(calls, 1);
  await req("/me", token, "PATCH", { plan: "pro" });
  const current = await req("/state", token);
  assert.equal(current.data.plan.tier, "free");
  assert.equal(current.data.plan.remaining.debates, 0);
});

test('a depleted shared dollar budget blocks live provider dispatch and leaves the user allowance untouched',async(t)=>{
 const dir=await mkdtemp(join(tmpdir(),'dollar-budget-api-'));let calls=0;
 const service=createApp({dbPath:join(dir,'test.sqlite'),storageDir:join(dir,'audio'),apiKey:'',disableWorker:true,
   enforcePlanLimits:true,pilotDailyBudgetUsd:2,inworldRealtime:{key:'offline-fixture',fetchImpl:async()=>{calls++;throw new Error('Must not dispatch');}}});
 await service.ready;
 const server=await new Promise(r=>{const h=service.app.listen(0,'127.0.0.1',()=>r(h));});
 t.after(async()=>{await new Promise(r=>server.close(r));await service.close();await rm(dir,{recursive:true,force:true});});
 const base='http://127.0.0.1:'+server.address().port+'/api';let token;
 async function req(path,method='GET',body){const r=await fetch(base+path,{method,headers:{...(token?{Authorization:'Bearer '+token}:{}),...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})});return{status:r.status,data:await r.json()};}
 token=(await req('/auth/guest','POST',{})).data.token;
 token=(await req('/auth/register','POST',{email:'budget@test.example',password:'offline-fixture-password'})).data.token;
 await req('/me','PATCH',{consent:{recording:true}});
 const match=await req('/debate/sessions','POST',{requestId:'budget-test-match',mode:'practice',opponentId:'mina',topicId:'school-gardens',position:'for',format:'conversation'});
 assert.equal(match.status,201);const sid=match.data.id||match.data.session.id;
 const day=new Date(Date.now()+8*3600000).toISOString().slice(0,10);
 await service.persistence.prepare('INSERT INTO rate_limits(key,count,window_end) VALUES(?,?,?)').run(`pilot-global:budget-usd-micros:${day}`,2000000,Date.now()+86400000);
 const denied=await req(`/debate/sessions/${sid}/realtime`,'POST',{sdp:'v=0\r\n'});
 assert.equal(denied.status,429);assert.equal(denied.data.code,'plan_service_capacity');assert.ok(denied.data.resetsAt);assert.equal(calls,0);
 const state=(await req('/state')).data;
 assert.equal(state.plan.remaining.debates,1);assert.equal(state.plan.remaining.voiceSeconds,120);
});

test('the dollar reservation profile fails closed when a different priced model is selected',()=>{
 assert.throws(()=>createApp({dbPath:':memory:',apiKey:'',model:'gpt-6-sol',pilotDailyBudgetUsd:2}),/review.*pricing|Review pricing/);
});
