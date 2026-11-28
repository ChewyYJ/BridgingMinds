import { test, expect } from "@playwright/test";
import { EXAMPLE_MATCH } from "../src/role3/debate-example";
const base = process.env.E2E_WEB_URL || "http://localhost:3002";
const api = base.includes(":8081")
  ? "http://localhost:3001/api"
  : `${base}/api`;
test.use({ channel: "chrome", viewport: { width: 390, height: 900 } });
test("completed match shows a compact, expandable judge and devil’s advocate audit", async ({
  page,
}, info) => {
  const headers = { Origin: base };
  await page.request.post(`${api}/auth/guest`, { headers, data: {} });
  await page.request.patch(`${api}/me`, {
    headers,
    data: {
      displayName: "Review UI",
      onboardingComplete: true,
      reducedMotion: true,
    },
  });
  const match = {
    ...EXAMPLE_MATCH,
    id: "review-ui-fixture",
    evaluation: {
      ...EXAMPLE_MATCH.evaluation!,
      review: {
        version: "judge-review-v1",
        judgeModel: "fixture",
        criticModel: "fixture",
        passes: 3,
        status: "reviewed",
        summary: "Both sides were checked against the transcript.",
        challenges: [
          {
            criterion: "reasoning",
            side: "ai",
            reason: "The original score overstated the opponent’s reasoning.",
            evidence: [],
          },
        ],
        resolutions: [
          {
            challenge: 0,
            decision: "accepted",
            reason:
              "The score now reflects the missing link between cost and the conclusion.",
          },
        ],
      },
    },
  };
  await page.route("**/api/debate/history?*", (r) =>
    r.fulfill({ json: { sessions: [match], tournaments: [], hasMore: false } }),
  );
  await page.route("**/api/debate/sessions/review-ui-fixture", (r) =>
    r.fulfill({ json: match }),
  );
  await page.goto(`${base}/tournament`);
  await page.getByRole("button", { name: "My record", exact: true }).click();
  await page.getByTestId("match-history-row").click();
  const review = page.getByTestId("debate-judging-review");
  await expect(review).toBeVisible();
  await expect(
    review.getByText("Both sides were checked against the transcript.", {
      exact: true,
    }),
  ).toHaveCount(0);
  await review
    .getByRole("button", { name: "How this was judged", exact: true })
    .click();
  await expect(review).toContainText("Reviewer: The original score overstated");
  await expect(review).toContainText("Final judge: The score now reflects");
  await expect(review).toContainText(
    "Separate AI reviews using the same model",
  );
  await page.screenshot({
    path: info.outputPath("judging-review-mobile.png"),
    fullPage: true,
  });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
});
