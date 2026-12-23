"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useDataSync } from "@/hooks/useDataSync";
import { Bill, learnPrices, mergeBills } from "@/lib/pricing/bills";
import { deleteBillImages, saveBillImages } from "@/lib/bill-images";

const BILLS_KEY = "grocery-bills";
/** Deleted here but not yet in the cloud, so a pull must not bring them back. */
const DELETED_KEY = "grocery-bills-deleted";

function read<T>(key: string, fallback: T): T {
  try {
    const stored = window.localStorage.getItem(key);
    return stored ? JSON.parse(stored) : fallback;
  } catch (error) {
    console.error(`Error reading ${key}:`, error);
    return fallback;
  }
}

const write = (key: string, value: unknown) => window.localStorage.setItem(key, JSON.stringify(value));

export function useBills() {
  const { loadBillsFromCloud, saveBillToCloud, deleteBillFromCloud, subscribeToBills } = useDataSync();
  const [bills, setBills] = useState<Bill[]>([]);
  const syncing = useRef(false);
  const syncAgain = useRef(false);

  // localStorage is the source of truth, so overlapping syncs never work from stale state.
  const commit = useCallback((next: Bill[]) => {
    write(BILLS_KEY, next);
    setBills(next);
  }, []);

  /** Sends what the cloud is missing, then takes what it has. Safe to repeat. */
  const sync = useCallback(async () => {
    if (syncing.current) {
      syncAgain.current = true;
      return;
    }
    syncing.current = true;
    try {
      do {
        syncAgain.current = false;
        for (const id of read<string[]>(DELETED_KEY, [])) {
          if (await deleteBillFromCloud(id)) {
            write(DELETED_KEY, read<string[]>(DELETED_KEY, []).filter((other) => other !== id));
          }
        }
        for (const bill of read<Bill[]>(BILLS_KEY, []).filter((b) => !b.synced)) {
          if (await saveBillToCloud(bill)) {
            commit(read<Bill[]>(BILLS_KEY, []).map((b) => (b.id === bill.id ? { ...b, synced: true } : b)));
          }
        }
        const cloud = await loadBillsFromCloud();
        if (cloud) commit(mergeBills(read(BILLS_KEY, []), cloud, read(DELETED_KEY, [])));
      } while (syncAgain.current);
    } finally {
      syncing.current = false;
    }
  }, [commit, deleteBillFromCloud, loadBillsFromCloud, saveBillToCloud]);

  useEffect(() => {
    setBills(read(BILLS_KEY, []));
    sync();
    window.addEventListener("online", sync);
    const unsubscribe = subscribeToBills(sync);
    return () => {
      window.removeEventListener("online", sync);
      unsubscribe();
    };
  }, [sync, subscribeToBills]);

  /** Returns false when the bill was saved but its photo could not be. */
  const addBill = useCallback(
    async (bill: Bill, files: Blob[]) => {
      commit([...read<Bill[]>(BILLS_KEY, []), bill]);
      sync();
      if (files.length === 0) return true;
      try {
        await saveBillImages(bill.id, files);
        return true;
      } catch (error) {
        console.error("Could not store the bill photo:", error);
        return false;
      }
    },
    [commit, sync]
  );

  const deleteBill = useCallback(
    (id: string) => {
      write(DELETED_KEY, [...read<string[]>(DELETED_KEY, []), id]);
      commit(read<Bill[]>(BILLS_KEY, []).filter((bill) => bill.id !== id));
      deleteBillImages(id).catch((error) => console.error("Could not delete the bill photo:", error));
      sync();
    },
    [commit, sync]
  );

  const learned = useMemo(() => learnPrices(bills), [bills]);

  return { bills, learned, addBill, deleteBill };
}
