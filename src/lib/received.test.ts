import { describe, expect, it } from "vitest";
import { groupThankYous, parseGiftFrom } from "./received";

const gift = (id: string, from: string | null, thanked = false) => ({
  id,
  title: `Gift ${id}`,
  gift_from: from,
  thanked_at: thanked ? "2026-12-27T10:00:00Z" : null,
});

describe("groupThankYous", () => {
  it("groups by giver ignoring case and spacing, unknown last", () => {
    const groups = groupThankYous([
      gift("1", "Mom", true),
      gift("2", "Aunt May"),
      gift("3", " mom ", true),
      gift("4", null),
    ]);
    expect(
      groups.map((g) => [g.from, g.gifts.map((x) => x.id), g.allThanked]),
    ).toEqual([
      ["Aunt May", ["2"], false],
      ["Mom", ["1", "3"], true],
      [null, ["4"], false],
    ]);
  });
});

describe("parseGiftFrom", () => {
  it("tidies a name and treats blank as none", () => {
    expect(parseGiftFrom("  Aunt   May ")).toBe("Aunt May");
    expect(parseGiftFrom("   ")).toBeNull();
    expect(parseGiftFrom(5)).toBeNull();
  });
});
