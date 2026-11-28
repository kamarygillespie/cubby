"use client";

import { useOptimistic, useState, useTransition } from "react";
import { ListPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { useAllLists } from "./lists-context";
import { setItemOnListAction } from "./wishlists/actions";

// "Add to list" in an item's details (KAM-108): tick or untick lists, and
// each change saves right away.
export function ItemListsPicker({
  itemId,
  title,
  onListIds,
}: {
  itemId: string;
  title: string;
  onListIds: string[];
}) {
  const lists = useAllLists();
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useOptimistic(onListIds);
  const [, startTransition] = useTransition();
  if (lists.length === 0) return null;

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        render={
          <Button
            type="button"
            size="sm"
            variant="ghost"
            aria-label={`Add ${title} to a list`}
          />
        }
      >
        <ListPlus />
        Add to list
      </PopoverTrigger>
      <PopoverContent className="w-60">
        <p className="text-sm font-medium">Lists</p>
        <div className="flex flex-col gap-1.5">
          {lists.map((list) => (
            <label key={list.id} className="flex items-center gap-2 text-sm">
              <Checkbox
                checked={selected.includes(list.id)}
                onCheckedChange={(checked) =>
                  startTransition(async () => {
                    const on = checked === true;
                    setSelected(
                      on
                        ? [...selected, list.id]
                        : selected.filter((id) => id !== list.id),
                    );
                    await setItemOnListAction(itemId, list.id, on);
                  })
                }
              />
              {list.name}
            </label>
          ))}
        </div>
      </PopoverContent>
    </Popover>
  );
}
