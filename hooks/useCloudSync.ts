"use client";

import { Dispatch, SetStateAction, useCallback, useEffect, useRef, useState } from "react";
import { isSupabaseConfigured } from "@/lib/supabase";
import { diffRecords, mergeFields, mergeLists, mergeRecords, same } from "@/lib/sync-merge";
import { CatalogOverlay, MonthlyLists } from "@/types";
import { BillMap } from "@/lib/pricing/bills";
import { ItemPriceMap } from "./useItemPrices";
import * as cloud from "./useDataSync";

export type SyncStatus = "off" | "syncing" | "synced" | "error";

interface Snapshot {
  lists: MonthlyLists;
  prices: ItemPriceMap;
  overlay: CatalogOverlay;
  bills: BillMap;
}

const BASE_KEY = "sync-base-v1";
const EMPTY: Snapshot = { lists: {}, prices: {}, overlay: {}, bills: {} };

function readBase(): Snapshot {
  try {
    return { ...EMPTY, ...JSON.parse(localStorage.getItem(BASE_KEY) ?? "{}") };
  } catch {
    return EMPTY;
  }
}

function merge(base: Snapshot, local: Snapshot, remote: Snapshot): Snapshot {
  return {
    lists: mergeLists(base.lists, local.lists, remote.lists),
    prices: mergeRecords(base.prices, local.prices, remote.prices, (_b, l) => l),
    overlay: mergeRecords(base.overlay, local.overlay, remote.overlay, mergeFields),
    bills: mergeRecords(base.bills, local.bills, remote.bills, (_b, l) => l),
  };
}

interface Options {
  ready: boolean;
  local: Snapshot;
  setLists: Dispatch<SetStateAction<MonthlyLists>>;
  setPrices: Dispatch<SetStateAction<ItemPriceMap>>;
  setOverlay: Dispatch<SetStateAction<CatalogOverlay>>;
  setBills: Dispatch<SetStateAction<BillMap>>;
}

/**
 * Keeps this device and the cloud in step. Each run reads the cloud, merges it with this
 * device's changes, and writes back only what differs, so a run with no changes writes nothing.
 */
export function useCloudSync({ ready, local, setLists, setPrices, setOverlay, setBills }: Options) {
  const [status, setStatus] = useState<SyncStatus>(isSupabaseConfigured ? "syncing" : "off");
  const [error, setError] = useState<string>();
  const localRef = useRef(local);
  localRef.current = local;
  const running = useRef(false);
  const again = useRef(false);

  const syncNow = useCallback(async () => {
    if (!isSupabaseConfigured) return;
    if (running.current) {
      again.current = true;
      return;
    }
    running.current = true;
    setStatus("syncing");
    try {
      do {
        again.current = false;
        const start = localRef.current;
        const [lists, prices, catalog, bills] = await Promise.all([
          cloud.loadMonths(),
          cloud.loadPrices(),
          cloud.loadCatalogRows(start.overlay),
          cloud.loadBills(),
        ]);
        const remote: Snapshot = { lists, prices, overlay: catalog.overlay, bills };
        // A blank cloud means a new or reset database, not that every item was deleted.
        const blank = [lists, prices, catalog.overlay, bills].every((part) => Object.keys(part).length === 0);
        const merged = merge(blank ? EMPTY : readBase(), start, remote);

        const months = diffRecords(remote.lists, merged.lists);
        await cloud.saveMonths(months.changed, months.removed);
        if (!same(remote.prices, merged.prices)) await cloud.savePrices(merged.prices);
        const items = catalog.hasLegacyRows
          ? { changed: merged.overlay, removed: [] }
          : diffRecords(remote.overlay, merged.overlay);
        await cloud.saveCatalogRows(items.changed, items.removed);
        const billRows = diffRecords(remote.bills, merged.bills);
        await cloud.saveBills(billRows.changed, billRows.removed);
        if (catalog.hasLegacyRows) await cloud.deleteLegacyCatalogRows();

        // The person may have kept editing during the requests, so merge onto the latest state.
        const keep = <T,>(prev: T, next: T) => (same(prev, next) ? prev : next);
        setLists((now) => keep(now, mergeLists(start.lists, now, merged.lists)));
        setPrices((now) => keep(now, mergeRecords(start.prices, now, merged.prices, (_b, l) => l)));
        setOverlay((now) => keep(now, mergeRecords(start.overlay, now, merged.overlay, mergeFields)));
        setBills((now) => keep(now, mergeRecords(start.bills, now, merged.bills, (_b, l) => l)));
        localStorage.setItem(BASE_KEY, JSON.stringify(merged));
      } while (again.current);
      setError(undefined);
      setStatus("synced");
    } catch (e) {
      console.error("Sync failed:", e);
      setError(e instanceof Error ? e.message : String(e));
      setStatus("error");
    } finally {
      running.current = false;
    }
  }, [setLists, setPrices, setOverlay, setBills]);

  // Push local changes shortly after they happen.
  useEffect(() => {
    if (!ready || !isSupabaseConfigured) return;
    const timer = setTimeout(() => {
      if (!same(readBase(), { lists: local.lists, prices: local.prices, overlay: local.overlay, bills: local.bills })) syncNow();
    }, 700);
    return () => clearTimeout(timer);
  }, [ready, local.lists, local.prices, local.overlay, local.bills, syncNow]);

  // Pull on start, when another device writes, and when the app comes back.
  useEffect(() => {
    if (!ready || !isSupabaseConfigured) return;
    syncNow();
    let timer: ReturnType<typeof setTimeout>;
    const soon = () => {
      clearTimeout(timer);
      timer = setTimeout(syncNow, 400);
    };
    const onVisible = () => document.visibilityState === "visible" && soon();
    const unsubscribe = cloud.subscribeToChanges(soon);
    window.addEventListener("online", soon);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearTimeout(timer);
      unsubscribe();
      window.removeEventListener("online", soon);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [ready, syncNow]);

  return { status, error, syncNow };
}
