import { describe, expect, it } from "vitest";
import {
  budgetStatus,
  giftIdeasPrompt,
  nextStatus,
  parseGiftIdea,
  parseGiftee,
} from "./gifts";

describe("gift statuses", () => {
  it("move along with one tap, and wrap back round", () => {
    expect(nextStatus("idea")).toBe("bought");
    expect(nextStatus("bought")).toBe("wrapped");
    expect(nextStatus("wrapped")).toBe("given");
    expect(nextStatus("given")).toBe("idea");
  });
});

describe("parsing", () => {
  it("reads a person, with optional group and budget", () => {
    expect(
      parseGiftee({ name: " Mom ", group: "My family", budget: "$100" }),
    ).toEqual({
      ok: true,
      value: { name: "Mom", group: "My family", budget: 100 },
    });
    expect(parseGiftee({ name: "" }).ok).toBe(false);
    expect(parseGiftee({ name: "Dad", budget: "0" }).ok).toBe(false);
  });

  it("reads a gift idea, checking the price and link", () => {
    expect(
      parseGiftIdea({
        title: "Cozy socks",
        price: "12.5",
        link: "https://shop.example/socks",
      }),
    ).toEqual({
      ok: true,
      value: {
        title: "Cozy socks",
        price: 12.5,
        link: "https://shop.example/socks",
        notes: null,
      },
    });
    expect(parseGiftIdea({ title: "" }).ok).toBe(false);
    expect(parseGiftIdea({ title: "Mug", price: "abc" }).ok).toBe(false);
    expect(
      parseGiftIdea({ title: "Mug", link: "javascript:alert(1)" }).ok,
    ).toBe(false);
  });
});

describe("budgets", () => {
  const ideas = [
    { price: 40, status: "bought" as const },
    { price: 25, status: "wrapped" as const },
    { price: 100, status: "idea" as const },
    { price: null, status: "given" as const },
  ];

  it("counts bought, wrapped and given, not ideas", () => {
    expect(budgetStatus(100, ideas)).toEqual({
      spent: 65,
      left: 35,
      over: false,
    });
    expect(budgetStatus(50, ideas)).toEqual({
      spent: 65,
      left: -15,
      over: true,
    });
    expect(budgetStatus(null, ideas)).toEqual({
      spent: 65,
      left: null,
      over: false,
    });
  });
});

describe("giftIdeasPrompt", () => {
  it("asks within what's left, and lists what's covered", () => {
    const text = giftIdeasPrompt("Mom", 100, [
      { title: "Silk scarf", status: "bought", price: 60, notes: null },
      { title: "Candle", status: "idea", price: 30, notes: "loves vanilla" },
    ]);
    expect(text).toMatch(/^Suggest 8 gift ideas for Mom, each under \$40\.00/);
    expect(text).toContain("Already getting them:\n- Silk scarf");
    expect(text).toContain("- Candle: loves vanilla");
  });

  it("leaves the budget out when there isn't one or it's used up", () => {
    expect(giftIdeasPrompt("Dad", null, [])).toMatch(
      /^Suggest 8 gift ideas for Dad\. /,
    );
    expect(
      giftIdeasPrompt("Dad", 20, [
        { title: "Book", status: "bought", price: 25, notes: null },
      ]),
    ).toMatch(/^Suggest 8 gift ideas for Dad\. /);
  });
});
