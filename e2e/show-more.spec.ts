import { test, expect, seedItems } from "./fixtures";

test("long wishlists load 50 cards at a time as you scroll; totals stay complete", async ({
  page,
  user,
}) => {
  await seedItems(
    user.id,
    Array.from({ length: 60 }, (_, i) => ({
      title: `E2E Bulk ${String(i + 1).padStart(2, "0")}`,
      price: 10,
    })),
  );
  await page.reload();

  const cards = page.getByRole("listitem").filter({ hasText: "E2E Bulk" });
  await expect(cards).toHaveCount(50);

  // Grouped view: the header still counts and totals all 60
  await page.goto("/?group=category");
  await expect(page.getByText("60 items · $600.00")).toBeVisible();
  await expect(cards).toHaveCount(50);

  // Reaching the bottom loads the rest, no tap needed (KAM-109)
  await cards.nth(49).scrollIntoViewIfNeeded();
  await expect(cards).toHaveCount(60);
  await expect(page).toHaveURL(/group=category/); // other params survive
  await expect(page.getByRole("link", { name: /more/ })).toHaveCount(0);
});
