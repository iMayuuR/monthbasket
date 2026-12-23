import { parseQuantity } from "./quantity";

/**
 * Cost of a line whose price is known. `price` is per kg, per litre or per
 * piece, whichever the quantity is written in, so "500 gm" at ₹60 is ₹30.
 */
export function lineTotal(item: { price?: number; quantity?: string }): number | undefined {
  if (!item.price) return undefined;
  return item.price * parseQuantity(item.quantity).amount;
}
