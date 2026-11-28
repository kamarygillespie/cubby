import { describe, expect, test } from "vitest";
import type { Item } from "@/lib/db/items";
import {
  ITEMS_PAGE_SIZE,
  limitGroups,
  parseShowCount,
  activeWishlistItems,
  displayDiscountPercent,
  itemMetaParts,
  wishlistHighlight,
  filterByView,
  filterItems,
  groupByCategory,
  groupByItemType,
  groupByPrice,
  priceBand,
  isOnSale,
  sortItems,
  totalSpent,
  totalWishlistValue,
} from "./items-view";

function makeItem(overrides: Partial<Item> = {}): Item {
  return {
    id: crypto.randomUUID(),
    user_id: "user-1",
    title: "Item",
    image_url: null,
    link: null,
    price: 100,
    sale_price: null,
    discount_percent: null,
    interest_level: null,
    purchased: false,
    purchased_date: null,
    gifted: false,
    notes: null,
    store_brand: null,
    item_type_id: "type-1",
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
    item_type: {
      id: "type-1",
      name: "Sweaters",
      category: { id: "cat-1", name: "Clothing" },
    },
    ...overrides,
  } as Item;
}

describe("isOnSale", () => {
  test("true when sale_price is lower than price", () => {
    expect(isOnSale(makeItem({ price: 100, sale_price: 75 }))).toBe(true);
  });

  test("false when there's no sale_price", () => {
    expect(isOnSale(makeItem({ price: 100, sale_price: null }))).toBe(false);
  });

  test("false when sale_price is not lower than price", () => {
    expect(isOnSale(makeItem({ price: 100, sale_price: 100 }))).toBe(false);
  });

  test("false when price is null", () => {
    expect(isOnSale(makeItem({ price: null, sale_price: 50 }))).toBe(false);
  });
});

describe("filterItems", () => {
  const clothingItem = makeItem({
    item_type: {
      id: "type-a",
      name: "Sweaters",
      category: { id: "cat-1", name: "Clothing" },
    },
  });
  const techItem = makeItem({
    item_type: {
      id: "type-b",
      name: "Headphones",
      category: { id: "cat-2", name: "Technology" },
    },
  });
  const saleItem = makeItem({ price: 100, sale_price: 50 });

  test("filters by category", () => {
    const result = filterItems([clothingItem, techItem], {
      categoryId: "cat-1",
    });
    expect(result).toEqual([clothingItem]);
  });

  test("filters by item type", () => {
    const result = filterItems([clothingItem, techItem], {
      itemTypeId: "type-b",
    });
    expect(result).toEqual([techItem]);
  });

  test("hides items a check found sold out (KAM-96)", () => {
    const soldOut = makeItem({ id: "x", in_stock: false });
    const inStock = makeItem({ id: "y", in_stock: true });
    const unknown = makeItem({ id: "z", in_stock: null });
    expect(
      filterItems([soldOut, inStock, unknown], { hideSoldOut: true }).map(
        (i) => i.id,
      ),
    ).toEqual(["y", "z"]);
  });

  test("filters to items that need a manual price check (KAM-90)", () => {
    const a = makeItem({ id: "a" });
    const b = makeItem({ id: "b" });
    const needsCheck = new Set(["b"]);
    expect(filterItems([a, b], { needsCheckOnly: true, needsCheck })).toEqual([
      b,
    ]);
    // Off: the set alone filters nothing.
    expect(filterItems([a, b], { needsCheck })).toEqual([a, b]);
    // On with nothing failing: nothing to show.
    expect(filterItems([a, b], { needsCheckOnly: true })).toEqual([]);
  });

  test("filters to on-sale items only", () => {
    const result = filterItems([clothingItem, saleItem], { onSaleOnly: true });
    expect(result).toEqual([saleItem]);
  });

  test("no filters returns everything", () => {
    const result = filterItems([clothingItem, techItem], {});
    expect(result).toHaveLength(2);
  });
});

describe("sortItems", () => {
  test("sorts by interest level, high to low", () => {
    const low = makeItem({ interest_level: 2 });
    const high = makeItem({ interest_level: 5 });
    const none = makeItem({ interest_level: null });
    expect(sortItems([low, none, high], "interest_desc")).toEqual([
      high,
      low,
      none,
    ]);
  });

  test("sorts by price descending, preferring sale_price when on sale", () => {
    const cheap = makeItem({ price: 20, sale_price: null });
    const onSale = makeItem({ price: 200, sale_price: 30 });
    const expensive = makeItem({ price: 100, sale_price: null });
    expect(sortItems([cheap, onSale, expensive], "price_desc")).toEqual([
      expensive,
      onSale,
      cheap,
    ]);
  });

  test("sorts by price ascending", () => {
    const cheap = makeItem({ price: 20 });
    const expensive = makeItem({ price: 100 });
    expect(sortItems([expensive, cheap], "price_asc")).toEqual([
      cheap,
      expensive,
    ]);
  });

  test("null sort leaves order untouched", () => {
    const a = makeItem();
    const b = makeItem();
    expect(sortItems([a, b], null)).toEqual([a, b]);
  });
});

