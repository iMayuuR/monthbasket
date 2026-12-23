export const CATEGORIES = [
  "Grains",
  "Pulses",
  "Spices",
  "Oils",
  "Dairy",
  "Snacks",
  "Beverages",
  "Vegetables",
  "Fruits",
  "Personal Care",
  "Household",
  "Other",
] as const;

const MARATHI: Record<string, string> = {
  Grains: "धान्य",
  Pulses: "डाळी",
  Spices: "मसाले",
  Oils: "तेल",
  Dairy: "दुग्धजन्य",
  Snacks: "खाऊ",
  Beverages: "पेय",
  Vegetables: "भाज्या",
  Fruits: "फळे",
  "Personal Care": "वैयक्तिक",
  Household: "घरगुती",
  Other: "इतर",
};

export const categoryMarathi = (category: string) => MARATHI[category] ?? "";

/** Sorts categories in store order, with unknown ones last. */
export function sortCategories(categories: string[]): string[] {
  const rank = (c: string) => {
    const i = (CATEGORIES as readonly string[]).indexOf(c);
    return i === -1 ? CATEGORIES.length : i;
  };
  return [...new Set(categories)].sort((a, b) => rank(a) - rank(b) || a.localeCompare(b));
}
