"use client";

import { supabase } from "@/lib/supabase";
import { overlayFromLegacy } from "@/lib/grocery-data";
import { CatalogOverlay, MonthData, MonthlyLists } from "@/types";
import { Bill, BillMap } from "@/lib/pricing/bills";
import { ItemPriceMap } from "./useItemPrices";

/**
 * Reads and writes for the Supabase tables. Every function throws on failure:
 * a failed read must never look like an empty cloud, or the next write would erase data.
 */

/** Rows are kept under the family's id, in the column that is still called user_id. */
let USER_ID = "";

/** Call before any read or write. Every request after this one uses this family's rows. */
export function setFamilyRows(familyId: string) {
  USER_ID = familyId;
}

function client() {
  if (!supabase) throw new Error("Cloud sync is not set up");
  if (!USER_ID) throw new Error("Sign in to sync");
  return supabase;
}

function check(error: { message: string } | null) {
  if (error) throw new Error(error.message);
}

const parse = (value: unknown) => (typeof value === "string" ? JSON.parse(value) : value);

export async function loadMonths(): Promise<MonthlyLists> {
  const { data, error } = await client()
    .from("months")
    .select("month_key, items, budget")
    .eq("user_id", USER_ID);
  check(error);
  return Object.fromEntries(
    (data ?? [])
      .filter((row) => /^\d{4}-\d{2}$/.test(row.month_key))
      .map((row): [string, MonthData] => [
        row.month_key,
        { items: parse(row.items) ?? [], ...(row.budget ? { totalBudget: Number(row.budget) } : {}) },
      ])
  );
}

export async function saveMonths(changed: MonthlyLists, removed: string[]) {
  const rows = Object.entries(changed).map(([month, data]) => ({
    user_id: USER_ID,
    month_key: month,
    items: JSON.stringify(data.items),
    budget: data.totalBudget ?? null,
    updated_at: new Date().toISOString(),
  }));
  if (rows.length) {
    check((await client().from("months").upsert(rows, { onConflict: "user_id,month_key" })).error);
  }
  if (removed.length) {
    check((await client().from("months").delete().eq("user_id", USER_ID).in("month_key", removed)).error);
  }
}

export async function loadPrices(): Promise<ItemPriceMap> {
  const { data, error } = await client().from("prices").select("prices").eq("user_id", USER_ID).maybeSingle();
  check(error);
  return data ? parse(data.prices) ?? {} : {};
}

export async function savePrices(prices: ItemPriceMap) {
  const { error } = await client()
    .from("prices")
    .upsert(
      { user_id: USER_ID, prices: JSON.stringify(prices), updated_at: new Date().toISOString() },
      { onConflict: "user_id" }
    );
  check(error);
}

/** `known` is this device's catalog, used to match old rows that were saved without an item id. */
export async function loadCatalogRows(
  known: CatalogOverlay
): Promise<{ overlay: CatalogOverlay; hasLegacyRows: boolean }> {
  const { data, error } = await client().from("catalog").select("*").eq("user_id", USER_ID);
  check(error);
  const toItem = (row: any) => ({
    id: Number(row.item_id),
    marathiName: row.marathi_name,
    englishName: row.english_name,
    category: row.category,
    ...(row.typical_quantity ? { typicalQuantity: row.typical_quantity } : {}),
    ...(row.suggested_quantities ? { suggestedQuantities: parse(row.suggested_quantities) } : {}),
    ...(row.hidden ? { hidden: true } : {}),
  });
  const rows = data ?? [];
  const current = Object.fromEntries(rows.filter((row) => row.item_id).map((row) => [row.item_id, toItem(row)]));
  const legacy = rows.filter((row) => !row.item_id);
  return {
    overlay: { ...overlayFromLegacy(legacy.map(toItem), { ...known, ...current }, false), ...current },
    hasLegacyRows: legacy.length > 0,
  };
}

export async function saveCatalogRows(changed: CatalogOverlay, removed: string[]) {
  const rows = Object.values(changed).map((item) => ({
    user_id: USER_ID,
    item_id: item.id,
    marathi_name: item.marathiName,
    english_name: item.englishName,
    category: item.category,
    typical_quantity: item.typicalQuantity ?? "",
    suggested_quantities: item.suggestedQuantities ? JSON.stringify(item.suggestedQuantities) : null,
    hidden: Boolean(item.hidden),
  }));
  if (rows.length) {
    check((await client().from("catalog").upsert(rows, { onConflict: "user_id,item_id" })).error);
  }
  if (removed.length) {
    check((await client().from("catalog").delete().eq("user_id", USER_ID).in("item_id", removed)).error);
  }
}

/** Call only after everything from the old rows has been saved again with an item id. */
export async function deleteLegacyCatalogRows() {
  check((await client().from("catalog").delete().eq("user_id", USER_ID).is("item_id", null)).error);
}

export async function loadBills(): Promise<BillMap> {
  const { data, error } = await client().from("bills").select("id, data").eq("user_id", USER_ID);
  check(error);
  return Object.fromEntries((data ?? []).map((row) => [row.id, row.data as Bill]));
}

export async function saveBills(changed: BillMap, removed: string[]) {
  const rows = Object.values(changed).map((bill) => ({
    user_id: USER_ID,
    id: bill.id,
    month_key: bill.monthKey,
    data: bill,
    updated_at: new Date().toISOString(),
  }));
  if (rows.length) {
    check((await client().from("bills").upsert(rows, { onConflict: "user_id,id" })).error);
  }
  if (removed.length) {
    check((await client().from("bills").delete().eq("user_id", USER_ID).in("id", removed)).error);
  }
}

export function subscribeToChanges(onChange: () => void): () => void {
  if (!supabase) return () => {};
  const db = supabase;
  const channel = db.channel(`monthbasket-${USER_ID}`);
  for (const table of ["months", "prices", "catalog", "bills"]) {
    channel.on("postgres_changes", { event: "*", schema: "public", table }, onChange);
  }
  channel.subscribe();
  return () => {
    db.removeChannel(channel);
  };
}
