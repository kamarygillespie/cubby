import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";
import { requireUserId } from "./auth";
import { ITEM_SELECT } from "./items";
import {
  toSharedWishlist,
  type SharedWishlistRow,
  wishlistItemPairs,
} from "@/lib/wishlists";

type DbClient = SupabaseClient<Database>;

export async function listWishlists(supabase: DbClient) {
  const { data, error } = await supabase
    .from("wishlists")
    .select("id, name, share_token, created_at, wishlist_items(item_id)")
    .order("name");

  if (error) throw error;
  return data;
}

export type Wishlist = Awaited<ReturnType<typeof listWishlists>>[number];

// For the /wishlists overview: each list with just the prices of its items
// (not every item in full), so totals don't load the whole wishlist (KAM-45).
export async function listWishlistsWithPrices(supabase: DbClient) {
  const { data, error } = await supabase
    .from("wishlists")
    .select(
      "id, name, occasion_date, wishlist_items(item_id, item:items(price, sale_price))",
    )
    .order("name");

  if (error) throw error;
  return data;
}

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Public, no-login read. Deliberately goes through the SECURITY DEFINER
// get_shared_wishlist() rather than table access — the one sanctioned RLS
// bypass in the app (see ARCHITECTURE.md "Public Wishlist Sharing"). Works
// with an anonymous or signed-in client. Null for unknown/malformed tokens.
export async function getSharedWishlist(supabase: DbClient, token: string) {
  if (!UUID_RE.test(token)) return null;

  const { data, error } = await supabase.rpc("get_shared_wishlist", { token });
  if (error) throw error;
  // Generated types mark every column non-null; see SharedWishlistRow.
  return toSharedWishlist(data as SharedWishlistRow[]);
}

// Returns null (not an error) for a malformed id, a missing list, or someone
// else's list — RLS makes the last two indistinguishable, and all should 404.
export async function getWishlist(supabase: DbClient, id: string) {
  if (!UUID_RE.test(id)) return null;

  const { data, error } = await supabase
    .from("wishlists")
    .select(
      `id, name, share_token, show_sizes, show_notes, show_looking_for, occasion_date, created_at, wishlist_items(added_at, item:items(${ITEM_SELECT}))`,
    )
    .eq("id", id)
    .order("added_at", { referencedTable: "wishlist_items", ascending: false })
    .maybeSingle();

  if (error) throw error;
  return data;
}

export async function renameWishlist(
  supabase: DbClient,
  id: string,
  name: string,
) {
  const { error } = await supabase
    .from("wishlists")
    .update({ name })
    .eq("id", id);
  if (error) throw error;
}

// wishlist_items rows cascade; the items themselves are untouched.
export async function deleteWishlist(supabase: DbClient, id: string) {
  const { error } = await supabase.from("wishlists").delete().eq("id", id);
  if (error) throw error;
}

export async function removeItemFromWishlist(
  supabase: DbClient,
  wishlistId: string,
  itemId: string,
) {
  const { error } = await supabase
    .from("wishlist_items")
    .delete()
    .eq("wishlist_id", wishlistId)
    .eq("item_id", itemId);
  if (error) throw error;
}

export async function createWishlist(supabase: DbClient, name: string) {
  const userId = await requireUserId(supabase);

  const { data, error } = await supabase
    .from("wishlists")
    .insert({ name, user_id: userId })
    .select("id, name")
    .single();

  if (error) throw error;
  return data;
}

// Idempotent: pairs already on a list are left alone rather than erroring.
// RLS rejects the whole batch if any wishlist or item isn't the caller's.
export async function addItemsToWishlists(
  supabase: DbClient,
  itemIds: string[],
  wishlistIds: string[],
) {
  const rows = wishlistItemPairs(itemIds, wishlistIds);
  if (rows.length === 0) return;

  const { error } = await supabase.from("wishlist_items").upsert(rows, {
    onConflict: "wishlist_id,item_id",
    ignoreDuplicates: true,
  });

  if (error) throw error;
}

// The list's occasion (KAM-79), "YYYY-MM-DD" or null to clear. RLS limits it
// to the owner's lists.
export async function setOccasionDate(
  supabase: DbClient,
  wishlistId: string,
  date: string | null,
) {
  const { error } = await supabase
    .from("wishlists")
    .update({ occasion_date: date })
    .eq("id", wishlistId);
  if (error) throw error;
}

// Show item notes on this list's share page (KAM-101). On by default.
export async function setWishlistShowNotes(
  supabase: DbClient,
  wishlistId: string,
  show: boolean,
) {
  const { error } = await supabase
    .from("wishlists")
    .update({ show_notes: show })
    .eq("id", wishlistId);
  if (error) throw error;
}

// Show the owner's Looking for entries on this list's share page (KAM-105).
// Off by default.
export async function setWishlistShowLookingFor(
  supabase: DbClient,
  wishlistId: string,
  show: boolean,
) {
  const { error } = await supabase
    .from("wishlists")
    .update({ show_looking_for: show })
    .eq("id", wishlistId);
  if (error) throw error;
}

// The lists an item is on (KAM-108). RLS limits it to the caller's own.
export async function listIdsForItem(
  supabase: DbClient,
  itemId: string,
): Promise<string[]> {
  const { data, error } = await supabase
    .from("wishlist_items")
    .select("wishlist_id")
    .eq("item_id", itemId);
  if (error) throw error;
  return data.map((row) => row.wishlist_id);
}
