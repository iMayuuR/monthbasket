import { CatalogEntry, CatalogOverlay, GroceryItem } from "@/types";
import { BASE_GROCERY_ITEMS, LEGACY_BASE_NAMES } from "./base-items";

export type { GroceryItem } from "@/types";

export const CATALOG_KEY = "catalog-overlay-v2";
const OLD_KEYS = ["ai-catalog", "custom-grocery-items"];

const BASE_BY_ID = new Map(BASE_GROCERY_ITEMS.map((item) => [item.id, item]));

export const isBaseItem = (id: number) => BASE_BY_ID.has(id);

export const normalizeName = (name?: string) => (name ?? "").trim().toLowerCase().replace(/\s+/g, " ");

export function sameItem(
  a: { marathiName: string; englishName: string },
  b: { marathiName: string; englishName: string }
): boolean {
  const [am, bm, ae, be] = [a.marathiName, b.marathiName, a.englishName, b.englishName].map(normalizeName);
  return (am !== "" && am === bm) || (ae !== "" && ae === be);
}

function findBase(item: { marathiName: string; englishName: string }): GroceryItem | undefined {
  const legacyId = LEGACY_BASE_NAMES[normalizeName(item.marathiName)];
  return legacyId ? BASE_BY_ID.get(legacyId) : BASE_GROCERY_ITEMS.find((base) => sameItem(base, item));
}

/** The same names always give the same id, so two devices agree on items that never had one. */
function idFromName(item: { marathiName: string; englishName: string }): number {
  const text = `${normalizeName(item.marathiName)}|${normalizeName(item.englishName)}`;
  let hash = 0;
  for (const char of text) hash = (hash * 31 + char.codePointAt(0)!) >>> 0;
  return 1_000_000_000 + hash;
}

/**
 * Converts items saved by earlier versions, dropping copies of built-in items.
 * `keepIds` is false for old cloud rows, whose ids changed on every sync.
 */
export function overlayFromLegacy(
  items: Partial<GroceryItem>[],
  known: CatalogOverlay = {},
  keepIds = true
): CatalogOverlay {
  const overlay: CatalogOverlay = {};
  for (const raw of items) {
    const marathiName = raw.marathiName || raw.englishName || "";
    const englishName = raw.englishName || raw.marathiName || "";
    if (!marathiName) continue;
    const item = { ...raw, marathiName, englishName, category: raw.category || "Other" };
    if (findBase(item) || Object.values(overlay).some((other) => sameItem(other, item))) continue;
    const match = Object.values(known).find((other) => sameItem(other, item));
    const ownId = keepIds && typeof raw.id === "number" && !isBaseItem(raw.id) ? raw.id : undefined;
    const id = match?.id ?? ownId ?? idFromName(item);
    overlay[id] = match ?? {
      id,
      marathiName,
      englishName,
      category: item.category,
      typicalQuantity: raw.typicalQuantity || undefined,
      suggestedQuantities: raw.suggestedQuantities,
    };
  }
  return overlay;
}

export function loadOverlay(): CatalogOverlay {
  if (typeof window === "undefined") return {};
  try {
    const stored = localStorage.getItem(CATALOG_KEY);
    if (stored) return JSON.parse(stored);
    const old = OLD_KEYS.flatMap((key) => {
      const parsed = JSON.parse(localStorage.getItem(key) ?? "[]");
      return Array.isArray(parsed) ? parsed : [];
    });
    return overlayFromLegacy(old);
  } catch (error) {
    console.error("Could not read the saved catalog:", error);
    return {};
  }
}

export function applyOverlay(overlay: CatalogOverlay): GroceryItem[] {
  const custom = Object.values(overlay).filter((item) => !isBaseItem(item.id));
  // The family may have added an item before it became a built-in one. Theirs is kept.
  const base = BASE_GROCERY_ITEMS.map((item): CatalogEntry => overlay[item.id] ?? item).filter(
    (item) => !custom.some((own) => sameItem(own, item))
  );
  return [...base, ...custom].filter((item) => !item.hidden);
}

export function getCatalog(): GroceryItem[] {
  return applyOverlay(loadOverlay());
}
