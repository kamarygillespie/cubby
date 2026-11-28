"use server";

import { createClient } from "@/lib/supabase/server";
import { findItemByProductLink } from "@/lib/db/items";
import { normalizeProductLink } from "@/lib/item-form";

export type SavedItemMatch = {
  id: string;
  title: string;
  // Where it is now, for the message.
  where: "wishlist" | "purchased" | "gifted" | "closet" | "archived";
  // When it was bought, for "You bought this on Nov 3".
  purchasedAt: string | null;
};

// Duplicate check on Add item (KAM-107): is this product link already
// saved? Same store page, ignoring tracking and other query details. RLS
// limits it to the caller's own items.
export async function findSavedItemAction(
  link: string,
): Promise<SavedItemMatch | null> {
  const url = normalizeProductLink(link);
  if (!url) return null;
  try {
    const item = await findItemByProductLink(await createClient(), url);
    if (!item) return null;
    const where: SavedItemMatch["where"] = item.archived_at
      ? "archived"
      : item.source === "closet"
        ? "closet"
        : item.purchased
          ? "purchased"
          : item.gifted
            ? "gifted"
            : "wishlist";
    return {
      id: item.id,
      title: item.title,
      where,
      purchasedAt: item.purchased_date,
    };
  } catch {
    return null;
  }
}
