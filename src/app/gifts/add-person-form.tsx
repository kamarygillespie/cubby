"use client";

import { useActionState, useRef } from "react";
import { UserPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { addGifteeAction } from "./actions";

// Add someone to buy for (KAM-104). The group list suggests groups already
// used, so "Mav's family" is spelled the same each time.
export function AddPersonForm({ groups }: { groups: string[] }) {
  const formRef = useRef<HTMLFormElement>(null);
  const [state, action, pending] = useActionState(
    async (prev: { error?: string; ok?: boolean } | null, data: FormData) => {
      // Clear right away (the values are already in `data`), so typing
      // the next one while this saves isn't wiped when it finishes.
      formRef.current?.reset();
      const result = await addGifteeAction(prev, data);
      return result;
    },
    null,
  );

  return (
    <form
      ref={formRef}
      action={action}
      className="bg-muted/40 flex flex-col gap-2 rounded-xl border p-3"
    >
      <p className="text-sm font-medium">Add someone to buy for</p>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-[1fr_1fr_7rem_auto]">
        <div className="flex flex-col gap-1">
          <Label htmlFor="person-name" className="text-xs">
            Name
          </Label>
          <Input
            id="person-name"
            name="name"
            required
            maxLength={60}
            placeholder="Mom"
          />
        </div>
        <div className="flex flex-col gap-1">
          <Label htmlFor="person-group" className="text-xs">
            Group (optional)
          </Label>
          <Input
            id="person-group"
            name="group"
            maxLength={40}
            list="gift-groups"
            placeholder="My family"
          />
          <datalist id="gift-groups">
            {groups.map((g) => (
              <option key={g} value={g} />
            ))}
          </datalist>
        </div>
        <div className="flex flex-col gap-1">
          <Label htmlFor="person-budget" className="text-xs">
            Budget
          </Label>
          <Input
            id="person-budget"
            name="budget"
            inputMode="decimal"
            placeholder="$100"
          />
        </div>
        <Button type="submit" disabled={pending} className="self-end">
          <UserPlus />
          Add
        </Button>
      </div>
      {state?.error && (
        <p role="alert" className="text-destructive text-sm">
          {state.error}
        </p>
      )}
    </form>
  );
}
