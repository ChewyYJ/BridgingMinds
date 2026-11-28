import { randomUUID } from "node:crypto";
import { z } from "zod";
import {
  AQUARIUM_CATALOG,
  FISH_LIMIT,
  FEED_COOLDOWN_MS,
  aquariumItem,
  growthStage,
} from "../shared/aquarium.mjs";
import { localDay } from "./daily-workout.mjs";
const fail = (status, message, code) =>
  Object.assign(new Error(message), { status, code: `aquarium_${code}` });
const id = z
  .string()
  .min(1)
  .max(100)
  .regex(/^[a-zA-Z0-9_-]+$/);
const purchaseInput = z.object({ itemId: id, requestId: id }).strict();
const placement = z
  .object({
    id,
    x: z.number().finite().min(0).max(1),
    y: z.number().finite().min(0).max(1),
    flipped: z.boolean(),
    layer: z.number().int().min(0).max(20),
  })
  .strict();
const layoutInput = z
  .object({
    version: z.number().int().positive(),
    placements: z.array(placement).max(30),
  })
  .strict();
const fishInput = z
  .object({
    version: z.number().int().positive(),
    id,
    name: z
      .string()
      .trim()
      .min(1)
      .max(24)
      .refine((s) => !/[\u0000-\u001f]/.test(s) && s.isWellFormed()),
    visible: z.boolean(),
  })
  .strict();

