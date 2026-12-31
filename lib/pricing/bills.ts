import { MonthlyItem } from "@/types";
import { marketPrice } from "./market";
import { NamedItem, UnitPrice, categoryPrice, findInBook, priceKey } from "./price-book";
import { PriceUnit, Quantity, readQuantity } from "./quantity";

export interface BillLine {
  id: string;
  /** As printed on the bill. */
  name: string;
  /** "2 x 500 gm", "1 kg", "3" */
  quantity: string;
  /** ₹ paid for the whole line. */
  amount: number;
  /** The list item this line was bought for, if any. */
  itemId?: number;
  /** Price-memory key, see priceKey(). */
  itemKey: string;
  /** What the app expected the list item to cost, frozen when the bill was saved. */
  estimated?: number;
}

export interface Bill {
  id: string;
  /** The list this shopping was for: "2026-06". */
  monthKey: string;
  store: string;
  /** "2026-06-04" */
  date: string;
  total: number;
  lines: BillLine[];
  createdAt: string;
}

export type BillMap = Record<string, Bill>;

/** No quantity written means one. */
const quantityOf = (text?: string): Quantity => readQuantity(text) ?? { unit: "piece", amount: 1, packs: 1 };

export type LearnedPrices = Record<string, UnitPrice & { lastBought: string; timesBought: number }>;

/** Latest bill counts most; older ones soften a one-off offer. */
const WEIGHTS = [0.6, 0.3, 0.1];

const weighted = (values: number[]) => {
  const used = values.slice(0, WEIGHTS.length);
  const weight = used.reduce((sum, _, i) => sum + WEIGHTS[i], 0);
  return used.reduce((sum, value, i) => sum + value * WEIGHTS[i], 0) / weight;
};

export function observePrice(line: Pick<BillLine, "quantity" | "amount">): UnitPrice | undefined {
  const quantity = quantityOf(line.quantity);
  if (!(line.amount > 0) || !(quantity.amount > 0)) return undefined;
  if (quantity.unit === "गोण") return { perSack: line.amount / quantity.amount };
  if (quantity.unit === "piece") return { perPack: line.amount / quantity.amount };
  return {
    perBase: line.amount / quantity.amount,
    perPack: line.amount / quantity.packs,
    pack: quantity.amount / quantity.packs,
  };
}

/** Everything the bills say about prices. Deleting a bill un-learns it. */
export function learnPrices(bills: Bill[]): LearnedPrices {
  const seen: Record<string, { date: string; price: UnitPrice }[]> = {};
  for (const bill of bills) {
    for (const line of bill.lines) {
      const price = observePrice(line);
      if (price) (seen[line.itemKey] ??= []).push({ date: bill.date, price });
    }
  }

  const learned: LearnedPrices = {};
  for (const [key, observations] of Object.entries(seen)) {
    observations.sort((a, b) => b.date.localeCompare(a.date));
    const pick = (field: keyof UnitPrice) =>
      observations.map((o) => o.price[field]).filter((v): v is number => v !== undefined);
    const perBase = pick("perBase");
    // Pack prices only compare within one pack size, so trust the latest size.
    const pack = pick("pack")[0];
    const perPack = observations
      .filter((o) => o.price.pack === pack || o.price.pack === undefined)
      .map((o) => o.price.perPack)
      .filter((v): v is number => v !== undefined);
    const perSack = pick("perSack");
    learned[key] = {
      perBase: perBase.length ? weighted(perBase) : undefined,
      perPack: perPack.length ? weighted(perPack) : undefined,
      pack,
      perSack: perSack.length ? weighted(perSack) : undefined,
      lastBought: observations[0].date,
      timesBought: observations.length,
    };
  }
  return learned;
}

export type EstimateSource = "manual" | "bill" | "market" | "guess";

export interface Estimate {
  total: number;
  /** ₹ per `unit`. */
  rate: number;
  unit: PriceUnit;
  source: EstimateSource;
}

/** An assumed sack size, for a rough estimate until a real sack price is known. */
const KG_PER_SACK = 25;

function unitRate(quantity: Quantity, price: UnitPrice): number | undefined {
  if (quantity.unit === "गोण") {
    return price.perSack ?? (price.perBase !== undefined ? price.perBase * KG_PER_SACK : undefined);
  }
  if (quantity.unit === "piece") {
    return price.perPack ?? (price.perBase !== undefined && price.pack ? price.perBase * price.pack : undefined);
  }
  return price.perBase ?? (price.perPack !== undefined && price.pack ? price.perPack / price.pack : undefined);
}

export interface PriceContext {
  learned: LearnedPrices;
  /**
   * Rates the family typed, by typedKey(). A newer bill removes them.
   * Market prices found online are here too, by marketKey().
   */
  typed: Record<string, number>;
}

