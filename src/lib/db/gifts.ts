import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";
import type { GiftIdeaInput, GiftStatus, GifteeInput } from "@/lib/gifts";

type DbClient = SupabaseClient<Database>;

// Gift-giving planner (KAM-104). Through RLS: the owner's own rows only, and
// ideas must belong to one of the owner's people.

export async function listGiftees(supabase: DbClient) {
  const { data, error } = await supabase
    .from("giftees")
    .select(
      "id, name, group_name, budget, created_at, gift_ideas(id, title, price, link, notes, status, created_at)",
    )
    .order("created_at", { ascending: true })
    .order("created_at", { referencedTable: "gift_ideas", ascending: true });
  if (error) throw error;
  return data;
}

export type Giftee = Awaited<ReturnType<typeof listGiftees>>[number];

export async function addGiftee(supabase: DbClient, input: GifteeInput) {
  const { error } = await supabase.from("giftees").insert({
    name: input.name,
    group_name: input.group,
    budget: input.budget,
  });
  if (error) throw error;
}

export async function updateGifteeBudget(
  supabase: DbClient,
  id: string,
  budget: number | null,
) {
  const { error } = await supabase
    .from("giftees")
    .update({ budget })
    .eq("id", id);
  if (error) throw error;
}

export async function removeGiftee(supabase: DbClient, id: string) {
  const { error } = await supabase.from("giftees").delete().eq("id", id);
  if (error) throw error;
}

export async function addGiftIdea(
  supabase: DbClient,
  gifteeId: string,
  input: GiftIdeaInput,
) {
  const { error } = await supabase.from("gift_ideas").insert({
    giftee_id: gifteeId,
    title: input.title,
    price: input.price,
    link: input.link,
    notes: input.notes,
  });
  if (error) throw error;
}

export async function setGiftIdeaStatus(
  supabase: DbClient,
  id: string,
  status: GiftStatus,
) {
  const { error } = await supabase
    .from("gift_ideas")
    .update({ status })
    .eq("id", id);
  if (error) throw error;
}

export async function removeGiftIdea(supabase: DbClient, id: string) {
  const { error } = await supabase.from("gift_ideas").delete().eq("id", id);
  if (error) throw error;
}
