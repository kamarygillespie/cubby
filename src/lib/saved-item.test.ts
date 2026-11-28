import { describe, expect, it } from "vitest";
import { savedItemMessage } from "./saved-item";

describe("savedItemMessage", () => {
  it("says where the saved copy is", () => {
    expect(
      savedItemMessage({
        title: "Boots",
        where: "wishlist",
        purchasedAt: null,
      }),
    ).toMatchObject({
      heading: "Looks like it's already on your wishlist",
      detail: "Boots.",
    });
    expect(
      savedItemMessage({
        title: "Boots",
        where: "purchased",
        purchasedAt: "2026-11-03T12:00:00Z",
      }).detail,
    ).toBe("Boots, bought Nov 3.");
    expect(
      savedItemMessage({
        title: "Boots",
        where: "archived",
        purchasedAt: null,
      }).href("x"),
    ).toBe("/check-in");
    expect(
      savedItemMessage({
        title: "Coat",
        where: "closet",
        purchasedAt: null,
      }).href("abc"),
    ).toBe("/items/abc/edit?from=closet");
  });
});