describe("groupByCategory", () => {
  test("groups items, counting and summing effective price per category", () => {
    const clothing1 = makeItem({
      price: 50,
      item_type: {
        id: "t1",
        name: "Sweaters",
        category: { id: "c1", name: "Clothing" },
      },
    });
    const clothing2 = makeItem({
      price: 100,
      sale_price: 80,
      item_type: {
        id: "t2",
        name: "Shoes",
        category: { id: "c1", name: "Clothing" },
      },
    });
    const tech = makeItem({
      price: 200,
      item_type: {
        id: "t3",
        name: "Headphones",
        category: { id: "c2", name: "Technology" },
      },
    });

    const groups = groupByCategory([clothing1, clothing2, tech]);

    expect(groups).toEqual([
      {
        id: "c1",
        name: "Clothing",
        items: [clothing1, clothing2],
        count: 2,
        totalPrice: 130,
      },
      {
        id: "c2",
        name: "Technology",
        items: [tech],
        count: 1,
        totalPrice: 200,
      },
    ]);
  });
});

describe("groupByItemType", () => {
  test("groups items by item type", () => {
    const a = makeItem({
      item_type: {
        id: "t1",
        name: "Sweaters",
        category: { id: "c1", name: "Clothing" },
      },
    });
    const b = makeItem({
      item_type: {
        id: "t1",
        name: "Sweaters",
        category: { id: "c1", name: "Clothing" },
      },
    });

    const groups = groupByItemType([a, b]);

    expect(groups).toEqual([
      { id: "t1", name: "Sweaters", items: [a, b], count: 2, totalPrice: 200 },
    ]);
  });
});

describe("filterByView", () => {
  const active = makeItem({ purchased: false, gifted: false });
  const purchased = makeItem({ purchased: true, gifted: false });
  const gifted = makeItem({ purchased: false, gifted: true });
  const all = [active, purchased, gifted];

  test("wishlist view excludes purchased and gifted items", () => {
    expect(filterByView(all, "wishlist")).toEqual([active]);
  });

  test("purchased view includes only purchased items", () => {
    expect(filterByView(all, "purchased")).toEqual([purchased]);
  });

  test("gifted view includes only gifted items", () => {
    expect(filterByView(all, "gifted")).toEqual([gifted]);
  });

  test("an item that is both purchased and gifted appears in both views", () => {
    const both = makeItem({ purchased: true, gifted: true });
    const items = [active, both];
    expect(filterByView(items, "purchased")).toEqual([both]);
    expect(filterByView(items, "gifted")).toEqual([both]);
    expect(filterByView(items, "wishlist")).toEqual([active]);
  });
});

describe("totals", () => {
  const active = makeItem({ price: 50, purchased: false, gifted: false });
  const purchasedFullPrice = makeItem({
    price: 100,
    purchased: true,
    gifted: false,
  });
  const purchasedOnSale = makeItem({
    price: 80,
    sale_price: 60,
    purchased: true,
    gifted: false,
  });
  const gifted = makeItem({ price: 200, purchased: false, gifted: true });
  const all = [active, purchasedFullPrice, purchasedOnSale, gifted];

  test("activeWishlistItems excludes purchased and gifted", () => {
    expect(activeWishlistItems(all)).toEqual([active]);
  });

  test("totalSpent sums purchased items at effective (sale) price", () => {
    expect(totalSpent(all)).toBe(100 + 60);
  });

  test("totalWishlistValue sums only active items", () => {
    expect(totalWishlistValue(all)).toBe(50);
  });

  test("both totals are zero with no matching items", () => {
    expect(totalSpent([gifted])).toBe(0);
    expect(totalWishlistValue([purchasedFullPrice, gifted])).toBe(0);
  });
});

describe("displayDiscountPercent", () => {
  test("rounds to a whole percent", () => {
    expect(displayDiscountPercent(128, 89)).toBe(30); // 30.47%
    expect(displayDiscountPercent(249, 199)).toBe(20); // 20.08%
    expect(displayDiscountPercent(3, 2)).toBe(33);
  });

  test("is null when not on sale", () => {
    expect(displayDiscountPercent(100, null)).toBeNull();
    expect(displayDiscountPercent(null, 50)).toBeNull();
    expect(displayDiscountPercent(100, 100)).toBeNull();
    expect(displayDiscountPercent(100, 120)).toBeNull();
    expect(displayDiscountPercent(0, 0)).toBeNull();
  });

  test("hides discounts that round to 0%", () => {
    expect(displayDiscountPercent(1000, 999)).toBeNull();
  });
});

describe("itemMetaParts", () => {
  const withTaxonomy = (type: string, category: string, store: string | null) =>
    makeItem({
      store_brand: store,
      item_type: {
        id: "t",
        name: type,
        category: { id: "c", name: category },
      },
    });

  test("type · category · store", () => {
    expect(
      itemMetaParts(withTaxonomy("Boots", "Shoes", "Dr. Martens")),
    ).toEqual(["Boots", "Shoes", "Dr. Martens"]);
  });

  test("drops a category that repeats the type", () => {
    expect(
      itemMetaParts(withTaxonomy("Technology", "Technology", "Apple")),
    ).toEqual(["Technology", "Apple"]);
    expect(itemMetaParts(withTaxonomy("Misc", "misc", null))).toEqual(["Misc"]);
  });
});

