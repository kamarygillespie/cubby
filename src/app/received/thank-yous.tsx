"use client";

import { useOptimistic, useTransition } from "react";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import type { ThankYouGroup } from "@/lib/received";
import { setGiftFromAction, setThankedAction } from "./actions";

// Thank-you checklist by giver (KAM-106). Gifts with no giver yet can be
// given one, which moves them into that person's group.
export function ThankYous({ groups }: { groups: ThankYouGroup[] }) {
  const [thanked, setThanked] = useOptimistic(
    new Set(
      groups.flatMap((g) =>
        g.gifts.filter((x) => x.thanked_at).map((x) => x.id),
      ),
    ),
  );
  const [, startTransition] = useTransition();
  const toggle = (ids: string[], on: boolean) =>
    startTransition(async () => {
      const next = new Set(thanked);
      for (const id of ids) {
        if (on) next.add(id);
        else next.delete(id);
      }
      setThanked(next);
      await setThankedAction(ids, on);
    });

  return (
    <ul className="flex flex-col gap-3" aria-label="Thank-yous">
      {groups.map((group) => {
        const ids = group.gifts.map((g) => g.id);
        const all = ids.every((id) => thanked.has(id));
        return (
          <li
            key={group.from ?? "unknown"}
            className="bg-card surface-raised rounded-xl border p-3"
          >
            {group.from ? (
              <label className="flex items-center gap-2 font-medium">
                <Checkbox
                  checked={all}
                  onCheckedChange={(c) => toggle(ids, c === true)}
                  aria-label={`Thanked ${group.from}`}
                />
                {group.from}
                <span className="text-muted-foreground text-xs font-normal">
                  {all
                    ? "Thanked"
                    : `${ids.filter((id) => !thanked.has(id)).length} to thank for`}
                </span>
              </label>
            ) : (
              <p className="text-muted-foreground text-sm font-medium">
                Who were these from?
              </p>
            )}
            <ul className="mt-2 flex flex-col gap-1.5 pl-6 text-sm">
              {group.gifts.map((gift) => (
                <li key={gift.id} className="flex items-center gap-2">
                  {group.from ? (
                    <label className="flex items-center gap-2">
                      <Checkbox
                        checked={thanked.has(gift.id)}
                        onCheckedChange={(c) => toggle([gift.id], c === true)}
                      />
                      <span
                        className={
                          thanked.has(gift.id)
                            ? "text-muted-foreground line-through"
                            : ""
                        }
                      >
                        {gift.title}
                      </span>
                    </label>
                  ) : (
                    <form
                      className="flex w-full items-center gap-2"
                      onSubmit={(e) => {
                        e.preventDefault();
                        const raw = String(
                          new FormData(e.currentTarget).get("from") ?? "",
                        );
                        startTransition(() => setGiftFromAction(gift.id, raw));
                      }}
                    >
                      <span className="min-w-0 flex-1 truncate">
                        {gift.title}
                      </span>
                      <Input
                        name="from"
                        aria-label={`Who gave you ${gift.title}?`}
                        placeholder="From…"
                        className="h-8 w-32"
                        maxLength={60}
                      />
                    </form>
                  )}
                </li>
              ))}
            </ul>
          </li>
        );
      })}
    </ul>
  );
}
