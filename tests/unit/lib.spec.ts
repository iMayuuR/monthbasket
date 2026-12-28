import { expect, test } from "@playwright/test";
import { BASE_GROCERY_ITEMS } from "@/lib/base-items";
import { CATEGORIES } from "@/lib/categories";
import { applyOverlay, overlayFromLegacy } from "@/lib/grocery-data";
import { listMonthKey, nextMonthKey } from "@/lib/months";
import { lineTotal, parseQuantity } from "@/lib/pricing/line-total";
import { diffRecords, mergeLists } from "@/lib/sync-merge";
import { MonthlyItem } from "@/types";

test("quantities are read in the units people write", () => {
  const cases: [string, number, string][] = [
    ["500 gm", 0.5, "kg"],
    ["1.5 kg", 1.5, "kg"],
    ["अर्धा", 0.5, "kg"],
    ["पाव", 0.25, "kg"],
    ["२ किलो", 2, "kg"],
    ["½ kg", 0.5, "kg"],
    ["500 ml", 0.5, "litre"],
    ["5 litre", 5, "litre"],
    ["2 packets", 2, "piece"],
    ["1 dozen", 12, "piece"],
    ["4", 4, "piece"],
  ];
  for (const [text, amount, unit] of cases) expect(parseQuantity(text), text).toEqual({ amount, unit });
  expect(parseQuantity("some")).toBeUndefined();
});

test("500 gm at 170 per kg costs 85, not 85000", () => {
  expect(lineTotal({ price: 170, quantity: "500 gm" })).toBe(85);
  expect(lineTotal({ price: 40 })).toBe(40);
  expect(lineTotal({ quantity: "1 kg" })).toBeUndefined();
});

test("the month after December is January", () => {
  expect(nextMonthKey("2026-12")).toBe("2027-01");
});

test("built-in items are unique and well formed", () => {
  const unique = (values: unknown[]) => expect(new Set(values).size).toBe(values.length);
  unique(BASE_GROCERY_ITEMS.map((item) => item.id));
  unique(BASE_GROCERY_ITEMS.map((item) => item.marathiName));
  unique(BASE_GROCERY_ITEMS.map((item) => item.englishName));
  for (const item of BASE_GROCERY_ITEMS) {
    expect(CATEGORIES).toContain(item.category);
    expect(parseQuantity(item.typicalQuantity), item.englishName).toBeDefined();
  }
});

test("old catalogs keep custom items and lose copies of built-in ones", () => {
  const overlay = overlayFromLegacy([
    { id: 50, marathiName: "मीठ - 1 kg", englishName: "Sweet", category: "Snacks" },
    { id: 51, marathiName: "टोफू", englishName: "Tofu", category: "Dairy" },
    { id: 52, marathiName: "टोफू", englishName: "Tofu", category: "Dairy" },
  ]);
  expect(Object.values(overlay).map((item) => [item.id, item.englishName])).toEqual([[51, "Tofu"]]);
});

test("an item the family added before it was built in shows once", () => {
  const items = applyOverlay({ 77: { id: 77, marathiName: "पनीर", englishName: "Amul Paneer", category: "Dairy" } });
  expect(items.filter((item) => item.marathiName === "पनीर").map((item) => item.id)).toEqual([77]);
});

test("built-in items can be edited and hidden", () => {
  const [first, second] = BASE_GROCERY_ITEMS;
  const items = applyOverlay({
    [first.id]: { ...first, englishName: "Kolam Rice" },
    [second.id]: { ...second, hidden: true },
  });
  expect(items.find((item) => item.id === first.id)?.englishName).toBe("Kolam Rice");
  expect(items.find((item) => item.id === second.id)).toBeUndefined();
});

const entry = (id: number, changes: Partial<MonthlyItem> = {}): MonthlyItem => ({
  id,
  marathiName: `item ${id}`,
  name: `item ${id}`,
  quantity: "1 kg",
  checked: false,
  addedAt: `2026-12-01T00:00:0${id}.000Z`,
  ...changes,
});
const month = (...items: MonthlyItem[]) => ({ "2026-12": { items } });

test.describe("merging two devices", () => {
  test("keeps what each device added", () => {
    const merged = mergeLists(month(entry(1)), month(entry(1), entry(2)), month(entry(1), entry(3)));
    expect(merged["2026-12"].items.map((item) => item.id)).toEqual([1, 2, 3]);
  });

  test("combines different edits of one item", () => {
    const merged = mergeLists(
      month(entry(1)),
      month(entry(1, { checked: true })),
      month(entry(1, { quantity: "2 kg" }))
    );
    expect(merged["2026-12"].items[0]).toMatchObject({ checked: true, quantity: "2 kg" });
  });

  test("a removed item stays removed, but an edited one survives", () => {
    expect(mergeLists(month(entry(1), entry(2)), month(entry(1)), month(entry(1), entry(2)))).toEqual(month(entry(1)));
    const edited = month(entry(1, { checked: true }));
    expect(mergeLists(month(entry(1)), month(), edited)).toEqual(edited);
  });

  test("a deleted month is not brought back", () => {
    expect(mergeLists(month(entry(1)), {}, month(entry(1)))).toEqual({});
  });

  test("a device that never synced loses nothing", () => {
    const merged = mergeLists({}, month(entry(1)), month(entry(2)));
    expect(merged["2026-12"].items).toHaveLength(2);
  });

  test("nothing is written when both sides agree", () => {
    expect(diffRecords(month(entry(1)), month(entry(1)))).toEqual({ changed: {}, removed: [] });
  });
});

test("the next month's list opens on the 16th", () => {
  expect(listMonthKey(new Date(2026, 11, 1))).toBe("2026-12");
  expect(listMonthKey(new Date(2026, 11, 15, 23, 59))).toBe("2026-12");
  expect(listMonthKey(new Date(2026, 11, 16))).toBe("2027-01");
  expect(listMonthKey(new Date(2027, 0, 1))).toBe("2027-01");
  expect(listMonthKey(new Date(2027, 0, 31))).toBe("2027-02");
});