describe("parseShowCount", () => {
  test("defaults to one page and only grows", () => {
    expect(parseShowCount(undefined)).toBe(ITEMS_PAGE_SIZE);
    expect(parseShowCount("abc")).toBe(ITEMS_PAGE_SIZE);
    expect(parseShowCount("10")).toBe(ITEMS_PAGE_SIZE);
    expect(parseShowCount("100")).toBe(100);
    expect(parseShowCount("100.5")).toBe(ITEMS_PAGE_SIZE);
  });
});

describe("limitGroups", () => {
  const group = (id: string, n: number) => ({
    id,
    name: id,
    count: n,
    totalPrice: n * 10,
    items: Array.from({ length: n }, () => makeItem()),
  });

  test("caps cards across groups but keeps full counts/totals", () => {
    const { groups, hidden } = limitGroups(
      [group("a", 3), group("b", 4), group("c", 2)],
      5,
    );
    expect(
      groups.map((g) => [g.id, g.items.length, g.count, g.totalPrice]),
    ).toEqual([
      ["a", 3, 3, 30],
      ["b", 2, 4, 40],
    ]);
    expect(hidden).toBe(4);
  });

  test("returns everything when under the cap", () => {
    const { groups, hidden } = limitGroups([group("a", 2)], 50);
    expect(groups[0].items).toHaveLength(2);
    expect(hidden).toBe(0);
  });
});

describe("wishlistHighlight", () => {
  const item = (fields: Record<string, unknown>) =>
    ({
      price: null,
      sale_price: null,
      purchased: false,
      gifted: false,
      source: "wishlist",
      ...fields,
    }) as unknown as Parameters<typeof wishlistHighlight>[0][number];

  test("counts wishlist items on sale and what they save", () => {
    expect(
      wishlistHighlight([
        item({ price: 100, sale_price: 80 }),
        item({ price: 50, sale_price: 25 }),
        item({ price: 40 }),
      ]),
    ).toEqual({ count: 3, onSaleCount: 2, savings: 45 });
  });

  test("ignores purchased and gifted items", () => {
    expect(
      wishlistHighlight([
        item({ price: 100, sale_price: 80, purchased: true }),
        item({ price: 100, sale_price: 80, gifted: true }),
      ]),
    ).toEqual({ count: 0, onSaleCount: 0, savings: 0 });
  });

  test("doesn't count a sale price that isn't lower", () => {
    expect(
      wishlistHighlight([item({ price: 50, sale_price: 60 })]).onSaleCount,
    ).toBe(0);
  });
});

describe("sort by biggest discount (KAM-96)", () => {
  test("puts the largest percent off first, full-price items after", () => {
    const items = [
      makeItem({ id: "full", price: 100, sale_price: null }),
      makeItem({ id: "ten", price: 100, sale_price: 90 }),
      makeItem({ id: "forty", price: 50, sale_price: 30 }),
      makeItem({ id: "none", price: null, sale_price: null }),
    ];
    expect(sortItems(items, "discount_desc").map((i) => i.id)).toEqual([
      "forty",
      "ten",
      "full",
      "none",
    ]);
  });
});

describe("not on a list (KAM-103)", () => {
  test("keeps only items that aren't on any list", () => {
    const a = makeItem({ id: "a" });
    const b = makeItem({ id: "b" });
    expect(
      filterItems([a, b], { unlistedOnly: true, listed: new Set(["a"]) }).map(
        (i) => i.id,
      ),
    ).toEqual(["b"]);
    expect(filterItems([a, b], { listed: new Set(["a"]) })).toHaveLength(2);
  });
});

describe("groupByPrice (KAM-111)", () => {
  test("bands by current price, cheapest first, with no-price last", () => {
    const groups = groupByPrice([
      makeItem({ price: null }),
      makeItem({ price: 150 }),
      makeItem({ price: 120, sale_price: 25 }), // on sale: counts as $25
      makeItem({ price: 30 }),
      makeItem({ price: 29 }),
      makeItem({ price: 100 }),
    ]);
    expect(groups.map((g) => [g.name, g.count, g.totalPrice])).toEqual([
      ["Under $30", 2, 54],
      ["$30–$100", 1, 30],
      ["$100+", 2, 250],
      ["No price", 1, 0],
    ]);
  });

  test("leaves out empty bands", () => {
    expect(groupByPrice([makeItem({ price: 40 })]).map((g) => g.name)).toEqual([
      "$30–$100",
    ]);
  });

  test("puts exact boundaries in the higher band", () => {
    expect(priceBand({ price: 30, sale_price: null }).name).toBe("$30–$100");
    expect(priceBand({ price: 100, sale_price: null }).name).toBe("$100+");
    expect(priceBand({ price: 99.99, sale_price: null }).name).toBe("$30–$100");
  });
});
