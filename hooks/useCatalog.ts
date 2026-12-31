"use client";

import { useEffect, useMemo } from "react";
import { CatalogOverlay, GroceryItem } from "@/types";
import { applyOverlay, CATALOG_KEY, isBaseItem, loadOverlay } from "@/lib/grocery-data";
import { tidyQuantity } from "@/lib/pricing/quantity";
import { useStoredState } from "./useStoredState";

export function useCatalog() {
  const [overlay, setOverlay, loaded] = useStoredState<CatalogOverlay>(CATALOG_KEY, {}, loadOverlay);
  const items = useMemo(() => applyOverlay(overlay), [overlay]);

  // "250 लिटर" as the usual quantity would come back every month.
  useEffect(() => {
    const wrong = Object.values(overlay).filter(
      ({ typicalQuantity: usual }) => usual && tidyQuantity(usual) !== usual
    );
    if (wrong.length === 0) return;
    setOverlay((prev) => ({
      ...prev,
      ...Object.fromEntries(
        wrong.map((item) => [item.id, { ...item, typicalQuantity: tidyQuantity(item.typicalQuantity!) }])
      ),
    }));
  }, [overlay, setOverlay]);

  /** Adds new items and replaces existing ones with the same id. */
  const saveItems = (changed: GroceryItem[]) =>
    setOverlay((prev) => ({ ...prev, ...Object.fromEntries(changed.map((item) => [item.id, item])) }));

  const removeItem = (item: GroceryItem) =>
    setOverlay((prev) => {
      if (isBaseItem(item.id)) return { ...prev, [item.id]: { ...item, hidden: true } };
      const { [item.id]: _removed, ...rest } = prev;
      return rest;
    });

  return { items, overlay, setOverlay, loaded, saveItems, removeItem };
}
