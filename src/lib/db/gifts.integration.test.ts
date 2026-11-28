import { describe, expect, test } from "vitest";
import {
  addGiftIdea,
  addGiftee,
  listGiftees,
  removeGiftee,
  setGiftIdeaStatus,
} from "./gifts";
import { createTestUser } from "./integration-test-utils";

// KAM-104. Runs against a real local Supabase (`supabase start`).
describe("gift planner (integration)", () => {
  test("people and their ideas are private, and ideas go with the person", async () => {
    const owner = await createTestUser();
    await addGiftee(owner.client, {
      name: "Mom",
      group: "My family",
      budget: 100,
    });
    const [mom] = await listGiftees(owner.client);
    await addGiftIdea(owner.client, mom.id, {
      title: "Silk scarf",
      price: 60,
      link: null,
      notes: null,
    });
    let [withIdea] = await listGiftees(owner.client);
    expect(withIdea.gift_ideas).toHaveLength(1);
    await setGiftIdeaStatus(owner.client, withIdea.gift_ideas[0].id, "bought");
    [withIdea] = await listGiftees(owner.client);
    expect(withIdea.gift_ideas[0].status).toBe("bought");

    const stranger = await createTestUser();
    expect(await listGiftees(stranger.client)).toEqual([]);
    // Can't add an idea to someone else's person.
    await expect(
      addGiftIdea(stranger.client, mom.id, {
        title: "Sneaky",
        price: null,
        link: null,
        notes: null,
      }),
    ).rejects.toThrow();

    await removeGiftee(owner.client, mom.id);
    expect(await listGiftees(owner.client)).toEqual([]);
  });
});
