"use client";

import { useStoredState } from "./useStoredState";

/** Catalog item id -> last rate used. */
export type ItemPriceMap = Record<string, number>;

export function useItemPrices() {
  const [prices, setPrices, loaded] = useStoredState<ItemPriceMap>("grocery-item-prices", {});
  const setItemPrice = (itemId: number, price: number) =>
    setPrices((prev) => ({ ...prev, [itemId]: price }));
  return { prices, setPrices, setItemPrice, loaded };
}
