import { beforeAll, describe, expect, test } from "vitest";
import { listItemTypes } from "./item-types";
import {
  addItemsToWishlists,
  createWishlist,
  getWishlist,
  setWishlistShowLookingFor,
} from "./wishlists";
import {
  addLookingFor,
  listLookingFor,
  markLookingForFound,
} from "./looking-for";
import { createItem, updateItem } from "./items";
import {
  getSharedListExtras,
  getSizes,
  saveSizes,
  setWishlistShowSizes,
} from "./sizes";
import {
  admin,
  createAnonClient,
  createTestUser,
} from "./integration-test-utils";

// KAM-78 + KAM-80. Runs against a real local Supabase (`supabase start`).
describe("share page sizes and most wanted (integration)", () => {
  let bootsTypeId: string;

  beforeAll(async () => {
    const types = await listItemTypes(admin);
    bootsTypeId = types.find((t) => t.name === "Boots")!.id;
  });

  test("shares sizes, item types and a 5-star flag, nothing more", async () => {
    const owner = await createTestUser();
    await saveSizes(owner.client, { shoes: "8.5", tops: "M" });
    expect(await getSizes(owner.client)).toEqual({ shoes: "8.5", tops: "M" });

    const [loved, liked, bought] = await Promise.all(
      [5, 3, 5].map((interest_level, i) =>
        createItem(owner.client, {
          title: `Item ${i}`,
          item_type_id: bootsTypeId,
          interest_level,
        }),
      ),
    );
    await updateItem(owner.client, bought.id, { purchased: true });
    const list = await createWishlist(owner.client, "Birthday");
    await addItemsToWishlists(
      owner.client,
      [loved.id, liked.id, bought.id],
      [list.id],
    );
    const { share_token } = (await getWishlist(owner.client, list.id))!;

    const anon = createAnonClient();
    const extras = await getSharedListExtras(anon, share_token);
    expect(extras.sizes).toEqual({ shoes: "8.5", tops: "M" });
    expect(extras.items.get(loved.id)).toEqual({
      itemType: "Boots",
      category: "Shoes",
      mostWanted: true,
      inStock: null,
      stockSize: null,
    });
    expect(extras.items.get(liked.id)?.mostWanted).toBe(false);
    // Purchased items aren't on the share page, so nothing about them is.
    expect(extras.items.has(bought.id)).toBe(false);

    // The raw response never carries the star rating itself.
    const raw = await anon.rpc("get_shared_list_extras", {
      token: share_token,
    });
    expect(JSON.stringify(raw.data)).not.toContain("interest");

    await setWishlistShowSizes(owner.client, list.id, false);
    expect((await getSharedListExtras(anon, share_token)).sizes).toBeNull();
  });

  test("unknown tokens get nothing, and nobody else can change your sizes", async () => {
    const anon = createAnonClient();
    const none = await getSharedListExtras(anon, crypto.randomUUID());
    expect(none.sizes).toBeNull();
    expect(none.items.size).toBe(0);

    const owner = await createTestUser();
    const stranger = await createTestUser();
    await saveSizes(owner.client, { rings: "6" });
    await stranger.client
      .from("profiles")
      .update({ sizes: { rings: "99" } })
      .eq("id", owner.userId);
    expect(await getSizes(owner.client)).toEqual({ rings: "6" });
  });

  test("Looking for entries are shared only when the list turns them on (KAM-105)", async () => {
    const owner = await createTestUser();
    const list = await createWishlist(owner.client, "Christmas");
    const { share_token } = (await getWishlist(owner.client, list.id))!;
    await addLookingFor(owner.client, {
      title: "Desk lamp",
      budget: 60,
      notes: "warm light",
    });
    await addLookingFor(owner.client, {
      title: "Rain jacket",
      budget: null,
      notes: null,
    });
    const [jacket] = (await listLookingFor(owner.client)).filter(
      (e) => e.title === "Rain jacket",
    );
    const item = await createItem(owner.client, {
      title: "Packable jacket",
      item_type_id: bootsTypeId,
    });
    await markLookingForFound(owner.client, jacket.id, item.id);

    const anon = createAnonClient();
    expect((await getSharedListExtras(anon, share_token)).lookingFor).toEqual(
      [],
    );

    await setWishlistShowLookingFor(owner.client, list.id, true);
    // Open entries only: the found rain jacket isn't an idea any more.
    expect((await getSharedListExtras(anon, share_token)).lookingFor).toEqual([
      { title: "Desk lamp", budget: 60, notes: "warm light" },
    ]);
  });
});
