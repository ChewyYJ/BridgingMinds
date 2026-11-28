import { test, expect } from "@playwright/test";
import { EXAMPLE_MATCH } from "../src/role3/debate-example";
const base = process.env.E2E_WEB_URL || "http://localhost:3002";
const api = base.includes(":8081")
  ? "http://localhost:3001/api"
  : `${base}/api`;
test.use({ channel: "chrome", viewport: { width: 390, height: 900 } });
test("Done archives the report; a fresh hidden question starts its clock only on Begin debate", async ({
  page,
}) => {
  const headers = { Origin: base };
  await page.request.post(`${api}/auth/guest`, { headers, data: {} });
  await page.request.patch(`${api}/me`, {
    headers,
    data: {
      displayName: "Debate flow",
      onboardingComplete: true,
      reducedMotion: true,
    },
  });
  const catalog = await (
    await page.request.get(`${api}/debate/catalog`)
  ).json();
  const old = {
    ...EXAMPLE_MATCH,
    id: "completed-flow-fixture",
    topic: catalog.tournamentTopics[0],
    tournamentId: "finished-draw-run",
  };
  const sessions = [old];
  await page.route("**/api/debate/history?*", (r) =>
    r.fulfill({
      json: {
        sessions,
        tournaments: [
          {
            id: old.tournamentId,
            status: "active",
            currentSessionId: old.id,
            round: 1,
            topic: old.topic,
            bracket: [catalog.boss],
            matches: [{ sessionId: old.id, outcome: "draw" }],
          },
        ],
        hasMore: false,
      },
    }),
  );
  await page.route(`**/api/debate/sessions/${old.id}`, (r) =>
    r.fulfill({ json: old }),
  );
  await page.goto(`${base}/tournament`);
  await page.getByRole("button", { name: "My record", exact: true }).click();
  await page.getByTestId("match-history-row").click();
  await expect(page.getByTestId("debate-performance-report")).toBeVisible();
  await page.getByRole("button", { name: "Done", exact: true }).click();
  await expect(page.getByTestId("tournament-lobby")).toBeVisible();
  await expect(page.getByTestId("debate-performance-report")).toHaveCount(0);
  await expect(page.getByText(old.topic.title, { exact: true })).toHaveCount(0);
  await page.reload();
  await expect(page.getByTestId("tournament-lobby")).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Continue Debate", exact: true }),
  ).toHaveCount(0);
  const created = page.waitForResponse(
    (r) =>
      /\/api\/debate\/(tournaments|sessions)$/.test(r.url()) &&
      r.request().method() === "POST",
  );
  await page.getByRole("button", { name: "Start Debate", exact: true }).click();
  const payload = await (await created).json();
  let match = payload.session || payload;
  expect(match.id).not.toBe(old.id);
  expect(match.topic.id).not.toBe(old.topic.id);
  expect(match.preparation.startedAt).toBeNull();
  await expect(page.getByText(match.topic.title, { exact: true })).toHaveCount(
    0,
  );
  await page.getByTestId("spin-debate-side").click();
  await expect(page.getByTestId("reveal-debate-question")).toBeVisible();
  await expect(page.getByText(match.topic.title, { exact: true })).toHaveCount(
    0,
  );
  expect(
    (
      await (
        await page.request.get(`${api}/debate/sessions/${match.id}`)
      ).json()
    ).preparation.startedAt,
  ).toBeNull();
  let failReveal = true;
  await page.route(
    `**/api/debate/sessions/${match.id}/preparation`,
    async (r) => {
      if (r.request().postDataJSON().action === "reveal" && failReveal) {
        failReveal = false;
        return r.fulfill({ status: 503, json: { error: "Please try again." } });
      }
      const response = await r.fetch();
      match = await response.json();
      const i = sessions.findIndex((s) => s.id === match.id);
      if (i === -1) sessions.unshift(match);
      else sessions[i] = match;
      await r.fulfill({ response });
    },
  );
  await page.getByTestId("reveal-debate-question").click();
  await expect(
    page.getByText("Please try again.", { exact: true }),
  ).toBeVisible();
  await expect(page.getByText(match.topic.title, { exact: true })).toHaveCount(
    0,
  );
  await page.getByTestId("reveal-debate-question").click();
  await expect(page.getByTestId("debate-preparation")).toBeVisible();
  await expect(
    page.getByText(match.topic.title, { exact: true }),
  ).toBeVisible();
  await expect(page.getByTestId("debate-preparation-timer")).toHaveText(
    /0[45]:[0-5]\d/,
  );
  const endsAt = match.preparation.endsAt;
  expect(Date.parse(endsAt) - Date.parse(match.preparation.startedAt)).toBe(
    300000,
  );
  await page
    .getByRole("textbox", { name: "Your ideas", exact: true })
    .fill("My claim and a concrete example.");
  await page.reload();
  await expect(page.getByTestId("debate-preparation")).toBeVisible();
  await expect(
    page.getByRole("textbox", { name: "Your ideas", exact: true }),
  ).toHaveValue("My claim and a concrete example.");
  expect(match.preparation.endsAt).toBe(endsAt);
  await page.clock.install();
  await page.clock.fastForward(301000);
  await expect(page.getByTestId("realtime-debate-match")).toBeVisible();
  expect(match.preparation.completedAt).toBeTruthy();
  expect(match.preparation.planningBoard.notepad).toBe(
    "My claim and a concrete example.",
  );
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
});
