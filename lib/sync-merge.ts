import { MonthData, MonthlyItem, MonthlyLists } from "@/types";

/** JSON with sorted keys, so that equal values always compare equal. */
export function stable(value: unknown): string {
  return (
    JSON.stringify(value, (_key, v) =>
      v && typeof v === "object" && !Array.isArray(v)
        ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1)))
        : v
    ) ?? ""
  );
}

export const same = (a: unknown, b: unknown) => stable(a) === stable(b);

type Rec<T> = Record<string, T>;

/**
 * Three-way merge. `base` is what both sides had at the last sync, so whichever side
 * differs from it made the change. When both changed one entry, `resolve` decides.
 */
export function mergeRecords<T>(
  base: Rec<T>,
  local: Rec<T>,
  cloud: Rec<T>,
  resolve: (base: T | undefined, local: T, cloud: T) => T
): Rec<T> {
  const merged: Rec<T> = {};
  for (const key of new Set([...Object.keys(local), ...Object.keys(cloud)])) {
    const [b, l, c] = [base[key], local[key], cloud[key]];
    let value: T | undefined;
    if (same(l, c) || same(c, b)) value = l;
    else if (same(l, b)) value = c;
    else if (l === undefined || c === undefined) value = l ?? c; // an edit beats a delete
    else value = resolve(b, l, c);
    if (value !== undefined) merged[key] = value;
  }
  return merged;
}

/** Keeps this device's changed fields and takes the rest from the cloud. */
export function mergeFields<T extends object>(base: T | undefined, local: T, cloud: T): T {
  return mergeRecords<unknown>(
    (base ?? {}) as Rec<unknown>,
    local as Rec<unknown>,
    cloud as Rec<unknown>,
    (_b, l) => l
  ) as T;
}

const byId = (items: MonthlyItem[] = []): Rec<MonthlyItem> =>
  Object.fromEntries(items.map((item) => [String(item.id), item]));

function mergeMonth(base: MonthData | undefined, local: MonthData, cloud: MonthData): MonthData {
  const items = Object.values(
    mergeRecords(byId(base?.items), byId(local.items), byId(cloud.items), mergeFields)
  ).sort((a, b) => a.addedAt.localeCompare(b.addedAt) || a.id - b.id);
  const { items: _b, ...baseRest } = base ?? { items: [] };
  const { items: _l, ...localRest } = local;
  const { items: _c, ...cloudRest } = cloud;
  return { ...mergeFields<Omit<MonthData, "items">>(baseRest, localRest, cloudRest), items };
}

export function mergeLists(base: MonthlyLists, local: MonthlyLists, cloud: MonthlyLists): MonthlyLists {
  return mergeRecords(base, local, cloud, mergeMonth);
}

/** Entries of `next` that `previous` lacks or has differently, and keys that are gone. */
export function diffRecords<T>(previous: Rec<T>, next: Rec<T>): { changed: Rec<T>; removed: string[] } {
  return {
    changed: Object.fromEntries(Object.entries(next).filter(([key, value]) => !same(previous[key], value))),
    removed: Object.keys(previous).filter((key) => !(key in next)),
  };
}
