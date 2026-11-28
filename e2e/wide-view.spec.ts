import { test, expect, seedItems } from "./fixtures";

// KAM-110: Wide view drops the page's width cap on desktop, so more cards
// fit across; the choice survives a reload.
test("Wide view fits more cards across on desktop and is remembered", async ({
  page,
  user,
  isMobile,
}) => {
  test.skip(isMobile, "Wide view is desktop-only");
  await page.setViewportSize({ width: 1440, height: 900 });
  await seedItems(
    user.id,
    Array.from({ length: 12 }, (_, i) => ({
      title: `E2E Wide ${String(i + 1).padStart(2, "0")}`,
      price: 10,
    })),
  );
  await page.reload();

  const cards = page.getByRole("listitem").filter({ hasText: "E2E Wide" });
  await expect(cards).toHaveCount(12);
  // Cards sharing the first card's top edge make up the first row.
  const perRow = async () => {
    const tops = await cards.evaluateAll((els) =>
      els.map((el) => Math.round(el.getBoundingClientRect().top)),
    );
    return tops.filter((t) => t === tops[0]).length;
  };
  expect(await perRow()).toBe(4);

  const toggle = page.getByRole("button", { name: "Wide view" });
  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-pressed", "true");
  await expect.poll(perRow).toBe(6);

  await page.reload();
  await expect(cards).toHaveCount(12);
  expect(await perRow()).toBe(6);

  await page.getByRole("button", { name: "Wide view" }).click();
  await expect.poll(perRow).toBe(4);
});
