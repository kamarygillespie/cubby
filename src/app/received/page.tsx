import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, Heart } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { createClient } from "@/lib/supabase/server";
import { listReceivedGifts } from "@/lib/db/received";
import { groupThankYous } from "@/lib/received";
import { RevealClaims } from "./reveal-claims";
import { ThankYous } from "./thank-yous";

export const metadata: Metadata = { title: "What I got" };

// After the holidays (KAM-106): mark what arrived, and keep track of
// thank-yous by giver.
export default async function ReceivedPage() {
  const gifts = await listReceivedGifts(await createClient());
  const groups = groupThankYous(gifts);

  return (
    <div className="mx-auto flex min-h-screen w-full max-w-2xl flex-col gap-5 p-4">
      <Link
        href="/more"
        className={buttonVariants({
          variant: "ghost",
          size: "sm",
          className: "self-start",
        })}
      >
        <ArrowLeft />
        More
      </Link>
      <div>
        <h1 className="flex items-center gap-2 text-xl font-semibold">
          <Heart className="size-5" aria-hidden />
          What I got
        </h1>
        <p className="text-muted-foreground text-sm">
          Mark gifts that arrived (they move to your closet) and tick off your
          thank-yous.
        </p>
      </div>

      <RevealClaims />

      <section className="flex flex-col gap-2">
        <h2 className="text-sm font-medium">Thank-yous</h2>
        {groups.length === 0 ? (
          <p className="text-muted-foreground text-sm">
            Gifts you mark received show up here, grouped by who gave them.
          </p>
        ) : (
          <ThankYous groups={groups} />
        )}
      </section>
    </div>
  );
}
