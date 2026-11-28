import { beforeAll, describe, expect, test } from "vitest";
import { listItemTypes } from "./item-types";
import { createItem, getItem } from "./items";
import {
  listOpenClaims,
  listReceivedGifts,
  markReceived,
  setThanked,
} from "./received";
import { admin, createTestUser } from "./integration-test-utils";

// KAM-106. Runs against a real local Supabase (`supabase start`).
describe("what I got (integration)", () => {
  let itemTypeId: string;

  beforeAll(async () => {
    itemTypeId = (await listItemTypes(admin))[0].id;
  });

  test("claims → got it → thank-you, for the owner only", async () => {
    const owner = await createTestUser();
    const scarf = await createItem(owner.client, {
      title: "Scarf",
      item_type_id: itemTypeId,
    });
    await admin.from("item_claims").insert({
      item_id: scarf.id,
      user_id: owner.userId,
      claimer_name: "Aunt May",
      claimer_key: crypto.randomUUID(),
    });

    expect(await listOpenClaims(owner.client)).toEqual([
      {
        itemId: scarf.id,
        title: "Scarf",
        from: "Aunt May",
        boughtByOwner: false,
      },
    ]);
    const stranger = await createTestUser();
    expect(await listOpenClaims(stranger.client)).toEqual([]);

    await markReceived(owner.client, scarf.id, "Aunt May");
    const got = await getItem(owner.client, scarf.id);
    expect(got).toMatchObject({
      gifted: true,
      purchased: false,
      gift_from: "Aunt May",
    });
    // Received, so it's no longer an open claim, and it's a gift to thank for.
    expect(await listOpenClaims(owner.client)).toEqual([]);
    const [received] = await listReceivedGifts(owner.client);
    expect(received).toMatchObject({ title: "Scarf", thanked_at: null });

    await setThanked(owner.client, [scarf.id], true);
    expect(
      (await listReceivedGifts(owner.client))[0].thanked_at,
    ).not.toBeNull();
    await setThanked(owner.client, [scarf.id], false);
    expect((await listReceivedGifts(owner.client))[0].thanked_at).toBeNull();
  });
});