/** A sack rate is kept apart from the same item's rate per kg. */
export const typedKey = (catalogItemId: number, quantity?: string): string =>
  quantityOf(quantity).unit === "गोण" ? `${catalogItemId}:sack` : String(catalogItemId);

type EstimableItem = NamedItem & { price?: number; quantity?: string; catalogItemId?: number };

/** Nothing costs a few paise per kg or litre. Such a rate was typed to make up for a wrong quantity. */
export const believable = (rate: number, unit: PriceUnit): boolean =>
  rate === 0 || rate >= 1 || (unit !== "kg" && unit !== "litre");

/** A typed price, then real bills, then the market price, then a guess from the category. */
export function estimateItem(item: EstimableItem, context: PriceContext): Estimate {
  const quantity = quantityOf(item.quantity);
  const result = (rate: number, source: EstimateSource): Estimate => ({
    rate,
    source,
    unit: quantity.unit,
    total: rate * quantity.amount,
  });

  const typed = item.price ?? context.typed[typedKey(item.catalogItemId ?? -1, item.quantity)];
  if (typed != null && believable(typed, quantity.unit)) return result(typed, "manual");

  const book = marketPrice(item, context.typed);
  const learned = context.learned[priceKey(item)];
  // A known sack price beats one worked out from a bill's price per kg.
  const sackFromBook = quantity.unit === "गोण" && !learned?.perSack && book?.perSack;
  if (learned && !sackFromBook) {
    const rate = unitRate(quantity, { ...learned, pack: learned.pack ?? book?.pack });
    if (rate !== undefined) return result(rate, quantity.unit === "गोण" && !learned.perSack ? "guess" : "bill");
  }

  const bookRate = book && unitRate(quantity, book);
  if (bookRate !== undefined) return result(bookRate, quantity.unit === "गोण" && !book?.perSack ? "guess" : "market");

  const guess = categoryPrice(item.category);
  return result(unitRate(quantity, guess) ?? 0, "guess");
}

/** Far enough from the expected price that the scan probably misread something. */
export function looksWrong(line: BillLine): boolean {
  const seen = observePrice(line);
  const book = findInBook({ name: line.name });
  if (!seen || !book) return false;
  const quantity = quantityOf(line.quantity);
  const actual = unitRate(quantity, seen);
  const expected = unitRate(quantity, book);
  if (!actual || !expected) return false;
  return actual > expected * 4 || actual < expected / 4;
}

export interface MonthCosts {
  /** Whole list, at the prices expected before shopping. */
  estimated: number;
  /** Sum of bill totals, or null when no bill was added. */
  paid: number | null;
  /** Estimated cost of items not on any bill, split by whether they are ticked. */
  toBuy: number;
  boughtWithoutBill: number;
  /** List items found on bills: what was expected and what was paid. */
  matched: { estimated: number; paid: number; count: number };
  /** Paid for things that were not on the list. */
  extras: { paid: number; count: number };
  /** ₹ paid per list item id. */
  paidByItem: Map<number, number>;
}

export function monthCosts(monthKey: string, items: MonthlyItem[], bills: Bill[], context: PriceContext): MonthCosts {
  const monthBills = bills.filter((bill) => bill.monthKey === monthKey);
  const itemIds = new Set(items.map((item) => item.id));
  const paidByItem = new Map<number, number>();
  const expectedByItem = new Map<number, number>();
  const extras = { paid: 0, count: 0 };

  for (const line of monthBills.flatMap((bill) => bill.lines)) {
    if (line.itemId === undefined || !itemIds.has(line.itemId)) {
      extras.paid += line.amount;
      extras.count += 1;
      continue;
    }
    paidByItem.set(line.itemId, (paidByItem.get(line.itemId) ?? 0) + line.amount);
    if (line.estimated !== undefined && !expectedByItem.has(line.itemId)) {
      expectedByItem.set(line.itemId, line.estimated);
    }
  }

  let estimated = 0;
  let toBuy = 0;
  let boughtWithoutBill = 0;
  const matched = { estimated: 0, paid: 0, count: 0 };
  for (const item of items) {
    // Bills change future estimates, so a billed item keeps its original one.
    const expected = expectedByItem.get(item.id) ?? estimateItem(item, context).total;
    const paid = paidByItem.get(item.id);
    estimated += expected;
    if (paid !== undefined) {
      matched.estimated += expected;
      matched.paid += paid;
      matched.count += 1;
    } else if (item.checked) {
      boughtWithoutBill += expected;
    } else {
      toBuy += expected;
    }
  }

  return {
    estimated,
    paid: monthBills.length ? monthBills.reduce((sum, bill) => sum + bill.total, 0) : null,
    toBuy,
    boughtWithoutBill,
    matched,
    extras,
    paidByItem,
  };
}
