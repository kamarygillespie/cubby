import { test, expect, openItem, seedItems, seedWishlist } from "./fixtures";

// KAM-108: put an item on lists while adding or editing it, or from its
// details, without Select mode.
test("pick lists when adding, editing, and from item details", async ({
  page,
  user,
}) => {
  const [placeholder] = await seedItems(user.id, [
    { title: "E2E Placeholder", price: 5 },
  ]);
  await seedWishlist(user.id, "E2E Xmas Mine", [placeholder.id]);
  await seedWishlist(user.id, "E2E Xmas His", [placeholder.id]);

  // Adding: tick a list under Add details.
  await page.goto("/items/new");
  await page.getByRole("button", { name: "Add without a link" }).click();
  await page.getByLabel("Title").fill("E2E Listed Mittens");
  await page.getByLabel("Item type").click();
  await page.getByRole("option").first().click();
  await page.getByRole("button", { name: "Add details" }).click();
  await page.getByRole("checkbox", { name: "E2E Xmas Mine" }).click();
  await page.getByRole("button", { name: "Add item" }).click();
  await expect(page).toHaveURL(/\/$/);

  const sheet = await openItem(page, "E2E Listed Mittens");
  await expect(
    sheet.getByRole("link", { name: "E2E Xmas Mine" }),
  ).toBeVisible();

  // From the details: add it to the other list too.
  await sheet
    .getByRole("button", { name: "Add E2E Listed Mittens to a list" })
    .click();
  await page.getByRole("checkbox", { name: "E2E Xmas His" }).click();
  await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");
  await expect(async () => {
    await page.reload();
    const again = await openItem(page, "E2E Listed Mittens");
    await expect(again.getByRole("link", { name: "E2E Xmas His" })).toBeVisible(
      {
        timeout: 1000,
      },
    );
  }).toPass();

  // Editing: untick one; it comes off that list only.
  await page.keyboard.press("Escape");
  const mittens = await openItem(page, "E2E Listed Mittens");
  await mittens.getByRole("link", { name: "Edit E2E Listed Mittens" }).click();
  await expect(
    page.getByRole("checkbox", { name: "E2E Xmas Mine" }),
  ).toBeChecked();
  await expect(
    page.getByRole("checkbox", { name: "E2E Xmas His" }),
  ).toBeChecked();
  await page.getByRole("checkbox", { name: "E2E Xmas Mine" }).click();
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page).toHaveURL(/\/$/);
  const after = await openItem(page, "E2E Listed Mittens");
  await expect(after.getByRole("link", { name: "E2E Xmas His" })).toBeVisible();
  await expect(after.getByRole("link", { name: "E2E Xmas Mine" })).toHaveCount(
    0,
  );
});
