import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createApp } from "../server/app.mjs";
test("Pro interest is authenticated, registered-only, idempotent, private, persisted and removed with its account", async (t) => {
  const dir = await mkdtemp(join(tmpdir(), "pro-interest-"));
  const service = createApp({
    dbPath: join(dir, "test.sqlite"),
    storageDir: join(dir, "audio"),
    apiKey: "",
    disableWorker: true,
    enforcePlanLimits: true,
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
  async function req(path, token, method = "GET", body) {
    const r = await fetch(
      "http://127.0.0.1:" + server.address().port + "/api" + path,
      {
        method,
        headers: {
          ...(token ? { Authorization: "Bearer " + token } : {}),
          ...(body ? { "Content-Type": "application/json" } : {}),
        },
        ...(body ? { body: JSON.stringify(body) } : {}),
      },
    );
    return { status: r.status, data: await r.json() };
  }
  assert.equal((await req("/pro/waitlist", null, "POST", {})).status, 401);
  const guest = (await req("/auth/guest", null, "POST", {})).data;
  assert.equal(
    (await req("/pro/waitlist", guest.token, "POST", {})).status,
    403,
  );
  const a = (
    await req("/auth/register", guest.token, "POST", {
      email: "interest@test.example",
      password: "offline-password-123",
      displayName: "Interested",
    })
  ).data;
  assert.equal(
    (
      await req("/pro/waitlist", a.token, "POST", {
        userId: "other",
        email: "other@test.example",
      })
    ).status,
    400,
  );
  const responses = await Promise.all(
    Array.from({ length: 5 }, () => req("/pro/waitlist", a.token, "POST", {})),
  );
  assert.ok(responses.every((r) => r.status === 200 && r.data.joined));
  assert.ok(
    responses.every((r) => r.data.joinedAt === responses[0].data.joinedAt),
  );
  assert.equal(
    (await service.db.prepare("SELECT count(*) AS n FROM pro_waitlist").get())
      .n,
    1,
  );
  assert.deepEqual(
    (await req("/pro/waitlist", a.token)).data,
    responses[0].data,
  );
  const state = (await req("/state", a.token)).data;
  assert.equal(state.plan.waitlistJoinedAt, responses[0].data.joinedAt);
  assert.equal(state.plan.tier, "free");
  assert.deepEqual(state.plan.used, {});
  const b = (await req("/auth/guest", null, "POST", {})).data;
  assert.equal((await req("/pro/waitlist", b.token)).data.joined, false);
  assert.equal(
    (await req("/pro/waitlist", a.token, "DELETE", {})).data.joined,
    false,
  );
  assert.equal(
    (await service.db.prepare("SELECT count(*) AS n FROM pro_waitlist").get())
      .n,
    0,
  );
  await req("/pro/waitlist", a.token, "POST", {});
  assert.equal(
    (await req("/account/export", a.token)).data.plan.waitlistJoinedAt !== null,
    true,
  );
  assert.equal((await req("/account", a.token, "DELETE")).status, 200);
  assert.equal(
    (await service.db.prepare("SELECT count(*) AS n FROM pro_waitlist").get())
      .n,
    0,
  );
});
