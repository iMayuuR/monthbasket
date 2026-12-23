"use client";

import { useStoredState } from "./useStoredState";

/** Catalog item id -> last rate used. */
export type ItemPriceMap = Record<string, number>;

export function useItemPrices() {
  const [prices, setPrices, loaded] = useStoredState<ItemPriceMap>("grocery-item-prices", {});
  const setItemPrice = (itemId: number, price: number) =>
    setPrices((prev) => ({ ...prev, [itemId]: price }));
  const forget = (itemIds: (number | undefined)[]) =>
    setPrices((prev) => Object.fromEntries(Object.entries(prev).filter(([id]) => !itemIds.includes(Number(id)))));
  return { prices, setPrices, setItemPrice, forget, loaded };
}
