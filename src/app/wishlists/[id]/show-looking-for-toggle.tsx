"use client";

import { useOptimistic, useTransition } from "react";
import { Checkbox } from "@/components/ui/checkbox";
import { setShowLookingForAction } from "../actions";

// Per list: show my Looking for entries on its share link (KAM-105).
export function ShowLookingForToggle({
  wishlistId,
  show,
}: {
  wishlistId: string;
  show: boolean;
}) {
  const [optimistic, setOptimistic] = useOptimistic(show);
  const [, startTransition] = useTransition();

  return (
    <div className="flex flex-col gap-0.5 text-sm">
      <label className="flex items-center gap-2">
        <Checkbox
          checked={optimistic}
          onCheckedChange={(checked) =>
            startTransition(async () => {
              setOptimistic(checked === true);
              await setShowLookingForAction(wishlistId, checked === true);
            })
          }
        />
        Show my Looking for ideas
      </label>
      <p className="text-muted-foreground pl-6 text-xs">
        Things you want but haven&apos;t found yet, for givers who&apos;d rather
        pick something themselves.
      </p>
    </div>
  );
}
