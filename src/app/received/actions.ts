"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import {
  listOpenClaims,
  markReceived,
  setGiftFrom,
  setThanked,
} from "@/lib/db/received";
import { parseGiftFrom } from "@/lib/received";

// After Christmas (KAM-106).
function refresh() {
  revalidatePath("/received");
  revalidatePath("/");
  revalidatePath("/closet");
}

// Only on Reveal, so claims never show up by accident.
export async function revealClaimsAction() {
  return listOpenClaims(await createClient());
}

export async function markReceivedAction(itemId: string, from: string | null) {
  await markReceived(await createClient(), itemId, parseGiftFrom(from));
  refresh();
}

export async function setGiftFromAction(itemId: string, raw: string) {
  await setGiftFrom(await createClient(), itemId, parseGiftFrom(raw));
  refresh();
}

export async function setThankedAction(itemIds: string[], thanked: boolean) {
  await setThanked(await createClient(), itemIds, thanked);
  revalidatePath("/received");
}
