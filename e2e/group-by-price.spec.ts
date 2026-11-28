import { test, expect, seedItems } from "./fixtures";

// KAM-111: Filter → By price groups items into price bands, cheapest first.
test("group items by price band", async ({ page, user }) => {
  await seedItems(user.id, [
    { title: "E2E Socks", price: 12 },
    { title: "E2E Sweater", price: 64 },
    { title: "E2E Coat", price: 240 },
  ]);
  await page.goto("/?group=price");

  const headings = page
    .getByRole("heading", { level: 2 })
    .filter({ hasText: "$" });
  await expect(headings).toHaveText(["Under $30", "$30–$100", "$100+"]);
  await expect(
    page.locator("section").filter({ hasText: "$100+" }).getByText("E2E Coat"),
  ).toBeVisible();
  await expect(page.getByText("By price")).toBeVisible(); // its filter chip
});
