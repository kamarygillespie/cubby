"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import {
  addGiftIdea,
  addGiftee,
  removeGiftIdea,
  removeGiftee,
  setGiftIdeaStatus,
  updateGifteeBudget,
} from "@/lib/db/gifts";
import {
  GIFT_STATUSES,
  parseGiftIdea,
  parseGiftee,
  type GiftStatus,
} from "@/lib/gifts";

// Gift-giving planner (KAM-104).
type FormResult = { error?: string; ok?: boolean } | null;

export async function addGifteeAction(
  _prev: FormResult,
  formData: FormData,
): Promise<FormResult> {
  const parsed = parseGiftee({
    name: formData.get("name"),
    group: formData.get("group"),
    budget: formData.get("budget"),
  });
  if (!parsed.ok) return { error: parsed.error };
  try {
    await addGiftee(await createClient(), parsed.value);
  } catch {
    return { error: "Couldn't add them. Try again." };
  }
  revalidatePath("/gifts");
  return { ok: true };
}

export async function addGiftIdeaAction(
  gifteeId: string,
  _prev: FormResult,
  formData: FormData,
): Promise<FormResult> {
  const parsed = parseGiftIdea({
    title: formData.get("title"),
    price: formData.get("price"),
    link: formData.get("link"),
    notes: formData.get("notes"),
  });
  if (!parsed.ok) return { error: parsed.error };
  try {
    await addGiftIdea(await createClient(), gifteeId, parsed.value);
  } catch {
    return { error: "Couldn't add the idea. Try again." };
  }
  revalidatePath("/gifts");
  return { ok: true };
}

export async function setGiftStatusAction(id: string, status: string) {
  if (!GIFT_STATUSES.includes(status as GiftStatus)) return;
  await setGiftIdeaStatus(await createClient(), id, status as GiftStatus);
  revalidatePath("/gifts");
}

export async function removeGiftIdeaAction(id: string) {
  await removeGiftIdea(await createClient(), id);
  revalidatePath("/gifts");
}

export async function removeGifteeAction(id: string) {
  await removeGiftee(await createClient(), id);
  revalidatePath("/gifts");
}

export async function setGifteeBudgetAction(
  id: string,
  raw: string,
): Promise<{ error?: string }> {
  const parsed = parseGiftee({ name: "x", budget: raw });
  if (!parsed.ok) return { error: parsed.error };
  await updateGifteeBudget(await createClient(), id, parsed.value.budget);
  revalidatePath("/gifts");
  return {};
}
