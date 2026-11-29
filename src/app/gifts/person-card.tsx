"use client";

import { useActionState, useRef, useState, useTransition } from "react";
import {
  ClipboardCopy,
  ExternalLink,
  Gift,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import { cn } from "cn";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { formatCurrency } from "@/lib/format";
import {
  STATUS_LABEL,
  budgetStatus,
  giftIdeasPrompt,
  nextStatus,
  type GiftStatus,
} from "@/lib/gifts";
import type { Giftee } from "@/lib/db/gifts";
import {
  addGiftIdeaAction,
  removeGiftIdeaAction,
  removeGifteeAction,
  setGiftStatusAction,
  setGifteeBudgetAction,
} from "./actions";

const STATUS_STYLE: Record<GiftStatus, string> = {
  idea: "bg-secondary text-secondary-foreground",
  bought: "bg-brand/15 text-brand",
  wrapped: "bg-primary/10 text-foreground",
  given: "bg-primary text-primary-foreground",
};

// One person in the gift planner (KAM-104): budget, ideas, add, copy.
export function PersonCard({ person }: { person: Giftee }) {
  const ideas = person.gift_ideas.map((i) => ({
    ...i,
    status: i.status as GiftStatus,
  }));
  const money = budgetStatus(person.budget, ideas);
  const [adding, setAdding] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [editingBudget, setEditingBudget] = useState(false);
  const [copied, setCopied] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const formRef = useRef<HTMLFormElement>(null);
  const [state, action, adding_] = useActionState(
    async (prev: { error?: string; ok?: boolean } | null, data: FormData) => {
      // Clear right away (the values are already in `data`), so typing
      // the next one while this saves isn't wiped when it finishes.
      formRef.current?.reset();
      const result = await addGiftIdeaAction(person.id, prev, data);
      return result;
    },
    null,
  );

  async function copyPrompt() {
    const text = giftIdeasPrompt(person.name, person.budget, ideas);
    try {
      await navigator.clipboard.writeText(text);
      setCopied("Copied. Paste it into ChatGPT or Claude.");
    } catch {
      setCopied(text);
    }
  }

  const percent =
    person.budget !== null
      ? Math.min(100, Math.round((money.spent / person.budget) * 100))
      : null;

  return (
    <li
      className="bg-card surface-raised flex flex-col gap-3 rounded-xl border p-4"
      aria-label={person.name}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 flex-col">
          <h3 className="truncate font-medium">{person.name}</h3>
          <p
            className={cn(
              "text-sm",
              money.over
                ? "text-destructive font-medium"
                : "text-muted-foreground",
            )}
          >
            {person.budget !== null
              ? money.over
                ? `${formatCurrency(money.spent)} of ${formatCurrency(person.budget)}: ${formatCurrency(-money.left!)} over`
                : `${formatCurrency(money.spent)} of ${formatCurrency(person.budget)} spent`
              : money.spent > 0
                ? `${formatCurrency(money.spent)} spent`
                : "No budget set"}
          </p>
        </div>
        <div className="flex shrink-0 items-center">
          <Button
            size="sm"
            variant="ghost"
            onClick={() => setEditingBudget((v) => !v)}
          >
            Budget
          </Button>
          <Button
            size="icon-sm"
            variant="ghost"
            aria-label={`Remove ${person.name}`}
            onClick={() => setConfirming(true)}
          >
            <Trash2 />
          </Button>
        </div>
      </div>

      {percent !== null && (
        <div
          role="progressbar"
          aria-label={`${person.name}'s budget spent`}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={percent}
          className="bg-secondary h-1.5 overflow-hidden rounded-full"
        >
          <div
            className={cn(
              "h-full rounded-full",
              money.over ? "bg-destructive" : "bg-brand",
            )}
            style={{ width: `${percent}%` }}
          />
        </div>
      )}

      {editingBudget && (
        <form
          className="flex items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            const raw = String(
              new FormData(e.currentTarget).get("budget") ?? "",
            );
            startTransition(async () => {
              const result = await setGifteeBudgetAction(person.id, raw);
              if (!result.error) setEditingBudget(false);
            });
          }}
        >
          <Label htmlFor={`budget-${person.id}`} className="sr-only">
            Budget for {person.name}
          </Label>
          <Input
            id={`budget-${person.id}`}
            name="budget"
            inputMode="decimal"
            className="w-28"
            placeholder="$100"
            defaultValue={person.budget ?? ""}
          />
          <Button type="submit" size="sm" disabled={pending}>
            Save
          </Button>
          <span className="text-muted-foreground text-xs">
            Blank = no budget
          </span>
        </form>
      )}

      {ideas.length > 0 && (
        <ul
          className="flex flex-col gap-1.5"
          aria-label={`Gifts for ${person.name}`}
        >
          {ideas.map((idea) => (
            <li key={idea.id} className="flex items-center gap-2 text-sm">
              <button
                type="button"
                className={cn(
                  "w-[4.75rem] shrink-0 rounded-full px-2 py-0.5 text-xs font-medium transition-colors",
                  STATUS_STYLE[idea.status],
                )}
                aria-label={`${idea.title}: ${STATUS_LABEL[idea.status]}. Tap to mark ${STATUS_LABEL[nextStatus(idea.status)]}`}
                onClick={() =>
                  startTransition(() =>
                    setGiftStatusAction(idea.id, nextStatus(idea.status)),
                  )
                }
              >
                {STATUS_LABEL[idea.status]}
              </button>
              <span
                className={cn(
                  "min-w-0 flex-1 truncate",
                  idea.status === "given" &&
                    "text-muted-foreground line-through",
                )}
                title={idea.notes ?? undefined}
              >
                {idea.title}
              </span>
              {idea.link && (
                <a
                  href={idea.link}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={`Open ${idea.title}`}
                  className="text-muted-foreground hover:text-foreground"
                >
                  <ExternalLink className="size-3.5" />
                </a>
              )}
              {idea.price !== null && (
                <span className="text-muted-foreground tabular-nums">
                  {formatCurrency(idea.price)}
                </span>
              )}
              <Button
                size="icon-sm"
                variant="ghost"
                aria-label={`Remove ${idea.title}`}
                onClick={() =>
                  startTransition(() => removeGiftIdeaAction(idea.id))
                }
              >
                <X />
              </Button>
            </li>
          ))}
        </ul>
      )}

      {adding ? (
        <form ref={formRef} action={action} className="flex flex-col gap-2">
          <div className="flex gap-2">
            <Label htmlFor={`idea-${person.id}`} className="sr-only">
              Gift idea for {person.name}
            </Label>
            <Input
              id={`idea-${person.id}`}
              name="title"
              required
              maxLength={120}
              placeholder="Gift idea"
              autoFocus
            />
            <Label htmlFor={`price-${person.id}`} className="sr-only">
              Price
            </Label>
            <Input
              id={`price-${person.id}`}
              name="price"
              inputMode="decimal"
              placeholder="$"
              className="w-20"
            />
          </div>
          <Label htmlFor={`link-${person.id}`} className="sr-only">
            Link
          </Label>
          <Input
            id={`link-${person.id}`}
            name="link"
            type="url"
            placeholder="Link (optional)"
          />
          <div className="flex gap-2">
            <Button type="submit" size="sm" disabled={adding_}>
              <Plus />
              Add gift
            </Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => setAdding(false)}
            >
              Done
            </Button>
          </div>
          {state?.error && (
            <p role="alert" className="text-destructive text-sm">
              {state.error}
            </p>
          )}
        </form>
      ) : (
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="outline" onClick={() => setAdding(true)}>
            <Gift />
            Add a gift
          </Button>
          <Button size="sm" variant="ghost" onClick={copyPrompt}>
            <ClipboardCopy />
            Copy for ideas
          </Button>
        </div>
      )}
      {copied && (
        <p
          role="status"
          className="text-muted-foreground text-xs whitespace-pre-line"
        >
          {copied}
        </p>
      )}

      <ConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
        title="Remove this person?"
        confirmLabel="Remove"
        pendingLabel="Removing…"
        pending={pending}
        onConfirm={() =>
          startTransition(async () => {
            await removeGifteeAction(person.id);
            setConfirming(false);
          })
        }
      >
        <span className="text-foreground font-medium">{person.name}</span>
        <span>
          Their {ideas.length} gift idea{ideas.length === 1 ? "" : "s"} go too.
          This can&apos;t be undone.
        </span>
      </ConfirmDialog>
    </li>
  );
}
