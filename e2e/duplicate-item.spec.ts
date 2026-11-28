import { test, expect, seedItems } from "./fixtures";
import { admin } from "../src/lib/db/integration-test-utils";

// KAM-107: adding a link that's already saved says so.
test("adding a link that's already saved points to the saved item", async ({
  page,
  user,
}) => {
  const [boots] = await seedItems(user.id, [
    { title: "E2E Saved Boots", price: 120 },
  ]);
  await admin
    .from("items")
    .update({ link: "https://shop.example/products/boots" })
    .eq("id", boots.id);
  await page.route("**/functions/v1/link-autofill", (route) =>
    route.fulfill({
      json: {
        title: "Boots",
        image: null,
        price: 120,
        salePrice: null,
        store: "Shop",
      },
      headers: { "access-control-allow-origin": "*" },
    }),
  );

  await page.goto("/items/new");
  // Same product page, with tracking added.
  await page
    .getByLabel("Product link")
    .fill("https://shop.example/products/boots?utm_source=instagram");
  await page.getByRole("button", { name: "Find details" }).click();

  await expect(
    page.getByText("Looks like it's already on your wishlist"),
  ).toBeVisible();
  await expect(page.getByText("E2E Saved Boots.")).toBeVisible();
  await expect(page.getByRole("link", { name: "Open it" })).toHaveAttribute(
    "href",
    `/items/${boots.id}/edit`,
  );

  // Add anyway dismisses it.
  await page.getByRole("button", { name: "Add anyway" }).click();
  await expect(
    page.getByText("Looks like it's already on your wishlist"),
  ).toHaveCount(0);

  // A different product: no warning.
  await page.goto("/items/new");
  await page
    .getByLabel("Product link")
    .fill("https://shop.example/products/scarf");
  await page.getByRole("button", { name: "Find details" }).click();
  await expect(
    page.getByRole("region", { name: "Product found" }),
  ).toBeVisible();
  await expect(
    page.getByText("Looks like it's already on your wishlist"),
  ).toHaveCount(0);
});
