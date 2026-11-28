import { test, expect, seedItems, seedWishlist } from "./fixtures";
import { admin } from "../src/lib/db/integration-test-utils";

// KAM-105: a list can show the owner's Looking for entries to givers.
test("share page shows Looking for ideas when the list turns them on", async ({
  page,
  user,
  browser,
}) => {
  const [mug] = await seedItems(user.id, [
    { title: "E2E Idea Mug", price: 20 },
  ]);
  const listId = await seedWishlist(user.id, "E2E Ideas List", [mug.id]);
  await admin.from("looking_for").insert({
    user_id: user.id,
    title: "E2E Desk lamp",
    budget: 60,
    notes: "warm light",
  });
  const { data } = await admin
    .from("wishlists")
    .select("share_token")
    .eq("id", listId)
    .single();
  const giver = await (await browser.newContext()).newPage();
  const shareUrl = `${new URL(page.url()).origin}/share/${data!.share_token}`;

  await giver.goto(shareUrl);
  await expect(giver.getByRole("region", { name: "Ideas" })).toHaveCount(0);

  await page.goto(`/wishlists/${listId}`);
  await page
    .getByRole("checkbox", { name: "Show my Looking for ideas" })
    .click();
  await expect(async () => {
    await giver.reload();
    await expect(giver.getByRole("region", { name: "Ideas" })).toContainText(
      "E2E Desk lamp · up to $60.00 · warm light",
      { timeout: 1000 },
    );
  }).toPass();
});