/** All aquarium writes share the wardrobe/room account lock and Coin ledger. */
export function createAquariumService({
  db,
  gamification,
  now = () => new Date(),
}) {
  async function context(uid) {
    if (!(await db.lockUser(uid)))
      throw fail(404, "Account not found.", "account_missing");
    let account = await db
      .prepare("SELECT coins FROM economy_accounts WHERE user_id=?")
      .get(uid);
    if (!account) {
      await gamification.summary(uid);
      account = await db
        .prepare("SELECT coins FROM economy_accounts WHERE user_id=?")
        .get(uid);
    }
    const profile = JSON.parse(
      (await db.prepare("SELECT profile FROM users WHERE id=?").get(uid))
        .profile,
    );
    const at = new Date(now()).toISOString();
    // The existing ledger contains one eligible receipt per awarded completion.
    // Counting it makes growth replay-safe without a second reward/event pipeline.
    const progress = await db
      .prepare(
        "SELECT COUNT(*) n, MAX(created_at) latest FROM coin_ledger WHERE user_id=? AND coins_delta>0 AND activity_type IN ('daily_practice','read_aloud','read_reflect','ai_debate')",
      )
      .get(uid);
    const count = Number(progress.n);
    const starter = {
      fish: [
        {
          id: randomUUID(),
          itemId: "sunrise-guppy",
          name: "Sunny",
          visible: true,
          baseline: count,
          acquiredAt: at,
        },
      ],
      decorations: [{ id: "starter-stones", itemId: "river-stone" }],
      placements: [
        { id: "starter-stones", x: 0.18, y: 1, flipped: false, layer: 0 },
      ],
      fedAt: null,
    };
    await db
      .prepare(
        "INSERT INTO aquarium_profiles(user_id,version,data,created_at,updated_at) VALUES(?,1,?,?,?) ON CONFLICT(user_id) DO NOTHING",
      )
      .run(uid, JSON.stringify(starter), at, at);
    const row = await db
      .prepare(
        "SELECT version,data,created_at FROM aquarium_profiles WHERE user_id=?",
      )
      .get(uid);
    return {
      uid,
      coins: Number(account.coins),
      timezone: profile.timezone || "UTC",
      at,
      count,
      latest: progress.latest,
      version: Number(row.version),
      createdAt: row.created_at,
      data: JSON.parse(row.data),
    };
  }
  function present(c) {
    const lastCare = Math.max(
      Date.parse(c.data.fedAt || c.createdAt),
      Date.parse(c.latest || c.createdAt),
    );
    return {
      ...c.data,
      version: c.version,
      coins: c.coins,
      catalog: AQUARIUM_CATALOG,
      fishLimit: FISH_LIMIT,
      fish: c.data.fish.map((f) => ({
        ...f,
        completions: Math.max(0, c.count - f.baseline),
        stage: growthStage(c.count - f.baseline),
      })),
      nextFeedAt: c.data.fedAt
        ? new Date(Date.parse(c.data.fedAt) + FEED_COOLDOWN_MS).toISOString()
        : null,
      wellbeing:
        Date.parse(c.at) - lastCare > 3 * 86400000
          ? "Ready for some care"
          : "Feeling at home",
    };
  }
  async function save(c) {
    const updated = await db
      .prepare(
        "UPDATE aquarium_profiles SET data=?,version=version+1,updated_at=? WHERE user_id=? AND version=?",
      )
      .run(JSON.stringify(c.data), c.at, c.uid, c.version);
    if (updated.changes !== 1)
      throw fail(
        409,
        "Your aquarium changed. Reload it before saving.",
        "version_conflict",
      );
    c.version++;
    return present(c);
  }
  function checkVersion(c, version) {
    if (c.version !== version)
      throw fail(
        409,
        "Your aquarium changed in another window. Reload the latest version before saving.",
        "version_conflict",
      );
  }
  const summary = (uid) =>
    db.transaction(async () => present(await context(uid)));
  async function purchase(uid, raw) {
    const input = purchaseInput.parse(raw);
    return db.transaction(async () => {
      const c = await context(uid);
      const previous = await db
        .prepare(
          "SELECT data FROM coin_ledger WHERE user_id=? AND activity_type='aquarium_purchase' AND completion_id=?",
        )
        .get(uid, input.requestId);
      if (previous) {
        const receipt = JSON.parse(previous.data);
        if (receipt.itemId !== input.itemId)
          throw fail(
            409,
            "This purchase request belongs to another item.",
            "request_conflict",
          );
        return { ...receipt, aquarium: present(c) };
      }
      const item = aquariumItem(input.itemId);
      if (!item) throw fail(400, "Choose an item in the shop.", "unknown_item");
      const list = item.kind === "fish" ? c.data.fish : c.data.decorations;
      if (list.length >= 100)
        throw fail(
          409,
          "Your collection has reached 100 items in this category.",
          "collection_full",
        );
      if (c.coins < item.price)
        throw fail(
          409,
          `You need ${item.price - c.coins} more Coins. Complete a practice and come back.`,
          "insufficient_coins",
        );
      const instanceId = randomUUID();
      list.push(
        item.kind === "fish"
          ? {
              id: instanceId,
              itemId: item.id,
              name: item.name,
              visible: c.data.fish.filter((f) => f.visible).length < FISH_LIMIT,
              baseline: c.count,
              acquiredAt: c.at,
            }
          : { id: instanceId, itemId: item.id },
      );
      const debit = await db
        .prepare(
          "UPDATE economy_accounts SET coins=coins-?,updated_at=? WHERE user_id=? AND coins>=?",
        )
        .run(item.price, c.at, uid, item.price);
      if (debit.changes !== 1)
        throw fail(
          409,
          "Your Coin balance changed. Please try again.",
          "insufficient_coins",
        );
      c.coins -= item.price;
      const receipt = {
        itemId: item.id,
        instanceId,
        coinsSpent: item.price,
        balanceAfter: c.coins,
      };
      await db
        .prepare(
          `INSERT INTO coin_ledger(id,user_id,event_id,activity_type,completion_id,source_key,local_date,timezone,coins_delta,xp_delta,reason,data,created_at) VALUES(?,?,?,?,?,?,?,?,?,0,?,?,?)`,
        )
        .run(
          randomUUID(),
          uid,
          `aquarium:${input.requestId}`,
          "aquarium_purchase",
          input.requestId,
          `aquarium:${instanceId}`,
          localDay(c.at, c.timezone),
          c.timezone,
          -item.price,
          `Bought ${item.name}`,
          JSON.stringify(receipt),
          c.at,
        );
      return { ...receipt, aquarium: await save(c) };
    });
  }
  async function saveLayout(uid, raw) {
    const input = layoutInput.parse(raw);
    return db.transaction(async () => {
      const c = await context(uid);
      checkVersion(c, input.version);
      if (
        new Set(input.placements.map((p) => p.id)).size !==
        input.placements.length
      )
        throw fail(
          400,
          "Each decoration can be placed once.",
          "duplicate_placement",
        );
      if (
        input.placements.some(
          (p) => !c.data.decorations.some((d) => d.id === p.id),
        )
      )
        throw fail(
          403,
          "Place only decorations from your collection.",
          "not_owned",
        );
      c.data.placements = input.placements;
      return save(c);
    });
  }
  async function updateFish(uid, raw) {
    const input = fishInput.parse(raw);
    return db.transaction(async () => {
      const c = await context(uid);
      checkVersion(c, input.version);
      const fish = c.data.fish.find((f) => f.id === input.id);
      if (!fish)
        throw fail(404, "This fish is not in your collection.", "not_owned");
      if (
        input.visible &&
        !fish.visible &&
        c.data.fish.filter((f) => f.visible).length >= FISH_LIMIT
      )
        throw fail(
          409,
          `Up to ${FISH_LIMIT} fish can swim at once. Put one in your collection first.`,
          "tank_full",
        );
      fish.name = input.name;
      fish.visible = input.visible;
      return save(c);
    });
  }
  async function feed(uid, raw) {
    z.object({}).strict().parse(raw);
    return db.transaction(async () => {
      const c = await context(uid);
      if (
        c.data.fedAt &&
        Date.parse(c.at) - Date.parse(c.data.fedAt) < FEED_COOLDOWN_MS
      )
        return { fed: false, aquarium: present(c) };
      c.data.fedAt = c.at;
      return { fed: true, aquarium: await save(c) };
    });
  }
  async function exportData(uid) {
    return {
      state: await summary(uid),
      purchases: await db
        .prepare(
          "SELECT * FROM coin_ledger WHERE user_id=? AND activity_type='aquarium_purchase'",
        )
        .all(uid),
    };
  }
  return { summary, purchase, saveLayout, updateFish, feed, exportData };
}
