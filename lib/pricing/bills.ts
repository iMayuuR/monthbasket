import { MonthlyItem } from "@/types";
import { NamedItem, UnitPrice, categoryPrice, findInBook, priceKey } from "./price-book";
import { ParsedQuantity, parseQuantity } from "./quantity";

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
  /** True once the cloud has this bill. */
  synced?: boolean;
}

export type LearnedPrices = Record<string, UnitPrice & { lastBought: string; timesBought: number }>;

/** Latest bill counts most; older ones soften a one-off offer. */
const WEIGHTS = [0.6, 0.3, 0.1];

const weighted = (values: number[]) => {
  const used = values.slice(0, WEIGHTS.length);
  const weight = used.reduce((sum, _, i) => sum + WEIGHTS[i], 0);
  return used.reduce((sum, value, i) => sum + value * WEIGHTS[i], 0) / weight;
};

export function observePrice(line: Pick<BillLine, "quantity" | "amount">): UnitPrice | undefined {
  const quantity = parseQuantity(line.quantity);
  if (!(line.amount > 0) || !(quantity.amount > 0)) return undefined;
  if (quantity.kind === "count") return { perPack: line.amount / quantity.amount };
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
      .map((o) => o.price.perPack!);
    learned[key] = {
      perBase: perBase.length ? weighted(perBase) : undefined,
      perPack: perPack.length ? weighted(perPack) : undefined,
      pack,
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
  unit: "kg" | "L" | "pc";
  source: EstimateSource;
}

const UNIT_LABEL = { mass: "kg", volume: "L", count: "pc" } as const;

function unitRate(quantity: ParsedQuantity, price: UnitPrice): number | undefined {
  if (quantity.kind === "count") {
    return price.perPack ?? (price.perBase !== undefined && price.pack ? price.perBase * price.pack : undefined);
  }
  return price.perBase ?? (price.perPack !== undefined && price.pack ? price.perPack / price.pack : undefined);
}

export interface PriceContext {
  learned: LearnedPrices;
  /** Prices typed into the catalog, by catalog id. */
  catalogPrices: Record<number, number>;
}

type EstimableItem = NamedItem & { price?: number; quantity?: string; catalogItemId?: number };

/**
 * Price on the list item, then real bills, then a price typed in the catalog,
 * then the price book, then a guess from the category.
 */
export function estimateItem(item: EstimableItem, context: PriceContext): Estimate {
  const quantity = parseQuantity(item.quantity);
  const result = (rate: number, source: EstimateSource): Estimate => ({
    rate,
    source,
    unit: UNIT_LABEL[quantity.kind],
    total: rate * quantity.amount,
  });

  if (item.price) return result(item.price, "manual");

  const book = findInBook(item);
  const learned = context.learned[priceKey(item)];
  if (learned) {
    const rate = unitRate(quantity, { ...learned, pack: learned.pack ?? book?.pack });
    if (rate !== undefined) return result(rate, "bill");
  }

  const typed = item.catalogItemId !== undefined && context.catalogPrices[item.catalogItemId];
  if (typed) return result(typed, "manual");

  const bookRate = book && unitRate(quantity, book);
  if (bookRate !== undefined) return result(bookRate, "market");

  const guess = categoryPrice(item.category);
  return result(unitRate(quantity, guess) ?? 0, "guess");
}

/** Far enough from the expected price that the scan probably misread something. */
export function looksWrong(line: BillLine): boolean {
  const seen = observePrice(line);
  const book = findInBook({ name: line.name });
  if (!seen || !book) return false;
  const quantity = parseQuantity(line.quantity);
  const actual = unitRate(quantity, seen);
  const expected = unitRate(quantity, book);
  if (!actual || !expected) return false;
  return actual > expected * 4 || actual < expected / 4;
}

export interface MonthSummary {
  monthKey: string;
  /** Whole list, at the prices expected before shopping. */
  estimated: number;
  /** Sum of bill totals, or null when no bill was added. */
  actual: number | null;
  /** Estimated cost of what is neither ticked nor on a bill. */
  remaining: number;
  /** List items found on bills: what was expected and what was paid. */
  matched: { estimated: number; paid: number; count: number };
  /** Paid for things that were not on the list. */
  extras: { paid: number; count: number };
}

export function summarizeMonth(
  monthKey: string,
  items: MonthlyItem[],
  bills: Bill[],
  context: PriceContext
): MonthSummary {
  const monthBills = bills.filter((bill) => bill.monthKey === monthKey);
  const itemIds = new Set(items.map((item) => item.id));
  const billed = new Map<number, { paid: number; estimated?: number }>();
  const extras = { paid: 0, count: 0 };

  for (const line of monthBills.flatMap((bill) => bill.lines)) {
    if (line.itemId === undefined || !itemIds.has(line.itemId)) {
      extras.paid += line.amount;
      extras.count += 1;
      continue;
    }
    const entry = billed.get(line.itemId) ?? { paid: 0 };
    entry.paid += line.amount;
    entry.estimated ??= line.estimated;
    billed.set(line.itemId, entry);
  }

  let estimated = 0;
  let remaining = 0;
  const matched = { estimated: 0, paid: 0, count: 0 };
  for (const item of items) {
    const entry = billed.get(item.id);
    // Bills change future estimates, so a billed item keeps its original one.
    const expected = entry?.estimated ?? estimateItem(item, context).total;
    estimated += expected;
    if (entry) {
      matched.estimated += expected;
      matched.paid += entry.paid;
      matched.count += 1;
    } else if (!item.checked) {
      remaining += expected;
    }
  }

  return {
    monthKey,
    estimated,
    actual: monthBills.length ? monthBills.reduce((sum, bill) => sum + bill.total, 0) : null,
    remaining,
    matched,
    extras,
  };
}

/** Cloud wins, but bills it has not received yet are kept. */
export function mergeBills(local: Bill[], cloud: Bill[], deletedIds: string[]): Bill[] {
  const deleted = new Set(deletedIds);
  const cloudIds = new Set(cloud.map((bill) => bill.id));
  return [
    ...cloud.map((bill) => ({ ...bill, synced: true })),
    // Synced earlier but gone from the cloud: another phone deleted it.
    ...local.filter((bill) => !cloudIds.has(bill.id) && !bill.synced),
  ].filter((bill) => !deleted.has(bill.id));
}

export const formatRupees = (value: number) => `₹${Math.round(value).toLocaleString("en-IN")}`;
