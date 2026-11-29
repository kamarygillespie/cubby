"use client";

import { useState, useTransition } from "react";
import { Check, EyeOff, Gift } from "lucide-react";
import { Button } from "@/components/ui/button";
import { markReceivedAction, revealClaimsAction } from "./actions";

type Claim = Awaited<ReturnType<typeof revealClaimsAction>>[number];

// Who said they're getting what (KAM-106). Nothing is loaded until Reveal,
// so opening this page early can't spoil a surprise.
export function RevealClaims() {
  const [claims, setClaims] = useState<Claim[] | null>(null);
  const [received, setReceived] = useState<string[]>([]);
  const [pending, startTransition] = useTransition();

  if (claims === null) {
    return (
      <div className="bg-muted/40 flex flex-col gap-2 rounded-xl border p-4">
        <p className="flex items-center gap-1.5 text-sm font-medium">
          <EyeOff className="size-4" aria-hidden />
          Spoiler: who&apos;s getting you what
        </p>
        <p className="text-muted-foreground text-sm">
          Shows the gifts people claimed on your shared lists, with their name
          if they left one. Best saved for after the holidays.
        </p>
        <Button
          variant="outline"
          className="self-start"
          disabled={pending}
          onClick={() =>
            startTransition(async () => setClaims(await revealClaimsAction()))
          }
        >
          Reveal what people said they&apos;re getting
        </Button>
      </div>
    );
  }

  if (claims.length === 0) {
    return (
      <p className="text-muted-foreground text-sm">
        No open claims. Anything people claimed is already marked received.
      </p>
    );
  }

  return (
    <section className="flex flex-col gap-2" aria-label="Claimed gifts">
      <h2 className="text-sm font-medium">Claimed by givers</h2>
      <ul className="bg-card surface-raised divide-y rounded-xl border">
        {claims.map((claim) => {
          const done = received.includes(claim.itemId);
          return (
            <li
              key={claim.itemId}
              className="flex items-center gap-3 p-3 text-sm"
            >
              <Gift className="text-brand size-4 shrink-0" aria-hidden />
              <div className="flex min-w-0 flex-1 flex-col">
                <span className="truncate font-medium">{claim.title}</span>
                <span className="text-muted-foreground text-xs">
                  {claim.from ? `From ${claim.from}` : "No name left"}
                </span>
              </div>
              {done ? (
                <span className="text-muted-foreground flex items-center gap-1 text-xs">
                  <Check className="size-3.5" aria-hidden />
                  Received
                </span>
              ) : (
                <Button
                  size="sm"
                  variant="outline"
                  disabled={pending}
                  aria-label={`Got ${claim.title}`}
                  onClick={() =>
                    startTransition(async () => {
                      await markReceivedAction(claim.itemId, claim.from);
                      setReceived((r) => [...r, claim.itemId]);
                    })
                  }
                >
                  Got it
                </Button>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
