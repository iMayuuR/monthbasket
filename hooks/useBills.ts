"use client";

import { useMemo } from "react";
import { deleteBillPhotos, saveBillPhotos } from "@/lib/bill-photos";
import { Bill, BillMap, learnPrices } from "@/lib/pricing/bills";
import { useStoredState } from "./useStoredState";

export function useBills() {
  const [byId, setBills, loaded] = useStoredState<BillMap>("grocery-bills", {});
  const bills = useMemo(() => Object.values(byId), [byId]);
  const learned = useMemo(() => learnPrices(bills), [bills]);

  /** Resolves to false when the bill was saved but its photo could not be. */
  const addBill = async (bill: Bill, photos: Blob[]) => {
    setBills((prev) => ({ ...prev, [bill.id]: bill }));
    if (photos.length === 0) return true;
    try {
      await saveBillPhotos(bill.id, photos);
      return true;
    } catch (error) {
      console.error("Could not store the bill photo:", error);
      return false;
    }
  };

  const deleteBill = (id: string) => {
    setBills(({ [id]: _removed, ...rest }) => rest);
    deleteBillPhotos(id).catch((error) => console.error("Could not delete the bill photo:", error));
  };

  return { byId, bills, learned, setBills, addBill, deleteBill, loaded };
}
