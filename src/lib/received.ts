// After Christmas (KAM-106): received gifts grouped by giver for thank-yous.
// Pure, so it's unit-tested.

export type ReceivedGift = {
  id: string;
  title: string;
  gift_from: string | null;
  thanked_at: string | null;
};

export type ThankYouGroup = {
  // null = no giver recorded yet.
  from: string | null;
  gifts: ReceivedGift[];
  allThanked: boolean;
};

// Same giver however it's typed ("mom", "Mom "), shown as first written.
// Known givers A–Z, then the ones still to name.
export function groupThankYous(gifts: ReceivedGift[]): ThankYouGroup[] {
  const groups = new Map<string, ThankYouGroup>();
  for (const gift of gifts) {
    const name = gift.gift_from?.replace(/\s+/g, " ").trim() || null;
    const key = name ? name.toLowerCase() : "";
    const group = groups.get(key) ?? {
      from: name,
      gifts: [],
      allThanked: true,
    };
    group.gifts.push(gift);
    if (!gift.thanked_at) group.allThanked = false;
    groups.set(key, group);
  }
  return [...groups.values()].sort((a, b) =>
    a.from === null ? 1 : b.from === null ? -1 : a.from.localeCompare(b.from),
  );
}

export function parseGiftFrom(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  return raw.replace(/\s+/g, " ").trim().slice(0, 60) || null;
}
