export function monthKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}

function monthDate(key: string): Date {
  const [year, month] = key.split("-").map(Number);
  return new Date(year, month - 1, 1);
}

export function monthLabel(key: string, month: "short" | "long" = "long"): string {
  return monthDate(key).toLocaleDateString("en-IN", { month, year: "numeric" });
}

export function nextMonthKey(key: string): string {
  const date = monthDate(key);
  return monthKey(new Date(date.getFullYear(), date.getMonth() + 1, 1));
}

/** From this day of the month, the family starts writing the next month's list. */
export const NEXT_LIST_FROM_DAY = 16;

/** The month whose list is being written on this date. */
export function listMonthKey(date: Date): string {
  const key = monthKey(date);
  return date.getDate() >= NEXT_LIST_FROM_DAY ? nextMonthKey(key) : key;
}
