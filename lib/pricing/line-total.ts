import { PriceUnit, readQuantity } from "./quantity";

export type { PriceUnit };

/** Turns "500 gm", "1.5 kg", "अर्धा" or "2 packets" into an amount of its base unit. */
export function parseQuantity(quantity?: string): { amount: number; unit: PriceUnit } | undefined {
  const read = readQuantity(quantity);
  return read && { amount: read.amount, unit: read.unit };
}

export function priceUnit(quantity?: string): PriceUnit {
  return readQuantity(quantity)?.unit ?? "piece";
}

/** Cost of one list entry, or undefined when it has no price. An empty quantity counts as one. */
export function lineTotal(item: { price?: number; quantity?: string }): number | undefined {
  if (item.price == null) return undefined;
  return item.price * (readQuantity(item.quantity)?.amount ?? 1);
}
