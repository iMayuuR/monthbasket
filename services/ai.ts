import { GroceryItem } from "@/types";
import { CATEGORIES } from "@/lib/categories";
import { sameItem } from "@/lib/grocery-data";
import { authHeaders } from "@/lib/supabase";

const KEY = "gemini_api_key";

export const getUserKey = () => (typeof window === "undefined" ? "" : localStorage.getItem(KEY) ?? "");
export const saveUserKey = (key: string) =>
  key ? localStorage.setItem(KEY, key) : localStorage.removeItem(KEY);

export type ItemDetails = Omit<GroceryItem, "id">;

export interface AiChange {
  item: GroceryItem;
  before?: GroceryItem;
  reason: string;
}

export async function hasServerKey(): Promise<boolean> {
  const response = await fetch("/api/ai");
  return response.ok && (await response.json()).hasServerKey;
}

async function ask(body: object): Promise<any> {
  const response = await fetch("/api/ai", {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-gemini-key": getUserKey(), ...(await authHeaders()) },
    body: JSON.stringify(body),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok) throw new Error(data?.error ?? "AI is not available right now.");
  return data;
}

/** Accepts only complete answers, so a poor one never replaces good data. */
function toDetails(raw: any): ItemDetails | undefined {
  const text = (value: unknown) => (typeof value === "string" ? value.trim() : "");
  const [marathiName, englishName] = [text(raw?.marathiName), text(raw?.englishName)];
  if (!marathiName || !englishName) return undefined;
  const sizes = Array.isArray(raw.suggestedQuantities) ? raw.suggestedQuantities.map(text).filter(Boolean) : [];
  return {
    marathiName,
    englishName,
    category: (CATEGORIES as readonly string[]).includes(raw.category) ? raw.category : "Other",
    typicalQuantity: text(raw.typicalQuantity) || undefined,
    suggestedQuantities: sizes.length ? sizes.slice(0, 6) : undefined,
  };
}

export async function describeItem(name: string): Promise<ItemDetails> {
  const details = toDetails((await ask({ action: "describe", name })).item);
  if (!details) throw new Error("AI could not recognise this item.");
  return details;
}

const list = (value: unknown): any[] => (Array.isArray(value) ? value : []);

/** Finds mistakes in the catalog. Nothing is changed until the user accepts. */
export async function reviewCatalog(items: GroceryItem[]): Promise<AiChange[]> {
  const { items: answers } = await ask({ action: "review", items });
  const seen = new Set<number>();
  return list(answers).flatMap((raw) => {
    const before = items.find((item) => item.id === raw?.id);
    const details = toDetails(raw);
    if (!before || !details || seen.has(before.id)) return [];
    const unchanged = (["marathiName", "englishName", "category", "typicalQuantity"] as const).every(
      (field) => (before[field] ?? "") === (details[field] ?? "")
    );
    if (unchanged) return [];
    seen.add(before.id);
    return [{ before, item: { ...before, ...details }, reason: String(raw.reason ?? "") }];
  });
}

export async function suggestItems(items: GroceryItem[]): Promise<AiChange[]> {
  const { items: answers } = await ask({ action: "suggest", items });
  const found: AiChange[] = [];
  for (const raw of list(answers)) {
    const details = toDetails(raw);
    if (!details || [...items, ...found.map((f) => f.item)].some((item) => sameItem(item, details))) continue;
    found.push({ item: { ...details, id: Date.now() + found.length }, reason: String(raw.reason ?? "") });
  }
  return found;
}
