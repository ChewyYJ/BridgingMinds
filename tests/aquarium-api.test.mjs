import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { createApp } from "../server/app.mjs";
test("retired aquarium endpoints authenticate and leave room and account export working", async (t) => {
  const dir = await mkdtemp(join(tmpdir(), "aquarium-api-"));
  const service = createApp({
    dbPath: join(dir, "test.sqlite"),
    storageDir: join(dir, "audio"),
    apiKey: "",
    disableWorker: true,
  });
  await service.ready;
  const server = await new Promise((resolve) => {
    const s = service.app.listen(0, "127.0.0.1", () => resolve(s));
  });
  t.after(async () => {
    await new Promise((r) => server.close(r));
    await service.close();
    await rm(dir, { recursive: true, force: true });
  });
  async function req(path, token, method = "GET", body) {
    const r = await fetch(
      `http://127.0.0.1:${server.address().port}/api${path}`,
      {
        method,
        headers: {
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          ...(body === undefined ? {} : { "Content-Type": "application/json" }),
        },
        body: body === undefined ? undefined : JSON.stringify(body),
      },
    );
    return { status: r.status, data: await r.json() };
  }
  for (const [path, method] of [
    ["/aquarium", "GET"],
    ["/aquarium/fish", "PATCH"],
    ["/aquarium/purchase", "POST"],
    ["/aquarium/layout", "PUT"],
    ["/aquarium/feed", "POST"],
  ])
    assert.equal(
      (await req(path, null, method, method === "GET" ? undefined : {})).status,
      401,
    );
  const a = (await req("/auth/guest", null, "POST", {})).data;
  for (const [path, method] of [
    ["/aquarium", "GET"], ["/aquarium/fish", "PATCH"],
    ["/aquarium/purchase", "POST"], ["/aquarium/layout", "PUT"],
    ["/aquarium/feed", "POST"],
  ]) {
    const response = await req(path, a.token, method, method === "GET" ? undefined : {});
    assert.equal(response.status, 410);
    assert.equal(response.data.code, "aquarium_retired");
  }
  assert.equal((await req("/room", a.token)).status, 200);
  const exported = (await req("/account/export", a.token)).data;
  assert.ok(exported.roomData);
  assert.equal(Object.hasOwn(exported, "aquariumData"), false);
  assert.equal((await service.db.prepare("SELECT count(*) n FROM aquarium_profiles").get()).n, 0);
});
