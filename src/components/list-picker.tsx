"use client";

import { useState } from "react";
import { Checkbox } from "@/components/ui/checkbox";

// Pick the lists an item is on, inside an item form (KAM-108). Submits one
// `wishlist_ids` value per ticked list, plus a marker so the server can
// tell "nothing ticked" from "this form has no list picker".
export function ListPicker({
  lists,
  defaultSelected = [],
}: {
  lists: { id: string; name: string }[];
  defaultSelected?: string[];
}) {
  const [selected, setSelected] = useState<string[]>(defaultSelected);
  if (lists.length === 0) return null;

  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-1 text-sm font-medium">Lists</legend>
      <input type="hidden" name="wishlist_ids_present" value="1" />
      {selected.map((id) => (
        <input key={id} type="hidden" name="wishlist_ids" value={id} />
      ))}
      <div className="flex flex-col gap-1.5">
        {lists.map((list) => (
          <label key={list.id} className="flex items-center gap-2 text-sm">
            <Checkbox
              checked={selected.includes(list.id)}
              onCheckedChange={(checked) =>
                setSelected((prev) =>
                  checked === true
                    ? [...prev, list.id]
                    : prev.filter((id) => id !== list.id),
                )
              }
            />
            {list.name}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
