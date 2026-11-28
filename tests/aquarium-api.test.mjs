import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { createApp } from "../server/app.mjs";
test("aquarium HTTP contracts authenticate, preserve rooms, isolate fish and export/delete account data", async (t) => {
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
  const a = (await req("/auth/guest", null, "POST", {})).data,
    b = (await req("/auth/guest", null, "POST", {})).data;
  await service.db
    .prepare("UPDATE users SET wallet=? WHERE id=?")
    .run('{"seeds":100}', a.profile.id);
  const initial = await req("/aquarium", a.token);
  assert.equal(initial.status, 200);
  assert.equal(initial.data.fish.length, 1);
  const item = { itemId: "pink-shell", requestId: "buy-shell" };
  assert.equal(
    (await req("/aquarium/purchase", a.token, "POST", { ...item, price: 0 }))
      .status,
    400,
  );
  const bought = await req("/aquarium/purchase", a.token, "POST", item);
  assert.equal(bought.data.aquarium.coins, 80);
  assert.equal(
    (await req("/aquarium/purchase", b.token, "POST", item)).status,
    409,
  );
  assert.equal(
    (
      await req("/aquarium/fish", b.token, "PATCH", {
        id: initial.data.fish[0].id,
        version: 1,
        name: "Other",
        visible: true,
      })
    ).status,
    404,
  );
  const p = {
    version: bought.data.aquarium.version,
    placements: [
      { id: bought.data.instanceId, x: 0.5, y: 0.9, flipped: false, layer: 0 },
    ],
  };
  // Receipt identifies the owned decoration instance, independent of catalog ID.
  p.placements[0].id = bought.data.instanceId;
  assert.equal((await req("/aquarium/layout", a.token, "PUT", p)).status, 200);
  assert.equal((await req("/aquarium/layout", a.token, "PUT", p)).status, 409);
  const exported = (await req("/account/export", a.token)).data;
  assert.equal(exported.aquariumData.state.placements.length, 1);
  assert.ok(exported.roomData);
  assert.equal((await req("/account", a.token, "DELETE")).status, 200);
  assert.equal(
    (
      await service.db
        .prepare("SELECT COUNT(*) n FROM aquarium_profiles WHERE user_id=?")
        .get(a.profile.id)
    ).n,
    0,
  );
  assert.equal((await req("/aquarium", b.token)).status, 200);
});
