import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, mkdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium, expect } from "@playwright/test";
import { createApp } from "../server/app.mjs";
import { serveWeb } from "../server/static.mjs";

test(
  "aquarium browser journey: moving fish, shared Coins, purchases, care, decoration save/reload, responsive and reduced motion",
  { timeout: 180000 },
  async (t) => {
    const dir = await mkdtemp(join(tmpdir(), "bm-aquarium-"));
    const service = createApp({
      dbPath: join(dir, "test.sqlite"),
      storageDir: join(dir, "audio"),
      apiKey: "",
      disableWorker: true,
    });
    await service.ready;
    assert.equal(serveWeb(service.app), true);
    const server = await new Promise((resolve) => {
      const s = service.app.listen(0, "127.0.0.1", () => resolve(s));
    });
    const base = `http://127.0.0.1:${server.address().port}`;
    const browser = await chromium.launch({
      channel: "chrome",
      headless: true,
    });
    t.after(async () => {
      await browser.close();
      await new Promise((r) => server.close(r));
      await service.close();
      await rm(dir, { recursive: true, force: true });
    });
    const context = await browser.newContext({
      viewport: { width: 390, height: 844 },
    });
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (message) => {
      if (
        /text node.*(?:child|View)|Text strings must be rendered/i.test(
          message.text(),
        )
      )
        errors.push(message.text());
    });
    t.after(async () => {
      if (!page.isClosed()) {
        await mkdir("artifacts/aquarium", { recursive: true });
        await page.waitForFunction(() =>
          [...document.images].every(
            (image) => image.complete && image.naturalWidth > 0,
          ),
        );
        await page.screenshot({
          path: "artifacts/aquarium/last-state.png",
          fullPage: true,
        });
      }
    });
    await page.goto(base);
    await page
      .getByRole("button", { name: "Try as guest", exact: true })
      .click();
    await page
      .getByRole("textbox", { name: "Your name", exact: true })
      .fill("Aquarium Preview");
    await page
      .getByRole("button", { name: "Start learning", exact: true })
      .click();
    await page.getByTestId("daily-hub").waitFor();
    const user = (await (await context.request.get(base + "/api/state")).json())
      .profile.id;
    await service.db
      .prepare("UPDATE economy_accounts SET coins=500 WHERE user_id=?")
      .run(user);
    await page
      .getByRole("button", { name: "Navigate to My Space", exact: true })
      .click();
    await page.getByRole("button", { name: "Aquarium", exact: true }).click();
    await page.getByTestId("aquarium-tank").waitFor();
    const fish = page.getByRole("button", { name: "Meet Sunny", exact: true });
    await fish.waitFor();
    const first = await fish.boundingBox();
    await expect
      .poll(
        async () => {
          const next = await fish.boundingBox();
          return Math.abs(next.x - first.x) + Math.abs(next.y - first.y);
        },
        { timeout: 10000 },
      )
      .toBeGreaterThan(10);
    await page.getByRole("button", { name: "My items", exact: true }).click();
    await page.getByRole("button", { name: "Fish", exact: true }).click();
    await page.getByRole("button", { name: "View fish", exact: true }).click();
    await page
      .getByRole("textbox", { name: "Fish name", exact: true })
      .fill("Coral");
    await page.getByRole("button", { name: "Save name", exact: true }).click();
    await page
      .getByRole("button", { name: "Meet Coral", exact: true })
      .waitFor();
    await page
      .getByRole("button", { name: "Cancel changes", exact: true })
      .click();
    await page.getByRole("button", { name: "Fish shop", exact: true }).click();
    await page
      .getByRole("button", { name: "View Moonlight jellyfish", exact: true })
      .waitFor();
    await page.waitForFunction(() =>
      [...document.images].every(
        (image) => image.complete && image.naturalWidth > 0,
      ),
    );
    await page.waitForTimeout(350);
    await page.screenshot({
      path: "artifacts/aquarium/shop-compact.png",
      fullPage: true,
    });
    const firstTile = await page
      .getByRole("button", { name: "View Sunrise guppy", exact: true })
      .boundingBox();
    const lastTile = await page
      .getByRole("button", { name: "View Moonlight jellyfish", exact: true })
      .boundingBox();
    assert.equal(firstTile.width, lastTile.width);
    assert.equal(firstTile.height, lastTile.height);

    await page
      .getByRole("button", { name: "View Neon tetra", exact: true })
      .click();
    await page.route("**/api/aquarium/purchase", (route) =>
      route.abort("failed"),
    );
    await page
      .getByRole("button", { name: "Buy for 35 Coins", exact: true })
      .click();
    await page
      .getByRole("button", { name: "Retry purchase safely", exact: true })
      .waitFor();
    await page.unroute("**/api/aquarium/purchase");
    await page.reload();
    await page
      .getByRole("button", { name: "Retry purchase safely", exact: true })
      .click();
    await page.getByRole("button", { name: "Close", exact: true }).click();
    assert.equal(
      (await (await context.request.get(base + "/api/gamification")).json())
        .coins,
      465,
    );
    await page.getByRole("button", { name: "Feed", exact: true }).click();
    await page
      .getByText("Dinner is served. Your fish are feeling at home.", {
        exact: true,
      })
      .waitFor();
    await page.getByRole("button", { name: "Feed", exact: true }).click();
    const feedingNotice = page.getByText(
      "Your fish are still full. Feeding is available every 6 hours.",
      { exact: true },
    );
    await feedingNotice.waitFor();
    await feedingNotice.waitFor({ state: "hidden", timeout: 6000 });
    await page.getByRole("button", { name: "My items", exact: true }).click();
    await page.getByRole("button", { name: "Shop", exact: true }).click();
    await page
      .getByRole("button", { name: "View Rose seashell", exact: true })
      .click();
    await page
      .getByRole("button", { name: "Buy for 20 Coins", exact: true })
      .click();
    await page
      .getByRole("button", { name: "Select Rose seashell", exact: true })
      .click();
    await page
      .getByRole("button", { name: "Place in tank", exact: true })
      .click();
    const shell = page.getByRole("button", {
      name: "Select Rose seashell",
      exact: true,
    });
    const box = await shell.boundingBox();
    await page.mouse.move(box.x + 50, box.y + 50);
    await page.mouse.down();
    await page.mouse.move(box.x + 75, box.y + 42, { steps: 8 });
    await page.mouse.up();
    await page.getByRole("button", { name: "Move right", exact: true }).click();
    await page.getByRole("button", { name: "Flip", exact: true }).click();
    await page.getByRole("button", { name: "Save tank", exact: true }).click();

    await page
      .getByRole("button", { name: "Save tank", exact: true })
      .waitFor({ state: "hidden" });
    let saved = await (
      await context.request.get(base + "/api/aquarium")
    ).json();
    assert.equal(saved.coins, 445);
    assert.equal(saved.placements.length, 2);
    assert.equal(saved.placements[1].flipped, true);
    assert.ok(saved.placements[1].x > 0.5, "drag changes the saved position");
    await page.reload();
    await page.getByTestId("aquarium-tank").waitFor();
    saved = await (await context.request.get(base + "/api/aquarium")).json();
    assert.equal(saved.fish[0].name, "Coral");
    assert.equal(saved.fish.length, 2);
    assert.equal(saved.placements.length, 2);
    await page.getByRole("button", { name: "Avatar", exact: true }).click();
    await page
      .getByTestId("shell-coin-balance")
      .getByText("445", { exact: true })
      .waitFor();
    await page.getByRole("button", { name: "Aquarium", exact: true }).click();
    await mkdir("artifacts/aquarium", { recursive: true });
    for (const width of [375, 768, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      await page.getByTestId("aquarium-tank").waitFor();
      assert.ok(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth + 1,
        ),
      );
      await page.waitForFunction(() =>
        [...document.images].every(
          (image) => image.complete && image.naturalWidth > 0,
        ),
      );
      await page.screenshot({
        path: `artifacts/aquarium/aquarium-${width}.png`,
        fullPage: true,
      });
    }
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.reload();
    await page
      .getByRole("button", { name: "Meet Coral", exact: true })
      .waitFor();
    const a = await page
      .getByRole("button", { name: "Meet Coral", exact: true })
      .boundingBox();
    await page.waitForTimeout(1000);
    const b = await page
      .getByRole("button", { name: "Meet Coral", exact: true })
      .boundingBox();
    assert.equal(Math.round(a.x), Math.round(b.x));
    // Tap frozen fish by keyboard and inspect the detail sheet.
    await page.getByRole("button", { name: "Meet Coral", exact: true }).focus();
    await page.keyboard.press("Enter");
    await page
      .getByRole("textbox", { name: "Fish name", exact: true })
      .waitFor();
    // Showcase uses only this disposable test account, with explicit test funds.
    await page.getByRole("button", { name: "Close", exact: true }).click();
    await service.db
      .prepare("UPDATE economy_accounts SET coins=2000 WHERE user_id=?")
      .run(user);
    for (const itemId of [
      "pearl-angel",
      "rose-betta",
      "aurora",
      "moon-jelly",
      "star-puffer",
      "clownfish",
      "spotted-danio",
      "neon-tetra",
      "sea-grass",
      "sea-grass",
      "coral",
      "driftwood",
      "pearl-shell",
      "cave",
    ]) {
      const purchase = await context.request.post(
        base + "/api/aquarium/purchase",
        {
          headers: { Origin: base },
          data: {
            itemId,
            requestId: "showcase-" + Math.random().toString(36).slice(2),
          },
        },
      );
      assert.equal(purchase.status(), 200);
    }
    const showcase = await (
      await context.request.get(base + "/api/aquarium")
    ).json();
    await context.request.put(base + "/api/aquarium/layout", {
      headers: { Origin: base },
      data: {
        version: showcase.version,
        placements: showcase.decorations.map((d, i) => ({
          id: d.id,
          x: (i % 6) / 5,
          y: i % 3 === 0 ? 0.93 : 1,
          flipped: i % 2 === 1,
          layer: i,
        })),
      },
    });
    await page.setViewportSize({ width: 390, height: 900 });
    await page.reload();
    await page.getByTestId("aquarium-tank").waitFor();
    await page.waitForFunction(() =>
      [...document.images].every(
        (image) => image.complete && image.naturalWidth > 0,
      ),
    );
    await page.screenshot({
      path: "artifacts/aquarium/aquarium-collected-example.png",
      fullPage: true,
    });
    await page.getByRole("button", { name: "My items", exact: true }).click();
    await page.getByTestId("aquarium-inventory").waitFor();
    await page
      .getByTestId("aquarium-inventory")
      .getByRole("button", { name: "Select Ribbon grass", exact: true })
      .click();
    await page.getByText("Owned · 2", { exact: true }).waitFor();
    // Allow the native modal fade to finish before visual captures.
    await page.waitForTimeout(350);
    for (const width of [375, 768, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      await page.waitForFunction(() =>
        [...document.images].every(
          (image) => image.complete && image.naturalWidth > 0,
        ),
      );
      await page.screenshot({
        path: `artifacts/aquarium/inventory-${width}.png`,
        fullPage: true,
      });
    }
    await page.getByRole("button", { name: "Fish", exact: true }).click();
    await page.getByRole("button", { name: "View fish", exact: true }).click();
    await page
      .getByRole("textbox", { name: "Fish name", exact: true })
      .waitFor();
    assert.deepEqual(errors, []);
  },
);
