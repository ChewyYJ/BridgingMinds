import { expect, test } from "@playwright/test";

test.use({ channel: "chrome", viewport: { width: 390, height: 844 } });
test.setTimeout(120000);
const base = process.env.E2E_WEB_URL || "http://localhost:3002";

test("topic wheel draws a topic, retains it on failure, and plans the selected prompt", async ({
  page,
}, info) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(base);
  await page.getByRole("button", { name: "Try as guest", exact: true }).click();
  await page
    .getByRole("textbox", { name: "Your name", exact: true })
    .fill("Topic preview");
  await page
    .getByRole("button", { name: "Start learning", exact: true })
    .click();
  const initialResponse = page.waitForResponse(
    (response) =>
      response.url().endsWith("/api/sessions") &&
      response.request().method() === "POST",
  );
  await page.getByRole("button", { name: "Spin & Speak", exact: true }).click();
  const initial = await (await initialResponse).json();
  expect(initial.newsSource).toBeUndefined();
  expect(initial.prompt.question).toBeTruthy();
  const question = page.getByTestId("daily-news-question");
  await expect(page.getByRole("button", { name: "Back", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Navigate to Home", exact: true })).toBeVisible();
  await expect(question).toHaveCount(0);
  await expect(
    page.getByText("Spin to reveal your topic", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Plan your response", exact: true }),
  ).toHaveCount(0);
  const wheel = page.getByRole("button", {
    name: "Spin the wheel",
    exact: true,
  });
  const nextResponse = page.waitForResponse(
    (response) =>
      response.url().endsWith("/api/sessions") &&
      response.request().method() === "POST",
  );
  await wheel.click();
  await expect(wheel).toBeDisabled();
  await expect(
    page.getByRole("button", { name: "Plan your response", exact: true }),
  ).toHaveCount(0);
  await expect(question).toHaveCount(0);
  const next = await (await nextResponse).json();
  expect(next.prompt.id).not.toBe(initial.prompt.id);
  await expect(question).toContainText(next.prompt.question);
  await expect(wheel).toBeEnabled();
  for (const width of [390, 1440]) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 1000 });
    await expect(page.getByRole("button", { name: "Navigate to Home", exact: true })).toBeVisible();
    await page.screenshot({
      path: info.outputPath(`topic-wheel-${width}.png`),
      fullPage: true,
    });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
  }
  await page.reload();
  await expect(question).toContainText(next.prompt.question);
  const keys: string[] = [];
  let fail = true;
  await page.route("**/api/sessions", async (route) => {
    if (route.request().method() !== "POST") return route.continue();
    keys.push(route.request().postDataJSON().idempotencyKey);
    if (fail)
      return route.fulfill({
        status: 503,
        json: { error: "Topics are temporarily unavailable." },
      });
    return route.fallback();
  });
  await wheel.click();
  await expect(page.getByRole("alert")).toContainText(
    "Topics are temporarily unavailable",
  );
  await expect(question).toContainText(next.prompt.question);
  await expect(wheel).toBeEnabled();
  fail = false;
  await page.emulateMedia({ reducedMotion: "reduce" });
  const lastResponse = page.waitForResponse(
    (response) =>
      response.url().endsWith("/api/sessions") &&
      response.request().method() === "POST",
  );
  await wheel.click();
  const last = await (await lastResponse).json();
  await expect(question).toContainText(last.prompt.question);
  expect(keys).toHaveLength(2);
  expect(keys[0]).toBe(keys[1]);
  await page
    .getByRole("button", { name: "Plan your response", exact: true })
    .click();
  await expect(page.getByTestId("daily-screen-board")).toContainText(
    last.prompt.question,
  );
  await expect(page.getByTestId("daily-screen-board")).toContainText("01:00");
  await page.getByRole("tab", { name: "Notepad", exact: true }).click();
  await page.getByRole("textbox", { name: "Your ideas", exact: true }).fill("My optional notes: explain one practical example.");
  await page.getByRole("button", { name: "Ready to speak", exact: true }).click();
  await expect(page.getByRole("heading", {name:last.prompt.question,exact:true})).toBeVisible();
  await expect(page.getByTestId("speaking-notes")).toHaveCount(0);
  await page.getByRole("button", {name:"Show my notes",exact:true}).click();
  await expect(page.getByTestId("speaking-notes")).toContainText("My optional notes");
  await page.getByRole("button", {name:"Hide my notes",exact:true}).click();
  await expect(page.getByTestId("speaking-notes")).toHaveCount(0);

  await page.getByRole("button", { name: "Back", exact: true }).click();
  await expect(question).toContainText(last.prompt.question);
  await expect(wheel).toHaveCount(0); // An existing board must not be attached to a new question.
  await expect(page.getByRole("button", { name: "Navigate to Home", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Back", exact: true }).click();
  await expect(page.getByRole("button", { name: "Spin & Speak", exact: true })).toBeVisible();
  expect(errors).toEqual([]);
});
