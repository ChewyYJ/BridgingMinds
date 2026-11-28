import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { openDatabase } from "../server/database.mjs";
import { postgresSql } from "../server/postgres.mjs";
import { createGamificationService } from "../server/gamification.mjs";
import { createRoomService } from "../server/room.mjs";
import { createAquariumService } from "../server/aquarium.mjs";
async function fixture(t, coins = 500) {
  const db = openDatabase(":memory:");
  let time = "2026-11-28T00:00:00.000Z";
  const now = () => new Date(time),
    gamification = createGamificationService({ db, now }),
    aquarium = createAquariumService({ db, gamification, now });
  const account = async () => {
    const uid = randomUUID();
    await db
      .prepare(
        "INSERT INTO users(id,profile,wallet,plots,created_at) VALUES(?,?,?,?,?)",
      )
      .run(
        uid,
        '{"timezone":"Asia/Singapore"}',
        JSON.stringify({ seeds: coins, water: 0, sunlight: 0 }),
        "[]",
        time,
      );
    return uid;
  };
  t.after(() => db.close());
  return {
    db,
    uid: await account(),
    account,
    aquarium,
    gamification,
    now,
    setTime: (v) => {
      time = v;
    },
  };
}
test("aquarium starters provision once, preserve empty tanks and leave legacy rooms untouched", async (t) => {
  const f = await fixture(t);
  const room = createRoomService(f);
  const old = await room.summary(f.uid);
  const results = await Promise.all(
    Array.from({ length: 6 }, () => f.aquarium.summary(f.uid)),
  );
  assert.equal(new Set(results.map((r) => r.fish[0].id)).size, 1);
  assert.equal(results[0].coins, 500);
  assert.equal(results[0].decorations.length, 1);
  const first = results[0];
  const hidden = await f.aquarium.updateFish(f.uid, {
    version: first.version,
    id: first.fish[0].id,
    name: "Sunny",
    visible: false,
  });
  await f.aquarium.saveLayout(f.uid, {
    version: hidden.version,
    placements: [],
  });
  const after = await f.aquarium.summary(f.uid);
  assert.equal(after.fish.filter((f) => f.visible).length, 0);
  assert.deepEqual(after.placements, []);
  assert.deepEqual(await room.summary(f.uid), old);
  const stranger = await f.aquarium.summary(await f.account());
  assert.notEqual(stranger.fish[0].id, first.fish[0].id);
});
test("purchases are atomic and replay-safe, same species creates distinct fish, shared wallet cannot overspend", async (t) => {
  const f = await fixture(t, 40),
    request = { itemId: "sunrise-guppy", requestId: "same-request" };
  const bought = await Promise.all(
    Array.from({ length: 6 }, () => f.aquarium.purchase(f.uid, request)),
  );
  assert.equal(new Set(bought.map((b) => b.instanceId)).size, 1);
  assert.equal(bought[0].aquarium.coins, 15);
  assert.equal(bought[0].aquarium.fish.length, 2);
  await assert.rejects(
    f.aquarium.purchase(f.uid, { ...request, itemId: "neon-tetra" }),
    { code: "aquarium_request_conflict" },
  );
  const competing = await Promise.allSettled([
    f.aquarium.purchase(f.uid, { itemId: "river-stone", requestId: "second" }),
    createRoomService(f).purchase(f.uid, {
      itemId: "ceramic-plant",
      requestId: "room-competing",
    }),
  ]);
  assert.equal(competing.filter((r) => r.status === "fulfilled").length, 1);
  assert.equal(
    (await f.gamification.summary(f.uid)).coins,
    (await f.aquarium.summary(f.uid)).coins,
  );
  assert.equal(
    (await f.aquarium.purchase(f.uid, request)).instanceId,
    bought[0].instanceId,
  );
});
test("failed ledger insert rolls back purchase, ownership and balance", async (t) => {
  const f = await fixture(t);
  const before = await f.aquarium.summary(f.uid);
  await f.db.exec(
    "CREATE TRIGGER aquarium_failure BEFORE INSERT ON coin_ledger WHEN NEW.activity_type='aquarium_purchase' BEGIN SELECT RAISE(ABORT,'ledger failed'); END",
  );
  await assert.rejects(
    f.aquarium.purchase(f.uid, { itemId: "aurora", requestId: "rollback" }),
    /ledger failed/,
  );
  assert.deepEqual(await f.aquarium.summary(f.uid), before);
});
test("layouts enforce ownership, bounds, distinct copies and optimistic concurrency", async (t) => {
  const f = await fixture(t);
  const initial = await f.aquarium.summary(f.uid);
  const p = { id: "starter-stones", x: 0.5, y: 0.9, flipped: true, layer: 2 };
  const writes = await Promise.allSettled([
    f.aquarium.saveLayout(f.uid, { version: initial.version, placements: [p] }),
    f.aquarium.saveLayout(f.uid, { version: initial.version, placements: [] }),
  ]);
  assert.equal(writes.filter((r) => r.status === "fulfilled").length, 1);
  const saved = await f.aquarium.summary(f.uid);
  for (const placements of [
    [{ ...p, id: "not-owned" }],
    [p, p],
    [{ ...p, x: 1.2 }],
  ])
    await assert.rejects(
      f.aquarium.saveLayout(f.uid, { version: saved.version, placements }),
    );
  assert.deepEqual(await f.aquarium.summary(f.uid), saved);
});
test("feeding is free with a cooldown; growth only counts unique eligible practice receipts after acquisition", async (t) => {
  const f = await fixture(t);
  const initial = await f.aquarium.summary(f.uid);
  const fed = await f.aquarium.feed(f.uid, {});
  assert.equal(fed.fed, true);
  assert.equal((await f.aquarium.feed(f.uid, {})).fed, false);
  assert.equal(fed.aquarium.coins, initial.coins);
  assert.equal(fed.aquarium.fish[0].completions, 0);
  for (let day = 0; day < 5; day++) {
    f.setTime(new Date(Date.UTC(2026, 10, 28 + day, 12)).toISOString());
    const input = {
      activityType: "daily_practice",
      completionId: `complete-${day}`,
      eventId: `complete-${day}`,
      completedAt: f.now().toISOString(),
    };
    await f.gamification.awardValidatedCompletion(f.uid, input);
    await f.gamification.awardValidatedCompletion(f.uid, input);
  }
  const grown = await f.aquarium.summary(f.uid);
  assert.equal(grown.fish[0].completions, 5);
  assert.equal(grown.fish[0].stage, 2);
  const added = await f.aquarium.purchase(f.uid, {
    itemId: "sunrise-guppy",
    requestId: "new-fish",
  });
  assert.equal(added.aquarium.fish.at(-1).completions, 0);
  f.setTime("2027-01-01T00:00:00Z");
  const inactive = await f.aquarium.summary(f.uid);
  assert.equal(inactive.fish.length, 2);
  assert.equal(inactive.wellbeing, "Ready for some care");
  assert.equal(
    (await f.aquarium.feed(f.uid, {})).aquarium.wellbeing,
    "Feeling at home",
  );
});
test("visible fish limit, owner isolation, server prices, cloud mapping and deletion", async (t) => {
  const f = await fixture(t, 1000);
  let state = await f.aquarium.summary(f.uid);
  for (let i = 0; i < 13; i++)
    state = (
      await f.aquarium.purchase(f.uid, {
        itemId: "sunrise-guppy",
        requestId: `fish-${i}`,
      })
    ).aquarium;
  assert.equal(state.fish.length, 14);
  assert.equal(state.fish.filter((f) => f.visible).length, 12);
  await assert.rejects(
    f.aquarium.updateFish(f.uid, {
      version: state.version,
      id: state.fish.at(-1).id,
      name: "Late",
      visible: true,
    }),
    { code: "aquarium_tank_full" },
  );
  await assert.rejects(
    f.aquarium.updateFish(await f.account(), {
      version: 1,
      id: state.fish[0].id,
      name: "Mine",
      visible: true,
    }),
    { code: "aquarium_not_owned" },
  );
  await assert.rejects(
    f.aquarium.purchase(f.uid, {
      itemId: "aurora",
      requestId: "bad-price",
      price: 0,
    }),
  );
  assert.equal((await f.aquarium.exportData(f.uid)).purchases.length, 13);
  assert.equal(
    postgresSql("SELECT * FROM aquarium_profiles WHERE user_id=?"),
    "SELECT * FROM mindgarden.aquarium_profiles WHERE user_id=$1",
  );
  const migration = await readFile(
    new URL(
      "../supabase/migrations/202611280001_aquarium.sql",
      import.meta.url,
    ),
    "utf8",
  );
  assert.match(migration, /ENABLE ROW LEVEL SECURITY/);
  assert.match(migration, /REVOKE ALL/);
  await f.db.prepare("DELETE FROM users WHERE id=?").run(f.uid);
  assert.equal(
    (
      await f.db
        .prepare("SELECT COUNT(*) n FROM aquarium_profiles WHERE user_id=?")
        .get(f.uid)
    ).n,
    0,
  );
});
