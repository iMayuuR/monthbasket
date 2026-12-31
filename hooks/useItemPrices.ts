"use client";

import { useStoredState } from "./useStoredState";

/** typedKey() of an item -> last rate used, and marketKey() -> price found online. */
export type ItemPriceMap = Record<string, number>;

export function useItemPrices() {
  const [prices, setPrices, loaded] = useStoredState<ItemPriceMap>("grocery-item-prices", {});
  const setItemPrice = (key: string, price: number) =>
    setPrices((prev) => ({ ...prev, [key]: price }));
  const forget = (keys: string[]) =>
    setPrices((prev) => Object.fromEntries(Object.entries(prev).filter(([key]) => !keys.includes(key))));
  return { prices, setPrices, setItemPrice, forget, loaded };
}
