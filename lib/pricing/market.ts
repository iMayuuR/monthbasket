import { NamedItem, UnitPrice, categoryPrice, findInBook, priceKey } from "./price-book";
import { readQuantity } from "./quantity";

/**
 * Market prices found online and approved by the family. They replace the starting prices of
 * the price book, and are saved with the typed prices so that they reach every phone.
 */

/** "kg" is ₹ per kg or litre, "pack" is ₹ per pack or piece. */
export type MarketBasis = "kg" | "pack";

const PREFIX = "market:";

/** When market prices were last updated, in milliseconds. */
export const MARKET_UPDATED = `${PREFIX}updated`;

export const marketKey = (item: NamedItem, basis: MarketBasis): string => `${PREFIX}${basis}:${priceKey(item)}`;

/** How an item is priced: as in the price book, or by its usual quantity when the book lacks it. */
export function marketBasis(item: NamedItem & { typicalQuantity?: string }): MarketBasis {
  const book = findInBook(item);
  if (book) return book.perBase !== undefined ? "kg" : "pack";
  const unit = readQuantity(item.typicalQuantity)?.unit ?? "piece";
  return unit === "piece" ? "pack" : "kg";
}

/** The approved market price, or else the starting price. Undefined when neither is known. */
export function marketPrice(item: NamedItem, saved: Record<string, number>): UnitPrice | undefined {
  const book = findInBook(item);
  const perBase = saved[marketKey(item, "kg")];
  const perPack = saved[marketKey(item, "pack")];
  if (perBase === undefined && perPack === undefined) return book;
  return {
    pack: book?.pack ?? categoryPrice(item.category).pack,
    perBase: perBase ?? book?.perBase,
    perPack: perPack ?? book?.perPack,
    // Shops online don't sell the family's sack, so its price moves in step with the price per kg.
    perSack:
      book?.perSack && book.perBase && perBase !== undefined
        ? Math.round((book.perSack * perBase) / book.perBase / 10) * 10
        : book?.perSack,
  };
}

/** Items per AI request. Asked about 20, AI searched for a few and skipped the rest. */
export const PRICE_BATCH = 5;
