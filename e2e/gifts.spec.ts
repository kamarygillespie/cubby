import { test, expect } from "./fixtures";

// KAM-104: plan gifts for people, with budgets.
test("plan gifts: people, ideas, statuses and budget", async ({
  page,
  context,
}) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto("/gifts");

  await page.getByLabel("Name").fill("E2E Mom");
  await page.getByLabel("Group (optional)").fill("My family");
  await page.getByLabel("Budget").fill("100");
  await page.getByRole("button", { name: "Add", exact: true }).click();

  const mom = page.getByRole("listitem", { name: "E2E Mom" });
  await expect(mom).toBeVisible();
  await expect(page.getByRole("heading", { name: "My family" })).toBeVisible();
  await expect(mom).toContainText("$0.00 of $100.00 spent");

  await mom.getByRole("button", { name: "Add a gift" }).click();
  await mom.getByLabel("Gift idea for E2E Mom").fill("Silk scarf");
  await mom.getByLabel("Price").fill("60");
  await mom.getByRole("button", { name: "Add gift" }).click();
  await expect(mom.getByText("Silk scarf")).toBeVisible();
  await mom.getByLabel("Gift idea for E2E Mom").fill("Candle");
  await mom.getByLabel("Price").fill("55");
  await mom.getByRole("button", { name: "Add gift" }).click();
  await expect(mom.getByText("Candle")).toBeVisible();
  await mom.getByRole("button", { name: "Done" }).click();

  // Ideas don't count until bought.
  await expect(mom).toContainText("$0.00 of $100.00 spent");
  await mom.getByRole("button", { name: /^Silk scarf: Idea/ }).click();
  await expect(mom).toContainText("$60.00 of $100.00 spent");
  await mom.getByRole("button", { name: /^Candle: Idea/ }).click();
  await expect(mom).toContainText("$115.00 of $100.00: $15.00 over");

  // Copy for ideas.
  await mom.getByRole("button", { name: "Copy for ideas" }).click();
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  expect(copied).toContain("Suggest 8 gift ideas for E2E Mom");
  expect(copied).toContain("Already getting them:\n- Silk scarf\n- Candle");

  // Overall summary.
  const overall = page.getByRole("region", { name: "Overall" });
  await expect(overall).toContainText("$115.00");
  await expect(overall).toContainText("of $100.00");
});
