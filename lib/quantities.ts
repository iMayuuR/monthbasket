import { GroceryItem, MonthlyItem } from "@/types";
import { believable } from "./pricing/bills";
import { priceUnit } from "./pricing/line-total";
import { tidyQuantity } from "./pricing/quantity";

const BY_CATEGORY: Record<string, string[]> = {
  Grains: ["250 gm", "500 gm", "1 kg", "2 kg", "5 kg", "10 kg"],
  Pulses: ["250 gm", "500 gm", "1 kg", "2 kg", "4 kg"],
  Spices: ["50 gm", "100 gm", "250 gm", "500 gm", "1 kg", "2 kg"],
  Dairy: ["200 ml", "500 ml", "1 litre", "2 litre", "250 gm", "500 gm"],
  Snacks: ["100 gm", "250 gm", "500 gm", "1 packet", "2 packets", "4 packets"],
  Beverages: ["100 gm", "250 gm", "500 gm", "1 kg", "1 packet", "2 packets"],
  Oils: ["500 ml", "1 litre", "2 litre", "5 litre", "500 gm", "1 kg"],
  Vegetables: ["250 gm", "500 gm", "1 kg", "2 kg", "1 piece", "1 bunch"],
  Fruits: ["500 gm", "1 kg", "2 kg", "6 pieces", "1 dozen", "2 dozen"],
  "Personal Care": ["1 piece", "2 pieces", "3 pieces", "4 pieces", "1 packet", "2 packets"],
  Household: ["1 piece", "2 pieces", "4 pieces", "1 packet", "500 ml", "1 kg"],
};
const DEFAULT = ["1 piece", "2 pieces", "1 packet", "2 packets", "500 gm", "1 kg"];

const SACKS = ["1 गोण", "2 गोण", "3 गोण"];
const RICE_ID = 1;

/** Rice is bought by the sack, never by the kilo. */
const soldBySack = (item: GroceryItem) => item.id === RICE_ID || (item.typicalQuantity ?? "").includes("गोण");

/** Corrects an impossible quantity on a list entry, and drops the odd price typed to make up for it. */
export function tidyEntry(item: MonthlyItem): MonthlyItem {
  const quantity = item.quantity && tidyQuantity(item.quantity);
  if (quantity === item.quantity) return item;
  const keepPrice = item.price === undefined || believable(item.price, priceUnit(quantity));
  return { ...item, quantity, price: keepPrice ? item.price : undefined };
}

const PREFS_KEY = "user-quantity-preferences";

function readPrefs(): Record<string, string[]> {
  if (typeof window === "undefined") return {};
  try {
    return JSON.parse(localStorage.getItem(PREFS_KEY) ?? "{}");
  } catch {
    return {};
  }
}

/** Remembers the quantity this family picks, so that next month starts with it. */
export function rememberQuantity(itemName: string, typed: string) {
  const quantity = tidyQuantity(typed);
  const prefs = readPrefs();
  prefs[itemName] = [quantity, ...(prefs[itemName] ?? []).filter((q) => q !== quantity)].slice(0, 5);
  localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
}

const recentSacks = (item: GroceryItem) =>
  (readPrefs()[item.marathiName] ?? []).filter((quantity) => quantity.includes("गोण"));

export function defaultQuantity(item: GroceryItem): string {
  if (soldBySack(item)) return recentSacks(item)[0] ?? SACKS[0];
  return readPrefs()[item.marathiName]?.[0] ?? (item.typicalQuantity || "1 piece");
}

export function quantityOptions(item: GroceryItem): string[] {
  if (soldBySack(item)) return [...new Set([...SACKS, ...recentSacks(item)])];
  const options = [
    ...(readPrefs()[item.marathiName] ?? []),
    ...(item.typicalQuantity ? [item.typicalQuantity] : []),
    ...(item.suggestedQuantities ?? []),
    ...(BY_CATEGORY[item.category] ?? DEFAULT),
  ];
  return [...new Set(options)].slice(0, 9);
}
