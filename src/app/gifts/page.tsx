import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, Gift } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { createClient } from "@/lib/supabase/server";
import { listGiftees } from "@/lib/db/gifts";
import { formatCurrency } from "@/lib/format";
import { spentOn, type GiftStatus } from "@/lib/gifts";
import { AddPersonForm } from "./add-person-form";
import { PersonCard } from "./person-card";

export const metadata: Metadata = { title: "Gifts" };

// Gift-giving planner (KAM-104): who Kamary is buying for, budgets, ideas
// and what's bought. Separate from her own wishlist and spending.
export default async function GiftsPage() {
  const people = await listGiftees(await createClient());
  const allIdeas = people.flatMap((p) =>
    p.gift_ideas.map((i) => ({ ...i, status: i.status as GiftStatus })),
  );
  const budget = people.reduce((sum, p) => sum + (p.budget ?? 0), 0);
  const spent = spentOn(allIdeas);
  const toBuy = people.filter(
    (p) => !p.gift_ideas.some((i) => i.status !== "idea"),
  ).length;

  const groups = [
    ...new Set(people.map((p) => p.group_name).filter((g): g is string => !!g)),
  ];
  const sections = [
    ...groups.map((g) => ({
      name: g,
      people: people.filter((p) => p.group_name === g),
    })),
    {
      name: groups.length ? "Others" : null,
      people: people.filter((p) => !p.group_name),
    },
  ].filter((s) => s.people.length > 0);

  return (
    <div className="mx-auto flex min-h-screen w-full max-w-2xl flex-col gap-5 p-4">
      <Link
        href="/"
        className={buttonVariants({
          variant: "ghost",
          size: "sm",
          className: "self-start",
        })}
      >
        <ArrowLeft />
        Items
      </Link>
      <div>
        <h1 className="flex items-center gap-2 text-xl font-semibold">
          <Gift className="size-5" aria-hidden />
          Gifts I&apos;m giving
        </h1>
        <p className="text-muted-foreground text-sm">
          Plan gifts for the people on your list. Tap a gift&apos;s status to
          move it from Idea to Bought, Wrapped and Given.
        </p>
      </div>

      {people.length > 0 && (
        <section
          aria-label="Overall"
          className="bg-card surface-raised grid grid-cols-3 gap-2 rounded-xl border p-3 text-center"
        >
          <div>
            <p className="text-muted-foreground text-xs">People</p>
            <p className="text-lg font-medium">{people.length}</p>
          </div>
          <div>
            <p className="text-muted-foreground text-xs">Spent</p>
            <p className="text-lg font-medium">{formatCurrency(spent)}</p>
            {budget > 0 && (
              <p className="text-muted-foreground text-xs">
                of {formatCurrency(budget)}
              </p>
            )}
          </div>
          <div>
            <p className="text-muted-foreground text-xs">Still to buy for</p>
            <p className="text-lg font-medium">{toBuy}</p>
          </div>
        </section>
      )}

      <AddPersonForm groups={groups} />

      {people.length === 0 ? (
        <p className="text-muted-foreground text-sm">
          Add the people you&apos;re buying for. Give them a group like
          &ldquo;My family&rdquo; to keep each side together.
        </p>
      ) : (
        sections.map((section) => (
          <section key={section.name ?? "all"} className="flex flex-col gap-2">
            {section.name && (
              <h2 className="text-sm font-medium">{section.name}</h2>
            )}
            <ul className="flex flex-col gap-3">
              {section.people.map((person) => (
                <PersonCard key={person.id} person={person} />
              ))}
            </ul>
          </section>
        ))
      )}
    </div>
  );
}
