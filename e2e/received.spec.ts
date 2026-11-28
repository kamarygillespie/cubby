import { test, expect, seedItems } from "./fixtures";
import { admin } from "../src/lib/db/integration-test-utils";

// KAM-106: reveal claims after the holidays, mark them received, thank.
test("what I got: reveal, got it, and thank-yous", async ({ page, user }) => {
  const [scarf] = await seedItems(user.id, [
    { title: "E2E Got Scarf", price: 45 },
  ]);
  await admin.from("item_claims").insert({
    item_id: scarf.id,
    user_id: user.id,
    claimer_name: "E2E Aunt May",
    claimer_key: crypto.randomUUID(),
  });

  await page.goto("/received");
  // Nothing spoils until Reveal.
  await expect(page.getByText("E2E Aunt May")).toHaveCount(0);
  await page
    .getByRole("button", { name: "Reveal what people said they're getting" })
    .click();
  const claimed = page.getByRole("region", { name: "Claimed gifts" });
  await expect(claimed).toContainText("E2E Got Scarf");
  await expect(claimed).toContainText("From E2E Aunt May");
  await claimed.getByRole("button", { name: "Got E2E Got Scarf" }).click();
  await expect(claimed).toContainText("Received");

  // Thank-yous, grouped by giver.
  await page.reload();
  const thanks = page.getByRole("list", { name: "Thank-yous" });
  await expect(thanks).toContainText("E2E Aunt May");
  await expect(thanks).toContainText("1 to thank for");
  await thanks.getByRole("checkbox", { name: "Thanked E2E Aunt May" }).click();
  await expect(thanks).toContainText("Thanked");

  // It's in the closet as a gift.
  await page.goto("/closet");
  await expect(
    page.getByRole("listitem").filter({ hasText: "E2E Got Scarf" }),
  ).toContainText("Gift");
});
