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
