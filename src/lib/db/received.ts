import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";

type DbClient = SupabaseClient<Database>;

// After Christmas (KAM-106). Through RLS: the owner's own items and claims.

// Gifts received: gifted to her, not bought by her, on her wishlist.
export async function listReceivedGifts(supabase: DbClient) {
  const { data, error } = await supabase
    .from("items")
    .select("id, title, image_url, gift_from, thanked_at")
    .eq("source", "wishlist")
    .eq("gifted", true)
    .eq("purchased", false)
    .order("updated_at", { ascending: false });
  if (error) throw error;
  return data;
}

// What givers said they're getting and haven't been marked received yet.
// Only called after the owner taps Reveal, so it never spoils by accident.
export async function listOpenClaims(supabase: DbClient) {
  const { data, error } = await supabase
    .from("item_claims")
    .select("item_id, claimer_name, item:items(title, gifted, purchased)")
    .order("created_at", { ascending: true });
  if (error) throw error;
  return data
    .filter((c) => c.item && !c.item.gifted)
    .map((c) => ({
      itemId: c.item_id,
      title: c.item!.title,
      from: c.claimer_name,
      boughtByOwner: c.item!.purchased,
    }));
}

// "Got it": received as a gift (so it moves to the closet), from whom.
export async function markReceived(
  supabase: DbClient,
  itemId: string,
  from: string | null,
) {
  const { error } = await supabase
    .from("items")
    .update({ gifted: true, gift_from: from })
    .eq("id", itemId);
  if (error) throw error;
}

export async function setGiftFrom(
  supabase: DbClient,
  itemId: string,
  from: string | null,
) {
  const { error } = await supabase
    .from("items")
    .update({ gift_from: from })
    .eq("id", itemId);
  if (error) throw error;
}

export async function setThanked(
  supabase: DbClient,
  itemIds: string[],
  thanked: boolean,
) {
  if (itemIds.length === 0) return;
  const { error } = await supabase
    .from("items")
    .update({ thanked_at: thanked ? new Date().toISOString() : null })
    .in("id", itemIds);
  if (error) throw error;
}
