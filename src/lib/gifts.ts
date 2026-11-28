// Gift-giving planner (KAM-104). Pure, so it's unit-tested.
import { formatCurrency } from "@/lib/format";

export const GIFT_STATUSES = ["idea", "bought", "wrapped", "given"] as const;
export type GiftStatus = (typeof GIFT_STATUSES)[number];

export const STATUS_LABEL: Record<GiftStatus, string> = {
  idea: "Idea",
  bought: "Bought",
  wrapped: "Wrapped",
  given: "Given",
};

// One tap moves it along; "given" goes back to "idea" so a mistake can be
// tapped round rather than needing an undo.
export function nextStatus(status: GiftStatus): GiftStatus {
  const i = GIFT_STATUSES.indexOf(status);
  return GIFT_STATUSES[(i + 1) % GIFT_STATUSES.length];
}

const text = (v: unknown, max: number) =>
  typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "";

function money(
  v: unknown,
  { allowZero }: { allowZero: boolean },
): number | null | "bad" {
  const raw = typeof v === "string" ? v.replace(/[$,\s]/g, "") : "";
  if (!raw) return null;
  const n = Number(raw);
  if (!Number.isFinite(n) || n < 0 || (!allowZero && n === 0) || n >= 1e7) {
    return "bad";
  }
  return Math.round(n * 100) / 100;
}

export type GifteeInput = {
  name: string;
  group: string | null;
  budget: number | null;
};

export function parseGiftee(input: {
  name: unknown;
  group?: unknown;
  budget?: unknown;
}): { ok: true; value: GifteeInput } | { ok: false; error: string } {
  const name = text(input.name, 60);
  if (!name) return { ok: false, error: "Who's it for?" };
  const budget = money(input.budget, { allowZero: false });
  if (budget === "bad") {
    return { ok: false, error: "Budget should be an amount above $0." };
  }
  return {
    ok: true,
    value: { name, group: text(input.group, 40) || null, budget },
  };
}

export type GiftIdeaInput = {
  title: string;
  price: number | null;
  link: string | null;
  notes: string | null;
};

export function parseGiftIdea(input: {
  title: unknown;
  price?: unknown;
  link?: unknown;
  notes?: unknown;
}): { ok: true; value: GiftIdeaInput } | { ok: false; error: string } {
  const title = text(input.title, 120);
  if (!title) return { ok: false, error: "What's the gift?" };
  const price = money(input.price, { allowZero: true });
  if (price === "bad")
    return { ok: false, error: "Price should be an amount." };
  const rawLink = text(input.link, 2000);
  let link: string | null = null;
  if (rawLink) {
    try {
      const url = new URL(rawLink);
      if (url.protocol !== "https:" && url.protocol !== "http:")
        throw new Error();
      link = url.toString();
    } catch {
      return { ok: false, error: "That link doesn't look right." };
    }
  }
  return {
    ok: true,
    value: { title, price, link, notes: text(input.notes, 500) || null },
  };
}

type IdeaForMoney = { price: number | null; status: GiftStatus };

// Spent = anything bought, wrapped or given.
export function spentOn(ideas: IdeaForMoney[]): number {
  const total = ideas
    .filter((i) => i.status !== "idea")
    .reduce((sum, i) => sum + (i.price ?? 0), 0);
  return Math.round(total * 100) / 100;
}

export function budgetStatus(
  budget: number | null,
  ideas: IdeaForMoney[],
): { spent: number; left: number | null; over: boolean } {
  const spent = spentOn(ideas);
  if (budget === null) return { spent, left: null, over: false };
  const left = Math.round((budget - spent) * 100) / 100;
  return { spent, left, over: left < 0 };
}

// "Copy for ideas": a ready prompt for ChatGPT or Claude.
export function giftIdeasPrompt(
  name: string,
  budget: number | null,
  ideas: {
    title: string;
    status: GiftStatus;
    price: number | null;
    notes: string | null;
  }[],
): string {
  const status = budgetStatus(budget, ideas);
  const lines = [
    `Suggest 8 gift ideas for ${name}` +
      (status.left !== null && status.left > 0
        ? `, each under ${formatCurrency(status.left)} (what's left in my budget)`
        : "") +
      ". For each, give the product, the store, roughly what it costs, a link if you have one, and one line on why it suits them.",
  ];
  const got = ideas.filter((i) => i.status !== "idea");
  const maybe = ideas.filter((i) => i.status === "idea");
  if (got.length) {
    lines.push("", "Already getting them:", ...got.map((i) => `- ${i.title}`));
  }
  if (maybe.length) {
    lines.push(
      "",
      "Ideas I have so far (suggest things in the same spirit, not these):",
      ...maybe.map((i) => `- ${i.title}${i.notes ? `: ${i.notes}` : ""}`),
    );
  }
  return lines.join("\n");
}
