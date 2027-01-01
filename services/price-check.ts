import { GroceryItem } from "@/types";
import { PriceContext, estimateItem, observePrice, typedKey } from "@/lib/pricing/bills";
import { MarketBasis, PRICE_BATCH, marketBasis, marketKey, marketPrice } from "@/lib/pricing/market";
import { priceKey } from "@/lib/pricing/price-book";
import { PriceUnit, readQuantity } from "@/lib/pricing/quantity";
import { getUserKey } from "./ai";
import { authHeaders } from "@/lib/supabase";

export interface PriceChange {
  item: GroceryItem;
  /** Where the new price is saved, see marketKey(). */
  key: string;
  value: number;
  /** ₹ per `unit`, the unit the family buys the item in. */
  before: number;
  after: number;
  unit: PriceUnit;
  site: string;
  /** May be a different product or size, because the price is far off or for another unit. */
  doubtful: boolean;
}

interface CheckItem {
  item: GroceryItem;
  basis: MarketBasis;
  /** Current market price, if one is known. */
  price?: number;
}

/** Items that use a market price. A typed price or a bill comes first, so those need no check. */
export function itemsToCheck(catalog: GroceryItem[], context: PriceContext): CheckItem[] {
  const seen = new Set<string>();
  return catalog.flatMap((item) => {
    const key = priceKey(item);
    const known =
      context.learned[key] || context.typed[typedKey(item.id, item.typicalQuantity)] !== undefined;
    if (known || seen.has(key)) return [];
    seen.add(key);
    const basis = marketBasis(item);
    const now = marketPrice(item, context.typed);
    return [{ item, basis, price: basis === "kg" ? now?.perBase : now?.perPack }];
  });
}

const tidy = (rate: number) => Number(rate.toFixed(rate < 20 ? 1 : 0));

/** Turns AI's answer into price changes, and counts the items it had a usable price for. */
export function readFoundPrices(
  raw: unknown,
  batch: CheckItem[],
  context: PriceContext
): { changes: PriceChange[]; found: number } {
  const found = new Set<string>();
  const changes = new Map<string, PriceChange>();
  for (const answer of Array.isArray(raw) ? raw : []) {
    const check = batch[Number(answer?.number) - 1];
    const size = String(answer?.size ?? "");
    const seen = check && observePrice({ quantity: size, amount: Number(answer?.price) });
    const rate = check?.basis === "kg" ? seen?.perBase : seen?.perPack;
    if (!check || !rate || !Number.isFinite(rate) || rate < 1) continue;

    const { item, basis } = check;
    const key = marketKey(item, basis);
    found.add(key);
    const value = tidy(rate);
    const usual = { ...item, name: item.englishName, catalogItemId: item.id, quantity: item.typicalQuantity };
    const before = estimateItem(usual, context);
    const after = estimateItem(usual, { ...context, typed: { ...context.typed, [key]: value } });
    const ratio = after.rate / before.rate;
    if (Math.abs(ratio - 1) < 0.02) continue;
    changes.set(key, {
      item, key, value,
      before: before.rate,
      after: after.rate,
      unit: after.unit,
      site: String(answer.site ?? "").trim().slice(0, 40),
      // "100 gm" of something sold by the piece is not the price of one piece.
      doubtful: !(ratio > 0.75 && ratio < 1.3) || (basis === "pack" && readQuantity(size)?.unit !== "piece"),
    });
  }
  return { changes: [...changes.values()], found: found.size };
}

export interface PriceCheck {
  changes: PriceChange[];
  /** Items without a price online, or whose request failed. */
  missing: number;
}

const AT_ONCE = 6;
/** After this many failures the rest would most likely fail too, and searches can cost money. */
const MAX_FAILURES = 3;

/** Looks up every item in small batches. Nothing is saved until the person accepts. */
export async function checkPrices(
  items: CheckItem[],
  context: PriceContext,
  onProgress: (done: number) => void,
  signal: AbortSignal
): Promise<PriceCheck> {
  const batches: CheckItem[][] = [];
  for (let i = 0; i < items.length; i += PRICE_BATCH) batches.push(items.slice(i, i + PRICE_BATCH));

  const results: PriceChange[][] = batches.map(() => []);
  let next = 0;
  let done = 0;
  let found = 0;
  let failures = 0;
  let failure: unknown;

  const worker = async () => {
    while (next < batches.length && failures < MAX_FAILURES && !signal.aborted) {
      const index = next++;
      const batch = batches[index];
      try {
        const response = await fetch("/api/price-check", {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-gemini-key": getUserKey(), ...(await authHeaders()) },
          body: JSON.stringify({
            items: batch.map(({ item, basis, price }) => ({
              englishName: item.englishName, marathiName: item.marathiName, basis, price,
            })),
          }),
          signal,
        });
        const data = await response.json().catch(() => null);
        if (!response.ok) throw new Error(data?.error ?? "Could not look up prices. Try again in a minute.");
        const answer = readFoundPrices(data?.found, batch, context);
        results[index] = answer.changes;
        found += answer.found;
      } catch (error) {
        failures++;
        failure ??= error;
      }
      done += batch.length;
      onProgress(done);
    }
  };
  await Promise.all(Array.from({ length: AT_ONCE }, worker));

  if (failure && found === 0) throw failure;
  return { changes: results.flat(), missing: items.length - found };
}
